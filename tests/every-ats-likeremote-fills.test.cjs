// EVERY ATS LIKEREMOTE FILLS IS ONE JOB GENIE KNOWS (29 Nov).
//
// LikeRemote v0.4.100 fills 35 application sites. Job Genie already knew
// most; the rest are recognised now, the page script loads on them, and
// the form filler treats them as application sites. Lever, Ashby and
// Rippling stay as you set them: Apply for me and Bulk Apply only.
//
// Two kinds of form those sites use are filled properly too: a <select>
// hidden behind a chosen.js box (softgarden), and a list that only fills
// after another choice (TRAFFIT's city after its country).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

global.window = global;
require(path.join(DIR, 'ats-platforms.js'));
const A = global.ATSPlatforms;

// ---- recognised, by the host each site really uses
const SITES = [
  ['heyrecruit', 'https://acme.heyrecruit.de/jobs/123'],
  ['hibob', 'https://acme.careers.hibob.com/jobs/123'],
  ['hrmanager', 'https://candidate.hr-manager.net/ApplicationInit.aspx?cid=1&ProjectId=2'],
  ['isolved', 'https://acme.isolvedhire.com/jobs/123'],
  ['jobylon', 'https://emp.jobylon.com/jobs/123-acme-data-analyst/'],
  ['manatal', 'https://acme.careers-page.com/job/123'],
  ['revolutpeople', 'https://acme.people-jobs.com/jobs/123'],
  ['revolutpeople', 'https://acme.revolutpeople.com/careers/123'],
  ['softgarden', 'https://acme.softgarden.io/job/123/Data-Analyst'],
  ['talemetry', 'https://apply.talemetry.com/acme/apply/123'],
  ['teamdash', 'https://acme.teamdash.com/p/job/123'],
  ['traffit', 'https://acme.traffit.com/public/an/123'],
  ['connexys', 'https://acme.my.salesforce-sites.com/apex/cxsrec__cxsApply?vacancy=1'],
  ['careercockpit', 'https://candidatecareercockpit-a3r1eyssyw.dispatcher.hana.ondemand.com/index.html'],
  ['zohorecruit', 'https://acme.zohorecruit.eu/jobs/Careers/123'],
  ['zohorecruit', 'https://acme.zohorecruit.com.au/jobs/Careers/123'],
  ['workday', 'https://acme.wd3.myworkdayjobs-impl.com/en-US/External/job/1'],
  ['oracle', 'https://acme.fa.em2.oraclecloud.eu/hcmUI/CandidateExperience/en/sites/CX/job/1'],
  ['jobvite', 'https://apply.app.jobvite.com/acme/1'],
];
for (const [want, url] of SITES) {
  const u = new URL(url);
  t(want + ': ' + u.hostname, A.detect(u.hostname, url) === want, A.detect(u.hostname, url));
}
// ---- and never a look-alike or an unrelated page on the same service
for (const url of ['https://acme.my.salesforce-sites.com/somepage', 'https://otherapp-abc.dispatcher.hana.ondemand.com/',
  'https://candidatecareercockpit-x.dispatcher.hana.ondemand.com.evil.example/', 'https://softgarden.io.evil.example/job/1',
  'https://jobs.lever.co/acme/1', 'https://jobs.ashbyhq.com/acme/1', 'https://ats.rippling.com/acme/jobs/1']) {
  const u = new URL(url);
  t('not claimed: ' + url, A.detect(u.hostname, url) === '', A.detect(u.hostname, url));
}

// ---- the page script loads there, and the form filler counts them as application sites
const man = JSON.parse(read('manifest.json'));
const pageMatches = man.content_scripts.filter((c) => c.js.includes('content.js')).flatMap((c) => c.matches);
const covered = (url) => pageMatches.some((p) => {
  const m = /^(\*|https?):\/\/([^/]+)(\/.*)$/.exec(p);
  if (!m) return false;
  const u = new URL(url);
  const host = m[2];
  const hostOk = host.startsWith('*.') ? (u.hostname === host.slice(2) || u.hostname.endsWith(host.slice(1))) : u.hostname === host;
  const pathRe = new RegExp('^' + m[3].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  return hostOk && pathRe.test(u.pathname + u.search);
});
for (const [want, url] of SITES) t('the page script loads on ' + want + ' (' + new URL(url).hostname + ')', covered(url), url);
t('...and still never on Lever, Ashby or Rippling', !pageMatches.some((p) => /lever\.co|ashbyhq\.com|rippling/.test(p)), 'injected');
const ctl = read('autofill-controller.js');
for (const d of ['heyrecruit.de', 'careers.hibob.com', 'hr-manager.net', 'isolvedhire.com', 'jobylon.com', 'careers-page.com', 'people-jobs.com',
  'revolutpeople.com', 'softgarden.io', 'talemetry.com', 'teamdash.com', 'traffit.com', 'myworkdayjobs-impl.com', 'oraclecloud.eu', 'zohorecruit.eu']) {
  t('the form filler counts ' + d + ' as an application site', ctl.includes("'" + d + "'"), d);
}

// ---- a Google Form, only when it is a job application
const bg = read('background.js');
t('a Google Form is not refused outright by the background', /docs\.google\.com' && \/\^\\\/forms\\\//.test(bg), 'background');
const words = (() => { const m = /const JOB_FORM_WORDS = (\/.*\/i);/.exec(ctl); return m ? eval(m[1]) : null; })();
t('...the page script lets it in only when its title says job application', !!words && /if \(_isGoogleJobForm\(\)\) return false;/.test(ctl), 'gate');
if (words) {
  for (const s of ['Job Application - Acme', 'Apply for Data Analyst', 'Internship 2027 applicants', 'Graduate Recruitment Form', 'Upload your CV'])
    t('  a job form: ' + s, words.test(s), s);
  for (const s of ['Customer satisfaction survey', 'Team lunch RSVP', 'Quiz: chapter 3', 'Event registration'])
    t('  not a job form: ' + s, !words.test(s), s);
}
t('the rest of docs.google.com stays off limits', /'docs\.google\.com'/.test(ctl) && /'docs\.google\.com'/.test(bg), 'denylist');

// ---- chosen.js and a list that fills after another choice
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (!JSDOM) { console.log('  SKIP  form checks (jsdom not installed)'); return finish(); }
(async () => {
  const html = '<form>'
    + '<label for="ctry">Country *</label>'
    + '<select id="ctry" name="dynamic_form[country]" class="location-select country" style="display:none"><option value="">Select</option><option value="FR">France</option><option value="IE">Ireland</option><option value="GB">United Kingdom</option></select>'
    + '<div class="chosen-container chosen-container-single" id="ctry_chosen"><a class="chosen-single"><span>Select</span></a><div class="chosen-drop"><ul class="chosen-results"></ul></div></div>'
    + '<label for="city">City *</label><select id="city" name="dynamic_form[city]"><option value="">Select</option></select>'
    + '</form>';
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  const w = dom.window, d = w.document;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = function () {
    return this.style && this.style.display === 'none' ? { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 } : { width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 };
  };
  // A stand-in for chosen.js: opens on mousedown, takes a row on mouseup.
  const sel = d.getElementById('ctry'), box = d.getElementById('ctry_chosen');
  let chosenTook = 0;
  box.addEventListener('mousedown', () => {
    box.classList.add('chosen-with-drop');
    box.querySelector('.chosen-results').innerHTML = Array.from(sel.options).map((o, i) => '<li class="active-result" data-option-array-index="' + i + '">' + o.textContent + '</li>').join('');
  });
  box.querySelector('.chosen-results').addEventListener('mouseup', (e) => {
    const li = e.target.closest('li[data-option-array-index]');
    if (!li) return;
    chosenTook++;
    sel.selectedIndex = Number(li.getAttribute('data-option-array-index'));
    box.querySelector('.chosen-single span').textContent = sel.options[sel.selectedIndex].textContent;
    box.classList.remove('chosen-with-drop');
  });
  // The city list fills a moment after the country is chosen.
  sel.addEventListener('change', () => setTimeout(() => {
    const city = d.getElementById('city');
    city.innerHTML = '<option value="">Select</option>' + (sel.value === 'IE' ? ['Cork', 'Dublin', 'Galway'] : ['Paris']).map((c) => '<option value="' + c + '">' + c + '</option>').join('');
  }, 600));
  w.eval(read('autofill-core.js'));
  await w.AutofillCore.fillContainer(d, { first_name: 'Max', country: 'Ireland', city: 'Dublin', location: 'Dublin, Ireland' }, {});
  t('the select behind a chosen.js box is filled', sel.value === 'IE', sel.value);
  t('...and the box shows it', box.querySelector('.chosen-single span').textContent === 'Ireland', box.querySelector('.chosen-single span').textContent);
  t('...chosen took the row itself', chosenTook === 1, chosenTook);
  t('the city list that loads after the country is answered', d.getElementById('city').value === 'Dublin', d.getElementById('city').value);
  finish();
})();
function finish() { console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0); }
