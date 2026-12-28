# Users & protected owner - staged implementation

This branch is not production-ready. Do not deploy before the permission audit and authenticated staging tests.

Stage 1 adds a Users page after Reports, admin-only navigation and hash routing, staff creation, username/email-local-part editing, display name editing, optional password resets, and an immutable owner marker. The legacy database role remains admin so the existing policies and functions continue to recognize the owner. Only the verified owner may manage other administrators. The owner is protected even from the owner-management endpoint itself.

Deployment: apply the migration in an isolated test database first, deploy the staff-user-management Edge Function, and set is_owner=true for the verified existing account using its immutable auth UUID via a trusted database migration. Never select a user merely by display name. Do not add service credentials to client code. The staging app must use a nonproduction Supabase project.

Outstanding: enforce page-level permissions and per-action view/create/edit/delete/confirm/export rules on all applicable tables, RLS policies, SECURITY DEFINER RPCs and Edge Functions; audit shared reports, historical search, realtime, overview and cross-page workflows. Implement account suspension with immediate data-access revocation. No editable permission matrix is provided until the rules are enforced. Keep existing users' access unchanged until explicitly migrated.

Test scenarios: staff cannot navigate to Users or call the endpoint; ordinary admin can create/update staff but cannot update another admin or owner; owner retains legacy admin actions; protected owner row rejects direct application updates/deletes; username change updates Auth login and display-name changes don't alter username; duplicate username and failed profile creation do not create staff access; no password or privileged key is returned; UI remains responsive on desktop and mobile. Test session revocation and concurrent updates before release.

## Production activation (December 8, 2026)

Owner identity migration applied and the verified existing owner marked. Edge Function deployed with JWT verification. Staff suspension migration and function version 2 are active; ordinary staff only can be suspended, and their historical records remain intact. Database authorization checks reject suspended staff even with an existing access token. The application does not delete the Auth identity. Custom per-page and per-action permission controls remain outstanding. Authenticated end-to-end testing is still required.

## Owner self-edit and permission pilot

Owner can edit own username, display name and password after current-password reauthentication. The service-only profile RPC cannot change role, owner identity or suspension. Staff-specific permissions currently cover Other Benefits viewing/recording and Consignment Inventory viewing. Database RLS and the record RPC enforce those restrictions. Existing accounts retain their previous access. Complete reports are blocked in the UI for staff without Other Benefits view to avoid incomplete totals.

## Expanded staff permissions

The production database migration adds domain-specific read policies and function guards. Staff can be restricted per page and applicable action, including booking management, recording, editing, voiding, and confirming. Missing values preserve legacy permissions. Existing administrator-only operations remain administrator-only; permissions do not promote staff. The Owner is unrestricted. Reports/overview/activity/settings are client presentation controls, not separate database tables; complete financial reports and overview totals require the underlying data scopes. Browser-local exports cannot prevent copying already-visible data. Shared transactions can require multiple permission scopes; use the manifest for the specific RPC mapping. The two ordering catalogs are independently protected at row level. Existing sessions reload when the permission profile changes.

## Account control (December 28, 2026)

The Owner can make staff administrators, return administrators to staff, suspend administrators, and hand ownership to an active administrator (current password required; the previous Owner becomes an administrator). Ordinary administrators still manage staff only.

Every active account has Settings > My account: change password, create one single-use recovery code (only its hash is stored), and turn on two-step login with an authenticator app. "Forgot password?" on the sign-in page uses the recovery code and also removes two-step login. No email is sent. Two-step login is enforced in `is_staff()`, `is_admin()` and `staff_has_permission()`.

Deploy in this order: migration `20261228100000_account_control.sql`, then Edge Functions `staff-user-management` (JWT verification on) and `account-recovery` (JWT verification **off**, because the caller cannot sign in), then the frontend.
