// LAUNCH POLISH (Max, 4 Dec 2026: "A+ grade in UI/UX, ready for launch").
// One design layer loaded last, one primary action, no alarm colours for
// ordinary states, switches that say their real state, nothing stale
// shown without a label.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const html = read('popup.html'), css = read('popup-polish.css'), pop = read('popup.js'), js = read('popup-polish.js');

const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
t('the design system is loaded last, after the older layers', links.slice(-4).join(',') === 'popup-polish.css,popup-aplus.css,popup-design.css,popup-revamp.css', links.join(', '));
t('the polish script is loaded after the panel is built', html.indexOf('popup-polish.js') > html.indexOf('apply-for-me-ui.js'));
t('no job on the page is a neutral state, not an error', !/setStatus\('Navigate to a job page', 'error'\)/.test(pop) && /setStatus\('No job here', 'idle'\)/.test(pop));
t('"No job detected" is said once (the red badge is gone)', /\.no-job-badge \{ display: none !important; \}/.test(css));
t('the last job\'s follow-up never shows when no job is open', /if \(!here\) \{ line\.classList\.add\('hidden'\); return; \}/.test(pop));
t('results from the last job are labelled when no job is open', /data-stale', 'From your last tailored job'/.test(pop) && /\[data-stale\]::before/.test(css));
t('Apply for me is the secondary action (outlined)', /#jgApplyForMe \{[^}]*background: transparent/.test(css));
t('missing keywords are amber, not red', /\.keyword-chip\.missing \{[^}]*251, 191, 36/.test(css));
t('muted text meets AA contrast (#9aa1b5 or lighter)', /--text-muted: #9aa1b5/.test(css));
t('focus is always visible on buttons and tabs', /\.btn:focus-visible[^{]*\{[^}]*outline: 2px/.test(css));
t('reduced motion is respected', /prefers-reduced-motion: reduce/.test(css));
t('emoji icons are not used as UI icons', /\.btn-icon-left, \.setting-icon/.test(css) && html.includes('aria-label="Refresh job detection">↻</button>'));

// The switch label follows the switch.
(async () => {
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (JSDOM) {
  const dom = new JSDOM('<div class="fu-field"><label class="fu-label">On</label><label class="toggle-switch" aria-label="Toggle LeadOcean"><input type="checkbox"></label></div>'
    + '<div id="followupGmailStatus" class="fu-status is-ok"></div><button id="followupConnectBtn" class="fu-btn fu-btn-primary">Connect Gmail</button>', { runScripts: 'outside-only' });
  dom.window.eval(js);
  const d = dom.window.document;
  await new Promise((r) => (d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', () => setTimeout(r, 0)) : r()));
  const lab = d.querySelector('.fu-label'), box = d.querySelector('input');
  t('an unticked switch says Off', lab.textContent === 'Off', lab.textContent);
  box.checked = true; box.dispatchEvent(new dom.window.Event('change'));
  t('...and On once ticked', lab.textContent === 'On', lab.textContent);
  t('...and names what it controls', lab.getAttribute('data-what') === 'Use LeadOcean', lab.getAttribute('data-what'));
  t('a connected Gmail offers Reconnect, not Connect', d.getElementById('followupConnectBtn').textContent === 'Reconnect Gmail');
} else console.log('  SKIP  jsdom checks');

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
})();
