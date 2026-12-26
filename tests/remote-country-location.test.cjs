// Muck Rack "Senior Software Engineer, Search & AI", Remote (Bulgaria),
// 12 Dec 2026: the CV said "Relocating to Brussels, Bulgaria (EU citizen)"
// and the letter "As a EU citizen, I have the right to work in Belgium".
global.window = global; const fs = require('fs'); const path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
for (const f of ['location-db.js', 'universal-location-strategy.js', 'recruiter-audit.js', 'cv-polish.js']) (0, eval)(R(f));
let fail = 0; const t = (n, ok) => { console.log((ok ? 'ok ' : 'FAIL ') + n); if (!ok) fail++; };
const N = window.ATSLocationTailor.normalizeJobLocationForApplication;
t('Remote (Bulgaria) is Sofia, BG', N('Remote (Bulgaria)', 'Dublin, IE') === 'Sofia, BG');
t('Remote, BG is Sofia, BG (not Belgium)', N('Remote, BG', 'Dublin, IE') === 'Sofia, BG');
t('Romania is Bucharest (not Oslo)', N('Remote (Romania)', 'Dublin, IE') === 'Bucharest, RO');
t('Belgium still Brussels', N('Remote (Belgium)', 'Dublin, IE') === 'Brussels, BE');
const db = window.ATSLocationDB;
for (const [c, cap] of [['Greece', 'Athens'], ['Croatia', 'Zagreb'], ['Hungary', 'Budapest'], ['Slovakia', 'Bratislava'], ['Estonia', 'Tallinn'], ['Lithuania', 'Vilnius'], ['Latvia', 'Riga'], ['Luxembourg', 'Luxembourg'], ['Slovenia', 'Ljubljana'], ['Iceland', 'Reykjavík'], ['Ukraine', 'Kyiv'], ['Serbia', 'Belgrade']]) t(c + ' capital ' + cap, db.capitalFor(c) === cap);
t('two-letter codes are exact: RO is not Norway', db.toISO2('RO') === 'RO');
t('a typo still resolves: Germny', db.toISO2('Germny') === 'DE');
const cv = 'Maxmilliam Okafor\nSenior Software Engineer\nDublin, Ireland  |  Relocating to Brussels, Bulgaria (EU citizen)  |  +353 87 426 1508  |  maxokafordev@gmail.com\n\nPROFESSIONAL SUMMARY\nx';
const h = window.RecruiterAudit.ensureTruthfulLocation(cv, 'Dublin, Ireland', 'Remote (Bulgaria)', 'Irish');
t('remote job: no relocation line on the CV', !/Relocating|Brussels/.test(h.text));
const L = 'Dear Muck Rack team,\n\nI am applying for the role at Muck Rack.\n\nAs a EU citizen, I have the right to work in Belgium without visa sponsorship.\n\nYours sincerely,\nMaxmilliam Okafor';
const out = window.CvPolish.polishLetter(L, { jobLocation: 'Remote (Bulgaria)', company: 'Muck Rack' });
t('letter: "an EU"', /As an EU citizen/.test(out) && !/\ba EU\b/.test(out));
t('letter: right to work in Bulgaria', /right to work in Bulgaria/.test(out) && !/Belgium/.test(out));
const popup = R('popup.js'), content = R('content.js');
t('popup keeps the posting location for the header', /jdLocation: [^\n]*jobPlaceFor\(this\.currentJob/.test(popup) && /j\.rawLocation \|\| j\.location/.test(R('cv-polish.js')) && /this\.currentJob\.rawLocation = String/.test(popup));
t('page tailoring checks the header location too', /RecruiterAudit\.ensureTruthfulLocation\(cvTextOut/.test(content));
process.exit(fail ? 1 : 0);
