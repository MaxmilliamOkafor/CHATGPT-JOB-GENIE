// THE GITLAB SENIOR CORPORATE SECURITY ENGINEER FORM, CV AND LETTER (6 Nov).
// Each fault as a rule for any posting:
//   Form:   phone "+3530874261508" beside a +353 picker whose markup named
//           no country or dial code; "Please choose the country in which
//           you are located" got Ireland on a US role; Veteran Status got
//           "I don't wish to answer" though the profile's switch was off.
//   CV:     a 29-item "Professional" line with "June 2025", "Programming",
//           "IP", Okta, Jamf Pro and macOS together; "Version Control"
//           under Risk & Compliance.
//   Letter: "At Solutions Architect", "In my Citigroup role": roles laid
//           out employer / title | place / dates, read with the title as
//           the employer; "(Python, Go and C++)" pasted from the CV; "I
//           would bring hands-on Python and Terraform" after both named.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'dynamic-score.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
const core = require(path.join(DIR, 'autofill-core.js'));
console.log = quiet;
let JSDOM = null;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}

const ME = { first_name: 'Max', last_name: 'Okafor', phone: '+353 087 426 1508', country: 'Ireland', city: 'Dublin', authorized_countries: ['IE', 'US'] };

(async () => {
  console.log('THE FORM');
  if (JSDOM) {
    // A picker with hashed class names, as the live form has.
    const html = `<form><div class="x1"><div class="x2"><label for="c">Country*</label>
      <div class="css-1a2b"><div class="css-3c4d"><span>IE</span><div class="css-5e6f">+353</div></div><input role="combobox" id="c" value=""></div></div>
      <div class="x3"><label for="phone">Phone*</label><input id="phone" type="tel"></div></div></form>`;
    const dom = new JSDOM(html, { runScripts: 'outside-only' });
    const w = dom.window;
    Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
    w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
    w.eval(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8'));
    await w.AutofillCore.fillContainer(w.document, ME, {});
    t('a "+353" shown anywhere in the picker counts: the phone box gets 874261508', w.document.getElementById('phone').value === '874261508', w.document.getElementById('phone').value);
  } else t('jsdom present', false, 'install jsdom');
  const US = Object.assign({}, ME, { _jobLocation: 'Canada, United States' });
  t('"the country in which you are located" on a US role: United States', core.answerFor('Please choose the country in which you are located.', US) === 'United States');
  t('...not when the profile cannot work in the US', core.answerFor('Please choose the country in which you are located.', Object.assign({}, US, { authorized_countries: ['IE'] })) === 'Ireland');
  t('...nor on a role outside the US', core.answerFor('Please choose the country in which you are located.', Object.assign({}, ME, { _jobLocation: 'Dublin, Ireland' })) === 'Ireland');
  t('country of residence is still yours', core.answerFor('What is your current country of residence?', US) === 'Ireland');
  const vet = [{ textContent: 'I am not a protected veteran' }, { textContent: 'I identify as one or more of the classifications of a protected veteran' }, { textContent: "I don't wish to answer" }];
  t('the website\'s veteran switch off: "I am not a protected veteran"', (core.soleMatch(vet, core.answerFor('Veteran Status', { veteran_status: false })) || {}).textContent === 'I am not a protected veteran');
  t('never set: still declines', (core.soleMatch(vet, core.answerFor('Veteran Status', {})) || {}).textContent === "I don't wish to answer");
  const race = ['American Indian or Alaskan Native', 'Asian', 'Black or African American', 'White', 'Decline To Self Identify'].map((x) => ({ textContent: x }));
  t('race is declined whatever the profile holds (Max, 15 Dec 2026)', (core.soleMatch(race, core.answerFor('Please identify your race', { race_ethnicity: 'Black or African American' })) || {}).textContent === 'Decline To Self Identify');
  const engine = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
  t('a question that appears after another is answered gets a second pass', /setTimeout\(r, 700\)\);\s*const again = await core\.fillContainer\(document, profile/.test(engine));
  const quietTab = fs.readFileSync(path.join(DIR, 'quiet-tab.js'), 'utf8');
  t('the follow-up window is minimised again once open, never from the open popup', /if \(inPopup\) return;/.test(quietTab) && /await tuck\(w\.id\);/.test(quietTab));
  const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
  const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  t('...the background tucks it away when the popup closes', /port\.name !== 'jg-popup'/.test(bg) && /QuietTab\.tuckAway\(\)/.test(bg) && /chrome\.runtime\.connect\(\{ name: 'jg-popup' \}\)/.test(pop));

  console.log('\nTHE SKILLS SECTION');
  const cv = ['Max Okafor', 'PROFESSIONAL EXPERIENCE', 'Meta', 'Software Engineer | Dublin', 'January 2023 - Present', '•  Built ads services in Python.',
    'TECHNICAL SKILLS', 'Programming: Python, Go', 'Cloud & DevOps: AWS, Terraform', 'Risk & Compliance: Version Control, ISO 27001',
    'Professional: Shell Scripting, Git, Okta, LDAP, June 2025, Jamf Pro, macOS, Windows, Programming, IP, Change Management, Code Review',
    'EDUCATION', 'BSc'].join('\n');
  const out = P.polishCv(cv, {}).text;
  t('a date and words that name no skill come off', !/June 2025|\bIP\b|: Programming|, Programming/.test(out), out);
  t('identity, endpoint and workspace tools get a Security & IT line', /Security & IT: [^\n]*Okta[^\n]*Jamf Pro[^\n]*macOS/.test(out), out);
  t('...and leave the catch-all line', !/Professional:[^\n]*(?:Okta|macOS|Jamf)/.test(out), out);
  t('Git and Shell Scripting go with Cloud & DevOps', /Cloud & DevOps:[^\n]*Git[^\n]*/.test(out) && /Cloud & DevOps:[^\n]*Shell Scripting/.test(out), out);
  t('"Version Control" is not a compliance control', !/Risk & Compliance:[^\n]*Version Control/.test(out), out);
  t('polishing twice changes nothing', P.polishCv(out, {}).text === out);

  console.log('\nTHE LETTER');
  const CV2 = ['Max Okafor', 'PROFESSIONAL EXPERIENCE',
    'Meta', 'Software Engineer | Dublin, Ireland', 'January 2023 - Present', '•  Cut response times on backend services by running downstream calls in parallel (Python, Go and C++).',
    'Accenture', 'Solutions Architect | London, United Kingdom', 'April 2021 - July 2022', '•  Reduced environment provisioning from a multi-week request to a single automated pipeline run, authoring the Terraform modules.',
    'Citigroup', 'Data Analyst | London, United Kingdom', 'August 2017 - March 2021', '•  Enabled the investigations team to clear a two-year backlog by redesigning alert scoring in Python.',
    'TECHNICAL SKILLS', 'Programming: Python, Go, C++', 'Cloud & DevOps: Terraform', 'EDUCATION', 'BSc'].join('\n');
  t('employers are read from "employer / title | place / dates"', JSON.stringify([...new Set(P.cvBullets(CV2).map((b) => b.at))]) === '["Meta","Accenture","Citigroup"]', JSON.stringify(P.cvBullets(CV2).map((b) => b.at)));
  const letter = ['Dear Hiring Team,', 'I am applying for the Senior Corporate Security Engineer role at GitLab. At Citigroup, I enabled the investigations team to clear a two-year backlog by redesigning alert scoring in Python.',
    'At Software Engineer, I cut response times on backend services by running downstream calls in parallel (Python, Go and C++).',
    'At Solutions Architect, I reduced environment provisioning to a single automated pipeline run, authoring the Terraform (Infrastructure as Code) modules.',
    'I am available for a call whenever suits you.', 'Kind regards,', 'Max Okafor'].join('\n');
  const r = P.polishLetter(letter, { cvText: CV2, company: 'GitLab', jobTitle: 'Senior Corporate Security Engineer' });
  const lt = typeof r === 'string' ? r : r.text;
  t('"At Citigroup" stays "At Citigroup"', /At Citigroup, I enabled/.test(lt) && !/In my Citigroup role/.test(lt), lt);
  t('"At Software Engineer" is Meta, "At Solutions Architect" is Accenture', /At Meta, I cut/.test(lt) && /At Accenture, I reduced/.test(lt), lt);
  t('no CV tool list or keyword gloss in brackets', !/\(Python, Go and C\+\+\)|\(Infrastructure as Code\)/.test(lt), lt);
  const floored = P.letterFloor(lt, { cvText: CV2, jobTitle: 'Senior Corporate Security Engineer', company: 'GitLab', jobDescription: 'Python, Terraform and Go for security automation.', minWords: 400 });
  t('no "I would bring" line naming only tools the letter already named', !/I would bring hands-on Python and Terraform/.test(floored), floored);

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  if (FAIL) process.exit(1);
})();
