// Club-wide solar schedule; overrides stay in the current browser only.
// Fixed approximate Sidon coordinates: no geolocation, API calls or permissions.
export const THEME_KEY='padelon-theme-solar-override-v1';
export const CLUB_LOCATION=Object.freeze({latitude:33.56,longitude:35.37,timeZone:'Asia/Beirut'});
const DAY=86400000,rad=Math.PI/180;
const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:CLUB_LOCATION.timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
export function normalizeTheme(value){return value==='dark'?'dark':'light';}
export function nextTheme(theme){return normalizeTheme(theme)==='dark'?'light':'dark';}
function localDay(now){
 const p=Object.fromEntries(calendar.formatToParts(now).map(x=>[x.type,x.value]));
 return Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day));
}
// NOAA equation-of-time / solar-declination approximation, using apparent
// sunrise/sunset zenith 90.833 degrees. Times are UTC epoch milliseconds.
export function solarTimes(day){
 const date=new Date(day),year=date.getUTCFullYear();
 const n=Math.round((day-Date.UTC(year,0,1))/DAY)+1;
 const days=(Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/DAY;
 const gamma=2*Math.PI/days*(n-1);
 const eq=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
 const dec=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
 const lat=CLUB_LOCATION.latitude*rad;
 const cosH=Math.cos(90.833*rad)/(Math.cos(lat)*Math.cos(dec))-Math.tan(lat)*Math.tan(dec);
 const h=Math.acos(Math.max(-1,Math.min(1,cosH)))/rad;
 const noon=720-4*CLUB_LOCATION.longitude-eq;
 return {sunrise:Math.round(day+(noon-4*h)*60000),sunset:Math.round(day+(noon+4*h)*60000)};
}
export function solarTheme(now=Date.now()){
 const ms=Number(now),day=localDay(ms),{sunrise,sunset}=solarTimes(day);
 if(ms<sunrise)return {theme:'dark',nextChange:sunrise};
 if(ms<sunset)return {theme:'light',nextChange:sunset};
 return {theme:'dark',nextChange:solarTimes(day+DAY).sunrise};
}
export function validOverride(override,now=Date.now()){
 return !!override&&['light','dark'].includes(override.theme)&&Number.isFinite(override.expiresAt)&&override.expiresAt>Number(now)&&override.expiresAt<=solarTheme(now).nextChange;
}
export function readOverride(storage,now=Date.now()){
 try{const value=JSON.parse(storage?.getItem(THEME_KEY)||'null');return validOverride(value,now)?value:null;}catch{return null;}
}
export function resolveTheme(override,now=Date.now()){
 return validOverride(override,now)?override.theme:solarTheme(now).theme;
}
export function readTheme(storage,now=Date.now()){return resolveTheme(readOverride(storage,now),now);}
export function writeTheme(storage,theme,now=Date.now()){
 const scheduled=solarTheme(now),safe=normalizeTheme(theme);
 const override=safe===scheduled.theme?null:{theme:safe,expiresAt:scheduled.nextChange};
 try{if(override)storage?.setItem(THEME_KEY,JSON.stringify(override));else storage?.removeItem(THEME_KEY);}catch{}
 return override;
}
export function themeActionLabel(theme){
 return normalizeTheme(theme)==='dark'?'Switch to light mode':'Switch to dark mode';
}
export function themeStatusLabel(override,now=Date.now()){
 const {nextChange}=solarTheme(now);
 const time=new Intl.DateTimeFormat('en-GB',{timeZone:CLUB_LOCATION.timeZone,hour:'numeric',minute:'2-digit',hour12:true}).format(nextChange);
 return validOverride(override,now)?'Manual override until '+time+' (Beirut time)':'Automatic sunrise/sunset mode · next switch '+time+' (Beirut time)';
}
