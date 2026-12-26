// "Mumbai, Hong Kong or London" (Jump Trading, 19 Dec 2026) printed
// "Relocating to Mumbai, Hong Kong": each offered place is read on its own,
// none is named when one is at home, else EU first, then the UK, then the first.
const path = require('path');
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = globalThis.RecruiterAudit;
const cv = 'Maxmilliam Okafor\nLead Data Analyst\nLucan, Co. Dublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com\n\nSUMMARY\nx';
const reloc = (loc) => (RA.ensureTruthfulLocation(cv, 'Lucan, Co. Dublin, Ireland', loc, 'EU citizen', {}).text.split('\n')[2].match(/Relocating[^|]*/) || [''])[0].trim();
const cases = [
  ['Mumbai, Hong Kong or London', 'Relocating to London, United Kingdom'],
  ['New York, NY or London', 'Relocating to London, United Kingdom'],
  ['London, UK or Berlin', 'Relocating to Berlin, Germany (EU citizen)'],
  ['Singapore or Hong Kong', 'Relocating to Singapore'],
  ['Dublin, Ireland or London', ''],
  // one place: unchanged
  ['London, United Kingdom', 'Relocating to London, United Kingdom'],
  ['Hybrid - London, England, United Kingdom; Manchester', 'Relocating to London, United Kingdom'],
  ['Berlin, Germany (Hybrid)', 'Relocating to Berlin, Germany (EU citizen)'],
  // cities listed with commas (Personio, 26 Dec 2026)
  ['Munich, Dublin', ''],
  ['Dublin, Ireland, Munich, Germany', ''],
  ['London, Munich', 'Relocating to Munich, Germany (EU citizen)'],
  ['New York, New York', 'Relocating to New York'],
  ['Pune, India', 'Relocating to Pune, India'],
  ['Remote', ''],
];
let pass = 0, fail = 0;
for (const [loc, want] of cases) {
  const got = reloc(loc);
  if (got === want) { pass++; console.log('ok', loc); } else { fail++; console.log('FAIL', loc, '=>', JSON.stringify(got), 'want', JSON.stringify(want)); }
}
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
