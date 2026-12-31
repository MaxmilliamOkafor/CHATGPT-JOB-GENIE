// HOLAFLY ON TEAMTAILOR, 25 DEC 2026 (3.13.92, live): careers.holafly.com is
// Teamtailor on the employer's own address. Job Genie never loaded its page
// script there (no tailoring, no CV in the required upload), the form page
// has no description, and "This is a Hybrid position, are you comfortable
// with that?" was left empty.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let JSDOM = null; try { JSDOM = require('/tmp/testdeps/node_modules/jsdom').JSDOM; } catch (e) { try { JSDOM = require('jsdom').JSDOM; } catch (e2) {} }
const skip = !JSDOM;
const FORM = `<h1>Data Architect</h1><form id="job-application-form" action="https://careers.holafly.com/applications">
  <input name="candidate[first_name]"><input name="candidate[email]">
  <input type="file" id="candidate_resume_remote_url" accept=".pdf">
  <input type="hidden" name="candidate[job_applications_attributes][0][job_id]" value="8042430"></form>`;
function site(html, url) {
  const d = new JSDOM(html, { url: url || 'https://careers.holafly.com/jobs/8042430-data-architect/applications/new', runScripts: 'outside-only' });
  d.window.chrome = { runtime: { sendMessage: (msg) => { d.window.__sent = msg; } } };
  d.window.eval(read('careers-site-form.js'));
  return d.window;
}

test('a Teamtailor form on the employer\'s own domain loads Job Genie there', { skip }, () => {
  const w = site(FORM);
  assert.equal(w.__sent && w.__sent.action, 'JG_CAREERS_SITE_FORM');
  assert.ok(!site('<form action="/subscribe"><input name="candidate_email"><input type="file"></form>').__sent, 'another form is not one');
});

test('the posting is the form\'s address without /applications/new', { skip }, () => {
  const w = site('<p>x</p>');
  const p = w.JGCareersSiteForm.postingPathOf;
  assert.equal(p('/jobs/8042430-data-architect/applications/new'), '/jobs/8042430-data-architect');
  assert.equal(p('/en/jobs/8042430-data-architect/applications'), '/en/jobs/8042430-data-architect');
  assert.equal(p('/jobs/8042430-data-architect'), '');
  assert.equal(p('/careers/apply'), '');
  // Breezy (zerohash, 25 Dec 2026)
  assert.equal(p('/p/cd390cdcd5ca-core-architect-integration-lead-applied-ai/apply'), '/p/cd390cdcd5ca-core-architect-integration-lead-applied-ai');
  assert.equal(p('/p/cd390cdcd5ca-core-architect-integration-lead-applied-ai'), '');
});

test('the page script reads that posting from its own page', () => {
  const c = read('content.js');
  assert.ok(/postingPathOf\(window\.location\.pathname\)[\s\S]{0,700}fromJobPostingLd\(doc\)/.test(c));
  assert.ok(/TELECOMMUTE[\s\S]{0,200}' - Remote'/.test(c), 'a remote posting stays remote');
});

test('the posting page carries the whole job', { skip }, () => {
  const d = new JSDOM(fs.readFileSync(path.join(__dirname, 'fixtures', 'teamtailor-holafly', 'job-page.html'), 'utf8'), { runScripts: 'outside-only' });
  d.window.eval(read('ats-platforms.js'));
  const ld = d.window.ATSPlatforms.fromJobPostingLd(d.window.document);
  assert.equal(ld.title, 'Data Architect');
  assert.equal(ld.company, 'Holafly');
  assert.match(ld.location, /Dublin/);
  assert.ok(ld.description.length > 2000, String(ld.description.length));
});

test('a question after a comma lead-in is answered', { skip }, async () => {
  const d = new JSDOM(`<!doctype html><body><form>
    <div><label for="a">This is a Hybrid position, are you comfortable with that?*</label><input id="a" type="text"></div>
    <div><label for="b">Our team is in Dublin, can you work from the office twice a week?</label><input id="b" type="text"></div>
    <div><label for="c">Tell us, in a few lines, about a hard problem you solved</label><textarea id="c"></textarea></div>
  </form>`, { url: 'https://careers.holafly.com/jobs/1/applications/new', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window;
  w.Element.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.eval(read('autofill-core.js'));
  const P = { first_name: 'Alex', last_name: 'Test', email: 'a@example.com', city: 'Dublin', country: 'Ireland', authorized_countries: ['Ireland'] };
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(w.document.getElementById('a').value, 'Yes');
  assert.equal(w.document.getElementById('b').value, 'Yes');
  assert.notEqual(w.document.getElementById('c').value, 'Yes', 'a written question is not a Yes');
});

// The CV went to Teamtailor's storage and its link into
// candidate[resume_remote_url]; the file box was emptied and the name shown
// outside its scope. Job Genie said "Your CV is not attached".
function teamtailorField(linkAfterMs, staleLink) {
  const attachments = require(path.join(ROOT, 'document-attachments.js'));
  const file = { name: 'Maxmilliam_Okafor_Data_Architect_CV.pdf', size: 41000, lastModified: 42, type: 'application/pdf' };
  const link = { type: 'text', value: staleLink ? 'https://teamtailor-production.s3.eu-west-1.amazonaws.com/tmpuploads/1/maxmilliam_okafor_data_architect_cv.pdf' : '' };
  const form = { tagName: 'FORM', querySelectorAll: (sel) => (/input:not\(\[type="file"\]\)/.test(sel) ? [link] : []) };
  const scope = {
    tagName: 'DIV', className: '', textContent: 'Upload CV',
    parentElement: form,
    querySelector(sel) { return /alert|error|busy|progressbar/.test(sel) ? null : null; },
    querySelectorAll(sel) { return sel === 'input[type="file"]' ? [input] : []; },
  };
  const input = {
    accept: '.pdf', files: [], dataset: {}, parentElement: scope, disabled: false, form,
    getAttribute() { return null; }, removeAttribute() {},
    dispatchEvent() {
      setTimeout(() => { input.files = []; }, 0);
      if (!staleLink) setTimeout(() => { link.value = 'https://teamtailor-production.s3.eu-west-1.amazonaws.com/tmpuploads/7daa/maxmilliam_okafor_data_architect_cv.pdf'; }, linkAfterMs);
    },
  };
  const doc = {
    querySelectorAll: () => [input],
    defaultView: { Event: class { constructor(type) { this.type = type; } }, DataTransfer: class { constructor() { this.files = []; this.items = { add: (f) => this.files.push(f) }; } } },
  };
  return { attachments, file, doc };
}
test('a CV Teamtailor stored and linked counts as attached', async () => {
  const f = teamtailorField(1500);
  const r = await f.attachments.replace({ doc: f.doc, file: f.file, kind: 'cv', matches: () => true });
  assert.equal(r.success, true, r.message);
  assert.equal(r.confirmation, 'stored');
});
test('a link that was already there before the write proves nothing', async () => {
  const f = teamtailorField(0, true);
  const r = await f.attachments.replace({ doc: f.doc, file: f.file, kind: 'cv', matches: () => true });
  assert.equal(r.success, false);
});

// Holafly's CV kept "optimising for response times and scalability" in place
// of "serving billions of requests daily": the restore was refused while the
// CV was over 990 words, and a later step then made the room.
test('a bullet held back by the word limit comes back once there is room', () => {
  global.window = global;
  require(path.join(ROOT, 'jd-requirements.js')); try { require(path.join(ROOT, 'keyword-taxonomy.js')); } catch (e) {}
  const P = require(path.join(ROOT, 'cv-polish.js'));
  const F = path.join(__dirname, 'fixtures');
  const p = JSON.parse(fs.readFileSync(path.join(F, 'live-24dec', 'profile.json'), 'utf8'));
  const exp = [].concat(p.professional_experience || []);
  const prof = [p.skills, JSON.stringify(exp), JSON.stringify(p.relevant_projects || [])].map((x) => (typeof x === 'string' ? x : x ? JSON.stringify(x) : '')).join(' ');
  const r = P.lastChecks(fs.readFileSync(path.join(F, 'teamtailor-holafly', 'cv-writer.txt'), 'utf8'), fs.readFileSync(path.join(F, 'teamtailor-holafly', 'letter.txt'), 'utf8'),
    { posting: fs.readFileSync(path.join(F, 'teamtailor-holafly', 'jd.txt'), 'utf8'), company: 'Holafly', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  for (const own of ['serving billions of requests daily', 'advertiser bid history', 'replacing 4 conflicting sources']) assert.ok(r.cv.includes(own), own);
  assert.ok(r.cv.split(/\s+/).filter(Boolean).length <= 990);
  const again = P.lastChecks(r.cv, r.letter, { posting: fs.readFileSync(path.join(F, 'teamtailor-holafly', 'jd.txt'), 'utf8'), company: 'Holafly', profileText: prof, showCertifications: false, signOff: 'Warm regards,' });
  assert.equal(again.cv, r.cv, 'a further pass changes nothing');
});

// The popup's "nothing is tailoring" answer came back while the page was
// tailoring on its own (an upload box starts it at the same moment).
test('"Not tailored yet" never covers a tailoring that is running', () => {
  const c = read('content.js');
  assert.ok(/st === 'needs-popup'\) \{ if \(!hasTriggeredTailor && !tailoringInProgress && !filesLoaded\) updateBanner\('Not tailored yet/.test(c));
});

// ZEROHASH ON BREEZY, 25 Dec 2026 (live): the form page keeps Breezy's
// "Application Submitted" heading, hidden, in its markup. Job Genie took
// the page for the thank-you page: "Not a job page", nothing tailored, no
// CV in the upload.
test('a hidden "Application Submitted" heading does not end the job', { skip }, () => {
  const c = read('content.js');
  const src = /\n  function jgShown\(el\) \{[\s\S]*?\n  \}\n/.exec(c);
  assert.ok(src, 'jgShown is there');
  assert.ok(/\[role="status"\]'\)\)\.filter\(jgShown\)\.map\(\(e\) => e\.textContent/.test(c), 'the job-page check reads shown headings');
  assert.ok(/\[role="status"\]'\)\)\.filter\(jgShown\)\.map\(el => el\.textContent/.test(c), 'the thank-you check reads shown headings');
  const d = new JSDOM(`<body><div class="submitted" style="display:none"><h1 id="done">Application Submitted</h1></div><h1 id="job">Core Architect &amp; Integration Lead</h1><div hidden><h2 id="h2">Thank you for applying</h2></div></body>`, { runScripts: 'outside-only' });
  d.window.eval(src[0] + ';window.jgShown=jgShown;');
  const $ = (id) => d.window.document.getElementById(id);
  assert.equal(d.window.jgShown($('done')), false);
  assert.equal(d.window.jgShown($('h2')), false);
  assert.equal(d.window.jgShown($('job')), true);
});

test('the posting finder is there on a job site where the page script came first', { skip }, () => {
  const d = new JSDOM('<p>x</p>', { url: 'https://zero-hash.breezy.hr/p/cd390cdcd5ca-x/apply', runScripts: 'outside-only' });
  d.window.chrome = { runtime: { sendMessage: () => {} } };
  d.window.__JG_CONTENT__ = true;
  d.window.eval(read('careers-site-form.js'));
  assert.equal(typeof (d.window.JGCareersSiteForm && d.window.JGCareersSiteForm.postingPathOf), 'function');
});

// ZEROHASH ON BREEZY (live): each work and school entry sits in one list
// item under a "Start date" label. Meta's company became "1 month", each
// degree got your start date, and the required office list stayed empty.
test('a Breezy history entry is left to its own filler, and the nearest office is picked', { skip }, async () => {
  const html = fs.readFileSync(path.join(__dirname, 'fixtures', 'breezy-zerohash-form.html'), 'utf8');
  const d = new JSDOM('<!doctype html><body>' + html, { url: 'https://zero-hash.breezy.hr/p/cd390cdcd5ca-x/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = d.window;
  w.Element.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.eval(read('autofill-core.js'));
  const P = { first_name: 'Alex', last_name: 'Test', email: 'a@example.com', city: 'Dublin', country: 'Ireland', citizenship: 'Ireland', notice_period: '1 month', _jobLocation: 'New York, NY, US - Remote' };
  await w.AutofillCore.fillContainer(w.document, P, {});
  for (const el of w.document.querySelectorAll('[ng-model^="candidatePosition"], [ng-model^="candidateSchool"]')) assert.equal(el.value, '', el.getAttribute('ng-model'));
  const sel = w.document.querySelector('select[name="cLocation"]');
  assert.equal(sel.selectedOptions[0].text, 'London, GB');
  w.close();
});

test('your saved letter in the box gives way to the tailored one', () => {
  const c = read('content.js');
  assert.ok(/current && current !== body && !ours && !isSavedLetter\(current\)/.test(c));
  const src = /\n  function isSavedLetter\(current\) \{[\s\S]*?\n  \}\n/.exec(c)[0];
  const f = new Function('jgSavedLetter', src + '; return isSavedLetter;');
  const saved = 'Maxmilliam Okafor\nDublin\n\nDear Hiring Manager,\n\nI\'m reaching out because the role you\'re hiring for feels like the perfect intersection of what I do best: solving complex technical problems.';
  const is = f(saved);
  assert.equal(is('Dear Hiring Manager,\n\nI\'m reaching out because the role you\'re hiring for feels like the perfect intersection of what I do best: solving complex technical problems.'), true);
  assert.equal(is('Dear zerohash team,\n\nI wrote this myself for you and it is long enough to count as a real letter that someone typed.'), false);
});

// ZEROHASH ON BREEZY (live): Breezy parses the attached PDF into Work
// History. "Meta Platforms, Inc." came back as no company, "Citigroup
// (Citi)" as "Citigroup Citi", and "Present" as this month.
test('the roles Breezy read out of the CV get your companies and no end date for your current job', { skip }, () => {
  const entry = (co, title, start, end) => '<li class="experience" ng-repeat="candidatePosition in candidate.work_history">'
    + '<input ng-model="candidatePosition.company_name" placeholder="Company" value="' + co + '">'
    + '<input ng-model="candidatePosition.title" placeholder="Title" value="' + title + '">'
    + '<input ng-model="candidatePosition.date_start" type="date" value="' + start + '">'
    + '<input ng-model="candidatePosition.date_end" type="date" value="' + end + '"></li>';
  const html = '<form><ul>' + entry('', 'Software Engineer', '2023-01-01', '2026-12-01') + entry('Solim Health', 'AI Product Manager', '2022-08-01', '2022-12-01')
    + entry('Citigroup Citi', 'Data Analyst', '2019-05-01', '2021-03-01') + entry('Citigroup Citi', 'Junior Analyst', '2017-08-01', '2019-04-01')
    + entry('Somewhere Else', 'Data Analyst', '2015-01-01', '2016-01-01') + '</ul></form>';
  const d = new JSDOM('<!doctype html><body>' + html, { url: 'https://zero-hash.breezy.hr/p/x/apply', runScripts: 'outside-only' });
  const w = d.window;
  w.eval(fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8'));
  const P = { professional_experience: [
    { company: 'Meta', title: 'Software Engineer', startDate: '2023-01', endDate: 'Present' },
    { company: 'Solim Health', title: 'AI Product Manager', startDate: '2022-08', endDate: '2022-12' },
    { company: 'Accenture', title: 'Solutions Architect', startDate: '2021-04', endDate: '2022-07' },
    { company: 'Citi', title: 'Data Analyst', startDate: '2019-05', endDate: '2021-03' },
    { company: 'Citi', title: 'Junior Analyst', startDate: '2017-08', endDate: '2019-04' } ] };
  const changed = w.AutofillCore.tidyParsedHistory(w.document, P);
  const v = (m) => Array.prototype.map.call(w.document.querySelectorAll('[ng-model="candidatePosition.' + m + '"]'), (e) => e.value);
  assert.deepStrictEqual(v('company_name'), ['Meta Platforms Inc', 'Solim Health', 'Citigroup Inc', 'Citigroup Inc', 'Somewhere Else']);
  assert.deepStrictEqual(v('date_end'), ['', '2022-12-01', '2021-03-01', '2019-04-01', '2016-01-01']);
  assert.equal(changed, 4);
  // What you change after that is yours.
  const meta = w.document.querySelector('[ng-model="candidatePosition.company_name"]');
  meta.value = 'Meta Platforms';
  assert.equal(w.AutofillCore.tidyParsedHistory(w.document, P), 0);
  assert.equal(meta.value, 'Meta Platforms');
});

// The form filler wrote the tailored letter into the box first, with its
// own line breaks; the paste then refused its own letter as "already has
// text in it" (zerohash, live 25 Dec 2026).
test('the tailored letter laid out differently in the box counts as already there', { skip }, () => {
  const c = read('content.js');
  const src = /\n  function pasteCoverLetterText\(text\) \{[\s\S]*?\n  \}\n/.exec(c)[0];
  const body = 'Dear zerohash team,\n\nI am applying for the Core Architect & Integration Lead role at zerohash because it builds on the work I did at Meta, where I build and maintain Python and C++ backend services.\n\nWarm regards,\nMaxmilliam Okafor';
  const run = (inBox) => {
    const d = new JSDOM('<!doctype html><textarea name="cCoverLetter" placeholder="Cover Letter"></textarea>');
    d.window.document.querySelector('textarea').value = inBox;
    const f = new Function('document', 'lazyRun', 'ohRun', 'isSavedLetter', 'Event', src + '; return pasteCoverLetterText;');
    const r = f(d.window.document, () => false, () => false, () => false, d.window.Event)(body);
    return { r, now: d.window.document.querySelector('textarea').value };
  };
  const relaid = run(body.replace(/\n+/g, ' '));
  assert.equal(relaid.r.success, true);
  const cut = run(body.slice(0, 230).replace(/\n+/g, '  '));
  assert.equal(cut.r.success, true);
  assert.equal(cut.now, body);
  // The last run's letter, kept in Breezy's draft: same opening, other wording after.
  const lastRun = run('Dear zerohash team,\n\nI am applying for the Core Architect & Integration Lead role at zerohash because it builds on the work I did at Meta, where I build and maintain Python and C++ backend services.\n\nAt Meta, I build services serving billions of requests daily.');
  assert.equal(lastRun.r.success, true);
  assert.equal(lastRun.now, body);
  const yours = run('Dear zerohash team, I typed this one myself because I wanted to say something different from the generated version, at length.');
  assert.equal(yours.r.success, false);
});
