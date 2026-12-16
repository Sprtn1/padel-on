# Padel On WhatsApp rollout (Phase 1 + Phase 2)

Do not deploy or merge until Meta setup and isolated verification are complete.

## Meta template contract

Use Utility category (subject to Meta review), positional body variables and the exact approved template names and locales below. The backend sends these fixed template names. Do not add other body/header/footer/button variables. Use dummy examples only. The existing day variable includes the exact reservation date: today (16 December 2026), tomorrow (17 December 2026), or on 18 December 2026; Arabic uses the corresponding Lebanese month names. The template bodies, names, and variable counts are unchanged. Dates use Beirut time and the actual calendar date for overnight bookings. The daily PDF requires a DOCUMENT header and fixed body; its existing WHATSAPP_TEMPLATE_NAME / WHATSAPP_TEMPLATE_LANGUAGE secrets remain separate.

### padel_on_private_reminder — en_US
No header or footer. Body:
```
⏰ Reminder ⏰

You have a session with Coach {{1}} {{2}} at {{3}}.
See you on court! 🎾

— The Padel On Team
```
Examples: Khalil, today (16 December 2026), 1:00 PM.

### padel_on_reservation_reminder_en — en_US
```
Hi {{1}},
Just a quick reminder about your reservation {{2}} at {{3}}.
Please make sure to confirm at least 6 hours before the session.

Kindly note that the full court fee will apply if you confirm but don’t show up.

Thanks for your understanding!
— The Padel On Team 🎾
```
Examples: Abeer, today (16 December 2026), 6:30 PM.

### padel_on_reservation_reminder_ar — ar
```
مرحبًا {{1}}،
تذكير سريع بموعد حجزك {{2}} في الساعة {{3}}.
يرجى تأكيد الحجز قبل ٦ ساعات على الأقل من الموعد.

يرجى ملاحظة أنه سيتم تطبيق رسوم الملعب كاملة في حال تم التأكيد دون الحضور.

شكرًا لتفهمك!
— فريق Padel On 🎾
```
Examples: عبير، اليوم (16 كانون الأول 2026)، 6:30 مساءً.

### padel_on_reservation_reminder_bilingual — en_US
One message, both languages, default reservation option. Meta must approve this exact bilingual body and selected locale.
```
Hi {{1}},
Just a quick reminder about your reservation {{2}} at {{3}}.
Please make sure to confirm at least 6 hours before the session.

Kindly note that the full court fee will apply if you confirm but don’t show up.

Thanks for your understanding!
— The Padel On Team 🎾

مرحبًا {{4}}،
تذكير سريع بموعد حجزك {{5}} في الساعة {{6}}.
يرجى تأكيد الحجز قبل ٦ ساعات على الأقل من الموعد.

يرجى ملاحظة أنه سيتم تطبيق رسوم الملعب كاملة في حال تم التأكيد دون الحضور.

شكرًا لتفهمك!
— فريق Padel On 🎾
```
Examples in order: Abeer, today (16 December 2026), 6:30 PM, عبير, اليوم (16 كانون الأول 2026), 6:30 مساءً.

## Secrets and deployment

Reuse WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and optional WHATSAPP_GRAPH_VERSION (existing default v24.0). Set WHATSAPP_TO_NUMBERS to exactly two distinct authorized PDF recipient numbers separated by a comma (international format, digits only). Replace the old WHATSAPP_TO_NUMBER secret; it is no longer read by Phase 1. One media upload is reused for two independent messages. Phase 2 recipient numbers are per booking and do not use this secret. No additional Meta template is needed. If either PDF submission fails or is uncertain, the UI reports the individual recipient slots; verify both chats before resending. Keep all secrets in Supabase. No tokens in GitHub, browser code or Vercel.

1. Verify approved template names, locale, parameter order, sender registration and recipient opt-in. Bilingual template approval is not guaranteed; do not silently substitute two separate messages.
2. Apply docs/whatsapp-reminder-db.sql as a reviewed migration to a staging database; it creates an index and service-only claim function and updates the existing Logs feed. The SQL was prepared, not executed.
3. Deploy the two Edge Functions in staging, with send-reservation-reminder/index.ts and message.js together. Keep gateway JWT verification enabled where compatible; the function always validates the user and database permission independently. Adjust the explicit origin allowlist only for a trusted staging host; never use a wildcard for production.
4. Test with synthetic bookings and test recipient only. Confirm regular staff, suspended staff, restricted staff, stale booking, guest name, missing phone, coach selection, failed Meta response, concurrent sends, retries, and audit history.
5. Deploy database change and Edge Functions before publishing the new frontend. Verify production with an authorized test recipient; do not send actual customer messages as a test.

## Safety/operations

Only deliberate staff confirmation sends a message. One idempotency request ID per preview, plus a serialized DB claim per booking, prevent replay and concurrent duplicate sends. A pending or uncertain outcome requires review before retrying; do not auto-resend. Acceptance means Meta accepted submission, not handset delivery. Confirmed delivery requires a future verified webhook. No scheduled reminders, WhatsApp status polling, unrelated cache invalidation, or new database tables. Audit logs store actor, reservation, type, submission status and Meta message ID, not full phone or message body. History is fetched only on opening/reopening a reminder. Keep Meta opt-in requirements and suppression policies in effect.

## Reminders workspace

The new Reminders page follows Clients in the mobile dock and Private Sessions in desktop navigation. It loads only today's and tomorrow's Beirut business-day reservations (excluding blocks and cancelled bookings) and their persistent reminder status from the existing reminder endpoint. Opening a reservation reuses the same confirmation drawer and server-side duplicate guard as the timetable. The page uses existing Court Timetable view permission, not a new database permission. It loads on entry and manual refresh; a successful send updates only its row using the saved server response (full reload is reserved for uncertain/failed outcomes). Preview edits are local. The Padel coach directory is reused in memory for up to five minutes, cleared on scheduler reset, and eligibility is revalidated on send. List history reads are batched and select only needed fields. It never sends automatically. Accepted means accepted by Meta, not confirmed handset delivery. If audit history is unavailable, the page fails closed. No additional Meta templates, secrets or database tables are needed beyond the existing Phase 1/2 rollout. Test the seven-item mobile dock, fixed contacts, both day lists, shared staff status, failed and uncertain sends, duplicate protection, and page permission denial before release.
