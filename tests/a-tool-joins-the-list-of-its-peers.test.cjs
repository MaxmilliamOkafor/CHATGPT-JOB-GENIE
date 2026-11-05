// A TOOL THE POSTING LISTS GOES INTO THE BULLET THAT LISTS ITS PEERS.
//
// "Prometheus, Grafana, Loki, Tempo or Pyroscope" in the posting; the CV
// says "in Prometheus, Grafana and Datadog". Loki and Tempo join that
// list, before its last item, so the sentence still reads as written.
// Nothing is tacked onto the end of a bullet, a lone tool is not a list,
// and no bullet gains more than two.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(__dirname, '..', f));
const RA = global.RecruiterAudit;
const JD = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', n + '.txt'), 'utf8');

const CV = ['Maxmilliam Okafor', '', 'PROFESSIONAL EXPERIENCE', 'Accenture', 'Solutions Architect', 'April 2021 - July 2022',
  '•  Established monitoring and alerting in Prometheus, Grafana and Datadog with formal reliability targets.',
  '•  Replaced Jenkins with GitHub Actions and ArgoCD across four delivery teams, introducing Go based deployment tooling.',
  'Citigroup', 'Data Analyst', 'August 2017 - March 2021',
  '•  Automated the daily regulatory data feed using Airflow and SQL Server after three late submissions.',
  '•  Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite.',
  '', 'TECHNICAL SKILLS', 'Tools: Prometheus, Grafana, Loki'].join('\n');
// Your saved profile: it names Loki, Tempo, Pyroscope and Snowflake, so
// those may join your bullets. A posting tool it never names may not.
const EV = { evidence: CV + '\nSkills: Loki, Tempo, Pyroscope, Snowflake, Java, Ruby, Scala, PowerPoint, Google Drive, Communication, Stakeholder Management, Distributed Systems' };

console.log('INTO THE LIST, BEFORE ITS LAST ITEM');
{
  const r = RA.weaveToolsIntoBullets(CV, ['Prometheus', 'Loki', 'Tempo', 'Pyroscope', 'Go'], JD('grafana_em'), EV);
  const line = r.text.split('\n').find((l) => /monitoring and alerting/.test(l));
  t('  Loki and Tempo join Prometheus, Grafana and Datadog',
    /in Prometheus, Grafana, Loki, Tempo and Datadog with formal/.test(line), line);
  t('  ...no more than two added to one bullet', !/Pyroscope/.test(line), line);
  t('  ...the rest of the sentence is untouched', line.endsWith('with formal reliability targets.'), line);
  t('  a tool already named in the skills section is still woven into the bullet', r.woven.some((w) => w.keyword === 'Loki'), JSON.stringify(r.woven));
}
{
  const r = RA.weaveToolsIntoBullets(CV, ['Snowflake'], JD('data_analyst'), EV);
  t('  Snowflake joins "Airflow and SQL Server", the posting\'s own peers',
    r.text.includes('using Airflow, Snowflake and SQL Server after'), r.text);
}

console.log('\nONLY WHERE IT READS NATURALLY');
{
  const r = RA.weaveToolsIntoBullets(CV, ['Java', 'Ruby', 'Scala'], JD('stripe_backend'), EV);
  t('  "Go based deployment tooling" is a lone tool, not a list', r.woven.length === 0, JSON.stringify(r.woven));
  const r2 = RA.weaveToolsIntoBullets(CV, ['PowerPoint', 'Google Drive'], JD('celonis_intern'), EV);
  t('  "a 40-tab Excel reporting pack" is not a list either', r2.woven.length === 0, JSON.stringify(r2.woven));
  const r3 = RA.weaveToolsIntoBullets(CV, ['Communication', 'Stakeholder Management', 'Distributed Systems'], JD('data_analyst'), EV);
  t('  concepts and soft skills are left to the skills section', r3.woven.length === 0, JSON.stringify(r3.woven));
  const r4 = RA.weaveToolsIntoBullets(CV, ['Prometheus'], JD('grafana_em'), EV);
  t('  a tool already in a bullet is not added again', r4.woven.length === 0 && r4.text === CV, JSON.stringify(r4.woven));
  const r5 = RA.weaveToolsIntoBullets(CV, ['Loki'], '', EV);
  t('  no posting text, no peers, nothing woven', r5.woven.length === 0, '');
}

console.log('\nONLY A TOOL YOUR PROFILE NAMES');
{
  const r = RA.weaveToolsIntoBullets(CV, ['Tempo', 'Pyroscope'], JD('grafana_em'), { evidence: CV });
  t('  a posting tool your profile never names is not written into your work', r.woven.length === 0 && r.text === CV, JSON.stringify(r.woven));
  const r2 = RA.weaveToolsIntoBullets(CV, ['Loki', 'Tempo'], JD('grafana_em'));
  t('  ...and with no profile to check, nothing is woven', r2.woven.length === 0 && r2.text === CV, JSON.stringify(r2.woven));
  const cv = ['PROFESSIONAL EXPERIENCE', 'Meta', '•  Cut response times on back end services by running calls in parallel (Python, Node.js and C++).'].join('\n');
  const r3 = RA.weaveToolsIntoBullets(cv, ['iOS'], 'Build with Python, Node.js, iOS and C++ across scenarios and portfolios.', { evidence: cv + ' scenarios, portfolios, ratios' });
  t('  "iOS" is never read into "scenarios" or "portfolios"', r3.woven.length === 0, JSON.stringify(r3.woven));
  const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  t('  the popup passes your profile and uploaded CV', /weaveToolsIntoBullets\(this\.generatedDocuments\.cv, keywords,\s*this\.currentJob\?\.description \|\| '', \{ evidence: this\._profileEvidenceBlob\(\) \}\)/.test(src));
}

console.log('\nONLY IN EXPERIENCE');
{
  const r = RA.weaveToolsIntoBullets(CV, ['Tempo'], JD('grafana_em'), EV);
  t('  the skills line is not rewritten by this pass', r.text.split('\n').pop() === 'Tools: Prometheus, Grafana, Loki', r.text.split('\n').pop());
}

console.log('\nWIRED BEFORE THE COVERAGE PASS');
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const w = src.indexOf('RecruiterAudit.weaveToolsIntoBullets(this.generatedDocuments.cv');
  const c = src.indexOf('const closed = this.fastKeywordInjection(');
  t('  woven first, then everything left goes to skills', w > 0 && c > w, w + ' ' + c);
  const audit = src.indexOf("console.log('[ATS Tailor] Restored after the audit:'");
  t('  and anything the audit takes out is put back', audit > 0 && /const topUp = this\.fastKeywordInjection\(/.test(src), '');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
