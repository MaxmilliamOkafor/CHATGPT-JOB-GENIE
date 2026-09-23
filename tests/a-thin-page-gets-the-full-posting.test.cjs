// A THIN PAGE GETS THE FULL POSTING FROM THE JOB BOARD.
//
// Reported: tailoring "Team Leader, SRE" stopped at Step 1. The page gave
// the title and location but almost none of the description, so keyword
// extraction found nothing (HTTP 422, "the text may not have loaded
// fully") and the run ended. Greenhouse, Lever and Ashby publish the whole
// posting for free, so a thin description is now completed from there.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const P = require(path.join(DIR, 'posting-check.js'));

const html = '<p><strong>What you bring</strong></p><ul><li>Kubernetes &amp; AWS</li><li>Terraform</li></ul><p>Remote&#39;s team</p>';
const escaped = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = P.htmlToText(escaped);
t('Greenhouse\'s escaped HTML becomes plain text with its bullets', /What you bring\n- Kubernetes & AWS\n- Terraform/.test(text) && /Remote's team/.test(text), JSON.stringify(text));

t('the posting is found from its own URL', JSON.stringify(P.locate('https://job-boards.greenhouse.io/remotecom/jobs/7654321')) === JSON.stringify({ board: 'greenhouse', token: 'remotecom', id: '7654321' }), 'no');
t('...from a board iframe on a company page', (P.locate('https://remote.com/careers/sre', ['https://boards.greenhouse.io/embed/job_app?for=remotecom&token=7654321']) || {}).token === 'remotecom', 'no');
t('...from gh_jid when the page names its Greenhouse board', JSON.stringify(P.locate('https://remote.com/careers?gh_jid=7654321', ['https://boards.greenhouse.io/embed/job_board/js?for=remotecom'])) === JSON.stringify({ board: 'greenhouse', token: 'remotecom', id: '7654321' }), JSON.stringify(P.locate('https://remote.com/careers?gh_jid=7654321', ['https://boards.greenhouse.io/embed/job_board/js?for=remotecom'])));
t('...and nothing is guessed for a page with no board', P.locate('https://example.com/jobs/1', []) === null, 'guessed');

(async () => {
  const seen = [];
  const fake = (u) => { seen.push(u); return Promise.resolve({ ok: true, status: 200, json: async () => ({ title: 'Team Leader, SRE', location: { name: 'Remote, EMEA' }, content: escaped }) }); };
  const r = await P.text('https://job-boards.greenhouse.io/remotecom/jobs/7654321', [], fake);
  t('the full text is read from Greenhouse\'s public feed', r.ok && /Kubernetes & AWS/.test(r.text) && seen[0] === 'https://boards-api.greenhouse.io/v1/boards/remotecom/jobs/7654321?content=true', JSON.stringify(r) + ' ' + seen[0]);

  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const i = pop.indexOf('await this.ensureFullDescription()');
  t('tailoring completes a thin description before extracting keywords', i > 0 && i < pop.indexOf('keywords = await this.performAIKeywordExtraction('), 'not wired');
  t('a full description is left as it is', /const full = d\.length >= 1500/.test(pop), 'always refetched');
  t('the worker answers the request', /JG_POSTING_TEXT/.test(fs.readFileSync(path.join(DIR, 'background.js'), 'utf8')), 'no handler');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  if (FAIL) process.exit(1);
})();
