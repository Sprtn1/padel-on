// Shared club setup. Every module must import this file without a version query, so
// they all see the same setup. Settings > Club setup replaces the starting values.
export const DEFAULT_SETUP=Object.freeze({open:540,close:1500,padel_courts:3,court_names:{},bundle_sizes:[6,12],hidden_categories:[],income_names:[],expense_names:[]});
export const MAX_PADEL_COURTS=6;
let setup=DEFAULT_SETUP;
const listeners=[];
export const clubSetup=()=>setup;
export function setClubSetup(value){setup=value||DEFAULT_SETUP;for(const apply of listeners)apply(setup);}
// Runs now and after every change, for values other modules keep ready.
export function onClubSetup(apply){listeners.push(apply);apply(setup);}

export const allPadelCourts=Object.freeze(Array.from({length:MAX_PADEL_COURTS},(_,i)=>'C'+(i+1)));
export const padelCourts=()=>allPadelCourts.slice(0,setup.padel_courts);
export const courtName=(code,fallback)=>setup.court_names[code]||fallback||code;
export const clockText=minutes=>String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
export const openingHours=()=>clockText(setup.open)+'–'+clockText(setup.close);
export function validSetup(v){
 const int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b,names=l=>Array.isArray(l)&&l.every(x=>typeof x==='string');
 return Boolean(v&&int(v.open,360,720)&&int(v.close,1080,1500)&&v.open%60===0&&v.close%60===0&&int(v.padel_courts,1,MAX_PADEL_COURTS)&&
  v.court_names&&typeof v.court_names==='object'&&Array.isArray(v.bundle_sizes)&&v.bundle_sizes.length&&v.bundle_sizes.every(n=>int(n,2,50))&&
  names(v.hidden_categories)&&names(v.income_names)&&names(v.expense_names));
}
