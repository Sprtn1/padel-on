// Club settings administrators can change without a developer.
// Rendering and input checks only. The database checks permission and values again.
import {DEFAULT_PRICES,setClubPrices} from './court-bookings.js';
import {DEFAULT_SETUP,setClubSetup,validSetup} from './club-config.js';

const STORE='padelon_club_settings_v1';
export const PRICE_MINUTES=Object.freeze([60,90,120]);
export const PRICE_GROUPS=Object.freeze([
 ['padel','Padel court','Whole court'],['basketball','Basketball court','Whole court'],
 ['pickleball2','Pickleball, 2 players','Per person, rackets included'],['pickleball4','Pickleball, 4 players','Per person, rackets included']
]);
function priceCents(raw,label){
 const text=String(raw??'').trim().replace(',','.');
 const cents=/^\d{1,5}(\.\d{1,2})?$/.test(text)?Math.round(Number(text)*100):0;
 if(cents<1||cents>1000000)throw Error(label+': enter a price between $0.01 and $10,000.');
 return cents;
}
export function pricesPayload(data){
 const prices={};
 for(const [key,label] of PRICE_GROUPS){
  prices[key]={};
  for(const minutes of PRICE_MINUTES)prices[key][minutes]=priceCents(data[key+'_'+minutes],label+', '+minutes+' minutes');
 }
 prices.racket_rental=priceCents(data.racket_rental,'Racket rental');
 return prices;
}
const validPrices=value=>{
 const ok=n=>Number.isSafeInteger(n)&&n>0;
 return Boolean(value&&ok(value.racket_rental)&&PRICE_GROUPS.every(([key])=>PRICE_MINUTES.every(m=>ok(value[key]?.[m]))));
};
// The last prices and setup are kept on the device, so a slow connection never shows old ones.
export function createClubSettings({api,storage}){
 let rows={};
 const setup=()=>validSetup(rows.setup?.value)?rows.setup.value:DEFAULT_SETUP;
 const apply=()=>{setClubPrices(validPrices(rows.prices?.value)?rows.prices.value:null);setClubSetup(setup());};
 // Alerts are not kept: a device must never show an old one.
 const keep=()=>{apply();try{storage.setItem(STORE,JSON.stringify({prices:rows.prices,setup:rows.setup}));}catch{/* Private browsing: prices still work until the app closes. */}};
 try{rows=JSON.parse(storage.getItem(STORE)||'{}')||{};}catch{rows={};}
 apply();
 return {
  prices:()=>({value:validPrices(rows.prices?.value)?rows.prices.value:DEFAULT_PRICES,revision:rows.prices?.revision??null}),
  setup:()=>({value:setup(),revision:rows.setup?.revision??null}),
  alerts:()=>rows.alerts?.value||{},
  // Answers whether anything changed, so the screen is redrawn only then.
  async load(){
   let changed=false;
   for(const row of await api.list('club_settings'))if(!(rows[row.id]?.revision>=row.revision)){rows[row.id]={value:row.value,revision:row.revision};changed=true;}
   if(changed)keep();
   return changed;
  },
  async saveSetup(setup){
   if(!rows.setup)throw Error('The club setup is not loaded yet. Refresh and try again.');
   const row=await api.rpc('club_setup_save',{p_setup:setup,p_expected_revision:rows.setup.revision});
   rows.setup={value:row.value,revision:row.revision};keep();
  },
  async savePrices(data){
   if(!rows.prices)throw Error('Prices are not loaded yet. Refresh and try again.');
   const row=await api.rpc('club_prices_save',{p_prices:pricesPayload(data),p_expected_revision:rows.prices.revision});
   rows.prices={value:row.value,revision:row.revision};keep();
  }
 };
}
export function pricesHTML({value,revision},{esc}){
 const input=(name,label,cents)=>'<label class="form-field"><span>'+esc(label)+'</span><input class="form-input" name="'+name+'" type="text" inputmode="decimal" required maxlength="8" autocomplete="off" value="'+(cents/100).toFixed(2)+'"></label>';
 return '<form id="club-prices-form" class="settings-grid club-prices">'+PRICE_GROUPS.map(([key,label,note])=>
  '<article class="panel settings-box"><h3>'+esc(label)+'</h3><p>'+esc(note)+', in $.</p><div class="club-price-row">'+
   PRICE_MINUTES.map(m=>input(key+'_'+m,m+' min',value[key][m])).join('')+'</div></article>').join('')+
  '<article class="panel settings-box"><h3>Racket rental</h3><p>Per racket, in $.</p><div class="club-price-row">'+input('racket_rental','Each',value.racket_rental)+'</div></article>'+
  '<article class="panel settings-box"><h3>Save prices</h3><p>New prices apply from now on. Payments and rentals already recorded do not change.</p>'+
   '<button type="submit" class="btn btn-primary"'+(revision===null?' disabled':'')+'>Save prices</button>'+(revision===null?'<div class="notice">Loading saved prices… Refresh if this stays.</div>':'')+'</article></form>';
}
