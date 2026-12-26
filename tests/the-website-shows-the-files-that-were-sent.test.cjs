// THE WEBSITE SHOWS THE FILES THAT WERE SENT.
//
// The website's Documents page reads the applications table, and only the
// website's own Apply flow wrote to it, so nothing the extension tailored
// and attached ever appeared there. Every build of the attached files now
// saves the same text against the job, and a confirmed submission marks it
// applied. Run here against a fake Supabase.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');

const db = { jobs: [], applications: [], profiles: [{ user_id: 'u1' }] };
const calls = [];
let signedIn = true;
global.chrome = { storage: { local: { get: async () => (signedIn ? { ats_session: { access_token: 'tok', user: { id: 'u1' } } } : {}) } } };
global.fetch = async (url, init) => {
  const u = new URL(url);
  const table = u.pathname.split('/').pop();
  const method = init.method;
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ method, table, auth: init.headers.Authorization, body });
  const filters = [...u.searchParams].filter(([k]) => !['select', 'limit'].includes(k)).map(([k, v]) => [k, v.replace(/^eq\./, '')]);
  const match = (r) => filters.every(([k, v]) => String(r[k]) === v);
  const ok = (data, status = 200) => ({ ok: true, status, json: async () => data, text: async () => (data == null ? '' : JSON.stringify(data)) });
  if (method === 'GET') return ok(db[table].filter(match).map((r) => ({ id: r.id })));
  if (method === 'POST') { const row = Object.assign({ id: table + (db[table].length + 1) }, body); db[table].push(row); return ok([{ id: row.id }], 201); }
  if (method === 'PATCH') {
    if (table === 'profiles' && 'cover_letter_style' in body) return { ok: false, status: 400, text: async () => 'column does not exist' };
    db[table].filter(match).forEach((r) => Object.assign(r, body)); return ok(null, 204);
  }
};
const DS = require(path.join(DIR, 'document-sync.js'));

(async () => {
  const job = { title: 'Senior Data Analyst', company: 'Checkout.com', url: 'https://boards.greenhouse.io/checkout/jobs/123?gh_src=abc&utm_source=li#app', location: 'London', description: 'SQL' };
  const r1 = await DS.save(job, { cv: 'CV v1', coverLetter: 'Letter v1' });
  t('the attached CV and letter are saved to your account', r1.saved && db.applications.length === 1 && db.applications[0].tailored_resume === 'CV v1' && db.applications[0].tailored_cover_letter === 'Letter v1', JSON.stringify(db.applications));
  t('...against the job, with tracking stripped from the link', db.jobs.length === 1 && db.jobs[0].url === 'https://boards.greenhouse.io/checkout/jobs/123' && db.jobs[0].title === 'Senior Data Analyst', JSON.stringify(db.jobs));
  t('...as you, never as anyone else', calls.every((c) => c.auth === 'Bearer tok') && db.jobs[0].user_id === 'u1' && db.applications[0].user_id === 'u1', 'wrong user');

  await DS.save(Object.assign({}, job, { url: 'https://boards.greenhouse.io/checkout/jobs/123?utm_campaign=x' }), { cv: 'CV v2', coverLetter: 'Letter v2' });
  t('re-tailoring updates the same row: the website shows the latest files', db.jobs.length === 1 && db.applications.length === 1 && db.applications[0].tailored_resume === 'CV v2' && db.applications[0].tailored_cover_letter === 'Letter v2', JSON.stringify(db.applications));
  t('a new application starts as pending', db.applications[0].status === 'pending', db.applications[0].status);

  await DS.markApplied('https://boards.greenhouse.io/checkout/jobs/123#done');
  t('a confirmed submission marks it applied, with the date', db.applications[0].status === 'applied' && !!db.applications[0].applied_at && db.jobs[0].status === 'applied', JSON.stringify(db.applications[0]));

  const n = calls.length;
  signedIn = false;
  const r3 = await DS.save(job, { cv: 'x' });
  t('signed out: nothing is sent and the run carries on', !r3.saved && calls.length === n, JSON.stringify(r3));
  signedIn = true;
  const r4 = await DS.saveLetterStyle({ template: 'block' });
  t('a website without the style column yet is not an error that stops anything', r4.saved === false, JSON.stringify(r4));

  // wired into every path that builds the attached files
  const popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
  const driver = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  t('the popup saves after building the DOCX', /DocumentSync\.save\(\{ title: j\.title[\s\S]{0,200}cv: this\.generatedDocuments\.cv, coverLetter: this\.generatedDocuments\.coverLetter/.test(popup), 'missing');
  t('the on-page tailoring saves the same text it attaches', /DocumentSync\.save\(jobInfo, \{ cv: cvTextOut, coverLetter: coverTextOut \}\)/.test(content), 'missing');
  t('a confirmed submit marks the application applied', /DocumentSync\.markApplied\(o\.jobUrl \|\| tab\.url\)/.test(driver), 'missing');
  t('loaded in the popup and on every page the content script runs', /<script src="document-sync.js"><\/script>/.test(fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8'))
    && manifest.content_scripts.some((cs) => cs.js.includes('document-sync.js') && cs.js.includes('content.js')), 'missing');

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
