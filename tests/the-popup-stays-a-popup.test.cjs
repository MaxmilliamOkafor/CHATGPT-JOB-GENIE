// THE POPUP STAYS A POPUP.
// 11 Nov: "my extension is opening random tabs / new browser which I don't
// like, the extension is meant to stay as an extension popup". Bulk Apply,
// Daily Job Search, the debug console and the audit are shown inside the
// popup, the working copy of the popup that tailors a job runs out of
// sight, and Debug Console and Debug Report are one entry.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const popup = read('popup.js');
const html = read('popup.html');
const sheet = read('popup-sheet.js');

test('no button in the popup opens one of its own pages as a tab', () => {
  // Every tabs.create of an extension page in the popup is a fallback
  // behind the in-popup sheet, never the first thing tried.
  const own = /chrome\.tabs\.create\(\{ url: chrome\.runtime\.getURL\('([\w-]+\.html)'\)/g;
  for (const file of ['popup.js', 'apply-for-me-ui.js']) {
    const src = read(file);
    for (const m of src.matchAll(own)) {
      const before = src.slice(Math.max(0, m.index - 220), m.index);
      assert.ok(/JGSheet/.test(before), file + ' opens ' + m[1] + ' as a tab without trying the sheet first');
    }
  }
  for (const id of ['openAudit', 'openBulkApply', 'openDailyJobSearch']) {
    assert.match(popup, new RegExp("getElementById\\('" + id + "'\\)\\?\\.addEventListener\\('click', \\(\\) => inPopup\\("), id);
  }
});

test('the sheet is loaded before popup.js and knows each page', () => {
  assert.ok(html.indexOf('src="popup-sheet.js"') > 0 && html.indexOf('src="popup-sheet.js"') < html.indexOf('src="popup.js"'));
  for (const f of ['bulk-apply.html', 'daily-job-search.html', 'audit.html', 'debug-settings.html']) {
    assert.ok(sheet.includes("'" + f + "'"), f);
    assert.ok(fs.existsSync(path.join(root, f)), f + ' exists');
  }
  assert.ok(/html\.jg-sheet-open:not\(\.jg-panel\) body \{ width: 780px/.test(read('popup-tabs.css')), 'the popup widens while a page is shown');
});

test('Debug Console and Debug Report are one entry with two views', () => {
  const footer = html.slice(html.indexOf('class="popup-footer"'), html.indexOf('</section>', html.indexOf('class="popup-footer"')));
  const shown = [...footer.matchAll(/<button id="(\w+)"[^>]*>([^<]+)</g)].filter((m) => !/\shidden[\s>]/.test(m[0])).map((m) => m[2].trim());
  assert.deepEqual(shown, ['Bulk Apply', 'Daily Job Search', 'Debug']);
  assert.match(sheet, /label: 'Report', node: report/);
  assert.match(sheet, /label: 'Console', file: PAGES\.console\.file/);
  // The old id is still in the page for the code that listens to it.
  assert.ok(html.includes('id="showDebugReportBtn"'));
});

test('the sheet lends a popup element and puts it back where it was', () => {
  // A small DOM, enough for open() and close().
  const mk = (tag) => {
    const n = { tagName: tag, children: [], parentNode: null, hidden: false, attrs: {}, listeners: {}, _cls: new Set(),
      classList: { add: (c) => n._cls.add(c), remove: (c) => n._cls.delete(c), contains: (c) => n._cls.has(c) },
      setAttribute: (k, v) => { n.attrs[k] = v; }, getAttribute: (k) => n.attrs[k],
      addEventListener: (t, f) => { n.listeners[t] = f; },
      append: (...xs) => xs.forEach((x) => n.appendChild(x)),
      appendChild: (x) => { if (x.parentNode) x.parentNode.children.splice(x.parentNode.children.indexOf(x), 1); n.children.push(x); x.parentNode = n; return x; },
      insertBefore: (x, ref) => { if (x.parentNode) x.parentNode.children.splice(x.parentNode.children.indexOf(x), 1); n.children.splice(n.children.indexOf(ref), 0, x); x.parentNode = n; return x; },
      remove: () => { if (n.parentNode) { n.parentNode.children.splice(n.parentNode.children.indexOf(n), 1); n.parentNode = null; } },
      focus: () => {}, get firstChild() { return n.children[0] || null; } };
    Object.defineProperty(n, 'className', { set: (v) => { n._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }, get: () => [...n._cls].join(' ') });
    return n;
  };
  const body = mk('body'), htmlEl = mk('html'), home = mk('div'), report = mk('div'), after = mk('div');
  report.classList.add('hidden');
  home.append(report, after);
  let shownReport = 0;
  const win = { document: { body, documentElement: htmlEl, activeElement: null, createElement: mk, createComment: () => mk('#comment'),
    getElementById: (id) => (id === 'debugReportPanel' ? report : null) },
    chrome: { runtime: { getURL: (f) => 'chrome-extension://x/' + f } }, atsTailor: { showDebugReport: () => { shownReport++; } } };
  new Function('window', sheet.replace("typeof window !== 'undefined' ? window : globalThis", 'window'))(win);
  const S = win.JGSheet;

  S.debug();
  assert.ok(S.isOpen());
  assert.ok(htmlEl.classList.contains('jg-sheet-open'));
  assert.notEqual(report.parentNode, home, 'the report is in the sheet');
  assert.ok(!report.classList.contains('hidden'));
  assert.equal(shownReport, 1, 'and it is filled when shown');
  const frames = () => JSON.stringify(body.children[0], (k, v) => (k === 'parentNode' || k === 'firstChild' ? undefined : v)).match(/chrome-extension:\/\/x\/[\w-]+\.html/g) || [];
  assert.deepEqual(frames(), [], 'the console page is not loaded until it is asked for');
  const seg = body.children[0].children[0].children.find((c) => c.classList.contains('jg-sheet-seg'));
  seg.children[1].listeners.click();
  assert.deepEqual(frames(), ['chrome-extension://x/debug-settings.html']);

  S.close();
  assert.ok(!S.isOpen());
  assert.equal(body.children.length, 0);
  assert.ok(!htmlEl.classList.contains('jg-sheet-open'));
  assert.deepEqual(home.children, [report, after], 'back in its place, before its old neighbour');
  assert.ok(report.classList.contains('hidden'), 'and hidden again, as it was');

  S.page('bulk');
  assert.deepEqual(frames(), ['chrome-extension://x/bulk-apply.html']);
  S.close();
});

test('the working copy of the popup runs out of sight, and what it opens for you appears beside the job', () => {
  const ctl = read('bulk-controller.js');
  const launch = ctl.slice(ctl.indexOf('async function _launchRunner'), ctl.indexOf('/** The posting has loaded'));
  assert.match(launch, /quiet \? await quiet\.open\(url\) : await chrome\.tabs\.create\(/);
  assert.ok(/importScripts\('quiet-tab\.js'\)/.test(read('background.js')), 'the quiet window is available to the background');
  const runner = read('bulk-runner.js');
  assert.match(runner, /chrome\.tabs\.get\(tabId\)\.then\(\(t\) => Object\.assign\(p, \{ windowId: t\.windowId \}\)\)/);
});
