// My account (password, recovery code, two-step login), the "Forgot password" and
// two-step sign-in screens, and the Owner's role controls. Rendering and small state
// only; every permission is enforced again by the account service and the database.
export const PASSWORD_MIN=12;
export const PASSWORD_RULE='At least '+PASSWORD_MIN+' characters.';
const RECOVERY=/^[A-HJ-NP-Z2-9]{20}$/;
export function recoveryCode(value){
 const code=String(value??'').toUpperCase().replace(/[\s-]/g,'');
 if(!RECOVERY.test(code))throw Error('Enter the full recovery code: 20 letters and numbers.');
 return code;
}
export function newPassword(password,again){
 const value=String(password??'');
 if(value.length<PASSWORD_MIN||value.length>128)throw Error('Password must contain 12 to 128 characters.');
 if(value!==String(again??''))throw Error('The two new passwords do not match.');
 return value;
}
export function twoStepCode(value){
 const code=String(value??'').replace(/\s/g,'');
 if(!/^\d{6}$/.test(code))throw Error('Enter the 6-digit code from your authenticator app.');
 return code;
}
// The account service refuses anything not listed here as well.
export function roleActions(target,actor){
 if(!actor?.is_owner||!target||target.is_owner||target.id===actor.id)return [];
 if(target.suspended)return [];
 return target.role==='admin'?['make-staff','transfer']:['make-admin'];
}
export function canSuspend(target,actor){
 return Boolean(target&&actor?.role==='admin'&&!target.is_owner&&target.id!==actor.id&&(target.role==='staff'||actor.is_owner)&&Object.hasOwn(target,'suspended'));
}
export function canRemoveTwoStep(target,actor){return canSuspend(target,actor);}

const codeAttrs='required inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]{6,7}"';
const newPasswordFields=field=>field('password','New password','','password','required minlength="12" maxlength="128" autocomplete="new-password"')+
 field('password_again','New password again','','password','required minlength="12" maxlength="128" autocomplete="new-password"')+'<p class="hint">'+PASSWORD_RULE+'</p>';
const currentPassword=field=>field('current_password','Current password','','password','required autocomplete="current-password"');

export function twoStepLoginForm({field,icon}){
 return '<h2>Two-step login</h2><p class="sub">Enter the 6-digit code from your authenticator app.</p>{message}<form id="two-step-login-form">'+field('code','Code','','text',codeAttrs)+
  '<button class="btn btn-primary" type="submit">Continue '+icon('arrow')+'</button></form><div class="toolbar"><button type="button" class="btn btn-light" data-auth-view="login">Back to sign in</button><button type="button" class="btn btn-light" data-auth-view="recover">Lost your phone?</button></div>';
}
export function recoverForm({field,icon}){
 return '<h2>Forgot password</h2><p class="sub">Use the recovery code you saved from Settings &gt; My account.</p>{message}<form id="recover-form">'+
  field('email','Email address','','email','required autocomplete="email"')+field('code','Recovery code','','text','required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40"')+newPasswordFields(field)+
  '<button class="btn btn-primary" type="submit">Set new password '+icon('arrow')+'</button></form>'+
  '<div class="notice">No recovery code? Staff can ask an administrator for a new password. Administrators can ask the Owner. Using a code also turns off two-step login.</div>'+
  '<div class="toolbar"><button type="button" class="btn btn-light" data-auth-view="login">Back to sign in</button></div>';
}

export function createAccountAccess({api,changed}){
 let state;
 const clear=()=>{state={owner:null,status:null,loading:false,error:'',enroll:null,code:''};};
 clear();
 const owner=()=>api.getSession()?.user?.id||null;
 async function load(force=false){
  const id=owner();if(!id)return;
  if(state.owner!==id){clear();state.owner=id;}
  if(state.loading||(state.status&&!force))return;
  state.loading=true;state.error='';changed();
  try{const status=await api.functionCall('staff-user-management',{action:'my_account'},{keepCache:true});if(state.owner===id)state.status=status;}
  catch(error){if(state.owner===id)state.error=error.message||'Unable to load your account.';}
  finally{if(state.owner===id){state.loading=false;changed();}}
 }
 return {
  reset:clear,load,snapshot:()=>state,
  async createCode(password){
   const id=owner(),result=await api.functionCall('staff-user-management',{action:'recovery_code',current_password:password},{keepCache:true});
   if(owner()!==id)return;
   state.code=result.code;state.status={...state.status,recovery_created_at:new Date().toISOString()};changed();
  },
  hideCode(){state.code='';changed();},
  async startTwoStep(){const id=owner(),enroll=await api.enrollTwoStep();if(owner()===id){state.enroll=enroll;changed();}},
  cancelTwoStep(){state.enroll=null;changed();},
  async confirmTwoStep(code){if(!state.enroll)throw Error('Start again.');await api.confirmTwoStep(state.enroll.id,twoStepCode(code));state.enroll=null;},
  async removeTwoStep(){await api.removeTwoStep();state.status={...state.status,two_step:false};changed();}
 };
}

const day=value=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',day:'numeric',month:'short',year:'numeric'}).format(new Date(value));
export function myAccountHTML(s,staff,{esc,btn,field,tag}){
 const submit=label=>'<button type="submit" class="btn btn-primary">'+label+'</button>';
 const head='<article class="panel settings-box"><h3>'+esc(staff.display_name||staff.email)+'</h3><p>'+esc(staff.email)+' · '+(staff.is_owner?'Owner':staff.role==='admin'?'Administrator':'Staff')+'</p></article>';
 const password='<article class="panel settings-box"><h3>Change password</h3><p>You will be signed out on every device, then sign in with the new password.</p><form id="own-password-form">'+currentPassword(field)+newPasswordFields(field)+submit('Change password')+'</form></article>';
 if(!s.status)return '<div class="settings-grid">'+head+password+'<div class="notice" role="status">'+esc(s.error||'Loading your account…')+(s.error?' '+btn('Try again','account-retry','btn-light btn-xs'):'')+'</div></div>';
 const recovery='<article class="panel settings-box"><h3>Recovery code '+tag(s.status.recovery_created_at?'Ready':'Not set',s.status.recovery_created_at?'green':'amber')+'</h3><p>Lets you back in if you forget your password or lose your phone. It works once.</p>'+
  (s.code?'<div class="notice"><strong class="po-recovery-code">'+esc(s.code)+'</strong><br>Write it down or save it now. It will not be shown again.</div>'+btn('Copy code','recovery-copy','btn-primary')+btn('I saved it','recovery-hide','btn-light')
   :(s.status.recovery_created_at?'<p class="hint">Created '+esc(day(s.status.recovery_created_at))+'. A new code replaces it.</p>':(staff.is_owner?'<div class="notice warn">Nobody in the app can reset the Owner’s password. Create a code and keep it somewhere safe.</div>':''))+
    '<form id="recovery-code-form">'+currentPassword(field)+submit(s.status.recovery_created_at?'Create a new code':'Create recovery code')+'</form>')+'</article>';
 const recoveryMissing=!s.status.recovery_created_at;
 const twoStep='<article class="panel settings-box"><h3>Two-step login '+tag(s.status.two_step?'On':'Off',s.status.two_step?'green':'gray')+'</h3><p>Asks for a code from your phone after your password. Recommended for the Owner and administrators.</p>'+
  (s.status.two_step?btn('Turn off two-step login','two-step-remove','btn-light')
  :s.enroll?'<ol><li>Open an authenticator app, such as Google Authenticator.</li><li>Scan this picture, or type the key.</li><li>Enter the 6-digit code it shows.</li></ol><img class="po-two-step-qr" alt="QR code for your authenticator app" width="190" height="190" src="'+esc(s.enroll.qr)+'"><p class="hint">Key: <strong class="po-recovery-code">'+esc(s.enroll.secret)+'</strong></p><form id="two-step-confirm-form">'+field('code','6-digit code','','text',codeAttrs)+submit('Turn on')+btn('Cancel','two-step-cancel','btn-light')+'</form>'
  :recoveryMissing?'<div class="notice">Create a recovery code first, so losing your phone does not lock you out.</div>':btn('Set up two-step login','two-step-start','btn-primary'))+'</article>';
 return '<div class="settings-grid">'+head+password+recovery+twoStep+'</div>';
}
export function roleControlsHTML(target,actor,{esc,field}){
 const actions=roleActions(target,actor),name=esc(target?.display_name||target?.email||'');
 if(!actions.length&&!canRemoveTwoStep(target,actor))return '';
 const button=(action,label,cls)=>'<button type="button" class="btn '+cls+'" data-staff-role-action="'+action+'" data-id="'+esc(target.id)+'">'+label+'</button>';
 return '<article class="panel settings-box"><h3>Role and access</h3>'+
  (target.suspended&&actor.is_owner?'<p>Restore access before changing the role.</p>':'')+
  (actions.includes('make-admin')?'<p>Administrators see all money, prices, reports, users and logs.</p>'+button('make-admin','Make administrator','btn-light'):'')+
  (actions.includes('make-staff')?'<p>Making '+name+' staff removes administrator access. Then set their page permissions, or suspend the account.</p>'+button('make-staff','Make staff','btn-light'):'')+
  button('remove-two-step','Remove two-step login','btn-light')+
  (actions.includes('transfer')?'<form id="transfer-owner-form" data-id="'+esc(target.id)+'"><h3>Hand over ownership</h3><div class="notice warn">'+name+' becomes the Owner and you become an administrator. Only the new Owner can reverse this.</div>'+currentPassword(field)+'<button type="submit" class="btn btn-danger">Make '+name+' the Owner</button></form>':'')+'</article>';
}
