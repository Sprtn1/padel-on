// Stop background sync after two minutes without input in this particular tab.
// Manual refreshes, navigation, and post-save reloads do not use this policy.
export const STAFF_SYNC_IDLE_MS=120_000;
export function isStaffSyncActive({visible,focused,online,lastActivityAt,now}){
 const elapsed=now-lastActivityAt;
 return Boolean(visible&&focused&&online&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<STAFF_SYNC_IDLE_MS);
}
