// PADEL ON bootstrap: keep executable JavaScript out of HTML so CSP can block inline scripts.
// Use the release identifier from index.html so repeated loads can reuse cached assets.
// Direct/unversioned development loads retain a fresh version.
const v = new URL(import.meta.url).searchParams.get('v') || Date.now().toString(36);
// Mobile networks pay a full round trip for each step of discovery. Start the
// largest downloads (fonts, app styles, app.js) now, without executing anything,
// instead of waiting for the two small startup modules below.
const APP_STYLESHEETS=['./styles.css', './styles/tournament.css', './styles/cafeteria-payments.css', './styles/consignment.css', './styles/cafeteria-shifts.css', './styles/interface-polish.css', './styles/tournament-workspace.css', './styles/tournament-advanced.css', './styles/mobile-experience.css', './styles/court-timeboard.css', './styles/court-scheduler.css', './styles/court-payment-splits.css', './styles/club-multisport-calendar.css', './styles/club-calendar-v19.css', './styles/court-kinetic-v2.css', './styles/court-kinetic-sitewide.css', './styles/theme-dark.css', './styles/theme-contrast-fixes.css', './styles/page-proposals.css', './styles/stitch-timetable.css', './styles/other-benefits.css', './styles/frosted-ui.css', './styles/responsive-audit.css', './styles/editorial-motion.css', './styles/global-search.css', './styles/sidebar-forest-fixed.css', './styles/fluid-workspace.css', './styles/mobile-foundation.css', './styles/mobile-navigation.css', './styles/dashboard-command.css', './styles/operational-workspaces.css', './styles/remaining-workspaces.css', './styles/native-form-motion.css', './styles/v3-native-workspace.css', './styles/v3-desktop-workspaces.css', './styles/v3-workspace-reorganization.css', './styles/logs-workspace.css', './styles/debt-reminders.css', './styles/order-lists.css', './styles/table-contrast.css', './styles/v3-microinteractions.css'];
// One request for every web font the stylesheets use (previously two chained CSS @imports).
const FONT_STYLESHEET='https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap';
function addLink(rel,href,as){
  const link=document.createElement('link');
  link.rel=rel;link.href=href;if(as)link.as=as;
  document.head.appendChild(link);
}
addLink('stylesheet',FONT_STYLESHEET);
addLink('modulepreload',`./app.js?v=${v}`);
for(const path of APP_STYLESHEETS)addLink('preload',`${path}?v=${v}`,'style');
// Previous successful rendering in this tab allows a longer splash-free grace period.
// The splash still appears if initialization actually takes longer.
const [{wasAppReadyInThisTab},{readTheme}] = await Promise.all([
  import(`./lib/startup-readiness.js?v=${v}`),
  import(`./lib/theme-preference.js?v=${v}`)
]);
try {
  if(wasAppReadyInThisTab(window.sessionStorage))
    document.documentElement.classList.add('po-startup-warm');
} catch {}

// Resolve the saved theme before dynamically loading the application styles.
// Theme and startup preferences are downloaded in parallel above.
let startupStorage=null;
try{startupStorage=window.localStorage;}catch{}
const initialTheme=readTheme(startupStorage);
document.documentElement.dataset.theme=initialTheme;
document.documentElement.style.colorScheme=initialTheme;
document.querySelector('meta[name="theme-color"]')?.setAttribute('content',initialTheme==='dark'?'#101922':'#f8f9fc');
    const icon = document.getElementById('site-favicon');
    if (icon) icon.href = `./assets/favicon.svg?v=${v}`;
    // CSS is modular; append stylesheets in cascade order.
    for (const path of APP_STYLESHEETS) {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = `${path}?v=${v}`;
      document.head.appendChild(stylesheet);
    }
    try {
      await import(`./app.js?v=${v}`);
      // Keep this release's files on the device so later visits open from the
      // phone instead of re-checking every file (see sw.js). Release loads only.
      if (new URL(import.meta.url).searchParams.has('v') && 'serviceWorker' in navigator)
        navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).catch(() => {});
    } catch (error) {
      console.error('PADEL ON could not load:', error);
      document.getElementById('app').textContent = 'Unable to load PADEL ON. Check your connection and try reloading.';
    }
