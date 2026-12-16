import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeReminderPhone,reminderFirstName,reminderSchedule,buildReminder,beirutDay} from '../lib/whatsapp-reminders.js';
const day='2026-12-14',schedule=reminderSchedule(day,'18:30',day);
const reservation={kind:'reservation',lang:'both',first:'Abeer',arabic:'عبير'};
test('Browser and Edge contracts are identical',()=>assert.equal(readFileSync(new URL('../lib/whatsapp-reminders.js',import.meta.url),'utf8'),readFileSync(new URL('../supabase/functions/send-reservation-reminder/message.js',import.meta.url),'utf8')));
test('Normalizes local and international numbers and rejects invalid numbers',()=>{
 assert.equal(normalizeReminderPhone('70 304 333'),'96170304333');assert.equal(normalizeReminderPhone('03 123 456'),'9613123456');assert.equal(normalizeReminderPhone('0096170304333'),'96170304333');assert.equal(normalizeReminderPhone('+1 (415) 555-0100'),'14155550100');assert.throws(()=>normalizeReminderPhone('12'));assert.throws(()=>normalizeReminderPhone('abc'));
});
test('Guest placeholder never becomes a customer greeting',()=>{assert.equal(reminderFirstName('Padel On'),'');assert.equal(reminderFirstName('Abeer Ali'),'Abeer');});
test('Beirut date and reservation time, including overnight calendar day',()=>{
 assert.equal(schedule.timeEn,'6:30 PM');assert.equal(schedule.dayAr,'اليوم (14 كانون الأول 2026)');assert.equal(reminderSchedule('2026-12-15','13:00',day).dayEn,'tomorrow (15 December 2026)');assert.equal(reminderSchedule(day,'00:30',day).dayAr,'غدًا (15 كانون الأول 2026)');assert.equal(beirutDay(new Date('2026-12-14T22:30:00Z')),'2026-12-15');
});
test('Private reminder uses coach and exact selected time',()=>assert.match(buildReminder({kind:'private',coach:'Khalil'},schedule).text,/Coach Khalil today \(14 December 2026\) at 6:30 PM/));
test('One bilingual message and two optional single-language templates',()=>{
 const b=buildReminder(reservation,schedule);assert.equal(b.params.length,6);assert.match(b.text,/Hi Abeer,/);assert.match(b.text,/مرحبًا عبير،/);assert.match(b.text,/٦ ساعات/);assert.equal(buildReminder({...reservation,lang:'en'},schedule).params.length,3);assert.equal(buildReminder({...reservation,lang:'ar'},schedule).language,'ar');
});
test('Cannot preview an incomplete message',()=>{assert.throws(()=>buildReminder({...reservation,first:''},schedule));assert.throws(()=>buildReminder({kind:'private',coach:''},schedule));});

test('Exact dates in every reminder variant and unchanged Meta parameter counts',()=>{
 const s=reminderSchedule('2026-12-17','18:30','2026-12-16');
 const en=buildReminder({...reservation,lang:'en'},s),ar=buildReminder({...reservation,lang:'ar'},s),both=buildReminder(reservation,s),coach=buildReminder({kind:'private',coach:'Khalil'},s);
 assert.equal(en.params[1],'tomorrow (17 December 2026)');assert.equal(ar.params[1],'غدًا (17 كانون الأول 2026)');
 assert.match(en.text,/tomorrow \(17 December 2026\) at 6:30 PM/);assert.match(ar.text,/غدًا \(17 كانون الأول 2026\) في الساعة 6:30 مساءً/);
 assert.equal(both.params.length,6);assert.equal(en.params.length,3);assert.equal(ar.params.length,3);assert.equal(coach.params.length,3);
 assert.equal(both.text,en.text+'\n\n'+ar.text);assert.match(coach.text,/tomorrow \(17 December 2026\)/);
});
test('Calendar year boundary, overnight reservation and later dates',()=>{
 const year=reminderSchedule('2026-12-31','00:30','2026-12-31');assert.equal(year.calendarDate,'2027-01-01');assert.equal(year.dayEn,'tomorrow (1 January 2027)');assert.equal(year.dayAr,'غدًا (1 كانون الثاني 2027)');
 assert.equal(reminderSchedule('2026-12-19','10:00','2026-12-16').dayEn,'on 19 December 2026');
 assert.equal(reminderSchedule('2026-12-19','10:00','2026-12-16').dayAr,'في 19 كانون الأول 2026');
});
