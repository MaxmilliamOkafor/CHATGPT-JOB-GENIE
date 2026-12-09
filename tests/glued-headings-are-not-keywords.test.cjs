// GLUED HEADINGS AND THE EMPLOYER'S OWN PEOPLE ARE NOT KEYWORDS.
// A Paddle posting scraped without line breaks ("The roleOur InfoSec
// team", "What you'll doLead") put roleOur, doLead and Paddlers in the
// keyword panel (4 Dec 2026). Real tools in internal caps stay.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'keyword-exclusions.js', 'jd-requirements.js']) require(path.join(DIR, f));
const J = global.JDRequirements;
const JD = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'paddle_staff_security.txt'), 'utf8');
const quiet = console.log; console.log = (...a) => { if (!/^\[/.test(String(a[0]))) quiet(...a); };
const got = J.extract(JD).requirements.map((r) => r.label);
const JUNK = ['roleOur', 'doLead', 'Paddlers', 'ExperienceAt'];
t('no glued heading or employer word is read from the posting', !got.some((k) => JUNK.includes(k)), JSON.stringify(got.filter((k) => JUNK.includes(k))));
for (const k of ['Okta', 'SentinelOne', 'Google Workspace', 'SOC 2', 'PCI DSS']) t('  keeps ' + k, got.includes(k), JSON.stringify(got));
const ai = ['roleOur', 'doLead', 'Paddlers', 'Okta', 'SIEM', 'EDR', 'Iru'];
const { kept } = J.filterAgainstPosting(ai, JD);
t('the same junk from the model is dropped', !kept.some((k) => JUNK.includes(k)), JSON.stringify(kept));
t('...and Okta, SIEM, EDR and Iru survive', ['Okta', 'SIEM', 'EDR', 'Iru'].every((k) => kept.includes(k)), JSON.stringify(kept));
const tools = J.extract('Requirements:\n- Experience with gRPC, PowerPoint, MongoDB, OpenTelemetry and pgAdmin.\n- Experience with iOS and macOS.').requirements.map((r) => r.label.toLowerCase());
t('real internal-caps tools still read (MongoDB, OpenTelemetry, pgAdmin, macOS)', ['mongodb', 'opentelemetry', 'pgadmin', 'macos'].every((k) => tools.some((x) => x.includes(k))), JSON.stringify(tools));
console.log = quiet;
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
