// THE COVER LETTER ATTACHES ON GREENHOUSE'S NEW FORM (Align, 6 Nov: the CV
// attached, the cover letter did not). The real extension, a page laid out
// as job-boards.greenhouse.io lays out "Resume/CV" and "Cover Letter" (each
// with Attach, Dropbox, Google Drive and Enter manually), and the popup's
// own attach. Then another tool switches the cover letter to "Enter
// manually", which drops the file; the letter is attached again.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/greenhouse-cover-letter-attaches.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const group = (id, label, req) => `<div class="file-upload" role="group" aria-labelledby="upload-label-${id}">
  <div class="upload-label" id="upload-label-${id}">${label}${req ? '<span aria-hidden="true">*</span>' : ''}</div>
  <div class="file-upload__wrapper" id="wrap-${id}">
    <div class="secondary-button"><label for="${id}" class="visually-hidden">Attach</label><input id="${id}" class="visually-hidden" type="file" accept=".pdf,.doc,.docx,.txt,.rtf"><button type="button">Attach</button></div>
    <button type="button">Dropbox</button><button type="button">Google Drive</button><button type="button" class="manual" data-for="${id}">Enter manually</button>
  </div>
  <p class="file-upload__filetypes">Accepted file types: pdf, doc, docx, txt, rtf</p>
</div>`;
const GH = `<!doctype html><html><head><title>Job Application for L3 Cloud Services Engineer at Align Communications</title></head><body>
<h1>L3 Cloud Services Engineer</h1><form id="application-form">
<div><label for="first_name">First Name*</label><input id="first_name" type="text"></div>
${group('resume', 'Resume/CV', true)}
${group('cover_letter', 'Cover Letter', false)}
</form>
<script>
  // Greenhouse shows the file name and an X once a file is chosen, as the live form does.
  document.addEventListener('change', (e) => {
    const i = e.target; if (!i || i.type !== 'file' || !i.files.length) return;
    const g = i.closest('.file-upload'); let chip = g.querySelector('.chip');
    if (!chip) { chip = document.createElement('div'); chip.className = 'chip'; g.appendChild(chip); }
    chip.innerHTML = '<span>' + i.files[0].name + '</span><button type="button" aria-label="Remove file">×</button>';
  }, true);
  // "Enter manually": the file goes, a text box takes its place.
  window.enterManually = (id) => {
    const i = document.getElementById(id); const g = i.closest('.file-upload');
    const dt = new DataTransfer(); i.files = dt.files; const chip = g.querySelector('.chip'); if (chip) chip.remove();
    const t = document.createElement('textarea'); t.id = id + '_text'; t.value = 'I am writing to apply to Align46. I am excited to apply for this role.'; g.appendChild(t);
  };
</script></body></html>`;

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-ghcl-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://job-boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html', body: GH }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto('https://job-boards.greenhouse.io/align46/jobs/5290229007');
  await page.waitForTimeout(1500);
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://' + id + '/popup.html');
  await pop.waitForTimeout(1500);
  const cv = 'Max Okafor\nDublin, Ireland | max@example.com\n\nPROFESSIONAL EXPERIENCE\nMeta\nSoftware Engineer | Dublin\nJanuary 2023 - Present\n•  Built services in Python.\n\nTECHNICAL SKILLS\nProgramming: Python\n';
  const cl = 'Max Okafor\n\nDear Hiring Team,\n\nAt Meta, I built services in Python for the ads platform.\n\nKind regards,\nMax Okafor';
  const res = await pop.evaluate(async ({ cv, cl }) => {
    const [t] = await chrome.tabs.query({ url: 'https://job-boards.greenhouse.io/*' });
    const a = window.atsTailor;
    a._jobTabId = t.id; a._jobTabUrl = t.url;
    a.currentJob = { title: 'L3 Cloud Services Engineer', company: 'Align Communications', url: t.url, location: 'Colorado, USA', description: 'x' };
    a.generatedDocuments = { cv, coverLetter: cl, cvFileName: 'Maxmilliam_Okafor_L3_Cloud_Services_Engineer_CV', coverFileName: 'Maxmilliam_Okafor_L3_Cloud_Services_Engineer_Cover_Letter', keywords: { all: [] } };
    const r = await a.attachBothDocuments();
    return { cv: r && r.cv && r.cv.success, cover: r && r.cover && r.cover.success, coverMsg: r && r.cover && r.cover.message };
  }, { cv, cl });
  await page.waitForTimeout(800);
  const files = () => page.evaluate(() => ({ cv: (document.getElementById('resume').files[0] || {}).name || '', cover: (document.getElementById('cover_letter').files[0] || {}).name || '' }));
  const f1 = await files();
  // PDF first since 25 Nov: this field takes PDF.
  check('the CV attaches', /_CV\.pdf$/.test(f1.cv), JSON.stringify(f1));
  check('the cover letter attaches', /_Cover_Letter\.pdf$/.test(f1.cover), JSON.stringify([f1, res]));
  // Another autofill tool presses "Enter manually" on the cover letter.
  await page.evaluate(() => window.enterManually('cover_letter'));
  await page.waitForTimeout(6000);
  const f2 = await files();
  check('...and attaches again when another tool takes it off, as a PDF too', /_Cover_Letter\.pdf$/.test(f2.cover), JSON.stringify(f2));
  await ctx.close();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
