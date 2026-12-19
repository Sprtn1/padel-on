// PADEL ON bootstrap: keep executable JavaScript out of HTML so CSP can block inline scripts.
// Use the release identifier from index.html so repeated loads can reuse cached assets.
// Direct/unversioned development loads retain a fresh version.
const v = new URL(import.meta.url).searchParams.get('v') || Date.now().toString(36);
// Previous successful rendering in this tab allows a longer splash-free grace period.
// The splash still appears if initialization actually takes longer.
const [{wasAppReadyInThisTab},{readTheme},{isDeferredStyle}] = await Promise.all([
  import(`./lib/startup-readiness.js?v=${v}`),
  import(`./lib/theme-preference.js?v=${v}`),
  import(`./lib/workspace-assets.js?v=${v}`)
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
    for (const path of ['./styles.css', './styles/tournament.css', './styles/cafeteria-payments.css', './styles/consignment.css', './styles/cafeteria-shifts.css', './styles/interface-polish.css', './styles/tournament-workspace.css', './styles/tournament-advanced.css', './styles/mobile-experience.css', './styles/court-timeboard.css', './styles/court-scheduler.css', './styles/court-payment-splits.css', './styles/club-multisport-calendar.css', './styles/club-calendar-v19.css', './styles/court-kinetic-v2.css', './styles/court-kinetic-sitewide.css', './styles/theme-dark.css', './styles/theme-contrast-fixes.css', './styles/page-proposals.css', './styles/stitch-timetable.css', './styles/other-benefits.css', './styles/frosted-ui.css', './styles/responsive-audit.css', './styles/editorial-motion.css', './styles/global-search.css', './styles/sidebar-forest-fixed.css', './styles/fluid-workspace.css', './styles/mobile-foundation.css', './styles/mobile-navigation.css', './styles/dashboard-command.css', './styles/operational-workspaces.css', './styles/remaining-workspaces.css', './styles/native-form-motion.css', './styles/v3-native-workspace.css', './styles/v3-desktop-workspaces.css', './styles/v3-workspace-reorganization.css', './styles/logs-workspace.css', './styles/debt-reminders.css', './styles/v3-microinteractions.css']) {
      const stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      if(isDeferredStyle(path))stylesheet.dataset.poLazyStyle=path;
      else stylesheet.href = `${path}?v=${v}`;
      document.head.appendChild(stylesheet);
    }
    try {
      await import(`./app.js?v=${v}`);
    } catch (error) {
      console.error('PADEL ON could not load:', error);
      document.getElementById('app').textContent = 'Unable to load PADEL ON. Check your connection and try reloading.';
    }
