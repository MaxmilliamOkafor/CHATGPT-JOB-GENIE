// A+ POPUP (4 Dec 2026, Max: "make it A+ grade in UI/UX design ... for the
// whole design of my extension, include the popup"). One design layer, no
// emoji as icons, plain words, one part of Settings at a time.
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
const nav = fs.readFileSync(path.join(root, 'popup-navigation.js'), 'utf8');
const src = fs.readFileSync(path.join(root, 'popup-aplus.js'), 'utf8');
t('the A+ layer loads after every other sheet and script', html.lastIndexOf('popup-aplus.css') > html.lastIndexOf('popup-polish.css') && html.lastIndexOf('popup-aplus.js') > html.lastIndexOf('popup-polish.js'));
t('Settings shows one part at a time', /function pick\(sec\)/.test(nav) && /pick\(connections\)/.test(nav));
const dom = new JSDOM(`<body><header class="header"><span class="tagline">v3.10.91</span><button id="openAudit">Audit</button>
  <div id="statusIndicator" class="status-indicator error"><span class="status-text">Error</span></div></header>
  <span class="setting-icon">⚡</span><span class="lab">⚡ Automation</span>
  <button id="downloadCv">⬇️</button><button id="logoutBtn">Logout</button>
  <textarea id="note">Keep my 🎉 text</textarea>
  <section id="jgSec-account"></section><span id="userAvatar">U</span><span id="userEmail">maxokafordev@gmail.com</span>
  <button id="tailorBtn">Tailor</button><p id="progressText">Error: No job description found. Please navigate</p></body>`, { runScripts: 'outside-only' });
const w = dom.window;
w.document.body.classList.add('jg-no-job');
w.eval(src);
setTimeout(() => {
const d = w.document;
t('an emoji icon is removed and its empty span hidden', d.querySelector('.setting-icon').hidden === true);
t('emoji before a label goes, the label stays', d.querySelector('.lab').textContent === 'Automation', d.querySelector('.lab').textContent);
t('icon-only download button says PDF', d.getElementById('downloadCv').textContent === 'PDF');
t('the user\'s own text keeps its emoji', d.getElementById('note').value.includes('🎉') || d.getElementById('note').textContent.includes('🎉'));
t('Audit reads Activity, Logout reads Log out', d.getElementById('openAudit').textContent === 'Activity' && d.getElementById('logoutBtn').textContent === 'Log out');
t('the version moves out of the header', d.querySelector('.tagline').hidden && /version 3\.10\.91/.test(d.getElementById('jgVersion').textContent));
t('the avatar shows the account initial', d.getElementById('userAvatar').textContent === 'M');
t('no job: Tailor is disabled with a reason', d.getElementById('tailorBtn').disabled && /job posting/.test(d.getElementById('tailorBtn').title));
t('no job: the header says so in words, not "Error"', d.querySelector('.status-text').textContent === 'No job open');
t('no job: the progress line is a next step, not an error', d.getElementById('progressText').textContent === 'Open a job posting, then press Tailor.');
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
}, 200);
