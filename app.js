// Start independent module fetches together. On slower mobile connections, serial
// top-level await imports unnecessarily multiplied network round-trip time.
const assetVersion = new URL(import.meta.url).searchParams.get('v') || Date.now().toString(36);
const [
 themePreference, startupReadiness, iconsModule, navigationModule, sidebarModule, routeModule, api, cafeteriaFinanceModule, clubInsightsModule, activityModule, reportComparison, debtDailyModule, privateSelectionModule, refreshPolicy, scrollPreservation, arabicDailyPdf, logicModule, dateModule, otherBenefitsModule, privateHistoryModule, staffRealtimeModule, revisionModule, smartSearch, navigationMotion, dashboardMotionModule, interactionMotionModule, overlayMotionModule, mobileDockModule, dashboardLayoutModule, operationalLayoutModule, formMotionModule, workspaceRendererModule, motionEngineModule, nativeWorkspaceModule, microModule, reportExportModule, debtReminderModule, clubAUsageModule, whatsappExtensionModule, workspaceAssetsModule, ledgerIndexModule, dashboardAgendaModule, financialIntegrityModule, reminderTemplatesModule, reminderNameMemoryModule, reportAnalyticsModule, courtOccupancyModule, mobileFormViewportModule, topDaysModule, courtHeatmapModule, reportBreakdownModule, clubPeopleModule, accountAccessModule, clubSettingsModule, clubSetupModule, dataExportModule, clubAlertsModule, clubHelpModule, clubConfig, courtSportsModule, coachOptionsModule
] = await Promise.all([
 import(`./lib/theme-preference.js?v=${assetVersion}`),
 import(`./lib/startup-readiness.js?v=${assetVersion}`),
 import(`./lib/icons.js?v=${assetVersion}`),
 import(`./lib/navigation.js?v=${assetVersion}`),
 import(`./lib/sidebar-layout.js?v=${assetVersion}`),
 import(`./lib/hash-routing.js?v=${assetVersion}`),
 import(`./lib/api.js?v=${assetVersion}`),
 import(`./lib/cafeteria-finances.js?v=${assetVersion}`),
 import('./lib/club-finance-insights.js'),
 import(`./lib/activity-visualizations.js?v=${assetVersion}`),
 import(`./lib/report-comparison.js?v=${assetVersion}`),
 import(`./lib/cafeteria-debt-daily.js?v=${assetVersion}`),
 import(`./lib/private-client-selection.js?v=${assetVersion}`),
 import(`./lib/refresh-policy.js?v=${assetVersion}`),
 import(`./lib/scroll-preservation.js?v=${assetVersion}`),
 import('./lib/arabic-daily-pdf.js'),
 import(`./lib/logic.js?v=${assetVersion}`),
 import('./lib/date.js'),
 import(`./lib/other-benefits.js?v=${assetVersion}`),
 import('./lib/private-history.js'),
 import(`./lib/staff-realtime.js?v=${assetVersion}`),
 import(`./lib/sync-revisions.js?v=${assetVersion}`),
 import(`./lib/global-search.js?v=${assetVersion}`),
 import(`./lib/navigation-motion.js?v=${assetVersion}`),
 import(`./lib/dashboard-motion.js?v=${assetVersion}`),
 import(`./lib/interaction-motion.js?v=${assetVersion}`),
 import(`./lib/overlay-motion.js?v=${assetVersion}`),
 import(`./lib/mobile-dock.js?v=${assetVersion}`),
 import(`./lib/dashboard-layout.js?v=${assetVersion}`),
 import('./lib/operational-layout.js'),
 import(`./lib/form-motion.js?v=${assetVersion}`),
 import(`./lib/workspace-renderer.js?v=${assetVersion}`),
 import(`./lib/motion-engine.js?v=${assetVersion}`),
 import(`./lib/native-workspace.js?v=${assetVersion}`),
 import(`./lib/microinteractions.js?v=${assetVersion}`),
 import('./lib/report-export.js'),
 import('./lib/debt-reminders.js'),
 import(`./lib/cluba-usage.js?v=${assetVersion}`),
 import('./lib/whatsapp-extension.js'),
 import(`./lib/workspace-assets.js?v=${assetVersion}`),
 import(`./lib/ledger-index.js?v=${assetVersion}`),
 import(`./lib/dashboard-agenda-store.js?v=${assetVersion}`),
 import(`./lib/financial-integrity.js?v=20261219-phase4b`),
 import('./lib/reminder-templates.js'),
 import(`./lib/reminder-name-memory.js?v=${assetVersion}`),
 import('./lib/report-analytics.js'),
 import(`./lib/court-occupancy.js?v=${assetVersion}`),
 import(`./lib/mobile-form-viewport.js?v=${assetVersion}`),
 import('./lib/top-days-report.js'),
 import(`./lib/court-heatmap.js?v=${assetVersion}`),
 import(`./lib/report-breakdown.js?v=${assetVersion}`),
 import(`./lib/club-people.js?v=${assetVersion}`),
 import(`./lib/account-access.js?v=${assetVersion}`),
 import(`./lib/club-settings.js?v=${assetVersion}`),
 import(`./lib/club-setup.js?v=${assetVersion}`),
 import(`./lib/data-export.js?v=${assetVersion}`),
 import(`./lib/club-alerts.js?v=${assetVersion}`),
 import(`./lib/club-help.js?v=${assetVersion}`),
 import('./lib/club-config.js'),
 import('./lib/club-court-sports.js'),
 import('./lib/coach-options.js')
]);
const {groupedCoachOptions}=coachOptionsModule;
const {readTheme,writeTheme,nextTheme,themeActionLabel,themeStatusLabel,readOverride,resolveTheme,solarTheme,validOverride,THEME_KEY} = themePreference;
const {noteAppReadyInThisTab} = startupReadiness;
const {icon} = iconsModule;
const {tabs,renderNavigation,navSectionForTab} = navigationModule;
const {readSidebarCollapsed,storeSidebarCollapsed,sidebarToggleLabel} = sidebarModule;
const {courtTitle}=courtSportsModule;
const CLUB_TOOL_ACTIONS=new Set(['club-alert-hide','club-alert-help','matchpoint-courts-load','problem-reports-load','problem-report-solve','club-export']);
// Bundle sizes in order, without the "other" count.
function bundlePlans(counts){return Object.entries(counts).filter(([size])=>size!=='other');}
const {hashForTab,canAccessTab:baseCanAccessTab,resolveTabFromHash:baseResolveTabFromHash} = routeModule;
const STAFF_PAGE_PERMISSIONS=Object.freeze({"court-timetable":["view","manage","confirm"],"reminders":["view"],"cafeteria-finances":["view","add","edit","delete","confirm"],"debts":["view","add","edit","delete"],"private-clients":["view","add","edit","delete","confirm","freeze"],"team":["view","add","delete"],"other":["view","add"],"finance":["view","add","edit"],"tournament":["view","add","edit","confirm"],"consignment":["view"],"order-counter":["view","add"],"reem-items":["view","add"],"cluba-usage":["view","add"],"dashboard":["view"],"activity":["view"],"reports":["view","export"],"settings":["view"]});
const STAFF_TABLE_SCOPES=Object.freeze({"padel_court_reservations":"court-timetable_view","matchpoint_sync_status":"court-timetable_view","cafeteria_day_closings":"cafeteria-finances_view","cafeteria_finance_days":"cafeteria-finances_view","cafeteria_finance_entries":"cafeteria-finances_view","cafeteria_shift_handovers":"cafeteria-finances_view","whish_ledger_entries":"cafeteria-finances_view","whish_wallet_settings":"cafeteria-finances_view","court_payment_cash_movements":"cafeteria-finances_view","court_payment_splits":"cafeteria-finances_view","cafeteria_debt_entries":"debts_view","cafeteria_debt_people":"debts_view","private_clients":"private-clients_view","private_coaches":"private-clients_view","private_ledger_entries":"private-clients_view","initial_balances":"team_view","reset_events":"team_view","team_games":"team_view","team_matches":"team_view","team_members":"team_view","matchmakers":"finance_view","nazih_games":"finance_view","nazih_settlements":"finance_view","tournament_activity_events":"tournament_view","tournament_registration_status":"tournament_view","tournaments":"tournament_view","other_players":"other_view","other_games":"other_view","consignment_items":"consignment_view"});
const STAFF_PERMISSION_LABELS=Object.freeze({dashboard:'Overview','court-timetable':'Court Timetable',reminders:'WhatsApp Reminders','cafeteria-finances':'Cafeteria Finances',debts:'Cafeteria Debts','private-clients':'Private Sessions',team:'Team Members',other:'Other Benefits',finance:'Matchmaking',tournament:'Tournament Management',activity:'Game Activity',reports:'Reports & Analytics',consignment:'Consignment Inventory',settings:'Settings','order-counter':'Order Counter','reem-items':"Reem's Items List",'cluba-usage':'ClubA Usage'});
const STAFF_ACTION_LABELS=Object.freeze({view:'View',manage:'Manage bookings',add:'Add / record',edit:'Edit',delete:'Void / remove',confirm:'Confirm / close',freeze:'Freeze / resume bundle',export:'Export'});
function staffPermission(key){
 if(!state.staff||state.staff.suspended)return false;
 if(state.staff.role==='admin')return true;
 if(state.staff.role!=='staff')return false;
 const permissions=state.staff.page_permissions||{};
 if(key==='private-clients_freeze')return permissions[key]===true&&permissions['private-clients_view']!==false;
 if(key==='reminders_view')return permissions[key]===true&&permissions['court-timetable_view']!==false;
 return permissions[key]!==false&&permissions[key.replace(/_[^_]+$/,'_view')]!==false;
}
function canAccessTab(tab,role){return baseCanAccessTab(tab,role,staffPermission('reminders_view'))&&(tab!=='top-days'||topDaysAccess())&&(tab!=='court-heatmap'||courtOccupancyAccess())&&(tab==='settings'||!Object.hasOwn(STAFF_PAGE_PERMISSIONS,tab)||staffPermission(tab+'_view'));}
function firstAllowedStaffTab(role){return Object.keys(STAFF_PAGE_PERMISSIONS).sort((a,b)=>a==='dashboard'?-1:b==='dashboard'?1:0).find(tab=>canAccessTab(tab,role))||'dashboard';}
function resolveTabFromHash(hash,role){const tab=baseResolveTabFromHash(hash,role,staffPermission('reminders_view'));return canAccessTab(tab,role)?tab:firstAllowedStaffTab(role);}
function completeReportAccess(){return ['reports','court-timetable','cafeteria-finances','debts','private-clients','team','other','finance','consignment'].every(page=>staffPermission(page+'_view'));}
// Top 10 days needs every source of its totals; the RPC enforces the same rule.
function topDaysAccess(){return ['reports','cafeteria-finances','private-clients'].every(page=>staffPermission(page+'_view'));}
function courtOccupancyAccess(){return ['reports','court-timetable','cafeteria-finances'].every(page=>staffPermission(page+'_view'));}
function completeDashboardAccess(){return ['dashboard','court-timetable','cafeteria-finances','debts','private-clients','team','other','finance','consignment'].every(page=>staffPermission(page+'_view'));}
const {sevenDayActivity} = activityModule;
const {getDebtDayEntries,summarizeDebtDay} = debtDailyModule;
const {visiblePrivateClientSelection,privateClientIsActive,privateClientDirectoryVisible} = privateSelectionModule;
const {privateHistoryEntries,privateHistoryMonths,privateBundleGroups,privateBundleOptions,privateBundlePayload,activePrivateBundle,privateBundleExpiry}=privateHistoryModule;
const {getWeeklyStatus,getMonthFinance,getWeeklyFreeGameStatus,getMatchmakingFinance,getMatchmakingStreakLedger,getMatchmakingCurrentStreak,roundCommission,COMMISSION_ROUNDING_FROM} = logicModule;
const {todayBeirut,addDays,weekStart,weekEnd,weekLabel,niceDay,monthKey,monthLabel,shiftMonth,amount,parseUSD} = dateModule;
const {OTHER_RULES,otherBenefitsView,normalizeOtherPlayerInput} = otherBenefitsModule;
const app=document.getElementById('app');
const workspaceRenderer=workspaceRendererModule.createWorkspaceRenderer(app);
let initialViewRendered=false;
function noteInitialViewRendered(){
 if(initialViewRendered)return;
 initialViewRendered=true;
 try{noteAppReadyInThisTab(window.sessionStorage)}catch{}
}
let sidebarCollapsed=false;
let mobileMenuOpen=false;
const formMotion=formMotionModule.createFormMotionState();
let modalReturnTarget=null;
const explicitDisclosures=new WeakSet();
const accountViews={debts:'directory','private-clients':'directory'};
const pageViews={'private-clients':'clients',debts:'accounts',reports:'overview',settings:'club'};
// Everyone reaches My account, This device and Help. Without the Settings permission, nothing else.
function workspacePermissions(){return {admin:state.staff?.role==='admin',ordering:canUseOrderLists(),basic:!staffPermission('settings_view')};}
function pageWorkspaceTabs(page){return operationalLayoutModule.workspaceTabs(page,pageViews[page],workspacePermissions());}
function workspaceMode(page){return operationalLayoutModule.workspaceMode(page,pageViews[page],workspacePermissions());}
function focusWorkspaceView(){window.scrollTo({top:0,behavior:'instant'});const section=app.querySelector('.po-workspace-content:not([hidden])');if(section)playMotion(section,[{opacity:.55,translate:'0 6px'},{opacity:1,translate:'0 0'}],220);}

const directoryScroll=nativeWorkspaceModule.createDirectoryScrollMemory();
function rememberDirectory(page){if(mobileNavigationViewport.matches&&accountViews[page]==='directory')directoryScroll.save(page,window.scrollY);}
const orderViews={'order-counter':'catalog','reem-items':'catalog'};
function orderWorkspace(page,markup){
 const view=orderViews[page];
 const controls='<div class="po-order-view-switch" role="group" aria-label="Order workspace"><button type="button" data-action="order-workspace-view" data-view="catalog" aria-pressed="'+(view==='catalog')+'">'+icon('list')+' Products</button><button type="button" data-action="order-workspace-view" data-view="message" aria-pressed="'+(view==='message')+'">'+icon('copy')+' Message</button></div>';
 return markup.replace('<div class="order-layout">',controls+'<div class="order-layout" data-order-view="'+view+'">');
}
function jumpWorkspaceSection(id){
 const section=document.getElementById(id);if(!section||!section.closest('.workspace'))return;
 section.scrollIntoView({block:'start',behavior:'instant'});
 const head=section.querySelector('h2,h3');if(head){head.tabIndex=-1;head.focus({preventScroll:true});}
}
function accountViewControls(page,selected){
 const mode=operationalLayoutModule.accountLayoutMode(accountViews[page],Boolean(selected));
 return '<div class="po-account-view-switch" role="group" aria-label="Account workspace"><button type="button" data-action="account-view" data-view="directory" aria-pressed="'+(mode==='directory')+'">'+icon('users')+' Directory</button><button type="button" data-action="account-view" data-view="detail" aria-pressed="'+(mode==='detail')+'"'+(selected?'':' disabled')+'>'+icon('wallet')+' Account</button></div>';
}
function accountViewClass(page,selected){return ' po-account-layout po-account-'+operationalLayoutModule.accountLayoutMode(accountViews[page],Boolean(selected));}
function focusAccountWorkspace(page,view){
 const selector=page==='debts'?(view==='detail'?'.debt-details':'.debt-directory'):(view==='detail'?'.private-detail':'.private-directory');
 const panel=app.querySelector(selector),heading=panel?.querySelector('h2');
 if(!mobileNavigationViewport.matches){if(panel&&view==='detail')playMotion(panel,[{opacity:.76},{opacity:1}],microModule.MICRO.account);return;}
 const saved=view==='directory'?directoryScroll.take(page):undefined;
 if(saved!==undefined)window.scrollTo({top:saved,behavior:'instant'});
 else panel?.scrollIntoView({block:'start',behavior:'instant'});
 if(heading&&saved===undefined){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 if(panel&&view==='detail')playMotion(panel,[{opacity:.78},{opacity:1}],microModule.MICRO.account);
}
const mobileNavigationViewport=window.matchMedia('(max-width: 830px)');
const mobileFormViewport=mobileFormViewportModule.installMobileFormViewport(window,document);
let themeStorage=null;
try{themeStorage=window.localStorage;}catch{}
// Lite mode (Jad, 2026-12-22): a per-device switch in Settings for slow counter computers.
// It turns off blur, shadows, gradients and animations on this browser only.
const LITE_KEY='padelon_lite_v1';
let liteOn=false;try{liteOn=themeStorage?.getItem(LITE_KEY)==='1';}catch{}
function applyLite(){if(liteOn)document.documentElement.dataset.lite='on';else delete document.documentElement.dataset.lite;}
applyLite();
function toggleLite(){liteOn=!liteOn;try{liteOn?themeStorage?.setItem(LITE_KEY,'1'):themeStorage?.removeItem(LITE_KEY);}catch{}applyLite();if(liteOn)motionEngine.cancelAll();render();}
function liteModeCard(){
 return '<div class="settings-grid"><article class="panel settings-box po-lite-card"><h3>Lite mode</h3><p>For slow or old computers. Turns off blur, shadows, colour effects and animations so pages scroll and open faster. Only this device and this browser change; other staff and phones stay as they are.</p>'+
  '<p class="po-lite-state" role="status"><strong>'+(liteOn?'On':'Off')+'</strong> on this device</p>'+
  btn(liteOn?'Turn Lite mode off':'Turn Lite mode on','lite-toggle',liteOn?'btn-light':'btn-primary','aria-pressed="'+liteOn+'"')+'</article></div>';
}
let themeOverride=readOverride(themeStorage),currentTheme=readTheme(themeStorage),themeTimer=null;
// The theme changes in place: do not rerender forms, scroll positions or open dialogs.
let routeInitialized=false;
try{sidebarCollapsed=readSidebarCollapsed(window.localStorage)}catch{}
function themeButton(){
 const label=themeActionLabel(currentTheme);
 return btn(icon(currentTheme==='dark'?'sun':'moon'),'theme-toggle','btn-light btn-icon po-theme-toggle',
  'aria-label="'+label+'" title="'+label+' · '+themeStatusLabel(themeOverride)+'" aria-pressed="'+(currentTheme==='dark')+'"');
}
function applyTheme(theme){
 currentTheme=theme==='dark'?'dark':'light';
 document.documentElement.dataset.theme=currentTheme;
 document.documentElement.style.colorScheme=currentTheme;
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',currentTheme==='dark'?'#101922':'#f8f9fc');
 for(const control of document.querySelectorAll('[data-action="theme-toggle"]')){
  const label=themeActionLabel(currentTheme);
  control.setAttribute('aria-label',label);
  control.setAttribute('title',label+' · '+themeStatusLabel(themeOverride));
  control.setAttribute('aria-pressed',String(currentTheme==='dark'));
  control.innerHTML=icon(currentTheme==='dark'?'sun':'moon');
 }
}
function syncSolarTheme(){
 const now=Date.now();
 if(!validOverride(themeOverride,now))themeOverride=null;
 const wanted=resolveTheme(themeOverride,now);
 if(wanted!==currentTheme||document.documentElement.dataset.theme!==wanted)applyTheme(wanted);
 else for(const control of document.querySelectorAll('[data-action="theme-toggle"]'))
  control.setAttribute('title',themeActionLabel(currentTheme)+' · '+themeStatusLabel(themeOverride,now));
 clearTimeout(themeTimer);
 themeTimer=setTimeout(syncSolarTheme,Math.max(100,solarTheme(now).nextChange-now+50));
}
function toggleManualTheme(){
 themeOverride=writeTheme(themeStorage,nextTheme(currentTheme));
 syncSolarTheme();
 toast(themeOverride?'Manual theme selected. Automatic mode resumes at the next sunrise or sunset.':'Automatic sunrise/sunset theme restored.');
}
window.addEventListener('storage',event=>{
 if(event.key===THEME_KEY||event.key===null){themeOverride=readOverride(themeStorage);syncSolarTheme();}
});
window.addEventListener('focus',syncSolarTheme);
syncSolarTheme();
function esc(x){return String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function initials(name){return String(name).split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}
function tag(label,color='green'){return `<span class="tag tag-${color}">${esc(label)}</span>`}
function btn(label,action,cls='btn-light',more=''){return `<button class="btn ${cls}" data-action="${action}" ${more}>${label}</button>`}
function toast(message,bad=false){
 const host=document.getElementById('toast-host'),node=document.createElement('div');
 node.className=`toast ${bad?'bad':''}`;node.textContent=message;host.append(node);
 requestAnimationFrame(()=>node.classList.add('is-visible'));
 setTimeout(()=>{node.classList.remove('is-visible');node.classList.add('is-leaving');setTimeout(()=>node.remove(),150)},3950);
}
// Realtime sync updates data in memory without discarding active drafts.
let autoRefreshRunning=false;
// Sync the data but do not replace table elements while someone is scrolling.
let lastScrollAt=0;
document.addEventListener('scroll',event=>{
 if(event.isTrusted)lastScrollAt=Date.now();
},{capture:true,passive:true});
function canAutoRender(){
 const active=document.activeElement;
 return Date.now()-lastScrollAt>1400 &&
  !state.modal && !active?.closest('form,.cafe-quick-sheet,[contenteditable="true"]') &&
  !['INPUT','TEXTAREA','SELECT'].includes(active?.tagName);
}
const TEAM_GROUPS=[['top_team','Top Team'],['team','Team'],['rising_stars','Rising Stars Team'],['ladies_team','Ladies Team']];
function groupLabel(value){return TEAM_GROUPS.find(([id])=>id===value)?.[1]||'Team';}
const LEGACY_MATCHMAKER_ID='75b8dc1b-0529-489f-8aa1-9a464d9d61a1';
const state={tab:'dashboard',members:[],balances:[],matches:[],games:[],resets:[],special:[],specialGames:[],finance:[],settlements:[],matchmakers:[],matchmakerId:LEGACY_MATCHMAKER_ID,audit:[],staff:null,month:monthKey(todayBeirut()),teamSearch:'',teamSort:'name',teamFilter:'all',teamCategoryFilter:'all',activitySearch:'',loading:false,modal:null,historyWeek:weekStart(todayBeirut()),historyData:null,historyLoading:false,reportMode:'week',reportWeek:weekStart(todayBeirut()),reportMonth:monthKey(todayBeirut()),reportDay:todayBeirut(),reportData:null,reportKey:'',reportLoading:false,reportCompare:false,reportCompareDay:addDays(todayBeirut(),-1),reportCompareWeek:addDays(weekStart(todayBeirut()),-7),reportCompareMonth:shiftMonth(monthKey(todayBeirut()),-1),reportCompareData:null,reportCompareKey:'',privateClients:[],privateCoaches:[],privateEntries:[],privateBookings:[],privateLoaded:false,privateLoading:false,privateError:null,privateSearch:'',privateSelected:null,privateNotesOpen:false,privateShowArchived:false,privateListFilter:'all',privateSort:'name',privateDay:todayBeirut(),privateHistoryMode:'day',privateHistoryClient:'',debtPeople:[],debtEntries:[],debtLoaded:false,debtLoading:false,debtError:null,debtSearch:'',debtSelected:null,debtFilter:'all',debtDay:todayBeirut(),settingsPrivateAccountId:'',settingsCafeteriaAccountId:'',globalSearchOpen:false,globalSearchQuery:'',alertExpanded:false,otherSearch:'',otherFilter:'active',otherSort:'name',otherHistoryRows:[],otherHistoryId:null,otherHistoryLoading:false,otherHistoryError:''};
const debtReminder=debtReminderModule.createDebtReminderStore({api,allowed:()=>staffPermission('debts_view')});
const debtReminderFor=name=>debtReminder.match(name);
const privateBalanceStore=debtReminderModule.createPrivateBalanceStore({api,allowed:()=>staffPermission('private-clients_view')});
const privateBalanceFor=(name,id='')=>privateBalanceStore.find(name,id);
const privateBalanceAllowed=()=>staffPermission('private-clients_view');
const privateSettlementAllowed=()=>staffPermission('private-clients_add');
const canSettleDebt=name=>staffPermission('debts_add')&&Boolean(debtReminder.account(name));
const debtReminderMarkup=(name,compact=false,quick=false)=>debtReminderModule.debtReminderHTML(debtReminderFor(name),compact,{name,canSettle:quick&&canSettleDebt(name),canOpen:quick&&staffPermission('debts_view')});
const debtReminderPage=tab=>['court-timetable','cafeteria-finances','private-clients'].includes(tab);
async function loadDebtReminders({background=false,tables=null}={}){
 if(!debtReminderPage(state.tab))return;
 const {debt,privateBalance}=refreshPolicy.balanceReminderReads(state.tab,tables);
 await Promise.all([debt?debtReminder.load():null,privateBalance?privateBalanceStore.load():null]);
 if(['court-timetable','cafeteria-finances'].includes(state.tab)&&!state.modal)cafeteriaFinances.refreshPrivateBalancePreview();
 if(background&&['court-timetable','cafeteria-finances'].includes(state.tab)&&!state.modal)cafeteriaFinances.refreshDebtMarkers();
 if(!background&&debtReminderPage(state.tab)&&api.getSession()?.access_token&&canAutoRender())render();
}
// These independent modules are downloaded only on entry, including deep links.
function lazyWorkspace(tab,title,importer,factory){
 const active=()=>state.tab===tab&&Boolean(api.getSession()?.access_token)&&canAccessTab(tab,state.staff?.role);
 return workspaceAssetsModule.createDeferredWorkspace({
  create:async()=>factory(await importer()),
  identity:()=>api.getSession()?.user?.id,active,
  rerender:()=>{if(active()&&!autoRefreshRunning)render();},
  placeholder:error=>'<section class="panel" role="status" style="padding:20px"><h2>'+esc(title)+'</h2><p>'+esc(error||'Loading workspace…')+'</p></section>'
 });
}
const dashboardAgendaStore=dashboardAgendaModule.createDashboardAgendaStore({
 api,today,allowed:()=>state.tab==='dashboard'&&completeDashboardAccess(),
 rerender:()=>{if(state.tab==='dashboard'&&api.getSession()?.access_token&&!autoRefreshRunning&&canAutoRender())render();}
});
const orderCounter=lazyWorkspace('order-counter','Order Counter',()=>import(`./lib/order-counter-ui.js?v=${assetVersion}`),m=>({...m,page:m.orderCounterPage,load:m.orderRefreshSharedCatalog}));
const reemItems=lazyWorkspace('reem-items',"Reem’s Items List",()=>import(`./lib/reem-items-ui.js?v=${assetVersion}`),m=>({...m,page:m.reemItemsPage,load:m.reemRefreshSharedCatalog}));
// The daily cashbook owns its own dated Supabase query and does not mix with other ledgers.
const consignmentInventory=lazyWorkspace('consignment','Consignment Inventory',()=>import(`./lib/consignment-inventory.js?v=${assetVersion}`),m=>m.createConsignmentInventory({
 api,heading,icon,toast,
 isAdmin:()=>state.staff?.role==='admin',
 rerender:()=>{if(state.tab==='consignment'&&api.getSession()?.access_token&&!autoRefreshRunning)render()}
}));
// Admin-only price list for barcode selling. One catalog RPC on entry; no background reads.
const cafeteriaProducts=lazyWorkspace('cafeteria-products','Cafeteria Products',()=>import('./lib/cafeteria-products.js'),m=>m.createCafeteriaProducts({
 api,heading,icon,toast,
 isAdmin:()=>state.staff?.role==='admin',owner:()=>api.getSession()?.user?.id,
 rerender:()=>{if(state.tab==='cafeteria-products'&&api.getSession()?.access_token&&!autoRefreshRunning)render()},
 // Add/Edit product is a pop-up. On a computer a new product starts in the barcode box, ready for the scanner.
 showEditor:()=>{openModal('product-form');if(cafeteriaProducts.getState().form?.isNew&&!mobileNavigationViewport.matches)cafeteriaProducts.focusBarcode();},
 hideEditor:()=>{if(state.modal?.type==='product-form')closeModal({force:true});}
}));
const shiftHandover=lazyWorkspace('cafeteria-finances','Shift Handover & Cash Check',()=>import(`./lib/cafeteria-shift-handover.js?v=${assetVersion}`),m=>m.createCafeteriaShiftHandover({
 api,amount,today,toast,
 staff:()=>state.staff,isAdmin:()=>state.staff?.role==='admin',
 rerender:()=>{if(state.tab==='cafeteria-finances'&&api.getSession()?.access_token&&!autoRefreshRunning)render()}
}));
const reminderNameMemory=reminderNameMemoryModule.createReminderNameMemory(api);
const reminderTemplateStore=reminderTemplatesModule.createReminderTemplateStore(api);
let reminderEditor=null,reminderEditorBusy=false;
const loadSharedReminderTemplates=()=>reminderTemplateStore.load();
const loadSharedReminderStatus=async row=>{
 if(!staffPermission('reminders_view'))throw Error('Reminders access required.');
 const rows=await api.listAll('manual_whatsapp_reminder_confirmations','reservation_id=eq.'+encodeURIComponent(row.id),{select:'booking_revision,confirmed_at,confirmed_business_date,confirmed_start_time,confirmed_sport,confirmed_customer_name',cache:false});
 return rows[0]||null;
};
// The basket must always show what will be charged, so the Sell tab is drawn even while a
// background refresh runs (skipping it hid new items, and could hold up the next customer).
function drawSell(){
 if(state.tab!=='cafeteria-finances'||!api.getSession()?.access_token)return false;
 if(!autoRefreshRunning){render();return true;}
 const field=document.activeElement,id=field?.id,caret=field?.selectionStart??null;
 autoRefreshRunning=false;
 try{render();}finally{autoRefreshRunning=true;}
 if(id?.startsWith('pos-')&&document.activeElement?.id!==id)focusPosField(id,caret);
 return true;
}
// Full screen for the Sell tab (Jad, 2026-12-30): fills the screen and hides everything except
// selling (styles/consignment.css). iPhones have no browser full screen; the page still clears.
let sellFullscreen=false;
function setSellFullscreen(on){
 sellFullscreen=on;
 const root=document.documentElement;
 root.classList.toggle('po-sell-full',on);
 if(on&&!document.fullscreenElement)Promise.resolve(root.requestFullscreen?.()).catch(()=>{});
 else if(!on&&document.fullscreenElement)Promise.resolve(document.exitFullscreen()).catch(()=>{});
 if(drawSell())window.scrollTo({top:0,behavior:'instant'});
 schedulePosBasketFit();
}
// Esc leaves the browser's full screen: bring the rest of the page back too.
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&sellFullscreen)setSellFullscreen(false);});
// Sell tab (barcode checkout) inside Cafeteria Finances; its code loads only when used.
const cafeteriaPos=lazyWorkspace('cafeteria-finances','Sell',()=>import(`./lib/cafeteria-pos.js?v=${assetVersion}`),m=>m.createCafeteriaPos({
 api,toast,owner:()=>api.getSession()?.user?.id,
 canSell:()=>staffPermission('cafeteria-finances_add'),
 canDebt:()=>staffPermission('debts_view')&&staffPermission('debts_add'),
 canView:()=>staffPermission('cafeteria-finances_view'),
 canVoid:()=>staffPermission('cafeteria-finances_delete'),
 rerender:()=>drawSell(),fullscreen:()=>sellFullscreen,
 // Drawn shortly after typing in a search box pauses: keep the cursor where it was.
 redrawTyping:()=>{
  const field=document.activeElement,id=field?.id,caret=field?.selectionStart??null;
  if(!drawSell())return;
  if(['pos-scan','pos-quick-filter'].includes(id))focusPosField(id,caret);
 },
 // The next customer starts by itself after a sale: redraw only while the invoice is on screen.
 onNextCustomer:()=>{
  if(!document.querySelector('.pos-next'))return;
  drawSell();
  if(!state.modal&&!state.globalSearchOpen&&cafeteriaPos.getState()?.scanner)focusPosField('pos-scan');
 }
}));
// Open tabs: save a pending change before the phone sleeps; on return, look for tabs
// other phones opened (at most once a minute, only after the Sell tab was used).
document.addEventListener('visibilitychange',()=>{
 if(!state.staff)return;
 if(document.hidden){void cafeteriaPos.flushTab().catch(()=>{});return;}
 if(state.tab==='cafeteria-finances'&&cafeteriaPos.getState()?.tabs)void cafeteriaPos.loadTabs();
});
function focusPosField(id,caret=null){
 const field=document.getElementById(id);if(!field)return;
 field.focus({preventScroll:true});
 if(caret!==null&&typeof field.setSelectionRange==='function'){try{field.setSelectionRange(caret,caret)}catch{}}
}
const cafeteriaFinances=cafeteriaFinanceModule.createCafeteriaFinances({
 api,heading,icon,amount,today,addDays,pos:cafeteriaPos,sellAllowed:()=>staffPermission('cafeteria-finances_add'),
 rerender:()=>{if(['cafeteria-finances','court-timetable'].includes(state.tab)&&api.getSession()?.access_token&&!autoRefreshRunning)render()},
 toast,isAdmin:()=>state.staff?.role==='admin',
 canVoid:()=>['admin','staff'].includes(state.staff?.role),
 exportArabicPdf:(data,preview)=>arabicDailyPdf.previewArabicDailySheet(data,preview),
 prepareArabicPdf:arabicDailyPdf.makeArabicDailySheetPdf,
 makeArabicShareFile:arabicDailyPdf.arabicPdfShareFile,canShareArabicPdf:arabicDailyPdf.canShareArabicPdf,shareArabicPdf:arabicDailyPdf.shareArabicPdfFile,downloadArabicPdf:arabicDailyPdf.downloadArabicPdfBlob,
 renderShiftHandover:(day,editable)=>shiftHandover.page(day,editable),
 onShiftDateChanged:day=>{void shiftHandover.load(day)},
 isFinancePage:()=>state.tab==='cafeteria-finances',
 debtReminderFor,canSettleDebt,debtReminderUnavailable:()=>debtReminder.unavailable(),
 privateBalanceFor,privateBalanceAllowed,privateSettlementAllowed,privateBalanceUnavailable:()=>privateBalanceStore.unavailable(),
 canSyncMatchpoint:()=>staffPermission('court-timetable_manage'),
 reservationBenefits:{teamAllowed:()=>staffPermission('team_add'),otherAllowed:()=>staffPermission('other_add'),
  rules:{getWeeklyStatus,otherBenefitStatus:otherBenefitsModule.otherBenefitStatus,benefitRuleLabel:otherBenefitsModule.benefitRuleLabel},
  // Lists already in memory catch up with the new game; otherwise they load when their page opens.
  onRecorded:tables=>{if(initialSharedDataReady)void loadData(false,{background:true,tables});}},
 reminderAllowed:()=>staffPermission('reminders_view'),loadReminderTemplates:loadSharedReminderTemplates,loadReminderStatus:loadSharedReminderStatus,reminderNameMemory,
 reminderContacts:()=>privateBalanceAllowed()&&state.privateLoaded?{clients:state.privateClients,coaches:state.privateCoaches}:{},
 openBookingInCourts:async(id,sport,day)=>{
  if(!canAccessTab('court-timetable',state.staff?.role))throw Error('Courts page access required to review other reservation dates.');
  await navigateToTab('court-timetable');
  if(state.tab==='court-timetable')await cafeteriaFinances.openSearchReservation(id,sport,day);
 }
});
const remindersPage=lazyWorkspace('reminders','WhatsApp Reminders',()=>import(`./lib/reminders-page.js?v=${assetVersion}`),m=>m.createRemindersPage({
 api,today,addDays,heading,icon,toast,
 allowed:()=>canAccessTab('reminders',state.staff?.role),privateAllowed:privateBalanceAllowed,loadTemplates:loadSharedReminderTemplates,reminderNameMemory,
 cachedContacts:()=>privateBalanceAllowed()&&state.privateLoaded?{clients:state.privateClients,coaches:state.privateCoaches}:{},
 // Debt and bundle reminders reuse the shared debt/private datasets (no extra queries when already loaded).
 accountAllowed:kind=>kind==='debt'?staffPermission('debts_view'):kind==='bundle'||kind==='pt_debt'?privateBalanceAllowed():false,
 accountSource:kind=>kind==='debt'?(staffPermission('debts_view')&&state.debtLoaded&&!state.debtError?{people:state.debtPeople,entries:state.debtEntries}:null):kind==='bundle'||kind==='pt_debt'?(privateBalanceAllowed()&&state.privateLoaded&&!state.privateError?{clients:state.privateClients,entries:state.privateEntries}:null):null,
 accountEnsure:async(kind,force=false)=>{if(kind==='debt'&&(force||!state.debtLoaded))await loadDebtData();if((kind==='bundle'||kind==='pt_debt')&&(force||!state.privateLoaded))await loadPrivateClients();},
 rerender:()=>{if(state.tab==='reminders'&&api.getSession()?.access_token)render();}
}));
const cafeteriaTodo=lazyWorkspace('cafeteria-payments','To Do List',()=>import(`./lib/cafeteria-todo.js?v=${assetVersion}`),m=>m.createCafeteriaTodo({
 api,today,toast,
 isAdmin:()=>state.staff?.role==='admin',
 rerender:()=>{if(state.tab==='cafeteria-payments'&&api.getSession()?.access_token&&!autoRefreshRunning)render()}
}));
const cafeteriaPayments=lazyWorkspace('cafeteria-payments','Cafeteria Payments',()=>import(`./lib/cafeteria-payments.js?v=${assetVersion}`),m=>m.createCafeteriaPayments({
 api,heading,icon,amount,today,toast,
 isAdmin:()=>state.staff?.role==='admin',
 rerender:()=>{if(state.tab==='cafeteria-payments'&&api.getSession()?.access_token&&!autoRefreshRunning)render()}
}));
const tournamentManagement=lazyWorkspace('tournament','Tournament Management',()=>import(`./lib/tournament-management.js?v=${assetVersion}`),m=>m.createTournamentManagement({
 api,heading,icon,today,toast,
 rerender:()=>{if(state.tab==='tournament'&&api.getSession()?.access_token&&!autoRefreshRunning)render()},
 isAdmin:()=>state.staff?.role==='admin'
}));
const clubInsights=clubInsightsModule.createCashInsights({
 api,today,amount,renderIfVisible:tab=>{if(state.tab===tab&&api.getSession()?.access_token&&!autoRefreshRunning&&canAutoRender())render()}
});
const compareClubInsights=clubInsightsModule.createCashInsights({
 api,today,amount,renderIfVisible:tab=>{if(state.reportCompare&&state.tab===tab&&api.getSession()?.access_token&&!autoRefreshRunning&&canAutoRender())render()}
});
// Staff inactivity policy: six hours without user interaction logs out every open tab.
// Background database polling and token refreshes never extend this timer.
let lastKnownWeek=weekStart(todayBeirut());
let lastKnownMonth=monthKey(todayBeirut());
const IDLE_LIMIT_MS=6*60*60*1000;
const IDLE_ACTIVITY_KEY='padelon_staff_last_activity_v1';
const AUTH_STORAGE_KEY='padelon_auth_v1';
let lastActivityWrite=0;
let idleLogoutStarted=false;
function lastStaffActivity(){
 try{return Number(localStorage.getItem(IDLE_ACTIVITY_KEY))||0}catch{return 0}
}
function idleExpired(){
 const previous=lastStaffActivity();
 return !previous || Date.now()-previous>=IDLE_LIMIT_MS || previous>Date.now()+10000;
}
function beginStaffSession(){
 try{localStorage.setItem(IDLE_ACTIVITY_KEY,String(Date.now()));lastActivityWrite=Date.now()}catch{}
}
function clearStaffActivity(){
 try{localStorage.removeItem(IDLE_ACTIVITY_KEY)}catch{}
}
async function autoSignOut(){
 if(idleLogoutStarted || !api.getSession()?.access_token)return;
 idleLogoutStarted=true;
 clearStaffActivity();
 state.staff=null;
 reminderTemplateStore.reset();reminderNameMemory.reset();reminderEditor=null;reminderEditorBusy=false;remindersPage.reset();debtReminder.reset();privateBalanceStore.reset();cafeteriaFinances.reset();cafeteriaPayments.reset();cafeteriaTodo.reset();consignmentInventory.reset();cafeteriaProducts.reset();cafeteriaPos.reset();shiftHandover.reset();clubInsights.reset();compareClubInsights.reset();
 state.modal=null;state.globalSearchOpen=false;state.globalSearchQuery='';routeInitialized=false;
 // api.signOut clears the local authentication token before contacting Supabase.
 const remoteLogout=api.signOut();
 renderAuth('Signed out after 6 hours of inactivity. Please sign in again.');
 try{await remoteLogout}finally{idleLogoutStarted=false}
}
function activityFromStaff(){
 if(!api.getSession()?.access_token || idleLogoutStarted)return;
 // Coming back after thirty minutes is not activity that can revive an expired session.
 if(idleExpired()){void autoSignOut();return}
 const now=Date.now();
 if(now-lastActivityWrite<2000)return;
 try{localStorage.setItem(IDLE_ACTIVITY_KEY,String(now));lastActivityWrite=now}catch{}
}
function checkStaffInactivity(){
 if(api.getSession()?.access_token && idleExpired())void autoSignOut();
}
for(const eventName of ['pointerdown','pointermove','keydown','wheel','touchstart','scroll']){
 window.addEventListener(eventName,activityFromStaff,{passive:true,capture:true});
}
window.addEventListener('storage',event=>{
 if((event.key===AUTH_STORAGE_KEY || event.key===IDLE_ACTIVITY_KEY) && event.newValue===null && api.getSession()?.access_token){
  void autoSignOut();
 }
});
window.addEventListener('pageshow',checkStaffInactivity);
setInterval(checkStaffInactivity,5000);

function titleFor(){if(state.tab==='cluba-usage')return 'ClubA Usage';return state.tab==='order-counter'?'Order Counter':state.tab==='reem-items'?"Reem's Items List":tabs.find(x=>x[0]===state.tab)?.[1]||'Dashboard'}
function today(){return todayBeirut()}
function normalMembers(){return state.members.filter(m=>m.active&&!m.unlimited)}
function status(m,date=today()){const past=state.historyWeek!==weekStart(today())&&weekStart(date)===state.historyWeek?state.historyData:null;return getWeeklyStatus(m,date,state.balances,past?.games||state.games,past?.resets||state.resets);}
function selectedMatchmaker(){return state.matchmakers.find(x=>x.id===state.matchmakerId)||state.matchmakers[0]||null;}
function personMatchmakingRows(person){return state.finance.filter(g=>(g.matchmaker_id||LEGACY_MATCHMAKER_ID)===person.id)}
// Compatibility for installations that have not yet loaded matchmaker accounts.
function matchmakerRate(){return 1500}
const LEGACY_MATCHMAKING_SHARE_PERCENT=15;
function matchmakingFee(cents){return Math.round(Number(cents||0)*(LEGACY_MATCHMAKING_SHARE_PERCENT/100))}
function personFinancials(ym,person){
 return getMatchmakingFinance(personMatchmakingRows(person),ym);
}
function personStreak(person){return getMatchmakingCurrentStreak(personMatchmakingRows(person),today(),person)}
function commissionSettlement(ym,person=selectedMatchmaker()){
 const id=person?.id||LEGACY_MATCHMAKER_ID;
 const games=person?.id?personMatchmakingRows(person):state.finance.filter(g=>(g.matchmaker_id||LEGACY_MATCHMAKER_ID)===id);
 const earnedByMonth=new Map(),paymentsByMonth=new Map();
 for(const game of getMatchmakingStreakLedger(games)){
  const month=monthKey(game.played_on);
  if(month<=ym)earnedByMonth.set(month,(earnedByMonth.get(month)||0)+Number(game.commission_cents||0));
 }
 for(const payment of state.settlements){
  const month=monthKey(payment.month_key);
  if((payment.matchmaker_id||LEGACY_MATCHMAKER_ID)===id&&month<=ym)paymentsByMonth.set(month,payment);
 }
 const months=[...new Set([...earnedByMonth.keys(),...paymentsByMonth.keys(),ym])].sort();
 let carry=0;
 for(const month of months){
  const earned=roundCommission(earnedByMonth.get(month)||0,month),carryIn=roundCommission(carry,month),totalDue=carryIn+earned;
  const settlement=paymentsByMonth.get(month),closed=settlement?.status==='paid';
  const paid=closed?Number(settlement.amount_paid_cents||0):0;
  // Rounding here also absorbs the cents left when the exact amount was paid before rounding.
  carry=roundCommission(Math.max(0,totalDue-paid),month);
  if(month===ym){
   const past=ym<monthKey(today()),deferred=closed||past;
   return {earned,carryIn,totalDue,paid,carryOut:carry,closed,settlement,collectible:deferred?0:carry,
    status:carry>0?(deferred?'Carried forward':'Unpaid'):(closed?'Paid':'No balance')};
  }
 }
}
function payableCommissionCard(ym,person=selectedMatchmaker()){
 const b=commissionSettlement(ym,person);
 const detail=b.carryOut>0&&b.collectible===0?'Outstanding balance carried forward':b.closed?'Payment recorded': 'Includes unpaid commissions carried in';
 return summaryCard('Payable this month',amount(b.collectible),detail,'wallet');
}
function commissionSettlementPanel(ym,person=selectedMatchmaker()){
 const b=commissionSettlement(ym,person),next=monthLabel(shiftMonth(ym,1));
 const canEdit=state.staff?.role==='admin'&&(b.closed||ym===monthKey(today()));
 return `<div class="settlement"><div><strong>Monthly settlement · ${person?esc(person.name):monthLabel(ym)}</strong><small>${monthLabel(ym)} · ${b.closed?'Payment recorded on '+niceDay(b.settlement.paid_on||b.settlement.month_key):'No payment recorded'}</small><small>Carried in: ${amount(b.carryIn)} · Earned: ${amount(b.earned)} · Paid: ${amount(b.paid)}</small>${b.collectible===0&&b.carryOut>0?`<small>Carried forward to ${next}: ${amount(b.carryOut)}</small>`:''}</div><div class="inline-info">${tag(b.status,b.status==='Paid'||b.status==='No balance'?'green':'amber')}${canEdit?btn(icon('edit')+' '+(b.closed?'Edit Settlement':'Record Payment'),'settlement','btn-light'):''}</div></div>`;
}
function commissionModeLabel(person){return person?.commission_mode==='fixed'?`Fixed ${Number(person.commission_bps??2000)/100}%`:'Streak'}
function commissionPeriodLabel(rows){const fixed=[...new Set(rows.filter(r=>r.commission_mode==='fixed').map(r=>r.commissionBps/100))];const streak=rows.some(r=>r.commission_mode!=='fixed');return [...(streak?['Streak']:[]),...fixed.map(r=>`Fixed ${r}%`)].join(' + ')||'—';}
function financials(ym=state.month){
 const person=selectedMatchmaker();
 return person?personFinancials(ym,person):getMatchmakingFinance(state.finance,ym);
}
function navMarkup(mobile=false,scope=mobile?'mobile':'desktop'){const allowed=key=>canAccessTab(key,state.staff?.role);return renderNavigation(state.tab,icon,mobile,state.staff?.role==='admin',scope,allowed,staffPermission('reminders_view'))+(scope==='desktop'?mobileDockModule.renderMobileExtraLinks(state.tab,icon,allowed,'desktop'):'')}
function syncBrowserRoute(tab,{replace=false}={}){
 const hash=hashForTab(tab);
 if(tab==='tournament'&&window.location.hash.startsWith('#tournament/'))return;
 if(window.location.hash!==hash)
  window.history[replace?'replaceState':'pushState'](null,'',hash);
}
async function navigateToTab(tab){
 if(!api.getSession()?.access_token||!state.staff||!canAccessTab(tab,state.staff.role))return;
 const fromOverlay=mobileMenuOpen||state.globalSearchOpen||Boolean(document.activeElement?.closest('.po-mobile-dock'));
 if(state.globalSearchOpen)clearHistoricalSearch();
 if(mobileMenuOpen)setMobileMenuOpen(false,{restoreFocus:false});
 if(tab!==state.tab&&Object.hasOwn(accountViews,tab)){accountViews[tab]='directory';directoryScroll.clear(tab);}
 if(tab!==state.tab&&Object.hasOwn(pageViews,tab))pageViews[tab]=operationalLayoutModule.workspaceMode(tab,'',workspacePermissions());
 if(tab!==state.tab&&Object.hasOwn(orderViews,tab))orderViews[tab]='catalog';
 if(tab==='logs'&&state.tab!==tab)resetLogsWorkspace();
 if(tab==='cluba-usage'&&state.tab!==tab)resetClubAUsage();
 if(state.tab==='cafeteria-finances'&&tab!==state.tab)cafeteriaFinances.cancelPdfShare();
 if(tab!==state.tab&&(tab==='reminders'||state.tab==='reminders'))remindersPage.reset();
 if(tab!==state.tab&&state.tab==='reports')courtOccupancy.reset();
 if(tab!==state.tab&&state.tab==='reports')reportLedgerWanted=false;
 state.tab=tab;state.modal=null;state.globalSearchOpen=false;state.globalSearchQuery='';
 render();window.scrollTo({top:0,behavior:'instant'});
 if(fromOverlay)focusPageHeading();
 if(!initialSharedDataReady&&refreshPolicy.needsSharedData(tab)&&!state.loading){
  await loadData(false);
  return;
 }
 void refreshVisibleOrderCatalog(tab);
 if(debtReminderPage(tab))void loadDebtReminders();
 // Only load commission history on pages that actually calculate commissions.
 if(refreshPolicy.needsMatchmakingHistory(tab)){
  await loadMatchmakingHistory();
  if(state.tab!==tab||!api.getSession()?.access_token)return;
  render();
 }
 if(tab==='users')await loadUsersWorkspace();
 if(tab==='logs')await loadLogsWorkspace();
 if(tab==='reports'){void loadClubSources();await loadReport();}
 if(tab==='top-days'&&topDaysAccess()){topDays.open();render();await topDays.load();}
 if(tab==='court-heatmap'&&courtOccupancyAccess()){courtHeatmap.open();render();await courtHeatmap.load();}
 if(tab==='dashboard'&&completeDashboardAccess()){loadClubSources();void clubInsights.loadOverview(true);void dashboardAgendaStore.load();}
 if(tab==='team'){await refreshHistoricalWeekInBackground();if(state.tab===tab&&canAutoRender())render();}
 if(tab==='debts')await loadDebtData();
 if(tab==='consignment')await consignmentInventory.load();
 if(tab==='cafeteria-products')await cafeteriaProducts.load();
 if(tab==='private-clients')await loadPrivateClients();
 if(tab==='cafeteria-finances'){void cafeteriaPos.load();await Promise.all([cafeteriaFinances.load(true),shiftHandover.load(cafeteriaFinances.getDate())]);}
 if(tab==='court-timetable')await cafeteriaFinances.schedulerLoad(true);
 if(tab==='reminders')await remindersPage.load();
 if(tab==='cafeteria-payments')await Promise.all([cafeteriaPayments.load(),cafeteriaTodo.load()]);
 if(tab==='tournament')await tournamentManagement.load(true);
 if(tab==='settings'&&state.staff?.role==='admin'){
  await Promise.all([loadPrivateClients(),loadDebtData()]);
  if(state.tab==='settings'&&api.getSession()?.access_token)render();
 }
}
async function applyLocationRoute(){
 if(!routeInitialized||!api.getSession()?.access_token||!state.staff)return;
 const tab=resolveTabFromHash(window.location.hash,state.staff.role);
 if(window.location.hash!==hashForTab(tab))syncBrowserRoute(tab,{replace:true});
 if(tab!==state.tab)await navigateToTab(tab);
 else if(tab==='tournament'&&tournamentManagement.applyHashRoute(window.location.hash))render();
}
window.addEventListener('popstate',()=>{void applyLocationRoute().catch(err=>toast(err.message||'Navigation failed',true));});
window.addEventListener('hashchange',()=>{void applyLocationRoute().catch(err=>toast(err.message||'Navigation failed',true));});
function focusPageHeading(){
 const heading=app.querySelector('.workspace h1')||app.querySelector('.topbar-main');
 if(!heading)return;
 heading.tabIndex=-1;
 heading.focus({preventScroll:true});
}
function activeNavigationOverlay(){
 if(mobileMenuOpen)return app.querySelector('.mobile-drawer-panel');
 if(state.globalSearchOpen)return app.querySelector('.global-search-dialog');
 if(state.modal)return app.querySelector('#modal-root .modal');
 return null;
}
function overlayTabStops(overlay){
 return [...overlay.querySelectorAll('button,input,a[href],select,textarea,[tabindex]')]
  .filter(control=>control.tabIndex>=0&&!control.matches(':disabled')&&control.getClientRects().length);
}
function updateNavigationInert(){
 const layout=app.querySelector('.app-layout');
 if(!layout)return;
 layout.inert=Boolean(state.globalSearchOpen||state.modal);
 for(const background of app.querySelectorAll('.app-layout > .sidebar,.app-layout > .main,#modal-root'))
  background.inert=mobileMenuOpen;
}
function closeGlobalSearch(){
 const opener=commandOpen?'command-open':'global-search-open';
 clearHistoricalSearch();
 state.globalSearchOpen=false;state.globalSearchQuery='';commandOpen=false;
 render();
 app.querySelector('[data-action="'+opener+'"]')?.focus();
}
// Drawer operates in place so opening navigation never clears a half-filled form.
function setMobileMenuOpen(open,{restoreFocus=true}={}){
 mobileMenuOpen=Boolean(open);
 const drawer=app.querySelector('#mobile-drawer');
 if(!drawer)return;
 drawer.classList.toggle('is-open',mobileMenuOpen);
 drawer.setAttribute('aria-hidden',String(!mobileMenuOpen));
 if(mobileMenuOpen)drawer.removeAttribute('inert');
 else drawer.setAttribute('inert','');
 document.body.classList.toggle('mobile-menu-open',mobileMenuOpen);
 updateNavigationInert();
 const trigger=app.querySelector('[data-action="mobile-menu-toggle"]');
 trigger?.setAttribute('aria-expanded',String(mobileMenuOpen));
 if(mobileMenuOpen)drawer.querySelector('.mobile-menu-close')?.focus();
 else if(restoreFocus)trigger?.focus();
}
// The shared bottom navigation stays available when resizing between desktop and mobile.
let drawerGesture=null;
function gesturePoint(e){return {id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};}
document.addEventListener('pointerdown',e=>{
 if(!mobileMenuOpen||!e.isPrimary||e.pointerType==='mouse'||!e.target.closest('.mobile-drawer-header')||e.target.closest('button,a,input'))return;
 drawerGesture=gesturePoint(e);
},{passive:true});
document.addEventListener('pointerup',e=>{
 if(!drawerGesture)return;
 const start=drawerGesture;drawerGesture=null;
 if(mobileMenuOpen&&nativeWorkspaceModule.isDrawerDismissGesture(start,gesturePoint(e)))setMobileMenuOpen(false);
},{passive:true});
document.addEventListener('pointercancel',()=>{drawerGesture=null;},{passive:true});
function toggleDesktopSidebar(){
 // Change layout in place to preserve forms, drafts, and scroll positions.
 sidebarCollapsed=!sidebarCollapsed;
 try{storeSidebarCollapsed(window.localStorage,sidebarCollapsed)}catch{}
 const layout=app.querySelector('.app-layout');
 if(!layout)return;
 layout.classList.toggle('sidebar-collapsed',sidebarCollapsed);
 const control=layout.querySelector('[data-action="sidebar-toggle"]');
 if(!control)return;
 const label=sidebarToggleLabel(sidebarCollapsed);
 control.setAttribute('aria-label',label);
 control.setAttribute('title',label);
 control.setAttribute('aria-expanded',String(!sidebarCollapsed));
 control.innerHTML=icon(sidebarCollapsed?'chevronRight':'chevronLeft');
}
let searchCategory='all',searchRecent=[],searchOpened=[],searchRemote=[],searchRemoteBusy=false,searchRemoteKey='',searchRemoteError='',searchGeneration=0,searchCursor=-1,searchOwner='',searchTimer=null,searchOffset=0,searchHasMore=false,searchEverywhere=false,searchMoreTables=[],searchRange={from:'',to:''};
const searchKindAllowed=kind=>!smartSearch.SEARCH_TABS[kind]||canAccessTab(smartSearch.SEARCH_TABS[kind],state.staff?.role);
const searchAllowedKinds=()=>Object.keys(smartSearch.SEARCH_TABS).filter(searchKindAllowed);
const SEARCH_ACTIONS=[['court-timetable','Open reservations','calendar','court booking reservation'],['private-clients','Add private client','plus','new client', 'private-add-client'],['debts','Add cafeteria account','plus','new debt customer','debt-new-person'],['reports','Open daily report','download','daily report'],['cafeteria-finances','Open daily finances','coins','transaction cash whish']];
function clearHistoricalSearch({cache=false}={}){
 clearTimeout(searchTimer);searchTimer=null;searchGeneration++;searchRemote=[];searchRemoteKey='';searchRemoteBusy=false;searchRemoteError='';searchOffset=0;searchHasMore=false;searchMoreTables=[];
 if(cache)api.invalidateReadCache?.();
}
function historyCandidate(source,r){
 if(source.kind==='transaction'){
  const whish=source.table==='whish_ledger_entries',category=String(r.category||r.entry_type||'').replace(/_/g,' ');
  return {kind:'transaction',id:r.id,title:r.name||category||'Transaction',sub:[r.entry_date,whish?'Whish':category,amount(Number(r.amount_cents))].filter(Boolean).join(' · '),date:r.entry_date,keywords:category,amountCents:Number(r.amount_cents),source:whish?'whish':'cashbook'};
 }
 if(source.kind==='reservation')return {kind:'reservation',id:r.id,title:r.customer_name||'Reservation',sub:[r.business_date,r.sport||'padel',courtTitle(r.court_number),String(r.booking_start_time||'').slice(0,5),r.status].filter(Boolean).join(' · '),date:r.business_date,phone:r.external_phone,sport:r.sport||'padel'};
 if(source.kind==='matchmaking'){
  const settlement=source.table==='nazih_settlements',person=state.matchmakers.find(p=>p.id===r.matchmaker_id)?.name||'Matchmaker';
  return {kind:'matchmaking',id:r.id,title:settlement?person+' · Commission settlement':r.players||person+' · Matchmaking game',sub:[settlement?(r.paid_on||r.month_key):r.played_on,person,settlement?r.status:'Court revenue',amount(Number(settlement?r.amount_paid_cents:r.amount_cents))].filter(Boolean).join(' · '),date:settlement?(r.paid_on||r.month_key):r.played_on,amountCents:Number(settlement?r.amount_paid_cents:r.amount_cents),period:settlement?r.month_key:r.played_on,matchmakerId:r.matchmaker_id,keywords:'matchmaking commission',source:source.table};
 }
 if(source.kind==='payable')return {kind:'payable',id:r.id,title:r.title,sub:[r.payee,'Payment obligation',amount(Number(r.total_cents))].join(' · '),amountCents:Number(r.total_cents),date:String(r.created_at||'').slice(0,10)};
 return {kind:source.kind,id:r.id,title:r.name,sub:(source.kind==='private'?'Private Sessions'+(r.client_code?' · ID '+r.client_code:''):'Cafeteria Debts')+(r.active?'':' · Inactive'),phone:r.contact,clientId:r.client_code,keywords:r.arabic_name};
}
function queueHistoricalSearch({everywhere=false}={}){
 searchEverywhere=everywhere;
 clearHistoricalSearch();
 const q=state.globalSearchQuery.trim(),kind=searchCategory;
 if(!state.globalSearchOpen||!smartSearch.historicalSearchRequests(q,kind,today(),addDays,{role:state.staff?.role,privateLoaded:state.privateLoaded,debtLoaded:state.debtLoaded,everywhere:searchEverywhere,matchmakers:state.matchmakers,allowedKinds:searchAllowedKinds(),range:searchRange}).length){updateGlobalSearchResults();return;}
 searchRemoteBusy=true;updateGlobalSearchResults();
 searchTimer=setTimeout(()=>{searchTimer=null;void runHistoricalSearch();},smartSearch.HISTORY_DEBOUNCE_MS);
}
async function runHistoricalSearch(more=false){
 if(!state.globalSearchOpen||!state.staff||!api.getSession()?.access_token)return;
 const q=state.globalSearchQuery.trim(),kind=searchCategory,owner=api.getSession()?.user?.id,generation=++searchGeneration;
 const offset=more?searchOffset+smartSearch.HISTORY_PAGE_SIZE:0;
 const sources=smartSearch.historicalSearchRequests(q,kind,today(),addDays,{role:state.staff.role,offset,privateLoaded:state.privateLoaded,debtLoaded:state.debtLoaded,everywhere:searchEverywhere,onlyTables:more?searchMoreTables:null,matchmakers:state.matchmakers,allowedKinds:searchAllowedKinds(),range:searchRange});
 if(!sources.length){searchRemoteBusy=false;updateGlobalSearchResults();return;}
 searchRemoteBusy=true;searchRemoteError='';updateGlobalSearchResults();
 try{
  const responses=await Promise.allSettled(sources.map(s=>typeof api.historicalSearchRead==='function'?api.historicalSearchRead(s.table,s.path):api.request('GET',s.path)));
  if(generation!==searchGeneration||owner!==api.getSession()?.user?.id||!state.globalSearchOpen)return;
  const result={rows:[],moreTables:[],failed:0};
  responses.forEach((response,i)=>{
   if(response.status!=='fulfilled'||!Array.isArray(response.value)){result.failed++;return;}
   if(response.value.length>smartSearch.HISTORY_PAGE_SIZE)result.moreTables.push(sources[i].table);
   result.rows.push(...response.value.slice(0,smartSearch.HISTORY_PAGE_SIZE).map(r=>historyCandidate(sources[i],r)));
  });
  if(generation!==searchGeneration||owner!==api.getSession()?.user?.id||!state.globalSearchOpen)return;
  searchRemote=more?[...searchRemote,...result.rows]:result.rows;searchOffset=offset;searchMoreTables=result.moreTables;searchHasMore=searchMoreTables.length>0;
  searchRemoteKey=q;searchRemoteError=result.failed?'Some historical sources could not be searched. Retry to check them.':'';
 }catch(err){if(generation===searchGeneration)searchRemoteError='Historical search failed. Retry.';}
 finally{if(generation===searchGeneration){searchRemoteBusy=false;updateGlobalSearchResults();}}
}
function resetSearchSession(){
 const owner=String(api.getSession()?.user?.id||'');
 if(owner!==searchOwner){searchOwner=owner;searchRecent=[];searchOpened=[];clearHistoricalSearch({cache:true});}
}
function searchBalance(n){return n>0?'unpaid owing '+amount(n):n<0?'credit '+amount(-n):'settled paid';}
function globalSearchCandidates(){
 const out=[];
 if(!state.staff||!api.getSession()?.access_token)return out;
 for(const [id,title,ico] of [...tabs,['order-counter','Order List','list'],['reem-items',"Reem's Items List",'list'],['cluba-usage','ClubA Usage','package']])if(canAccessTab(id,state.staff.role))out.push({kind:'page',id,title,sub:'Go to page',ico});
 for(const [tab,title,ico,keywords,action] of SEARCH_ACTIONS)if(canAccessTab(tab,state.staff.role))out.push({kind:'action',id:title,tab,title,sub:'Quick action',ico,keywords,action});
 for(const m of state.members.filter(m=>m.active))out.push({kind:'team',id:m.id,title:m.name,sub:groupLabel(m.team_category),keywords:m.name_ar,phone:m.phone||m.contact});
 for(const p of state.special.filter(p=>p.active))out.push({kind:'other',id:p.id,title:p.name,sub:'Other Benefits',phone:p.phone||p.contact});
 if(state.privateLoaded&&!state.privateError){
  for(const c of state.privateClients.filter(c=>!c.deleted_at)){
   const balance=privateClientBalance(c);
   out.push({kind:'private',id:c.id,title:c.name,sub:'Private Sessions'+(c.client_code?' · ID '+c.client_code:'')+' · '+searchBalance(-balance)+(c.active?'':' · Inactive'),keywords:[c.arabic_name,c.name_ar,'client private session'].join(' '),phone:c.contact||c.phone,clientId:c.client_code});
  }
 }
 if(state.debtLoaded&&!state.debtError){
  for(const p of state.debtPeople.filter(p=>!p.deleted_at)){
   out.push({kind:'debt',id:p.id,title:p.name,sub:'Cafeteria Debts · '+searchBalance(debtOutstanding(p.id))+(p.active?'':' · Inactive'),keywords:'debt account customer client',phone:p.contact||p.phone});
  }
 }
 const cached=cafeteriaFinances.searchSnapshot?.()||{date:today(),transactions:[],reservations:[]};
 const reservations=new Map([...(state.privateLoaded?state.privateBookings:[]),...(Array.isArray(cached.reservations)?cached.reservations:[])].filter(r=>r.id&&r.status!=='cancelled').map(r=>[r.id,r]));
 for(const r of reservations.values()){
  const client=state.privateLoaded?state.privateClients.find(c=>c.id===r.private_client_id):null;
  const title=r.customer_name||client?.name||'Reservation',sport=r.sport||'padel',date=r.business_date;
  out.push({kind:'reservation',id:r.id,title,sub:[date,sport,courtTitle(r.court_number),String(r.booking_start_time||'').slice(0,5),r.status].filter(Boolean).join(' · '),date,sport,phone:r.external_phone,keywords:'court reservation '+(r.booking_type||'')+' '+(client?.name||'')});
 }
 for(const r of (Array.isArray(cached.transactions)?cached.transactions:[]).filter(r=>r.id&&!r.voided_at)){
  out.push(historyCandidate({kind:'transaction',table:'cafeteria_finance_entries'},{...r,entry_date:r.entry_date||cached.date}));
 }
 for(const r of (cached.whish||[]).filter(r=>r.id&&!r.voided_at&&!r.source_cafeteria_debt_entry_id))out.push(historyCandidate({kind:'transaction',table:'whish_ledger_entries'},r));
 const unique=new Map(searchRemote.map(c=>[c.kind+':'+c.id,c]));for(const c of out)unique.set(c.kind+':'+c.id,c);return [...unique.values()].filter(c=>searchKindAllowed(c.kind));
}
function searchHighlight(value){
 const raw=String(value??''),terms=state.globalSearchQuery.trim().split(/\s+/).filter(t=>t.length>=2).slice(0,8);
 if(!terms.length)return esc(raw);
 const pattern=terms.map(t=>t.replace(/[.*+?^$(){}|[\]\\]/g,c=>'\\'+c)).join('|');
 const re=new RegExp('('+pattern+')','giu');
 return raw.split(re).map((part,i)=>i%2?'<mark>'+esc(part)+'</mark>':esc(part)).join('');
}
function searchResultHTML(c,index=0){
 const icons={team:'users',other:'gift',private:'users',debt:'wallet',reservation:'calendar',transaction:'coins',payable:'wallet',matchmaking:'wallet',page:'grid',action:'spark'};
 return '<button type="button" class="global-search-result'+(searchCursor===index?' search-selected':'')+'" data-action="global-search-open-result" data-kind="'+esc(c.kind)+'" data-id="'+esc(c.id)+'"><span class="global-search-result-icon">'+icon(c.ico||icons[c.kind]||'search')+'</span><span><strong>'+searchHighlight(c.title)+'</strong><small>'+searchHighlight(c.sub)+'</small></span>'+icon('arrow')+'</button>';
}
function globalSearchResultsHTML(){
 const q=state.globalSearchQuery.trim(),candidates=globalSearchCandidates();
 const filters='<div class="smart-search-filters" role="group" aria-label="Search categories">'+smartSearch.SEARCH_GROUPS.filter(([id])=>searchKindAllowed(id)).map(([id,label])=>'<button type="button" data-action="global-search-filter" data-kind="'+id+'" aria-pressed="'+(searchCategory===id)+'">'+esc(label)+'</button>').join('')+'</div>';
 const title=t=>'<div class="smart-search-label">'+esc(t)+'</div>';
 let content='',index=0;
 if(!q&&searchCategory==='all'&&!searchRange.from&&!searchRange.to){
  content+=title('Quick actions')+'<div class="smart-search-quick">'+candidates.filter(c=>c.kind==='action').map(c=>searchResultHTML(c,index++)).join('')+'</div>';
  const pinned=searchPinned().map(id=>candidates.find(c=>c.kind==='page'&&c.id===id)).filter(Boolean);
  if(pinned.length)content+=title('Pinned pages')+pinned.map(c=>searchResultHTML(c,index++)).join('');
  if(searchOpened.length){const recent=searchOpened.map(k=>candidates.find(c=>c.kind+':'+c.id===k)).filter(Boolean);if(recent.length)content+=title('Recently opened')+recent.map(c=>searchResultHTML(c,index++)).join('');}
  if(searchRecent.length)content+=title('Recent searches')+searchRecent.map(v=>'<button class="smart-search-recent" type="button" data-action="global-search-recent" data-query="'+esc(v)+'">'+icon('clock')+'<span>'+esc(v)+'</span></button>').join('');
  content+=title('Browse pages')+candidates.filter(c=>c.kind==='page').map(c=>searchResultHTML(c,index++)).join('');
 }else{
  const query=smartSearch.expandSearch(q,today(),addDays);
  const filtered=candidates.filter(c=>smartSearch.matchesSearchFilters(c,q,searchRange));
  const local=smartSearch.rankSearch(filtered,Object.keys(smartSearch.searchIntent(q)).length?'':query,searchCategory);
  const historical=searchRemote.filter(c=>searchKindAllowed(c.kind)&&smartSearch.matchesSearchFilters(c,q,searchRange)).filter(c=>searchCategory==='all'||searchCategory===c.kind||(searchCategory==='transaction'&&c.kind==='payable'));
  const results=[...new Map([...local,...historical].map(c=>[c.kind+':'+c.id,c])).values()].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||a.title.localeCompare(b.title));
  const kinds=[...new Set(results.map(c=>c.kind))];
  content+=results.length?kinds.map(k=>title(smartSearch.SEARCH_GROUPS.find(g=>g[0]===k)?.[1]||k)+results.filter(c=>c.kind===k).map(c=>searchResultHTML(c,index++)).join('')) .join(''):'<div class="global-search-hint">No matches in the searched categories. Try another name or Search Everywhere.</div>';
 }
 const missing=!state.privateLoaded||!state.debtLoaded;
 if((!q||/\b(unpaid|owing|credit|settled|balance|balances)\b/i.test(q))&&(searchKindAllowed('private')||searchKindAllowed('debt'))&&(missing||state.privateLoading||state.debtLoading))content+='<div class="global-search-hint">'+(state.privateLoading||state.debtLoading?'Loading client directories…':'Balance and status filters require account balances. <button type="button" class="smart-search-link" data-action="global-search-load">Load account balances</button>')+'</div>';
 if(!q&&(searchRange.from||searchRange.to)&&searchCategory==='all')content+='<div class="global-search-hint">Select a category or enter a search term to search the selected dates.</div>';
 if(q||searchRange.from||searchRange.to){
  const scopes=smartSearch.historicalSearchScope(q,searchCategory,searchEverywhere);
  if(!scopes.includes('all'))content+='<div class="global-search-hint">Searching '+esc(scopes.map(k=>smartSearch.SEARCH_GROUPS.find(g=>g[0]===k)?.[1]||k).join(', '))+' first. <button type="button" class="smart-search-link" data-action="global-search-everywhere">Search Everywhere</button></div>';
  if(searchRemoteBusy)content+='<div class="global-search-hint" role="status">Searching historical records…</div>';
  else if(searchRemoteError)content+='<div class="global-search-hint">'+esc(searchRemoteError)+' <button class="smart-search-link" data-action="global-search-retry">Retry historical search</button></div>';
  else if(searchRemoteKey===q&&(q||searchCategory!=='all'))content+='<div class="global-search-hint" role="status">Historical search complete'+(searchHasMore?' · More results available':'')+'</div>';
  else if(q.length<3&&!searchRange.from&&!searchRange.to)content+='<div class="global-search-hint">Type at least 3 characters to search historical records.</div>';
  if(searchHasMore&&!searchRemoteBusy&&!searchRemoteError)content+='<button class="smart-search-link" data-action="global-search-more">Load more historical results</button>';
 }
 return filters+'<div class="smart-search-content">'+content+'</div>';
}
function searchPinned(){try{return JSON.parse(localStorage.getItem('po-search-pins:'+searchOwner)||'[]').filter(x=>typeof x==='string').slice(0,8)}catch{return [];}}
function toggleSearchPin(){const pins=searchPinned(),tab=state.tab;if(!canAccessTab(tab,state.staff.role))return;try{localStorage.setItem('po-search-pins:'+searchOwner,JSON.stringify(pins.includes(tab)?pins.filter(x=>x!==tab):[tab,...pins].slice(0,8)))}catch{}}
function updateGlobalSearchResults(){
 const box=document.getElementById('global-search-results');
 if(box&&state.globalSearchOpen){searchCursor=-1;box.innerHTML=globalSearchResultsHTML();}
}
// Command box (admins only). It shares the search dialog; its code loads on first use.
let commandBox=null,commandBoxPending=null,commandOpen=false;
function ensureCommandBox(){
 if(commandBox)return Promise.resolve(commandBox);
 commandBoxPending??=Promise.all([import(`./lib/command-box.js?v=${assetVersion}`),import(`./lib/command-host.js?v=${assetVersion}`),import(`./lib/command-catalog.js?v=${assetVersion}`),import(`./lib/command-parse.js?v=${assetVersion}`)])
  .then(([box,hostModule,catalog,parse])=>commandBox=box.createCommandBox({catalog,parse,search:smartSearch,host:hostModule.createCommandHost({
   app,state,icon,toast,render,amount,niceDay,today,addDays,handleAction,openModal,navigateToTab,canAccessTab,normalize:smartSearch.normalizeSearch,
   setOpen:open=>{commandOpen=open;state.globalSearchOpen=open;state.globalSearchQuery='';},
   pages:()=>[...tabs,['order-counter','Order List','list'],['reem-items',"Reem's Items List",'list'],['cluba-usage','ClubA Usage','package']],
   privateBalance:privateClientBalance,debtBalance:debtOutstanding,courtSports:courtSportsModule,loadPrivateClients,loadDebtData,
   finances:cafeteriaFinances,payments:cafeteriaPayments,todo:cafeteriaTodo,consignment:consignmentInventory,products:cafeteriaProducts,users:usersWorkspace
  })})).catch(()=>{commandBoxPending=null;throw Error('The command box could not load. Check your connection and try again.');});
 return commandBoxPending;
}
function globalSearchOverlay(){
 if(!state.globalSearchOpen)return '';
 if(commandOpen&&commandBox&&state.staff?.role==='admin')return commandBox.html();
 return `<div class="global-search-layer"><div class="global-search-backdrop" data-action="global-search-close"></div><section class="global-search-dialog" role="dialog" aria-modal="true" aria-label="Search across PADEL ON"><div class="global-search-header">${icon('search')}<input id="global-search-input" placeholder="Name, phone, ID:130, $25, expenses…" autocomplete="off" spellcheck="false" value="${esc(state.globalSearchQuery)}" aria-label="Search PADEL ON"/><button type="button" class="btn btn-light btn-icon" data-action="global-search-close" aria-label="Close search">${icon('close')}</button></div><div class="smart-search-filters smart-search-date-range" role="group" aria-label="Date range"><label>From <input id="search-from" type="date" value="${esc(searchRange.from)}"></label><label>To <input id="search-to" type="date" value="${esc(searchRange.to)}"></label><button type="button" class="btn btn-light" data-action="global-search-dates">Apply dates</button><button type="button" class="btn btn-light" data-action="global-search-clear-dates">Clear</button></div><div id="global-search-results" class="global-search-results">${globalSearchResultsHTML()}</div><div class="global-search-footer"><span>↑ ↓ Navigate · Enter Open · Esc Close</span>${state.staff?.role==='admin'?'<button type="button" class="smart-search-link" data-action="command-open">Command box</button>':''}<button type="button" class="smart-search-link" data-action="global-search-pin">${searchPinned().includes(state.tab)?'Unpin current page':'Pin current page'}</button></div></section></div>`;
}
function syncIndicatorMarkup(){
 const info=staffRealtimeModule.syncStatusInfo(api.getNetworkDiagnostics?.().status,navigator.onLine!==false);
 return `<span class="po-sync-indicator" data-sync-status="${info.tone}" role="status" aria-label="${esc(info.label+'. '+info.detail)}" title="${esc(info.detail)}"><i aria-hidden="true"></i><span>${esc(info.label)}</span></span>`;
}
function updateSyncIndicator(status){
 const info=staffRealtimeModule.syncStatusInfo(status,navigator.onLine!==false);
 const node=app.querySelector('[data-sync-status]');
 if(!node)return;
 const changed=microModule.statusChanged(node.dataset.syncStatus,info.tone);
 node.dataset.syncStatus=info.tone;node.title=info.detail;node.setAttribute('aria-label',info.label+'. '+info.detail);
 const label=node.querySelector('span');if(label&&label.textContent!==info.label)label.textContent=info.label;
 if(changed)animateSyncStatus(node);
}
function shell(){
 const name=state.staff?.display_name||state.staff?.email?.split('@')[0]||'Staff';
 return `<div class="app-layout po-v3-bottom-shell ${sidebarCollapsed?'sidebar-collapsed':''}"><aside class="sidebar" aria-label="Primary navigation"><div class="sidebar-panel"><div class="sidebar-header"><div class="sidebar-brand"><div class="brand"><img src="./assets/logo.svg?v=${assetVersion}" alt="PADEL ON"/></div><span class="brand-compact" aria-hidden="true">PO</span></div><button type="button" class="sidebar-toggle" data-action="sidebar-toggle" aria-controls="sidebar-menu" aria-label="${sidebarToggleLabel(sidebarCollapsed)}" title="${sidebarToggleLabel(sidebarCollapsed)}" aria-expanded="${!sidebarCollapsed}">${icon(sidebarCollapsed?'chevronRight':'chevronLeft')}</button></div><div class="brand-sub">Club management</div><nav class="menu" id="sidebar-menu" aria-label="Sections"><span class="po-v3-rail-marker" aria-hidden="true"></span>${navMarkup()}</nav><div class="menu-footer"><div class="sidebar-bottom">© ${new Date().getFullYear()} PADEL ON</div></div></div></aside><main class="main"><header class="topbar"><div class="topbar-identity"><div class="po-v3-header-brand"><span class="po-v3-brand-mark" aria-hidden="true"><img src="./assets/logo.svg?v=${assetVersion}" alt="" width="28" height="18"/></span><strong>Padel On</strong></div><div class="crumb">PADEL ON / ${esc(navSectionForTab(state.tab)?.label||"Club Management")}</div><div class="topbar-main">${titleFor()}</div></div><div class="top-right">${syncIndicatorMarkup()}${btn(icon('search')+'<span class="smart-search-trigger-text">Search anything</span><kbd>Ctrl K</kbd>','global-search-open','btn-light smart-search-trigger','aria-label="Search PADEL ON" title="Search PADEL ON (Ctrl+K)"')}${state.staff?.role==='admin'?btn(icon('spark')+'<span class="smart-search-trigger-text">Command</span>','command-open','btn-light smart-search-trigger command-trigger','aria-label="Command box" title="Command box (Ctrl+J)"'):''}${btn(icon('refresh'),'refresh','btn-light btn-icon','aria-label="Refresh data" title="Refresh data"')}${themeButton()}<div class="user-meta"><strong>${esc(name)}</strong><small>${esc(state.staff?.is_owner?'owner':state.staff?.role||'staff')} account</small></div><div class="avatar">${esc(initials(name))}</div></div></header><div data-page="${esc(state.tab)}" class="workspace po-v3-editorial ${state.tab==='private-clients'||state.tab==='debts'||state.tab==='consignment'||state.tab==='tournament'||state.tab==='court-timetable'?'workspace-wide':''}">${clubAlertsHTML()}${renderPage()}<div class="page-footer">PADEL ON · Beirut time</div></div>${mobileDockModule.renderMobileDock(state.tab,icon,tab=>canAccessTab(tab,state.staff?.role),mobileMenuOpen)}</main><div id="mobile-drawer" class="mobile-drawer ${mobileMenuOpen?'is-open':''}" aria-hidden="${!mobileMenuOpen}" ${mobileMenuOpen?'':'inert'}><button type="button" class="mobile-drawer-backdrop" data-action="mobile-menu-close" tabindex="-1" aria-hidden="true"></button><aside class="mobile-drawer-panel" role="dialog" aria-modal="true" aria-label="All workspaces"><div class="mobile-drawer-header"><img src="./assets/logo.svg?v=${assetVersion}" alt="PADEL ON"/><button class="mobile-menu-close" type="button" data-action="mobile-menu-close" aria-label="Close menu">${icon('close')}</button></div><div class="mobile-drawer-title">Workspace navigation</div><nav class="mobile-drawer-links" aria-label="All sections">${navMarkup(false,'drawer')}${mobileDockModule.renderMobileExtraLinks(state.tab,icon,tab=>canAccessTab(tab,state.staff?.role))}</nav><div class="mobile-drawer-account"><span class="avatar">${esc(initials(name))}</span><div><strong>${esc(name)}</strong><small>${esc(state.staff?.is_owner?'owner':state.staff?.role||'staff')} account</small></div></div></aside></div></div><div id="modal-root">${state.modal?modalMarkup():''}</div>${globalSearchOverlay()}`;
}
function heading(eyebrow,title,desc,actions=''){return `<div class="heading-row"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${desc}</p></div>${actions?`<div class="heading-actions">${actions}</div>`:''}</div>`}
function summaryCard(label,num,sub,ico,feature=false){return `<article class="summary-card ${feature?'feature':''}"><div class="card-top"><span class="label">${label}</span><span class="metric-icon">${icon(ico)}</span></div><div class="metric num">${num}</div><div class="submetric">${sub}</div></article>`}
function statusBadge(m,date=today()){if(m.unlimited)return tag('Unlimited','green');if(m.weekly_allowance===0)return tag('Allowance not set','amber');const r=status(m,date).remain;return r===0?tag('Exhausted','red'):r===1?tag('1 left','amber'):tag('Available','green')}
function progress(m,date=today()){const st=status(m,date);if(m.unlimited)return `<div class="unlimited">∞ Unlimited free games</div>`;if(m.weekly_allowance===0)return `<div class="unlimited">Weekly allowance not configured</div>`;const ratio=m.weekly_allowance?Math.min(100,st.used/m.weekly_allowance*100):100;const shade=st.remain===0?'red':st.remain===1?'amber':'';return `<div class="player-row"><div class="game-number num">${st.used} <span>/ ${m.weekly_allowance}</span></div><span class="game-caption">${st.remain} remaining</span></div><div class="progress"><div class="progress-bar ${shade}" style="width:${ratio}%"></div></div>`}
function memberCard(m,date=today()){const historical=weekStart(date)!==weekStart(today());return `<article class="member-card"><div class="member-top"><div class="player-avatar ${m.unlimited?'dark':''}">${esc(initials(m.name))}</div><div class="player-title"><strong title="${esc(m.name)}">${esc(m.name)}</strong><small>${esc(groupLabel(m.team_category))}</small></div>${statusBadge(m,date)}</div>${m.unlimited?`<div class="player-row"><div class="game-number">${status(m,date).used} <span>this week</span></div></div><div class="unlimited">∞ Unlimited free games</div>`:progress(m,date)}<div class="card-bottom">${historical?'<span class="tiny">Historical week · read-only</span>':btn(`${icon('plus')} Add Game`,'record-team','btn-soft',`data-id="${m.id}"`)}${btn(icon('clock'),'member-history','btn-light btn-icon history-button',`data-id="${m.id}" title="Game history" aria-label="History"`)}</div></article>`}
function recentActivity(max=6,filterName=''){
 const team=state.matches.filter(m=>!m.voided_at).map(m=>({key:m.id,type:m.benefit_type==='free'?'Free Game':'Half-Price',names:state.games.filter(g=>g.match_id===m.id&&!g.voided_at).map(g=>state.members.find(x=>x.id===g.member_id)?.name).filter(Boolean).join(', ')||'Team Game',date:m.played_on,ref:m.id,kind:'team'}));
 const special=state.specialGames.map(g=>({key:g.id,type:g.game_type==='free'?'Free Game':'Paid Game',names:state.special.find(x=>x.id===g.player_id)?.name||'Special Player',date:g.played_on,ref:g.id,kind:'other'}));
 return [...team,...special].filter(g=>!filterName||g.names.toLowerCase().includes(filterName.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,max);
}
// Club-wide reporting: monetary values are integer USD cents.
const MANAGEMENT_HIGH_DEBT_CENTS=10000;
function validPrivateEntries(){return state.privateEntries.filter(e=>!e.voided_at);}
function validCafeteriaEntries(){return state.debtEntries.filter(e=>!e.voided_at);}
function clubFinancialSnapshot(period,scope='month'){
 const inPeriod=date=>typeof date==='string'&&(scope==='day'?date===period:monthKey(date)===period);
 const sessions=state.privateLoaded&&!state.privateError?validPrivateEntries().filter(e=>e.entry_type==='session'&&inPeriod(e.entry_date)):null;
 const deposits=state.privateLoaded&&!state.privateError?validPrivateEntries().filter(e=>e.entry_type==='deposit'&&inPeriod(e.entry_date)):null;
 const cafeCharges=state.debtLoaded&&!state.debtError?validCafeteriaEntries().filter(e=>e.entry_type==='charge'&&inPeriod(e.entry_date)):null;
 const cafePayments=state.debtLoaded&&!state.debtError?validCafeteriaEntries().filter(e=>e.entry_type==='payment'&&!e.source_pos_refund_id&&inPeriod(e.entry_date)):null;
 const matchmaking=state.finance.filter(e=>!e.deleted_at&&inPeriod(e.played_on));
 const sum=(items,key)=>items?.reduce((total,row)=>total+Number(row[key]||0),0)??null;
 const privateCharges=sum(sessions,'session_fee_cents'),privatePaid=sum(sessions,'paid_cents'),privateTopups=sum(deposits,'deposit_cents');
 const cafeteriaCharges=sum(cafeCharges,'amount_cents'),cafeteriaPaid=sum(cafePayments,'amount_cents');
 const matchmakingCollected=sum(matchmaking,'amount_cents');
 // Court-linked matchmaking values are mirrored from existing court receipts.
 // They affect commission and matchmaking reporting, never add cash a second time.
 const matchmakingStandaloneCollected=sum(matchmaking.filter(row=>!row.source_reservation_id),'amount_cents');
 const matchmakingCourtValue=matchmakingCollected-matchmakingStandaloneCollected;
 const matchmakers=state.matchmakers.length?state.matchmakers:[{id:LEGACY_MATCHMAKER_ID,commission_bps:1500,name:'Legacy'}];
 const commissionTotal=matchmakers.reduce((total,p)=>total+(scope==='month'?getMatchmakingFinance(personMatchmakingRows(p),period).fee:getMatchmakingStreakLedger(personMatchmakingRows(p))
  .filter(e=>inPeriod(e.played_on)).reduce((sum,row)=>sum+Number(row.commission_cents||0),0)),0);
 const collected=privatePaid===null||privateTopups===null||cafeteriaPaid===null?null:privatePaid+privateTopups+cafeteriaPaid+matchmakingStandaloneCollected;
 return {sessions:sessions?.length??null,privateCharges,privatePaid,privateTopups,cafeteriaCharges,cafeteriaPaid,
  matchmakingCollected,matchmakingStandaloneCollected,matchmakingCourtValue,commissionTotal,collected,matchmakingGames:matchmaking.length,
  completed:privatePaid!==null&&cafeteriaPaid!==null};
}
function clubBalanceSnapshot(){
 const privateReady=state.privateLoaded&&!state.privateError,cafeReady=state.debtLoaded&&!state.debtError;
 const p=privateReady?state.privateClients.filter(c=>!c.deleted_at).map(c=>({person:c,balance:privateClientBalance(c)})):[];
 const c=cafeReady?state.debtPeople.filter(c=>!c.deleted_at).map(c=>({person:c,balance:debtOutstanding(c.id)})):[];
 return {privateReady,cafeReady,
  privateOwed:privateReady?p.reduce((n,x)=>n+Math.max(0,-x.balance),0):null,
  privateCredit:privateReady?p.reduce((n,x)=>n+Math.max(0,x.balance),0):null,
  cafeteriaOwed:cafeReady?c.reduce((n,x)=>n+Math.max(0,x.balance),0):null,
  cafeteriaCredit:cafeReady?c.reduce((n,x)=>n+Math.max(0,-x.balance),0):null,
  privateRows:p,cafeRows:c};
}
function managementAlerts(){
 const alerts=[],balances=clubBalanceSnapshot();
 if(balances){
  for(const x of balances.cafeRows.filter(x=>x.balance>=MANAGEMENT_HIGH_DEBT_CENTS).sort((a,b)=>b.balance-a.balance)){
   alerts.push({severity:'warning',subject:x.person.name,detail:(x.person.active?'':'Inactive account · ')+'Cafeteria balance owed: '+amount(x.balance),kind:'debt',id:x.person.id});
  }
  for(const x of balances.privateRows.filter(x=>x.balance<=-MANAGEMENT_HIGH_DEBT_CENTS).sort((a,b)=>a.balance-b.balance)){
   alerts.push({severity:'warning',subject:x.person.name,detail:(x.person.active?'':'Inactive client · ')+'Private coaching amount owed: '+amount(-x.balance),kind:'private',id:x.person.id});
  }
  for(const x of balances.privateRows.filter(x=>!x.person.active&&x.balance<0)){
   if(x.balance<=-MANAGEMENT_HIGH_DEBT_CENTS)continue;
   alerts.push({severity:'warning',subject:x.person.name,detail:'Inactive private client still owes '+amount(-x.balance),kind:'private',id:x.person.id});
  }
  for(const x of balances.cafeRows.filter(x=>!x.person.active&&x.balance>0)){
   if(x.balance>=MANAGEMENT_HIGH_DEBT_CENTS)continue;
   alerts.push({severity:'warning',subject:x.person.name,detail:'Inactive cafeteria account owes '+amount(x.balance),kind:'debt',id:x.person.id});
  }
 }
 return alerts;
}
function managementAlertPanel(){
 const alerts=managementAlerts(),allReady=state.privateLoaded&&!state.privateError&&state.debtLoaded&&!state.debtError;
 const content=alerts.length?alerts.slice(0,state.alertExpanded?alerts.length:7).map(a=>
  `<button type="button" class="management-alert ${a.severity}" data-action="management-alert-open" data-kind="${a.kind}" ${a.id?`data-id="${esc(a.id)}"`:''}><span class="management-alert-icon">${icon(a.severity==='warning'?'alert':'info')}</span><span><strong>${esc(a.subject)}</strong><small>${esc(a.detail)}</small></span>${icon('arrow')}</button>`).join(''):
  allReady?'<div class="panel-empty">No outstanding management alerts at the moment.</div>':'<div class="panel-empty">Loading client alerts…</div>';
 return `<article class="panel"><div class="panel-head"><div><h2>Management alerts</h2><p>High balances: ${amount(MANAGEMENT_HIGH_DEBT_CENTS)}+ · current client balances</p></div>${alerts.length?tag(String(alerts.length)+' alerts','amber'):''}</div><div class="management-alerts">${content}${alerts.length>7?btn(state.alertExpanded?'Show fewer alerts':'Show all '+alerts.length+' alerts','management-alert-toggle','btn-light'):''}${!allReady?'<div class="management-alert-status">Some alert sources are still loading or unavailable; totals may be incomplete.</div>':''}</div></article>`;
}
function dashboardAgenda(){
 const snapshot=dashboardAgendaStore.snapshot(),day=today();
 const rows=dashboardLayoutModule.agendaRows(snapshot,day);
 const sportNames={padel:'Padel',pickleball:'Pickleball',basketball:'Basketball'};
 const content=rows===null?'<p class="po-agenda-empty">'+(snapshot.date!==day?'Loading today’s reservations…':snapshot.status==='unavailable'?'Reservation information is unavailable.':'Loading today’s reservations…')+'</p>':
  rows.length?'<ol class="po-agenda-list">'+rows.slice(0,5).map(row=>{
   const type=row.type==='block'?'Court block':row.type==='private_training'?'Training':row.status==='tentative'?'Tentative':'Reservation';
   return '<li><div class="po-agenda-time"><strong>'+esc(dashboardLayoutModule.agendaTime(row.start))+'</strong><small>'+esc(dashboardLayoutModule.agendaTime(row.end))+'</small></div><div class="po-agenda-copy"><strong>'+esc(row.name)+'</strong><small>'+esc((sportNames[row.sport]||row.sport)+' · '+courtTitle(row.court)+' · '+type)+'</small></div></li>';
  }).join('')+'</ol>'+(rows.length>5?'<p class="po-agenda-note">'+(rows.length-5)+' more entries in the timetable.</p>':''):'<p class="po-agenda-empty">No planned reservations or blocks recorded for today.</p>';
 return '<section class="panel po-dashboard-agenda"><div class="panel-head"><div><h2>Today’s court agenda</h2><p>Planned bookings and blocks · start-time order</p></div><button type="button" class="link" data-tab="court-timetable">Full timetable '+icon('arrow')+'</button></div>'+content+'</section>';
}
function dashboardOccupancy(){
 const occupancy=dashboardLayoutModule.plannedCourtOccupancy(dashboardAgendaStore.snapshot(),today());
 return '<article class="panel po-v3-occupancy"><div class="panel-head"><div><div class="eyebrow">Court usage</div><h2>Occupancy</h2></div><button class="link" data-tab="court-timetable" aria-label="Open court timetable">'+icon('arrow')+'</button></div>'+
 (occupancy?'<div class="po-v3-occupancy-body"><div class="po-v3-ring" style="--occupied:'+occupancy.percent+'%" role="img" aria-label="'+occupancy.percent+' percent of planned court capacity occupied"><div><strong>'+occupancy.percent+'%</strong><small>scheduled</small></div></div><div class="po-v3-court-list">'+occupancy.courts.map(c=>'<div class="po-v3-court-row" data-motion-court="'+esc(c.sport+'-'+c.court)+'"><span>'+esc(c.label)+'</span><b>'+c.percent+'%</b><span class="po-v3-court-track"><i style="width:'+c.percent+'%"></i></span></div>').join('')+'</div></div>':'<div class="panel-empty">Today’s court schedule is not available yet.</div>')+
 '<p class="po-v3-occupancy-note">'+clubConfig.openingHours()+' · scheduled bookings and blocks, not paid play.</p></article>';
}
function overviewBundleExpiryPanel(){
 if(!staffPermission('private-clients_view'))return '';
 const ready=state.privateLoaded&&!state.privateError,rows=ready?privateBundleExpiryRows():[];
 const status=expiry=>expiry.status==='frozen'?'Frozen':expiry.status==='review'?'Grace ended':expiry.status==='grace'?expiry.graceDaysLeft+' grace days left':expiry.daysLeft+' days left';
 const visible=rows.slice(0,4);
 const body=visible.map(({client,group,expiry})=>`<tr><td><strong>${esc(client.name)}</strong><small class="po-expiry-client-progress">${group.sessions}/${group.size} completed</small></td><td>${esc(niceDay(expiry.expires,{month:'short',day:'numeric'}))}</td><td>${tag(status(expiry),expiry.status==='review'?'red':'amber')}</td></tr>`).join('');
 const empty=state.privateError?'Private sessions unavailable.':ready?'No bundles expiring within 10 days or awaiting review.':'Loading bundle expirations…';
 return `<article class="panel po-overview-bundle-expiry"><div class="panel-head"><div><h2>Upcoming bundle expirations</h2><p>${ready?rows.length+' requiring attention · includes grace period':'10-day warning and grace period'}</p></div><button class="link" data-action="overview-bundle-expiry">View all ${icon('arrow')}</button></div><div class="data-table-wrap"><table class="data-table po-overview-expiry-table"><thead><tr><th>Client / bundle</th><th>Expires</th><th>Status</th></tr></thead><tbody>${body||'<tr><td colspan="3" class="panel-empty">'+esc(empty)+'</td></tr>'}</tbody></table></div>${rows.length>visible.length?'<div class="po-expiry-more">+'+(rows.length-visible.length)+' more in Bundle Expiry</div>':''}</article>`;
}
function overviewExtra(quickActions='',activityPanel=''){
 const todayDate=today(),snapshot=clubFinancialSnapshot(todayDate,'day'),balance=clubBalanceSnapshot();
 const latest=state.privateLoaded&&!state.privateError?validPrivateEntries()
  .filter(e=>e.entry_type==='session'&&e.entry_date===todayDate)
  .sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'')):[];
 const commissionAccounts=state.matchmakers.length?state.matchmakers:[{id:LEGACY_MATCHMAKER_ID,name:'Matchmaking',commission_bps:1500}];
 const month=monthKey(todayDate);
 const dueRows=commissionAccounts.map(person=>{
  const balance=commissionSettlement(month,person);
  return {name:person.name,fee:balance.carryOut,deferred:balance.closed};
 }).filter(row=>row.fee>0);
 const pending=dueRows.reduce((n,x)=>n+x.fee,0);
 const overviewMetrics=`<section class="summary management-summary">
  ${summaryCard('Private sessions today',snapshot.sessions??'—','Completed sessions · today','calendar',true)}
  ${summaryCard('Other ledger receipts',snapshot.collected===null?'—':amount(snapshot.collected),'Private receipts, debt payments & matchmaking · not cash drawer','wallet')}
  ${summaryCard('Cafeteria owed',balance.cafeteriaOwed===null?'—':amount(balance.cafeteriaOwed),'Current outstanding balances','activity')}
  ${summaryCard('Private coaching owed',balance.privateOwed===null?'—':amount(balance.privateOwed),'Current outstanding client balances','users')}
 </section>`;
 const rows=latest.slice(0,8).map(e=>{
  const client=state.privateClients.find(c=>c.id===e.client_id);
  return `<tr><td>${esc(client?.name||'Unknown client')}<br/><small>${esc(client?.client_code||'No client ID')}</small></td><td>${esc(privateCoachName(e.coach_id))}</td><td>${amount(e.session_fee_cents)}</td><td>${amount(e.paid_cents)}</td></tr>`;
 }).join('');
 const todayPanel=`<article class="panel"><div class="panel-head"><div><h2>Today's private sessions</h2><p>${niceDay(todayDate,{weekday:'long',month:'short',day:'numeric'})} · session fees and amounts received</p></div><button class="link" data-action="overview-private-history">View daily log ${icon('arrow')}</button></div>
 <div class="data-table-wrap"><table class="data-table po-overview-sessions"><thead><tr><th>Client</th><th>Coach</th><th>Charge</th><th>Paid</th></tr></thead>
 <tbody>${!state.privateLoaded?'<tr><td colspan="4" class="panel-empty">'+(state.privateError?'Private sessions unavailable':'Loading private sessions…')+'</td></tr>':rows||'<tr><td colspan="4" class="panel-empty">No private sessions recorded today.</td></tr>'}</tbody></table></div></article>`;
 const commissions=`<article class="panel po-overview-commissions"><div class="panel-head"><div><h2>Pending matchmaking commissions</h2><p>${monthLabel(month)} · includes carried balances</p></div><button class="link" data-tab="finance">Matchmaking ${icon('arrow')}</button></div><div class="panel-body">
 <div class="management-commission-total">${amount(pending)}<small>${dueRows.length} unsettled person${dueRows.length===1?'':'s'}</small></div>
 ${dueRows.length?dueRows.slice(0,5).map(x=>`<div class="management-commission-row"><span>${esc(x.name)}${x.deferred?' · next month':''}</span><strong>${amount(x.fee)}</strong></div>`).join(''):'<div class="panel-empty">No unpaid commissions recorded this month.</div>'}
 
 </div></article>`;
 return `<div class="po-dashboard-command" aria-label="Daily operations">
 <div class="management-section-label po-dash-title"><h2>Today's club operations</h2><span>${niceDay(todayDate,{weekday:'long',month:'long',day:'numeric'})} · Asia/Beirut</span></div>
 <div class="management-panels po-dash-attention">${managementAlertPanel()}<div class="po-attention-side">${commissions}${overviewBundleExpiryPanel()}</div></div>
 ${quickActions}
 ${clubInsights.overviewHTML()}
 ${overviewMetrics}
 ${dashboardOccupancy()}
 ${dashboardAgenda()}
 <div class="po-dash-coaching"><div class="management-section-label"><h2>Daily coaching activity</h2></div>${todayPanel}</div>
 ${activityPanel}
 </div>`;
}
// Small-screen activity chart shares the same seven-day period for all four ledgers.
function activityVisualization(){
 const days=sevenDayActivity(today(),{
  teamMatches:state.matches,specialGames:state.specialGames,
  matchmaking:state.finance,privateEntries:state.privateLoaded?state.privateEntries:[]
 },addDays);
 const total=days.reduce((sum,day)=>sum+day.total,0),maximum=Math.max(1,...days.map(day=>day.total));
 const bars=days.map(day=>{
  const weekday=new Date(day.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'});
  const subtitle=[day.team+' team',day.special+' benefits',day.matchmaking+' matchmaking',day.sessions+' training'].join(', ');
  const segments=[['team',day.team],['special',day.special],['matchmaking',day.matchmaking],['sessions',day.sessions]]
   .filter(([,count])=>count>0).map(([kind,count])=>'<i class="po-chart-segment po-chart-'+kind+'" style="flex:'+count+'"></i>').join('');
  return '<div class="po-chart-day" data-motion-day="'+esc(day.date)+'"><div class="po-chart-count">'+day.total+'</div>'+
   '<div class="po-chart-track"><div class="po-chart-bar" style="height:'+Math.round(day.total/maximum*100)+'%" title="'+esc(day.date+' — '+subtitle)+'" aria-label="'+esc(day.date+' — '+subtitle)+'">'+segments+'</div></div>'+
   '<span>'+weekday+'</span></div>';
 }).join('');
 return '<section class="panel po-activity-panel" aria-label="Seven-day activity summary"><div class="panel-head"><div><h2>Activity — last 7 days</h2>'+
  '<p>Recorded team games, special games, matchmaking and private sessions</p></div>'+
  '<span class="po-chart-total">'+total+' entries</span></div>'+
  '<div class="po-chart-wrap">'+bars+'</div><div class="po-chart-legend">'+
  '<span class="po-legend-team">Team games</span><span class="po-legend-special">Other benefits</span>'+
  '<span class="po-legend-matchmaking">Matchmaking</span><span class="po-legend-sessions">Private sessions</span></div>'+
  (!state.privateLoaded?'<p class="po-chart-note">Private session records are loading; this chart updates when they arrive.</p>':'')+
  '<p class="po-chart-note">Activity counts are not cash receipts and do not represent court occupancy.</p></section>';
}
function benefitUsageMarkup(used,left){
 const percent=dashboardMotionModule.benefitUsage(used,left);
 if(percent===null)return '';
 return `<section class="po-benefit-usage" aria-label="Weekly standard member benefits"><div class="po-benefit-copy"><strong>Weekly benefit usage</strong><small>${used} used · ${left} remaining</small></div><div class="po-benefit-track" role="progressbar" aria-label="Share of used and remaining benefits that have been used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><div class="po-benefit-fill" style="width:${percent}%"></div></div><strong class="po-benefit-percent">${percent}%</strong></section>`;
}
function dashboard(){const normal=normalMembers();const used=normal.reduce((n,m)=>n+status(m).used,0),left=normal.reduce((n,m)=>n+status(m).remain,0),empty=normal.filter(m=>status(m).remain===0).length;const recent=recentActivity(6);return `
${heading('Club operations','Your club, today.','Daily accounts, team benefits and activity in one place.',btn(`${icon('plus')} Quick Match`,'quick-team','btn-primary'))}
${overviewExtra(`<article class="panel po-frost-quick po-dashboard-shortcuts"><div class="panel-head"><div><h2>Shortcuts</h2><p>Frequently used club tools</p></div></div><div class="panel-body quick-list po-frost-quick-grid">${[
 ['court-timetable','Courts','Manage reservations','calendar','tab'],
 ['cafeteria-finances','Cashbook','Open daily ledger','coins','tab'],
 ['quick-team','Quick match','Choose four players','plus','action'],
 ['private-clients','Clients','Private sessions','users','tab'],
 ['debts','Debts','Outstanding accounts','wallet','tab'],
 ['add-nazih','Matchmaking','Log revenue','activity','action'],
 ['other','Benefits','Player eligibility','gift','tab'],
 ['settings','Settings','Management tools','settings','tab']
 ].filter(([key,,, ,kind])=>kind==='action'||canAccessTab(key,state.staff?.role)).map(([key,label,description,glyph,kind])=>'<button type="button" class="quick-link" data-'+kind+'="'+key+'" aria-label="'+esc(label+': '+description)+'"><i class="po-shortcut-icon">'+icon(glyph)+'</i><span><strong>'+esc(label)+'</strong><small>'+esc(description)+'</small></span></button>').join('')}</div></article>`,activityVisualization())}
<div class="management-section-label po-week-label"><h2>Team benefits this week</h2><span>${weekLabel(today())} · weekly reset</span></div>
<section class="summary po-dashboard-weekly">${summaryCard('Active team members',state.members.filter(m=>m.active).length,'','users',true)}${summaryCard('Benefits used',used,'This week · standard members','activity')}${summaryCard('Benefits remaining',left,'Available this week','gift')}${summaryCard('Allowances exhausted',empty,'Members with 0 remaining','shield')}</section>
${benefitUsageMarkup(used,left)}
<section class="po-v3-recent-workspace"><article class="panel"><div class="panel-head"><div><h2>Recent game activity</h2><p>Last 30 days · latest first</p></div><button class="link" data-tab="activity">View all ${icon('arrow')}</button></div><div class="panel-body">${recent.length?recent.map(a=>`<div class="activity-line"><div class="activity-avatar">${esc(initials(a.names.split(',')[0]))}</div><div class="activity-copy"><strong>${esc(a.names)}</strong><small>${esc(a.type)}</small></div><span class="small-date">${niceDay(a.date)}</span></div>`).join(''):`<div class="empty-prompt">${icon('calendar')}<strong>No new games yet</strong><span>Recorded games will appear here.</span></div>`}</div></article></section>`}
function teamCategoryOptions(){return '<option value=all>All teams</option>'+TEAM_GROUPS.map(([id,name])=>'<option value='+id+(state.teamCategoryFilter===id?' selected':'')+'>'+esc(name)+'</option>').join('');}
function groupedMemberCards(members,selected){let out='';for(const [key,label] of TEAM_GROUPS){if(state.teamCategoryFilter!=='all'&&state.teamCategoryFilter!==key)continue;const group=members.filter(m=>(m.team_category||'team')===key);if(!group.length)continue;out+='<section class=team-category-section><div class=team-category-heading><h2>'+esc(label)+'</h2><span>'+group.length+' members</span></div><div class=member-grid>'+group.map(m=>memberCard(m,selected)).join('')+'</div></section>';}return out||`<div class="empty-prompt team-empty-state">${icon('users')}<strong>No members match the current filters</strong><span>Clear the search or choose All members to see the full roster.</span></div>`;}
function teamPage(){
 const selected=state.historyWeek, historical=selected!==weekStart(today());
 let members=state.members.filter(m=>m.active);
 const q=state.teamSearch.toLowerCase();members=members.filter(m=>m.name.toLowerCase().includes(q));if(state.teamCategoryFilter!=='all')members=members.filter(m=>(m.team_category||'team')===state.teamCategoryFilter);
 if(historical && (state.historyLoading || !state.historyData))return `
${heading('Team benefits','Team Members','Browse previous weeks without changing the current allowance.',btn(`${icon('plus')} Quick Match`,'quick-team','btn-primary'))}
${weekNavigator(selected,'team')}
<div class="panel-empty">${state.historyLoading?'Loading the selected week…':'Could not load this week. Use the arrows to try again.'}</div>`;
 if(state.teamFilter==='available')members=members.filter(m=>m.unlimited||status(m,selected).remain>0);
 if(state.teamFilter==='exhausted')members=members.filter(m=>!m.unlimited&&m.weekly_allowance>0&&status(m,selected).remain===0);
 if(state.teamSort==='remaining')members.sort((a,b)=>status(b,selected).remain-status(a,selected).remain);
 else if(state.teamSort==='used')members.sort((a,b)=>status(b,selected).used-status(a,selected).used);
 else members.sort((a,b)=>a.name.localeCompare(b.name));
 const selectedGames=historical?state.historyData?.games||[]:state.games;
 const selectedMatches=historical?state.historyData?.matches||[]:state.matches;
 const activity=selectedMatches.filter(m=>!m.voided_at).sort((a,b)=>b.played_on.localeCompare(a.played_on));
 const roster=state.members.filter(m=>m.active),eligible=roster.filter(m=>m.unlimited||status(m,selected).remain>0).length,exhausted=roster.filter(m=>!m.unlimited&&m.weekly_allowance>0&&status(m,selected).remain===0).length;
 const rosterSummary='<section class="po-roster-summary" aria-label="Weekly roster summary"><article><small>Active roster</small><strong>'+roster.length+'</strong></article><article><small>Available</small><strong>'+eligible+'</strong></article><article><small>Exhausted</small><strong>'+exhausted+'</strong></article></section>';
 return `
${heading('Team benefits','Team Members',`Week of ${weekLabel(selected)} · ${historical?'Past week (read-only)':'Current week'}`,historical?btn(`${icon('calendar')} Current Week`,'team-current-week','btn-light'):btn(`${icon('plus')} Quick Match`,'quick-team','btn-primary')+btn('Manual Entry','record-team','btn-light')+(state.staff?.role==='admin'?btn(`${icon('plus')} Add Member`,'new-member','btn-light'):''))}
${weekNavigator(selected,'team')}
${rosterSummary}
<div class="toolbar po-roster-toolbar"><div class="toolbar-left"><label class="search">${icon('search')}<input id="team-search" placeholder="Search members…" autocomplete="off" value="${esc(state.teamSearch)}"/></label><select class="select" id="team-category" aria-label="Team category">${teamCategoryOptions()}</select><select class="select" id="team-filter"><option value="all" ${state.teamFilter==='all'?'selected':''}>All members</option><option value="available" ${state.teamFilter==='available'?'selected':''}>Benefits available</option><option value="exhausted" ${state.teamFilter==='exhausted'?'selected':''}>Exhausted</option></select><select class="select" id="team-sort"><option value="name" ${state.teamSort==='name'?'selected':''}>Sort: Name</option><option value="remaining" ${state.teamSort==='remaining'?'selected':''}>Sort: Remaining</option><option value="used" ${state.teamSort==='used'?'selected':''}>Sort: Most used</option></select></div><span class="tiny">${members.length} displayed</span></div>
<div class="team-sections">${groupedMemberCards(members,selected)}</div>
${historical?`<article class="panel"><div class="panel-head"><div><h2>Games during this week</h2><p>${activity.length} match(es) recorded</p></div></div><div class="panel-body">${activity.length?activity.map(m=>`<div class="activity-line"><div class="activity-avatar">${icon('calendar')}</div><div class="activity-copy"><strong>${niceDay(m.played_on)} · ${esc(m.benefit_type==='free'?'Free':'Half-price')}</strong><small>${esc(selectedGames.filter(g=>g.match_id===m.id&&!g.voided_at).map(g=>state.members.find(x=>x.id===g.member_id)?.name).filter(Boolean).join(', ')||'Team game')}</small></div></div>`).join(''):'<div class="panel-empty">No recorded matches this week.</div>'}</div></article>`:''}`;}
function weekNavigator(selected,section){
 const current=weekStart(today());
 return `<div class="period-control"><div><strong>${icon('calendar')} ${weekLabel(selected)}</strong><small>${selected===current?'Current Monday–Sunday period':'Past week · view only'}</small></div><div class="period-buttons"><button class="btn btn-light" data-action="${section}-prev-week" aria-label="Previous week">${icon('chevronLeft')}</button><button class="btn btn-light" data-action="${section}-next-week" ${selected>=current?'disabled':''} aria-label="Next week">${icon('chevronRight')}</button></div></div>`;
}
// Load only the requested historical period. The dashboard keeps its lightweight 30-day refresh.
async function fetchPeriod(start,end){
 const dates=`played_on=gte.${start}&played_on=lte.${end}`;
 const [matches,games,resets,specialGames]=await Promise.all([
  api.listAll('team_matches',dates),
  api.listAll('team_games',dates),
  api.listAll('reset_events',`week_start=gte.${weekStart(start)}&week_start=lte.${weekStart(end)}`),
  api.listAll('other_games',dates)
 ]);
 return {matches,games,resets,specialGames};
}
let historySeq=0,reportSeq=0;
async function loadHistoryWeek(newWeek){
 const current=weekStart(today()),candidate=weekStart(newWeek);
 if(candidate>current)return;
 const seq=++historySeq;
 state.historyWeek=candidate;state.historyData=null;
 state.historyLoading=candidate!==current;
 render();
 if(candidate===current)return;
 try{const data=await fetchPeriod(candidate,addDays(candidate,6));if(seq!==historySeq)return;state.historyData=data;}
 catch(e){if(seq===historySeq)toast('Could not load week: '+e.message,true)}
 finally{if(seq===historySeq){state.historyLoading=false;render()}}
}
const topDays=topDaysModule.createTopDaysReport({
 api,today,canRead:()=>state.tab==='top-days'&&topDaysAccess(),
 owner:()=>api.getSession()?.user?.id,render
});
function topDaysPage(){
 const snapshot=topDays.snapshot();
 if(!snapshot)return heading('Reports & Analytics','Top 10 days','Access to Reports, Cafeteria Finances and Private Sessions is required.');
 return topDaysModule.topDaysPageHTML(snapshot,{heading,btn,amount,today,summaryCard,canExport:staffPermission('reports_export')});
}
async function exportTopDays(format){
 if(state.tab!=='top-days'||!topDaysAccess()||!staffPermission('reports_export'))throw Error('Report export is not permitted for this account.');
 if(!reportExportModule.REPORT_FORMATS.includes(format))throw Error('Unknown report format.');
 const s=topDays.snapshot();if(!s?.result)throw Error('Load the report before exporting.');
 const doc=topDaysModule.topDaysDocument(s.result,{label:s.range.label,kind:s.kind,generated:new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Beirut'}).format(new Date())});
 let blob;
 if(format==='pdf')blob=await reportExportModule.reportPDF(doc,'./assets/logo.svg?v='+assetVersion);
 else if(format==='xlsx')blob=reportExportModule.reportXLSX(doc);
 else blob=new Blob([reportExportModule.reportCSV(doc)],{type:'text/csv;charset=utf-8'});
 if(!state.staff||!api.getSession()?.access_token)throw Error('Session ended before export.');
 reportExportModule.downloadReportBlob(blob,reportExportModule.reportFilename(doc,format));
}
// Court heatmap uses the same access as the Court occupancy panel; the RPC enforces it too.
const courtHeatmap=courtHeatmapModule.createCourtHeatmap({
 api,today,canRead:()=>state.tab==='court-heatmap'&&courtOccupancyAccess(),
 owner:()=>api.getSession()?.user?.id,render
});
function courtHeatmapPage(){
 const snapshot=courtHeatmap.snapshot();
 if(!snapshot)return heading('Reports & Analytics','Court heatmap','Access to Reports, Court Timetable and Cafeteria Finances is required.');
 return courtHeatmapModule.courtHeatmapPageHTML(snapshot,{heading,today,summaryCard});
}
// Income vs Expenses, Padel, Club A and Cafeteria: one small server-side
// summary per period (RPC report_period_breakdown) instead of ledger rows.
const REPORT_BREAKDOWN_VIEWS=new Set(['overview','padel','club-a','cafeteria']);
// The detailed ledger download is only needed by these views and by exports.
const REPORT_LEDGER_VIEWS=new Set(['finances','analytics','compare']);
let reportLedgerWanted=false;
const reportBreakdown=reportBreakdownModule.createReportBreakdown({
 api,canRead:()=>state.tab==='reports'&&completeReportAccess(),
 owner:()=>api.getSession()?.user?.id,render
});
function reportNeedsLedger(){return reportLedgerWanted||state.reportCompare||REPORT_LEDGER_VIEWS.has(workspaceMode('reports'));}
function reportNeedsBreakdown(){return REPORT_BREAKDOWN_VIEWS.has(workspaceMode('reports'));}
// Load only what the visible report view needs; already-loaded periods are reused.
function ensureReportViewData(){
 if(state.tab!=='reports'||!completeReportAccess()||courtOccupancy.snapshot())return;
 const [start,end]=reportRange();
 if(reportNeedsBreakdown())void reportBreakdown.load(start,end);
 if(reportNeedsLedger()&&!reportLedgerWanted){
  reportLedgerWanted=true;
  void clubInsights.loadReport(start,end);
  if(state.reportCompare){const [cs,ce]=reportRange(true);void compareClubInsights.loadReport(cs,ce);}
 }
}
const courtOccupancy=courtOccupancyModule.createCourtOccupancy({
 api,today,canRead:()=>state.tab==='reports'&&courtOccupancyAccess(),
 owner:()=>api.getSession()?.user?.id,render
});
function occupancyReportPage(snapshot){
 const {from,to,sport,loading,error,result}=snapshot;
 const disabled=loading?'disabled':'';
 const toolbar='<section class="panel settings-box"><div class="panel-head"><div><h2>Reporting period</h2><p>Up to 31 days • Business dates in Beirut</p></div></div>'+
 '<div class="form-cols">'+field('occupancy-from','From',from,'date','id="occupancy-from" max="'+today()+'" '+disabled)+field('occupancy-to','To',to,'date','id="occupancy-to" max="'+today()+'" '+disabled)+'</div>'+
 '<div class="toolbar" style="flex-wrap:wrap"><button type="button" class="btn btn-primary" data-action="occupancy-load" '+disabled+'>'+(loading?'Loading…':'Load / refresh occupancy')+'</button>'+
 '<label class="form-field"><span>Sport</span><select class="form-input" id="occupancy-sport" '+disabled+'>'+[['all','All sports'],['padel','Padel'],['pickleball','Pickleball'],['basketball','Basketball']].map(([id,label])=>'<option value="'+id+'" '+(sport===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label></div></section>';
 const title=heading('Reports & Analytics','Court occupancy','Scheduled court usage, not attendance or revenue.',btn('Back to reports','occupancy-close','btn-light'));
 if(loading)return title+toolbar+'<div class="panel-empty" role="status">Loading court records…</div>';
 if(error)return title+toolbar+'<div class="notice warn" role="alert">'+esc(error)+'</div>';
 if(!result)return title+toolbar+'<div class="panel-empty">Choose a period and load occupancy. No data is requested until you do.</div>';
 const view=courtOccupancyModule.occupancyView(result,sport),t=view.total;
 const hrs=v=>(v/60).toLocaleString('en-US',{maximumFractionDigits:2})+' h';
 const rate=r=>courtOccupancyModule.occupancyRate(r).toFixed(1)+'%';
 const free=r=>r.capacity-r.booked-r.blocked;
 const table=(label,rows,first)=>'<article class="panel"><div class="panel-head"><h2>'+label+'</h2></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>'+first+'</th><th>Booked</th><th>Blocked only</th><th>Unbooked*</th><th>Occupancy</th></tr></thead><tbody>'+rows.map(r=>'<tr><td><strong>'+esc(r.label)+'</strong></td><td>'+hrs(r.booked)+'</td><td>'+hrs(r.blocked)+'</td><td>'+hrs(free(r))+'</td><td><strong>'+rate(r)+'</strong></td></tr>').join('')+'</tbody></table></div></article>';
 const peak=view.hourly.reduce((a,b)=>b.booked>a.booked?b:a,view.hourly[0]);
 const bars='<article class="panel po-report-trend"><div class="panel-head"><div><h2>Hourly booking demand</h2><p>'+ (peak?.booked?'Highest booked occupancy: '+esc(peak.label)+' · '+rate(peak):'No booked time in this period.')+'</p></div></div><div class="po-report-trend-list">'+view.hourly.map(r=>'<div class="po-report-trend-row"><span>'+esc(r.label)+'</span><div><i style="--bar:'+courtOccupancyModule.occupancyRate(r)+'%"></i><small>'+rate(r)+'</small></div></div>').join('')+'</div></article>';
 return title+toolbar+'<section class="finance-grid four-up">'+summaryCard('Booked occupancy',rate(t),'Booked court hours ÷ total capacity','activity',true)+summaryCard('Booked hours',hrs(t.booked),'Union of recorded booking time','calendar')+summaryCard('Blocked only',hrs(t.blocked),'Non-booked blocked court time','calendar')+summaryCard('Total capacity',hrs(t.capacity),(clubConfig.clubSetup().close-clubConfig.clubSetup().open)/60+' hours per court per business day','grid')+'</section>'+
 '<div class="notice">* Unbooked is time without a recorded booking or block, not verified availability. Includes the full '+clubConfig.openingHours()+' schedule, even for today. Historical ledger bookings and scheduled reservations are combined without double-counting time.'+(view.excluded?' '+view.excluded+' record(s) could not be placed because of missing/invalid times, court assignment or time outside the timetable.':'')+'</div>'+
 table('By sport',view.sports,'Sport')+table('By court',view.courts,'Court')+bars+table('Daily breakdown',view.daily,'Business date');
}
function reportPeriodValue(compare=false){
 if(state.reportMode==='day')return compare?state.reportCompareDay:state.reportDay;
 if(state.reportMode==='week')return compare?state.reportCompareWeek:state.reportWeek;
 return compare?state.reportCompareMonth:state.reportMonth;
}
function setReportPeriodValue(compare,value){
 const key=state.reportMode==='day'?'Day':state.reportMode==='week'?'Week':'Month';
 state[compare?'reportCompare'+key:'report'+key]=value;
}
function reportRange(compare=false){return reportComparison.reportPeriodRange(state.reportMode,reportPeriodValue(compare))}
function reportPeriodTitle(compare=false){return reportComparison.reportPeriodTitle(state.reportMode,reportPeriodValue(compare))}
function resetReportComparison(){
 setReportPeriodValue(true,reportComparison.previousReportPeriod(state.reportMode,reportPeriodValue(false)));
}
function shiftedComparison(steps){
 let candidate=reportComparison.shiftReportPeriod(state.reportMode,reportPeriodValue(true),steps);
 const primary=reportPeriodValue(false);
 if(candidate===primary)candidate=reportComparison.shiftReportPeriod(state.reportMode,candidate,steps);
 const maximum=state.reportMode==='day'?today():state.reportMode==='week'?weekStart(today()):monthKey(today());
 return candidate<=maximum?candidate:null;
}
function ensureDifferentComparison(){if(state.reportCompare&&reportPeriodValue(true)===reportPeriodValue(false))resetReportComparison()}
async function loadReport({background=false}={}){
 if(!completeReportAccess()||courtOccupancy.snapshot())return;
 if(background&&state.reportLoading)return;
 const [start,end]=reportRange(),mode=state.reportMode;
 const compareRange=state.reportCompare?reportRange(true):null;
 const request=++reportSeq;
 const ledger=reportNeedsLedger();if(ledger)reportLedgerWanted=true;
 const insightFetch=ledger?clubInsights.loadReport(start,end,true):Promise.resolve();
 const compareInsightFetch=ledger&&compareRange?compareClubInsights.loadReport(compareRange[0],compareRange[1],true):Promise.resolve();
 const breakdownFetch=reportNeedsBreakdown()?reportBreakdown.load(start,end,background):Promise.resolve();
 state.reportLoading=true;
 if(!background){state.reportData=null;state.reportCompareData=null}
 state.reportKey=`${mode}:${start}`;
 state.reportCompareKey=compareRange?`${mode}:${compareRange[0]}`:'';
 if(!background)render();
 const results=await Promise.allSettled([fetchPeriod(start,end),compareRange?fetchPeriod(compareRange[0],compareRange[1]):Promise.resolve(null)]);
 if(request===reportSeq){
  if(results[0].status==='fulfilled')state.reportData=results[0].value;
  else toast('Could not load report: '+results[0].reason.message,true);
  if(compareRange){
   if(results[1].status==='fulfilled')state.reportCompareData=results[1].value;
   else toast('Could not load comparison: '+results[1].reason.message,true);
  }
 }
 // Let the background finance reports finish before ending auto-refresh, even
 // when a match report fails. This avoids a delayed repaint over a form.
 if(background)await Promise.allSettled([insightFetch,compareInsightFetch,breakdownFetch]);
 if(request===reportSeq){state.reportLoading=false;if(!background)render()}
}
function buildReportMetrics(data,mode,period){
 if(!data)return null;
 const validMatches=data.matches.filter(m=>!m.voided_at);
 const matchIDs=new Set(validMatches.map(m=>m.id));
 const games=data.games.filter(g=>!g.voided_at&&matchIDs.has(g.match_id));
 const free=games.filter(g=>g.benefit_type==='free').length,half=games.length-free;
 const special=data.specialGames.length;
 const rows=state.members.map(m=>{
  const personal=games.filter(g=>g.member_id===m.id);
  const opening=mode==='week'?(Number(state.balances.find(b=>b.member_id===m.id&&b.week_start===period)?.used||0)):0;
  const st=mode==='week'?getWeeklyStatus(m,period,state.balances,games,data.resets):null;
  return {member:m,played:personal.length,free:personal.filter(g=>g.benefit_type==='free').length,half:personal.filter(g=>g.benefit_type==='half').length,used:st?.used??personal.length,remaining:st?.remain,opening};
 }).filter(r=>r.played||r.used).sort((a,b)=>b.used-a.used||a.member.name.localeCompare(b.member.name));
 const weekUsed=mode==='week'?state.members.filter(m=>!m.unlimited).reduce((n,m)=>n+getWeeklyStatus(m,period,state.balances,games,data.resets).used,0):null;
 const financeMonth=mode==='month'?period:state.reportMonth;
 const breakdown=state.matchmakers.length?state.matchmakers.map(person=>({...personFinancials(financeMonth,person),person})): [{...getMatchmakingFinance(state.finance,financeMonth),person:{name:'Nazih Sonbol'}}];
 const monthFinance={total:breakdown.reduce((sum,r)=>sum+r.total,0),fee:breakdown.reduce((sum,r)=>sum+r.fee,0),games:breakdown.reduce((sum,r)=>sum+r.games,0)};
 return {validMatches,games,rows,free,half,special,weekUsed,monthFinance,breakdown};
}
function reportMetrics(){return buildReportMetrics(state.reportData,state.reportMode,reportPeriodValue(false))}
function reportCompareMetrics(){return state.reportCompare?buildReportMetrics(state.reportCompareData,state.reportMode,reportPeriodValue(true)):null}
function matchmakingBreakdownHTML(rows){
 return `<article class="panel matchmaking-breakdown"><div class="panel-head"><div><h2>Matchmaking by person</h2><p>Independent monthly revenue, commissions, and payments</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Matchmaker</th><th>Games</th><th>Revenue</th><th>Rate</th><th>Commission</th><th>Settlement</th></tr></thead><tbody>${rows.map(r=>{
 const balance=commissionSettlement(state.reportMonth,r.person);
 return `<tr><td><strong>${esc(r.person.name)}</strong></td><td>${r.games}</td><td>${amount(r.total)}</td><td>${esc(commissionPeriodLabel(r.rows))}</td><td><strong>${amount(r.fee)}</strong></td><td>${tag(balance.status,balance.status==='Paid'||balance.status==='No balance'?'green':'amber')}${balance.carryOut?'<br/><small>Outstanding: '+amount(balance.carryOut)+'</small>':''}</td></tr>`;
 }).join('')}</tbody></table></div></article>`;
}
function consolidatedFinancePanel(ym){
 const data=clubFinancialSnapshot(ym,'month');
 const line=(label,value,desc,highlight=false)=>
 `<div class="consolidated-finance-row ${highlight?'strong':''}"><div><strong>${esc(label)}</strong><small>${esc(desc)}</small></div><b>${value===null?'—':amount(value)}</b></div>`;
 const ready=state.privateLoaded&&!state.privateError&&state.debtLoaded&&!state.debtError;
 const rows=[
 ['Private session fees',data.privateCharges,'Service value recorded; not necessarily paid'],
 ['Paid at private sessions',data.privatePaid,'Money received during coaching sessions'],
 ['Private client top-ups',data.privateTopups,'Payment received as prepaid balance (not new revenue)'],
 ['Cafeteria purchases charged',data.cafeteriaCharges,'Value of items placed on accounts'],
 ['Cafeteria payments received',data.cafeteriaPaid,'Money paid against cafeteria balances'],
 ['Matchmaking game value',data.matchmakingCollected,'Includes full court totals already recorded in Cafeteria Finances'],
  ['Standalone matchmaking collections',data.matchmakingStandaloneCollected,'Manual matchmaking receipts not linked to court payments'],
 ['Matchmaking commissions',data.commissionTotal,'Commission payable, not cash received']
 ].map(([label,value,desc])=>line(label,value,desc)).join('');
 return `<article class="panel consolidated-finance-panel"><div class="panel-head"><div><h2>Club financial overview</h2><p>${monthLabel(ym)} · separate charges, receipts and commissions</p></div></div>
 ${!ready?'<div class="notice finance-loading">Private and cafeteria records are still loading or unavailable. Missing figures are shown as —, not zero.</div>':''}
 <div class="consolidated-finance-grid">
 <div class="consolidated-finance-total"><small>Account and standalone receipts (all methods)</small><strong>${data.collected===null?'—':amount(data.collected)}</strong><p>Session payments + balance top-ups + cafeteria payments + standalone matchmaking receipts. Linked court amounts are recorded in Cafeteria Finances.</p></div>
 <div class="consolidated-finance-total secondary"><small>Matchmaking commissions</small><strong>${amount(data.commissionTotal)}</strong><p>Separate estimated payment obligation, not deducted from receipts</p></div></div>
 <div class="consolidated-finance-rows">${rows}</div>
 <p class="management-note consolidated-note">Balances show what clients owe or have prepaid today. Payments and deposits are separate from new sales.</p>
 </article>`;
}
let privateAnalyticsCache=null,bundleAnalyticsCache=null;
function privateAnalyticsForRange(start,end){
 if(!staffPermission('private-clients_view')||!state.privateLoaded||state.privateError)return null;
 const entries=state.privateEntries,coaches=state.privateCoaches,key=start+'|'+end;
 if(privateAnalyticsCache?.entries!==entries||privateAnalyticsCache?.coaches!==coaches)privateAnalyticsCache={entries,coaches,periods:new Map()};
 const periods=privateAnalyticsCache.periods;
 if(!periods.has(key)){if(periods.size>=4)periods.delete(periods.keys().next().value);periods.set(key,reportAnalyticsModule.summarizePrivateAnalytics(entries,coaches,start,end));}
 return periods.get(key);
}
function currentBundleAnalytics(){
 if(!state.privateLoaded||state.privateError||!staffPermission('private-clients_view'))return null;
 const entries=state.privateEntries,clients=state.privateClients,day=today();
 if(bundleAnalyticsCache?.entries!==entries||bundleAnalyticsCache?.clients!==clients||bundleAnalyticsCache?.day!==day)bundleAnalyticsCache={entries,clients,day,result:reportAnalyticsModule.summarizeCurrentBundles(entries,clients,day)};
 return bundleAnalyticsCache.result;
}
function reportAnalyticsHTML(start,end,financial){
 const privateData=privateAnalyticsForRange(start,end),bundles=currentBundleAnalytics();
 const table=(title,headers,rows,note='')=>'<article class="panel"><div class="panel-head"><div><h2>'+esc(title)+'</h2>'+(note?'<p>'+esc(note)+'</p>':'')+'</div></div><div class="data-table-wrap"><table class="data-table"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">No recorded activity.</td></tr>')+'</tbody></table></div></article>';
 const moneyOrDash=value=>value==null?'—':amount(value);
 const cards=items=>'<section class="finance-grid four-up">'+items.map(([label,value,note])=>summaryCard(label,value,note,'activity')).join('')+'</section>';
 const privateHTML=privateData?cards([
 ['Recorded sessions',privateData.sessions,'Non-voided ledger sessions'],['Clients trained',privateData.clients,'Unique clients in period'],['Session charges',amount(privateData.charges),'Not cash receipts'],['Payments at sessions',amount(privateData.sessionPayments),'All payment methods'],['Balance top-ups',amount(privateData.topups),'Not additional session revenue'],['Credit returned',amount(privateData.refunds),'Recorded balance closures'],['Repeat clients',privateData.repeatClients,'At least two sessions in period']])+table('Coach performance',['Coach','Category','Sessions','Clients','Charges','Paid at session'],privateData.coaches.map(c=>[c.name,c.category,c.sessions,c.clients,amount(c.charges),amount(c.sessionPayments)]),'Charges belong to the recorded coach; not coach take-home pay.')+
 table('Session plan mix',['Plan','Recorded sessions'],[...bundlePlans(privateData.bundleCounts).map(([size,count])=>[size+'-session',count]),['Other / unclassified',privateData.bundleCounts.other]],'Uses explicit bundle metadata, never estimates bundles from payment amounts.')+
 table('Private daily activity',['Date','Sessions','Charges','Paid at session','Top-ups','Refunds'],privateData.daily.filter(d=>d.date<=today()).map(d=>[d.date,d.sessions,amount(d.charges),amount(d.sessionPayments),amount(d.topups),amount(d.refunds)]))+
 (bundles?table('Current bundle status',['Status','Plans'],[['Active',bundles.active],['Near expiry',bundles.expiring],['Grace period',bundles.grace],['Needs review',bundles.review],['Frozen',bundles.frozen]],'Current snapshot as of '+today()+', not a historical period-end balance.'):''):'<div class="notice">Private Sessions records are loading or unavailable.</div>';
 const cafe=financial?reportAnalyticsModule.summarizeCafeteriaAnalytics(financial):null;
 const cafeHTML=cafe?cards([
 ['Calculated Goods Sold',moneyOrDash(cafe.goodsSold),'Counted days only'],['Average per counted day',moneyOrDash(cafe.averageGoods),'Not an average of uncounted days'],['Direct products / rentals',amount(cafe.recordedProducts),'Grips, balls and racket rental entries'],['Stock payments',amount(cafe.stock),'Cashbook category; not cost of goods sold'],['Cash counts',cafe.countedDays,'Days with recorded closing cash'],['Missing cash counts',cafe.missingCashDays,'Active days excluded from Goods Sold']])+
 table('Recorded products and rentals',['Category','Recorded quantity','Entries','Amount'],cafe.products.map(p=>[p.label,p.quantity+(p.missingQuantity?' (partial)':''),p.transactions,amount(p.amount)]),'Direct ledger entries only. Booking add-ons and sales without itemized records are not inferred.')+
 table('Calculated Goods Sold by day',['Date','Goods Sold'],cafe.daily.map(d=>[d.date,amount(d.goodsSold)]),'Includes only days with closing cash counts. Never treated as profit.'):
 '<div class="notice">Cafeteria cashbook data is loading or unavailable.</div>';
 return '<section class="po-workspace-content po-report-view" data-report-view="analytics"><article class="panel"><div class="panel-head"><div><h2>Private Sessions analytics</h2><p>'+esc(start)+' to '+esc(end)+'</p></div></div></article>'+privateHTML+'<article class="panel"><div class="panel-head"><div><h2>Cafeteria performance</h2><p>Cashbook only; cafeteria debt accounts are separate.</p></div></div></article>'+cafeHTML+'</section>';
}
function reportComparisonRows(){
 const primary=reportMetrics(),comparison=reportCompareMetrics();
 if(!primary||!comparison)return [];
 const [start,end]=reportRange(),[compareStart,compareEnd]=reportRange(true);
 const a=clubInsights.reportTotals(start,end),b=compareClubInsights.reportTotals(compareStart,compareEnd);
 return [...reportComparison.reportComparisonMetrics(state.reportMode,primary,comparison,a,b),
 ...reportAnalyticsModule.analyticsComparisonRows(privateAnalyticsForRange(start,end),privateAnalyticsForRange(compareStart,compareEnd),a?reportAnalyticsModule.summarizeCafeteriaAnalytics(a):null,b?reportAnalyticsModule.summarizeCafeteriaAnalytics(b):null)];
}
function fullComparisonHTML(){
 if(!comparisonExportReady())return '';
 const doc=reportDocument(true);
 const panels=doc.sections.filter(s=>s.id!=='comparison').map(s=>{
  const heading=esc(s.title);
  const rows=s.rows.map(r=>'<tr>'+s.columns.map((c,i)=>'<td'+(typeof r[i]==='number'?' class="num"':'')+'>'+esc(reportExportModule.displayValue(r[i],reportExportModule.reportColumn(s,r,i)))+'</td>').join('')+'</tr>').join('');
  return '<details class="panel po-full-compare-section"><summary><strong>'+heading+'</strong> <small>'+s.rows.length+' rows</small></summary><p class="club-insight-note">'+esc(s.note)+'</p><div class="data-table-wrap"><table class="data-table"><thead><tr>'+s.columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'</tr></thead><tbody>'+(rows||'<tr><td colspan="'+s.columns.length+'">No records.</td></tr>')+'</tbody></table></div></details>';
 }).join('');
 return '<article class="po-compare-whish po-full-comparison"><div class="panel-head"><div><h2>Complete period comparison</h2><p>Side-by-side breakdowns and period reports for both periods. Whish totals are included; the grouped Whish payment summary is available in standalone reports. Expand any section to inspect its records.</p></div></div>'+panels+'</article>';
}
function reportComparisonHTML(){
 if(!state.reportCompare)return '';
 const rows=reportComparisonRows(),selected=reportPeriodTitle(false),compared=reportPeriodTitle(true);
 if(!rows.length)return `<article class="panel report-comparison-panel"><div class="panel-empty">${state.reportLoading?'Loading both periods…':'Comparison data is unavailable.'}</div></article>`;
 const shown=(value,kind)=>kind==='money'?(value<0?'−'+amount(-value):amount(value)):String(value);
 const difference=(row)=>{const value=row.primary-row.comparison;if(value===0)return '—';return (value>0?'+':'−')+shown(Math.abs(value),row.kind)};
 const relative=row=>{const value=reportAnalyticsModule.relativeChange(row.primary,row.comparison);return value===null?'—':(value>0?'+':'')+value.toFixed(1)+'%';};
 return `<article class="panel report-comparison-panel"><div class="panel-head"><div><h2>Period comparison</h2><p>Difference = selected period minus comparison period. Percent change is shown only when the compared value is positive. Current periods may be incomplete.</p></div></div><div class="data-table-wrap"><table class="data-table report-comparison-table"><thead><tr><th>Metric</th><th>${esc(selected)}</th><th>${esc(compared)}</th><th>Difference</th><th>Change (%)</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${esc(row.label)}</strong></td><td class="num">${shown(row.primary,row.kind)}</td><td class="num">${shown(row.comparison,row.kind)}</td><td class="num report-difference">${difference(row)}</td><td class="num">${relative(row)}</td></tr>`).join('')}</tbody></table></div>${clubInsights.reportTotals(...reportRange())&&compareClubInsights.reportTotals(...reportRange(true))?'':'<p class="report-comparison-loading">Financial comparison is still loading; activity totals are already shown.</p>'}</article>`;
}
function comparisonExportReady(){
 return (state.privateLoaded&&!state.privateError&&state.debtLoaded&&!state.debtError)&&reportExportModule.comparisonExportReady({enabled:state.reportCompare,loading:state.reportLoading,primary:reportMetrics(),compared:reportCompareMetrics(),primaryCash:clubInsights.reportTotals(...reportRange()),comparedCash:state.reportCompare?compareClubInsights.reportTotals(...reportRange(true)):null});
}
function reportAccountChannels(start,end){return clubInsightsModule.accountPaymentChannels(start,end,state.privateLoaded&&!state.privateError?state.privateEntries:null,state.debtLoaded&&!state.debtError?state.debtEntries:null);}
function accountPaymentChannelHTML(start,end){
 const s=reportExportModule.accountPaymentSection(reportAccountChannels(start,end));
 return '<article class="panel"><div class="panel-head"><div><h2>Account payment methods</h2><p>'+esc(s.note)+'</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr>'+s.columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.map(r=>'<tr>'+r.map((v,i)=>'<td>'+esc(reportExportModule.displayValue(v,s.columns[i]))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></article>';
}
function reportExportReady(){
 const monthly=state.reportMode==='month';
 return state.privateLoaded&&!state.privateError&&state.debtLoaded&&!state.debtError&&operationalLayoutModule.fullReportReady({metrics:reportMetrics(),financial:clubInsights.reportTotals(...reportRange()),comparison:state.reportCompare,compareMetrics:reportCompareMetrics(),compareFinancial:state.reportCompare?compareClubInsights.reportTotals(...reportRange(true)):null,monthly,accountsReady:state.privateLoaded&&!state.privateError&&state.debtLoaded&&!state.debtError,loading:state.reportLoading});
}
function reportAccountSnapshot(){
 const b=clubBalanceSnapshot();
 return '<section class="panel"><div class="panel-head"><div><h2>Current account balances</h2><p>Live balances today, not the selected period end.</p></div></div><div class="panel-body finance-grid four-up">'+
 [['Private coaching owed',b.privateOwed],['Cafeteria outstanding',b.cafeteriaOwed],['Private prepaid credit',b.privateCredit],['Cafeteria prepaid credit',b.cafeteriaCredit]].map(([label,v])=>summaryCard(label,v===null?'—':amount(v),'Current snapshot','wallet')).join('')+'</div></section>';
}
function reportsPage(){
 const occupancy=courtOccupancy.snapshot();if(occupancy)return occupancyReportPage(occupancy);
 const occupancyButton=(courtOccupancyAccess()?btn('Court occupancy','occupancy-open','btn-light')+'<button class="btn btn-light" data-tab="court-heatmap">Court heatmap</button>':'')+(topDaysAccess()?'<button class="btn btn-light" data-tab="top-days">Top 10 days</button>':'');
 if(!completeReportAccess())return heading('Operations overview','Reports & Analytics','Complete reports require access to the underlying records.',occupancyButton)+'<article class="panel settings-box"><p>Your account cannot view the complete report because some underlying records are restricted.</p></article>';
 const [start,end]=reportRange();
 const weekly=state.reportMode==='week',daily=state.reportMode==='day',m=reportMetrics(),cm=reportCompareMetrics();
 const title=reportPeriodTitle(false),comparisonTitle=reportPeriodTitle(true);
 const view=workspaceMode('reports'),financial=clubInsights.reportTotals(start,end);
 // Exporting from a summary view loads the detailed ledger on demand.
 const exportDisabled=!staffPermission('reports_export')||(reportNeedsLedger()&&!reportExportReady());
 const breakdownOptions={amount,summaryCard,title};
 const breakdownHTML=REPORT_BREAKDOWN_VIEWS.has(view)?'<section class="po-workspace-content po-report-view" data-report-view="'+view+'">'+(view==='overview'?reportBreakdownModule.incomeExpenseHTML(reportBreakdown.snapshot(start,end),breakdownOptions):reportBreakdownModule.lineViewHTML(view,reportBreakdown.snapshot(start,end),breakdownOptions))+'</section>':'';
 const compareInputType=state.reportMode==='month'?'month':'date';
 const compareMax=state.reportMode==='month'?monthKey(today()):today();
 return `${heading('Operations overview','Reports & Analytics','',btn(`${icon('download')} Generate report`,'report-export-open','btn-primary',exportDisabled?'disabled':'')+btn('Compare & export','report-compare-open','btn-light')+occupancyButton)}
<div class="report-mode"><button class="btn ${daily?'btn-primary':'btn-light'}" data-action="report-mode-day">Daily report</button><button class="btn ${weekly?'btn-primary':'btn-light'}" data-action="report-mode-week">Weekly report</button><button class="btn ${!weekly&&!daily?'btn-primary':'btn-light'}" data-action="report-mode-month">Monthly report</button></div>
<div class="period-control"><div><strong>${icon('calendar')} ${title}</strong><small>${daily?'Daily activity and cash count':weekly?'Weekly benefits and records':'Monthly games and matchmaking revenue'} · Asia/Beirut dates</small></div><div class="period-buttons"><button class="btn btn-light" data-action="report-prev" aria-label="Previous ${daily?'day':weekly?'week':'month'}">${icon('chevronLeft')}</button><input id="report-primary-period" type="${compareInputType}" value="${esc(reportPeriodValue(false))}" max="${compareMax}" aria-label="Select reporting period"/><button class="btn btn-light" data-action="report-next" ${(daily?state.reportDay>=today():weekly?state.reportWeek>=weekStart(today()):state.reportMonth>=monthKey(today()))?'disabled':''} aria-label="Next ${daily?'day':weekly?'week':'month'}">${icon('chevronRight')}</button></div></div>
${pageWorkspaceTabs('reports')}
${breakdownHTML}${view==='analytics'?reportAnalyticsHTML(start,end,financial):''}
<section class="po-workspace-content po-report-view" data-report-view="compare" data-comparison-enabled="${state.reportCompare}" ${view==='compare'?'':'hidden'}><div class="report-compare-toolbar"><button class="btn btn-primary" data-action="report-comparison-export" ${comparisonExportReady()?'':'disabled'}>Export comparison</button><button class="btn ${state.reportCompare?'btn-soft':'btn-light'}" data-action="report-compare-toggle">${state.reportCompare?'Hide comparison':'Compare with another '+(daily?'day':weekly?'week':'month')}</button>${state.reportCompare?'<span>Selected: '+esc(title)+' · Compared with: '+esc(comparisonTitle)+'</span>':''}</div>
${state.reportCompare?`<div class="period-control report-compare-control"><div><strong>${icon('calendar')} Compare with ${esc(comparisonTitle)}</strong><small>${weekly?'Choose the Monday of another week':'Choose any other '+(daily?'day':'month')} · Asia/Beirut dates</small></div><div class="report-compare-picker"><button class="btn btn-light" data-action="report-compare-prev" aria-label="Earlier comparison period">${icon('chevronLeft')}</button><input id="report-compare-period" type="${compareInputType}" value="${esc(reportPeriodValue(true))}" max="${compareMax}" aria-label="Comparison period"/><button class="btn btn-light" data-action="report-compare-next" aria-label="Later comparison period" ${shiftedComparison(1)?'':'disabled'}>${icon('chevronRight')}</button></div></div>`:''}
${reportComparisonHTML()}${view==='compare'?fullComparisonHTML():''}</section>
${!m?(view==='analytics'||REPORT_BREAKDOWN_VIEWS.has(view))?'':`<div class="panel-empty">${state.reportLoading?'Loading report…':'No report loaded. Use the period arrows to retry.'}</div>`:`
<section class="po-workspace-content po-report-view" data-report-view="finances" ${view==='finances'?'':'hidden'}>
${daily?'':weekly?`<div class="notice">Past weeks use current member allowances and include recorded resets.</div>`:`<section class="finance-grid">${summaryCard('Matchmaking revenue',amount(m.monthFinance.total),'All matchmaking personnel','wallet',true)}${summaryCard('Total commissions',amount(m.monthFinance.fee),'Sum of independent monthly commissions','coins')}${summaryCard('Other benefit games',m.special,'Special-player entries this month','users')}</section>${matchmakingBreakdownHTML(m.breakdown)}${consolidatedFinancePanel(state.reportMonth)}`}
${clubInsights.reportHTML(start,end)}${accountPaymentChannelHTML(start,end)}</section>
<section class="po-workspace-content po-report-view" data-report-view="operations" ${view==='operations'?'':'hidden'}><section class="finance-grid">${summaryCard('Team matches',m.validMatches.length,'Selected period','calendar',true)}${summaryCard('Benefit uses',weekly?m.weekUsed:m.games.length,'Selected period','gift')}${summaryCard('Other benefit games',m.special,'Selected period','users')}</section><article class="panel"><div class="panel-head"><div><h2>Team member breakdown</h2><p>${title} · ${m.rows.length} members with activity</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Member</th><th>Category</th><th>Games logged</th><th>Free</th><th>Half-price</th><th>${weekly?'Week used':daily?'Daily total':'Monthly total'}</th>${weekly?'<th>Remaining*</th>':''}</tr></thead><tbody>${m.rows.length?m.rows.map(r=>`<tr><td><strong>${esc(r.member.name)}</strong></td><td>${esc(groupLabel(r.member.team_category))}</td><td>${r.played}</td><td>${r.free}</td><td>${r.half}</td><td><strong>${r.used}</strong></td>${weekly?`<td>${r.member.unlimited?'Unlimited':r.remaining}</td>`:''}</tr>`).join(''):`<tr><td colspan="${weekly?7:6}" class="panel-empty">No benefits recorded for this period.</td></tr>`}</tbody></table></div></article>
<div class="archive-note">${weekly?'* Remaining benefits use current allowances.':'Game counts exclude starting balances.'}</div></section>
<section class="po-workspace-content po-report-view" data-report-view="accounts" data-print-accounts="${!weekly&&!daily}" ${view==='accounts'?'':'hidden'}>${reportAccountSnapshot()}</section>
`}`;
}
function buildPeriodReportSections(compare=false,includeAccounts=true){
 const {section:S,col:C,usd:U}=reportExportModule;
 const [start,end]=reportRange(compare),period=reportPeriodValue(compare),m=compare?reportCompareMetrics():reportMetrics(),t=(compare?compareClubInsights:clubInsights).reportTotals(start,end),weekly=state.reportMode==='week',monthly=state.reportMode==='month';
 if(!m||!t)throw Error('Report period data unavailable.');
 const breakdown=reportBreakdown.summary(start,end);
 if(!breakdown)throw Error('Income report data unavailable. Wait for it to load, then export again.');
 const label=(x)=>String(x).replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
 const metrics=(id,title,items,note='')=>S(id,title,[C('Metric','text',2.7),C('Value','number',1),C('Unit','text',.8)],items,note);
 const sections=[
  metrics('summary','Cash desk and team summary',[
   ['Recorded income',U(t.recordedIncome),'USD'],['Expenses',U(t.expenses),'USD'],['Court booking amounts (included in income)',U(t.courtRevenue),'USD'],['Private receipts included in income',U(t.privatePayments),'USD'],['Cash generated (counted days)',U(t.generated),'USD'],['Goods Sold (counted days)',U(t.goodsSold),'USD'],['Days with closing count',t.countedDays,'days'],['Active days missing closing count',t.missingCashDays,'days'],['Team matches',m.validMatches.length,'matches'],['Logged benefit uses',m.games.length,'uses'],['Free entries',m.free,'uses'],['Half-price entries',m.half,'uses'],['Other-player games',m.special,'games'],...(weekly?[['Weekly used including opening balances',m.weekUsed,'uses']]:[])],
   'Recorded income is not profit. Cash generated and Goods Sold exclude days without a closing cash count. Whish is separate.'),
  S('daily','Cash desk by day',[C('Date','date',1.1),C('Recorded income (USD)','usd',1),C('Expenses (USD)','usd',1),C('Generated (USD)','usd',1),C('Goods Sold (USD)','usd',1),C('Closing status','text',1)],t.days.map(d=>[d.date,U(d.income),U(d.expenses),U(d.generated),U(d.goodsSold),d.status]),'Blank numeric cells indicate missing closing counts, not zero.'),
  S('categories','Cashbook categories',[C('Category','text',2.1),C('Type','text',1),C('Total (USD)','usd',1)],t.categories.map(([name,cents])=>[label(name),clubInsightsModule.CASH_EXPENSE_IDS.has(name)?'Expense':'Income',U(cents)]),'Category totals exclude separate private ledger receipts included in recorded income.'),
  S('whish','Whish wallet',[C('Movement','text',2),C('Amount (USD)','usd',1)],[['Deposits',U(t.whishDeposits)],['Withdrawals',U(t.whishWithdrawals)],['Net movement',U(t.whishNet)]],'Electronic wallet movements are not physical cash receipts.'),
  reportExportModule.whishTransactionSection(t),
  reportExportModule.accountPaymentSection(reportAccountChannels(start,end)),
  S('team','Team benefits',[C('Member','text',2),C('Category','text',1.3),C('Logged games','number'),C('Free','number',.7),C('Half-price','number',.8),C(weekly?'Week used':monthly?'Monthly total':'Daily total','number'),...(weekly?[C('Remaining','text',1)]:[])],m.rows.map(r=>[r.member.name,groupLabel(r.member.team_category),r.played,r.free,r.half,r.used,...(weekly?[r.member.unlimited?'Unlimited':r.remaining]:[])]),weekly?'Remaining benefits use current allowances.':'Game counts exclude starting balances.'),
  S('matches','Match register',[C('Date','date',1.1),C('Team members','text',3),C('Match benefit','text',1.1),C('Non-team players','number',1)], [...m.validMatches].sort((a,b)=>a.played_on.localeCompare(b.played_on)).map(match=>[match.played_on,m.games.filter(g=>g.match_id===match.id).map(g=>state.members.find(x=>x.id===g.member_id)?.name||'Unknown').join('; '),match.benefit_type,match.non_team_count??null]))
 ];
 const privateAnalytics=privateAnalyticsForRange(start,end),cafeAnalytics=reportAnalyticsModule.summarizeCafeteriaAnalytics(t);
 if(privateAnalytics){
  sections.push(metrics('private-analytics','Private Sessions performance',[
   ['Recorded sessions',privateAnalytics.sessions,'count'],['Unique clients',privateAnalytics.clients,'count'],['Repeat clients',privateAnalytics.repeatClients,'count'],['Session charges',U(privateAnalytics.charges),'USD'],['Payments at sessions',U(privateAnalytics.sessionPayments),'USD'],['Balance top-ups',U(privateAnalytics.topups),'USD'],['Credit returned',U(privateAnalytics.refunds),'USD'],...bundlePlans(privateAnalytics.bundleCounts).map(([size,count])=>[size+'-session bundle sessions',count,'count']),['Other / unclassified sessions',privateAnalytics.bundleCounts.other,'count']
  ],'Non-voided ledger activity. Charges, receipts and returned credit are separate.'));
  sections.push(S('private-coach-analytics','Private coaching by coach',[C('Coach','text',2),C('Category','text',.8),C('Sessions','number'),C('Clients','number'),C('Charges (USD)','usd'),C('Paid at session (USD)','usd')],privateAnalytics.coaches.map(c=>[c.name,c.category,c.sessions,c.clients,U(c.charges),U(c.sessionPayments)]),'Recorded session activity, not coach compensation.'));
 }
 sections.push(metrics('cafeteria-analytics','Cafeteria performance',[
  ['Calculated Goods Sold',cafeAnalytics.goodsSold===null?null:U(cafeAnalytics.goodsSold),'USD'],['Average Goods Sold per counted day',cafeAnalytics.averageGoods===null?null:U(cafeAnalytics.averageGoods),'USD'],['Direct recorded products / rentals',U(cafeAnalytics.recordedProducts),'USD'],['Stock payments',U(cafeAnalytics.stock),'USD'],['Cash counts',cafeAnalytics.countedDays,'days'],['Active days missing cash count',cafeAnalytics.missingCashDays,'days']
 ],'Cashbook only. Goods Sold requires a closing count; direct recorded product revenue is not total cafeteria revenue.'));
 sections.push(S('cafeteria-products','Recorded products and rentals',[C('Category','text',2),C('Recorded quantity','number'),C('Transactions','number'),C('Amount (USD)','usd'),C('Missing quantity entries','number')],cafeAnalytics.products.map(p=>[p.label,p.quantity,p.transactions,U(p.amount),p.missingQuantity]),'Direct ledger lines only; missing quantities are not inferred.'));
 if(monthly){
  const f=clubFinancialSnapshot(period,'month'),b=includeAccounts?clubBalanceSnapshot():null;
  sections.push(S('club','Club financial overview',[C('Metric','text',2.5),C('Amount (USD)','usd',1)],[
   ['Account and standalone receipts (all methods)',U(f.collected)],['Private session fees (charges)',U(f.privateCharges)],['Private payments at sessions',U(f.privatePaid)],['Private balance top-ups',U(f.privateTopups)],['Cafeteria purchases charged',U(f.cafeteriaCharges)],['Cafeteria payments received',U(f.cafeteriaPaid)],['Matchmaking game value (includes court bookings)',U(f.matchmakingCollected)],['Standalone matchmaking collections',U(f.matchmakingStandaloneCollected)],['Matchmaking commissions',U(f.commissionTotal)]],'Linked court amounts are already in the cashbook. Charges, top-ups and payments are not interchangeable revenue.'));
  if(includeAccounts)sections.push(S('accounts','Current account balances',[C('Balance','text',2.5),C('Amount (USD)','usd',1)],[['Private coaching outstanding',U(b.privateOwed)],['Cafeteria outstanding',U(b.cafeteriaOwed)],['Private prepaid credit',U(b.privateCredit)],['Cafeteria prepaid credit',U(b.cafeteriaCredit)]],'Live snapshot as of generation time; not historical month-end balances.'));
  sections.push(S('matchmaking','Matchmaking',[C('Matchmaker','text',1.5),C('Games','number',.7),C('Revenue (USD)','usd',1),C('Commission rule','text',1.2),C('Commission (USD)','usd',1),C('Settlement','text',1)], [...m.breakdown.map(x=>[x.person.name,x.games,U(x.total),commissionPeriodLabel(x.rows),U(x.fee),commissionSettlement(period,x.person).status]),['Total',m.monthFinance.games,U(m.monthFinance.total),'',U(m.monthFinance.fee),'']],'Revenue includes court-linked values; do not add it to cashbook income.'));
 }
 // Overview first (same order as the report tabs), then the supporting detail.
 return [...reportBreakdownModule.breakdownSections(breakdown,reportExportModule),
  ...sections.map(x=>({...x,group:x.group||'Supporting details'}))];
}
function reportDocument(comparisonOnly=false){
 if(!completeReportAccess()||!staffPermission('reports_export'))throw Error('Report export is not permitted for this account.');
 if(!(comparisonOnly?comparisonExportReady():reportExportReady()))throw Error('Wait for all report data to load before exporting.');
 const [start,end]=reportRange(),weekly=state.reportMode==='week';
 const comparison=state.reportCompare?{start:reportRange(true)[0],end:reportRange(true)[1]}:undefined;
 const generated=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
 const metadata={mode:state.reportMode==='day'?'daily':weekly?'weekly':'monthly',start,end,generated,comparison};
 const primary=buildPeriodReportSections(false);
 // ['PERIOD COMPARISON'] — Difference (selected - comparison).
 if(comparison){
  const compared=buildPeriodReportSections(true,false);
  const overview=reportExportModule.comparisonSection(reportComparisonRows(),reportPeriodTitle(false),reportPeriodTitle(true));
  const sections=reportExportModule.fullComparisonSections(primary,compared,overview,metadata);
  const {section:S,col:C}=reportExportModule;
  sections.splice(1,0,{group:'Comparison',...S('relative-changes','Percentage changes',[C('Metric','text',2.5),C('Change (%)','number',1)],reportComparisonRows().map(r=>{const v=reportAnalyticsModule.relativeChange(r.primary,r.comparison);return [r.label,v===null?null:Math.round(v*10)/10];}),'Selected minus compared divided by compared. Blank if comparison is zero or negative; current periods may be incomplete.')});
  return {...metadata,sections};
 }
 return {...metadata,sections:primary};
}
async function exportReport(format,ids,comparisonOnly=false){
 if(!completeReportAccess()||!staffPermission('reports_export'))throw Error('Report export is not permitted for this account.');
 if(state.tab!=='reports'||!state.staff||!api.getSession()?.access_token)throw Error('Authorized staff only.');
 if(!reportExportModule.REPORT_FORMATS.includes(format))throw Error('Unknown report format.');
 const doc=reportExportModule.selectedSections(reportDocument(comparisonOnly),ids);
 let blob;
 if(format==='pdf')blob=await reportExportModule.reportPDF(doc,'./assets/logo.svg?v='+assetVersion);
 else if(format==='xlsx')blob=reportExportModule.reportXLSX(doc);
 else blob=new Blob([reportExportModule.reportCSV(doc)],{type:'text/csv;charset=utf-8'});
 if(!state.staff||!api.getSession()?.access_token)throw Error('Session ended before export.');
 reportExportModule.downloadReportBlob(blob,reportExportModule.reportFilename(doc,format));
}
function downloadCSV(rows,filename){
 // Avoid formula execution when exports are opened in spreadsheet programs.
 const safe=value=>{let text=String(value??'');if(/^[\s]*[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
 const csv=rows.map(row=>row.map(safe).join(',')).join('\r\n');
 const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();
 setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);
}

function alternatingBenefitNext(player){
 return Number(player?.current_counter||0)%2===0?'free':'paid';
}

function otherPage(){
 const {summary,rows}=otherBenefitsView(state.special,state.specialGames,weekStart(today()),weekEnd(today()),state.otherSearch,state.otherFilter,state.otherSort);
 const admin=state.staff?.role==='admin';
 const filterOptions=[['active','Active'],['available','Free available'],['review','Needs review'],['inactive','Inactive'],['all','All players']];
 const playerActions=p=>`<div class="ob-actions">${btn(`${icon('history')} History`,'view-other-history','btn-light btn-xs',`data-id="${esc(p.id)}" aria-label="View history for ${esc(p.name)}"`)}${p.active&&state.staff?.page_permissions?.other_add!==false?btn(`${icon('plus')} Record`,'record-other','btn-soft btn-xs',`data-id="${esc(p.id)}"`):''}${admin?btn(icon('edit'),'edit-other','btn-light btn-icon btn-xs',`data-id="${esc(p.id)}" title="Edit ${esc(p.name)}" aria-label="Edit ${esc(p.name)}"`):''}</div>`;
 const tableRows=rows.map(r=>{
  const p=r.player,last=r.lastGame?niceDay(r.lastGame.played_on):'No recent games';
  return `<tr><td><div class="ob-person"><span class="ob-avatar">${esc(initials(p.name))}</span><span><strong>${esc(p.name)}</strong><small>${p.active?'Active':'Inactive'}</small></span></div></td><td>${esc(r.rule)}<small class="ob-progress">${esc(r.progress)}</small></td><td>${tag(r.label,r.tone)}</td><td>${esc(last)}</td><td>${playerActions(p)}</td></tr>`;
 }).join('');
 const mobileCards=rows.map(r=>{
  const p=r.player,last=r.lastGame?niceDay(r.lastGame.played_on):'No recent games';
  return `<article class="ob-mobile-card"><div class="ob-mobile-head"><div class="ob-person"><span class="ob-avatar">${esc(initials(p.name))}</span><span><strong>${esc(p.name)}</strong><small>${esc(r.rule)}</small></span></div>${tag(r.label,r.tone)}</div><div class="ob-mobile-meta"><span>${esc(r.progress)}</span><span>Last game: ${esc(last)}</span></div>${playerActions(p)}</article>`;
 }).join('');
 return `${heading('Special arrangements','Other Benefits','Manage special players, eligibility and recorded games.',admin?btn(`${icon('plus')} Add Player`,'new-other','btn-primary'):'')}
 <section class="summary ob-summary" aria-label="Other benefits overview">
  ${summaryCard('Active special players',summary.active,'Currently active','users',true)}
  ${summaryCard('Free game ready',summary.ready,'Eligible for a free game','gift')}
  ${summaryCard('Free games used',summary.usedThisWeek,`${weekLabel(today())} · this week`,'calendar')}
  ${summaryCard('Needs review',summary.review,'Rules requiring attention','alert')}
 </section>
 <section class="panel ob-roster-panel">
  <div class="panel-head ob-roster-heading"><div><h2>Special players</h2><p>Search, filter and open complete individual histories.</p></div><small>${rows.length} shown</small></div>
  <div class="ob-toolbar"><label class="search ob-search">${icon('search')}<input id="other-search" type="search" value="${esc(state.otherSearch)}" placeholder="Search players or benefit rules" aria-label="Search special benefit players"/></label>
  <label class="ob-field"><span>Filter</span><select id="other-filter" class="select" aria-label="Filter special benefit players">${filterOptions.map(([id,label])=>`<option value="${id}" ${state.otherFilter===id?'selected':''}>${label}</option>`).join('')}</select></label>
  <label class="ob-field"><span>Sort</span><select id="other-sort" class="select" aria-label="Sort special benefit players"><option value="name" ${state.otherSort==='name'?'selected':''}>Name</option><option value="recent" ${state.otherSort==='recent'?'selected':''}>Recent activity</option></select></label></div>
  ${rows.length?`<div class="ob-desktop-table data-table-wrap"><table class="data-table ob-table"><thead><tr><th>Player</th><th>Benefit rule</th><th>Eligibility</th><th>Last recorded</th><th>Actions</th></tr></thead><tbody>${tableRows}</tbody></table></div><div class="ob-mobile-list">${mobileCards}</div>`:`<div class="empty-prompt ob-empty">${icon('users')}<strong>${state.special.length?'No matching players':'No special benefit players yet'}</strong><span>${state.special.length?'Try another search or filter.':'Add a player and assign a benefit rule to get started.'}</span>${!state.special.length&&admin?btn(`${icon('plus')} Add First Player`,'new-other','btn-primary'):''}</div>`}
 </section>`;
}
async function openOtherHistory(id){
 const player=state.special.find(p=>p.id===id);
 if(!player)throw Error('Player not found.');
 state.otherHistoryId=id;state.otherHistoryRows=[];state.otherHistoryLoading=true;state.otherHistoryError='';
 openModal('other-history',id);
 try{
  const history=await api.listAll('other_games',`player_id=eq.${encodeURIComponent(id)}&order=played_on.desc,created_at.desc`);
  if(state.modal?.type!=='other-history'||state.modal.id!==id)return;
  state.otherHistoryRows=history;state.otherHistoryLoading=false;render();
 }catch(error){
  if(state.modal?.type!=='other-history'||state.modal.id!==id)return;
  state.otherHistoryLoading=false;state.otherHistoryError=error.message||'Could not load game history.';render();
 }
}

const debtAccountIndex=ledgerIndexModule.createLedgerIndex({key:'person_id',delta:e=>e.entry_type==='charge'?Number(e.amount_cents):-Number(e.amount_cents),compare:(a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)});
function debtPersonTransactions(id){return debtAccountIndex.entries(state.debtEntries,id);}
function debtOutstanding(id){return debtAccountIndex.balance(state.debtEntries,id);}

function debtBalanceLabel(cents){return cents>0?'Owes '+amount(cents):cents<0?'Credit '+amount(-cents):'Paid in full';}

function debtDailyPanel(){
 const day=state.debtDay,limit=today();
 const entries=getDebtDayEntries(state.debtEntries,day),totals=summarizeDebtDay(entries);
 const people=new Map(state.debtPeople.map(person=>[person.id,person]));
 const rows=entries.map(e=>{
  const person=people.get(e.person_id);
  const account=person&&!person.deleted_at
   ?btn('View account','debt-day-open-account','btn-light btn-xs',`data-id="${esc(person.id)}"`)
   :'<span class="tiny">Unavailable</span>';
  return `<tr><td><strong>${esc(person?.name||'Unknown account')}</strong></td><td>${e.entry_type==='charge'?tag('New debt','amber'):e.source_pos_refund_id?tag('Refund','green'):tag('Payment','green')+' <small>'+esc(e.payment_channel==='whish'?'Whish':e.payment_channel==='cash'?'Cash':'Unspecified')+'</small>'}</td><td class="num"><strong class="${e.entry_type==='payment'?'debt-clear':'debt-owing'}">${e.entry_type==='payment'?'−':'+'}${amount(e.amount_cents)}</strong></td><td>${esc(e.notes||'—')}</td><td>${account}</td></tr>`;
 }).join('');
 const controls=`<div class="debt-daily-nav">
 <button type="button" class="btn btn-light btn-icon" data-action="debt-day-prev" aria-label="Previous day" title="Previous day">${icon('chevronLeft')}</button>
 <input type="date" id="debt-day-date" aria-label="Choose debt entry date" value="${day}" max="${limit}"/>
 <button type="button" class="btn btn-light btn-icon" data-action="debt-day-next" aria-label="Next day" title="Next day" ${day>=limit?'disabled':''}>${icon('chevronRight')}</button>
 ${btn('Today','debt-day-today','btn-light',day===limit?'disabled':'')}</div>`;
 return `<article class="panel debt-daily-panel">
 <div class="debt-daily-heading"><div><div class="eyebrow">Daily cafeteria activity</div><h2>Entries for ${niceDay(day,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}</h2><p>Review purchases and payments across all cafeteria accounts for the selected date.</p></div>${controls}</div>
 <div class="debt-daily-summary"><div><span>Entries</span><strong>${totals.count}</strong></div><div><span>New debt</span><strong>${amount(totals.charges)}</strong></div><div><span>Payments</span><strong>${amount(totals.payments)}</strong>${totals.refunds?`<small>+ ${amount(totals.refunds)} refunds</small>`:''}</div><div><span>Net debt change</span><strong>${totals.net>0?'+':totals.net<0?'−':''}${amount(Math.abs(totals.net))}</strong></div></div>
 <div class="data-table-wrap"><table class="data-table debt-daily-table"><thead><tr><th>Person</th><th>Type</th><th>Amount</th><th>Notes</th><th>Account</th></tr></thead><tbody>${rows||'<tr><td colspan="5" class="panel-empty">No cafeteria debt entries recorded for this date.</td></tr>'}</tbody></table></div>
 </article>`;
}

function debtPage(){
 const ready=state.debtLoaded&&!state.debtError;
 const all=state.debtPeople.filter(p=>!p.deleted_at),owed=all.reduce((sum,p)=>sum+Math.max(0,debtOutstanding(p.id)),0);
 const credit=all.reduce((sum,p)=>sum+Math.max(0,-debtOutstanding(p.id)),0);
 const open=all.filter(p=>debtOutstanding(p.id)>0);
 const paidTotal=state.debtEntries.filter(e=>e.entry_type==='payment'&&!e.voided_at&&!e.source_pos_refund_id).reduce((sum,e)=>sum+Number(e.amount_cents),0);
 const selected=all.find(p=>p.id===state.debtSelected)||all[0]||null;
 const header=heading('Cafeteria / running balances','Cafeteria Debts','Track unpaid purchases, partial payments, and prepaid cafeteria credit in one account.',btn(`${icon('plus')} New Person`,'debt-new-person','btn-primary',ready?'':'disabled')+(ready?btn(`${icon('download')} Export Statement`,'debt-export','btn-light',selected?'':'disabled'):''));
 if(!ready)return `${header}<article class="panel"><div class="empty-prompt"><strong>${state.debtLoading?'Loading cafeteria debt records…':state.debtError?'Unable to load cafeteria debts':'Loading cafeteria debts…'}</strong><span>${state.debtError?esc(state.debtError):'Track cafeteria purchases, payments, and outstanding balances.'}</span>${state.debtError?btn('Retry','debt-retry','btn-light'):''}</div></article>`;
 const metrics=`<section class="finance-grid four-up">${summaryCard('Outstanding debt',amount(owed),'Amount customers still owe','wallet',true)}${summaryCard('Prepaid credit',amount(credit),'Available for future purchases','gift')}${summaryCard('People owing',open.length,'Accounts with balance due','users')}${summaryCard('Payments received',amount(paidTotal),'All recorded payments','activity')}</section>`;
 const prefix=header+pageWorkspaceTabs('debts')+metrics;
 if(workspaceMode('debts')==='transactions')return prefix+'<section class="po-workspace-content">'+debtDailyPanel()+'</section>';
 const displayed=all.filter(p=>(state.debtFilter!=='open'||debtOutstanding(p.id)>0)&&(state.debtFilter!=='settled'||debtOutstanding(p.id)===0)&&(state.debtFilter!=='credit'||debtOutstanding(p.id)<0)).filter(p=>!state.debtSearch||p.name.toLowerCase().includes(state.debtSearch.toLowerCase())).sort((a,b)=>debtOutstanding(b.id)-debtOutstanding(a.id)||a.name.localeCompare(b.name));
 const filters=`<div class="debt-filter-controls"><label class="search">${icon('search')}<input id="debt-search" autocomplete="off" placeholder="Find a person…" value="${esc(state.debtSearch)}"/></label><select id="debt-filter" class="select" aria-label="Debt status"><option value="all" ${state.debtFilter==='all'?'selected':''}>All people</option><option value="open" ${state.debtFilter==='open'?'selected':''}>Unpaid</option><option value="credit" ${state.debtFilter==='credit'?'selected':''}>Prepaid credit</option><option value="settled" ${state.debtFilter==='settled'?'selected':''}>Paid in full</option></select></div>`;
 const directory=`<article class="panel debt-directory"><div class="panel-head"><div><h2>Cafeteria accounts</h2><p>${open.length} unpaid · ${all.length} total</p></div></div>${filters}<div class="debt-people-list">${displayed.map(p=>{
 const remaining=debtOutstanding(p.id);
 return `<button class="debt-person-item ${selected?.id===p.id?'selected':''}" data-action="debt-select-person" data-id="${p.id}"><span class="po-v3-account-avatar" aria-hidden="true">${esc(initials(p.name))}</span><div><strong>${esc(p.name)}</strong>${p.active?'':tag('Inactive','amber')}</div><span class="debt-person-sub">${remaining>0?'Remaining to pay':remaining<0?'Prepaid credit':'Paid in full'}</span><b class="${remaining>0?'debt-owing':'debt-clear'}">${remaining<0?amount(-remaining)+' credit':amount(remaining)}</b></button>`;
 }).join('')||'<div class="panel-empty">No matching people.</div>'}</div></article>`;
 if(!selected)return `${prefix}<div class="debt-layout">${directory}<article class="panel"><div class="empty-prompt"><strong>No cafeteria accounts yet</strong><span>Add someone along with their starting debt to begin.</span>${btn(`${icon('plus')} Add First Person`,'debt-new-person','btn-primary')}</div></article></div>`;
 const balance=debtOutstanding(selected.id);
 let accumulated=0;
 const history=debtPersonTransactions(selected.id).map(e=>{accumulated+=e.entry_type==='charge'?Number(e.amount_cents):-Number(e.amount_cents);return {e,running:accumulated}}).reverse();
 const details=`<article class="panel debt-details" id="debt-account-details">
 <div class="debt-person-header"><div><div class="eyebrow">Cafeteria account</div><h2>${esc(selected.name)}</h2><p>${esc(selected.notes||'Cafeteria purchases and payments')}${selected.active?'':' · Inactive'}</p></div><div class="debt-total ${balance<=0?'cleared':''}"><small>${balance>0?'Remaining debt':balance<0?'Prepaid credit':'Account status'}</small><strong>${balance>0?amount(balance):balance<0?amount(-balance):'Paid in full'}</strong></div></div>
 <div class="debt-person-actions">${btn(`${icon('plus')} Add Debt`,'debt-add-charge','btn-primary',selected.active?'':'disabled')}${btn('Record Payment / Add Credit','debt-add-payment','btn-light',selected.active?'':'disabled')}${btn('Edit Person','debt-edit-person','btn-light')}</div>
 <div class="debt-info-text">${balance>0?'Unpaid balance. Partial payments are accepted.':balance<0?'Prepaid credit will be used for future purchases.':'No outstanding balance.'}</div>
 <div class="panel-head"><div><h2>Purchases & payments</h2><p>${history.length} recorded transactions · latest first</p></div></div>
 <div class="data-table-wrap"><table class="data-table debt-transactions"><thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Remaining after</th><th>Notes</th><th>Correction</th></tr></thead><tbody>
 ${history.map(({e,running})=>`<tr><td>${niceDay(e.entry_date)}</td><td>${e.entry_type==='charge'?tag('New debt','amber'):e.source_pos_refund_id?tag('Refund','green'):tag('Payment','green')+' <small>'+esc(e.payment_channel==='whish'?'Whish':e.payment_channel==='cash'?'Cash':'Unspecified')+'</small>'}</td><td><strong class="${e.entry_type==='payment'?'debt-clear':'debt-owing'}">${e.entry_type==='payment'?'−':'+'}${amount(e.amount_cents)}</strong></td><td>${debtBalanceLabel(running)}</td><td>${esc(e.notes||'—')}</td><td>${state.staff?.role==='admin'?btn('Void','debt-void','btn-danger btn-xs',`data-id="${e.id}"`):'<span class="tiny">Recorded</span>'}</td></tr>`).join('')||'<tr><td colspan="6" class="panel-empty">No cafeteria transactions yet.</td></tr>'}
 </tbody></table></div></article>`;
 return `${prefix}${accountViewControls("debts",selected)}<div class="debt-layout${accountViewClass("debts",selected)}">${directory}${details}</div>`;
}

function debtExport(){
 const person=state.debtPeople.find(p=>p.id===state.debtSelected);
 if(!person||!state.debtLoaded||state.debtError)throw Error('Select a person with loaded history.');
 const rows=[['PADEL ON','Cafeteria Debt Statement'],['Person',person.name],[],['Purchase / Payment Date','Type','Payment method','Amount USD','Signed Balance USD (negative means credit)','Notes']];
 let balance=0;
 for(const e of debtPersonTransactions(person.id)){balance+=e.entry_type==='charge'?Number(e.amount_cents):-Number(e.amount_cents);rows.push([e.entry_date,e.entry_type,e.entry_type==='payment'?(e.source_pos_refund_id?'refund':e.payment_channel||'unspecified'):'',(Number(e.amount_cents)/100).toFixed(2),(balance/100).toFixed(2),e.notes]);}
 rows.push([],['Final status',debtBalanceLabel(balance)],['Signed balance USD',(balance/100).toFixed(2)]);
 downloadCSV(rows,'padel-on-cafeteria-'+person.name.replace(/[^a-z0-9_-]+/gi,'-')+'.csv');
}
const privateAccountIndex=ledgerIndexModule.createLedgerIndex({key:'client_id',delta:privateEntryDelta,compare:(a,b)=>a.entry_date.localeCompare(b.entry_date)||a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)});
function privateClientEntries(id){return privateAccountIndex.entries(state.privateEntries,id);}

function privateEntryDelta(entry){
 return debtReminderModule.privateLedgerDelta(entry);
}

// A clearing changes what the client owes or holds without any money moving.
function privateClearedLabel(entry){
 const debt=Number(entry.deposit_cents||0);
 return (debt?'Debt':'Credit')+' of '+amount(debt||entry.session_fee_cents)+' cleared (not a '+(debt?'payment':'refund')+')';
}

function privateClientBalance(client){
 return Number(client.opening_balance_cents||0)+privateAccountIndex.balance(state.privateEntries,client.id);
}

function privateBalanceLabel(cents){
 return cents<0?'Owes '+amount(-cents):'Credit '+amount(cents);
}

function privateCoachName(id){
 const coach=state.privateCoaches.find(x=>x.id===id);
 return coach?`${coach.name} · Category ${coach.category}`:'Unknown coach';
}

function comparePrivateClients(a,b,sort=state.privateSort){
 const nameOrder=a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true});
 if(sort==='balance-asc'||sort==='balance-desc'){
  const amountOrder=Math.abs(privateClientBalance(a))-Math.abs(privateClientBalance(b));
  return (sort==='balance-desc'?-amountOrder:amountOrder)||nameOrder;
 }
 if(sort!=='id')return nameOrder;
 const idA=String(a.client_code||'').trim(),idB=String(b.client_code||'').trim();
 if(!idA)return idB?1:nameOrder;
 if(!idB)return -1;
 const idOrder=idA.localeCompare(idB,undefined,{numeric:true,sensitivity:'base'});
 return idOrder||nameOrder;
}
function privateDayEntries(day=state.privateDay,type='session'){
 return state.privateEntries.filter(e=>!e.voided_at&&e.entry_date===day&&e.entry_type===type)
  .sort((a,b)=>(a.created_at||'').localeCompare(b.created_at||'')||a.id.localeCompare(b.id));
}
function privateDateInMonth(ym,preferredDay){
 const lastDay=Number(addDays(shiftMonth(ym,1)+'-01',-1).slice(-2));
 const candidate=ym+'-'+String(Math.min(Number(preferredDay),lastDay)).padStart(2,'0');
 return candidate>today()?today():candidate;
}
function privateDailySessionsPanel(){
 const day=state.privateDay,ym=monthKey(day),limit=today();
 const end=addDays(shiftMonth(ym,1)+'-01',-1),days=Number(end.slice(-2));
 const mode=state.privateHistoryMode,filterClient=state.privateHistoryClient,wide=mode!=='day';
 const historyOptions={mode,day,clientId:filterClient};
 const dailySessions=privateHistoryEntries(state.privateEntries,{...historyOptions,type:'session'});
 const dailyDeposits=privateHistoryEntries(state.privateEntries,{...historyOptions,type:'deposit'});
 const monthlySessions=privateHistoryEntries(state.privateEntries,{mode:'month',day,clientId:filterClient,type:'session'});
 const historyTitle=mode==='all'?'All-time coaching history':mode==='month'?monthLabel(ym):niceDay(day,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
 const rangeLabel=mode==='all'?'All time':mode==='month'?monthLabel(ym):niceDay(day,{month:'short',day:'numeric',year:'numeric'});
 const dateCell=e=>wide?'<td>'+esc(niceDay(e.entry_date,{month:'short',day:'numeric',year:'numeric'}))+'</td>':'';
 const filterClients=state.privateClients.filter(c=>c.id===filterClient||state.privateEntries.some(e=>e.client_id===c.id&&!e.voided_at)).sort((a,b)=>comparePrivateClients(a,b,'name'));
 const periodControls=`<div class="private-daily-nav" role="group" aria-label="Session history period">${[['day','Daily'],['month','Monthly'],['all','All Time']].map(([value,label])=>`<button type="button" class="btn ${mode===value?'btn-primary':'btn-light'} btn-xs" data-action="private-history-period" data-period="${value}" aria-pressed="${mode===value}">${label}</button>`).join('')}</div>`;
 const clientFilter=`<label class="private-filter-label">History client<select id="private-history-client" class="select"><option value="">All clients</option>${filterClients.map(c=>`<option value="${esc(c.id)}" ${filterClient===c.id?'selected':''}>${esc(c.name)} · ${esc(c.client_code||'No ID')}</option>`).join('')}</select></label>`;
 const monthOptions=privateHistoryMonths(state.privateEntries,filterClient,ym,limit.slice(0,7));
 const monthJump=`<label class="private-filter-label">Month<select id="private-history-month" class="select">${monthOptions.map(value=>`<option value="${value}" ${value===ym?'selected':''}>${esc(monthLabel(value))}</option>`).join('')}</select></label>`;
 const counts=Object.create(null);
 for(const session of monthlySessions)counts[session.entry_date]=(counts[session.entry_date]||0)+1;
 const fee=dailySessions.reduce((sum,e)=>sum+Number(e.session_fee_cents||0),0);
 const paid=dailySessions.reduce((sum,e)=>sum+Number(e.paid_cents||0),0);
 const deposits=dailyDeposits.reduce((sum,e)=>sum+Number(e.deposit_cents||0),0);
 const dayControls=`<div class="private-daily-nav">
 <button type="button" class="btn btn-light btn-icon" data-action="private-day-prev" title="Previous day" aria-label="Previous day">${icon('chevronLeft')}</button>
 <input id="private-day-date" aria-label="Choose session date" type="date" value="${day}" max="${limit}"/>
 <button type="button" class="btn btn-light btn-icon" data-action="private-day-next" title="Next day" aria-label="Next day" ${day>=limit?'disabled':''}>${icon('chevronRight')}</button>
 <button class="btn btn-light" data-action="private-day-today" ${day===limit?'disabled':''}>Today</button></div>`;
 const weekdayOffset=(new Date(ym+'-01T12:00:00Z').getUTCDay()+6)%7;
 const calendarHeader=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=>`<span class="private-calendar-weekday">${day}</span>`).join('');
 const calendarOffset=Array.from({length:weekdayOffset},()=>'<span class="private-calendar-placeholder" aria-hidden="true"></span>').join('');
 const dayButtons=Array.from({length:days},(_,i)=>{
  const d=ym+'-'+String(i+1).padStart(2,'0'),n=counts[d]||0,disabled=d>limit;
  return `<button type="button" class="private-calendar-day ${day===d?'selected':''} ${n?'has-sessions':''}" data-action="private-day-select" data-day="${d}" ${disabled?'disabled':''} aria-label="${esc(niceDay(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'}))}, ${n} sessions" aria-pressed="${day===d}"><span>${i+1}</span>${n?`<small>${n}</small>`:'<small class="private-calendar-dot">·</small>'}</button>`;
 }).join('');
 const summary=`<div class="private-day-summary"><div><span>Sessions</span><strong>${dailySessions.length}</strong></div><div><span>Session charges</span><strong>${amount(fee)}</strong></div><div><span>Paid at sessions</span><strong>${amount(paid)}</strong></div><div><span>Balance top-ups</span><strong>${amount(deposits)}</strong></div></div>`;
 const sessionRows=dailySessions.map(e=>{
  const client=state.privateClients.find(c=>c.id===e.client_id);
  return `<tr>${dateCell(e)}<td><strong>${esc(client?.name||'Unknown client')}</strong><br/><small>${esc(client?.client_code||'No client ID')}</small></td><td>${esc(privateCoachName(e.coach_id))}</td><td class="num">${amount(e.session_fee_cents)}</td><td class="num">${amount(e.paid_cents)}</td><td>${client&&!client.deleted_at?btn('View Client','private-open-from-day','btn-light btn-xs',`data-id="${client.id}"`):'—'}</td></tr>`;
 }).join('');
 const depositRows=dailyDeposits.map(e=>{
  const client=state.privateClients.find(c=>c.id===e.client_id);
  return `<tr>${dateCell(e)}<td><strong>${esc(client?.name||'Unknown client')}</strong><br/><small>${esc(client?.client_code||'No client ID')}</small></td><td class="num">${amount(e.deposit_cents)}</td><td>${esc(e.notes||'—')}</td><td>${client&&!client.deleted_at?btn('View Client','private-open-from-day','btn-light btn-xs',`data-id="${client.id}"`):'—'}</td></tr>`;
 }).join('');
 return `<article class="panel private-daily-panel">
 <div class="private-daily-heading"><div><div class="eyebrow">Coaching activity</div><h2>${esc(historyTitle)}</h2><p>Browse recorded sessions, coaches, charges and payments across any period.</p></div>${periodControls}</div>
 <div class="private-history-filters">${clientFilter}${mode==='all'?'':monthJump}${mode==='day'?dayControls:''}</div>
 ${mode!=='all'?`
 <div class="private-month-nav"><button type="button" class="btn btn-light btn-icon" data-action="private-month-prev" title="Previous month" aria-label="Previous month">${icon('chevronLeft')}</button><strong>${monthLabel(ym)}</strong><small>${monthlySessions.length} sessions this month</small><button type="button" class="btn btn-light btn-icon" data-action="private-month-next" title="Next month" aria-label="Next month" ${ym>=monthKey(limit)?'disabled':''}>${icon('chevronRight')}</button></div>
  ${mode==='day'?`<div class="private-calendar-days" role="group" aria-label="Choose day in ${monthLabel(ym)}">${calendarHeader}${calendarOffset}${dayButtons}</div>`:''}`:''}
 ${summary}
 <div class="panel-head private-daily-table-title"><div><h2>Sessions · ${esc(rangeLabel)}</h2><p>${dailySessions.length} session${dailySessions.length===1?'':'s'} · payments shown are amounts paid at each session</p></div></div>
 <div class="data-table-wrap"><table class="data-table private-daily-table"><thead><tr>${wide?'<th>Date</th>':''}<th>Client / ID</th><th>Coach</th><th>Session fee</th><th>Paid at session</th><th>Account</th></tr></thead><tbody>${sessionRows||'<tr><td colspan="'+(wide?6:5)+'" class="panel-empty">No private sessions recorded for this selection.</td></tr>'}</tbody></table></div>
 ${dailyDeposits.length?`<div class="panel-head private-daily-table-title"><div><h2>Balance top-ups</h2><p>Deposits recorded in this period, separate from session payments</p></div></div><div class="data-table-wrap"><table class="data-table private-daily-table"><thead><tr>${wide?'<th>Date</th>':''}<th>Client / ID</th><th>Amount added</th><th>Notes</th><th>Account</th></tr></thead><tbody>${depositRows}</tbody></table></div>`:''}
 </article>`;
}

function privateBundleChoices(client,kind){
 return privateBundleOptions(privateBundleGroups(privateClientEntries(client.id),client.opening_balance_cents),
  {kind,balance:privateClientBalance(client)});
}
function privateBundleSelect(client,kind,attributes=''){
 if(!client)return '';
 const options=privateBundleChoices(client,kind),only=options.length===1;
 if(only)return '<input type="hidden" name="bundle_choice" value="'+esc(options[0].value)+'" '+attributes+'><small class="form-hint">'+esc(options[0].label)+'</small>';
 return '<label class="form-field"><span>Session bundle</span><select name="bundle_choice" class="form-input" required '+attributes+'>'+
  (only?'':'<option value="">Choose a bundle, or Other</option>')+
  options.map(o=>'<option value="'+esc(o.value)+'"'+(only?' selected':'')+'>'+esc(o.label)+'</option>').join('')+
  '</select></label>';
}
function privateBundleRequest(client,kind,choice,newId){
 if(!client)throw Error('Client unavailable; refresh the account.');
 if(kind==='session'&&client.bundle_freeze_history?.some(p=>!p.resumed_on))throw Error('Resume the frozen bundle before recording sessions.');
 return privateBundlePayload(privateBundleChoices(client,kind),choice,newId);
}
function privateBundleExpiryRows(){
 if(!state.privateLoaded||state.privateError||!staffPermission('private-clients_view'))return [];
 const entriesByClient=new Map();
 for(const e of state.privateEntries){if(e.voided_at)continue; if(!entriesByClient.has(e.client_id))entriesByClient.set(e.client_id,[]);entriesByClient.get(e.client_id).push(e);}
 return state.privateClients.filter(c=>!c.deleted_at).flatMap(client=>{
  const entries=entriesByClient.get(client.id)||[],group=activePrivateBundle(privateBundleGroups(entries,client.opening_balance_cents)),expiry=privateBundleExpiry(group,today(),client.bundle_freeze_history);
  if(!expiry||expiry.status==='active')return [];
  const balance=Number(client.opening_balance_cents||0)+entries.reduce((n,e)=>n+privateEntryDelta(e),0);
  return [{client,group,expiry,balance}];
 }).sort((a,b)=>a.expiry.daysLeft-b.expiry.daysLeft||a.client.name.localeCompare(b.client.name));
}
function privateFreezeButton(client,group,expiry){
 if(!group||!expiry||!staffPermission('private-clients_freeze'))return '';
 return btn(expiry.status==='frozen'?'Resume bundle':'Freeze bundle','private-freeze-bundle','btn-light btn-xs','data-id="'+esc(client.id)+'" data-bundle="'+esc(group.id)+'"');
}
function privateBundleExpiryPanel(){
 const rows=privateBundleExpiryRows();
 const labels={frozen:'Frozen',expiring:'Expiring soon',grace:'Grace period',review:'Ready for review'};
 const count=status=>rows.filter(r=>r.expiry.status===status).length;
 return '<section class="finance-grid three-up">'+summaryCard('Expiring soon',count('expiring'),'Within 10 days','calendar')+summaryCard('Grace period',count('grace'),'10 additional days','calendar')+summaryCard('Ready for review',count('review'),'No automatic clearing','wallet')+summaryCard('Frozen',count('frozen'),'Countdown paused','calendar')+'</section>'+
 '<article class="panel"><div class="panel-head"><div><h2>Bundle Expiry</h2><p>Two calendar months from the first recorded installment or session, plus 10 grace days. Balances never clear automatically.</p></div></div>'+
 '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Client</th><th>Bundle</th><th>Started</th><th>Expires</th><th>Grace ends</th><th>Status</th><th>Balance</th><th>Action</th></tr></thead><tbody>'+
 (rows.map(({client,group,expiry,balance})=>'<tr><td><strong>'+esc(client.name)+'</strong><br><small>'+esc(client.client_code||'')+'</small></td><td>'+group.sessions+'/'+group.size+' completed<br><small>'+(group.size-group.sessions)+' remaining</small></td><td>'+esc(expiry.start)+'</td><td>'+esc(expiry.expires)+'</td><td>'+esc(expiry.graceEnds)+'</td><td>'+tag(labels[expiry.status],expiry.status==='review'?'red':'amber')+'<br><small>'+esc(expiry.status==='frozen'?'Countdown paused · '+expiry.freeze.active.reason:expiry.status==='expiring'?expiry.daysLeft+' days left':expiry.status==='grace'?expiry.graceDaysLeft+' grace days left':'Grace period ended')+'</small></td><td>'+esc(privateBalanceLabel(balance))+'</td><td>'+btn('View client','private-open-from-day','btn-light btn-xs','data-id="'+esc(client.id)+'"')+
 (state.staff?.role==='admin'?privateFreezeButton(client,group,expiry):'')+
 (expiry.status==='review'&&balance>=0&&state.staff?.role==='admin'?btn('Clear expired balance','private-expire-bundle','btn-danger btn-xs','data-id="'+esc(client.id)+'" data-bundle="'+esc(group.id)+'"'):'')+
 (expiry.status==='review'&&balance<0?'<small>Outstanding debt cannot be cleared here.</small>':'')+'</td></tr>').join('')||'<tr><td colspan="8" class="panel-empty">No bundles within the expiry or grace-period window.</td></tr>')+'</tbody></table></div><p class="management-note">Leave an account unchanged if you decide not to clear it. Clearing is a non-cash adjustment, not a refund.</p></article>';
}
function privateBundleHeading(group){
 const dates=group.rows.map(r=>r.entry.entry_date),first=dates.at(-1),last=dates[0];
 const title=group.size?group.size+'-session bundle · '+group.sessions+'/'+group.size+' completed':
  'Unclassified payment period · '+group.sessions+' session'+(group.sessions===1?'':'s');
 const progress=group.size?(group.closed?'Closed':group.sessions===group.size?'Complete':Math.max(0,group.size-group.sessions)+' remaining'):'Historical / unclassified';
 return '<tr class="private-bundle-heading"><td colspan="6"><strong>'+esc(title)+'</strong><br/><small>'+
  esc(niceDay(first,{month:'short',day:'numeric',year:'numeric'})+(first!==last?' – '+niceDay(last,{month:'short',day:'numeric',year:'numeric'}):'')+
  ' · '+progress)+' · Charges '+amount(group.charges)+' · Payments '+amount(group.payments)+'</small></td></tr>';
}

function privateScheduledTrainingPanel(client){
 const bookings=state.privateBookings.filter(b=>
  b.private_client_id===client.id&&b.status!=='cancelled')
  .sort((a,b)=>b.business_date.localeCompare(a.business_date)||
    String(b.booking_start_time).localeCompare(String(a.booking_start_time)));
 if(!bookings.length)return '';
 const current=today();
 const options=value=>'<option value="">Choose coach</option>'+groupedCoachOptions(state.privateCoaches.filter(c=>c.active),value);
 const rows=bookings.map(b=>{
  const entry=b.private_session_entry_id?
   state.privateEntries.find(e=>e.id===b.private_session_entry_id&&!e.voided_at):null;
  const status=entry?'Recorded in private ledger':b.status==='tentative'?'Tentative':
   b.business_date>current?'Upcoming':'Awaiting completion';
  const due=!entry&&b.status==='confirmed'&&b.business_date<=current&&!b.private_session_entry_id;
  return '<div class="private-training-item"><div><strong>'+esc(niceDay(b.business_date))+
   ' · '+esc(String(b.booking_start_time||'').slice(0,5))+'–'+esc(String(b.booking_end_time||'').slice(0,5))+
   '</strong><small>'+esc((b.sport||'padel')+' · '+b.court_number)+
   ' · '+esc(status)+(b.notes?' · '+esc(b.notes):'')+'</small></div>'+
   '<div class="private-training-fee">'+amount(b.private_session_fee_cents||0)+
   '<small>Session fee · not a court receipt</small></div>'+
   '<div class="private-training-actions">'+(due?
    '<select aria-label="Coach for '+esc(client.name)+' training" data-private-training-coach="'+esc(b.id)+'">'+
      options(b.private_coach_id)+'</select>'+
    privateBundleSelect(client,'session','data-private-training-bundle="'+esc(b.id)+'"')+
    btn('Record completed session','private-complete-training','btn-primary btn-xs', 'data-id="'+esc(b.id)+'"'):
    (b.private_session_entry_id&&state.staff?.role==='admin'?
      (entry?btn('Edit session','private-correct-training','btn-light btn-xs','data-id="'+esc(b.id)+'" data-mode="edit"'):'')+
      btn('Undo confirmation','private-correct-training','btn-light btn-xs','data-id="'+esc(b.id)+'" data-mode="undo"')+
      btn('Cancel reservation','private-correct-training','btn-danger btn-xs','data-id="'+esc(b.id)+'" data-mode="cancel"'):'')
     )+'</div></div>';
 }).join('');
 return '<section class="private-scheduled-bookings"><div class="private-scheduled-head"><div>'+
  '<h3>Private training reservations</h3><p>'+bookings.length+
  ' bookings · only recorded sessions affect the account balance</p></div></div>'+
  '<div class="private-training-list">'+rows+'</div></section>';
}
function upcomingPrivateTrainingsPanel(){
 const upcoming=state.privateBookings.filter(b=>b.status!=='cancelled'&&
  !b.private_session_entry_id&&b.business_date>=today())
  .sort((a,b)=>a.business_date.localeCompare(b.business_date)||
   String(a.booking_start_time).localeCompare(String(b.booking_start_time)));
 if(!upcoming.length)return '';
 const rows=upcoming.slice(0,12).map(b=>{
  const client=state.privateClients.find(c=>c.id===b.private_client_id&&!c.deleted_at);
  return '<div class="private-training-item"><div><strong>'+esc(client?.name||'Private client')+debtReminderMarkup(client?.name,true)+
    '</strong><small>'+esc(niceDay(b.business_date))+' · '+
    esc(String(b.booking_start_time||'').slice(0,5))+' · '+esc((b.sport||'padel')+' '+b.court_number)+'</small></div>'+
    '<div class="private-training-fee">'+amount(b.private_session_fee_cents||0)+'</div>'+
    '<div class="private-training-actions">'+(client?
     btn('View client','private-open-from-day','btn-light btn-xs','data-id="'+esc(client.id)+'"'):
     '<small>Client unavailable</small>')+'</div></div>';
 }).join('');
 return '<section class="private-scheduled-bookings"><div class="private-scheduled-head"><div>'+
  '<h3>Upcoming private training</h3><p>'+upcoming.length+
  ' scheduled · charges are recorded only after completion</p></div></div>'+
  '<div class="private-training-list">'+rows+'</div></section>';
}
function privateClientsPage(){
 const ready=state.privateLoaded&&!state.privateError;
 const directoryClients=state.privateClients.filter(c=>!c.deleted_at);
 const balances=new Map(directoryClients.map(c=>[c.id,privateClientBalance(c)]));
 const sessionToday=new Set(privateDayEntries(today()).map(e=>e.client_id));
 const rows=directoryClients.filter(c=>privateClientDirectoryVisible(c,balances.get(c.id),{includeInactive:state.privateShowArchived,search:state.privateSearch,filter:state.privateListFilter,hasSessionToday:sessionToday.has(c.id)})).sort((a,b)=>comparePrivateClients(a,b));
 const selectedId=visiblePrivateClientSelection(rows,state.privateSelected);
 if(selectedId!==state.privateSelected){state.privateSelected=selectedId;state.privateNotesOpen=false;}
 const selected=rows.find(c=>c.id===selectedId)||null;
 const active=directoryClients.filter(c=>privateClientIsActive(c,balances.get(c.id))),stats=active.map(c=>({client:c,balance:balances.get(c.id)}));
 const credit=stats.filter(x=>x.balance>0).reduce((sum,x)=>sum+x.balance,0);
 const owed=stats.filter(x=>x.balance<0).reduce((sum,x)=>sum-x.balance,0);
 const activeSessions=state.privateEntries.filter(r=>r.entry_type==='session'&&!r.voided_at);
 const controls=btn(`${icon('plus')} Add Client`,'private-add-client','btn-primary')+(ready&&state.staff?.role==='admin'?btn('Manage Coaches','manage-people','btn-light'):'')+(ready?btn(`${icon('download')} Export Client CSV`,'private-export','btn-light',!selected?'disabled':''):'');
 const headline=heading('Client coaching','Private Sessions','Track client IDs, coaching sessions, payments, prepaid credit, and outstanding balances.',controls);
 if(!ready)return `${headline}<div class="panel"><div class="panel-body"><div class="empty-prompt"><strong>${state.privateLoading?'Loading private sessions…':state.privateError?'Private Sessions unavailable':'Loading client records…'}</strong><span>${state.privateError?esc(state.privateError):'Client and coach records are visible only to authorized staff.'}</span>${state.privateError?btn('Try again','private-retry','btn-light'):''}</div></div></div>`;
 const view=workspaceMode('private-clients'),tabs=pageWorkspaceTabs('private-clients');
 const intro=`<section class="finance-grid four-up">${summaryCard('Active clients',active.length,'Non-zero balances','users',true)}${summaryCard('Sessions recorded',activeSessions.length,'Across all recorded dates','calendar')}${summaryCard('Client credit',amount(credit),'Prepaid balances','wallet')}${summaryCard('Outstanding',amount(owed),'Total amount owed','activity')}</section>`;
 const prefix=headline+tabs+intro;
 if(view==='schedule')return prefix+'<section class="po-workspace-content">'+(upcomingPrivateTrainingsPanel()||'<div class="panel panel-empty">No upcoming private training scheduled.</div>')+'<p class="management-note">Open a client to manage or complete their booked training.</p></section>';
 if(view==='history')return prefix+'<section class="po-workspace-content">'+privateDailySessionsPanel()+'</section>';
 if(view==='bundles')return prefix+'<section class="po-workspace-content">'+privateBundleExpiryPanel()+'</section>';
 const search=`<div class="private-directory-head">
 <label class="search">${icon('search')}<input id="private-client-search" placeholder="Search by name or client ID…" autocomplete="off" value="${esc(state.privateSearch)}"/></label>
 <div class="private-directory-selects">
  <label class="private-filter-label">Show<select id="private-client-filter" class="select" aria-label="Filter clients by balance"><option value="all" ${state.privateListFilter==='all'?'selected':''}>All clients</option><option value="owing" ${state.privateListFilter==='owing'?'selected':''}>Owes us only</option><option value="credit" ${state.privateListFilter==='credit'?'selected':''}>Has credit only</option></select></label>
  <label class="private-filter-label">Sort<select id="private-client-sort" class="select" aria-label="Sort clients"><option value="name" ${state.privateSort==='name'?'selected':''}>Name (A–Z)</option><option value="id" ${state.privateSort==='id'?'selected':''}>Client ID (numeric)</option><option value="balance-asc" ${state.privateSort==='balance-asc'?'selected':''}>Balance amount (low to high)</option><option value="balance-desc" ${state.privateSort==='balance-desc'?'selected':''}>Balance amount (high to low)</option></select></label>
 </div>
 <label class="private-archive-check"><input type="checkbox" id="private-show-archived" ${state.privateShowArchived?'checked':''}/> Include inactive clients</label><small class="form-hint">Zero balances are inactive automatically. Today’s session clients remain visible; search includes inactive clients.</small>
 </div>`;

 const clientButtons=rows.map(c=>{
  const balance=privateClientBalance(c);
  return `<button type="button" class="private-client-row ${selected?.id===c.id?'selected':''}" data-action="private-select-client" data-id="${c.id}"><span class="po-v3-account-avatar" aria-hidden="true">${esc(initials(c.name))}</span><div class="private-client-heading"><strong>${esc(c.name)}</strong>${privateClientIsActive(c,balance)?'':tag('Inactive','gray')}</div><small>${esc(c.client_code||'No ID assigned')}</small><span class="private-client-balance ${balance<0?'negative':''}">${privateBalanceLabel(balance)}</span></button>`;
 }).join('')||'<div class="panel-empty">No matching clients.</div>';
 const panel=`<article class="panel private-directory"><div class="panel-head"><div><h2>Clients</h2><p>${rows.length} shown · ${active.length} active${state.privateListFilter==='owing'?' · outstanding balances only':state.privateListFilter==='credit'?' · credit balances only':''}</p></div></div>${search}<div class="private-client-list">${clientButtons}</div></article>`;
 if(!selected){
  return `${prefix}<div class="private-layout">${panel}<article class="panel"><div class="empty-prompt"><strong>${state.privateClients.length?'No clients match these filters':'No client records yet'}</strong><span>${state.privateClients.length?'Include inactive clients or search by name or ID.':'Add a client to start tracking private coaching.'}</span>${state.privateClients.length?btn('Show All Clients','private-reset-filters','btn-light'):btn(`${icon('plus')} Add First Client`,'private-add-client','btn-primary')}</div></article></div>`;
 }
 const balance=privateClientBalance(selected),entries=privateClientEntries(selected.id),sessions=entries.filter(e=>e.entry_type==='session');
 const bundles=privateBundleGroups(entries,selected.opening_balance_cents);
 const latestBundle=activePrivateBundle(bundles),bundleExpiry=privateBundleExpiry(latestBundle,today(),selected.bundle_freeze_history);
 const details=`<div class="private-detail">
 <div class="private-detail-header"><div><div class="eyebrow">${esc(selected.client_code||'ID NOT ASSIGNED')}</div><h2>${esc(selected.name)}</h2><details class="private-client-notes" data-private-client-notes ${state.privateNotesOpen?'open':''}><summary>Internal notes</summary><p>${selected.notes?esc(selected.notes):'No internal notes saved.'}</p></details><p>${selected.contact?esc(selected.contact):'Client account'} · ${sessions.length} session${sessions.length===1?'':'s'}</p></div><div class="private-balance-box ${balance<0?'negative':''}"><small>${balance<0?'Outstanding':'Account credit'}</small><strong>${amount(Math.abs(balance))}</strong></div></div>
 <div class="private-client-actions">${btn(`${icon('plus')} Record Session`,'private-record-session','btn-primary',selected.active&&bundleExpiry?.status!=='frozen'?'':'disabled')}${btn('Add Balance','private-add-balance','btn-light',selected.active?'':'disabled')}${btn('Edit Client','private-edit-client','btn-light')}${state.staff?.role==='admin'?btn('Close Balance','private-close-balance','btn-danger',balance>0&&bundleExpiry?.status!=='frozen'?'':`disabled title="No available credit or bundle frozen"`)+btn('Clear Balance','private-clear-balance','btn-light',balance!==0&&bundleExpiry?.status!=='frozen'?'':`disabled title="Balance is zero or bundle frozen"`):''}</div>
 <div class="private-account-note">Balance = opening balance + top-ups + paid amounts − session fees. Scheduled private trainings only affect balances after a completed session is recorded. Bundles count completed sessions independently of the dollar balance.</div>
 ${latestBundle?`<div class="notice"><strong>${latestBundle.size}-session bundle · ${latestBundle.sessions}/${latestBundle.size} completed</strong><p>${latestBundle.sessions===latestBundle.size?'Bundle complete':Math.max(0,latestBundle.size-latestBundle.sessions)+' sessions remaining'}. Payments do not reset this count.</p>${bundleExpiry?`<small>Started ${esc(bundleExpiry.start)} · expires ${esc(bundleExpiry.expires)} · grace ends ${esc(bundleExpiry.graceEnds)}</small>${bundleExpiry.status==='frozen'?`<p><strong>Frozen since ${esc(bundleExpiry.freeze.active.frozen_on)}</strong> · ${esc(bundleExpiry.freeze.active.reason)}${bundleExpiry.freeze.active.expected_return?' · Expected return '+esc(bundleExpiry.freeze.active.expected_return):''}</p>`:''}${privateFreezeButton(selected,latestBundle,bundleExpiry)}${bundleExpiry.freeze?.periods.length?`<details><summary>Freeze history</summary>${bundleExpiry.freeze.periods.map(p=>`<p>${esc(p.frozen_on)} → ${esc(p.resumed_on||'Still frozen')} · ${esc(p.reason)}</p>`).join('')}</details>`:''}`:''}</div>`:'' }
 ${debtReminderMarkup(selected.name,false,true)}
 ${privateScheduledTrainingPanel(selected)}
 <div class="panel-head private-ledger-head"><div><h2>Session & payment history · Bundles</h2><p>${entries.length} recorded entries · ${sessions.length} sessions</p></div>${btn('View all sessions','private-client-history','btn-light btn-xs','data-id="'+esc(selected.id)+'"')}</div>
 ${Number(selected.opening_balance_cents||0)!==0?`<div class="notice"><strong>Opening balance: ${privateBalanceLabel(Number(selected.opening_balance_cents))}</strong><p>Carried-over balance; individual historical sessions are only listed if they were recorded in this system.</p></div>`:''}
 <div class="data-table-wrap"><table class="data-table private-ledger-table"><thead><tr><th>Date</th><th>Type / coach</th><th>Charge</th><th>Paid / top-up</th><th>Balance</th><th>Action</th></tr></thead><tbody>
 ${bundles.length?bundles.map(group=>privateBundleHeading(group)+group.rows.map(({entry:e,remaining:v})=>`<tr><td>${niceDay(e.entry_date,{month:'short',day:'numeric',year:'numeric'})}</td><td><strong>${e.entry_type==='session'?'Private session':e.entry_type==='deposit'?'Balance top-up':e.entry_type==='bundle_expire'?'Expired credit cleared (non-cash)':e.entry_type==='balance_clear'?privateClearedLabel(e):'Balance closed'}</strong><br/><small>${e.entry_type==='session'?esc(privateCoachName(e.coach_id)):esc(e.notes||(e.entry_type==='deposit'?'Deposit':e.entry_type==='balance_clear'?'No money received or returned':'Credit returned to client'))}</small>${e.entry_type==='session'&&e.notes?`<br/><small>${esc(e.notes)}</small>`:''}</td><td>${e.entry_type==='session'||e.entry_type==='balance_close'||e.entry_type==='bundle_expire'?amount(e.session_fee_cents):'—'}</td><td>${e.entry_type==='deposit'?amount(e.deposit_cents):e.entry_type==='session'?amount(e.paid_cents):'—'}</td><td class="${v<0?'private-negative':''}">${privateBalanceLabel(v)}</td><td>${state.staff?.role==='admin'&&e.entry_type!=='bundle_expire'?btn('Void','private-void-entry','btn-danger btn-xs',`data-id="${e.id}"`):'<span class="tiny">Recorded</span>'}</td></tr>`).join('')).join(''):'<tr><td colspan="6" class="panel-empty">No sessions or payments recorded yet.</td></tr>'}
 </tbody></table></div>
 </div>`;
 return `${prefix}${accountViewControls("private-clients",selected)}<div class="private-layout${accountViewClass("private-clients",selected)}">${panel}<article class="panel po-private-account-panel">${details}</article></div>`;
}

function exportPrivateClientCSV(){
 const c=state.privateClients.find(x=>x.id===state.privateSelected);
 if(!c||!state.privateLoaded||state.privateLoading)throw Error('Choose a client to export.');
 const rows=[['PADEL ON','Private Coaching Client Statement'],['Client ID',c.client_code||'Unassigned'],['Client',c.name],['Opening balance USD',(Number(c.opening_balance_cents)/100).toFixed(2)],[],['Date','Type','Coach','Session fee USD','Paid USD','Deposit USD','Running balance USD','Bundle size','Bundle ID','Notes']];
 let running=Number(c.opening_balance_cents||0);
 for(const e of privateClientEntries(c.id)){
  running+=privateEntryDelta(e);
  rows.push([e.entry_date,e.entry_type==='balance_clear'?privateClearedLabel(e):e.entry_type,e.entry_type==='session'?privateCoachName(e.coach_id):'',(Number(e.session_fee_cents)/100).toFixed(2),(Number(e.paid_cents)/100).toFixed(2),(Number(e.deposit_cents)/100).toFixed(2),(running/100).toFixed(2),e.bundle_size||'',e.bundle_id||'',e.notes]);
 }
 rows.push([],['ENDING BALANCE USD',(running/100).toFixed(2)]);
 downloadCSV(rows,'padel-on-client-'+String(c.client_code||c.id).replace(/[^A-Za-z0-9_-]/g,'-')+'.csv');
}


const clubAState={owner:null,month:null,rows:[],rate:null,loading:false,ready:false,error:'',seq:0,saving:false};
function resetClubAUsage(){Object.assign(clubAState,{owner:null,month:null,rows:[],rate:null,loading:false,ready:false,error:'',seq:clubAState.seq+1,saving:false});}
function clubAAllowed(){return state.tab==='cluba-usage'&&staffPermission('cluba-usage_view')&&Boolean(api.getSession()?.user?.id);}
function clubAOwner(){return api.getSession()?.user?.id;}
async function loadClubAUsage(){
 if(!clubAAllowed()||clubAState.loading||clubAState.saving)return;
 const owner=clubAOwner(),month=clubAState.month||monthKey(today()),seq=++clubAState.seq;
 Object.assign(clubAState,{owner,month,loading:true,error:'',ready:false,rows:[],rate:null});render();
 try{
  const [rows,rates]=await Promise.all([
   api.listAll('cluba_usage_entries','taken_on=gte.'+month+'-01&taken_on=lt.'+shiftMonth(month,1)+'-01&order=taken_on.desc,created_at.desc,id.desc'),
   api.list('cluba_monthly_prices','effective_month=lte.'+month+'-01&order=effective_month.desc&limit=1')
  ]);
  if(seq!==clubAState.seq||clubAOwner()!==owner)return;
  Object.assign(clubAState,{rows,rate:rates[0]||null,ready:true});
 }catch(err){if(seq===clubAState.seq)clubAState.error=err.message||'Could not load ClubA usage.';}
 finally{if(seq===clubAState.seq){clubAState.loading=false;if(clubAAllowed())render();}}
}
function clubAUsagePage(){
 const owner=clubAOwner();
 if(clubAState.owner!==owner){resetClubAUsage();clubAState.owner=owner;clubAState.month=monthKey(today());}
 if(!clubAState.ready&&!clubAState.loading&&!clubAState.error)queueMicrotask(()=>{if(clubAAllowed())void loadClubAUsage();});
 const c=clubAState,month=c.month,admin=state.staff?.role==='admin',canAdd=staffPermission('cluba-usage_add');
 const head=heading('Ordering tools','ClubA Usage','Monthly water and other item usage. Separate from club finances.',btn(icon('refresh')+' Refresh','cluba-refresh','btn-light'));
 const controls='<div class="toolbar" data-cluba-region="controls"><div class="money-note">Water quantities are cases; other items use individual quantities · USD</div><div class="month-control"><button type="button" data-action="cluba-prev" aria-label="Previous month">'+icon('chevronLeft')+'</button><strong>'+monthLabel(month)+'</strong><button type="button" data-action="cluba-next" aria-label="Next month" '+(month>=monthKey(today())?'disabled':'')+'>'+icon('chevronRight')+'</button></div></div>';
 if(!c.ready)return head+controls+'<article class="panel settings-box" role="status">'+esc(c.error||'Loading monthly usage…')+'</article>';
 const {large,small,largeCost,smallCost,otherQuantity,otherCost,otherGroups,total}=clubAUsageModule.summarizeClubAItems(c.rows,c.rate);
 const money=v=>v===null?'Not set':amount(v);
 const unit=(key)=>c.rate?amount(c.rate[key])+'/case':'Price not set';
 const date=month===monthKey(today())?today():month+'-01';
 const dateField=()=>field('taken_on','Date taken',date,'date','required min="'+month+'-01" max="'+(month===monthKey(today())?today():addDays(shiftMonth(month,1)+'-01',-1))+'"');
 const form=canAdd?'<article class="panel settings-box cluba-form-card"><header class="cluba-form-head"><h3>Record water taken</h3><p>Enter the date and number of cases collected by ClubA.</p></header><form data-cluba-save="entry"><div class="cluba-fields cluba-entry-fields">'+field('taken_on','Date taken',date,'date','required min="'+month+'-01" max="'+(month===monthKey(today())?today():addDays(shiftMonth(month,1)+'-01',-1))+'"')+field('large_cases','1.5 L water cases','0','number','required min="0" max="10000" step="1"')+field('small_cases','0.5 L water cases','0','number','required min="0" max="10000" step="1"')+'</div><button class="btn btn-primary" type="submit">'+icon('plus')+' Record usage</button></form></article>':'';
 const other=canAdd?'<article class="panel settings-box cluba-form-card"><header class="cluba-form-head"><h3>Record other items</h3><p>Enter the item, date, quantity and unit cost for this entry.</p></header><form data-cluba-save="other"><div class="cluba-fields cluba-other-fields">'+dateField()+field('item_name','Item name','','text','required maxlength="120" placeholder="e.g. Juice"')+field('item_quantity','Quantity','1','number','required min="1" max="10000" step="1"')+field('item_price','Cost per item ($)','','number','required min="0" max="1000000" step="0.01"')+'</div><button class="btn btn-primary" type="submit">'+icon('plus')+' Record item</button></form></article>':'';
 const price=admin?'<article class="panel settings-box cluba-form-card" data-cluba-region="prices"><header class="cluba-form-head"><h3>Case costs (admin only)</h3><p>Prices carry forward from the selected month. Earlier months remain unchanged.</p></header><form data-cluba-save="price"><div class="cluba-fields cluba-price-fields">'+field('large_price','1.5 L water case cost ($)',c.rate?(c.rate.large_cents/100).toFixed(2):'','number','required min="0" max="1000000" step="0.01"')+field('small_price','0.5 L water case cost ($)',c.rate?(c.rate.small_cents/100).toFixed(2):'','number','required min="0" max="1000000" step="0.01"')+'</div><button class="btn btn-primary" type="submit">Save prices for '+monthLabel(month)+'</button></form></article>':'';
 const customBreakdown=otherGroups.map(g=>'<tr><td>'+esc(g.name)+'</td><td class="num">'+g.quantity+'</td><td class="num">'+(g.unitCents===null?'Mixed prices':amount(g.unitCents)+'/item')+'</td><td class="num">'+amount(g.cost)+'</td></tr>').join('');
 const history=c.rows.map(r=>{
  const isOther=Boolean(r.item_name);
  const cost=isOther?Number(r.item_quantity)*Number(r.item_unit_cents):c.rate?r.large_cases*c.rate.large_cents+r.small_cases*c.rate.small_cents:null;
  return '<tr><td>'+esc(niceDay(r.taken_on,{month:'short',day:'numeric',year:'numeric'}))+'</td><td class="num">'+(isOther?'—':r.large_cases)+'</td><td class="num">'+(isOther?'—':r.small_cases)+'</td><td>'+(isOther?'<strong>'+esc(r.item_name)+'</strong><br><small>'+r.item_quantity+' × '+amount(r.item_unit_cents)+'</small>':'—')+'</td><td class="num">'+money(cost)+'</td>'+(admin?'<td>'+btn('Remove','cluba-delete','btn-danger btn-xs','data-id="'+esc(r.id)+'"')+'</td>':'')+'</tr>';
 }).join('');
 return head+'<div class="cluba-sections" data-cluba-month="'+esc(month)+'">'+controls+
 '<section class="finance-grid four-up matchmaking-streak-grid" data-cluba-region="summary">'+summaryCard('1.5 L water cases',large,unit('large_cents'),'package')+summaryCard('0.5 L water cases',small,unit('small_cents'),'package')+summaryCard('Total water cases',large+small,otherQuantity+' other items · '+amount(otherCost),'list')+summaryCard('Total monthly cost',money(total),total===null?'Water prices not set':'Water and other items combined','wallet',true)+'</section>'+
 '<article class="panel" data-cluba-region="breakdown"><div class="panel-head"><div><h2>Monthly cost breakdown</h2><p>'+monthLabel(month)+'</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Item</th><th>Quantity</th><th>Unit cost</th><th>Total cost</th></tr></thead><tbody><tr><td>1.5 L water case</td><td>'+large+'</td><td>'+unit('large_cents')+'</td><td>'+money(largeCost)+'</td></tr><tr><td>0.5 L water case</td><td>'+small+'</td><td>'+unit('small_cents')+'</td><td>'+money(smallCost)+'</td></tr>'+customBreakdown+'<tr><td><strong>Total</strong></td><td>'+ (large+small)+' cases / '+otherQuantity+' other</td><td>—</td><td><strong>'+money(total)+'</strong></td></tr></tbody></table></div></article>'+
 ((form||other)?'<section class="cluba-form-grid'+(form&&other?' cluba-form-grid-paired':'')+'" data-cluba-region="entry-forms">'+form+other+'</section>':'')+
 '<article class="panel" data-cluba-region="history"><div class="panel-head"><div><h2>Usage history</h2><p>'+monthLabel(month)+' · '+c.rows.length+' entries</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Date taken</th><th>1.5 L cases</th><th>0.5 L cases</th><th>Other item / quantity / unit cost</th><th>Cost</th>'+(admin?'<th>Actions</th>':'')+'</tr></thead><tbody>'+(history||'<tr><td class="panel-empty" colspan="'+(admin?6:5)+'">No usage recorded this month.</td></tr>')+'</tbody></table></div></article>'+price+'</div>';
}
async function clubAAction(act,id){
 if(!clubAAllowed())throw Error('ClubA Usage access required.');
 if(act==='cluba-refresh'){await loadClubAUsage();return;}
 if(act==='cluba-prev'||act==='cluba-next'){
  if(clubAState.saving)return;
  const next=shiftMonth(clubAState.month,act==='cluba-prev'?-1:1);
  if(next>monthKey(today())||next<'1900-01')return;
  Object.assign(clubAState,{month:next,loading:false,ready:false,error:'',seq:clubAState.seq+1});
  await loadClubAUsage();return;
 }
 if(act==='cluba-delete'){
  if(state.staff?.role!=='admin'||clubAState.saving||!clubAState.rows.some(r=>r.id===id))throw Error('Administrator access required.');
  if(!window.confirm('Remove this ClubA usage entry?'))return;
  clubAState.saving=true;const owner=clubAOwner(),month=clubAState.month,seq=clubAState.seq;
  try{
   const deleted=await api.request('DELETE','cluba_usage_entries?id=eq.'+encodeURIComponent(id));
   if(!deleted?.some(r=>r.id===id))throw Error('Entry could not be removed.');
   if(owner===clubAOwner()&&clubAAllowed()&&seq===clubAState.seq&&month===clubAState.month){
    clubAState.rows=clubAState.rows.filter(r=>r.id!==id);render();toast('Usage removed');
   }
  }finally{if(owner===clubAOwner()&&seq===clubAState.seq)clubAState.saving=false;}
 }
}
async function saveClubAUsage(form){
 if(!clubAAllowed()||clubAState.saving||!clubAState.ready)throw Error('ClubA Usage is not ready.');
 const f=new FormData(form),owner=clubAOwner(),month=clubAState.month,seq=clubAState.seq,action=form.dataset.clubaSave;
 let payload;
 if(action==='entry'){
  if(!staffPermission('cluba-usage_add'))throw Error('Recording usage is not permitted.');
  const taken=String(f.get('taken_on')),large=Number(f.get('large_cases')),small=Number(f.get('small_cases'));
  clubAUsageModule.validateClubAEntry(taken,large,small,month,today());
  payload={taken_on:taken,large_cases:large,small_cases:small};
 }else if(action==='other'){
  if(!staffPermission('cluba-usage_add'))throw Error('Recording usage is not permitted.');
  const taken=String(f.get('taken_on')),name=String(f.get('item_name')||'').trim(),quantity=Number(f.get('item_quantity'));
  const rawPrice=String(f.get('item_price')??'').trim();
  if(!rawPrice)throw Error('Enter a unit cost.');
  const cents=parseUSD(rawPrice);
  clubAUsageModule.validateClubAOther(taken,name,quantity,cents,month,today());
  payload={taken_on:taken,item_name:name,item_quantity:quantity,item_unit_cents:cents,large_cases:0,small_cases:0};
 }else if(action==='price'){
  if(state.staff?.role!=='admin')throw Error('Administrator access required.');
  if(!String(f.get('large_price')).trim()||!String(f.get('small_price')).trim())throw Error('Set both prices.');
  payload={effective_month:month+'-01',large_cents:parseUSD(f.get('large_price')),small_cents:parseUSD(f.get('small_price'))};
 }else throw Error('Unknown action.');
 const button=form.querySelector('[type=submit]');clubAState.saving=true;if(button)button.disabled=true;
 try{
  const result=action==='price'
   ?await api.request('POST','cluba_monthly_prices?on_conflict=effective_month',payload,{headers:{Prefer:'resolution=merge-duplicates,return=representation'}})
   :await api.insert('cluba_usage_entries',payload);
  if(owner===clubAOwner()&&clubAAllowed()&&seq===clubAState.seq&&month===clubAState.month){
   const saved=Array.isArray(result)?result[0]:null;
   if(action==='price'&&saved?.effective_month===payload.effective_month){
    clubAState.rate=saved;
   }else if(action!=='price'&&saved?.id&&saved.taken_on?.slice(0,7)===month){
    clubAState.rows=clubAUsageModule.mergeClubASavedRow(clubAState.rows,saved);
    if(form.isConnected){form.reset();form.elements.namedItem('taken_on').value=payload.taken_on;}
   }else{
    // The write succeeded but the representation was missing: never retry an insert automatically.
    toast('Saved. Use Refresh to verify the recorded entry.',true);return;
   }
   render();toast(action==='price'?'Monthly prices saved':'Usage recorded');
  }
 }finally{if(owner===clubAOwner()&&seq===clubAState.seq)clubAState.saving=false;if(button?.isConnected)button.disabled=false;}
}

function financePage(){
 if(!state.matchmakers.length)return legacyFinancePage();
 const person=selectedMatchmaker();if(!person)return '<div class="panel-empty">No matchmaking personnel configured.</div>';
 const f=financials();
 const streak=personStreak(person),currentRate=streak.currentCommissionBps/100,fixed=person.commission_mode==='fixed';
 const tabs=clubPeopleModule.visibleMatchmakers(state.matchmakers,person.id,p=>commissionSettlement(state.month,p).carryOut).map(p=>`<button type="button" class="matchmaker-tab ${p.id===person.id?'selected':''}" data-action="select-matchmaker" data-id="${esc(p.id)}" aria-pressed="${p.id===person.id}">${esc(p.name)}</button>`).join('');
 const incomplete=person.name.startsWith('Legacy matchmaker')?`<div class="notice warn">${icon('alert')} Ask an administrator to update this matchmaker’s name.</div>`:'';
 return `${heading('Matchmaking / commissions','Revenue & Commission',`Monthly revenue and commissions for ${esc(person.name)}.`,btn(`${icon('plus')} Add Matchmaking Game`,'add-nazih','btn-primary')+btn(`${icon('download')} Export CSV`,'export-finance','btn-light'))}
 <div class="matchmaker-switch"><div class="matchmaker-switch-label">Select matchmaker</div><div class="matchmaker-tabs" role="group" aria-label="Choose matchmaking person">${tabs}</div></div>
 ${incomplete}
 <div class="toolbar po-v3-commission-controls"><div class="inline-info">${tag(commissionModeLabel(person),'gray')}${state.staff?.role==='admin'?btn('Edit Commission','edit-matchmaker-commission','btn-light',`data-id="${esc(person.id)}"`)+btn('Manage Matchmakers','manage-people','btn-light'):''}</div></div>
 <div class="toolbar"><div class="money-note">Matchmaking game amounts · full court total, Cash + Whish combined · ${esc(person.name)}</div><div class="month-control"><button data-action="prev-month" title="Previous month" aria-label="Previous month">${icon('chevronLeft')}</button><strong>${monthLabel(state.month)}</strong><button data-action="next-month" ${state.month>=monthKey(today())?'disabled':''} title="Next month" aria-label="Next month">${icon('chevronRight')}</button></div></div>
 <section class="finance-grid four-up matchmaking-streak-grid">${summaryCard('Revenue collected',amount(f.total),esc(person.name)+' · this month','wallet',true)}${summaryCard('Commission this month',amount(f.fee),state.month>=COMMISSION_ROUNDING_FROM?'Total of all games, rounded to the nearest $0.50':'Sum of each game’s applicable rate','coins')}${payableCommissionCard(state.month,person)}${summaryCard('Current commission',currentRate+'%',fixed?'Rate applicable today · per matchmaker':('Streak: '+streak.currentStreak+' day'+(streak.currentStreak===1?'':'s')+' · '+(streak.continuesToday?(streak.lastActiveDay===today()?'Active today':'Can continue today'):'Starts again on next game')),'spark')}</section>
 ${commissionSettlementPanel(state.month,person)}
 <article class="panel"><div class="panel-head"><div><h2>Matchmaking history</h2><p>${esc(person.name)} · ${monthLabel(state.month)} · ${f.rows.length} games · ${f.rows.filter(row=>row.source_reservation_id).length} from the court timetable</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Players / Notes</th><th>Revenue</th><th>Streak day</th><th>Rate</th><th>Commission</th><th>Actions</th></tr></thead><tbody>${f.rows.length?f.rows.map(row=>`<tr><td>${niceDay(row.played_on)}</td><td><strong>${esc(row.players||'Matchmaking game')}</strong><br/><small>${esc(row.notes||'—')}${row.source_reservation_id?' · Timetable (full court amount)':''}${row.source_reservation_id&&row.played_on>today()?' · Scheduled':''}</small></td><td><strong class="num">${amount(row.amount_cents)}</strong></td><td class="num">${row.commission_mode==='fixed'?'Fixed':'Day '+row.streakDay}</td><td class="num">${row.commissionBps/100}%</td><td class="num">${amount(row.commission_cents)}</td><td>${row.source_reservation_id?'<small class="hint">Edit in Court Timetable</small>':btn(icon('edit'),'edit-nazih','btn-light btn-icon btn-xs',`data-id="${row.id}" title="Edit"`)+' '+btn(icon('trash'),'delete-nazih','btn-danger btn-icon btn-xs',`data-id="${row.id}" title="Remove"`)}</td></tr>`).join(''):'<tr><td colspan="7"><div class="empty-prompt"><strong>No matchmaking records</strong><span>Add a game for this person to track the monthly revenue.</span></div></td></tr>'}</tbody></table></div></article>
 <div class="archive-note">${fixed?`New games use the fixed ${currentRate}% rate.`:"Rolling seven-day schedule: 15%, 15%, 20%, 20%, 25%, 25%, 30%. Multiple matches on one day share one rate; a missed day or completed cycle resets it."} Previous games retain their assigned commission policy.</div>`;
}
function legacyFinancePage(){const f=getMatchmakingFinance(state.finance,state.month),streak=getMatchmakingCurrentStreak(state.finance,today());return `${heading('Matchmaking / Nazih Sonbol','Revenue & Commission','Record and review matchmaking revenue by month.',btn(`${icon('plus')} Add Matchmaking Game`,'add-nazih','btn-primary'))}
<div class="toolbar"><div class="money-note">Revenue collected from other players · all figures USD</div><div class="month-control"><button data-action="prev-month" title="Previous month" aria-label="Previous month">${icon('chevronLeft')}</button><strong>${monthLabel(state.month)}</strong><button data-action="next-month" ${state.month>=monthKey(today())?'disabled':''} title="Next month" aria-label="Next month">${icon('chevronRight')}</button></div></div>
<section class="finance-grid four-up matchmaking-streak-grid">${summaryCard('Revenue collected',amount(f.total),'From other players','wallet',true)}${summaryCard('Commission this month',amount(f.fee),'Daily streak rates','coins')}${payableCommissionCard(state.month,null)}${summaryCard('Current commission',streak.currentCommissionBps/100+'%','Streak: '+streak.currentStreak+' day'+(streak.currentStreak===1?'':'s')+' · per active day','spark')}</section>
${commissionSettlementPanel(state.month,null)}
<article class="panel"><div class="panel-head"><div><h2>Matchmaking history</h2><p>${monthLabel(state.month)} · ${f.rows.length} records</p></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Players / Notes</th><th>Revenue collected</th><th>Commission</th><th>Actions</th></tr></thead><tbody>${f.rows.length?f.rows.map(r=>`<tr><td>${niceDay(r.played_on)}</td><td><strong>${esc(r.players||'Matchmaking game')}</strong><br/><small>${esc(r.notes||'—')}</small></td><td><strong class="num">${amount(r.amount_cents)}</strong></td><td class="num">${amount(r.commission_cents)}</td><td>${btn(icon('edit'),'edit-nazih','btn-light btn-icon btn-xs',`data-id="${r.id}" title="Edit"`)} ${btn(icon('trash'),'delete-nazih','btn-danger btn-icon btn-xs',`data-id="${r.id}" title="Delete"`)}</td></tr>`).join(''):`<tr><td colspan="5"><div class="empty-prompt">${icon('wallet')}<strong>No matchmaking records</strong><span>Add a game to start tracking revenue for this month.</span></div></td></tr>`}</tbody></table></div></article><div class="archive-note">Commission uses each game's assigned rate.</div>`}
function activityPage(){const recent=recentActivity(10000,state.activitySearch),showReference=state.staff?.role==='admin';return `${heading('History','Game Activity','Review recent games and benefit usage.',btn(`${icon('refresh')} Refresh`,'refresh','btn-light'))}<div class="toolbar"><label class="search">${icon('search')}<input id="activity-search" placeholder="Search player…" value="${esc(state.activitySearch)}"/></label><span class="tiny">${recent.length} entries</span></div><article class="panel"><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Player(s)</th><th>Benefit type</th>${showReference?'<th>Reference</th>':''}<th>Action</th></tr></thead><tbody>${recent.length?recent.map(r=>`<tr><td>${niceDay(r.date)}</td><td><strong>${esc(r.names)}</strong></td><td>${tag(r.type,r.type==='Paid Game'?'gray':'green')}</td>${showReference?`<td><small>${esc(r.ref.slice(0,8))}…</small></td>`:''}<td>${r.kind==='team'&&staffPermission('team_delete')?btn('Void match','void-match','btn-danger btn-xs',`data-id="${r.key}"`):'<span class="tiny">Recorded</span>'}</td></tr>`).join(''):`<tr><td colspan="${showReference?5:4}" class="panel-empty">No activity found.</td></tr>`}</tbody></table></div></article>`}
function adminAccountManagementCards(section='all'){
 const privReady=state.privateLoaded&&!state.privateError;
 const cafeReady=state.debtLoaded&&!state.debtError;
 const priv=state.privateClients.find(c=>c.id===state.settingsPrivateAccountId)||null;
 const cafe=state.debtPeople.find(c=>c.id===state.settingsCafeteriaAccountId)||null;
 function options(rows,chosen,balanceFunc){
  return '<option value="">Select an account…</option>'+rows.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>
   '<option value="'+esc(c.id)+'" '+(c.id===chosen?'selected':'')+'>'+esc(c.name)+
   (c.client_code?' · ID '+esc(c.client_code):'')+
   (c.deleted_at?' · REMOVED':'')+' · '+(balanceFunc(c)===0?'Settled':balanceFunc(c)>0?'Owes '+amount(balanceFunc(c)):'Credit '+amount(-balanceFunc(c)))+'</option>'
  ).join('');
 }
 const privateOptions=options(state.privateClients,state.settingsPrivateAccountId,c=>-privateClientBalance(c));
 const cafeOptions=options(state.debtPeople,state.settingsCafeteriaAccountId,c=>debtOutstanding(c.id));
 const privZero=priv?privateClientBalance(priv)===0:false;
 const cafeZero=cafe?debtOutstanding(cafe.id)===0:false;
 const privateStatus=!privReady?'Client details are unavailable. Refresh and try again.':priv?(priv.deleted_at?'Removed — history retained':privZero?'Balance settled — removal permitted':'Cannot remove: customer credit or debt is not zero.'):'Select the client to manage.';
 const cafeStatus=!cafeReady?'Account details are unavailable. Refresh and try again.':cafe?(cafe.deleted_at?'Removed — history retained':cafeZero?'Balance settled — removal permitted':'Cannot remove: customer debt or prepaid credit is not zero.'):'Select the person to manage.';
 const privateCard=`<article id="po-settings-private" class="panel settings-box admin-account-box"><h3>Private Sessions accounts</h3><p>Remove or restore an account. Removing a client hides their account. Their sessions and payments remain available if the account is restored.</p>
 <label class="form-field"><span>Client</span><select id="settings-private-account" class="form-input" ${!privReady?'disabled':''}>${privateOptions}</select></label>
 <small class="admin-account-status">${esc(privateStatus)}</small><div class="admin-account-buttons">
 ${btn('Remove Client','settings-private-remove','btn-danger',!priv||priv.deleted_at||!privZero?'disabled':'')}
 ${btn('Restore Client','settings-private-restore','btn-light',!priv||!priv.deleted_at?'disabled':'')}</div></article>`;
 const cafeteriaCard=`<article id="po-settings-cafe" class="panel settings-box admin-account-box"><h3>Cafeteria accounts</h3><p>Remove or restore a cafeteria account without losing previous purchases and payments.</p>
 <label class="form-field"><span>Person</span><select id="settings-cafeteria-account" class="form-input" ${!cafeReady?'disabled':''}>${cafeOptions}</select></label>
 <small class="admin-account-status">${esc(cafeStatus)}</small><div class="admin-account-buttons">
 ${btn('Remove Account','settings-cafe-remove','btn-danger',!cafe||cafe.deleted_at||!cafeZero?'disabled':'')}
 ${btn('Restore Account','settings-cafe-restore','btn-light',!cafe||!cafe.deleted_at?'disabled':'')}</div></article>`;
 if(section==='private')return privateCard;
 if(section==='cafeteria')return cafeteriaCard;
 return privateCard+cafeteriaCard;
}
function canUseOrderLists(){return Boolean(api.getSession()?.access_token&&['admin','staff'].includes(state.staff?.role)&&(staffPermission('order-counter_view')||staffPermission('reem-items_view')));}
function matchmakerCommissionSettings(){
 if(state.staff?.role!=='admin')return '';
 return clubPeopleModule.peopleSettings({coaches:state.privateCoaches,coachesReady:state.privateLoaded,coachesError:state.privateError,matchmakers:state.matchmakers,commissionLabel:commissionModeLabel},{esc,btn,tag});
}
function syncDiagnosticsCard(){
 if(state.staff?.role!=='admin'||!api.getNetworkDiagnostics)return '';
 const d=api.getNetworkDiagnostics(),size=bytes=>(bytes/1000000).toFixed(2)+' MB';
 return `<article id="po-settings-diagnostics" class="panel settings-box"><h3>Sync diagnostics</h3><p>Local browser session only. Response sizes are decoded payload sizes, not billed Supabase egress. No additional requests are made to collect these counters.</p>
 <div class="notice">Realtime: ${esc(d.status)} · Connections: ${d.reconnects} · Version checks: ${d.checks}</div>
 <div class="toolbar"><div><strong>${d.reads}</strong><div class="hint">Read requests</div></div><div><strong>${d.hits}</strong><div class="hint">Cache hits</div></div><div><strong>${esc(size(d.bytes))}</strong><div class="hint">Response payloads</div></div></div>
 <p class="hint">All requests: ${d.calls} · Failed: ${d.errors} · Cache invalidations: ${d.invalidations} · Session minutes: ${Math.floor(d.elapsedMs/60000)}</p>
 ${d.topRoutes.map(r=>`<div class="toolbar"><span>${esc(r.route)}</span><small>${r.requests} · ${esc(size(r.bytes))}</small></div>`).join('')}
 ${btn('Update counters','sync-diagnostics-refresh','btn-light')}</article>`;
}
function reminderTemplatesCard(){
 if(state.staff?.role!=='admin')return '';
 const fields=reminderEditor?Object.entries({en:'English reservation',ar:'Arabic reservation',private:'Private session',debt_en:'English unpaid balance',debt_ar:'Arabic unpaid balance',bundle_en:'English coaching bundle',bundle_ar:'Arabic coaching bundle'}).map(([key,label])=>'<label>'+label+'<textarea name="reminder-template-'+key+'" rows="7" maxlength="2000" dir="auto">'+esc((reminderEditor.draft||reminderEditor.templates)[key])+'</textarea></label>').join(''):'';
 return '<article class="panel settings-box" id="po-reminder-templates"><h3>Shared WhatsApp reminder templates</h3><p>Administrators can edit the club’s messages. Keep each message’s placeholders: name or coach, date and time for bookings, {{amount}} for unpaid balances and {{details}} for coaching bundles. Staff see updated templates when preparing their next reminder (cached up to five minutes).</p>'+
 (reminderEditor?'<div class="reminders-fields">'+fields+'</div>'+btn('Save templates','wa-templates-save','btn-primary',reminderEditorBusy?'disabled':'')+btn('Restore default text','wa-templates-default','btn-light',reminderEditorBusy?'disabled':'')+btn('Close editor','wa-templates-close','btn-light',reminderEditorBusy?'disabled':'') : btn(reminderEditorBusy?'Loading…':'Edit shared templates','wa-templates-load','btn-light',reminderEditorBusy?'disabled':''))+'</article>';
}
function settingsPage(){
 const admin=state.staff?.role==='admin';
 const listsEnabled=canUseOrderLists();
 const diagnostics=admin?syncDiagnosticsCard():'';
 const adminTools=admin?`<article class="panel settings-box"><h3>Team roster</h3><p>Add or update team members and their weekly allowances.</p>${btn(`${icon('plus')} Add Member`,'new-member','btn-primary',)}${btn(`${icon('edit')} Edit Member`,'choose-member-edit','btn-light',)}</article><article class="panel settings-box"><h3>Manual weekly reset</h3><p>Reset weekly benefit counters. Previous games are unaffected.</p>${btn('Reset One Member','reset-one','btn-light',)}${btn('Reset All Members','reset-all','btn-danger',)}</article>`:'';
 const orderListsCard=listsEnabled?'<article id="po-settings-orders" class="panel settings-box order-lists-box"><h3>Order Lists</h3><div class="order-list-options"><section class="order-list-option"><h4>Order Counter</h4><p>Count stock items, prepare a complete restocking message, and copy it for WhatsApp.</p>'+btn(icon('list')+' Open Order Counter','open-order-counter','btn-primary')+'</section><section class="order-list-option"><h4>Reem’s Items List</h4><p>Prepare Reem’s delivery order separately from the original supplier list. Copy the complete message for WhatsApp.</p>'+btn(icon('list')+' Open Reem’s Items List','open-reem-items','btn-light')+'</section></div></article>':'';
 const view=workspaceMode('settings');
 const section=(id,content)=>'<section class="po-workspace-content po-settings-view" data-settings-view="'+id+'" '+(view===id?'':'hidden')+'>'+content+'</section>';
 const content=(admin?section('club','<div id="po-settings-team" class="settings-grid">'+adminTools+(state.staff.is_owner?dataExportModule.exportHTML({btn}):'')+'</div>')+section('accounts','<div class="settings-grid">'+adminAccountManagementCards('private')+adminAccountManagementCards('cafeteria')+'</div>')+section('commissions',matchmakerCommissionSettings())+section('prices',view==='prices'?clubSettingsModule.pricesHTML(clubSettings.prices(),{esc}):'')+section('setup',view==='setup'?clubSetupModule.setupHTML(clubSettings.setup(),{esc})+'<article class="panel settings-box" id="matchpoint-courts">'+clubSetupModule.matchpointCourtsHTML(matchpointCourts,{esc,btn})+'</article>':'')+section('diagnostics',diagnostics):'')+(listsEnabled?section('ordering',orderListsCard):'')+(admin||staffPermission('settings_view')?section('whatsapp',whatsappExtensionModule.whatsappExtensionSettings()+reminderTemplatesCard()):'')+section('account',view==='account'?accountAccessModule.myAccountHTML(accountAccess.snapshot(),state.staff,{esc,btn,field,tag}):'')+section('device',liteModeCard())+section('help',view==='help'?clubHelpModule.helpHTML({admin,canOpen:tab=>canAccessTab(tab,state.staff?.role),page:lastWorkPage,openReports:clubSettings.alerts().reports?.count||0,reports:problemReports},{esc,btn}):'');
 return heading('Club tools','Settings',admin?'Manage club settings and member accounts.':'Ordering and browser tools.',btn(icon('logout')+' Sign out','signout','btn-light'))+pageWorkspaceTabs('settings')+content;
}
// Show the authenticated navigation as soon as staff access is confirmed.
// Slow unrelated team/report feeds should not hold the workspace behind a splash.
let initialSharedDataReady=false,initialSharedDataError='';
let matchHistoryReady=false,matchHistoryError='',matchHistoryEpoch=0,matchHistoryPending=null;

function renderPage(){
 if(!canAccessTab(state.tab,state.staff?.role))return heading('Account access','No workspaces available','Contact an administrator to request page permissions.',btn('Sign out','signout','btn-light'));
 if(state.tab==='dashboard'&&!completeDashboardAccess())return heading('Club workspace','Overview','Full overview totals require access to the underlying records.')+'<article class="panel settings-box"><p>Some club records are restricted for this account. Use the workspaces available in the navigation. Complete club totals are hidden to avoid misleading balances.</p>'+btn('Sign out','signout','btn-light')+'</article>';
 if(refreshPolicy.needsMatchmakingHistory(state.tab)&&!matchHistoryReady&&initialSharedDataReady)
  return '<div class="heading-row"><div><div class="eyebrow">Club workspace</div><h1>'+esc(titleFor())+'</h1></div></div><section class="panel" role="status" style="padding:20px">'+esc(matchHistoryError||'Loading commission records…')+'</section>';
 if(!initialSharedDataReady&&refreshPolicy.needsSharedData(state.tab))
  return '<div class="heading-row"><div><div class="eyebrow">Club workspace</div><h1>'+esc(titleFor())+'</h1></div></div>'+
   '<section class="panel" role="status" style="padding:20px">'+esc(initialSharedDataError||'Loading current club records…')+'</section>';
 switch(state.tab){case'top-days':return topDaysPage();case'court-heatmap':return courtHeatmapPage();case'reminders':return remindersPage.page();case'cluba-usage':return clubAUsagePage();case'dashboard':return dashboard();case'court-timetable':return heading('Facility schedule','Court Timetable','Reservations, blocked slots and private training — '+clubConfig.openingHours()+' Beirut business day.')+'<div class="ck-timetable-page">'+cafeteriaFinances.schedulerPage()+'</div>';case'cafeteria-finances':return cafeteriaFinances.page();case'cafeteria-payments':return state.staff?.role==='admin'?'<nav class="po-section-shortcuts" aria-label="Administration sections"><button type="button" data-action="workspace-section-jump" data-section="po-payment-workspace">'+icon('wallet')+' Payments</button><button type="button" data-action="workspace-section-jump" data-section="po-task-workspace">'+icon('list')+' To Do List</button></nav><section id="po-payment-workspace">'+cafeteriaPayments.page()+'</section><section id="po-task-workspace">'+cafeteriaTodo.page()+'</section>':dashboard();case'debts':return debtPage();case'consignment':return consignmentInventory.page();case'cafeteria-products':return cafeteriaProducts.page();case'team':return teamPage();case'other':return otherPage();case'finance':return financePage();case'tournament':return tournamentManagement.page();case'private-clients':return privateClientsPage();case'activity':return activityPage();case'reports':return reportsPage();case'users':return usersPage();case'logs':return logsPage();case'settings':return settingsPage();case'order-counter':return canUseOrderLists()?orderWorkspace('order-counter',orderCounter.page(state.staff?.id||state.staff?.email)):settingsPage();case'reem-items':return canUseOrderLists()?orderWorkspace('reem-items',reemItems.page(state.staff?.id||state.staff?.email)):settingsPage();default:return dashboard()}}
let lastRenderedMarkup=null,lastRenderedTab=null,lastRenderedModal=null;
// Mobile card conversion is presentation-only. Preserve every DOM node, form and action.
function enhanceResponsiveTables(root){
 const selectors='.private-daily-table,.debt-daily-table,.debt-transactions,.private-ledger-table,.report-comparison-table,.po-overview-sessions,.workspace[data-page="activity"] .data-table,.workspace[data-page="finance"] .data-table,.workspace[data-page="cluba-usage"] .data-table,.workspace[data-page="cafeteria-products"] .pos-table,.workspace[data-page="reports"] .data-table,.inv-table,.ctodo-table,.cpay-history .data-table';
 for(const table of root.querySelectorAll(selectors)){
  if(!table.classList.contains('data-table')||table.querySelector('thead th[colspan],thead th[rowspan],tbody td[rowspan],tbody tr:has(> td[colspan]:not(:only-child))'))continue;
  table.classList.add('po-mobile-card-table');
  const labels=[...table.querySelectorAll('thead tr:first-child th')].map(th=>th.textContent.trim());
  for(const row of table.querySelectorAll('tbody tr')){
   const cells=[...row.children].filter(node=>node.tagName==='TD');
   if(cells.length===1&&cells[0].colSpan>1){cells[0].classList.add('po-mobile-empty-cell');continue;}
   for(const [index,cell] of cells.entries()){
    if(!cell.dataset.label)cell.dataset.label=labels[index]||'Details';
    if(cell.querySelector(':scope > .po-mobile-cell-value'))continue;
    const value=document.createElement('span');
    value.className='po-mobile-cell-value';
    while(cell.firstChild)value.appendChild(cell.firstChild);
    cell.append(value);
   }
  }
 }
}
// Lively UI: stagger real components on navigation, not polling. Keep values and court geometry intact.
let lastAnimatedContentReady=false,dashboardChartAnimated=false,dashboardChartObserver=null;
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const motionReduced=()=>reducedMotion.matches||liteOn;
const motionEngine=motionEngineModule.createMotionEngine({reduced:motionReduced});
const {MOTION,entryFrames,staggerDelay,routeMotionAllowed,updateRailMarker}=motionEngineModule;
function playMotion(node,frames,duration,delay=0){return motionEngine.play(node,frames,duration,delay);}
function animateSyncStatus(node){if(document.hidden)return;playMotion(node?.querySelector('i'),[{opacity:.4,scale:'.7'},{opacity:1,scale:'1'}],microModule.MICRO.status);}
reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)motionEngine.cancelAll();});
let markerFrame=0;
function scheduleRailMarker(){
 cancelAnimationFrame(markerFrame);
 markerFrame=requestAnimationFrame(()=>{markerFrame=0;updateRailMarker(app);});
}
window.addEventListener('resize',scheduleRailMarker,{passive:true});
let selectionResizeFrame=0;
window.addEventListener('resize',()=>{cancelAnimationFrame(selectionResizeFrame);selectionResizeFrame=requestAnimationFrame(()=>microModule.syncSelectionMarkers(app.querySelector('.workspace'),null,{enabled:false}));},{passive:true});
const railResize=typeof ResizeObserver==='function'?new ResizeObserver(scheduleRailMarker):null;
let observedRail=null;
function syncRailMarker(){
 const rail=app.querySelector('.sidebar .menu');
 if(rail!==observedRail){railResize?.disconnect();observedRail=rail;if(rail)railResize?.observe(rail);}
 updateRailMarker(app);
}
const dashboardMotion=dashboardMotionModule.createDashboardMotion({play:playMotion});
const interactionMotion=interactionMotionModule.createInteractionMotion({play:playMotion});
function beginResultInteraction(event){
 if(!state.staff||state.modal||state.globalSearchOpen||mobileMenuOpen)return;
 interactionMotion.begin(event,app.querySelector('.workspace'),document.activeElement);
}
function animateWorkspaceEntry(){
 if(motionReduced())return;
 const workspace=app.querySelector('.workspace');
 if(!workspace)return;
 const operational=['court-timetable','cafeteria-finances'].includes(workspace.dataset.page);
 // Never apply a transform to booking lanes, drag targets, fixed actions or payment tables.
 const selectors=operational?'.heading-row,.cafe-datebar,.cafe-scheduler-toolbar,.cafe-summary>article':
  '.heading-row,.management-section-label,.quick-link,.summary-card,.club-insight-metrics>article,.management-panels>.panel,.po-frost-activity-grid>.panel,.po-v3-occupancy,.po-activity-panel,.member-card,.other-card,.ob-mobile-card,.settings-box,.order-metric,.period-control,.matchmaker-switch,.workspace > .panel,.private-directory,.private-detail,.private-daily-panel,.debt-directory,.debt-details,.debt-daily-panel,.cpay-card,.cpay-form,.inv-editor,.inv-table-panel,.tm-browser-card,.tm-workspace-panel,.order-lists-box,.report-comparison-panel,.consolidated-finance-panel';
 const candidates=[...workspace.querySelectorAll(selectors)].filter(node=>!node.closest('.cafe-timeboard,.cafe-scheduler-overlay,.modal,.global-search-dialog')&&!node.matches('.po-frost-quick')&&node.getBoundingClientRect().top<window.innerHeight+160);
 // Animate the outer surface only when a selected component contains another selected component.
 const selected=new Set(candidates);
 const nodes=candidates.filter(node=>{for(let parent=node.parentElement;parent&&parent!==workspace;parent=parent.parentElement){if(selected.has(parent))return false;}return true;}).slice(0,26);
 nodes.forEach((node,index)=>{
  const heading=node.matches('.heading-row');
  // Keep headings and operational screens stationary; controls remain readable
  // and the entrance never blocks input or changes booking dimensions.
  if(node.contains(document.activeElement))return;
  const stationary=heading||operational;
  const frames=entryFrames({stationary:operational,title:heading&&!operational});
  const animation=playMotion(node,frames,stationary?MOTION.title:MOTION.page,staggerDelay(index));
  // A keyboard or pointer interaction ends the cosmetic animation immediately.
  if(animation){
   const finish=()=>{animation.cancel();cleanup();};
   const cleanup=()=>{node.removeEventListener('focusin',finish);node.removeEventListener('pointerdown',finish);};
   node.addEventListener('focusin',finish,{once:true});
   node.addEventListener('pointerdown',finish,{once:true});
   animation.finished.then(cleanup,cleanup);
  }
 });

}
function observeDashboardChart(){
 dashboardChartObserver?.disconnect();dashboardChartObserver=null;
 if(dashboardChartAnimated||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const chart=app.querySelector('.workspace[data-page="dashboard"] .po-activity-panel');
 if(!chart)return;
 const reveal=()=>{
  if(dashboardChartAnimated||!chart.isConnected)return;
  dashboardChartAnimated=true;dashboardChartObserver?.disconnect();dashboardChartObserver=null;
  [...chart.querySelectorAll('.po-chart-bar')].forEach((bar,index)=>{
   playMotion(bar,[{scale:'1 0',opacity:.4},{scale:'1 1',opacity:1}],740,index*75);
  });
  [...chart.querySelectorAll('.po-chart-count')].forEach((count,index)=>{
   playMotion(count,[{opacity:.2,transform:'translateY(10px)'},{opacity:1,transform:'none'}],420,180+index*75);
  });
 };
 if(typeof IntersectionObserver!=='function'){reveal();return;}
 dashboardChartObserver=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))reveal();},{threshold:.2});
 dashboardChartObserver.observe(chart);
}
function render(){
 if(state.staff&&!canAccessTab(state.tab,state.staff.role))state.tab=firstAllowedStaffTab(state.staff.role);
 if(state.staff&&state.tab!=='settings')lastWorkPage=titleFor();
 if(routeInitialized&&state.staff){syncBrowserRoute(state.tab);document.title='PADEL ON · '+titleFor();}
 // The scheduler patches booking nodes without remounting the static
 // 09:00–01:00 grid, date, sport switch, or horizontal scroll state.
 if(autoRefreshRunning&&lastRenderedTab===state.tab&&
    ((state.tab==='cafeteria-finances'&&cafeteriaFinances.isTimetableMounted())||
     (state.tab==='court-timetable'&&cafeteriaFinances.schedulerMounted())))return;
 const pageChanged=lastRenderedTab!==state.tab;
 if(pageChanged)motionEngine.beginRoute(state.tab);
 formMotion.begin(state.modal);
 const html=shell();
 // Ignore identical poll results rather than replacing the whole DOM.
 if(autoRefreshRunning&&lastRenderedTab===state.tab&&html===lastRenderedMarkup)return;
 const hadModal=Boolean(app.querySelector('#modal-root > .modal-backdrop'));
 const hadSearch=Boolean(app.querySelector('.global-search-layer'));
 const previousModal=lastRenderedModal;
 const interactionTicket=interactionMotion.take();
 const navigationSnapshot=navigationMotion.captureNavigation(app);
 const oldTitle=app.querySelector('.topbar-main')?.textContent;
 const oldSync=app.querySelector('[data-sync-status]')?.dataset.syncStatus;
 const microBefore=pageChanged||motionReduced()||document.hidden||state.modal||state.globalSearchOpen||mobileMenuOpen?null:microModule.captureMicroState(app.querySelector('.workspace'));
 const overlay=activeNavigationOverlay();
 const overlayFocus=overlay?overlayTabStops(overlay).indexOf(document.activeElement):-1;
 const pageFocus=document.activeElement?.matches('.workspace h1[tabindex="-1"],.topbar-main[tabindex="-1"]');
 const searchFocus=state.globalSearchOpen&&['global-search-input','command-input'].includes(document.activeElement?.id)?document.activeElement.id:'';
 const cursor=searchFocus?document.activeElement.selectionStart:null;
 const scroll=lastRenderedTab===state.tab?
  scrollPreservation.captureScrollPosition(app,window):null;
 const regionChanges=workspaceRenderer.render(html,{forceModal:previousModal!==state.modal});
 motionEngine.sweep();
 noteInitialViewRendered();
 if(commandOpen&&state.globalSearchOpen)commandBox?.paint();
 if(regionChanges.workspaceChanged)enhanceResponsiveTables(app.querySelector('.workspace'));
 document.body.classList.toggle('mobile-menu-open',mobileMenuOpen);
 updateNavigationInert();
 lastRenderedMarkup=html;lastRenderedTab=state.tab;lastRenderedModal=state.modal;
 const motionAllowed=!motionReduced();
 const navigationChanged=routeMotionAllowed({changed:pageChanged,refresh:autoRefreshRunning,reduced:!motionAllowed,initial:regionChanges.mounted});
 const overlayEntries=overlayMotionModule.overlayEntryFlags({previousModal,nextModal:state.modal,hadModal,hadSearch,searchOpen:state.globalSearchOpen,autoRefresh:autoRefreshRunning,motionAllowed});
 const overlayFrames=[{opacity:.86,translate:mobileNavigationViewport.matches?'0 16px':'0 8px'},{opacity:1,translate:'0 0'}];
 if(overlayEntries.modal)playMotion(app.querySelector('#modal-root > .modal-backdrop > .modal'),overlayFrames,MOTION.overlay);
 if(overlayEntries.search){
  playMotion(app.querySelector('.global-search-layer > .global-search-dialog'),overlayFrames,MOTION.overlay);
  playMotion(app.querySelector('.global-search-backdrop'),[{opacity:.45},{opacity:1}],180);
 }
 navigationMotion.restoreNavigation(app,navigationSnapshot,{animate:false});
 syncRailMarker();
 if(navigationChanged&&motionAllowed&&oldTitle){
  const title=app.querySelector('.topbar-main');
  if(title&&title.textContent!==oldTitle&&!pageFocus&&!state.globalSearchOpen&&!mobileMenuOpen)
   playMotion(title,entryFrames({title:true}),MOTION.title);
 }
 if(pageChanged){lastAnimatedContentReady=false;dashboardChartAnimated=false;dashboardMotion.reset();}
 if(navigationChanged)animateWorkspaceEntry();
 // The fast-loading shell can arrive before shared records. Give the real first view its own reveal.
 if(!autoRefreshRunning&&!pageChanged&&initialSharedDataReady&&!lastAnimatedContentReady&&regionChanges.workspaceChanged)animateWorkspaceEntry();
 if(initialSharedDataReady)lastAnimatedContentReady=true;
 if(scroll)scrollPreservation.restoreScrollPosition(app,window,scroll);
 const microAllowed=motionAllowed&&!state.modal&&!state.globalSearchOpen&&!mobileMenuOpen&&!document.hidden;
 microModule.applyMicroChanges(app.querySelector('.workspace'),microBefore,{play:playMotion,enabled:microAllowed,animateSelection:!autoRefreshRunning});
 const syncNode=app.querySelector('[data-sync-status]');
 if(microModule.statusChanged(oldSync,syncNode?.dataset.syncStatus))animateSyncStatus(syncNode);
 if(!pageChanged&&!autoRefreshRunning&&!state.modal&&!state.globalSearchOpen&&!mobileMenuOpen){
  const workspace=app.querySelector('.workspace');
  interactionMotion.finish(interactionTicket,workspace,{animate:motionAllowed,restoreFocus:id=>{
   const control=document.getElementById(id);
   if(control&&workspace?.contains(control)&&document.activeElement===document.body)control.focus({preventScroll:true});
  }});
 }
 if(pageChanged)interactionMotion.reset();
 if(!autoRefreshRunning&&(regionChanges.workspaceChanged||!dashboardChartObserver))observeDashboardChart();
 else if(autoRefreshRunning){dashboardChartObserver?.disconnect();dashboardChartObserver=null;}
 dashboardMotion.observe(app.querySelector('.workspace[data-page="dashboard"]'),{enabled:motionAllowed&&!autoRefreshRunning&&!state.globalSearchOpen&&!mobileMenuOpen});
 if(searchFocus){const input=document.getElementById(searchFocus);input?.focus();if(cursor!==null)input?.setSelectionRange(cursor,cursor);}
 else if(overlayFocus>=0){
  const nextOverlay=activeNavigationOverlay();
  if(nextOverlay){
   const tabStops=overlayTabStops(nextOverlay);
   (tabStops[overlayFocus]||tabStops[0])?.focus({preventScroll:true});
  }
 }else if(pageFocus)focusPageHeading();
 mobileFormViewport.refresh();
 schedulePosBasketFit();
}
// Sell tab on a computer: the basket scrolls inside itself and its checkout bar (total +
// Complete sale) stays on screen. Its height is the room between where the basket starts
// (or the top bar, once it sticks) and the bottom dock, kept in one CSS variable.
let posFitFrame=0;
function schedulePosBasketFit(){
 if(posFitFrame)return;
 posFitFrame=requestAnimationFrame(()=>{
  posFitFrame=0;
  const basket=document.querySelector('.pos-layout>.pos-basket');
  if(!basket||innerWidth<=900)return;
  const top=Math.max(sellFullscreen?12:100,Math.round(basket.getBoundingClientRect().top));
  document.documentElement.style.setProperty('--pos-basket-top',top+'px');
 });
}
addEventListener('scroll',schedulePosBasketFit,{passive:true});
addEventListener('resize',schedulePosBasketFit);
function field(name,label,value='',type='text',attr=''){const hint=/\binputmode=/.test(attr)?'':type==='number'?(/step=["']1["']/.test(attr)?' inputmode="numeric"':' inputmode="decimal"'):type==='tel'?' inputmode="tel"':'';return `<label class="form-field"><span>${label}</span><input class="form-input" name="${name}" type="${type}" value="${esc(value)}" ${attr}${hint}/></label>`}
function selectField(name,label,options,selected){return `<label class="form-field"><span>${label}</span><select class="form-input" name="${name}">${options.map(([val,lbl])=>`<option value="${esc(val)}" ${val===selected?'selected':''}>${esc(lbl)}</option>`).join('')}</select></label>`}
function textareaField(name,label,value=''){return `<label class="form-field"><span>${label}</span><textarea class="form-input" name="${name}" maxlength="500">${esc(value)}</textarea></label>`}
function debtModal(type,m){
 const person=state.debtPeople.find(p=>p.id===m.personId);
 if(type==='debt-person'){
  const edit=Boolean(person),title=edit?'Edit Cafeteria Account':'New Cafeteria Account';
  const content=`<form id="modal-form" data-save="save-debt-person">
  ${field('name','Person name',person?.name||'','text','required minlength="2" maxlength="120"')}
  ${edit?selectField('active','Account status',[['true','Active'],['false','Inactive']],person.active?'true':'false'):field('initial_debt','Initial amount owed ($)','0.00','number','required min="0" max="1000000000" step="0.01"')}
  ${edit?'':field('entry_date','Date of starting debt',today(),'date',`required max="${today()}"`)}
  ${textareaField('notes','Notes (optional)',person?.notes||'')}
  ${edit?'':'<div class="notice">Enter a starting debt now, or leave $0.00 and add purchases later.</div>'}
  ${formActions(edit?'Save Person':'Create Person')}</form>`;
  return {title,subtitle:edit?'Rename or update this account without losing its history.':'New cafeteria credit account · independent from coaching',content};
 }
 if(type==='debt-charge'||type==='debt-payment'){
  const isCharge=type==='debt-charge';
  const due=person?debtOutstanding(person.id):0;
  const content=`<form id="modal-form" data-save="${isCharge?'save-debt-charge':'save-debt-payment'}">
    ${field('entry_date',isCharge?'Purchase date':'Payment date',today(),'date',`required max="${today()}"`)}
    ${field('amount',isCharge?'Amount to add to debt ($)':'Amount received ($)','','number',`required min="0.01" max="1000000000" step="0.01" placeholder="${isCharge?'25.00':'11.00'}"`)}
    ${isCharge?'':selectField('payment_channel','Payment method',[['cash','Cash'],['whish','Whish']],'cash')}
    ${textareaField('notes',isCharge?'Items purchased / notes':'Payment notes (optional)')}
    <div class="notice">${isCharge?'Adds to the existing amount owed. Previous payments remain recorded.':`Current account: ${debtBalanceLabel(due)}. You can pay less than you owe or add extra prepaid credit for future purchases.`}</div>
    <div class="notice" data-financial-balance-preview role="status" aria-live="polite">Enter the amount to preview the resulting balance.</div>
    ${formActions(isCharge?'Add Debt':'Record Payment')}</form>`;
  return {title:isCharge?'Add Cafeteria Debt':'Record Payment / Add Credit',subtitle:person?.name||'',content};
 }
 const entry=state.debtEntries.find(e=>e.id===m.id);
 const impacted=state.debtPeople.find(p=>p.id===entry?.person_id);
 const effect=entry&&impacted?(debtOutstanding(impacted.id)+(entry.entry_type==='charge'?-1:1)*Number(entry.amount_cents)) : null;
 const detail=entry?`<div class="notice"><strong>${esc(impacted?.name||'Cafeteria account')}</strong> · ${esc(entry.entry_date)} · ${amount(Number(entry.amount_cents))}${entry.payment_channel?' · '+esc(entry.payment_channel):''}${effect!==null?' · Result: '+esc(debtBalanceLabel(effect)):''}</div>`:'';
 const content=`${detail}<div class="notice warn">Voiding this entry updates the balance. The original entry will still appear in history as voided.</div>
 <form id="modal-form" data-save="void-debt-entry">${textareaField('reason','Reason for correction')}${formActions('Void Entry',true)}</form>`;
 return {title:'Correct Cafeteria Entry',subtitle:entry?.entry_type==='charge'?'Void a debt charge':'Void a recorded payment',content,danger:true};
}
function normalizePrivateClientId(value){return String(value??'').trim().toUpperCase();}
function numericPrivateClientId(value){const code=normalizePrivateClientId(value);return /^[0-9]+$/.test(code)&&code.length<=40?code.replace(/^0+(?=[0-9])/,''):null;}
function nextPrivateClientId(clients=state.privateClients){
 const ordered=clients.filter(c=>numericPrivateClientId(c.client_code)!==null).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||String(b.id).localeCompare(String(a.id)));
 const used=new Set(ordered.map(c=>numericPrivateClientId(c.client_code)));
 let next=BigInt(ordered.length?numericPrivateClientId(ordered[0].client_code):'0')+1n;
 while(used.has(String(next)))next++;
 return String(next);
}
function privateClientIdIssue(value,editingId=null){
 const original=state.privateClients.find(c=>c.id===editingId);
 const code=normalizePrivateClientId(value);
 if(original&&code===normalizePrivateClientId(original.client_code))return '';
 if(numericPrivateClientId(code)===null||numericPrivateClientId(code)==='0')return 'Enter a positive numerical client ID using digits only.';
 if(privateClientIdOwner(code,editingId))return 'This client ID is already assigned.';
 return '';
}
function privateClientIdOwner(value,editingId=null){
 const id=normalizePrivateClientId(value);
 if(!id)return null;
 // Includes inactive clients: archived IDs remain reserved.
 return state.privateClients.find(client=>
  client.id!==editingId&&(normalizePrivateClientId(client.client_code)===id||(numericPrivateClientId(id)!==null&&numericPrivateClientId(client.client_code)===numericPrivateClientId(id)))
 )||null;
}
function validatePrivateClientIdInput(){
 const form=document.querySelector('#modal-form[data-save="save-private-client"]');
 if(!form)return true;
 const input=form.querySelector('[name="client_code"]');
 const feedback=form.querySelector('#private-id-feedback');
 const submit=form.querySelector('#save-button');
 if(!input||!feedback||!submit)return true;
 const normalized=normalizePrivateClientId(input.value);
 const editingId=state.modal?.clientId||null;
 const issue=privateClientIdIssue(normalized,editingId);
 const owner=privateClientIdOwner(normalized,editingId);
 input.setCustomValidity(issue);
 feedback.textContent=issue?(owner?'Already assigned to '+owner.name+'. Please choose another ID.':issue):'This client ID is available.';
 feedback.classList.toggle('duplicate',Boolean(issue));
 feedback.classList.toggle('available',Boolean(normalized)&&!issue);
 input.setAttribute('aria-invalid',issue?'true':'false');
 submit.disabled=Boolean(issue);
 return !issue;
}
function privateClientModal(type,m){
 const client=state.privateClients.find(c=>c.id===m.clientId);
 if(type==='private-freeze-bundle'){
  const resume=m.resume;return {title:resume?'Resume bundle':'Freeze bundle',subtitle:client?.name||'',content:`<form id="modal-form" data-save="save-private-freeze">${resume?'<p>Resume the expiry countdown. The expiry date extends by the days frozen.</p>':field('reason','Reason','','text','required maxlength="500"')+field('expected_return','Expected return (optional)','','date',`min="${today()}"`)}${formActions(resume?'Resume bundle':'Freeze bundle')}</form>`};
 }
 if(type==='private-client'){
  const edit=Boolean(client);
  const title=edit?'Edit Client':'Add Private Client';
  const subtitle=edit?'Update client information.':'A unique numerical client ID is required. The next number is suggested automatically.';
  const content=`<form id="modal-form" data-save="save-private-client">
   ${field('name','Client name',client?.name||'','text','required maxlength="120"')}
   ${field('arabic_name','Arabic spelling for daily PDF (optional)',client?.arabic_name||'','text',`maxlength="120" dir="rtl" placeholder="${esc(client?.name?arabicDailyPdf.arabicClientName(client.name):'الاسم بالعربية')}"`)}
   <small class="form-hint">Optional: enter the Arabic spelling to use on exported PDFs.</small>
   ${field('client_code',edit?'Client ID':'Client ID (required)',edit?(client?.client_code||''):nextPrivateClientId(),'text',edit?'maxlength="40" inputmode="numeric" aria-describedby="private-id-feedback"':'required maxlength="40" inputmode="numeric" pattern="[0-9]+" autocomplete="off" aria-describedby="private-id-feedback"')}<div class="private-id-feedback" id="private-id-feedback" aria-live="polite">IDs must be unique across all clients.</div>
   ${field('contact','Contact information (optional)',client?.contact||'','text','maxlength="120"')}
   ${edit?selectField('active','Booking eligibility',[['true','Can record sessions'],['false','Manually disabled']],client.active?'true':'false'):''}
   ${textareaField('notes','Internal notes (optional)',client?.notes||'')}
   ${formActions(edit?'Save Client':'Create Client')}</form>`;
  return {title,subtitle,content};
 }
 if(type==='private-session'){
  const grouped=groupedCoachOptions(state.privateCoaches.filter(c=>c.active));
  const content=`<form id="modal-form" data-save="save-private-session">
  ${client?debtReminderModule.privateBalanceHTML({id:client.id,name:client.name,clientCode:client.client_code,balance:privateClientBalance(client),verified:true},{showCredit:true}):''}
  ${debtReminderMarkup(client?.name)}
  ${field('entry_date','Session date',today(),'date',`required max="${today()}"`)}
  <label class="form-field"><span>Coach</span><select class="form-input" name="coach_id" required><option value="">Select coach</option>${grouped}</select></label>
  <div class="form-cols">${field('session_fee','Session price ($)','','number','required min="0" step="0.01" placeholder="50.00"')}${field('paid','Amount paid now ($)','0.00','number','required min="0" step="0.01"')}</div>
  ${privateBundleSelect(client,'session')}
  ${textareaField('notes','Session notes (optional)')}
  <div class="notice">The session price is deducted from the client balance; money paid now is credited. Any difference changes the credit or amount owed.</div>
  <div class="notice" data-financial-balance-preview role="status" aria-live="polite">Enter the fee and payment to preview the resulting balance.</div>
  ${formActions('Record Session')}</form>`;
  return {title:'Record Private Session',subtitle:client?.name||'',content};
 }
 if(type==='private-training-correction'){
   const booking=state.privateBookings.find(b=>b.id===m.id&&b.status!=='cancelled'&&b.private_session_entry_id);
   if(!booking)throw Error('Training reservation is unavailable. Refresh first.');
   const entry=state.privateEntries.find(e=>e.id===booking.private_session_entry_id);
   if(!entry)throw Error('Linked session is unavailable. Refresh first.');
   const edit=m.mode==='edit',cancel=m.mode==='cancel';
   const label=edit?'Edit completed session':cancel?'Cancel reservation':'Undo confirmation';
   const coachOptions=state.privateCoaches.filter(c=>c.active||c.id===entry.coach_id);
   const content=`<form id="modal-form" data-save="correct-private-training">
    <div class="notice ${edit?'':'warn'}">${edit?'Updates the linked session and timetable fee/coach together. The posting date and payment stay unchanged.':cancel?'Cancels the local court reservation and reverses the unpaid session charge. MatchPoint must be cancelled separately if necessary.':'Reverses the unpaid session charge and restores the booking to awaiting completion, so it can be edited or confirmed again.'} Closed financial days must be reopened first.</div>
    ${edit?`<label class="form-field"><span>Coach</span><select class="form-input" name="coach_id">${groupedCoachOptions(coachOptions,entry.coach_id,c=>c.name+(c.active?'':' (inactive)'))}</select></label>`+field('session_fee','Session fee ($)',(Number(entry.session_fee_cents)/100).toFixed(2),'number','required min="0" step="0.01"'):''}
    ${textareaField('reason','Correction reason')}
    ${formActions(label,!edit)}</form>`;
   return {title:label,subtitle:state.privateClients.find(c=>c.id===booking.private_client_id)?.name||'',content,danger:!edit};
  }
  if(type==='private-deposit'){
  const content=`<form id="modal-form" data-save="save-private-deposit">
  ${client?debtReminderModule.privateBalanceHTML({id:client.id,name:client.name,clientCode:client.client_code,balance:privateClientBalance(client),verified:true},{showCredit:true}):''}
  ${debtReminderMarkup(client?.name)}
  ${field('entry_date','Payment date',today(),'date',`required max="${today()}"`)}
  ${field('deposit','Amount added to balance ($)','','number','required min="0.01" step="0.01" placeholder="100.00"')}
  ${privateBundleSelect(client,'payment')}
  ${textareaField('notes','Payment reference / notes (optional)')}
  <div class="notice">Adds credit to this client’s account. It is not recorded as a coaching session.</div>
  <div class="notice" data-financial-balance-preview role="status" aria-live="polite">Enter the amount to preview the resulting balance.</div>
  ${formActions('Add Balance')}</form>`;
  return {title:'Add Client Balance',subtitle:client?.name||'',content};
 }
 if(type==='private-close-balance'){
  const credit=client?privateClientBalance(client):0;
  if(!client||credit<=0)throw Error('This client has no credit to close.');
  const content=`<div class="notice warn">This will return ${amount(credit)} to the client and set the account balance to zero. It will be recorded as a negative payment and shown under شراء من الصندوق in the Arabic daily PDF.</div>
  <form id="modal-form" data-save="close-private-balance">
  ${field('entry_date','Closing date',today(),'date',`required max="${today()}"`)}
  ${textareaField('notes','Closing note (optional)','Account balance closed')}
  ${formActions('Close Balance',true)}</form>`;
  return {title:'Close Client Balance',subtitle:(client.name||'')+' · '+amount(credit),content,danger:true};
 }
 if(type==='private-clear-balance'){
  if(!client||!m.balance)throw Error('This client has no balance to clear.');
  const debt=m.balance<0,total=amount(Math.abs(m.balance));
  const content=`<div class="notice warn">${debt?`${esc(client.name)} owes ${total}. The debt will be cleared and the balance set to zero.`:`${esc(client.name)} has ${total} of credit. It will be removed without a refund and the balance set to zero.`}</div>
  <div class="notice">This is not a ${debt?'payment':'refund'}. It will not appear in cash, Whish, Cafeteria Finances or Reports. ${debt?'If the client paid, use Add Balance instead.':'If you are giving the money back, use Close Balance instead.'}</div>
  <form id="modal-form" data-save="clear-private-balance">
  ${textareaField('notes','Reason (optional)')}
  ${formActions('Clear '+total,true)}</form>`;
  return {title:'Clear Balance',subtitle:client.name+' · '+(debt?'Owes ':'Credit ')+total,content,danger:true};
 }
 const entry=state.privateEntries.find(e=>e.id===m.id);
 const impacted=state.privateClients.find(c=>c.id===entry?.client_id);
 const effect=entry&&impacted?privateClientBalance(impacted)-privateEntryDelta(entry):null;
 const detail=entry?`<div class="notice"><strong>${esc(impacted?.name||'Private client')}</strong> · ${esc(entry.entry_date)} · ${esc(entry.entry_type)} · Balance change: ${amount(-privateEntryDelta(entry))}${effect!==null?' · Result: '+esc(privateBalanceLabel(effect)):''}</div>`:'';
 const content=`${detail}<div class="notice warn">Voiding this entry removes its effect on the client balance. The original entry will stay in history. If linked to a timetable training, the unpaid session is reopened for confirmation.</div>
 <form id="modal-form" data-save="void-private-entry">${textareaField('reason','Correction reason')}${formActions('Void Entry',true)}</form>`;
 return {title:'Void Financial Entry',subtitle:entry?.entry_type==='session'?'Cancel incorrect session record':entry?.entry_type==='balance_clear'?'Restore the cleared balance':'Cancel incorrect balance top-up',content,danger:true};
}
function modalMarkup(){const m=state.modal;let title='',subtitle='',content='',danger=false,action='';switch(m.type){
 case 'order-item-form':case 'reem-item-form':{const form=m.type==='reem-item-form'?reemItems.reemEditor():orderCounter.orderEditor();if(!form)return '';({title,subtitle,content}=form);break;}
 case 'product-form':{const form=cafeteriaProducts.editor();if(!form)return '';({title,subtitle,content}=form);break;}
 case 'report-export':{
  const doc=reportDocument(Boolean(m.comparisonOnly));title=m.comparisonOnly?'Export full comparison':'Generate report';subtitle=doc.start+' to '+doc.end+(doc.comparison?' vs '+doc.comparison.start+' to '+doc.comparison.end:'')+' · Beirut time';
  content='<div class="po-report-export"><p>Choose a file format and the sections to include. All files are generated from the same verified report data.</p><fieldset><legend>File format</legend><div class="po-export-formats">'+[['pdf','PDF','Branded, paginated management report'],['xlsx','Excel','Formatted worksheets and filters'],['csv','CSV','Structured UTF-8 data for analysis']].map(([id,label,detail])=>'<label><input type="radio" name="report-format" value="'+id+'" '+(id==='pdf'?'checked':'')+'><strong>'+label+'</strong><small>'+detail+'</small></label>').join('')+'</div></fieldset><fieldset><legend>Included sections</legend><div class="po-export-sections">'+doc.sections.map(s=>'<label><input type="checkbox" name="report-section" value="'+esc(s.id)+'" '+(s.rows.length?'checked':'')+'><span>'+esc(s.title)+'</span><small>'+(s.rows.length?s.rows.length+' rows':'Empty')+'</small></label>').join('')+'</div></fieldset><div class="modal-actions">'+btn('Cancel','close-modal','btn-light')+btn('Generate file','report-export-generate','btn-primary')+'</div></div>';break;
 }
 case 'admin-account-manage':{
  if(state.staff?.role!=='admin')throw Error('Administrators only.');
  const person=m.accountKind==='private'?state.privateClients.find(c=>c.id===m.id):state.debtPeople.find(c=>c.id===m.id);
  if(!person)throw Error('Account not found.');
  const friendly=m.accountKind==='private'?'private coaching client':'cafeteria account';
  title=(m.remove?'Remove':'Restore')+' '+friendly;
  subtitle=person.name;
  danger=Boolean(m.remove);
  content=`<div class="notice ${m.remove?'warn':''}">${m.remove?
   'Removal hides this account but keeps all financial records and preserves its ID. The current balance must be exactly zero.':
   'Restore this removed account with its complete previous history.'}</div>
   <form id="modal-form" data-save="save-admin-account-manage">
   ${m.remove?`${field('confirm_name','Type the exact account name to confirm','','text','required autocomplete="off"')} ${textareaField('reason','Reason for removal')}`:''}
   ${formActions(m.remove?'Confirm Removal':'Restore Account',m.remove)}</form>`;
  break;
 }

 case 'quick-debt-payment':{
  const account=m.account;
  title='Quick Settle Cafeteria Debt';subtitle=account.name;
  content=`<form id="modal-form" data-save="quick-debt-payment">
   <div class="po-debt-alert"><strong>Outstanding cafeteria debt</strong><span class="po-debt-alert-amount">${amount(account.cents)}</span><p>Record only the amount actually received. This is independent from the reservation or coaching payment.</p></div>
   ${field('amount','Amount received ($)','','number',`required min="0.01" max="${(account.cents/100).toFixed(2)}" step="0.01" inputmode="decimal" placeholder="${(account.cents/100).toFixed(2)}"`)}
   ${selectField('payment_channel','Payment method',[['','Choose payment method'],['cash','Cash'],['whish','Whish']],'')}
   <label class="po-debt-verify"><input type="checkbox" name="verified" required> I verified this is the correct customer and received this payment.</label>
   ${formActions('Record Cafeteria Payment')}</form>`;break;
 }
 case 'debt-person':case 'debt-charge':case 'debt-payment':case 'debt-void':{
  const dialog=debtModal(m.type,m);
  title=dialog.title;subtitle=dialog.subtitle;content=dialog.content;danger=Boolean(dialog.danger);break;
 }
 case 'private-freeze-bundle':case 'private-client':case 'private-session':case 'private-deposit':case 'private-close-balance':case 'private-void':case 'private-clear-balance':case 'private-training-correction':{
  const details=privateClientModal(m.type,m);
  title=details.title;subtitle=details.subtitle;content=details.content;danger=Boolean(details.danger);break;
 }
 case'team': {
  title='Record Team Game';subtitle='Select all eligible team members in this match.';action='save-team';
  content=`<form id="modal-form" data-save="${action}">${field('played_on','Game date',today(),'date',`required max="${today()}" min="${addDays(today(),-30)}"`)}<div class="form-field"><span>Team member(s) · select up to 4</span><div class="check-options">${state.members.filter(x=>x.active).map(x=>`<label><input type="checkbox" name="member_ids" value="${x.id}" ${x.id===m.id?'checked':''}/> ${esc(x.name)} ${x.unlimited?'(unlimited)':''}</label>`).join('')}</div></div><div class="form-field"><span>Benefit type</span><div class="radio-tiles"><label><input type="radio" name="benefit_type" value="free" checked/> Free game</label><label><input type="radio" name="benefit_type" value="half"/> Half-price game</label></div></div>${textareaField('notes','Notes (optional)')}<div class="notice warn">Confirm the actual player composition: free with two non-team participants, or half-price with three or more team participants. Each selected team member uses one weekly benefit.</div>${formActions('Save Game')}</form>`;break;}
 case 'quick-team':{
  title='Quick Match · Four Players';subtitle='Choose four participants. The benefit is calculated from team composition.';
  const options=state.members.filter(x=>x.active).map(x=>`<option value="${x.id}">${esc(x.name)} · ${esc(groupLabel(x.team_category))}${x.unlimited?' · unlimited':x.weekly_allowance===0?' · allowance not set':` · ${status(x).remain} left`}</option>`).join('');
  const slots=Array.from({length:4},(_,i)=>`<label class="form-field"><span>Player ${i+1}</span><select class="form-input quick-seat" name="seat_${i}" required><option value="">Choose participant</option><option value="non-team">Non-team player</option>${options.replace(`value="${m.id}"`,`value="${m.id}" ${i===0?'selected':''}`)}</select></label>`).join('');
  content=`<form id="modal-form" data-save="save-quick"><div class="form-cols">${field('played_on','Game date',today(),'date',`required max="${today()}" min="${addDays(today(),-30)}"`)}</div><div class="quick-seat-grid">${slots}</div><div id="quick-benefit-preview" class="notice">Select all four players to calculate their game benefits.</div>${field('non_team_names','Non-team names (optional)','','text','maxlength="255" placeholder="Names separated by commas"')}${textareaField('notes','Notes (optional)')}${formActions('Record Match')}</form>`;
  break;}

 case 'other-history':{
  const p=state.special.find(x=>x.id===m.id);
  if(!p)throw Error('Player not found.');
  title=p.name;subtitle='Special benefit · complete game history';
  const games=state.otherHistoryId===p.id?state.otherHistoryRows:[];
  const free=games.filter(g=>g.game_type==='free').length,paid=games.filter(g=>g.game_type==='paid').length;
  const error=state.otherHistoryError;
  content=`<div class="ob-detail-summary"><div><small>Benefit rule</small><strong>${esc(otherBenefitsModule.benefitRuleLabel(p))}</strong></div><div><small>Recorded games</small><strong>${state.otherHistoryLoading?'…':games.length}</strong></div><div><small>Free / Paid</small><strong>${state.otherHistoryLoading?'…':`${free} / ${paid}`}</strong></div></div>
  ${error?`<div class="notice warn" role="alert">${esc(error)} ${btn('Retry','view-other-history','btn-light btn-xs',`data-id="${esc(p.id)}"`)}</div>`:state.otherHistoryLoading?'<div class="panel-empty" role="status">Loading full game history…</div>':games.length?`<div class="ob-history-list">${games.map(g=>`<div class="ob-history-item"><div><strong>${esc(niceDay(g.played_on))}</strong><small>${esc(g.notes||'No notes recorded')}</small></div>${tag(g.game_type==='free'?'Free game':'Paid game',g.game_type==='free'?'green':'gray')}</div>`).join('')}</div>`:'<div class="panel-empty">No recorded special benefit games for this player.</div>'}
  <div class="modal-actions">${btn('Close','close-modal','btn-light')}</div>`;break;
 }

 case 'other-game':{
  const p=state.special.find(x=>x.id===m.id);
  title='Record Special Benefit';subtitle=p?.name||'';
  const weekly=p?.status==='one_free_per_week'?getWeeklyFreeGameStatus(p,today(),state.specialGames):null;
  const next=alternatingBenefitNext(p);
  const choices=p?.status==='alternating_free_paid'
   ?`<div class="form-field"><span>Game type · automatic</span><input type="hidden" name="game_type" value="${next}"/><div class="notice">This game is ${next==='free'?'FREE':'PAID'}. The next game switches automatically.</div></div>`
   :p?.status==='counting'
   ?'<div class="form-field"><span>Game type · paid game toward the target</span><input type="hidden" name="game_type" value="paid"/><div class="notice">Recording this paid game advances the player toward their free-game target.</div></div>'
   :p?.status==='one_free_per_week'
   ?`<div class="form-field"><span>Game type</span><div class="radio-tiles"><label><input type="radio" name="game_type" value="paid" checked/> Paid game</label><label><input id="other-free-game" type="radio" name="game_type" value="free" ${weekly?.available?'':'disabled'}/> Free game</label></div><div id="other-weekly-benefit-preview" class="notice">${weekly?.available?`One free game available for ${weekLabel(today())}.`:`The weekly free game has been used for ${weekLabel(today())}.`}</div></div>`
   :`<div class="form-field"><span>Game type</span><div class="radio-tiles"><label><input type="radio" name="game_type" value="paid" ${p?.status!=='next_free'?'checked':''}/> Paid game</label><label><input type="radio" name="game_type" value="free" ${p?.status==='next_free'?'checked':''}/> Free game</label></div>${p?.status==='next_free'&&Number(p.threshold)>0?'<div class="notice">Using the earned free game resets this counting cycle. A paid game leaves it available.</div>':''}</div>`;
  content=`<form id="modal-form" data-save="save-other">${field('played_on','Game date',today(),'date',`required max="${today()}" min="${addDays(today(),-30)}"`)}${choices}${textareaField('notes','Notes (optional)')}${formActions('Record Game')}</form>`;break;
 }
 case 'matchmaker-commission': {const p=state.matchmakers.find(x=>x.id===m.id);if(state.staff?.role!=='admin'||!p)throw Error('Administrator access required.');title='Edit Commission';subtitle=p.name;content=`<form id="modal-form" data-save="save-matchmaker-commission">${selectField('commission_mode','Commission type',[['streak','Streak'],['fixed','Fixed percentage']],p.commission_mode||'streak')}${field('commission_rate','Fixed percentage (used only in fixed mode)',Number(p.commission_bps??2000)/100,'number','required min="0" max="100" step="0.01"')}<div class="notice">Existing games keep their assigned policy. Switching to streak starts a new streak.</div>${formActions('Save Commission')}</form>`;break;}
 case 'coach': {const p=state.privateCoaches.find(x=>x.id===m.id);if(state.staff?.role!=='admin'||m.id&&!p)throw Error('Administrator access required.');title=p?'Edit Coach':'Add Coach';subtitle=p?.name||'';content=clubPeopleModule.coachForm(p,p?clubPeopleModule.upcomingCoachSessions(state.privateBookings,p.id,today()):0,{field,selectField,formActions});break;}
 case 'matchmaker': {const p=state.matchmakers.find(x=>x.id===m.id);if(state.staff?.role!=='admin'||m.id&&!p)throw Error('Administrator access required.');title=p?'Edit Matchmaker':'Add Matchmaker';subtitle=p?.name||'';content=clubPeopleModule.matchmakerForm(p,{field,selectField,formActions});break;}
 case 'finance': {const person=selectedMatchmaker();const rec=state.finance.find(x=>x.id===m.id);if(rec?.source_reservation_id)throw Error('Edit this game in the Court Timetable.');if(rec&&person&&rec.matchmaker_id!==person.id)throw Error('Selected person does not own this record.');title=rec?'Edit Matchmaking Game':'Add Matchmaking Game';subtitle=(person?person.name+' · ':'')+'Revenue collected from the other players (USD).';content=`<form id="modal-form" data-save="save-finance"><div class="form-cols">${field('played_on','Game date',rec?.played_on||today(),'date',`required max="${today()}"`)}${field('amount','Amount received ($)',rec?Number(rec.amount_cents/100).toFixed(2):'','number','required min="0" max="1000000000" step="0.01" placeholder="45.00"')}</div>${field('players','Other players (optional)',rec?.players||'','text','maxlength="255"')}${textareaField('notes','Notes (optional)',rec?.notes||'')}${formActions(rec?'Save Changes':'Save Revenue')}</form>`;break;}

 case 'edit-member': {const p=state.members.find(x=>x.id===m.id);title=p?'Edit Team Member':'Add Team Member';subtitle='Only administrators can modify the team roster.';content=`<form id="modal-form" data-save="save-member">${field('name','Full name',p?.name||'','text','required maxlength="100" minlength="2"')}${selectField('team_category','Team category',TEAM_GROUPS,p?.team_category||'team')}<div class="form-cols">${field('weekly_allowance','Weekly allowance',p?.weekly_allowance??0,'number','min="0" max="30" required')}${selectField('active','Status',[['true','Active'],['false','Inactive']],p?.active===false?'false':'true')}</div>${selectField('unlimited','Free game rule',[['false','Weekly allowance'],['true','Unlimited free games']],p?.unlimited?'true':'false')}${formActions(p?'Save Member':'Create Member')}</form>`;break;}
 case 'choose-member':{title='Edit Team Member';subtitle='Select a person to update.';content=`<form id="modal-form" data-save="choose-member">${selectField('member_id','Team member',state.members.map(x=>[x.id,x.name]),state.members[0]?.id)}${formActions('Continue')}</form>`;break;}

 case 'edit-other':{
  const p=state.special.find(x=>x.id===m.id);
  title=p?'Edit Special Benefit':'Add Special Benefit';subtitle='Choose the rule that determines eligibility.';
  const showCounter=['counting','alternating_free_paid','next_free'].includes(p?.status);
  const showThreshold=p?.status==='counting'||p?.status==='next_free';
  content=`<form id="modal-form" data-save="save-other-player">${field('name','Player name',p?.name||'','text','required maxlength="100" minlength="2"')}
   ${selectField('status','Benefit rule',OTHER_RULES,p?.status||'one_free_per_week')}
   <div id="other-counter-fields" ${showCounter?'':'hidden'}>${field('current_counter',p?.status==='alternating_free_paid'?'Games recorded in cycle':'Paid games already counted',p?.current_counter??0,'number','required min="0" max="1000000"')}<div class="ob-form-hint">Only adjust existing progress when correcting a confirmed record.</div></div>
   <div id="other-threshold-fields" ${showThreshold?'':'hidden'}>${field('threshold','Paid games required for 1 free game',p?.threshold??'','number','min="1" max="100"')}<div class="ob-form-hint">After reaching the target, the player earns one free game. Using it starts the count again.</div></div>
   <div class="notice">Weekly allowances reset on Mondays. Alternating benefits change after every game. Editing a rule never deletes past games.</div>
   ${selectField('active','Player status',[['true','Active'],['false','Inactive']],p?.active===false?'false':'true')}
   ${formActions('Save Player')}</form>`;break;
 }
 case 'settlement':{const person=selectedMatchmaker();const balance=commissionSettlement(state.month,person),s=balance.settlement;if(!balance.closed&&state.month!==monthKey(today()))throw Error('Unpaid commissions have moved to the current month.');title='Monthly Settlement';subtitle=(person?person.name+' · ':'')+monthLabel(state.month);const suggested=(balance.closed?balance.paid:balance.totalDue)/100;content=`<form id="modal-form" data-save="save-settlement"><div class="notice">Carried in: ${amount(balance.carryIn)} · Earned this month: ${amount(balance.earned)} · Total: ${amount(balance.totalDue)}. Marking paid closes this month; any remaining commission moves to the next month.</div>${selectField('status','Payment status',[['unpaid','Unpaid'],['paid','Paid']],'paid')}<div class="notice warn" id="settlement-unpaid-warning" role="status" hidden>${icon('alert')} <strong>Nothing will be subtracted.</strong> An Unpaid amount is saved, but the balance stays the same. Choose Paid to settle it.</div><div class="form-cols">${field('amount_paid','Amount paid (USD)',suggested.toFixed(2),'number','required min="0" step="0.01"')}${field('paid_on','Payment date',s?.paid_on||today(),'date')}</div>${textareaField('notes','Notes',s?.notes||'')}${formActions('Save Settlement')}</form>`;break;}
 case 'reset':{title=m.id?'Reset Member Counter':'Reset All Counters';subtitle='Administrator authorization required.';danger=true;content=`<div class="notice warn">${icon('alert')} Reset this week's benefit counters.</div><form id="modal-form" data-save="submit-reset">${field('code','Management reset code','','password','required autocomplete="off"')}${formActions('Authorize Reset',true)}</form>`;break;}
 case 'confirm-delete':{title=m.entity==='finance'?'Remove Financial Record':'Void Team Match';subtitle='This change will be recorded in the history.';danger=true;content=`<p class="hint">${m.entity==='finance'?'The record will stop contributing to monthly revenue.':'The game will stop counting against team members’ weekly allowances.'} Are you sure?</p><form id="modal-form" data-save="confirm-delete">${formActions('Confirm',true)}</form>`;break;}
 case 'member-history':{const p=state.members.find(x=>x.id===m.id);const d=state.historyWeek;title=p?.name||'History';subtitle=`Week: ${weekLabel(d)}`;const gamesForWeek=state.historyWeek!==weekStart(today())?state.historyData?.games||[]:state.games;const logs=gamesForWeek.filter(x=>x.member_id===m.id&&!x.voided_at&&x.played_on>=d&&x.played_on<=addDays(d,6)).sort((a,b)=>b.played_on.localeCompare(a.played_on));const init=state.balances.find(x=>x.member_id===m.id&&x.week_start===d);content=`<div class="notice">${icon('info')} ${status(p,d).used} game(s) counted this week${init?.used?` · includes ${init.used} starting game(s)`:''}.</div>${logs.length?logs.map(g=>`<div class="activity-line"><div class="activity-avatar">${icon('calendar')}</div><div class="activity-copy"><strong>${niceDay(g.played_on)}</strong><small>${g.benefit_type==='free'?'Free game':'Half-price game'}</small></div></div>`).join(''):'<div class="panel-empty">No game entries during this week.</div>'}<div class="modal-actions">${btn('Close','close-modal','btn-light')}</div>`;break;}
 }
 return `<div class="modal-backdrop ${m.type==='other-history'?'ob-history-backdrop':m.type==='quick-debt-payment'?'po-debt-modal-backdrop':''}" id="modal-backdrop"><div class="modal ${m.type==='other-history'?'ob-history-drawer':m.type==='edit-other'?'ob-edit-modal':m.type==='product-form'?'pos-product-modal':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="modal-close" data-action="close-modal" aria-label="Close">${icon('close')}</button></div><div class="modal-body">${content}</div></div></div>`
}
function formActions(text,danger=false){return `<div class="modal-actions">${btn('Cancel','close-modal','btn-light')}<button type="submit" class="btn ${danger?'btn-danger':'btn-primary'}" id="save-button">${esc(text)}</button></div>`}
function openModal(type,id=null,more={}){
 if(!state.modal){const node=document.activeElement;modalReturnTarget=node?{id:node.id,action:node.dataset?.action,record:node.dataset?.id,tab:state.tab}:null;}
 state.modal={type,id,...(['coach','matchmaker','team','quick-team','other-game','finance','private-session','private-deposit','private-close-balance','private-clear-balance','debt-person','debt-charge','debt-payment','quick-debt-payment'].includes(type)?{requestId:crypto.randomUUID()}:{}),...(['finance','settlement'].includes(type)?{personId:selectedMatchmaker()?.id||null}:{}),...more};render();const opened=state.modal;setTimeout(()=>{if(state.modal!==opened)return;const dialog=document.querySelector('#modal-root .modal');const focusTarget=mobileNavigationViewport.matches?dialog?.querySelector('.modal-close'):dialog?.querySelector('.form-input:not([type="hidden"]):not(:disabled)')||dialog?.querySelector('.modal-close');focusTarget?.focus({preventScroll:true});updateQuickPreview();validatePrivateClientIdInput();},0)}
function closeModal({force=false,restoreFocus=true}={}){
 if(!force&&!working&&state.modal?.financialAttempt){
  if(!window.confirm('The last transaction has not been confirmed. Check the account history before starting another payment. Close anyway?'))return false;
  force=true;
 }
 const productForm=state.modal?.type==='product-form';
 if(!force&&productForm&&cafeteriaProducts.isSaving())return false;
 if(!force&&!formMotionModule.shouldDismiss({working,dirty:productForm?cafeteriaProducts.hasUnsavedChanges():formMotion.needsDiscard(state.modal),confirmDiscard:()=>window.confirm('Discard unsaved changes?')}))return false;
 if(productForm)cafeteriaProducts.closeEditor();
 state.modal=null;formMotion.reset();
 const root=document.getElementById('modal-root');if(root)root.innerHTML='';
 lastRenderedModal=null;lastRenderedMarkup=null;updateNavigationInert();
 const target=modalReturnTarget;modalReturnTarget=null;
 if(restoreFocus&&target?.tab===state.tab){
  const node=target.id?document.getElementById(target.id):target.action?[...app.querySelectorAll('[data-action]')].find(el=>el.dataset.action===target.action&&el.dataset.id===target.record&&el.getClientRects().length):null;
  if(node&&!node.matches(':disabled')&&node.getClientRects().length)node.focus({preventScroll:true});else focusPageHeading();
 }
 return true;
}
function renderAuth(message='',view='login'){
 mobileMenuOpen=false;document.body.classList.remove('mobile-menu-open');
 commandOpen=false;commandBox?.reset();
 accountAccess.reset();forgetClubTools();resetUsersWorkspace();resetLogsWorkspace();resetClubAUsage();remindersPage.reset();courtOccupancy.reset();privateAnalyticsCache=null;bundleAnalyticsCache=null;
 formMotion.reset();modalReturnTarget=null;
 accountViews.debts='directory';accountViews['private-clients']='directory';directoryScroll.clear();Object.assign(pageViews,{'private-clients':'clients',debts:'accounts',reports:'summary',settings:'club'});
 orderViews['order-counter']='catalog';orderViews['reem-items']='catalog';
 searchOwner='';searchRecent=[];searchOpened=[];clearHistoricalSearch({cache:true});
 markMatchHistoryDirty(true,true);dashboardAgendaStore.reset();orderCounter.reset();reemItems.reset();
 initialSharedDataReady=false;initialSharedDataError='';sharedLoadGeneration++;privateDataPending=null;debtDataPending=null;
 Object.assign(state,{loading:false,privateLoading:false,debtLoading:false,members:[],balances:[],matches:[],games:[],resets:[],special:[],specialGames:[],matchmakers:[],privateClients:[],privateCoaches:[],privateEntries:[],privateBookings:[],privateLoaded:false,privateError:null,debtPeople:[],debtEntries:[],debtLoaded:false,debtError:null,historyData:null,reportData:null,reportCompareData:null});
 const animateLogin=!message&&!app.querySelector('.po-frost-auth');
 dashboardChartObserver?.disconnect();dashboardChartObserver=null;dashboardChartAnimated=false;lastAnimatedContentReady=false;dashboardMotion.reset();
 motionEngine.reset();cancelAnimationFrame(selectionResizeFrame);selectionResizeFrame=0;railResize?.disconnect();observedRail=null;cancelAnimationFrame(markerFrame);markerFrame=0;
 workspaceRenderer.reset();
 lastRenderedMarkup=null;lastRenderedTab=null;lastRenderedModal=null;interactionMotion.reset();
 const notice=message?`<div class="auth-error" role="alert">${esc(message)}</div>`:'';
 const authBody=view==='two-step'?accountAccessModule.twoStepLoginForm({field,icon}).replace('{message}',()=>notice):view==='recover'?accountAccessModule.recoverForm({field,icon}).replace('{message}',()=>notice):`<h2>Welcome back</h2><p class="sub">Sign in with your PADEL ON staff account.</p>${!api.configured?'<div class="auth-error" role="alert">Unable to connect. Please contact an administrator.</div>':''}${message?`<div class="auth-error" role="alert">${esc(message)}</div>`:''}<form id="login-form">${field('email','Email address','','email','required autocomplete="email"')}${field('password','Password','','password','required autocomplete="current-password"')}<button class="btn btn-primary" ${!api.configured?'disabled':''} type="submit">Sign In ${icon('arrow')}</button></form><button type="button" class="btn btn-light po-forgot" data-auth-view="recover">Forgot password?</button>`;
 app.innerHTML=`<main class="auth-wrap po-frost-auth${animateLogin?' po-auth-enter':''}"><section class="auth-lead"><div class="po-auth-court" aria-hidden="true"><span></span><i></i></div><img src="./assets/logo.svg?v=${assetVersion}" alt="PADEL ON"/><div class="po-auth-kicker">CLUB OPERATIONS / STAFF PORTAL</div><h1>Everything in play.<br/><em>All in one place.</em></h1><p>Manage court reservations, club finances, coaching, teams and tournaments from your staff workspace.</p><div class="po-auth-modules" aria-hidden="true"><span>${icon('calendar')} Courts</span><span>${icon('wallet')} Finances</span><span>${icon('users')} Coaching</span></div></section><section class="auth-card"><div class="auth-top-actions"><div class="eyebrow">Private club workspace</div>${themeButton()}</div>${authBody}<div class="auth-foot">Authorized PADEL ON staff only</div></section></main>`;
 noteInitialViewRendered();
}
let debtDataPending=null,privateDataPending=null;
function loadDebtData(options={}){
 if(debtDataPending)return debtDataPending;
 const task=fetchDebtData(options).finally(()=>{if(debtDataPending===task)debtDataPending=null;});
 debtDataPending=task;return task;
}
async function fetchDebtData({background=false,tables=null}={}){
 const owner=api.getSession()?.user?.id;
 if(!api.getSession()?.access_token||!state.staff||state.debtLoading)return;
 state.debtLoading=true;state.debtError=null;
 if(state.tab==='debts'&&!state.debtLoaded&&!background)render();
 try{
  const [people,entries]=await Promise.all([
   readDataset('cafeteria_debt_people','debtPeople','',{background,loaded:state.debtLoaded,tables}),
   readDataset('cafeteria_debt_entries','debtEntries','',{background,loaded:state.debtLoaded,tables})
  ]);
  if(!api.getSession()?.access_token||api.getSession()?.user?.id!==owner||idleLogoutStarted)return;
  state.debtPeople=people;state.debtEntries=entries;state.debtLoaded=true;state.debtError=null;
  if(!people.some(p=>p.id===state.debtSelected&&!p.deleted_at))state.debtSelected=people.find(p=>!p.deleted_at)?.id||null;
 }catch(e){
  if(api.getSession()?.access_token&&api.getSession()?.user?.id===owner){
   state.debtError='Unable to load cafeteria debts. Please try again or contact an administrator.';
   state.debtLoaded=false;
  }
 }finally{
  if(api.getSession()?.user?.id!==owner)return;
  state.debtLoading=false;
  if(!background&&(state.tab==='debts'||state.tab==='dashboard'||state.tab==='reports')&&!state.modal&&api.getSession()?.access_token)render();updateGlobalSearchResults();
 }
}
function loadClubSources(){
 if(!api.getSession()?.access_token||!state.staff)return;
 if(!state.privateLoading)void loadPrivateClients();
 if(!state.debtLoading)void loadDebtData();
}
function loadPrivateClients(options={}){
 if(privateDataPending)return privateDataPending;
 const task=fetchPrivateClients(options).finally(()=>{if(privateDataPending===task)privateDataPending=null;});
 privateDataPending=task;return task;
}
async function fetchPrivateClients({background=false,tables=null}={}){
 const owner=api.getSession()?.user?.id;
 if(!api.getSession()?.access_token||!state.staff||state.privateLoading)return;
 state.privateLoading=true;state.privateError=null;
 if(state.tab==='private-clients'&&!state.privateLoaded&&!background)render();
 try{
  const [clients,coaches,entries,trainingBookings]=await Promise.all([
   readDataset('private_clients','privateClients','',{background,loaded:state.privateLoaded,tables}),
   readDataset('private_coaches','privateCoaches','',{background,loaded:state.privateLoaded,tables}),
   readDataset('private_ledger_entries','privateEntries','',{background,loaded:state.privateLoaded,tables}),
   readDataset('padel_court_reservations','privateBookings','private_client_id=not.is.null&order=business_date.asc,booking_start_time.asc',{background,loaded:state.privateLoaded,tables})
  ]);
  if(!api.getSession()?.access_token||api.getSession()?.user?.id!==owner||idleLogoutStarted)return;
  state.privateClients=clients;state.privateCoaches=coaches;state.privateEntries=entries;state.privateBookings=trainingBookings;
  state.privateLoaded=true;state.privateError=null;
  if(!clients.some(c=>c.id===state.privateSelected&&!c.deleted_at)){
   state.privateSelected=clients.find(c=>c.active&&!c.deleted_at)?.id||clients.find(c=>!c.deleted_at)?.id||null;
   state.privateNotesOpen=false;
  }
 }catch(e){
  if(api.getSession()?.access_token&&api.getSession()?.user?.id===owner){
   state.privateLoaded=false;
   state.privateError='Unable to load Private Sessions. Try refreshing or contact an administrator.';
  }
 }finally{
  if(api.getSession()?.user?.id!==owner)return;
  state.privateLoading=false;
  if(!background&&(state.tab==='private-clients'||state.tab==='dashboard'||state.tab==='reports')&&!state.modal&&api.getSession()?.access_token)render();updateGlobalSearchResults();
 }
}
// Fetch only the data needed by the visible page as soon as its staff profile
// is verified. The shared team feeds continue in parallel, not ahead of rendering.
async function refreshVisibleOrderCatalog(tab=state.tab){
 if(!canUseOrderLists()||!['order-counter','reem-items'].includes(tab))return false;
 const owner=state.staff?.id||state.staff?.email;
 try{
  const changed=await (tab==='order-counter'?orderCounter.load(owner,api):reemItems.load(owner,api));
  if(changed&&state.tab===tab&&canUseOrderLists()&&canAutoRender())render();
  return changed;
 }catch(e){console.warn('Order catalog refresh failed',e);return false;}
}
function loadVisiblePageFeeds(){
 if(debtReminderPage(state.tab))void loadDebtReminders();
 if(state.tab==='users')void loadUsersWorkspace();
 if(state.tab==='logs')void loadLogsWorkspace();
 void refreshVisibleOrderCatalog();
 if(state.tab==='reports'){void loadReport();loadClubSources();}
 // Opened directly or reloaded: start the page's report instead of showing it as locked.
 if(state.tab==='top-days'&&topDaysAccess()){topDays.open();void topDays.load();}
 if(state.tab==='court-heatmap'&&courtOccupancyAccess()){courtHeatmap.open();void courtHeatmap.load();}
 if(state.tab==='team')void refreshHistoricalWeekInBackground().then(()=>{if(state.tab==='team'&&canAutoRender())render();});
 if(state.tab==='private-clients')void loadPrivateClients();
 if(state.tab==='debts')void loadDebtData();
 if(state.tab==='consignment')void consignmentInventory.load();
 if(state.tab==='cafeteria-products'&&state.staff?.role==='admin')void cafeteriaProducts.load();
 if(state.tab==='cafeteria-finances'){
  void cafeteriaPos.load();
  void cafeteriaFinances.load(true);
  void shiftHandover.load(cafeteriaFinances.getDate());
 }
 if(state.tab==='court-timetable')void cafeteriaFinances.schedulerLoad(true);
 if(state.tab==='reminders')void remindersPage.load();
 if(state.tab==='cafeteria-payments'&&state.staff?.role==='admin'){
  void cafeteriaPayments.load();void cafeteriaTodo.load();
 }
 if(state.tab==='tournament')void tournamentManagement.load(true);
 if(state.tab==='settings'&&state.staff?.role==='admin')loadClubSources();
 if(state.tab==='dashboard'&&completeDashboardAccess()){
  loadClubSources();void clubInsights.loadOverview(true);void dashboardAgendaStore.load();
 }
}
function readDataset(table,stateKey,filter,options,dependencies=[]){
 if(STAFF_TABLE_SCOPES[table]&&!staffPermission(STAFF_TABLE_SCOPES[table]))return Promise.resolve([]);
 const read=refreshPolicy.shouldReadDataset({...options,table,dependencies,knownTables:refreshPolicy.ALL});
 return read?api.listAll(table,filter):Promise.resolve(state[stateKey]);
}
function markMatchHistoryDirty(hide=false,clear=false){
 matchHistoryEpoch++;
 if(hide)matchHistoryReady=false;
 matchHistoryError='';
 if(clear){state.finance=[];state.settlements=[];}
}
function loadMatchmakingHistory({background=false,tables=null}={}){
 const auth=api.getSession(),owner=auth?.user?.id,epoch=matchHistoryEpoch;
 if(!owner||!state.staff)return Promise.resolve(false);
 if(matchHistoryPending?.epoch===epoch&&matchHistoryPending.owner===owner)return matchHistoryPending.promise;
 const options={background,loaded:matchHistoryReady,tables};
 const task=Promise.all([
  readDataset('nazih_games','finance','',options,['padel_court_reservations']),
  readDataset('nazih_settlements','settlements','',options)
 ]).then(([finance,settlements])=>{
  if(epoch!==matchHistoryEpoch||api.getSession()?.user?.id!==owner||idleLogoutStarted)return false;
  Object.assign(state,{finance,settlements});matchHistoryReady=true;matchHistoryError='';return true;
 }).catch(error=>{
  if(epoch===matchHistoryEpoch&&api.getSession()?.user?.id===owner)matchHistoryError='Unable to load commission records. Use Refresh to retry.';
  throw error;
 }).finally(()=>{if(matchHistoryPending?.promise===task)matchHistoryPending=null;});
 matchHistoryPending={epoch,owner,promise:task};return task;
}
function denyStaffAccess(message){
 clearStaffActivity();state.staff=null;routeInitialized=false;state.modal=null;state.globalSearchOpen=false;state.globalSearchQuery='';
 initialSharedDataReady=false;initialSharedDataError='';
 reminderTemplateStore.reset();reminderNameMemory.reset();reminderEditor=null;reminderEditorBusy=false;remindersPage.reset();debtReminder.reset();privateBalanceStore.reset();cafeteriaFinances.reset();cafeteriaPayments.reset();cafeteriaTodo.reset();consignmentInventory.reset();cafeteriaProducts.reset();cafeteriaPos.reset();shiftHandover.reset();tournamentManagement.reset();clubInsights.reset();compareClubInsights.reset();
 pauseStaffSync();
 // Clear local credentials immediately; a slow logout request must not delay the alert.
 void api.signOut();
 renderAuth(message);
}
let sharedLoadGeneration=0;
async function loadData(resetTab=false,{background=false,tables=null,profileOnly=false,forceShared=false}={}){
 if(state.loading)return;
 const generation=++sharedLoadGeneration,wasSharedReady=initialSharedDataReady;
 state.loading=true;
 try{
  const auth=api.getSession();if(!auth?.access_token)throw Error('Sign in required');
  if(resetTab)markMatchHistoryDirty(true,true);
  if(!state.staff||refreshPolicy.shouldReadDataset({background,loaded:initialSharedDataReady,tables,table:'staff_profiles',knownTables:refreshPolicy.ALL})){
   const profiles=await api.list('staff_profiles',`id=eq.${auth.user.id}`);
   if(generation!==sharedLoadGeneration||api.getSession()?.user?.id!==auth.user.id)return;
   if(!profiles.length||profiles[0].suspended){
    let status=profiles[0]?.suspended?'suspended':'missing';
    if(!profiles.length){try{status=await api.request('GET','rpc/staff_login_status')}catch{status='unknown';}}
    denyStaffAccess(status==='suspended'?'Your account has been suspended. Please contact an administrator to restore access.':status==='two-step'?'Two-step login is on for this account. Sign in again with your code.':'This account does not have staff access. Contact an administrator.');
    return;
   }
   const permissionsChanged=state.staff&&JSON.stringify(state.staff.page_permissions||{})!==JSON.stringify(profiles[0].page_permissions||{});
   state.staff=profiles[0];
   if(permissionsChanged){api.invalidateReadCache();clearHistoricalSearch({cache:true});app.innerHTML='<main class="auth-wrap"><p>Updating account access…</p></main>';window.location.reload();return;}
  }
  if(profileOnly)return true;
  if(clubSettingsOwner!==auth.user.id)void loadClubSettings();
  if(resetTab||!routeInitialized){
   state.tab=resolveTabFromHash(window.location.hash,state.staff?.role);
   routeInitialized=true;
   syncBrowserRoute(state.tab,{replace:true});
  }
  if(!forceShared&&!initialSharedDataReady&&!refreshPolicy.needsSharedData(state.tab)){
   if(!background){render();loadVisiblePageFeeds();}
   return;
  }
  const earlyPaint=!background&&!initialSharedDataReady;
  if(earlyPaint){
   render();
   loadVisiblePageFeeds();
  }
  const since=addDays(today(),-30);
  const options={background,loaded:initialSharedDataReady,tables};
  const historyNeeded=refreshPolicy.needsMatchmakingHistory(state.tab);
  if(!historyNeeded&&!background)markMatchHistoryDirty(true);
  const historyRequest=historyNeeded?loadMatchmakingHistory({background,tables}):Promise.resolve();
  const [members,balances,matches,games,resets,special,specialGames,matchmakers]=await Promise.all([
   readDataset('team_members','members','',options),readDataset('initial_balances','balances','',options),
   readDataset('team_matches','matches',`played_on=gte.${since}`,options),
   readDataset('team_games','games',`played_on=gte.${since}`,options),
   readDataset('reset_events','resets',`week_start=gte.${since}`,options),
   readDataset('other_players','special','',options),readDataset('other_games','specialGames',`played_on=gte.${addDays(today(),-36)}`,options),
   readDataset('matchmakers','matchmakers','',options).then(list=>clubPeopleModule.sortMatchmakers(list)).catch(()=>[]),
   historyRequest
  ]);
  if(generation!==sharedLoadGeneration||!api.getSession()?.access_token||api.getSession()?.user?.id!==auth.user.id||idleLogoutStarted)return;
  Object.assign(state,{members,balances,matches,games,resets,special,specialGames,matchmakers});
  initialSharedDataReady=true;initialSharedDataError='';
  if(matchmakers.length&&!matchmakers.some(p=>p.id===state.matchmakerId))state.matchmakerId=matchmakers[0].id;
  if(!background){
   if(!earlyPaint){render();loadVisiblePageFeeds();}
   // Data-dependent pages now replace their lightweight in-page loading state.
   // Preserve an in-progress form or scroll gesture on pages that are already usable.
   else if(canAutoRender())render();
  }else if(!wasSharedReady&&refreshPolicy.needsSharedData(state.tab)&&canAutoRender())render();
 }catch(e){
  if(generation!==sharedLoadGeneration||idleLogoutStarted)return;
  if(!api.getSession()?.access_token&&background)return;
  if(e.message.includes('sign in')||e.message.includes('JWT')||e.message.includes('refresh token')){
   denyStaffAccess(e.message);
  }else if(state.staff){
   initialSharedDataError='Could not load the shared club records. Use Refresh to retry.';
   if(!background&&(!initialSharedDataReady||!matchHistoryReady))render();
   toast(e.message,true);
  }else renderAuth(e.message);
 }finally{if(generation===sharedLoadGeneration)state.loading=false;}
}
let working=false;
async function runMutation(task,success='Saved successfully',refresh=null){
 if(working)return;
 working=true;const owner=api.getSession()?.user?.id,tab=state.tab,b=document.getElementById('save-button');
 if(b){b.disabled=true;b.textContent='Saving…'}
 try{
  await task();
  if(api.getSession()?.user?.id!==owner)return;
  closeModal({force:true,restoreFocus:false});toast(success);
  if(refresh?.kind==='local')render();
  else if(refresh&&state.tab===tab){
   // Account/ledger saves never need the shared team and matchmaking datasets.
   // Cold account data uses the existing complete-load fallback.
   if(refresh.kind==='private'){
    // Let a pre-save read settle before requesting the post-save state.
    if(privateDataPending)await privateDataPending;
    if(api.getSession()?.user?.id!==owner||state.tab!==tab)return;
    await loadPrivateClients({background:true,tables:refresh.tables});
   }else{
    if(debtDataPending)await debtDataPending;
    if(api.getSession()?.user?.id!==owner||state.tab!==tab)return;
    await loadDebtData({background:true,tables:refresh.tables});
   }
   if(state.tab===tab&&api.getSession()?.user?.id===owner)render();
  }else await loadData();
 }catch(e){toast(e?.message||'Could not save. Try again.',true)}
 finally{working=false;if(b&&b.isConnected){b.disabled=false;b.textContent='Try again'}}
}
async function runQuickDebtSettlement(form){
 if(working)return;
 const m=state.modal,owner=api.getSession()?.user?.id;
 if(m?.type!=='quick-debt-payment'||!owner||!staffPermission('debts_add')||!debtReminderPage(state.tab)){toast('Cafeteria payment permission required.',true);return;}
 working=true;const button=form.querySelector('[type="submit"]');if(button){button.disabled=true;button.textContent='Recording…';}
 try{
  const data=Object.fromEntries(new FormData(form).entries());
  const payload=debtReminderModule.quickDebtPaymentPayload(m.account,{amount:data.amount,channel:data.payment_channel,verified:data.verified==='on',requestId:m.requestId,date:m.attempted?.p_entry_date||today()});
  if(m.attempted&&JSON.stringify(m.attempted)!==JSON.stringify(payload))throw Error('Retry the same amount and method, or check Cafeteria Debts before entering another payment.');
  api.invalidateReadCache();
  let alreadyRecorded=false;
  if(m.attempted){
   const existing=await api.listAll('cafeteria_debt_entries','id=eq.'+encodeURIComponent(payload.p_entry_id),{select:'id,person_id,entry_type,amount_cents,entry_date,payment_channel,voided_at'});
   if(existing.length){
    const e=existing[0];
    if(e.voided_at||e.person_id!==payload.p_person_id||e.entry_type!=='payment'||Number(e.amount_cents)!==payload.p_amount_cents||e.entry_date!==payload.p_entry_date||e.payment_channel!==payload.p_payment_channel)throw Error('Payment reference changed. Check Cafeteria Debts before proceeding.');
    alreadyRecorded=true;
   }
  }
  if(!alreadyRecorded){
   // Discard any earlier in-flight reminder read before validating the payment.
   debtReminder.reset();api.invalidateReadCache();
   if(!await debtReminder.load())throw Error('Cannot verify the latest cafeteria balance. Try again.');
   const fresh=debtReminder.account(m.account.name);
   if(!fresh||fresh.id!==m.account.id||fresh.cents<payload.p_amount_cents)throw Error('The account or balance changed. Close and reopen Quick Settle.');
   if(state.modal!==m||api.getSession()?.user?.id!==owner||!staffPermission('debts_add'))throw Error('Session or permission changed.');
   m.attempted=payload;
   await api.rpc('cafeteria_record_entry_with_channel',payload);
  }
  if(api.getSession()?.user?.id!==owner||state.modal!==m)return;
  // Keep the settlement dialog open until the refresh finishes, so no unsaved booking
  // changes can be entered while the underlying reservation is being updated.
  let refreshed=false;
  try{
   debtReminder.reset();api.invalidateReadCache();
   refreshed=await debtReminder.load();
   if(api.getSession()?.user?.id!==owner||state.modal!==m)return;
   if(state.debtLoaded)await loadDebtData({background:true});
   if(state.tab==='cafeteria-finances'&&payload.p_payment_channel==='whish')await cafeteriaFinances.load(true,true);
  }catch{refreshed=false;}
  if(api.getSession()?.user?.id!==owner||state.modal!==m)return;
  closeModal({force:true,restoreFocus:false});
  toast('Cafeteria payment recorded.');
  if(debtReminderPage(state.tab))render();
  if(!refreshed)toast('Payment saved; refresh to update the debt indicator.',true);
 }catch(err){toast((err?.message||'Unable to record payment.')+(m.attempted?' Check Cafeteria Debts before recording another payment.':''),true);}
 finally{working=false;if(button?.isConnected){button.disabled=false;button.textContent='Record Cafeteria Payment';}}
}
function updateFinancialBalancePreview(target){
 const form=target.closest?.('#modal-form'),node=form?.querySelector('[data-financial-balance-preview]'),m=state.modal;
 if(!node||!m)return false;
 const value=name=>form.querySelector('[name="'+name+'"]')?.value||'';
 try{
  const kind=form.dataset.save?.replace(/^save-/,'');
  const debt=kind==='debt-charge'||kind==='debt-payment';
  const client=debt?null:state.privateClients.find(c=>c.id===m.clientId);
  if(!debt&&!client)return false;
  const current=debt?debtOutstanding(m.personId):privateClientBalance(client);
  const values=kind==='private-session'?{fee:parseUSD(value('session_fee')),paid:parseUSD(value('paid'))}:
   {amount:parseUSD(value(debt?'amount':'deposit'))};
  const next=financialIntegrityModule.projectedFinancialBalance(kind,current,values);
  node.textContent='After saving: '+(debt?debtBalanceLabel(next):privateBalanceLabel(next))+(next===0?' · Balance settled':'');
 }catch{node.textContent='Enter valid amounts to preview the resulting balance.';}
 return true;
}
async function recordAccountFinancialIntent(modal,name,payload,duplicate,description){
 const fingerprint=JSON.stringify([name,payload]),retrying=Boolean(modal.financialAttempt);
 if(modal.financialAttempt&&modal.financialAttempt!==fingerprint)
  throw Error('The previous save was not confirmed. Retry the original details or review the account history before starting another transaction.');
 if(!modal.financialAttempt&&!financialIntegrityModule.confirmFinancialDuplicate(duplicate,description,globalThis.confirm))
  throw Error('Recording cancelled. Review the existing account transaction.');
 modal.financialAttempt=fingerprint;
 try{const result=await api.rpc(name,payload);delete modal.financialAttempt;return result;}
 catch(error){
  if(!retrying&&!financialIntegrityModule.uncertainFinancialFailure(error)){delete modal.financialAttempt;throw error;}
  throw Error((error?.message||'Save not confirmed.')+' Retry the same details or check the account history before entering another transaction.');
 }
}
function mutationSuccessMessage(form){
 const messages={
  'save-member':'Team member saved','save-quick':'Game recorded','save-other':'Benefit use recorded',
  'save-other-player':'Player saved','save-matchmaker-commission':'Commission settings saved','save-coach':'Coach saved','save-matchmaker':'Matchmaker saved','save-finance':'Payment recorded','save-settlement':'Settlement recorded',
  'save-private-client':'Private client saved','save-private-session':'Private session recorded',
  'save-private-deposit':'Deposit recorded','close-private-balance':'Private balance closed','clear-private-balance':'Balance cleared without a payment',
  'save-debt-person':'Cafeteria account saved','save-debt-charge':'Charge recorded',
  'save-debt-payment':'Payment recorded','void-debt-entry':'Entry voided','void-private-entry':'Entry voided',
  'confirm-delete':'Team member removed','save-admin-account-manage':'Account updated'
 };
 if(form.dataset.save==='save-settlement'&&form.elements.status.value!=='paid')return 'Saved as Unpaid. Nothing was subtracted.';
 return form.dataset.save==='submit-reset'?'Weekly counter reset recorded':messages[form.dataset.save]||'Saved successfully';
}
function slugify(x){return x.trim().toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Math.random().toString(36).slice(2,6)}
async function saveForm(form){const f=new FormData(form),data=Object.fromEntries(f.entries()),m=state.modal;
 switch(form.dataset.save){
 case 'save-admin-account-manage':{
  if(state.staff?.role!=='admin')throw Error('Only administrators can remove or restore accounts.');
  if(m.accountKind!=='private'&&m.accountKind!=='cafeteria')throw Error('Invalid account type.');
  const isPrivate=m.accountKind==='private';
  const person=isPrivate?state.privateClients.find(x=>x.id===m.id):state.debtPeople.find(x=>x.id===m.id);
  if(!person)throw Error('Account not found.');
  const balance=isPrivate?privateClientBalance(person):debtOutstanding(person.id);
  if(m.remove){
   if(person.deleted_at)throw Error('Account already removed.');
   if(balance!==0)throw Error('Account cannot be removed until its balance is exactly zero.');
   if((data.confirm_name||'').trim()!==person.name)throw Error('Type the exact account name to confirm.');
   if((data.reason||'').trim().length<4)throw Error('Provide a reason (at least four characters).');
  }else if(!person.deleted_at)throw Error('This account is not removed.');
  await api.rpc(isPrivate?'private_set_client_removed':'cafeteria_set_person_removed',{
   ...(isPrivate?{p_client_id:person.id}:{p_person_id:person.id}),
   p_remove:Boolean(m.remove),p_reason:m.remove?data.reason.trim():''
  });
  if(isPrivate){state.settingsPrivateAccountId=person.id;await loadPrivateClients();}
  else {state.settingsCafeteriaAccountId=person.id;await loadDebtData();}
  break;
 }
 case 'save-debt-person':{
  const name=(data.name||'').trim();
  if(name.length<2)throw Error('Enter the person’s name.');
  if(m.personId){
   await api.rpc('cafeteria_update_person',{p_person_id:m.personId,p_name:name,p_notes:(data.notes||'').trim(),p_active:data.active==='true'});
  }else{
   const initial=parseUSD(data.initial_debt);
   const created=await api.rpc('cafeteria_add_person',{p_person_id:m.requestId,p_name:name,p_initial_debt_cents:initial,p_entry_date:data.entry_date,p_notes:(data.notes||'').trim()});
   state.debtSelected=typeof created==='string'?created:m.requestId;pageViews.debts='accounts';accountViews.debts='detail';
   if(initial===0)state.debtFilter='all';
   else state.debtFilter='open';
  }
  break;
 }
 case 'save-debt-charge':case 'save-debt-payment':{
  const person=state.debtPeople.find(x=>x.id===m.personId);
  if(!person||!person.active)throw Error('Choose an active cafeteria account.');
  const isCharge=form.dataset.save==='save-debt-charge';
  const cents=parseUSD(data.amount);
  if(cents<=0)throw Error('Enter an amount greater than zero.');
  if(!isCharge&&!['cash','whish'].includes(data.payment_channel))throw Error('Select a payment method.');
  const payload={p_entry_id:m.requestId,p_person_id:person.id,p_entry_type:isCharge?'charge':'payment',p_amount_cents:cents,p_entry_date:data.entry_date,p_notes:(data.notes||'').trim(),p_payment_channel:isCharge?null:data.payment_channel};
  const duplicate=financialIntegrityModule.recentFinancialDuplicate(debtPersonTransactions(person.id),{entry_date:payload.p_entry_date,entry_type:payload.p_entry_type,amount_cents:cents,payment_channel:payload.p_payment_channel},{excludeId:m.requestId});
  await recordAccountFinancialIntent(m,'cafeteria_record_entry_with_channel',payload,duplicate,person.name+' · '+amount(cents));
  state.debtSelected=person.id;
  if(!isCharge)state.debtFilter='all'; // Keep prepaid-credit and settled accounts visible.
  else state.debtFilter='open';
  break;
 }
 case 'void-debt-entry':{
  if(state.staff?.role!=='admin')throw Error('Only an administrator can correct a debt transaction.');
  if((data.reason||'').trim().length<4)throw Error('Provide a reason for the correction.');
  if(!state.debtEntries.some(e=>e.id===m.id&&!e.voided_at))throw Error('Transaction is already voided or unavailable. Refresh the account.');
  await api.rpc('cafeteria_void_entry',{p_entry_id:m.id,p_reason:data.reason.trim()});
  state.debtFilter='all';
  break;
 }
 case 'save-private-client':{
   const name=(data.name||'').trim();
   if(name.length<2)throw Error('Enter a client name.');
   const arabicName=(data.arabic_name||'').trim();
   if(!arabicDailyPdf.isValidArabicClientName(arabicName))
     throw Error('Use an Arabic spelling without English letters (maximum 120 characters).');
   const enteredCode=normalizePrivateClientId(data.client_code);
   const issue=privateClientIdIssue(enteredCode,m.clientId||null);
   if(issue)throw Error(issue);
   const original=state.privateClients.find(c=>c.id===m.clientId);
   const clientCode=original&&enteredCode===normalizePrivateClientId(original.client_code)?enteredCode:numericPrivateClientId(enteredCode);
   const conflict=privateClientIdOwner(clientCode,m.clientId||null);
   if(conflict)throw Error('Client ID '+clientCode+' is already assigned to '+conflict.name+'. Please enter another ID.');
   try{
     if(m.clientId){
       await api.rpc('private_update_client',{p_client_id:m.clientId,p_name:name,p_client_code:clientCode||null,p_contact:data.contact?.trim()||'',p_notes:data.notes?.trim()||'',p_active:data.active==='true'});
       if(arabicName!==(state.privateClients.find(c=>c.id===m.clientId)?.arabic_name||'').trim())
         await api.rpc('private_set_arabic_name',{p_client_id:m.clientId,p_arabic_name:arabicName});
     }else{
       const created=await api.rpc('private_add_client',{p_name:name,p_client_code:clientCode||null,p_contact:data.contact?.trim()||'',p_opening_balance_cents:0,p_notes:data.notes?.trim()||''});
       if(typeof created==='string'){
         state.privateSelected=created;state.privateShowArchived=true;state.privateListFilter='all';state.privateSearch='';pageViews['private-clients']='clients';accountViews['private-clients']='detail';
         state.privateNotesOpen=false;
         if(arabicName){
           try{await api.rpc('private_set_arabic_name',{p_client_id:created,p_arabic_name:arabicName});}
           catch(err){toast('Client created, but Arabic spelling was not saved. Edit the client to retry: '+(err.message||'Unknown error'),true);}
         }
       }
     }
   }catch(error){
     // The database unique index is authoritative across concurrent staff sessions.
     if(/private_clients_code_ci_unique|private_clients_code_normalized_unique|private_client.*(duplicate|already exists)/i.test(error?.message||''))
       throw Error('Client ID '+clientCode+' is already in use. Choose a different ID.');
     throw error;
   }
   break;
 }
 case 'save-private-session':case 'save-private-deposit':{
   if(!m.clientId||!state.privateClients.some(c=>c.id===m.clientId&&c.active))throw Error('Choose an active client.');
   const session=form.dataset.save==='save-private-session';
   if(session&&!state.privateCoaches.some(c=>c.id===data.coach_id&&c.active))throw Error('Choose a valid coach.');
   const charge=session?parseUSD(data.session_fee):0;
   const paid=session?parseUSD(data.paid):0;
   const deposit=session?0:parseUSD(data.deposit);
   if(!session&&deposit===0)throw Error('Enter a positive top-up amount.');
   const client=state.privateClients.find(c=>c.id===m.clientId&&c.active);
   const bundle=privateBundleRequest(client,session?'session':'payment',data.bundle_choice,m.requestId);
   const payload={p_entry_id:m.requestId,p_client_id:m.clientId,p_entry_type:session?'session':'deposit',p_entry_date:data.entry_date,p_coach_id:session?data.coach_id:null,p_session_fee_cents:charge,p_paid_cents:paid,p_deposit_cents:deposit,p_notes:data.notes?.trim()||'',...bundle};
   const duplicate=financialIntegrityModule.recentFinancialDuplicate(privateClientEntries(client.id),{entry_date:payload.p_entry_date,entry_type:payload.p_entry_type,coach_id:payload.p_coach_id,session_fee_cents:charge,paid_cents:paid,deposit_cents:deposit},{excludeId:m.requestId});
   await recordAccountFinancialIntent(m,'private_log_bundle_entry',payload,duplicate,client.name+' · '+(session?'session '+amount(charge)+', paid '+amount(paid):'top-up '+amount(deposit)));
   break;
 }
 case 'save-private-freeze':{
   if(!staffPermission('private-clients_freeze'))throw Error('Bundle freezing permission required.');
   const owner=api.getSession()?.user?.id;
   const freezeHistory=await api.rpc('private_set_bundle_freeze',{p_client_id:m.clientId,p_bundle_id:m.bundleId,p_freeze_id:m.freezeId,p_resume:m.resume,p_reason:m.resume?null:(data.reason||'').trim(),p_expected_return:m.resume?null:data.expected_return||null});
   if(api.getSession()?.user?.id!==owner)return;
   if(Array.isArray(freezeHistory))state.privateClients=state.privateClients.map(c=>c.id===m.clientId?{...c,bundle_freeze_history:freezeHistory}:c);
   else await loadPrivateClients({background:true,tables:['private_clients']});
   closeModal({force:true});render();toast(m.resume?'Bundle resumed.':'Bundle frozen.');return;
 }
 case 'close-private-balance':{
   if(state.staff?.role!=='admin')throw Error('Only an administrator can close a client balance.');
   const client=state.privateClients.find(c=>c.id===m.clientId&&!c.deleted_at);
   if(!client||privateClientBalance(client)<=0)throw Error('This client has no credit to close.');
   await api.rpc('private_close_balance',{p_entry_id:m.requestId,p_client_id:m.clientId,p_entry_date:data.entry_date,p_notes:data.notes?.trim()||'Account balance closed'});
   break;
 }
 case 'clear-private-balance':{
   if(state.staff?.role!=='admin')throw Error('Only an administrator can clear a client balance.');
   await api.rpc('private_clear_balance',{p_entry_id:m.requestId,p_client_id:m.clientId,p_expected_balance:m.balance,p_notes:data.notes?.trim()||''});
   break;
 }
 case 'correct-private-training':{
   if(state.staff?.role!=='admin')throw Error('Only administrators can correct recorded sessions.');
   const booking=state.privateBookings.find(b=>b.id===m.id&&b.status!=='cancelled'&&b.private_session_entry_id);
   if(!booking||booking.revision!==m.revision||booking.private_session_entry_id!==m.entryId)throw Error('Session changed. Refresh and reopen the correction.');
   if((data.reason||'').trim().length<4)throw Error('Include a correction reason.');
   await api.rpc('club_private_training_correct',{p_booking_id:booking.id,p_expected_revision:m.revision,p_expected_entry_id:m.entryId,p_action:m.mode,p_reason:data.reason.trim(),p_coach_id:m.mode==='edit'?data.coach_id:null,p_session_fee_cents:m.mode==='edit'?parseUSD(data.session_fee):null});
   if(state.tab!=='private-clients')await loadPrivateClients();
   break;
  }
  case 'void-private-entry':{
   if(state.staff?.role!=='admin')throw Error('Only admins can correct ledger entries.');
   if((data.reason||'').trim().length<4)throw Error('Include a correction reason.');
   if(!state.privateEntries.some(e=>e.id===m.id&&!e.voided_at))throw Error('Transaction is already voided or unavailable. Refresh the account.');
   await api.rpc('private_void_entry',{p_entry_id:m.id,p_reason:data.reason.trim()});
   break;
 }
 case 'save-quick':{
  const seats=Array.from({length:4},(_,i)=>data[`seat_${i}`]);
  if(seats.some(x=>!x))throw Error('Select all four match participants.');
  const ids=seats.filter(x=>x!=='non-team');
  const nonTeam=seats.filter(x=>x==='non-team').length;
  if(!ids.length)throw Error('A benefit match needs at least one team member.');
  if(new Set(ids).size!==ids.length)throw Error('Select each team member only once.');
  const benefit=nonTeam>=2?'free':ids.length>=3?'half':null;
  if(!benefit)throw Error('No benefit rule matches this group.');
  // The Supabase function independently validates the match and handles Nazih's unlimited free exception.
  await api.rpc('record_quick_team_match',{p_match_id:m.requestId,p_member_ids:ids,p_non_team_count:nonTeam,p_played_on:data.played_on,p_non_team_names:data.non_team_names?.trim()||'',p_notes:data.notes?.trim()||''});
  break;}
 case 'save-team':{
  const ids=f.getAll('member_ids');if(!ids.length)throw Error('Select at least one team member.');if(ids.length>4)throw Error('Select at most four team members.');
  await api.rpc('record_team_match',{p_match_id:m.requestId,p_member_ids:ids,p_played_on:data.played_on,p_benefit_type:data.benefit_type,p_notes:data.notes||''});break;}
 case 'save-other':{
  const player=state.special.find(p=>p.id===m.id);
  if(!player||!player.active)throw Error('Player is unavailable.');
  if(player.status==='alternating_free_paid'&&data.game_type!==alternatingBenefitNext(player))
   throw Error('The next game type has changed. Reopen this form.');
  await api.rpc('record_other_game',{p_game_id:m.requestId,p_player_id:m.id,p_played_on:data.played_on,p_game_type:data.game_type,p_notes:data.notes||''});break;
 }
 // The saved row comes back from the server, so the lists update without reading them again.
 case 'save-coach':{
  if(state.staff?.role!=='admin')throw Error('Administrator access required.');
  const row=await api.rpc('club_coach_save',clubPeopleModule.coachPayload(data,state.privateCoaches,m.id||m.requestId,!m.id));
  state.privateCoaches=clubPeopleModule.replacePerson(state.privateCoaches,row);cafeteriaFinances.forgetPeople();break;
 }
 case 'save-matchmaker':{
  if(state.staff?.role!=='admin')throw Error('Administrator access required.');
  const row=await api.rpc('club_matchmaker_save',clubPeopleModule.matchmakerPayload(data,state.matchmakers,m.id||m.requestId,!m.id));
  state.matchmakers=clubPeopleModule.sortMatchmakers(clubPeopleModule.replacePerson(state.matchmakers,row));cafeteriaFinances.forgetPeople();break;
 }
 case 'save-matchmaker-commission':{
   if(state.staff?.role!=='admin'||!state.matchmakers.some(p=>p.id===m.id))throw Error('Administrator access required.');
   const mode=data.commission_mode,rate=Number(data.commission_rate);
   if(!['streak','fixed'].includes(mode)||data.commission_rate===''||!Number.isFinite(rate)||rate<0||rate>100)throw Error('Enter a valid commission type and percentage (0–100).');
   await api.patch('matchmakers',m.id,{commission_mode:mode,commission_bps:Math.round(rate*100)});break;}
  case 'save-finance':{
  if(state.finance.some(row=>row.id===m.id&&row.source_reservation_id))throw Error('Edit this game in the Court Timetable.');
  const person=selectedMatchmaker();
  if(person&&m.personId!==person.id)throw Error('Selection changed. Reopen the game form.');
  const payload={played_on:data.played_on,amount_cents:parseUSD(data.amount),players:data.players?.trim()||'',notes:data.notes?.trim()||'',updated_at:new Date().toISOString()};
  if(m.id){const existing=state.finance.find(x=>x.id===m.id);if(!existing||person&&(existing.matchmaker_id||LEGACY_MATCHMAKER_ID)!==person.id)throw Error('Invalid game selection.');await api.patch('nazih_games',m.id,payload)}
  else await api.insert('nazih_games',{...payload,...(person?{matchmaker_id:person.id}:{}),id:m.requestId,created_by:api.getSession().user.id});
  state.month=monthKey(data.played_on);break;}
 case 'save-member':{
  const name=data.name.trim();if(name.length<2)throw Error('Name is too short.');if(!TEAM_GROUPS.some(([id])=>id===data.team_category))throw Error('Select a valid team category.');const payload={name,weekly_allowance:Number(data.weekly_allowance),team_category:data.team_category,active:data.active==='true',unlimited:data.unlimited==='true'};
  if(m.id)await api.patch('team_members',m.id,payload);else await api.insert('team_members',{...payload,slug:slugify(name)});break;}
 case 'choose-member':state.modal={type:'edit-member',id:data.member_id};render();return 'keep';
 case 'save-other-player':{
  const existing=state.special.find(p=>p.id===m.id);
  const payload=normalizeOtherPlayerInput(data,existing);
  if(m.id)await api.patch('other_players',m.id,payload);
  else await api.insert('other_players',{...payload,slug:slugify(payload.name)});
  break;
 }
 case 'save-settlement':{
  const person=selectedMatchmaker();if(state.staff?.role!=='admin')throw Error('Administrator access required.');if(person&&m.personId!==person.id)throw Error('Selection changed. Reopen settlement form.');
  const balance=commissionSettlement(state.month,person);if(!balance.closed&&state.month!==monthKey(today()))throw Error('Unpaid commissions have moved to the current month.');
  const payload={month_key:state.month+'-01',status:data.status,amount_paid_cents:parseUSD(data.amount_paid),paid_on:data.status==='paid'?(data.paid_on||today()):null,notes:data.notes||'',updated_at:new Date().toISOString(),...(person?{matchmaker_id:person.id}:{})};
  const onConflict=person?'matchmaker_id,month_key':'month_key';
  await api.request('POST','nazih_settlements?on_conflict='+onConflict,payload,{headers:{Prefer:'resolution=merge-duplicates,return=representation'}});break;}
 case 'submit-reset':await api.functionCall('reset-weekly',{code:data.code,member_id:m.id||null});break;
 case 'confirm-delete':
  if(m.entity==='finance'&&state.finance.some(row=>row.id===m.id&&row.source_reservation_id))throw Error('Remove this classification in the Court Timetable.');
  if(m.entity==='finance')await api.patch('nazih_games',m.id,{deleted_at:new Date().toISOString(),updated_at:new Date().toISOString()});
  else await api.rpc('void_team_match',{p_match_id:m.id});break;
 default:throw Error('Unknown form');
 }
}
function exportFinance(){
 const f=financials(),person=selectedMatchmaker();
 const name=person?.name||'Nazih Sonbol';
 const rows=[['PADEL ON','Monthly Matchmaking Ledger'],['Matchmaker',name],['Month',monthLabel(state.month)],['Commission rule',commissionPeriodLabel(f.rows)],[],['Date','Other players','Notes','Matchmaking value USD','Streak day','Rate','Commission USD']];
 for(const entry of f.rows)rows.push([entry.played_on,entry.players||'',entry.notes||'',(Number(entry.amount_cents)/100).toFixed(2),entry.commission_mode==='fixed'?'Fixed':entry.streakDay,(entry.commissionBps/100)+'%',(entry.commission_cents/100).toFixed(2)]);
 rows.push([],['TOTAL','','',(f.total/100).toFixed(2),'','',(f.fee/100).toFixed(2)]);
 const b=commissionSettlement(state.month,person);rows.push([],['Carried in USD',(b.carryIn/100).toFixed(2)],['Paid USD',(b.paid/100).toFixed(2)],['Payable this month USD',(b.collectible/100).toFixed(2)],['Outstanding / carry forward USD',(b.carryOut/100).toFixed(2)]);
 const slug=person?.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'nazih';
 downloadCSV(rows,`padel-on-matchmaking-${slug}-${state.month}.csv`);
}
async function handleAction(target,event){const act=target.dataset.action,id=target.dataset.id;
 if(CLUB_TOOL_ACTIONS.has(act)){try{await clubToolAction(target);}catch(err){toast(err.message||'Action failed',true);}return;}
 if(act==='heatmap-refresh'){await courtHeatmap.load(true);return;}
 if(act?.startsWith('top-days-')){
  if(act==='top-days-refresh'){await topDays.load(true);return;}
  const format=act.slice('top-days-export-'.length);
  if(act.startsWith('top-days-export-')){try{await exportTopDays(format);toast('Report downloaded');}catch(err){toast(err.message,true);}return;}
 }
 if(act?.startsWith('occupancy-')){
  if(state.tab!=='reports'||!courtOccupancyAccess())throw Error('Reports, Court Timetable and Cafeteria Finances view access required.');
  if(act==='occupancy-open'){courtOccupancy.open();render();focusWorkspaceView();return;}
  if(act==='occupancy-close'){courtOccupancy.reset();render();if(!state.reportData&&completeReportAccess())await loadReport();return;}
  if(act==='occupancy-load'){await courtOccupancy.load();return;}
 }
 if(act==='refresh'&&state.tab==='reports'&&courtOccupancy.snapshot()){await courtOccupancy.load();return;}
 if(act?.startsWith('wa-templates-')){
  if(state.tab!=='settings'||state.staff?.role!=='admin')throw Error('Administrator access required.');
  if(reminderEditorBusy)return;
  const owner=api.getSession()?.user?.id;
  if(act==='wa-templates-close'){reminderEditor=null;render();return;}
  if(act==='wa-templates-default'){if(!reminderEditor)return;reminderEditor={...reminderEditor,draft:{...reminderTemplatesModule.DEFAULT_REMINDER_TEMPLATES}};render();return;}
  if(act==='wa-templates-save'){
   if(!reminderEditor)throw Error('Open the template editor first.');
   const value=Object.fromEntries(Object.keys(reminderTemplatesModule.REMINDER_TEMPLATE_FIELDS).map(k=>[k,document.querySelector('[name="reminder-template-'+k+'"]')?.value||'']));
   const templates=reminderTemplatesModule.validateReminderTemplates(value);
   if(JSON.stringify(templates)===JSON.stringify(reminderEditor.templates)){toast('Templates unchanged.');return;}
   const revision=reminderEditor.revision;reminderEditorBusy=true;target.disabled=true;
   try{const result=await reminderTemplateStore.save(templates,revision);if(api.getSession()?.user?.id===owner&&state.staff?.role==='admin'){reminderEditor=result;toast('Shared reminder templates saved.');render();}}
   finally{reminderEditorBusy=false;if(target.isConnected)target.disabled=false;}return;
  }
  if(act==='wa-templates-load'){reminderEditorBusy=true;target.disabled=true;try{const loaded=await reminderTemplateStore.load(true);if(api.getSession()?.user?.id===owner&&state.staff?.role==='admin'){reminderEditor=loaded;}}finally{reminderEditorBusy=false;if(state.tab==='settings')render();}return;}
 }
 if(act==='whatsapp-extension-test'){
  if(state.tab!=='settings'||!canAccessTab('settings',state.staff?.role))throw Error('Settings access required.');
  const opening=whatsappExtensionModule.openWithWhatsAppExtension('https://web.whatsapp.com/',globalThis.window,{probe:true});
  if(!opening)throw Error('Install the extension and reload Padel On first.');
  target.disabled=true;try{const result=await opening;toast(whatsappExtensionModule.whatsappConnectionNotice(result));}finally{if(target.isConnected)target.disabled=false;if(state.tab==='settings')render();}return;
 }
 if(act?.startsWith('reminders-')){if(state.tab!=='reminders'||!canAccessTab('reminders',state.staff?.role))throw Error('Reminders access required.');await remindersPage.action(target);return;}
 if(act?.startsWith('cluba-')){await clubAAction(act,id);return;}
 if(act?.startsWith('tm-')){
  if(state.tab!=='tournament'||!state.staff)throw Error('Authorized staff only.');
  if(await tournamentManagement.action(target))return;
 }
 if(act?.startsWith('shift-')){
   if(state.tab!=='cafeteria-finances'||!state.staff)throw Error('Authorized staff only.');
   if(await shiftHandover.action({dataset:{shiftAction:act.slice(6),id},closest:selector=>target.closest(selector)}))return;
  }
  if(act?.startsWith('pos-')){
   if(state.tab!=='cafeteria-finances'||!state.staff)throw Error('Authorized staff only.');
   if(act==='pos-camera'){
    const {openCameraScanner}=await import(`./lib/pos-camera.js?v=${assetVersion}`);
    openCameraScanner({onCode:code=>{
     try{const p=cafeteriaPos.scan(code);return p?{ok:true,text:'Added '+p.name}:{ok:false,text:'Pick "'+code+'" from the list.'};}
     catch(err){return {ok:false,text:err.message};}
    }});
    return;
   }
   if(act==='pos-fullscreen'){
    setSellFullscreen(!sellFullscreen);
    if(cafeteriaPos.getState()?.scanner&&!document.querySelector('.pos-next'))focusPosField('pos-scan');
    return;
   }
   if(act==='pos-to-basket'){document.querySelector('.pos-layout>.pos-basket')?.scrollIntoView({block:'start',behavior:'instant'});return;}
   // On phones the basket above the tiles grows with each new item. Keep the tapped tile
   // under the finger, so a second tap never lands on another product.
   const tileTop=()=>[...document.querySelectorAll('.pos-tiles .pos-quick-btn')].find(b=>b.dataset.id===id)?.getBoundingClientRect().top;
   const anchored=['pos-add','pos-dec'].includes(act)&&target.closest('.pos-tiles')?tileTop():undefined;
   const handled=await cafeteriaPos.action({dataset:{posAction:act.slice(4),id,kind:target.dataset.kind},closest:selector=>target.closest(selector)},{date:cafeteriaFinances.getDate(),locked:cafeteriaFinances.dayLocked()});
   if(handled){
    const moved=anchored===undefined?undefined:tileTop();
    if(moved!==undefined&&Math.abs(moved-anchored)>1)window.scrollBy({top:moved-anchored,behavior:'instant'});
    // On a computer the amounts open below the fold of the basket: bring them into view.
    if(act==='pos-pay'&&innerWidth>900)document.querySelector('.pos-pay-details')?.scrollIntoView({block:'nearest',behavior:'instant'});
    // Keep the scan box ready for the next item; after a sale, focus Next customer.
    if(act==='pos-quick-clear'){focusPosField('pos-quick-filter');return;}
    if(['pos-tab-open','pos-tab-rename'].includes(act)){if(document.getElementById('pos-tab-name'))focusPosField('pos-tab-name');return;}
    const after=document.querySelector('.pos-next')?'next':cafeteriaPos.getState()?.scanner?'scan':null;
    if(after==='next')document.querySelector('.pos-next')?.focus({preventScroll:true});
    else if(after==='scan'&&!['pos-pay','pos-complete'].includes(act))focusPosField('pos-scan');
    return;
   }
  }
  if(act?.startsWith('products-')){
   if(state.tab!=='cafeteria-products'||state.staff?.role!=='admin')throw Error('Administrator access required.');
   if(act==='products-camera'){
    const {openCameraScanner}=await import(`./lib/pos-camera.js?v=${assetVersion}`);
    openCameraScanner({once:true,hint:'Point the camera at the product barcode.',onCode:code=>{
     try{cafeteriaProducts.addScannedBarcode(code);return {ok:true,text:'Barcode '+code+' added'};}
     catch(err){return {ok:false,text:err.message};}
    }});
    return;
   }
   if(await cafeteriaProducts.action({dataset:{productsAction:act.slice(9),id,code:target.dataset.code,view:target.dataset.view,kind:target.dataset.kind},closest:selector=>target.closest(selector)}))return;
  }
  if(act?.startsWith('consign-')){
   if(state.tab!=='consignment'||!state.staff)throw Error('Authorized staff only.');
   if(await consignmentInventory.action({dataset:{consignAction:act.slice(8),id}}))return;
  }
  if(act?.startsWith('ctodo-')){
   if(state.tab!=='cafeteria-payments'||state.staff?.role!=='admin')throw Error('Administrator access required.');
   if(await cafeteriaTodo.action({dataset:{ctodoAction:act.slice(6),id}}))return;
  }
  if(act?.startsWith('cpay-')){
   if(state.tab!=='cafeteria-payments'||state.staff?.role!=='admin')throw Error('Administrator access required.');
   if(cafeteriaPayments.action({dataset:{cpayAction:act.slice(5),id}}))return;
  }
  if(act?.startsWith('cafe-')){
  if(act?.startsWith('cafe-schedule-reminder-')&&!staffPermission('reminders_view'))throw Error('Reminders access required.');
  if(!['cafeteria-finances','court-timetable'].includes(state.tab)||!state.staff)throw Error('Authorized staff only.');
  if(state.tab==='court-timetable'&&!act.startsWith('cafe-schedule-'))throw Error('Use Cafeteria Finances for financial entries.');
  if(await cafeteriaFinances.action(target,event)){
    if(act==='cafe-reload')await shiftHandover.load(cafeteriaFinances.getDate());
    return;
   }
 }
 switch(act){
 case 'open-similar-debt-account':{
  if(!debtReminderPage(state.tab)||!staffPermission('debts_view')||state.modal||working)throw Error('Cafeteria Debts access required.');
  if(document.querySelector('form[data-debt-draft="true"]'))throw Error('Save or discard your reservation/payment edits before opening a separate account.');
  const match=debtReminder.match(target.dataset.debtName);
  if(!match?.fuzzy||match.ambiguous||match.accountId!==id)throw Error('The possible match changed. Refresh and review the customer.');
  await navigateToTab('debts');
  if(state.tab!=='debts'||!state.debtLoaded||state.debtError||!state.debtPeople.some(p=>p.id===id&&!p.deleted_at))throw Error('Cafeteria account unavailable.');
  state.debtSelected=id;state.debtSearch='';state.debtFilter='all';pageViews.debts='accounts';accountViews.debts='detail';render();
  break;
 }
 case 'open-private-balance-account':{
  if(!debtReminderPage(state.tab)||!privateBalanceAllowed()||state.modal||working)throw Error('Private Sessions access required.');
  if(document.querySelector('form[data-debt-draft="true"]'))throw Error('Save or discard your reservation/payment edits before opening a separate account.');
  const account=privateBalanceFor('',id);
  if(!account)throw Error('Private client is unavailable. Refresh first.');
  const settling=target.dataset.settle==='true';
  if(settling&&(!privateSettlementAllowed()||!account.active||account.balance>=0))throw Error('Private payment permission and an outstanding balance are required.');
  await navigateToTab('private-clients');
  if(!state.privateLoaded||state.privateError)throw Error('Private Sessions records are unavailable.');
  const client=state.privateClients.find(c=>c.id===id&&!c.deleted_at);
  if(!client)throw Error('Private client is unavailable.');
  state.privateSelected=id;state.privateNotesOpen=false;state.privateListFilter='all';state.privateSearch='';state.privateShowArchived=!privateClientIsActive(client,privateClientBalance(client));
  pageViews['private-clients']='clients';accountViews['private-clients']='detail';render();
  if(settling&&client.active&&privateClientBalance(client)<0)openModal('private-deposit',null,{clientId:id});
  break;
 }
 case 'quick-debt-settle':{
  if(!debtReminderPage(state.tab)||!staffPermission('debts_add')||state.modal||working)throw Error('Cafeteria payment permission required.');
  if(document.querySelector('form[data-debt-draft="true"]'))throw Error('Save or discard your reservation/payment edits before settling a separate cafeteria debt.');
  const account=debtReminder.account(target.dataset.debtName);
  if(!account)throw Error('No unique active account with an outstanding debt. Check Cafeteria Debts.');
  openModal('quick-debt-payment',null,{account});break;
 }
 case 'theme-toggle':toggleManualTheme();break;
 case 'lite-toggle':toggleLite();break;
 case 'account-retry':void accountAccess.load(true);break;
 case 'recovery-hide':accountAccess.hideCode();break;
 case 'recovery-copy':{const code=accountAccess.snapshot().code;if(!code)break;try{await navigator.clipboard.writeText(code);toast('Recovery code copied');}catch{toast('Copy is not available. Write the code down.',true);}break;}
 case 'two-step-cancel':accountAccess.cancelTwoStep();break;
 case 'two-step-start':target.disabled=true;try{await accountAccess.startTwoStep();}finally{if(target.isConnected)target.disabled=false;}break;
 case 'two-step-remove':if(!window.confirm('Turn off two-step login? Only your password will be needed.'))break;target.disabled=true;try{await accountAccess.removeTwoStep();toast('Two-step login is off');}finally{if(target.isConnected)target.disabled=false;}break;
 case 'sidebar-toggle':toggleDesktopSidebar();break;
 case 'mobile-menu-toggle':setMobileMenuOpen(!mobileMenuOpen);break;
 case 'mobile-menu-close':setMobileMenuOpen(false);break;
 case 'open-reem-items':
  if(!canUseOrderLists())throw Error('Authorized staff only.');
  state.tab='reem-items';state.modal=null;render();window.scrollTo({top:0,behavior:'instant'});void refreshVisibleOrderCatalog();break;
 case 'reem-back':
  if(!canUseOrderLists())throw Error('Authorized staff only.');
  state.tab='settings';render();window.scrollTo({top:0,behavior:'instant'});break;
 case 'reem-new-item':
  if(state.tab!=='reem-items'||!canUseOrderLists())throw Error('Authorized staff only.');
  reemItems.reemOpenEditor();openModal('reem-item-form');break;
 case 'reem-edit-list':case 'reem-pick-category':case 'reem-filter':case 'reem-step':case 'reem-clear':case 'reem-copy':case 'reem-remove-item':case 'reem-restore-item':
  if(state.tab!=='reem-items'||!canUseOrderLists())throw Error('Authorized staff only.');
  if(await reemItems.reemAction(target,toast))render();
  break;
 case 'open-order-counter':
  if(!canUseOrderLists())throw Error('Authorized staff only.');
  state.tab='order-counter';state.modal=null;render();window.scrollTo({top:0,behavior:'instant'});void refreshVisibleOrderCatalog();break;
 case 'order-back':
  if(!canUseOrderLists())throw Error('Authorized staff only.');
  state.tab='settings';render();window.scrollTo({top:0,behavior:'instant'});break;
 case 'order-new-item':
  if(state.tab!=='order-counter'||!canUseOrderLists())throw Error('Authorized staff only.');
  orderCounter.orderOpenEditor();openModal('order-item-form');break;
 case 'order-edit-list':case 'order-pick-category':case 'order-filter':case 'order-step':case 'order-clear':case 'order-copy':case 'order-remove-item':case 'order-restore-item':
  if(state.tab!=='order-counter'||!canUseOrderLists())throw Error('Authorized staff only.');
  if(await orderCounter.orderAction(target,toast))render();
  break;
 case 'management-alert-toggle':
  state.alertExpanded=!state.alertExpanded;render();break;
 case 'management-alert-open':{
  const kind=target.dataset.kind;
  const personId=target.dataset.id;
  if(kind==='private'){
   const client=state.privateClients.find(x=>x.id===personId&&!x.deleted_at);
   if(!client)throw Error('Private client not found.');
   state.tab='private-clients';pageViews['private-clients']='clients';accountViews['private-clients']='detail';state.privateSelected=personId;state.privateNotesOpen=false;
   state.privateSearch='';state.privateListFilter='all';
   state.privateShowArchived=!privateClientIsActive(client,privateClientBalance(client));
  }else if(kind==='debt'){
   if(!state.debtPeople.some(x=>x.id===personId&&!x.deleted_at))throw Error('Cafeteria account not found.');
   state.tab='debts';pageViews.debts='accounts';accountViews.debts='detail';state.debtSelected=personId;state.debtSearch='';state.debtFilter='all';
  }else throw Error('Unknown alert type.');
  render();window.scrollTo({top:0,behavior:'instant'});break;
 }
 case 'command-open':
  if(state.staff?.role!=='admin'||!api.getSession()?.access_token)throw Error('Administrator access required.');
  if(state.modal)throw Error('Close the current dialog first.');
  await ensureCommandBox();
  if(state.staff?.role!=='admin'||state.modal)break;
  if(mobileMenuOpen)setMobileMenuOpen(false,{restoreFocus:false});
  clearHistoricalSearch();searchCursor=-1;commandBox.reset();commandOpen=true;state.globalSearchOpen=true;state.globalSearchQuery='';
  render();document.getElementById('command-input')?.focus();
  if(!initialSharedDataReady)void loadData(false,{background:true,forceShared:true}).then(()=>{if(commandOpen&&state.globalSearchOpen)commandBox.paint();});
  break;
 case 'command-close':closeGlobalSearch();break;
 case 'command-load':case 'command-example':case 'command-back':case 'command-pick':case 'command-run':case 'command-person':case 'command-choice':case 'command-confirm':
  if(state.staff?.role!=='admin'||!commandBox)throw Error('Administrator access required.');
  searchCursor=-1;await commandBox.action(act,{...target.dataset});break;
 case 'global-search-open':
  if(!state.staff||!api.getSession()?.access_token)throw Error('Sign in before searching.');
  commandOpen=false;
  resetSearchSession();clearHistoricalSearch();searchCategory='all';searchEverywhere=false;searchCursor=-1;searchRange={from:'',to:''};
  if(state.modal)throw Error('Close the current dialog before searching.');
  state.globalSearchOpen=true;state.globalSearchQuery='';
  render();
  document.getElementById('global-search-input')?.focus();
  if(!initialSharedDataReady)void loadData(false,{background:true,forceShared:true}).then(()=>{if(state.globalSearchOpen)updateGlobalSearchResults();});
  break;
 case 'global-search-dates':
  searchRange=smartSearch.searchDateRange(document.getElementById('search-from')?.value,document.getElementById('search-to')?.value);queueHistoricalSearch({everywhere:searchEverywhere});break;
 case 'global-search-clear-dates':
  searchRange={from:'',to:''};document.getElementById('search-from').value='';document.getElementById('search-to').value='';queueHistoricalSearch({everywhere:searchEverywhere});break;
 case 'global-search-filter':
  searchCategory=smartSearch.SEARCH_GROUPS.some(g=>g[0]===target.dataset.kind)&&searchKindAllowed(target.dataset.kind)?target.dataset.kind:'all';searchCursor=-1;queueHistoricalSearch();document.getElementById('global-search-input')?.focus();break;
 case 'global-search-recent':
  state.globalSearchQuery=target.dataset.query||'';searchCategory='all';document.getElementById('global-search-input').value=state.globalSearchQuery;queueHistoricalSearch();document.getElementById('global-search-input')?.focus();break;
 case 'global-search-pin':toggleSearchPin();render();break;
 case 'global-search-load':
  if(!state.staff||!api.getSession()?.access_token)break;
  await Promise.all([searchKindAllowed('private')&&!state.privateLoaded?loadPrivateClients():null,searchKindAllowed('debt')&&!state.debtLoaded?loadDebtData():null]);updateGlobalSearchResults();break;
 case 'global-search-everywhere':searchCategory='all';queueHistoricalSearch({everywhere:true});break;
 case 'global-search-retry':queueHistoricalSearch({everywhere:searchEverywhere});break;
 case 'global-search-more':if(!searchRemoteBusy&&searchHasMore)await runHistoricalSearch(true);break;
 case 'global-search-close':closeGlobalSearch();break;
 case 'global-search-open-result':{
  const kind=target.dataset.kind;
  const candidate=globalSearchCandidates().find(x=>x.kind===kind&&x.id===id);
  if(!candidate||!searchKindAllowed(kind))throw Error('Search result is no longer available.');
  searchRecent=smartSearch.rememberSearch(searchRecent,state.globalSearchQuery);
  searchOpened=smartSearch.rememberSearch(searchOpened,kind+':'+id);
  if(kind==='page'||kind==='action'){
   const tab=kind==='page'?id:candidate.tab;
   await navigateToTab(tab);
   if(candidate.action&&state.tab===tab)await handleAction({dataset:{action:candidate.action}});
   break;
  }
  clearHistoricalSearch();state.globalSearchOpen=false;state.globalSearchQuery='';state.modal=null;
  if(kind==='matchmaking'){
   if(candidate.matchmakerId)state.matchmakerId=candidate.matchmakerId;
   if(candidate.period)state.month=monthKey(candidate.period);
   await navigateToTab('finance');
   if(candidate.source==='nazih_games'&&state.tab==='finance'){const target=[...document.querySelectorAll('[data-action="edit-nazih"]')].find(el=>el.dataset.id===id)?.closest('tr');target?.classList.add('smart-search-target');target?.scrollIntoView({block:'center',behavior:'instant'});}
   break;
  }
  if(kind==='payable'){
   if(state.staff?.role!=='admin')throw Error('Administrator access required.');
   await navigateToTab('cafeteria-payments');cafeteriaPayments.setSearch(candidate.title);cafeteriaPayments.setFilter('all');
   await handleAction({dataset:{action:'cpay-history',id}});break;
  }
  if(kind==='reservation'){
   state.tab='court-timetable';render();window.scrollTo({top:0,behavior:'instant'});await cafeteriaFinances.openSearchReservation(id,candidate.sport,candidate.date);break;
  }
  if(kind==='transaction'){
   state.tab='cafeteria-finances';render();await cafeteriaFinances.openSearchTransaction(id,candidate.date,candidate.source);break;
  }
  if(kind==='team'){
   state.tab='team';state.teamSearch=candidate.title;state.teamCategoryFilter='all';state.teamFilter='all';
   state.historyWeek=weekStart(today());
  }else if(kind==='private'){
   if(!state.privateLoaded)await loadPrivateClients();
   const client=state.privateClients.find(x=>x.id===id);
   if(!client)throw Error('Client could not be loaded.');
   state.tab='private-clients';pageViews['private-clients']='clients';accountViews['private-clients']='detail';state.privateSelected=id;state.privateNotesOpen=false;state.privateSearch='';
   state.privateListFilter='all';state.privateShowArchived=!privateClientIsActive(client,privateClientBalance(client));
  }else if(kind==='debt'){
   if(!state.debtLoaded)await loadDebtData();
   if(!state.debtPeople.some(p=>p.id===id&&!p.deleted_at))throw Error('Account could not be loaded.');
   state.tab='debts';pageViews.debts='accounts';accountViews.debts='detail';state.debtSelected=id;state.debtSearch='';state.debtFilter='all';
  }else if(kind==='other'){
   state.tab='other';state.otherSearch=candidate.title;state.otherFilter='all';
  }
  render();window.scrollTo({top:0,behavior:'instant'});focusPageHeading();break;
 }
 case 'settings-private-remove':case 'settings-private-restore':
 case 'settings-cafe-remove':case 'settings-cafe-restore':{
  if(state.staff?.role!=='admin')throw Error('Administrators only.');
  const isPrivate=act.startsWith('settings-private'),isRemoval=act.endsWith('-remove');
  const accountId=isPrivate?state.settingsPrivateAccountId:state.settingsCafeteriaAccountId;
  const person=isPrivate?state.privateClients.find(x=>x.id===accountId):state.debtPeople.find(x=>x.id===accountId);
  if(!person)throw Error('Select an account in Settings first.');
  if(isRemoval&&(isPrivate?privateClientBalance(person):debtOutstanding(person.id))!==0)
   throw Error('Settle the account balance before removal.');
  openModal('admin-account-manage',person.id,{accountKind:isPrivate?'private':'cafeteria',remove:isRemoval});break;
 }
 case 'debt-day-prev':state.debtDay=addDays(state.debtDay,-1);render();break;
 case 'debt-day-next':if(state.debtDay<today())state.debtDay=addDays(state.debtDay,1);render();break;
 case 'debt-day-today':state.debtDay=today();render();break;
 case 'debt-day-open-account':
  if(!state.debtPeople.some(p=>p.id===id&&!p.deleted_at))throw Error('Account is unavailable.');
  state.debtSelected=id;state.debtFilter='all';state.debtSearch='';pageViews.debts='accounts';accountViews.debts='detail';render();
  document.getElementById('debt-account-details')?.scrollIntoView({behavior:'smooth',block:'start'});break;
 case 'debt-retry':await loadDebtData();break;
 case 'debt-new-person':if(!state.debtLoaded||state.debtError)throw Error('Cafeteria debt records are unavailable. Try refreshing.');openModal('debt-person');break;
 case 'debt-select-person':if(!state.debtPeople.some(p=>p.id===id&&!p.deleted_at))throw Error('Person not found.');rememberDirectory('debts');state.debtSelected=id;pageViews.debts='accounts';accountViews.debts='detail';render();focusAccountWorkspace('debts','detail');break;
 case 'order-workspace-view':{
  if(!Object.hasOwn(orderViews,state.tab)||!['catalog','message'].includes(target.dataset.view)||!canUseOrderLists())break;
  const view=target.dataset.view;
  orderViews[state.tab]=view;
  const layout=app.querySelector('.order-layout');
  if(layout)layout.dataset.orderView=view;
  for(const button of app.querySelectorAll('.po-order-view-switch button'))button.setAttribute('aria-pressed',String(button.dataset.view===view));
  lastRenderedMarkup=null;
  if(mobileNavigationViewport.matches){const panel=app.querySelector(view==='message'?'.order-preview-panel':'.order-layout>.order-panel:first-child');panel?.scrollIntoView({block:'start',behavior:'instant'});const head=panel?.querySelector('h2');if(head){head.tabIndex=-1;head.focus({preventScroll:true});}}
  break;
 }
 case 'workspace-section-jump':{
  const ids=state.tab==='settings'?['po-settings-team','po-settings-commissions','po-settings-private','po-settings-orders','po-settings-cafe','po-settings-diagnostics']:state.tab==='cafeteria-payments'?['po-payment-workspace','po-task-workspace']:[];
  if(ids.includes(target.dataset.section))jumpWorkspaceSection(target.dataset.section);break;
 }
 case 'overview-bundle-expiry':await navigateToTab('private-clients');if(state.tab==='private-clients'){pageViews['private-clients']='bundles';render();focusWorkspaceView();}break;
 case 'overview-private-history':await navigateToTab('private-clients');pageViews['private-clients']='history';state.privateHistoryMode='day';state.privateDay=today();state.privateHistoryClient='';render();focusWorkspaceView();break;
 case 'workspace-view':{
  if(!Object.hasOwn(pageViews,state.tab))break;
  const opts=operationalLayoutModule.workspaceOptions(state.tab,workspacePermissions());
  if(!opts.some(([key])=>key===target.dataset.view)||workspaceMode(state.tab)===target.dataset.view)break;
  pageViews[state.tab]=target.dataset.view;
  accountAccess.hideCode();render();focusWorkspaceView();ensureReportViewData();if(state.tab==='settings'&&target.dataset.view==='account')void accountAccess.load();break;
 }
 case 'account-view':{
  if(!Object.hasOwn(accountViews,state.tab)||!['directory','detail'].includes(target.dataset.view))break;
  if(target.dataset.view==='detail')rememberDirectory(state.tab);
  accountViews[state.tab]=target.dataset.view;render();focusAccountWorkspace(state.tab,target.dataset.view);break;
 }
 case 'debt-edit-person':if(!state.debtSelected)throw Error('Select a person.');openModal('debt-person',null,{personId:state.debtSelected});break;
 case 'debt-add-charge':case 'debt-add-payment':{
  const person=state.debtPeople.find(p=>p.id===state.debtSelected);
  if(!person||!person.active)throw Error('Select an active person.');
  openModal(act==='debt-add-charge'?'debt-charge':'debt-payment',null,{personId:person.id});break;
 }
 case 'debt-void':
  if(state.staff?.role!=='admin')throw Error('Only admins may correct cafeteria transactions.');
  if(!state.debtEntries.some(e=>e.id===id&&!e.voided_at))throw Error('Entry not found.');
  openModal('debt-void',id);break;
 case 'debt-export':debtExport();break;
 case 'private-history-period':{
  const mode=target.dataset.period;
  if(['day','month','all'].includes(mode))state.privateHistoryMode=mode;
  render();break;
 }
 case 'private-client-history':{
  if(!state.privateClients.some(c=>c.id===id))throw Error('Client not found.');
  state.privateHistoryMode='all';state.privateHistoryClient=id;pageViews['private-clients']='history';render();
  setTimeout(()=>document.querySelector('.private-daily-panel')?.scrollIntoView({behavior:'smooth',block:'start'}),0);break;
 }
 case 'private-day-prev':
  state.privateDay=addDays(state.privateDay,-1);render();break;
 case 'private-day-next':
  if(state.privateDay<today())state.privateDay=addDays(state.privateDay,1);
  render();break;
 case 'private-day-today':
  state.privateDay=today();render();break;
 case 'private-month-prev':
  state.privateDay=privateDateInMonth(shiftMonth(monthKey(state.privateDay),-1),state.privateDay.slice(-2));render();break;
 case 'private-month-next':
  if(monthKey(state.privateDay)<monthKey(today()))
   state.privateDay=privateDateInMonth(shiftMonth(monthKey(state.privateDay),1),state.privateDay.slice(-2));
  render();break;
 case 'private-day-select':{
  const candidate=target.dataset.day||'';
  if(/^\d{4}-\d{2}-\d{2}$/.test(candidate)&&candidate<=today())
   state.privateDay=candidate;
  render();break;
 }
 case 'private-reset-filters':
  state.privateListFilter='all';state.privateSearch='';state.privateShowArchived=true;render();break;
 case 'private-open-from-day':{
  const client=state.privateClients.find(c=>c.id===id);
  if(!client||client.deleted_at)throw Error('Client has been removed from active account management.');
  state.privateSelected=id;state.privateNotesOpen=false;state.privateListFilter='all';state.privateSearch='';pageViews['private-clients']='clients';accountViews['private-clients']='detail';
  if(!privateClientIsActive(client,privateClientBalance(client)))state.privateShowArchived=true;
  render();
  setTimeout(()=>document.querySelector('.private-detail')?.scrollIntoView({behavior:'smooth',block:'start'}),0);
  break;
 }
 case 'private-retry':await loadPrivateClients();break;
 case 'private-add-client':if(!state.privateLoaded||state.privateError)throw Error('Private Sessions are unavailable. Try refreshing or contact an administrator.');openModal('private-client');break;
 case 'private-select-client':if(!state.privateClients.some(c=>c.id===id&&!c.deleted_at))throw Error('Client not found.');rememberDirectory('private-clients');state.privateSelected=id;state.privateNotesOpen=false;pageViews['private-clients']='clients';accountViews['private-clients']='detail';render();focusAccountWorkspace('private-clients','detail');break;
 case 'private-edit-client':if(!state.privateSelected)throw Error('Select a client.');openModal('private-client',null,{clientId:state.privateSelected});break;
 case 'private-freeze-bundle':{
  if(state.tab!=='private-clients'||!staffPermission('private-clients_freeze'))throw Error('Bundle freezing permission required.');
  const client=state.privateClients.find(c=>c.id===id&&!c.deleted_at);
  const group=client&&activePrivateBundle(privateBundleGroups(privateClientEntries(id),client.opening_balance_cents));
  const expiry=group&&privateBundleExpiry(group,today(),client.bundle_freeze_history);
  if(!expiry||group.id!==target.dataset.bundle)throw Error('Bundle changed. Refresh the account.');
  openModal('private-freeze-bundle',null,{clientId:id,bundleId:group.id,resume:expiry.status==='frozen',freezeId:expiry.freeze?.active?.id||crypto.randomUUID()});break;
 }
 case 'private-expire-bundle':{
  if(working||state.tab!=='private-clients'||state.staff?.role!=='admin')throw Error('Expired bundle credit permission required.');
  const row=privateBundleExpiryRows().find(r=>r.client.id===id&&r.group.id===target.dataset.bundle&&r.expiry.status==='review'&&r.balance>=0);
  if(!row)throw Error('Bundle or balance changed. Refresh and review the account.');
  if(!window.confirm('Clear '+amount(row.balance)+' of expired credit for '+row.client.name+' and close the bundle? No cash or daily finance transaction will be recorded.'))break;
  working=true;target.disabled=true;
  try{await api.rpc('private_expire_bundle',{p_entry_id:crypto.randomUUID(),p_client_id:id,p_bundle_id:row.group.id,p_expected_balance:row.balance});
   // Only the private ledger changed. Keep the loaded clients, coaches and reservations.
   await loadPrivateClients({background:true,tables:['private_ledger_entries']});
   if(state.tab==='private-clients'&&api.getSession()?.access_token&&!state.modal)render();
   toast('Expired bundle closed without a cash transaction.');}
  finally{working=false;if(target.isConnected)target.disabled=false;}break;
 }
 case 'private-complete-training':{
  if(!state.staff||!state.privateLoaded)throw Error('Private Sessions data is unavailable.');
  const booking=state.privateBookings.find(b=>b.id===id&&b.status==='confirmed'&&!b.private_session_entry_id);
  if(!booking)throw Error('Training booking is unavailable or already recorded.');
  if(booking.business_date>today())throw Error('Complete the session on or after its date.');
  const coachId=document.querySelector('[data-private-training-coach="'+id+'"]')?.value||
   booking.private_coach_id||'';
  if(!state.privateCoaches.some(c=>c.id===coachId&&c.active))
   throw Error('Choose an active coach before recording this session.');
  const client=state.privateClients.find(c=>c.id===booking.private_client_id&&c.active);
  const choice=document.querySelector('[data-private-training-bundle="'+id+'"]')?.value;
  const bundle=privateBundleRequest(client,'session',choice,crypto.randomUUID());
  await api.rpc('club_private_training_complete_bundle',{p_booking_id:id,p_coach_id:coachId,...bundle});
  await loadPrivateClients();toast('Private training recorded in the client account.');
  break;
 }
 case 'private-correct-training':{
   if(state.staff?.role!=='admin')throw Error('Only administrators can correct recorded sessions.');
   const booking=state.privateBookings.find(b=>b.id===id&&b.status!=='cancelled'&&b.private_session_entry_id);
   if(!booking)throw Error('Training reservation changed. Refresh first.');
   const mode=target.dataset.mode;
   if(!['edit','undo','cancel'].includes(mode))throw Error('Invalid correction.');
   openModal('private-training-correction',id,{mode,revision:booking.revision,entryId:booking.private_session_entry_id});break;
  }
  case 'private-record-session':if(!state.privateSelected)throw Error('Select a client.');if(!state.privateCoaches.some(c=>c.active))throw Error('Coaches are not set up. Run the private coach setup script.');openModal('private-session',null,{clientId:state.privateSelected});break;
 case 'private-add-balance':if(!state.privateSelected)throw Error('Select a client.');openModal('private-deposit',null,{clientId:state.privateSelected});break;
 case 'private-close-balance':{
  if(state.staff?.role!=='admin')throw Error('Only an administrator can close a client balance.');
  const client=state.privateClients.find(c=>c.id===state.privateSelected&&!c.deleted_at);
  if(!client||privateClientBalance(client)<=0)throw Error('This client has no credit to close.');
  openModal('private-close-balance',null,{clientId:client.id});break;
 }
 case 'private-clear-balance':{
  if(state.staff?.role!=='admin')throw Error('Only an administrator can clear a client balance.');
  const client=state.privateClients.find(c=>c.id===state.privateSelected&&!c.deleted_at),balance=client?privateClientBalance(client):0;
  if(!balance)throw Error('This client has no balance to clear.');
  openModal('private-clear-balance',null,{clientId:client.id,balance});break;
 }
 case 'private-void-entry':if(state.staff?.role!=='admin')throw Error('Only admins can correct financial entries.');if(!state.privateEntries.some(e=>e.id===id))throw Error('Entry not found.');openModal('private-void',id);break;
 case 'private-export':exportPrivateClientCSV();break;
 case 'sync-diagnostics-refresh':if(state.staff?.role==='admin')render();break;
 case 'logs-period':{
  if(state.tab!=='logs'||state.staff?.role!=='admin'||logsWorkspace.loading)return;
  const period=id;if(!LOG_PERIODS.some(([key])=>key===period))return;
  if(period==='custom'){logsWorkspace.customOpen=!logsWorkspace.customOpen;render();break;}
  if(logsWorkspace.period===period&&!logsWorkspace.customOpen)break;
  logsWorkspace.period=period;logsWorkspace.customOpen=false;logsWorkspace.offset=0;await loadLogsWorkspace();break;
 }
 case 'logs-custom-apply':{
  if(state.tab!=='logs'||state.staff?.role!=='admin'||logsWorkspace.loading)return;
  const from=app.querySelector('#logs-from')?.value,to=app.querySelector('#logs-to')?.value;
  if(!from||!to||from>to||to>today())throw Error('Select a valid date range ending today or earlier.');
  logsWorkspace.period='custom';logsWorkspace.from=from;logsWorkspace.to=to;logsWorkspace.offset=0;logsWorkspace.customOpen=false;await loadLogsWorkspace();break;
 }
 case 'logs-search':{if(state.tab!=='logs'||state.staff?.role!=='admin')return;logsWorkspace.search=(app.querySelector('#logs-search')?.value||'').trim();logsWorkspace.action=app.querySelector('#logs-action')?.value||'';logsWorkspace.offset=0;await loadLogsWorkspace();break;}
 case 'logs-prev':case 'logs-next':{if(state.tab!=='logs'||state.staff?.role!=='admin'||logsWorkspace.loading)return;logsWorkspace.offset=Math.max(0,logsWorkspace.offset+(act==='logs-next'?50:-50));await loadLogsWorkspace();break;}
 case 'refresh':{
  const tab=state.tab,accountTables=refreshPolicy.manualAccountRefreshTables(tab);
  if(accountTables){
   for(const table of accountTables)api.invalidateReadCache(table);
   const owner=api.getSession()?.user?.id;
   if(!await loadData(false,{profileOnly:true}))break;
   if(!state.staff||api.getSession()?.user?.id!==owner||state.tab!==tab||!canAccessTab(tab,state.staff.role))break;
   const pending=tab==='private-clients'?privateDataPending:debtDataPending;
   if(pending)await pending;
   if(api.getSession()?.user?.id!==owner||state.tab!==tab)return;
   if(tab==='private-clients')await Promise.all([loadPrivateClients(),loadDebtReminders()]);
   else await loadDebtData();
   if(state.tab===tab)toast('Data refreshed');
   break;
  }
  } // Other workspaces retain their existing explicit-refresh path.
  if(state.tab==='top-days'){await topDays.load(true);break;}if(state.tab==='court-heatmap'){await courtHeatmap.load(true);break;}if(state.tab==='reminders'){await remindersPage.load();break;}if(state.tab==='cluba-usage'){await loadClubAUsage();break;}api.invalidateReadCache();if(debtReminderPage(state.tab))void loadDebtReminders();if(state.tab==='logs'){logsWorkspace.offset=0;await loadLogsWorkspace();break;}if(state.tab==='users'){await loadUsersWorkspace();break;}if(state.tab==='court-timetable'){await cafeteriaFinances.schedulerLoad(true);toast('Timetable refreshed');break;}if(state.tab==='consignment'){await consignmentInventory.load();toast('Inventory refreshed');break;}if(state.tab==='cafeteria-products'){await cafeteriaProducts.load(true);toast('Products refreshed');break;}if(state.tab==='cafeteria-payments'){if(state.staff?.role!=='admin')throw Error('Administrator access required.');await Promise.all([cafeteriaPayments.load(),cafeteriaTodo.load()]);toast('Payments and tasks refreshed');break;}if(state.tab==='tournament'){await tournamentManagement.load(true);toast('Tournament refreshed');break;}await loadData();if(state.tab==='debts')await loadDebtData();else if(state.tab==='private-clients')await loadPrivateClients();else if(state.tab==='cafeteria-finances')await Promise.all([cafeteriaFinances.load(true),shiftHandover.load(cafeteriaFinances.getDate())]);else if(state.tab==='reports')await loadReport();else if(state.tab==='team'&&state.historyWeek!==weekStart(today()))await loadHistoryWeek(state.historyWeek);toast('Data refreshed');break;
 case 'quick-team':openModal('quick-team',id);break;
 case 'team-prev-week':await loadHistoryWeek(addDays(state.historyWeek,-7));break;
 case 'team-next-week':await loadHistoryWeek(addDays(state.historyWeek,7));break;
 case 'team-current-week':await loadHistoryWeek(weekStart(today()));break;
 case 'report-mode-day':state.reportMode='day';if(state.reportCompare)resetReportComparison();await loadReport();break;
 case 'report-mode-week':state.reportMode='week';if(state.reportCompare)resetReportComparison();await loadReport();break;
 case 'report-mode-month':state.reportMode='month';if(state.reportCompare)resetReportComparison();await loadReport();break;
 case 'report-prev':
  if(state.reportMode==='day')state.reportDay=addDays(state.reportDay,-1);
  else if(state.reportMode==='week')state.reportWeek=addDays(state.reportWeek,-7);
  else state.reportMonth=shiftMonth(state.reportMonth,-1);
  ensureDifferentComparison();
  await loadReport();break;
 case 'report-next':
  if(state.reportMode==='day'&&state.reportDay<today())state.reportDay=addDays(state.reportDay,1);
  else if(state.reportMode==='week'&&state.reportWeek<weekStart(today()))state.reportWeek=addDays(state.reportWeek,7);
  else if(state.reportMode==='month'&&state.reportMonth<monthKey(today()))state.reportMonth=shiftMonth(state.reportMonth,1);
  ensureDifferentComparison();
  await loadReport();break;
 case 'report-compare-open':{
  pageViews.reports='compare';if(!state.reportCompare){state.reportCompare=true;resetReportComparison();await loadReport();}else render();focusWorkspaceView();break;
 }
 case 'report-compare-toggle':
  state.reportCompare=!state.reportCompare;
  if(state.reportCompare)resetReportComparison();
  else{state.reportCompareData=null;state.reportCompareKey='';compareClubInsights.reset()}
  await loadReport();break;
 case 'report-compare-prev':{
  const value=shiftedComparison(-1);if(value)setReportPeriodValue(true,value);
  await loadReport();break;
 }
 case 'report-compare-next':{
  const value=shiftedComparison(1);if(value)setReportPeriodValue(true,value);
  await loadReport();break;
 }
 case 'report-comparison-export':case 'report-export-open':{
  const comparisonOnly=act==='report-comparison-export';
  if(!staffPermission('reports_export'))throw Error('Report export is not permitted for this account.');
  {
   // The report file opens with the income summary, for both periods when comparing.
   const ranges=[reportRange(),...(state.reportCompare?[reportRange(true)]:[])].filter(([a,b])=>!reportBreakdown.summary(a,b));
   if(ranges.length){target.disabled=true;try{await Promise.all(ranges.map(([a,b])=>reportBreakdown.fetchSummary(a,b)));}finally{if(target.isConnected)target.disabled=false;}}
   if(state.tab!=='reports')break;
  }
  if(!comparisonOnly&&!reportExportReady()){
   // Summary views do not download ledger rows until an export needs them.
   const [start,end]=reportRange();reportLedgerWanted=true;target.disabled=true;
   try{await Promise.all([clubInsights.loadReport(start,end),state.reportCompare?compareClubInsights.loadReport(...reportRange(true)):null]);}
   finally{if(target.isConnected)target.disabled=false;}
   if(state.tab!=='reports')break;
   if(!reportExportReady())throw Error('The full report is still loading. Try again in a moment.');
  }
  const doc=reportDocument(comparisonOnly);
  openModal('report-export',null,{comparisonOnly,reportStart:doc.start,reportEnd:doc.end,comparisonKey:JSON.stringify(doc.comparison||null)});break;
 }
 case 'report-export-generate':{
  if(state.modal?.type!=='report-export')throw Error('Open the report export dialog first.');
  const comparisonOnly=Boolean(state.modal.comparisonOnly),doc=reportDocument(comparisonOnly);if(doc.start!==state.modal.reportStart||doc.end!==state.modal.reportEnd||JSON.stringify(doc.comparison||null)!==state.modal.comparisonKey)throw Error('Report period changed. Reopen export.');
  const dialog=app.querySelector('#modal-root .modal');if(!dialog)throw Error('Export dialog is unavailable.');
  const format=dialog.querySelector('[name="report-format"]:checked')?.value;
  const ids=[...dialog.querySelectorAll('[name="report-section"]:checked')].map(el=>el.value);
  target.disabled=true;try{await exportReport(format,ids,comparisonOnly);if(state.modal?.type==='report-export')closeModal({force:true});toast('Report generated locally.');}finally{if(target.isConnected)target.disabled=false;}break;
 }
 case 'record-team':openModal('team',id);break;
 case 'record-other':if(!staffPermission('other_view')||!staffPermission('other_add'))throw Error('Recording Other Benefits games is not permitted.');openModal('other-game',id);break;
  case 'view-other-history':await openOtherHistory(id);break;
 case 'edit-matchmaker-commission':if(state.staff?.role!=='admin')throw Error('Administrator access required.');openModal('matchmaker-commission',id);break;
 case 'new-coach':case 'edit-coach':if(state.staff?.role!=='admin')throw Error('Administrator access required.');openModal('coach',act==='new-coach'?null:id);break;
 case 'new-matchmaker':case 'edit-matchmaker':if(state.staff?.role!=='admin')throw Error('Administrator access required.');openModal('matchmaker',act==='new-matchmaker'?null:id);break;
 case 'manage-people':if(state.staff?.role!=='admin')throw Error('Administrator access required.');await navigateToTab('settings');if(state.tab==='settings'){pageViews.settings='commissions';render();focusWorkspaceView();}break;
  case 'select-matchmaker':if(!state.matchmakers.some(p=>p.id===id))throw Error('Unknown matchmaker.');state.matchmakerId=id;render();break;
 case 'add-nazih':openModal('finance');break;
 case 'edit-nazih':if(state.finance.some(row=>row.id===id&&row.source_reservation_id))throw Error('Edit this game in the Court Timetable.');openModal('finance',id);break;
 case 'delete-nazih':if(state.finance.some(row=>row.id===id&&row.source_reservation_id))throw Error('Remove the matchmaking classification in the Court Timetable.');openModal('confirm-delete',id,{entity:'finance'});break;
 case 'void-match':openModal('confirm-delete',id,{entity:'match'});break;
 case 'member-history':openModal('member-history',id);break;
 case 'new-member':openModal('edit-member');break;
 case 'choose-member-edit':openModal('choose-member');break;
 case 'new-other':openModal('edit-other');break;
 case 'edit-other':openModal('edit-other',id);break;
 case 'settlement':openModal('settlement');break;
 case 'reset-one':openModal('reset',normalMembers()[0]?.id);{
  const form=document.getElementById('modal-form');if(form){const label=form.querySelector('.form-field');const sel=document.createElement('label');sel.className='form-field';sel.innerHTML=`<span>Member to reset</span><select class="form-input" id="reset-member">${normalMembers().map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>`;form.insertBefore(sel,label);}}
  break;
 case 'reset-all':openModal('reset');break;
 case 'close-modal':closeModal();break;
 case 'prev-month':state.month=shiftMonth(state.month,-1);render();break;
 case 'next-month':if(state.month<monthKey(today())){state.month=shiftMonth(state.month,1);render()}break;
 case 'export-finance':exportFinance();break;
 case 'signout':{topDays.reset();courtHeatmap.reset();mobileMenuOpen=false;document.body.classList.remove('mobile-menu-open');clearStaffActivity();pauseStaffSync();const logout=api.signOut();state.staff=null;routeInitialized=false;reminderTemplateStore.reset();reminderNameMemory.reset();reminderEditor=null;reminderEditorBusy=false;remindersPage.reset();debtReminder.reset();privateBalanceStore.reset();cafeteriaFinances.reset();cafeteriaPayments.reset();cafeteriaTodo.reset();consignmentInventory.reset();cafeteriaProducts.reset();cafeteriaPos.reset();shiftHandover.reset();tournamentManagement.reset();clubInsights.reset();compareClubInsights.reset();state.modal=null;state.globalSearchOpen=false;state.globalSearchQuery='';renderAuth();await logout;break;}
 }}
// Delegate events so every newly rendered interactive component works.
document.addEventListener('click',async e=>{
 const summary=e.target.closest('summary');const disclosure=summary?.parentElement;
 if(e.isTrusted&&disclosure?.matches('details:is(.cafe-fold,.private-client-notes,.tm-member-notes,.whish-group-details,.order-removed)')&&!disclosure.open)explicitDisclosures.add(disclosure);
 beginResultInteraction(e);
 // A stray tap beside the product pop-up must not close it: only ×, Cancel, Escape or Save do.
 if(e.target.id==='modal-backdrop'){if(!['product-form','order-item-form','reem-item-form'].includes(state.modal?.type))closeModal();return;}
 const tab=e.target.closest('[data-tab]');if(tab){
  if(tab.closest('.po-mobile-dock')&&tab.dataset.tab===state.tab)return;
  try{await navigateToTab(tab.dataset.tab);}catch(err){toast(err.message||'Navigation failed',true);}
  return;
 }
 const action=e.target.closest('[data-action]');if(action){try{await handleAction(action,e)}catch(err){toast(err.message,true)}}
});
for(const type of ['input','change'])document.addEventListener(type,e=>{if(state.tab==='reminders')remindersPage.input(e.target,type);updateFinancialBalancePreview(e.target);});
// Keep separate debt settlement from replacing an unsaved court/payment form.
for(const type of ['input','change'])document.addEventListener(type,event=>{
 const form=event.target.closest?.('form[data-cafe-save="schedule-reservation"],form[data-cafe-save="court-payment"]');
 if(form&&event.isTrusted)form.dataset.debtDraft='true';
},true);
// Booking pointer gestures. Native scrolling is retained outside booking blocks.
// On phones, tapping a block opens the full accessible court/time editor.
document.addEventListener('pointerdown',e=>{
 if(['cafeteria-finances','court-timetable'].includes(state.tab)&&state.staff)cafeteriaFinances.schedulerPointerDown(e);
});
document.addEventListener('pointermove',e=>{
 if(['cafeteria-finances','court-timetable'].includes(state.tab)&&state.staff)cafeteriaFinances.schedulerPointerMove(e);
},{passive:false});
document.addEventListener('pointerup',e=>{
 if(['cafeteria-finances','court-timetable'].includes(state.tab)&&state.staff)
  void cafeteriaFinances.schedulerPointerUp(e).catch(error=>toast(error.message||'Move unsuccessful',true));
});
document.addEventListener('pointercancel',()=>cafeteriaFinances.schedulerCancelDrag());
document.addEventListener('keydown',e=>{
 if(state.modal||!['cafeteria-finances','court-timetable'].includes(state.tab)||!state.staff)return;
 if(e.key==='Escape')cafeteriaFinances.schedulerCloseEditor();
 else cafeteriaFinances.schedulerKeyDown(e);
});
document.addEventListener('submit',async e=>{
  if(e.target.dataset?.clubaSave){e.preventDefault();try{await saveClubAUsage(e.target)}catch(err){toast(err.message||'Unable to save ClubA usage.',true)}return;}
  if(e.target.dataset?.shiftSave){
   e.preventDefault();
   if(state.tab!=='cafeteria-finances'||!state.staff){toast('Authorized staff only.',true);return;}
   try{await shiftHandover.submit(e.target)}catch(err){toast(err.message||'Could not record handover.',true)}
   return;
  }
  if(e.target.dataset?.posTab){
   e.preventDefault();
   if(state.tab!=='cafeteria-finances'||!state.staff){toast('Authorized staff only.',true);return;}
   try{await cafeteriaPos.submitTab();if(cafeteriaPos.getState()?.scanner)focusPosField('pos-scan');}catch(err){toast(err.message||'Could not save the tab.',true)}
   return;
  }
  if(e.target.dataset?.posVoid){
   e.preventDefault();
   if(state.tab!=='cafeteria-finances'||!state.staff){toast('Authorized staff only.',true);return;}
   try{await cafeteriaPos.submitVoid(e.target,cafeteriaFinances.getDate())}catch(err){toast(err.message||'Could not void the sale.',true)}
   return;
  }
  if(e.target.dataset?.posRefund||e.target.dataset?.posRefundUndo){
   e.preventDefault();
   if(state.tab!=='cafeteria-finances'||!state.staff){toast('Authorized staff only.',true);return;}
   const undo=Boolean(e.target.dataset.posRefundUndo);
   try{await cafeteriaPos[undo?'submitUndoRefund':'submitRefund'](e.target,cafeteriaFinances.getDate())}catch(err){toast(err.message||(undo?'Could not undo the refund.':'Could not save the refund.'),true)}
   return;
  }
  if(e.target.dataset?.productsSave){
   e.preventDefault();
   if(state.tab!=='cafeteria-products'||state.staff?.role!=='admin'){toast('Administrator access required.',true);return;}
   try{await cafeteriaProducts.submit(e.target)}catch(err){toast(err.message||'Unable to save the product.',true)}
   return;
  }
  if(e.target.dataset?.consignSave){
   e.preventDefault();
   if(state.tab!=='consignment'||!state.staff){toast('Authorized staff only.',true);return;}
   try{await consignmentInventory.submit(e.target)}catch(err){toast(err.message||'Unable to save inventory entry.',true)}
   return;
  }
 if(e.target.dataset?.tmSubmit){
  e.preventDefault();
  if(state.tab!=='tournament'||!state.staff){toast('Authorized staff only.',true);return;}
  try{await tournamentManagement.submit(e.target)}catch(err){toast(err.message||'Tournament could not be saved.',true)}
  return;
 }
 if(e.target.dataset?.ctodoSave){
   e.preventDefault();
   if(state.tab!=='cafeteria-payments'||state.staff?.role!=='admin'){toast('Administrator access required.',true);return;}
   try{await cafeteriaTodo.submit(e.target)}catch(err){toast(err.message||'Could not save task.',true)}
   return;
  }
  if(e.target.dataset?.cpaySave){
   e.preventDefault();
   if(state.tab!=='cafeteria-payments'||state.staff?.role!=='admin'){toast('Administrator access required.',true);return;}
   try{await cafeteriaPayments.submit(e.target)}catch(err){toast(err.message||'Could not record payment.',true)}
   return;
  }
  // Intercept every Cafeteria form before the browser can navigate away.
 // The finance module validates individual actions and rejects unknown ones.
 if(e.target.dataset?.cafeSave){
  e.preventDefault();
  if(!['cafeteria-finances','court-timetable'].includes(state.tab)||!state.staff||
   (state.tab==='court-timetable'&&e.target.dataset.cafeSave!=='schedule-reservation')){toast('Authorized staff only.',true);return;}
  try{await cafeteriaFinances.submit(e.target)}catch(err){toast(err.message||'Unable to save entry.',true)}
  return;
 }
 if(e.target.dataset?.save==='order-add-item' || e.target.dataset?.save==='reem-add-item'){
  e.preventDefault();
  const isReem=e.target.dataset.save==='reem-add-item';
  if(!canUseOrderLists() || state.tab!==(isReem?'reem-items':'order-counter')){
   toast('Authorized staff only.',true);return;
  }
  const fields=new FormData(e.target),name=fields.get('item_name'),category=fields.get('item_category');
  const form=e.target,button=form.querySelector('[type=submit]');
  if(button?.disabled)return;
  if(button)button.disabled=true;
  try{
   const ok=await (isReem?reemItems.reemAddItem(name,category,toast,api):orderCounter.orderAddItem(name,category,toast,api));
   if(ok&&['order-item-form','reem-item-form'].includes(state.modal?.type))closeModal({force:true});
   if(ok&&state.tab===(isReem?'reem-items':'order-counter')&&canUseOrderLists())render();
  }finally{if(button?.isConnected)button.disabled=false;}
  return;
 }
 if(e.target.id==='login-form'){
 e.preventDefault();if(working)return;working=true;const f=new FormData(e.target);const button=e.target.querySelector('[type=submit]');button.disabled=true;button.textContent='Signing in…';
 try{const signedIn=await api.login(f.get('email'),f.get('password'));if(signedIn.twoStep){renderAuth('','two-step');document.querySelector('#two-step-login-form input')?.focus();return;}beginStaffSession();await loadData(true)}catch(err){renderAuth(err.message||'Unable to sign in. Please try again.')}finally{working=false;if(button.isConnected){button.disabled=false;button.innerHTML='Sign In '+icon('arrow');}}return;
 }
 if(e.target.id==='modal-form'){
 e.preventDefault();
 const form=e.target;
 if(form.dataset.save==='quick-debt-payment'){await runQuickDebtSettlement(form);return;}
 if(form.dataset.save==='save-private-freeze'){
  if(working)return;working=true;const button=form.querySelector('[type=submit]');if(button)button.disabled=true;
  try{await saveForm(form);}catch(error){toast(error.message||'Unable to update bundle',true);}finally{working=false;if(button?.isConnected)button.disabled=false;}return;
 }
 if(form.dataset.save==='choose-member'){const sel=new FormData(form).get('member_id');openModal('edit-member',sel);return;}
 if(form.dataset.save==='submit-reset'&&state.modal?.id){const chosen=document.getElementById('reset-member')?.value;if(chosen)state.modal.id=chosen;}
 await runMutation(()=>saveForm(form),mutationSuccessMessage(form),refreshPolicy.accountMutationRefresh(form.dataset.save,state.tab,Boolean(state.modal?.personId)));
 }
});

const LOG_PERIODS=Object.freeze([['24h','24 H'],['7d','1 W'],['month','This Month'],['3m','3 M'],['custom','Custom Date']]);
const logsWorkspace={rows:[],loading:false,error:'',offset:0,search:'',action:'',more:false,request:0,period:'24h',from:'',to:'',customOpen:false};
function resetLogsWorkspace(){Object.assign(logsWorkspace,{rows:[],loading:false,error:'',offset:0,search:'',action:'',more:false,request:logsWorkspace.request+1,period:'24h',from:'',to:'',customOpen:false});}
async function loadLogsWorkspace(){
 if(state.staff?.role!=='admin'||state.tab!=='logs'||logsWorkspace.loading)return;
 const sid=api.getSession()?.user?.id;if(!sid)return;
 const request=++logsWorkspace.request;logsWorkspace.loading=true;logsWorkspace.error='';render();
 try{
  const rows=await api.rpc('list_staff_activity_feed',{p_offset:logsWorkspace.offset,p_action:logsWorkspace.action||null,p_search:logsWorkspace.search||null,p_period:logsWorkspace.period,p_from:logsWorkspace.period==='custom'?logsWorkspace.from:null,p_to:logsWorkspace.period==='custom'?logsWorkspace.to:null});
  if(request!==logsWorkspace.request||api.getSession()?.user?.id!==sid)return;
  logsWorkspace.rows=rows.slice(0,50);logsWorkspace.more=rows.length>50;
 }catch(e){if(request===logsWorkspace.request){logsWorkspace.rows=[];logsWorkspace.more=false;logsWorkspace.error=e.message||'Unable to load logs.';}}
 finally{if(request===logsWorkspace.request){logsWorkspace.loading=false;if(state.tab==='logs'&&api.getSession()?.user?.id===sid)render();}}
}
function logLabel(value){return String(value||'').replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());}
function logsPage(){
 if(state.staff?.role!=='admin')return '<div class="notice">Administrator access required.</div>';
 const w=logsWorkspace, actions={INSERT:'Created',UPDATE:'Updated',DELETE:'Deleted',PASSWORD_CHANGED:'Password changed'};
 const dateFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',day:'numeric',month:'short',year:'numeric'});
 const timeFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Beirut',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const rangeLabel=w.period==='custom'?w.from+' to '+w.to:({'24h':'Last 24 hours','7d':'Last 7 days','month':'This calendar month','3m':'Last 3 months'}[w.period]||'Last 24 hours');
 const periodButtons='<div class="logs-periods" role="group" aria-label="Log date range">'+LOG_PERIODS.map(([key,label])=>btn((key==='custom'?icon('calendar')+' ':'')+label,'logs-period',w.period===key?'btn-primary':'btn-light','data-id="'+key+'" aria-pressed="'+(w.period===key)+'" '+(key==='custom'?'aria-expanded="'+w.customOpen+'" ':'')+(w.loading?'disabled':''))).join('')+'</div>';
 const customForm=w.customOpen?'<div class="logs-custom"><label class="form-field"><span>From (Beirut)</span><input type="date" class="form-input" id="logs-from" value="'+esc(w.from||today())+'" max="'+esc(today())+'"></label><label class="form-field"><span>To (inclusive)</span><input type="date" class="form-input" id="logs-to" value="'+esc(w.to||today())+'" max="'+esc(today())+'"></label>'+btn('Apply dates','logs-custom-apply','btn-primary',w.loading?'disabled':'')+'</div>':'';
 const groups=new Map();
 for(const r of w.rows){const date=new Date(r.happened_at),key=dateFormat.format(date);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
 const areaIcons={'Cafeteria Debts':'wallet','Cafeteria Finances':'coins','Court Payments':'wallet','Court Timetable':'calendar','Private Sessions':'users','Whish':'wallet','Users':'users','Inventory':'package','Tournaments':'activity','Team Members':'users','Other Benefits':'gift','To Do List':'list'};
 const feed=[...groups].map(([date,items])=>'<section class="logs-day"><h3 class="logs-day-heading">'+esc(date)+'</h3><div class="logs-day-card" role="list">'+items.map(r=>'<article class="logs-event" role="listitem"><div class="logs-event-icon" aria-hidden="true">'+icon(areaIcons[r.area]||'list')+'</div><div class="logs-event-content"><div class="logs-event-title">'+esc(r.summary)+'</div>'+(r.detail?'<div class="logs-event-detail">'+esc(r.detail)+'</div>':'')+'<div class="logs-event-meta"><strong>'+esc(r.actor_name)+'</strong><span>'+esc(r.area)+'</span></div></div><time class="logs-event-time" datetime="'+esc(r.happened_at)+'">'+esc(timeFormat.format(new Date(r.happened_at)))+'</time></article>').join('')+'</div></section>').join('');
 const filters='<div class="logs-filters"><label class="form-field"><span>Search activity</span><input id="logs-search" class="form-input" maxlength="100" value="'+esc(w.search)+'" placeholder="Account, payment, customer…"></label><label class="form-field"><span>Action</span><select class="form-input" id="logs-action">'+[['','All actions'],['create','Added / recorded'],['update','Updated'],['remove','Removed / voided'],['close','Closed'],['approve','Approved'],['complete','Completed'],['restore','Restored'],['reopen','Reopened'],['reset','Reset'],['password_changed','Password changed']].map(([v,l])=>'<option value="'+v+'" '+(w.action===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+btn(icon('search')+' Search','logs-search','btn-primary',w.loading?'disabled':'')+'</div>';
 const body=w.loading?'<div class="logs-empty" role="status">Loading activity…</div>':w.error?'<p class="notice" role="alert">'+esc(w.error)+'</p>':!feed?'<div class="logs-empty" role="status">'+icon('list')+'<h3>No activity in this period</h3><p>Try a different date range or search filter.</p></div>':'<div class="logs-feed">'+feed+'</div>';
 return heading('Management & System','Logs','See what each account did, with amounts and activity details. Times are shown in Beirut time.',btn('Refresh','refresh','btn-light'))+
 '<article class="panel logs-panel"><div class="logs-controls">'+periodButtons+customForm+filters+'<div class="logs-range"><span>Showing: <strong>'+esc(rangeLabel)+'</strong> · Beirut time</span>'+(!w.loading&&!w.error?'<span>'+w.rows.length+' activities on this page</span>':'')+'</div></div>'+body+
 '<div class="logs-pagination">'+btn('Previous','logs-prev','btn-light',w.offset===0||w.loading?'disabled':'')+'<span>Page '+(Math.floor(w.offset/50)+1)+'</span>'+btn('Next','logs-next','btn-light',!w.more||w.loading?'disabled':'')+'</div><p class="logs-footnote">Older activity may have limited details or use the current name of a related account. System events without a verified staff identity are labeled accordingly.</p></article>';
}

const clubSettings=clubSettingsModule.createClubSettings({api,storage:localStorage});
// Read once per sign-in, then only when the prices change.
let clubSettingsOwner=null,clubSettingsPending=null;
function loadClubSettings(){
 if(clubSettingsPending)return clubSettingsPending;
 const owner=api.getSession()?.user?.id;
 return clubSettingsPending=clubSettings.load().then(changed=>{clubSettingsOwner=owner;if(changed&&state.staff&&canAutoRender())render();})
  .catch(err=>console.warn('Club settings could not be loaded',err)).finally(()=>{clubSettingsPending=null;});
}
// Read only when an administrator opens them.
let matchpointCourts=null,problemReports=null,lastWorkPage='',exportRunning=false;
function forgetClubTools(){matchpointCourts=null;problemReports=null;lastWorkPage='';}
function showMatchpointCourts(){const box=document.getElementById('matchpoint-courts');if(box)box.innerHTML=clubSetupModule.matchpointCourtsHTML(matchpointCourts,{esc,btn});}
function showProblemReports(){const box=document.getElementById('club-problem-reports');if(box)box.innerHTML=clubHelpModule.reportsHTML(problemReports,problemReports?.length||0,{esc,btn});}
function clubAlertsHTML(){
 if(!state.staff)return '';
 return clubAlertsModule.alertsHTML(clubAlertsModule.clubAlerts(clubSettings.alerts(),{admin:state.staff.role==='admin',timetable:staffPermission('court-timetable_view')}),{esc,btn,storage:localStorage,day:today()});
}
async function clubToolAction(target){
 const sid=api.getSession()?.user?.id,same=()=>api.getSession()?.user?.id===sid;
 switch(target.dataset.action){
  case 'club-alert-hide':clubAlertsModule.hideAlert(localStorage,target.dataset.id,today());render();return;
  case 'club-alert-help':await navigateToTab('settings');if(state.tab==='settings'){pageViews.settings='help';render();focusWorkspaceView();}return;
  case 'matchpoint-courts-load':{const rows=await api.rpc('club_matchpoint_courts');if(same()){matchpointCourts=rows;showMatchpointCourts();}return;}
  case 'problem-reports-load':{const rows=await api.list('problem_reports','solved_at=is.null&order=created_at.desc&limit=50');if(same()){problemReports=rows;showProblemReports();}return;}
  case 'problem-report-solve':await api.rpc('problem_report_solve',{p_id:target.dataset.id});if(same()){problemReports=(problemReports||[]).filter(r=>r.id!==target.dataset.id);showProblemReports();toast('Marked as solved');}return;
  case 'club-export':{
   if(!state.staff?.is_owner||exportRunning)return;
   exportRunning=true;const label=target.textContent;target.disabled=true;
   try{
    const file=await dataExportModule.exportClubData({api,zip:reportExportModule.zipStored,day:today(),active:same,progress:percent=>{target.textContent='Downloading… '+percent+'%';}});
    reportExportModule.downloadReportBlob(file.blob,file.filename);toast(file.records+' records downloaded');
   }finally{exportRunning=false;target.disabled=false;target.textContent=label;}
  }
 }
}
const accountAccess=accountAccessModule.createAccountAccess({api,changed:()=>{if(state.tab==='settings'&&state.staff&&workspaceMode('settings')==='account')render();}});
const usersWorkspace={rows:[],loading:false,error:'',sessionId:null,editing:null};
function resetUsersWorkspace(){Object.assign(usersWorkspace,{rows:[],loading:false,error:'',sessionId:null,editing:null});}
async function loadUsersWorkspace(){
 if(state.staff?.role!=='admin'||!Object.hasOwn(state.staff,'is_owner')||state.tab!=='users'||usersWorkspace.loading)return;
 const id=api.getSession()?.user?.id;if(!id)return;
 usersWorkspace.loading=true;usersWorkspace.error='';usersWorkspace.sessionId=id;
 try{const data=await api.functionCall('staff-user-management',{action:'list'});
 if(api.getSession()?.user?.id===id&&usersWorkspace.sessionId===id)usersWorkspace.rows=data.users||[];
 }catch(e){if(usersWorkspace.sessionId===id)usersWorkspace.error=e.message||'Unable to load staff users.';}
 finally{if(usersWorkspace.sessionId===id){usersWorkspace.loading=false;if(state.tab==='users'&&api.getSession()?.user?.id===id)render();}}
}
// Checkbox dependencies mirror permission checks without querying Supabase.
function staffPermissionDependencies(key){
 const view=key.replace(/_[^_]+$/,'_view');
 return [...(view!==key?[view]:[]),...(key==='reminders_view'?['court-timetable_view']:[]),...[]];
}
function updateStaffPermissionInputs(form){
 for(const input of form.querySelectorAll('input[type="checkbox"]')){
  input.disabled=staffPermissionDependencies(input.name).some(key=>{
   const prerequisite=form.elements.namedItem(key);
   return !prerequisite?.checked||prerequisite.disabled;
  });
  if(input.disabled)input.checked=false;
 }
}
document.addEventListener('change',event=>{
 const form=event.target.closest?.('#staff-permissions-form');
 if(form&&event.target.type==='checkbox')updateStaffPermissionInputs(form);
});
function usersPage(){
 if(state.staff?.role!=='admin')return '<div class="notice">Administrator access required.</div>';
 if(!Object.hasOwn(state.staff,'is_owner'))return heading('Management & System','Users','Account management is not activated yet.')+'<article class="panel settings-box"><p>The Users workspace is installed. It will become available once its secure backend has been configured.</p></article>';
 const rows=usersWorkspace.rows.map(u=>{
  const role=u.is_owner?'Owner':u.role==='admin'?'Administrator':'Staff';
  const allowed=(u.is_owner&&state.staff.is_owner&&u.id===state.staff.id)||(!u.is_owner&&u.id!==state.staff.id&&(u.role==='staff'||state.staff.is_owner));
  return '<tr><td><strong>'+esc(u.display_name||u.email.split('@')[0])+'</strong><br><small>'+esc(u.email)+'</small>'+(u.suspended?'<br><span class="hint">Suspended</span>':'')+'</td><td>'+esc(role)+'</td><td>'+(allowed?'<button type="button" class="btn btn-light" data-staff-user-edit="'+esc(u.id)+'">Edit</button>'+(accountAccessModule.canSuspend(u,state.staff)?' <button type="button" class="btn btn-light" data-staff-user-suspend="'+esc(u.id)+'">'+(u.suspended?'Restore access':'Suspend access')+'</button>':''):'<span class="hint">'+(u.is_owner?'Protected owner':u.id===state.staff.id?'Your account':'Owner only')+'</span>')+'</td></tr>';
 }).join('');
 const selected=usersWorkspace.rows.find(u=>u.id===usersWorkspace.editing);
 const form='<form id="staff-user-form" class="settings-box"><h3>'+(selected?.is_owner?'Edit your Owner account':selected?'Edit staff account':'Create staff account')+'</h3><label class="form-field"><span>Username</span><input class="form-input" name="username" autocomplete="off" required maxlength="64" pattern="[A-Za-z0-9._-]+" value="'+esc(selected?.email.split('@')[0]||'')+'"></label><p class="hint">Login email domain: '+esc(selected?.email.split('@')[1]||'padelon.com')+'</p><label class="form-field"><span>Display name</span><input class="form-input" name="display_name" maxlength="80" required value="'+esc(selected?.display_name||selected?.email.split('@')[0]||'')+'"></label><label class="form-field"><span>'+(selected?'New password (optional)':'Initial password')+'</span><input class="form-input" type="password" name="password" autocomplete="new-password" minlength="12" '+(selected?'':'required')+'></label>'+(selected?.is_owner?'<label class="form-field"><span>Current password (required)</span><input class="form-input" type="password" name="current_password" autocomplete="current-password" required></label><p class="hint">Changing your login or password requires signing in again. To hand over ownership, edit an administrator below.</p>':'')+'<div class="toolbar"><button type="submit" class="btn btn-primary">'+(selected?'Save changes':'Create staff user')+'</button>'+(selected?'<button type="button" class="btn btn-light" data-staff-user-cancel>Cancel</button>':'')+'</div></form>';
 return heading('Management & System','Users','Manage staff logins and display names. The owner account is protected.',btn('Refresh','refresh','btn-light'))+
 '<section class="settings-grid"><article class="panel settings-box"><h3>Staff accounts</h3>'+(usersWorkspace.loading?'<p>Loading users…</p>':'')+(usersWorkspace.error?'<div class="notice" role="alert">'+esc(usersWorkspace.error)+'</div>':'')+'<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Account</th><th>Role</th><th>Actions</th></tr></thead><tbody>'+(rows||'<tr><td colspan="3">No accounts loaded.</td></tr>')+'</tbody></table></div></article><article class="panel">'+form+'</article></section>'+(selected?accountAccessModule.roleControlsHTML(selected,state.staff,{esc,field}):'')+(selected?.role==='staff'?'<article class="panel settings-box"><form id="staff-permissions-form"><h3>Page permissions</h3><p>Manage access for '+esc(selected.display_name||selected.email)+'. Data restrictions are enforced by Supabase; overview, reports, activity and settings are presentation controls.</p><div class="data-table-wrap"><table class="data-table"><thead><tr><th>Workspace</th><th>Allowed actions</th></tr></thead><tbody>'+Object.entries(STAFF_PAGE_PERMISSIONS).map(([page,actions])=>'<tr><td><strong>'+esc(STAFF_PERMISSION_LABELS[page]||page)+'</strong></td><td><div class="toolbar" style="flex-wrap:wrap">'+actions.map(action=>{const key=page+'_'+action;const explicit=key==='reminders_view'||key==='private-clients_freeze';const disabled=staffPermissionDependencies(key).some(dep=>selected.page_permissions?.[dep]===false);const enabled=!disabled&&(explicit?selected.page_permissions?.[key]===true:selected.page_permissions?.[key]!==false);return '<label class="form-field" style="display:inline-flex;align-items:center;gap:6px;min-width:90px"><span><input type="checkbox" name="'+esc(key)+'" '+(enabled?'checked':'')+(disabled?' disabled':'')+'> '+esc(key==='reminders_view'?'Access / send / mark sent':STAFF_ACTION_LABELS[action])+'</span></label>';}).join('')+'</div></td></tr>').join('')+'<tr><td><strong>Users and Logs</strong></td><td>Administrator / Owner only</td></tr><tr><td><strong>Cafeteria Payments &amp; To Do</strong></td><td>Administrator / Owner only</td></tr></tbody></table></div><p class="hint">Unchecking View disables all actions for that page. WhatsApp Reminders requires Court Timetable access. Clearing expired bundle credit is restricted to administrators. Reminders and bundle freezing are off until explicitly granted. Shared transactions may require permissions in more than one workspace. Court occupancy requires Reports, Court Timetable and Cafeteria Finances view access. Complete reports and overview totals require their underlying data. Export controls are local to the app.</p><button type="submit" class="btn btn-primary">Save permissions</button></form></article>':'<article class="panel settings-box"><h3>Page permissions</h3><p>Select a regular staff account to customize its access. Owner and administrator privileges remain protected.</p></article>');
}
// Sign-in help, My account and Owner role controls.
document.addEventListener('click',async e=>{
 const auth=e.target.closest?.('[data-auth-view]');
 if(auth&&!state.staff){api.cancelTwoStepLogin();renderAuth('',auth.dataset.authView);return;}
 const button=e.target.closest?.('[data-staff-role-action]');
 if(!button||button.disabled||state.tab!=='users')return;
 const target=usersWorkspace.rows.find(u=>u.id===button.dataset.id),action=button.dataset.staffRoleAction,sid=api.getSession()?.user?.id;
 if(!target)return;
 const name=target.display_name||target.email;
 const [question,payload,done]={
  'make-admin':['Make '+name+' an administrator? They will see and change everything except the Owner account.',{action:'role',role:'admin'},name+' is now an administrator'],
  'make-staff':['Remove administrator access from '+name+'? Check their page permissions next.',{action:'role',role:'staff'},name+' is now staff'],
  'remove-two-step':['Remove two-step login from '+name+'? They will sign in with their password only.',{action:'remove_two_step'},'Two-step login removed']
 }[action]||[];
 if(!payload||!window.confirm(question))return;
 button.disabled=true;
 try{await api.functionCall('staff-user-management',{...payload,id:target.id});if(api.getSession()?.user?.id!==sid)return;toast(done);await loadUsersWorkspace();}
 catch(err){if(api.getSession()?.user?.id===sid)toast(err.message||'Account update failed',true);}
 finally{if(button.isConnected)button.disabled=false;}
});
const ACCOUNT_FORMS=new Set(['two-step-login-form','recover-form','own-password-form','recovery-code-form','two-step-confirm-form','transfer-owner-form','club-prices-form','club-setup-form','matchpoint-courts-form','problem-report-form']);
document.addEventListener('submit',async e=>{
 const form=e.target;if(!ACCOUNT_FORMS.has(form.id))return;
 e.preventDefault();
 const button=form.querySelector('[type=submit]');if(button.disabled)return;
 const data=Object.fromEntries(new FormData(form)),sid=api.getSession()?.user?.id;
 button.disabled=true;
 try{
  switch(form.id){
   case 'two-step-login-form':await api.finishTwoStepLogin(accountAccessModule.twoStepCode(data.code));beginStaffSession();await loadData(true);break;
   case 'recover-form':{
    const result=await api.recoverAccount({email:data.email,code:accountAccessModule.recoveryCode(data.code),password:accountAccessModule.newPassword(data.password,data.password_again)});
    renderAuth();toast(result.two_step_removed?'Password changed. Sign in, then create a new recovery code.':'Password changed, but two-step login is still on. Ask the Owner to remove it.',!result.two_step_removed);break;
   }
   case 'own-password-form':
    await api.functionCall('staff-user-management',{action:'own_password',current_password:data.current_password,password:accountAccessModule.newPassword(data.password,data.password_again)});
    if(api.getSession()?.user?.id!==sid)return;
    await handleAction({dataset:{action:'signout'}});toast('Password changed. Sign in with the new password.');break;
   case 'club-prices-form':await clubSettings.savePrices(data);if(api.getSession()?.user?.id!==sid)return;render();toast('Prices saved');break;
   case 'club-setup-form':await clubSettings.saveSetup(clubSetupModule.setupPayload(data));if(api.getSession()?.user?.id!==sid)return;render();toast('Club setup saved');break;
   case 'matchpoint-courts-form':{
    const saved=await api.rpc('club_matchpoint_courts_save',{p_courts:clubSetupModule.matchpointCourtsPayload(new FormData(form)),p_expected:matchpointCourts});
    if(api.getSession()?.user?.id!==sid)return;
    matchpointCourts=saved;showMatchpointCourts();toast('Court names saved. The next MatchPoint update uses them.');break;
   }
   case 'problem-report-form':
    // The same id is sent again after a lost connection, so a retry cannot report twice.
    form.dataset.id||=crypto.randomUUID();
    await api.rpc('problem_report_send',{p_id:form.dataset.id,p_message:data.message,p_page:lastWorkPage,p_device:clubHelpModule.deviceText(navigator,window.screen)});
    if(api.getSession()?.user?.id!==sid)return;
    delete form.dataset.id;form.reset();toast('Report sent. Thank you.');break;
   case 'recovery-code-form':await accountAccess.createCode(data.current_password);break;
   // Sign in again so every open connection uses the stronger session.
   case 'two-step-confirm-form':await accountAccess.confirmTwoStep(data.code);await handleAction({dataset:{action:'signout'}});toast('Two-step login is on. Sign in with your password, then your code.');break;
   case 'transfer-owner-form':{
    const target=usersWorkspace.rows.find(u=>u.id===form.dataset.id);if(!target)return;
    if(!window.confirm('Make '+(target.display_name||target.email)+' the Owner? You cannot undo this yourself.'))return;
    await api.functionCall('staff-user-management',{action:'transfer_ownership',id:target.id,current_password:data.current_password});
    if(api.getSession()?.user?.id!==sid)return;
    usersWorkspace.editing=null;await loadData();await loadUsersWorkspace();toast('Ownership handed over');break;
   }
  }
 }catch(err){toast(err.message||'Account update failed',true);}
 finally{if(button.isConnected)button.disabled=false;}
});
document.addEventListener('click',async e=>{
 const edit=e.target.closest('[data-staff-user-edit]'),cancel=e.target.closest('[data-staff-user-cancel]'),suspend=e.target.closest('[data-staff-user-suspend]');
 if(suspend&&state.tab==='users'&&state.staff?.role==='admin'){
  const u=usersWorkspace.rows.find(row=>row.id===suspend.dataset.staffUserSuspend);if(!accountAccessModule.canSuspend(u,state.staff)||suspend.disabled)return;
  const next=!u.suspended;if(!window.confirm((next?'Suspend access for ':'Restore access for ')+(u.display_name||u.email)+'?'))return;
  suspend.disabled=true;const sid=api.getSession()?.user?.id;
  try{await api.functionCall('staff-user-management',{action:'suspend',id:u.id,suspended:next});if(api.getSession()?.user?.id!==sid)return;toast(next?'Access suspended':'Access restored');await loadUsersWorkspace();}catch(err){if(api.getSession()?.user?.id===sid)toast(err.message||'Account status update failed',true);}finally{if(suspend.isConnected)suspend.disabled=false;}return;
 }
 if(state.tab!=='users'||state.staff?.role!=='admin'||(!edit&&!cancel))return;
 usersWorkspace.editing=edit?edit.dataset.staffUserEdit:null;render();
});
document.addEventListener('submit',async e=>{
 if(e.target.id==='staff-permissions-form'){
  e.preventDefault();if(state.tab!=='users'||state.staff?.role!=='admin')return;
  const f=e.target,u=usersWorkspace.rows.find(row=>row.id===usersWorkspace.editing);if(!u||u.role!=='staff'||u.is_owner)return;
  const b=f.querySelector('[type=submit]');if(b.disabled)return;b.disabled=true;
  const data=new FormData(f),permissions=Object.fromEntries(Object.entries(STAFF_PAGE_PERMISSIONS).flatMap(([page,actions])=>actions.map(action=>[page+'_'+action,data.has(page+'_view')&&data.has(page+'_'+action)])));
  permissions.reminders_view=permissions.reminders_view&&permissions['court-timetable_view'];
  try{await api.functionCall('staff-user-management',{action:'permissions',id:u.id,permissions});toast('Staff permissions saved');await loadUsersWorkspace();}catch(err){toast(err.message||'Could not save permissions',true);}finally{if(b.isConnected)b.disabled=false;}return;
 }
 if(e.target.id!=='staff-user-form')return;
 e.preventDefault();if(state.staff?.role!=='admin'||state.tab!=='users')return;
 const f=e.target,button=f.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
 const sessionId=api.getSession()?.user?.id, data=new FormData(f), id=usersWorkspace.editing;
 try{
  const result=await api.functionCall('staff-user-management',{action:id?'update':'create',id,username:data.get('username'),display_name:data.get('display_name'),password:data.get('password'),current_password:data.get('current_password')});
  if(api.getSession()?.user?.id!==sessionId)return;
  usersWorkspace.editing=null;f.reset();if(result?.reauthenticate){await handleAction({dataset:{action:'signout'}});renderAuth('Account updated. Sign in with your updated credentials.');return;}if(id===state.staff.id)await loadData();toast(id?'Account updated':'Staff account created');
  await loadUsersWorkspace();
 }catch(err){if(api.getSession()?.user?.id===sessionId)toast(err.message||'Account operation failed',true);}
 finally{if(button.isConnected)button.disabled=false;}
});


document.addEventListener('input',e=>{
 if(e.isTrusted&&e.target.closest('#modal-form'))formMotion.mark(state.modal);
 beginResultInteraction(e);
 if(e.target.id==='other-search'&&state.tab==='other'){
  const caret=e.target.selectionStart;
  state.otherSearch=e.target.value;
  render();
  const input=document.getElementById('other-search');
  input?.focus({preventScroll:true});
  if(caret!==null)input?.setSelectionRange(caret,caret);
  return;
 }
  if(['pos-scan','pos-quick-filter','pos-received-usd','pos-received-lbp','pos-whish','pos-tab-name'].includes(e.target.id)&&state.tab==='cafeteria-finances'&&state.staff){
   const id=e.target.id,caret=e.target.selectionStart;
   cafeteriaPos.setField({'pos-scan':'search','pos-quick-filter':'quick-filter','pos-received-usd':'received-usd','pos-received-lbp':'received-lbp','pos-whish':'whish','pos-tab-name':'tab-name'}[id],e.target.value);
   // The two search boxes are drawn once typing pauses, so they still have the cursor.
   if(!['pos-scan','pos-quick-filter'].includes(id))focusPosField(id,caret);
   return;
  }
  if(state.modal?.type==='product-form'&&e.target.form?.dataset.productsSave==='product')cafeteriaProducts.typed(e.target.form);
  if(e.target.id==='products-cost'&&state.tab==='cafeteria-products'&&state.staff){cafeteriaProducts.costTyped(e.target);return;}
  if(e.target.id==='products-search'&&state.tab==='cafeteria-products'&&state.staff){
   const cursor=e.target.selectionStart;
   cafeteriaProducts.setSearch(e.target.value);
   render();
   const field=document.getElementById('products-search');
   field?.focus();if(cursor!==null)field?.setSelectionRange(cursor,cursor);
   return;
  }
  if(e.target.id==='consign-search'&&state.tab==='consignment'&&state.staff){
   const cursor=e.target.selectionStart;
   consignmentInventory.setSearch(e.target.value);
   render();
   const field=document.getElementById('consign-search');
   field?.focus();if(cursor!==null)field?.setSelectionRange(cursor,cursor);
   return;
  }
  if(e.target.id==='cpay-search'&&state.tab==='cafeteria-payments'&&state.staff?.role==='admin'){
   const cursor=e.target.selectionStart;
   cafeteriaPayments.setSearch(e.target.value);
   render();
   const field=document.getElementById('cpay-search');field?.focus();if(cursor!==null)field?.setSelectionRange(cursor,cursor);
   return;
  }
 if(['cafeteria-finances','court-timetable'].includes(state.tab)&&cafeteriaFinances.schedulerPreviewEnd(e.target,e.type))return;
 if(state.tab==='cafeteria-finances'&&cafeteriaFinances.courtPricePreview(e.target))return;
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-list-search'){
  const caret=e.target.selectionStart;
  try{tournamentManagement.searchList(e.target)}catch(err){toast(err.message||'Unable to search tournaments.',true)}
  const field=document.getElementById('tm-list-search');
  field?.focus();if(caret!==null)field?.setSelectionRange(caret,caret);
  return;
 }
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-participant-search'){
  const caret=e.target.selectionStart;
  try{tournamentManagement.searchParticipants(e.target)}catch(err){toast(err.message||'Unable to search participants.',true)}
  const field=document.getElementById('tm-participant-search');
  field?.focus();if(caret!==null)field?.setSelectionRange(caret,caret);
  return;
 }
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-payment-search'){
  tournamentManagement.searchPayments(e.target);return;
 }
 if(e.target.dataset?.reemInput && state.tab==='reem-items' && canUseOrderLists()){
  reemItems.reemInput(e.target);
  return;
 }
 if(e.target.dataset?.orderInput && state.tab==='order-counter' && canUseOrderLists()){
  orderCounter.orderInput(e.target);
  return;
 }
 if(state.tab==='settings'&&state.staff?.role==='admin'&&reminderEditor&&/^reminder-template-(en|ar|private|debt_en|debt_ar|bundle_en|bundle_ar)$/.test(e.target.name||'')){
  reminderEditor.draft={...(reminderEditor.draft||reminderEditor.templates),[e.target.name.slice('reminder-template-'.length)]:e.target.value};return;
 }
 if(e.target.id==='command-input'){searchCursor=-1;commandBox?.input(e.target.value);return;}
 if(e.target.id==='global-search-input'){
  state.globalSearchQuery=e.target.value;searchCursor=-1;
  queueHistoricalSearch();return;
 }
 if(e.target.name==='client_code'&&e.target.closest('form[data-save="save-private-client"]'))validatePrivateClientIdInput();
 const id=e.target.id;if(id==='team-search'||id==='activity-search'||id==='private-client-search'||id==='debt-search'){
  const caret=e.target.selectionStart;const value=e.target.value;
  if(id==='team-search')state.teamSearch=value;else if(id==='activity-search')state.activitySearch=value;else if(id==='private-client-search')state.privateSearch=value;else state.debtSearch=value;
  render();const input=document.getElementById(id);input?.focus();input?.setSelectionRange(caret,caret);
 }
});
function updateOtherGamePreview(){
 const form=document.getElementById('modal-form');
 if(!form||form.dataset.save!=='save-other')return;
 const player=state.special.find(p=>p.id===state.modal?.id);
 if(player?.status!=='one_free_per_week')return;
 const date=form.querySelector('[name="played_on"]')?.value||today();
 const info=getWeeklyFreeGameStatus(player,date,state.specialGames);
 const free=form.querySelector('#other-free-game');
 const paid=form.querySelector('input[name="game_type"][value="paid"]');
 const note=form.querySelector('#other-weekly-benefit-preview');
 if(free){free.disabled=!info.available;if(!info.available&&free.checked&&paid)paid.checked=true;}
 if(note)note.textContent=info.available?`One free game is available for ${weekLabel(date)}.`:`The free game for ${weekLabel(date)} has already been used. Choose Paid game.`;
}
function updateQuickPreview(){
 const form=document.getElementById('modal-form');
 if(!form||form.dataset.save!=='save-quick')return;
 const seats=Array.from(form.querySelectorAll('.quick-seat')).map(el=>el.value);
 const hint=document.getElementById('quick-benefit-preview');
 const button=form.querySelector('#save-button');
 if(!hint||!button)return;
 if(seats.some(v=>!v)){hint.textContent='Choose all four participants to calculate benefits.';button.disabled=true;return}
 const ids=seats.filter(v=>v!=='non-team');
 if(ids.length===0 || new Set(ids).size!==ids.length){
   hint.textContent=ids.length===0?'Select at least one team member.':'The same team member cannot occupy two spots.';
   button.disabled=true;return;
 }
 const other=4-ids.length;
 const type=other>=2?'Free':'Half-price';
 const nazih=ids.some(id=>state.members.find(m=>m.id===id)?.unlimited);
 hint.textContent=`${ids.length} team + ${other} non-team · ${type} for standard team members${nazih?' · Nazih plays free':''}. Each standard member uses one weekly benefit.`;
 const gameDate=form.querySelector('[name="played_on"]')?.value||today();
 const exhausted=ids.filter(id=>{const m=state.members.find(x=>x.id===id);return m&&!m.unlimited&&status(m,gameDate).remain===0});
 if(exhausted.length){hint.textContent+=' · Warning: a member has no remaining benefits.';button.disabled=true}
 else button.disabled=false;
}
// A native details element preserves its open state across full-page rerenders.
document.addEventListener('toggle',e=>{
 if(!e.target?.isConnected)return;
 if(explicitDisclosures.has(e.target)){
  explicitDisclosures.delete(e.target);
  const frames=formMotionModule.disclosureFrames(e.target.open,!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&!autoRefreshRunning);
  if(frames)for(const node of [...e.target.children].filter(node=>node.tagName!=='SUMMARY').slice(0,4))playMotion(node,frames,220);
 }
 if(state.tab==='private-clients'&&e.target.dataset?.privateClientNotes!==undefined)
  state.privateNotesOpen=e.target.open;
 if(state.tab==='tournament'&&e.target.dataset?.tmMemberNote)
  tournamentManagement.rememberNote(e.target.dataset.tmMemberNote,e.target.open);
 if(state.tab!=='cafeteria-finances')return;
 if(e.target.dataset.cafeFold)
  cafeteriaFinances.rememberFold(e.target.dataset.cafeFold,e.target.open);
 if(e.target.dataset.cafeNote)
  cafeteriaFinances.rememberNote(e.target.dataset.cafeNote,e.target.open);
},true);
document.addEventListener('change',e=>{
 if(e.isTrusted&&e.target.closest('#modal-form'))formMotion.mark(state.modal);
 beginResultInteraction(e);
 if(state.tab==='other'&&e.target.id==='other-filter'){
  state.otherFilter=e.target.value;render();return;
 }
 if(state.tab==='other'&&e.target.id==='other-sort'){
  state.otherSort=e.target.value;render();return;
 }
 if(e.target.name==='status'&&e.target.closest('form[data-save="save-settlement"]')){
  const form=e.target.closest('form'),unpaid=e.target.value!=='paid';
  form.querySelector('#settlement-unpaid-warning').hidden=!unpaid;
  form.querySelector('#save-button').textContent=unpaid?'Save as Unpaid':'Save Settlement';
  return;
 }
 if(e.target.name==='status'&&e.target.closest('form[data-save="save-other-player"]')){
  const form=e.target.closest('form'),rule=e.target.value;
  const counter=form?.querySelector('#other-counter-fields');
  const threshold=form?.querySelector('#other-threshold-fields');
  if(counter)counter.hidden=!['counting','alternating_free_paid','next_free'].includes(rule);
  if(threshold)threshold.hidden=!['counting','next_free'].includes(rule);
  const counterLabel=counter?.querySelector('.form-field>span');
  if(counterLabel)counterLabel.textContent=rule==='alternating_free_paid'?'Games recorded in cycle':'Paid games already counted';
  return;
 }
 if(['cafeteria-finances','court-timetable'].includes(state.tab)&&cafeteriaFinances.schedulerPreviewEnd(e.target,e.type))return;
 if(state.tab==='cafeteria-finances'&&cafeteriaFinances.courtPricePreview(e.target))return;
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-list-status'){
  try{tournamentManagement.searchList(e.target)}catch(err){toast(err.message||'Unable to filter tournaments.',true)}
  return;
 }
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-participant-filter'){
  try{tournamentManagement.searchParticipants(e.target)}catch(err){toast(err.message||'Unable to filter participants.',true)}
  return;
 }
 if(state.tab==='tournament'&&state.staff&&e.target.id==='tm-payment-status'){
  try{tournamentManagement.searchPayments(e.target)}catch(err){toast(err.message||'Unable to filter participant payments.',true)}
  return;
 }
 if(state.tab==='tournament'&&['tm-team-count','tm-new-format','tm-fee-mode','tm-existing-team-count','tm-archive-saved','tm-seed-stage','tm-seed-slot','tm-seed-side','tm-seed-team'].includes(e.target.id)){
  try{tournamentManagement.change(e.target)}catch(err){toast(err.message||'Unable to update tournament.',true)}
  return;
 }
 if((e.target.id==='cafe-finance-date'||e.target.id==='cafe-schedule-date'||e.target.id==='cafe-quick-category'||e.target.id==='cafe-whish-actual'||e.target.dataset?.cafeMarker||e.target.dataset?.cafeReservationMarker||e.target.dataset?.cafePrivateCash!==undefined)&&
 (state.tab==='cafeteria-finances'||(state.tab==='court-timetable'&&e.target.id==='cafe-schedule-date'))){
  void cafeteriaFinances.change(e.target).catch(err=>toast(err.message||'Could not update finances.',true));return;
 }
 if(e.target.dataset?.reemInput==='category' && state.tab==='reem-items' && canUseOrderLists()){void reemItems.reemSaveCategory(e.target,toast,api).then(moved=>{if(moved&&state.tab==='reem-items')render();});return;}
 if(e.target.dataset?.reemInput==='quantity' && state.tab==='reem-items' && canUseOrderLists()){reemItems.commitReemQuantity(e.target);return;}
 if(e.target.dataset?.orderInput==='category' && state.tab==='order-counter' && canUseOrderLists()){void orderCounter.orderSaveCategory(e.target,toast,api).then(moved=>{if(moved&&state.tab==='order-counter')render();});return;}
 if(e.target.dataset?.orderInput==='quantity' && state.tab==='order-counter' && canUseOrderLists()){orderCounter.commitOrderQuantity(e.target);return;}
 if(state.tab==='cafeteria-finances'&&state.staff&&e.target.dataset?.posQty){cafeteriaPos.setQty(e.target.dataset.posQty,e.target.value);return;}
 if(state.tab==='cafeteria-finances'&&state.staff&&e.target.id==='pos-debt-person'){cafeteriaPos.setField('debt-person',e.target.value);return;}
 if(state.tab==='cafeteria-finances'&&state.staff&&e.target.id==='pos-scanner-mode'){cafeteriaPos.setField('scanner',e.target.checked);if(e.target.checked)focusPosField('pos-scan');return;}
 if(e.target.id==='products-show-archived'&&state.tab==='cafeteria-products'&&state.staff){cafeteriaProducts.setShowArchived(e.target.checked);return;}
 if(e.target.id==='consign-category'&&state.tab==='consignment'&&state.staff){consignmentInventory.setCategory(e.target.value);return;}
  if(e.target.id==='consign-filter'&&state.tab==='consignment'&&state.staff){consignmentInventory.setFilter(e.target.value);return;}
  if(e.target.id==='ctodo-filter'&&state.tab==='cafeteria-payments'&&state.staff?.role==='admin'){cafeteriaTodo.setFilter(e.target.value);return;}
  if(e.target.id==='cpay-filter'&&state.tab==='cafeteria-payments'&&state.staff?.role==='admin'){cafeteriaPayments.setFilter(e.target.value);return;}
  if(e.target.id==='settings-private-account'){state.settingsPrivateAccountId=e.target.value;render();return}
 if(e.target.id==='settings-cafeteria-account'){state.settingsCafeteriaAccountId=e.target.value;render();return}

 if(state.tab==='court-heatmap'&&['heatmap-kind','heatmap-year','heatmap-index','heatmap-court'].includes(e.target.id)){
  courtHeatmap.change(e.target.id.slice('heatmap-'.length),e.target.value);return;
 }
 if(state.tab==='top-days'&&['top-days-kind','top-days-year','top-days-index'].includes(e.target.id)){
  topDays.change(e.target.id.slice('top-days-'.length),e.target.value);return;
 }
 if(state.tab==='reports'&&courtOccupancy.snapshot()&&['occupancy-from','occupancy-to','occupancy-sport'].includes(e.target.id)){
  courtOccupancy.change(e.target.id.slice('occupancy-'.length),e.target.value);return;
 }
 if(e.target.id==='report-primary-period'&&state.tab==='reports'){
  let value=e.target.value;const valid=state.reportMode==='month'?/^\d{4}-\d{2}$/.test(value):/^\d{4}-\d{2}-\d{2}$/.test(value);
  if(valid&&state.reportMode==='week')value=weekStart(value);
  const maximum=state.reportMode==='day'?today():state.reportMode==='week'?weekStart(today()):monthKey(today());
  if(!valid||value>maximum){toast('Choose a valid past or current period.',true);render();return;}
  setReportPeriodValue(false,value);ensureDifferentComparison();void loadReport();return;
 }
 if(e.target.id==='report-compare-period'&&state.tab==='reports'&&state.reportCompare){
  let value=e.target.value;
  const valid=state.reportMode==='month'?/^\d{4}-\d{2}$/.test(value):/^\d{4}-\d{2}-\d{2}$/.test(value);
  if(valid&&state.reportMode==='week')value=weekStart(value);
  const maximum=state.reportMode==='day'?today():state.reportMode==='week'?weekStart(today()):monthKey(today());
  if(!valid||value>maximum){toast('Choose a valid past or current comparison period.',true);render();return}
  if(value===reportPeriodValue(false)){toast('Choose a different period to compare.',true);render();return}
  setReportPeriodValue(true,value);void loadReport();return;
 }

 if(e.target.id==='private-client-filter'){state.privateListFilter=['owing','credit'].includes(e.target.value)?e.target.value:'all';render();return}
 if(e.target.id==='private-client-sort'){state.privateSort=['id','balance-asc','balance-desc'].includes(e.target.value)?e.target.value:'name';render();return}
 if(e.target.id==='debt-day-date'){
  const value=e.target.value;
  if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&value<=today())state.debtDay=value;
  render();return;
 }
 if(e.target.id==='private-history-client'){
  state.privateHistoryClient=e.target.value;render();return;
 }
 if(e.target.id==='private-history-month'){
  const value=e.target.value;
  if(/^\d{4}-\d{2}$/.test(value)&&value<=monthKey(today()))state.privateDay=privateDateInMonth(value,state.privateDay.slice(-2));
  render();return;
 }
 if(e.target.id==='private-day-date'){
  const value=e.target.value;
  if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&value<=today())state.privateDay=value;
  render();return;
 }
if(e.target.id==='debt-filter'){state.debtFilter=e.target.value;render()}if(e.target.id==='private-show-archived'){state.privateShowArchived=e.target.checked;render()}if(e.target.classList?.contains('quick-seat')||(e.target.name==='played_on'&&state.modal?.type==='quick-team'))updateQuickPreview();if(e.target.name==='played_on'&&state.modal?.type==='other-game')updateOtherGamePreview();if(e.target.id==='team-sort'){state.teamSort=e.target.value;render()}if(e.target.id==='team-filter'){state.teamFilter=e.target.value;render()}if(e.target.id==='team-category'){state.teamCategoryFilter=e.target.value;render()}});
// Sell tab payment keys: F9 cash, F8 Whish, F7 family debt. One press saves the sale.
const POS_PAYMENT_KEYS=Object.freeze({F9:'cash',F8:'whish',F7:'family'});
document.addEventListener('keydown',e=>{
 const kind=POS_PAYMENT_KEYS[e.key];
 if(!kind||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||state.tab!=='cafeteria-finances'||!state.staff||state.modal||state.globalSearchOpen||mobileMenuOpen)return;
 if(!document.querySelector('.pos-layout,.pos-next'))return;
 e.preventDefault();
 if(e.repeat)return;
 // A quantity still being typed counts, as it does when Complete sale is clicked.
 const qty=document.activeElement;
 if(qty?.dataset?.posQty)cafeteriaPos.setQty(qty.dataset.posQty,qty.value);
 void handleAction({dataset:{action:'pos-quick-pay',kind},closest:()=>null}).catch(err=>toast(err.message||'Could not save the sale.',true));
});
document.addEventListener('keydown',e=>{
 // A barcode scanner types the code and presses Enter: add the barcode instead of saving the form.
 // Scanner Enter on the Sell tab adds the item and keeps the box ready for the next one.
 if(e.key==='Enter'&&e.target.id==='pos-scan'&&state.tab==='cafeteria-finances'){
  e.preventDefault();
  const value=e.target.value;
  try{cafeteriaPos.scan(value)}catch(err){toast(err.message,true)}
  // The typed code was never drawn, so an unchanged page would leave it in the box.
  const box=document.getElementById('pos-scan'),search=cafeteriaPos.getState()?.search??'';
  if(box&&box.value!==search)box.value=search;
  focusPosField('pos-scan');
  return;
 }
 if(e.key==='Enter'&&e.target.id==='products-barcode-input'&&state.tab==='cafeteria-products'){
  e.preventDefault();
  try{cafeteriaProducts.addBarcodeFrom(e.target)}catch(err){toast(err.message,true)}
  return;
 }
 if(e.key==='Tab'){
  const overlay=activeNavigationOverlay();
  if(overlay){
   const tabStops=overlayTabStops(overlay);
   const edge=e.shiftKey?tabStops.at(-1):tabStops[0];
   const boundary=e.shiftKey?tabStops[0]:tabStops.at(-1);
   if(document.activeElement===boundary||!tabStops.includes(document.activeElement)){
    e.preventDefault();
    edge?.focus();
   }
  }
 }
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='j'&&state.staff?.role==='admin'&&api.getSession()?.access_token){
  e.preventDefault();
  if(!state.modal&&!commandOpen)void handleAction({dataset:{action:'command-open'}}).catch(err=>toast(err.message,true));
  return;
 }
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
  e.preventDefault();
  if(state.modal)return;
  if(api.getSession()?.access_token){
   if(mobileMenuOpen)setMobileMenuOpen(false,{restoreFocus:false});
   if(!state.globalSearchOpen)void handleAction({dataset:{action:'global-search-open'}}).catch(err=>toast(err.message,true));
   else document.getElementById('global-search-input')?.focus();
  }
  return;
 }
 if(state.globalSearchOpen&&['ArrowDown','ArrowUp','Enter'].includes(e.key)&&['global-search-input','command-input'].includes(document.activeElement?.id)){
  const rows=[...app.querySelectorAll('.global-search-result')];
  if(rows.length){e.preventDefault();
   if(e.key==='Enter'){rows[Math.max(0,searchCursor)]?.click();return;}
   searchCursor=searchCursor<0?(e.key==='ArrowDown'?0:rows.length-1):(searchCursor+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;
   rows.forEach((row,i)=>row.classList.toggle('search-selected',i===searchCursor));rows[searchCursor]?.scrollIntoView({block:'nearest'});return;
  }
 }
 if(e.key==='Escape'&&mobileMenuOpen){setMobileMenuOpen(false);return;}
 if(e.key==='Escape'&&state.globalSearchOpen){closeGlobalSearch();return;}
 if(e.key==='Escape'&&state.modal)closeModal();
});
async function start(){if(!api.configured){renderAuth();return}if(api.getSession()?.access_token){if(idleExpired()){await autoSignOut();return}await loadData()}else renderAuth();}
start();
// Refresh on database changes or when staff return to the app, never on a polling schedule.
let allDataRefreshBusy=false;
let refreshPaintPending=false;
async function refreshHistoricalWeekInBackground(){
 const current=weekStart(today()),week=state.historyWeek;
 if(week===current)return;
 const request=++historySeq;
 try{
  const data=await fetchPeriod(week,addDays(week,6));
  if(request===historySeq&&week===state.historyWeek&&api.getSession()?.access_token)
   state.historyData=data;
 }catch(err){
  console.warn('Historical team data refresh failed',err);
 }
}
async function refreshStaffData(tables=null){
 if(!api.configured||!api.getSession()?.access_token||!state.staff||
  idleLogoutStarted||idleExpired()||state.modal||working||state.loading||
  !staffSyncIsActive()||allDataRefreshBusy)return false;
 allDataRefreshBusy=true;autoRefreshRunning=true;
 try{
  if(tables?.some(t=>t==='private_coaches'||t==='matchmakers'))cafeteriaFinances.forgetPeople();
  if(!tables?.length||tables.includes('club_settings'))void loadClubSettings();
  // Run the shared tables and each independent page feed concurrently.
  // listAll's in-flight coalescer merges overlapping reads of the same table.
  // Keep each page feed up to date after a change while staff are active.
  // A failing feed must not prevent other pages from refreshing.
  const feeds=[
   ['Court Timetable',()=>state.tab==='court-timetable'?cafeteriaFinances.schedulerLoad(true):undefined],
   ['Shared data',()=>loadData(false,{background:true,tables})],
   ['Cafeteria Finances / Overview agenda',()=>state.tab==='dashboard'?dashboardAgendaStore.load():Promise.all([cafeteriaFinances.load(true,true),refreshPolicy.shiftNeedsRefresh(tables)?shiftHandover.load(cafeteriaFinances.getDate(),true):null])],
    ['Cafeteria Payments',()=>state.staff?.role==='admin'?Promise.all([cafeteriaPayments.load(true),cafeteriaTodo.load(true)]):undefined],
   ['Tournament Management',()=>tournamentManagement.load(true,true)],
   ['Private Sessions',()=>loadPrivateClients({background:true,tables})],
   ['Cafeteria Debts',()=>loadDebtData({background:true,tables})],
    ['Consignment Inventory',()=>consignmentInventory.load(true)],
   ['Overview financial totals',()=>completeDashboardAccess()?clubInsights.loadOverview(true):undefined],
   ['Reports and report financial totals',()=>loadReport({background:true})],
   ['Historical Team Members',refreshHistoricalWeekInBackground],
   ['Order Counter',()=>orderCounter.load(state.staff?.id||state.staff?.email,api)],
   ["Reem's Items List",()=>reemItems.load(state.staff?.id||state.staff?.email,api)],
   ['Cafeteria debt reminders',()=>loadDebtReminders({background:true,tables})]
  ];
  const openTab=state.tab;
  if(refreshPolicy.matchpointStatusOnly(tables)){
   if(['court-timetable','cafeteria-finances'].includes(openTab)){
    const changed=await cafeteriaFinances.refreshMatchpointStatus();
    if(state.tab===openTab&&canAutoRender()){
     // A changed conflict list or activation mode needs the full controls;
     // routine timestamps keep the mounted grid and current scroll intact.
     if(changed)autoRefreshRunning=false;
     try{render();}finally{autoRefreshRunning=true;}
    }else if(changed)refreshPaintPending=true;
   }
   return true;
  }
  const selected=refreshPolicy.staffRefreshFeedIndexes(openTab,tables,false).filter(index=>
   (index!==2||openTab!=='dashboard'||refreshPolicy.agendaNeedsRefresh(tables))&&
   (index!==1||initialSharedDataReady||refreshPolicy.needsSharedData(openTab)||!tables||tables.includes('staff_profiles')));
  // Historical cache invalidation is handled by the API on mutations and realtime events.
  if(!selected.length)return true;
  const requests=selected.map(index=>Promise.resolve().then(feeds[index][1]));
  const visibleRequests=requests.filter((_,i)=>selected[i]!==1);
  if(visibleRequests.length&&selected.includes(1))void Promise.allSettled(visibleRequests).then(()=>{
   if(state.tab===openTab&&api.getSession()?.access_token&&!idleLogoutStarted&&staffSyncIsActive()&&canAutoRender())render();
  }).catch(err=>console.warn('Visible feed repaint failed',err));
  const results=await Promise.allSettled(requests);
  for(let i=0;i<results.length;i++){
   if(results[i].status==='rejected')
    console.warn('Auto-refresh failed: '+feeds[selected[i]][0],results[i].reason);
  }
  if(!api.getSession()?.access_token||idleLogoutStarted)return false;
  if(state.globalSearchOpen)updateGlobalSearchResults();
  // Only repaint when no draft, search field, or input is being edited.
  if(api.getSession()?.access_token&&!idleLogoutStarted&&staffSyncIsActive()&&canAutoRender()){render();refreshPaintPending=false;}
  else refreshPaintPending=true;
 }finally{
  autoRefreshRunning=false;
  allDataRefreshBusy=false;
 }
 return true;
}
setInterval(()=>{
 syncSolarTheme();
 checkStaffInactivity();
 const currentWeek=weekStart(today()),currentMonth=monthKey(today());
 if(lastKnownWeek!==currentWeek){
   if(state.historyWeek===lastKnownWeek){state.historyWeek=currentWeek;state.historyData=null;state.historyLoading=false}
   if(state.reportWeek===lastKnownWeek)state.reportWeek=currentWeek;
   lastKnownWeek=currentWeek;
 }
 if(lastKnownMonth!==currentMonth){
   if(state.reportMonth===lastKnownMonth)state.reportMonth=currentMonth;
   if(state.month===lastKnownMonth)state.month=currentMonth;
   lastKnownMonth=currentMonth;
 }
},30000);
// These are tab-local signals. The shared six-hour sign-out clock is separate.
let staffSyncWasActive=false,hiddenSince=null;
const REALTIME_HIDDEN_GRACE=300000;
let realtimePending=false,realtimeDue=0,realtimeFirstAt=0,realtimePumping=false;
let pendingTables=new Set(),pendingCatchUp=false;
const revisions=revisionModule.createRevisionTracker();
let revisionBusy=false,revisionDue=0,revisionOwner=null,revisionEpoch=0;
const VERSION_INTERVAL=300000,RECONNECT_CHECK_MIN=30000;
let lastVersionCheck=-Infinity,revisionFailures=0;
function staffSyncIsActive(){
 return refreshPolicy.isStaffSyncActive({visible:!document.hidden,online:navigator.onLine!==false});
}
function staffSocketAllowed(){
 return Boolean(navigator.onLine!==false&&state.staff&&api.getSession()?.access_token&&!idleLogoutStarted&&!idleExpired()&&(!document.hidden||(hiddenSince!==null&&Date.now()-hiddenSince<REALTIME_HIDDEN_GRACE)));
}
function queueStaffSync(table){
 api.invalidateReadCache?.(table);
 if(refreshPolicy.affectsMatchmakingHistory(table))markMatchHistoryDirty(!refreshPolicy.needsMatchmakingHistory(state.tab));
 const now=Date.now();
 if(!realtimePending)realtimeFirstAt=now;
 realtimeDue=refreshPolicy.revisionBurstDue(realtimeFirstAt,now);
 realtimePending=true;
 if(typeof table==='string'&&table)pendingTables.add(table);
 else pendingCatchUp=true;
}
function applyRevision(result){
 if(!result.changed)return;
 if(result.tables)for(const table of result.tables)queueStaffSync(table);
 else queueStaffSync();
}
function requestVersionCheck(){
 revisionDue=Math.min(revisionDue,Math.max(Date.now(),lastVersionCheck+RECONNECT_CHECK_MIN));
}
const staffRealtime=staffRealtimeModule.createStaffRealtime({
 getSession:api.getSession,getAccessToken:api.token,refreshSession:api.refresh,
 active:staffSocketAllowed,
 onConnected:requestVersionCheck,
 onStatus:status=>{
  const previous=api.getNetworkDiagnostics?.().status;
  api.recordRealtimeStatus?.(status);updateSyncIndicator(status);
  if(status!=='SUBSCRIBED'&&previous==='SUBSCRIBED'){api.setReadCacheActive?.(false);requestVersionCheck()}
 },
 onInvalidate:(table,id)=>applyRevision(revisions.event(table,id))
});
function resetRevisionState(){
 revisionEpoch++;revisionOwner=null;revisions.reset();lastVersionCheck=-Infinity;revisionDue=0;revisionFailures=0;
 api.setReadCacheActive?.(false);api.invalidateReadCache?.();
 realtimePending=false;pendingTables.clear();pendingCatchUp=false;refreshPaintPending=false;
}
async function checkStaffVersions(){
 const auth=api.getSession();
 if(!auth?.access_token||!state.staff||idleLogoutStarted||idleExpired())return;
 const owner=auth.user?.id||state.staff.id||state.staff.email;
 if(revisionOwner!==owner){resetRevisionState();revisionOwner=owner;}
 if(revisionBusy||Date.now()<revisionDue||!staffSyncIsActive()||working||state.loading||state.modal)return;
 revisionBusy=true;const epoch=revisionEpoch;lastVersionCheck=Date.now();revisionDue=lastVersionCheck+VERSION_INTERVAL;
 try{
  const rows=await api.request('GET','staff_sync_events?select=id,source_table&order=id.desc&limit=128');
  if(epoch!==revisionEpoch||!staffSyncIsActive()||!api.getSession()?.access_token)return;
  if(Array.isArray(rows)&&rows.length===0){
   // A suspended account cannot see the sync stream. Check its own status only
   // when the stream is empty, using the existing periodic version check.
   const status=await api.request('GET','rpc/staff_login_status');
   if(epoch!==revisionEpoch||api.getSession()?.user?.id!==auth.user?.id)return;
   if(status!=='active'){denyStaffAccess(status==='suspended'?'Your account has been suspended. Please contact an administrator to restore access.':status==='two-step'?'Two-step login is on for this account. Sign in again with your code.':'This account does not have staff access. Contact an administrator.');return;}
  }
  applyRevision(revisions.reconcile(rows));api.setReadCacheActive?.(true);revisionFailures=0;
 }catch(err){
  if(epoch!==revisionEpoch)return;
  api.setReadCacheActive?.(false);api.invalidateReadCache?.();
  revisionDue=Date.now()+Math.min(VERSION_INTERVAL,30000*2**Math.min(revisionFailures++,4));
  console.warn('Staff version check failed',err);
 }finally{revisionBusy=false}
}
async function pumpStaffSync(){
 if(!api.getSession()?.access_token||!state.staff||idleLogoutStarted||idleExpired()){
  if(revisionOwner!==null)resetRevisionState();return;
 }
 if(!staffSyncIsActive())return;
 if(refreshPaintPending&&!allDataRefreshBusy&&!working&&!state.loading&&canAutoRender()){
  autoRefreshRunning=true;
  try{render();refreshPaintPending=false}finally{autoRefreshRunning=false}
 }
 if(!realtimePending||realtimePumping||Date.now()<realtimeDue||allDataRefreshBusy||working||state.loading||state.modal)return;
 // "Approve all" signals once per day; reload the page once at the end, not after every day.
 if(cafeteriaFinances.bulkApproving())return;
 const tables=pendingCatchUp?null:[...pendingTables];
 realtimePending=false;pendingTables.clear();pendingCatchUp=false;realtimePumping=true;
 const restore=()=>{if(tables)for(const table of tables)queueStaffSync(table);else queueStaffSync()};
 try{if(!await refreshStaffData(tables)){restore();realtimeDue=Date.now()+5000}}
 catch(err){console.warn('Realtime data refresh failed',err);restore();realtimeDue=Date.now()+30000}
 finally{realtimePumping=false}
}
function syncStaffPresence(){
 if(!staffSocketAllowed()){if(staffSyncWasActive||hiddenSince!==null)pauseStaffSync();return}
 if(document.hidden)return;
 const returning=hiddenSince!==null;
 if(returning&&Date.now()-hiddenSince>=REALTIME_HIDDEN_GRACE)pauseStaffSync();
 hiddenSince=null;
 if(!staffSyncWasActive){
  staffSyncWasActive=true;
  requestVersionCheck();
  staffRealtime.resume();
 }else if(returning)requestVersionCheck();
}
function resumeStaffSync(){checkStaffInactivity();syncStaffPresence();updateSyncIndicator(api.getNetworkDiagnostics?.().status);}
function pauseStaffSync(){
 hiddenSince=null;staffSyncWasActive=false;staffRealtime.stop();api.setReadCacheActive?.(false);updateSyncIndicator('DISCONNECTED');
}
setInterval(()=>{
 syncStaffPresence();
 if(!staffSyncWasActive||!staffSyncIsActive())return;
 staffRealtime.tick();
 void checkStaffVersions().catch(err=>console.warn('Version pump failed',err));
 void pumpStaffSync().catch(err=>console.warn('Sync pump failed',err));
},500);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){if(staffSyncWasActive&&hiddenSince===null)hiddenSince=Date.now();return;}
 syncSolarTheme();resumeStaffSync();
});
window.addEventListener('focus',resumeStaffSync);
window.addEventListener('pageshow',resumeStaffSync);
window.addEventListener('pagehide',pauseStaffSync);
window.addEventListener('online',resumeStaffSync);
window.addEventListener('offline',pauseStaffSync);
