// The CV header holds at most two contact lines that each fit the page,
// keeps "no sponsorship needed", and reads Workday's "UK - London".
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const log = console.log; console.log = () => {};
const D = require(path.join(DIR, 'docx-generator.js'));
const R = require(path.join(DIR, 'recruiter-audit.js'));
console.log = log;
let JSZip; try { JSZip = require('jszip'); } catch (e) {}

const loc = (where) => R.ensureTruthfulLocation('Max Okafor\nVP\nDublin, Ireland  |  +353 087 426 1508  |  max@gmail.com\n', 'Dublin, Ireland', where, 'EU citizen', {}).text.split('\n')[2];
t('"Uk - London, IN" is London, United Kingdom', /Relocating to London, United Kingdom  \|/.test(loc('Uk - London, IN')), loc('Uk - London, IN'));
t('"UK - London" too', /Relocating to London, United Kingdom/.test(loc('UK - London')));
t('"Hybrid - London, England, United Kingdom; Manchester" too', /Relocating to London, United Kingdom/.test(loc('Hybrid - London, England, United Kingdom; Manchester')));
t('"Berlin, Germany (Hybrid)" is still Berlin, Germany', /Relocating to Berlin, Germany/.test(loc('Berlin, Germany (Hybrid)')));
t('a job in your own country needs no note', !/Relocating/.test(loc('Cork, Ireland')));

const cv = ['Maxmilliam Okafor', 'VP, Advanced Development Floor Care',
  'Dublin, Ireland  |  Relocating to London, United Kingdom  |  +353 087 426 1508  |  maxokafordev@gmail.com  |  EU citizen, no visa sponsorship needed',
  'https://linkedin.com/in/maxokafor  |  https://github.com/MaxmilliamOkafor  |  https://maxmilliamlabs-ai.web.app', '',
  'PROFESSIONAL SUMMARY', 'Software engineer.', '', 'PROFESSIONAL EXPERIENCE', 'Meta  |  January 2023 - Present', 'Software Engineer  |  Dublin, Ireland', '• Did things.'].join('\n');
const short = ['Ann Lee', 'Analyst', 'Dublin, Ireland  |  +353 087 426 1508  |  ann@x.ie', 'https://linkedin.com/in/annlee', '', 'PROFESSIONAL SUMMARY', 'Analyst.'].join('\n');

(async () => {
  if (!JSZip) { console.log('SKIP docx checks: jszip not installed'); }
  else {
    const header = async (text) => {
      const r = D.fromCvText(text, { name: 'cv', filename: 'cv.docx' });
      const b64 = typeof r === 'string' ? r : (r.base64 || r.docx);
      const zip = await JSZip.loadAsync(Buffer.from(b64, 'base64'));
      const xml = await zip.file('word/document.xml').async('string');
      const rels = await zip.file('word/_rels/document.xml.rels').async('string');
      const paras = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map((p) => (p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join(''));
      const end = paras.findIndex((p) => p === '');
      return { lines: paras.slice(2, end), rels };
    };
    const h = await header(cv);
    t('the header is two lines', h.lines.length === 2, JSON.stringify(h.lines));
    t('the right to work reads "EU work authorised"', h.lines.some((l) => /\|  ?EU work authorised$/.test(l) || /EU work authorised/.test(l)) && !h.lines.some((l) => /visa sponsorship/i.test(l)), JSON.stringify(h.lines));
    t('LinkedIn keeps https:// for the ATS profile check', h.lines.some((l) => /https:\/\/linkedin\.com\/in\/maxokafor/.test(l)));
    t('every link still opens the full address', /Target="https:\/\/github\.com\/MaxmilliamOkafor"/.test(h.rels) && /Target="https:\/\/maxmilliamlabs-ai\.web\.app"/.test(h.rels));
    t('the phone keeps the format job sites read', h.lines.some((l) => l.includes('+353 087 426 1508')));
    t('the right to work is said once', h.lines.join(' ').split(/citizen|sponsorship/i).length <= 3);
    const s2 = await header(short);
    t('a header that already fits is left as it was', s2.lines.length === 2 && s2.lines[0] === 'Dublin, Ireland  |  +353 087 426 1508  |  Email: ann@x.ie', JSON.stringify(s2.lines));
  }
  // The follow-up asks Apollo when only a stand-in inbox is in To.
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(pop)[0];
  // Irish and British citizens for a UK or Irish job.
  const uk = cv.replace('EU citizen, no visa sponsorship needed', 'Irish citizen, full right to work in the UK and Ireland');
  if (JSZip) {
    const r = D.fromCvText(uk, { name: 'cv', filename: 'cv.docx' });
    const zip = await JSZip.loadAsync(Buffer.from(r.base64, 'base64'));
    const xml = await zip.file('word/document.xml').async('string');
    t('Irish citizen for a UK job reads "UK & Ireland work authorised" or, short of room, "UK & Irish work rights"', /UK &amp; Ireland work authorised|UK &amp; Irish work rights/.test(xml));
  }
  t('a careers@ stand-in in To does not stop Apollo finding the person', /if \(!this\.followupToTaken\(\)\) \{\s*const held = await this\.followupApolloNow\(ctx\);/.test(auto));
  t('nor on Send follow-up or Open in Gmail', /if \(!test && !this\.followupToTaken\(\)\) \{/.test(pop) && /if \(!auto && !this\.followupToTaken\(\)\) \{/.test(pop));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
