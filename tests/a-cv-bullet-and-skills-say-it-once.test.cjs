// Elastic, 13 Dec 2026: the finished CV said "Drove data pipelines by
// rebuilding the PySpark and Presto pipeline..." and listed Roadmap, API
// and Frontend as skills beside React, GraphQL and FastAPI.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : (FAIL++, console.log('FAIL', n, x || '')); };
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
global.KeywordTaxonomy = require('../keyword-taxonomy.js');
const E = require('../aiapply-engine.js');
const P = require('../cv-polish.js');
const profile = JSON.parse(R('tests/fixtures-profile-experience.json'));

// 1. The weave leaves a bullet that already says the keyword.
t('pipeline already says Data Pipelines', E.saysItAlready('Rebuilt the PySpark and Presto pipeline behind impression reporting', 'Data Pipelines'));
t('test coverage already says Test Infrastructure', E.saysItAlready('Raised automated test coverage with pytest', 'Test Infrastructure'));
t('Jenkins does not say CI/CD', !E.saysItAlready('Replaced Jenkins with GitHub Actions and ArgoCD', 'CI/CD'));
t('Jenkins does not say Developer Productivity', !E.saysItAlready('Replaced Jenkins with GitHub Actions and ArgoCD', 'Developer Productivity'));
{
  const jd = R('website/tests/fixtures/elastic-8477762-jd.txt');
  const cv = R('tests/fixtures-elastic-tailored-cv.txt');
  const out = E.tailor(cv, jd, { title: 'Software Engineer II - Platform Observability & Analytics', company: 'Elastic', profile }).text;
  const bad = out.split('\n').filter((l) => /^\s*[-•]\s+(?:Drove|Strengthened|Advanced|Led|Drive|Strengthen|Advance|Lead)\s+([^,]{2,80}?)\s+by\s+[a-z]+ing\b/.test(l) && P.unrepeatWeave(l.replace(/^\s*[-•]\s+/, '')) !== l.replace(/^\s*[-•]\s+/, ''));
  t('Elastic: no woven bullet repeats its keyword', bad.length === 0, bad.join('\n'));
}
// the n8n weave AI Apply wrote still happens
{
  const out = E.tailor(R('tests/fixtures-n8n-before-cv.txt'), R('tests/fixtures-n8n-jd.txt'), { title: 'Staff Platform Engineer, Agentic Engineering', company: 'n8n', profile }).text;
  t('n8n: the weave AI Apply wrote still happens', /^- Drove developer productivity and CI\/CD by raising automated test coverage/m.test(out), out);
  t('n8n: no "design reviews by chairing the architecture review board"', !/design reviews by chairing/.test(out));
  t('n8n: no "workflow automation by automating"', !/workflow automation by automating/i.test(out));
}

// 2. The last pass puts a repeating weave back to the bullet's own verb.
const U = (b) => P.unrepeatWeave(b);
t('Elastic bullet back to Rebuilt', U('Drove data pipelines by rebuilding the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one.') === 'Rebuilt the PySpark and Presto pipeline behind impression reporting, cutting the overnight run from six hours to under one.');
t('second verb in the same clause goes past too', U('Strengthened test infrastructure by raising automated test coverage with pytest and adding build pipeline checks, ending rollbacks.') === 'Raised automated test coverage with pytest and added build pipeline checks, ending rollbacks.');
t('a participle after the comma stays', /, cutting the overnight run/.test(U('Drove data pipelines by rebuilding the pipeline, cutting the overnight run.')));
t('a weave that adds a new word stays', U('Drove CI/CD and developer productivity by replacing Jenkins with GitHub Actions.') === 'Drove CI/CD and developer productivity by replacing Jenkins with GitHub Actions.');
t('automation repeats automating', U('Advanced workflow automation by automating the daily regulatory data feed using Airflow.') === 'Automated the daily regulatory data feed using Airflow.');
t('a plain bullet stays', U('Led the security architecture for a regulated client.') === 'Led the security architecture for a regulated client.');
t('regular verbs: designing -> Designed', U('Advanced data pipelines by designing the Airflow pipeline for claims.') === 'Designed the Airflow pipeline for claims.');

// 3. Words that name no tool leave Skills.
const all = ['React', 'GraphQL', 'Frontend', 'FastAPI', 'API', 'Roadmap', 'Python', 'Backend'];
t('Roadmap goes on an engineering job', !!P.bareWord('Roadmap', all, 'Software Engineer II'));
t('Roadmap stays on a product job', !P.bareWord('Roadmap', all, 'Senior Product Manager'));
t('API goes beside GraphQL/FastAPI', !!P.bareWord('API', all, ''));
t('API stays when it is the only API word', !P.bareWord('API', ['API', 'Python'], ''));
t('Frontend goes beside React', !!P.bareWord('Frontend', all, ''));
t('Frontend stays with no frontend tool', !P.bareWord('Frontend', ['Python', 'Frontend'], ''));
t('Backend goes beside Python', !!P.bareWord('Backend', all, ''));
t('React is a tool', !P.bareWord('React', all, '') && !P.bareWord('GraphQL', all, ''));

// 4. The Elastic CV as it went out, through the last pass.
{
  const cv = R('tests/fixtures-elastic-final-cv.txt');
  const r = P.lastWordFacts(cv, '', { languages: 'English, French, Spanish, German', jobTitle: 'Software Engineer II - Platform Observability & Analytics' });
  const out = r.cv;
  t('bullet reads Rebuilt the PySpark', /^- Rebuilt the PySpark and Presto pipeline behind impression reporting/m.test(out) && !/Drove data pipelines/.test(out));
  const skills = out.slice(out.indexOf('\nSKILLS')).split('\n')[2] || '';
  const items = skills.split(/\s*,\s*/);
  t('no Roadmap, API or Frontend in Skills', !items.some((x) => /^(?:Roadmap|API|Frontend)$/.test(x)), skills);
  t('the tools stay', ['React', 'GraphQL', 'FastAPI', 'Python', 'PySpark', 'Presto', 'Data Pipelines'].every((x) => items.includes(x)), skills);
  t('nothing else changed', cv.split('\n').filter((x, i) => x !== out.split('\n')[i]).length === 2);
}
console.log(PASS + ' pass, ' + FAIL + ' fail');
process.exit(FAIL ? 1 : 0);
