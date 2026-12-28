// Court price suggestions in integer USD cents. All values are per booking.
import {allPadelCourts,padelCourts} from './club-config.js';
export const COURT_MAX_DURATION_MINUTES=960; // 09:00 through 01:00 next day = 16 hours.
export const COURT_DURATION_OPTIONS=Object.freeze([30,45,60,75,90,105,120,150,180,240,300,360,480,600,720,750,780,810,840,870,900,930,960]);
const validClock=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const toMinutes=x=>Number(x.slice(0,2))*60+Number(x.slice(3));
const validDuration=value=>Number.isInteger(Number(value))&&Number(value)>=15&&Number(value)<=COURT_MAX_DURATION_MINUTES&&Number(value)%15===0;
export function bookingMinutes(start,end){
 if(!validClock(start)||!validClock(end))throw Error('Choose valid court start and end times.');
 let duration=toMinutes(end)-toMinutes(start);
 if(duration<=0)duration+=24*60;
 if(duration>COURT_MAX_DURATION_MINUTES)throw Error('Court bookings cannot exceed 16 hours.');
 return duration;
}
export function bookingEndTime(start,duration){
 if(!validClock(start))throw Error('Choose a valid court start time.');
 if(!validDuration(duration))throw Error('Choose a duration in 15-minute steps, up to 16 hours.');
 const total=(toMinutes(start)+Number(duration))%(24*60);
 return String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
}
export function bookingCrossesMidnight(start,end){
 if(!validClock(start)||!validClock(end))return false;
 return toMinutes(end)<=toMinutes(start);
}
// Starting prices. Settings > Prices replaces them once the saved prices arrive.
export const DEFAULT_PRICES=Object.freeze({
 padel:{60:2500,90:3200,120:4000},basketball:{60:2000,90:3000,120:4000},
 pickleball2:{60:900,90:1200,120:1500},pickleball4:{60:600,90:750,120:900},racket_rental:200
});
let prices=DEFAULT_PRICES;
export const clubPrices=()=>prices;
export function setClubPrices(value){prices=value||DEFAULT_PRICES;}
export const rentalPriceCents=()=>prices.racket_rental;
// A recorded rental keeps its own price. Those saved before prices could change were $2.
export const reservationRentalPriceCents=row=>Number(row?.racket_rental_quantity||0)>0?Number(row.racket_rental_unit_price_cents??200):rentalPriceCents();
export function pickleballPricePerPersonCents(minutes,players=4){
 return prices['pickleball'+players]?.[minutes]??null;
}
export function courtPriceCents(category,start,end,players=4){
 const minutes=bookingMinutes(start,end);
 if(category==='pickleball_courts'){
  const each=pickleballPricePerPersonCents(minutes,players);
  return each===null?null:each*Number(players);
 }
 return ({padel_courts:prices.padel,basketball_courts:prices.basketball})[category]?.[minutes]??null;
}
// Visual order only: earliest booking start, then C1/C2/C3 when starts match.
// Older records without booking times go last; tie-breakers stay deterministic.
// Never mutate the input array because it is also used for totals and receipts.
export function sortCourtBookingsByTime(entries){
 const startMinutes=entry=>{
  const time=String(entry.booking_start_time??'').slice(0,5);
  return validClock(time)?toMinutes(time):Number.POSITIVE_INFINITY;
 };
 const courtOrder=entry=>{
  const n=allPadelCourts.indexOf(String(entry.court_number??'').toUpperCase());
  return n===-1?Number.POSITIVE_INFINITY:n;
 };
 return [...entries].sort((a,b)=>
  (startMinutes(a)===startMinutes(b)?0:startMinutes(a)-startMinutes(b))||
  (courtOrder(a)===courtOrder(b)?0:courtOrder(a)-courtOrder(b))||
  String(a.created_at??'').localeCompare(String(b.created_at??''))||
  String(a.id??'').localeCompare(String(b.id??''))
 );
}
// An existing booking may keep a court that Club setup no longer offers.
export function parseCourtBooking(category,data,current=null){
 const court=String(data.court_number||'').trim(),start=String(data.booking_start_time||'').trim(),
  duration=String(data.booking_duration_minutes||'').trim();
 const end=duration?bookingEndTime(start,duration):String(data.booking_end_time||'').trim();
 if(!court&&!start&&!end&&!duration)return null; // compatibility for previously recorded entries
 if(category==='padel_courts'&&!padelCourts().includes(court)&&court!==current)throw Error('Choose a padel court.');
 if(category!=='padel_courts'&&court)throw Error('Court selection is only available for padel.');
 bookingMinutes(start,end);
 return {court_number:category==='padel_courts'?court:null,booking_start_time:start,booking_end_time:end};
}
