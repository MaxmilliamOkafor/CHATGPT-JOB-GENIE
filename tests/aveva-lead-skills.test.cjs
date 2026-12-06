// THE LEAD SKILLS OF A POSTING (AVEVA, 6 Dec 2026). "Core Skills and
// Qualifications:" was not read as the must-haves, so "agile", a way of
// working, led the summary and the letter of a cloud-native API role.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
['keyword-taxonomy.js', 'jd-requirements.js'].forEach((f) => { try { require(path.join(DIR, f)); } catch (e) {} });
const E = require(path.join(DIR, 'aiapply-engine.js'));
const F = require(path.join(DIR, 'aiapply-format.js'));
const jd = fs.readFileSync(path.join(__dirname, 'fixtures', 'aveva-jd.txt'), 'utf8');
const basic = E.basicAsks(jd);
t('"Core Skills and Qualifications" is the must-haves heading', /containerized deployments in Kubernetes/.test(basic), basic.slice(0, 200));
t('the list ends at the next heading ("R&D at AVEVA")', !/R&D at AVEVA|2000\+ developers|Benefits/.test(basic), basic.slice(-200));
const order = E.mustFirst(['Kubernetes', 'Agile', 'Backend', 'API', 'Access Control'], jd);
t('a way of working never leads', order[order.length - 1] === 'Agile' && order[0] === 'Kubernetes', order.join(', '));
t('no posting leads with Scrum either', E.mustFirst(['Scrum', 'Python'], 'Requirements\n- Python\n- Scrum').join() === 'Python,Scrum');
const cv = fs.readFileSync(path.join(__dirname, 'fixtures', 'mckesson-cv.txt'), 'utf8');
const letter = F.letter('', { cv, jobTitle: 'Senior Software Engineer, Core AI Services', company: 'AVEVA', jobDescription: jd, needs: ['Kubernetes', 'Agile', 'Backend', 'API Design', 'Access Control'] }).text;
const open = (letter.match(/centres on ([^,]+(?:, [^,]+)*?), the work/) || [])[1] || '';
t('the letter never says the job centres on agile', open && !/agile|scrum/i.test(open), open);
t('"API Design" mid-sentence reads "API design"', !/API Design/.test(letter), letter.slice(0, 300));
t('"backend and API" reads "APIs"', !/\band API,/.test(letter), (letter.match(/With hands-on[^.]+/) || [''])[0]);
const kw = E.keywords(jd, { title: 'Senior Software Engineer, Core AI Services', company: 'AVEVA', limit: 18 });
t('"GitHub Copilot" is no ask for GitHub', !kw.includes('GitHub'), kw.join(', '));
t('...but a posting that asks for GitHub still gets it', E.keywords('Requirements\n- Experience with GitHub and pull request workflows, CI/CD and Kubernetes.', { title: 'Software Engineer', limit: 18 }).includes('GitHub'), E.keywords('Requirements\n- Experience with GitHub and pull request workflows, CI/CD and Kubernetes.', { title: 'Software Engineer', limit: 18 }).join(', '));
t('the opener says APIs, not API', !/\band API, the work/.test(letter), open);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
