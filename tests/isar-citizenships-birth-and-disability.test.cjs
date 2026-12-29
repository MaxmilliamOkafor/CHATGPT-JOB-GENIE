// ISAR AEROSPACE, live 29 Dec 2026: "Select your citizenship(s) (both present
// and past)" got one of three; "Country of birth" was your address; "Are you
// severely disabled?" (Disabled / No selection) was left open; and GitLab's CV
// listed "Roadmap" among the tools.
const path = require('path');
const { JSDOM } = require('jsdom');
let PASS = 0, FAIL = 0;
const eq = (n, got, want) => { const c = JSON.stringify(got) === JSON.stringify(want); c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + JSON.stringify(got))); };
const ALL = ['France', 'Germany', 'Ireland', 'United Kingdom', 'United States', 'United States Minor Outlying Islands'];
const page = (q, opts, multi) => '<form><label for="q" id="ql">' + q + '*</label><div class="select-shell"><div class="select__control"><div class="select__value-container"><input id="q" role="combobox" aria-expanded="false" aria-required="true" class="select__input"></div></div><div id="m"></div></div></form>'
  + '<script>window.OPTS=' + JSON.stringify(opts) + ';window.MULTI=' + !!multi + ';</' + 'script>';
function widget(w) {
  const d = w.document, q = d.getElementById('q'), m = d.getElementById('m'), vc = d.querySelector('.select__value-container');
  const picked = () => [...vc.querySelectorAll('.v')].map((x) => x.textContent);
  const draw = () => {
    q.setAttribute('aria-expanded', 'true');
    m.innerHTML = w.OPTS.filter((o) => picked().indexOf(o) === -1).map((o, i) => '<div role="option" class="select__option" id="react-select-q-option-' + i + '"></div>').join('');
    w.OPTS.filter((o) => picked().indexOf(o) === -1).forEach((o, i) => { m.children[i].textContent = o; });
  };
  const close = () => { q.setAttribute('aria-expanded', 'false'); m.innerHTML = ''; };
  // As Greenhouse has it: the list is drawn at the end of the page, and only a whole press opens it.
  d.body.appendChild(m);
  let down = false;
  const box = d.querySelector('.select__control');
  box.addEventListener('mousedown', () => { down = true; });
  box.addEventListener('mouseup', () => { if (down) draw(); down = false; });
  q.addEventListener('blur', close);
  m.addEventListener('click', (e) => {
    const o = e.target.closest('[role=option]'); if (!o) return;
    const s = d.createElement('div'); s.className = 'v ' + (w.MULTI ? 'select__multi-value__label' : 'select__single-value'); s.textContent = o.textContent;
    if (!w.MULTI) vc.querySelectorAll('.v').forEach((x) => x.remove());
    vc.insertBefore(s, q); close();
  });
  return picked;
}
const ME = { first_name: 'A', last_name: 'B', city: 'Lucan', country: 'Ireland', citizenship: 'EU Citizen', learned_preferences: { citizenships: ['Ireland', 'United States', 'United Kingdom'] } };
async function run(q, opts, multi, profile, before) {
  const dom = new JSDOM(page(q, opts, multi), { url: 'https://job-boards.eu.greenhouse.io/x/jobs/1', runScripts: 'dangerously', pretendToBeVisual: true });
  const w = dom.window;
  w.Element.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return w.document.body; } });
  w.eval(require('fs').readFileSync(path.join(__dirname, '../autofill-core.js'), 'utf8'));
  const picked = widget(w), el = w.document.getElementById('q'), A = w.AutofillCore;
  if (before) { const s = w.document.createElement('div'); s.className = 'v select__multi-value__label'; s.textContent = before; el.parentElement.insertBefore(s, el); }
  await A.fillCustomDropdown(el, A.answerFor(q, profile, {}), { question: q, profile });
  const out = picked().sort(); w.close(); return out;
}
(async () => {
  const C = 'Select your citizenship(s) (both present and past)';
  eq('all three citizenships', await run(C, ALL, true, ME), ['Ireland', 'United Kingdom', 'United States']);
  eq('one already there: the other two join it', await run(C, ALL, true, ME, 'Ireland'), ['Ireland', 'United Kingdom', 'United States']);
  eq('a country you chose yourself: left alone', await run(C, ALL, true, ME, 'France'), ['France']);
  eq('a list that takes one gets one', await run('Citizenship', ALL, false, ME), ['Ireland']);
  eq('country of birth is not your address', await run('Country of birth', ALL, true, ME), []);
  eq('country of birth, when your profile says it', await run('Country of birth', ALL, true, Object.assign({ country_of_birth: 'France' }, ME)), ['France']);
  const D = 'Are you severely disabled or equivalent to a severely disabled person?';
  eq('severely disabled: No selection', await run(D, ['No selection', 'Disabled'], false, ME), ['No selection']);
  eq('the same with a No in your profile', await run(D, ['No selection', 'Disabled'], false, Object.assign({ disability: 'No' }, ME)), ['No selection']);
  global.window = global;
  const A = require('../autofill-core.js');
  for (const q of ['City of birth', 'Place of birth', 'In which country were you born?', 'Where were you born?']) eq(q + ': yours to say', A.answerFor(q, ME, {}), '');
  eq('country of residence: still Ireland', A.answerFor('Country of residence', ME, {}), 'Ireland');
  const DEC = 'I hereby declare that I am legal of age and the information provided about my citizenship(s) is true, correct and complete. I also understand that false statements in this regard may render for refusal of the application or, in case of a successful application, for an immediate termination of employ';
  eq('the declaration is answered Yes', await run(DEC, ['Yes', 'No'], false, ME), ['Yes']);
  eq('...never with your country', A.answerFor(DEC, ME, {}), '');
  eq('"anything to declare?" is not a declaration', A.chooseOption('Do you have any conflicts of interest to declare?', ['Yes', 'No'], ME), '');
  const src = require('fs').readFileSync(path.join(__dirname, '../cv-polish.js'), 'utf8');
  eq('Roadmap is no tool', new RegExp(/const SUM_NOT_TOOL = \/(.*)\/i;/.exec(src)[1], 'i').test('Roadmap'), true);
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
