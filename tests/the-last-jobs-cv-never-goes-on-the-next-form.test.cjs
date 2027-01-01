// IRIS, 31 DEC 2026 (LazyApply run, job 74). The CV made for Egis went onto
// IRIS's Ashby form and was sent: after an attach, a file that leaves its box
// is put back for two minutes, and that never looked at which job the page
// was on. LazyApply had moved the tab on. Also: files still waiting for their
// upload box never follow LazyApply's tab to another employer's site.
//   NODE_PATH=<dir with jsdom> node tests/the-last-jobs-cv-never-goes-on-the-next-form.test.cjs
const path = require('path');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const { JSDOM } = require('jsdom');
const Q = require('../bulk-queue.js');
global.BulkQueue = Q;
const P = require('../pending-attach.js');
const EGIS = 'https://jobs.smartrecruiters.com/oneclick-ui/company/EgisGroup/publication/b6e2c8eb-e492-4542-aa53-65e9d9a959dd?dcr_ci=EgisGroup';
const IRIS = 'https://jobs.ashbyhq.com/irissoftwaregroup/98cb0b19-a0a0-4e92-a4d1-943a7df8a895';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// keepAttached runs inside the page: the real function, on a page at this address.
async function keep(pageNow, attachedOn, steps) {
  const dom = new JSDOM('<form><label for="r">Resume</label><input type="file" id="r"></form>', { url: pageNow, runScripts: 'outside-only' });
  const w = dom.window, put = [];
  w.CSS = { escape: (s) => s };
  w.JobGenieAttachments = { isForeignUi: () => false, replace: async (o) => { put.push(o.file.name); return { success: true }; } };
  const r = w.eval('(' + P.keepAttached.toString() + ')')({ docs: { cv: { b64: Buffer.from('%PDF').toString('base64'), name: 'Me_Chef_de_Projets_VRD_CV.pdf' } }, ms: 60000, page: attachedOn });
  if (steps) await steps(dom, w);
  await wait(1900);
  w.close();
  return { r, put };
}
(async () => {
  let x = await keep(EGIS, EGIS);
  t('the same form still gets its file back', x.r.kept === true && x.put.length === 1, JSON.stringify(x));
  x = await keep(IRIS, EGIS);
  t("Egis's CV is not put on IRIS's form", x.r.kept === false && x.put.length === 0, JSON.stringify(x));
  x = await keep('https://jobs.smartrecruiters.com/oneclick-ui/company/Tieto2/publication/fa43f729-9d1f-44bc-8807-7af9c2117cdd', EGIS);
  t('nor on another job of the same job site', x.put.length === 0, JSON.stringify(x));
  x = await keep('https://apply.workable.com/eurostar/j/10A4644654/apply', 'https://apply.workable.com/european-dynamics/j/F083A4D96D/apply/');
  t('nor on another Workable job', x.put.length === 0, JSON.stringify(x));
  x = await keep(IRIS + '/application', IRIS + '/application', async (dom) => { dom.reconfigure({ url: 'https://jobs.ashbyhq.com/doit/f4296e0a-6686-4e5f-97d8-5090a3744963/application' }); });
  t('a page that turns into another job without loading stops it', x.r.kept === true && x.put.length === 0, JSON.stringify(x));

  const e = (url, lazy) => ({ url, host: new URL(url).hostname, lazy });
  t('waiting files: not onto the next job on another site', P.allowed(e(EGIS, true), IRIS) === false, 'allowed');
  t("waiting files in LazyApply's tab: a careers site's never follow to another employer's ATS", P.allowed(e('https://careers.acme.com/jobs/solution-architect', true), IRIS) === false, 'allowed');
  t('...but a careers page you apply on yourself still hands over to its ATS', P.allowed(e('https://careers.acme.com/jobs/solution-architect', false), IRIS) === true, 'refused');
  t('waiting files: not onto the next Workable job', P.allowed(e('https://apply.workable.com/j/F083A4D96D', true), 'https://apply.workable.com/j/5382BCBD1B') === false, 'allowed');
  t('...and the same Workable job at its form address still gets them', P.allowed(e('https://apply.workable.com/j/10A4644654', true), 'https://apply.workable.com/eurostar/j/10A4644654/apply/') === true, 'refused');
  t('the same Breezy job at its form address', Q.anotherPosting('https://a.breezy.hr/p/6de9a1643857-solution-engineer', 'https://a.breezy.hr/p/6de9a1643857-solution-engineer/apply') === false, 'another');
  t('two Breezy jobs', Q.anotherPosting('https://a.breezy.hr/p/6de9a1643857-solution-engineer', 'https://a.breezy.hr/p/a2df7a323499-operations-project-manager') === true, 'same');

  // The popup hands the page's address over with the files.
  const pop = require('fs').readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  t('the popup says which page the files went onto', /keepAttached, args: \[\{ docs: kept, ms: 120000, page: tab\.url \|\| '' \}\]/.test(pop), 'missing');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
