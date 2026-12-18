// Official Click to Chat: this prepares a URL only. WhatsApp itself sends the message.
export function normalizeWhatsAppPhone(value){
 const input=String(value??'').trim();
 if(!input||!/^\+?[\d ().-]+$/.test(input))throw Error('Enter a valid WhatsApp phone number.');
 let digits=input.replace(/\D/g,'');
 const international=input.startsWith('+')||digits.startsWith('00');
 if(!input.startsWith('+')&&digits.startsWith('00'))digits=digits.slice(2);
 if(!international&&!digits.startsWith('961')){
  // Padel On operates in Lebanon. Accept local landline/mobile numbers;
  // other countries must be entered with + or 00 and their country code.
  if(/^0[1-9]\d{6}$/.test(digits))digits='961'+digits.slice(1);
  else if(/^[1-9]\d{6}$/.test(digits)||/^[1-9]\d{7}$/.test(digits))digits='961'+digits;
  else throw Error('Enter a Lebanese local number or include the international country code with +.');
 }
 if(!/^[1-9]\d{6,14}$/.test(digits))throw Error('Enter a valid international WhatsApp number.');
 if(digits.startsWith('961')&&!/^961[1-9]\d{6,7}$/.test(digits))throw Error('Check the Lebanese phone number (omit the local 0 after +961).');
 return digits;
}

export function reminderBookingTime(businessDate,start){
 const day=String(businessDate??'');
 const match=/^([01]\d|2[0-3]):([0-5]\d)/.exec(String(start??''));
 const date=new Date(day+'T12:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day||!match)
  throw Error('This booking does not have a valid date and time.');
 const hour=Number(match[1]),minute=match[2];
 // The timetable's 00:00–01:00 slots belong to the preceding business date.
 if(hour===0)date.setUTCDate(date.getUTCDate()+1);
 return {date:date.toISOString().slice(0,10),clock:(hour%12||12)+':'+minute+(hour<12?' AM':' PM')};
}

export function reminderFirstName(value){
 const name=String(value??'').trim();
 if(!name||/^(?:padel\s*(?:one|on)(?:\b|$)|guest(?:\b|$)|reservation$|private client training$)/i.test(name))return '';
 return name.split(/\s+/)[0];
}

export function buildWhatsAppReminder({type='reservation',language='en',name='',coach='',sport='Padel',businessDate,start}){
 const {date,clock}=reminderBookingTime(businessDate,start);
 const who=String(name??'').trim();
 const trainer=String(coach??'').trim();
 if(!['reservation','private'].includes(type))throw Error('Choose a reminder type.');
 if(type==='private'&&!trainer)throw Error('Enter or select the coach for this private session.');
 if(language==='ar'){
  const greeting=who?'مرحبا '+who+'،':'مرحبا،';
  return type==='private'
   ?greeting+'\nتذكير بحصّة التدريب الخاصة مع الكوتش '+trainer+' بتاريخ '+date+' الساعة '+clock+'.\nنراكم في Padel On!'
   :greeting+'\nتذكير بحجز '+sport+' بتاريخ '+date+' الساعة '+clock+'.\nنراكم في Padel On!';
 }
 const greeting=who?'Hello '+who+',':'Hello,';
 return type==='private'
  ?greeting+'\nA reminder of your private training session with Coach '+trainer+' on '+date+' at '+clock+'.\nSee you at Padel On!'
  :greeting+'\nA reminder of your '+sport+' reservation on '+date+' at '+clock+'.\nSee you at Padel On!';
}

export const WHATSAPP_WEB='https://web.whatsapp.com/';
export function prefersWhatsAppWeb(nav=globalThis.navigator){
 const ua=nav?.userAgent||'';
 return !(nav?.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(nav?.platform==='MacIntel'&&nav.maxTouchPoints>1));
}
export const whatsappOpenLabel=()=>prefersWhatsAppWeb()?'Open WhatsApp Web':'Open WhatsApp';
export function whatsappClickToChatUrl(phone,message,{web=false}={}){
 const text=String(message??'').trim();
 if(!text)throw Error('Prepare the reminder before opening WhatsApp.');
 const number=normalizeWhatsAppPhone(phone);
 return web?WHATSAPP_WEB+'send?phone='+number+'&text='+encodeURIComponent(text):'https://wa.me/'+number+'?text='+encodeURIComponent(text);
}

// Reserve a new tab during the staff click, not after an asynchronous request.
// No delivery claim: opening a WhatsApp draft is not the same as sending it.
export function openWhatsAppDraft(phone,message,open=globalThis.open?.bind(globalThis),{web=prefersWhatsAppWeb()}={}){
 return openWhatsAppUrl(whatsappClickToChatUrl(phone,message,{web}),open);
}
export function openWhatsAppWeb(open=globalThis.open?.bind(globalThis)){
 return openWhatsAppUrl(WHATSAPP_WEB,open);
}
function openWhatsAppUrl(url,open){
 const tab=open?.('about:blank','_blank');
 if(!tab)throw Error('Allow pop-ups for Padel On, then try again.');
 try{tab.opener=null;tab.location.href=url;}
 catch(error){try{tab.close()}catch{}throw error;}
 return url;
}

// Confirm only after staff explicitly press Send in WhatsApp. No message or number is stored.
export async function confirmManualReminder(api,row){
 if(!row?.id||!Number.isInteger(row.revision))throw Error('Refresh the reservation before confirming.');
 const result=await api.rpc('confirm_manual_whatsapp_reminder',{p_reservation_id:row.id,p_booking_revision:row.revision});
 if(!result?.confirmed_at||result.booking_revision!==row.revision)throw Error('Confirmation could not be verified. Refresh the reminders page.');
 return result;
}
