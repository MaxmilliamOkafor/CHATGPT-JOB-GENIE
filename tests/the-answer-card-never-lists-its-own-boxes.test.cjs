// Fenergo on Workable, 13 Dec 2026 (live): the "needs your answer" card
// listed "*Headline", then "Answer for *Headline", "Answer for Answer for
// *Headline"... 13 items for one empty field. The deep search for invalid
// fields walked into the card's own shadow root and took its answer boxes
// for questions on the form.
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP: jsdom not installed'); process.exit(0); }
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const dom = new JSDOM('<!doctype html><html><body><form><label for="h">*Headline</label><input id="h" aria-invalid="true"></form></body></html>', { pretendToBeVisual: true, runScripts: 'outside-only' });
const w = dom.window;
w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 10, top: 10, right: 210, bottom: 40, width: 200, height: 30 }; };
w.HTMLElement.prototype.scrollIntoView = function () {};
const deep = (root, sel, out) => { out.push(...root.querySelectorAll(sel)); for (const e of root.querySelectorAll('*')) if (e.shadowRoot) deep(e.shadowRoot, sel, out); return out; };
w.AutofillCore = {
  deepQueryAll: (d, sel) => deep(d, sel, []),
  labelFor: (el) => el.getAttribute('aria-label') || (el.id && w.document.querySelector('label[for="' + el.id + '"]') ? w.document.querySelector('label[for="' + el.id + '"]').textContent : ''),
};
w.eval(fs.readFileSync(path.join(__dirname, '..', 'field-guide.js'), 'utf8'));
const G = w.JGFieldGuide;
const n1 = G.show();
t('one empty field: one question', n1 === 1, n1);
// The card's own boxes turn red (required, empty) as the site's do.
const host = w.document.querySelector('[data-jg-field-guide]');
const own = host ? Array.from(host.shadowRoot.querySelectorAll('input, textarea, select')) : [];
own.forEach((e) => e.setAttribute('aria-invalid', 'true'));
t('the card has answer boxes of its own', own.length > 0, own.length);
const n2 = G.refresh();
t('...which are never listed as questions', n2 === 1, n2);
const n3 = G.refresh();
t('...however many times it refreshes', n3 === 1, n3);
G.clear();
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
