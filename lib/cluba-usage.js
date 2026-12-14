// ClubA quantities are whole cases; money is integer USD cents.
export function summarizeClubA(rows,rate){
 const large=rows.reduce((n,r)=>n+Number(r.large_cases),0),small=rows.reduce((n,r)=>n+Number(r.small_cases),0);
 const largeCost=rate?large*rate.large_cents:null,smallCost=rate?small*rate.small_cents:null;
 return {large,small,largeCost,smallCost,total:rate?largeCost+smallCost:null};
}
export function validateClubAEntry(date,large,small,month,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.slice(0,7)!==month||date>today||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Choose a valid date in the selected month, not in the future.');
 if(![large,small].every(n=>Number.isInteger(n)&&n>=0&&n<=10000)||large+small===0)throw Error('Enter at least one whole water case (maximum 10,000 per size).');
}
