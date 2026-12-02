// A posting you cannot apply for (citizens only, a clearance, no
// sponsorship where you have no right to work, a language you do not
// speak, a closing date that has passed) is left out, with the posting's
// own words; the same role posted in several cities is applied to once.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
require('../autofill-core.js');
const G = require('../posting-gates.js');
const me = { citizenship: 'EU Citizen', country: 'Ireland', languages: 'English (Native), French (B1)' };
const el = (text, where) => G.eligibility(text, me, where || []);

t('citizens of another country only: out', !el('Must be a US citizen due to government contract requirements.', ['US']).ok);
t('...with the posting\'s words', el('Must be a US citizen due to government contract requirements.', ['US']).said === 'Must be a US citizen due to government contract requirements.');
t('ITAR "U.S. persons": out', !el('Applicants must be U.S. persons as defined by ITAR.').ok);
t('citizens of the EU, and you are one: in', el('Must be an EU citizen.', ['FR']).ok);
t('an equal-opportunity statement is not a rule', el('We do not discriminate on the basis of race, citizenship status or age.', ['US']).ok);
t('"citizen developer" is not citizenship', el('Citizen developer experience with Power Apps is a must.', ['IE']).ok);
t('a security clearance in another country: out', !el('You must hold active SC clearance.', ['GB']).ok && !el('Ability to obtain DV clearance is essential.').ok);
t('a basic background check is not a clearance', el('BPSS clearance required on joining.', ['GB']).ok && el('Garda vetting clearance is required.', ['IE']).ok);
t('a clearance that is only desirable: in', el('SC clearance is desirable.', ['GB']).ok && el('This role does not require security clearance.', ['GB']).ok);
t('no sponsorship where you cannot work: out', !el('We are unable to offer visa sponsorship for this role.', ['US']).ok);
t('...where you can: in', el('We are unable to offer visa sponsorship for this role.', ['DE']).ok && el('This role is not eligible for visa sponsorship.', ['IE']).ok);
t('the right to work in a named country you lack: out', !el('You must have the right to work in Australia.').ok);
t('...in the EU: in', el('You must have the right to work in the EU.', ['DE']).ok);
t('a posting that sponsors: in', el('Visa sponsorship is available for this role. You must have the right to work in the US or need sponsorship.', ['US']).ok);
t('a country that cannot be worked out is never a reason', el('We are unable to offer visa sponsorship.').ok);
t('a job in several countries, one of them yours: in', el('We cannot sponsor visas.', ['US', 'IE']).ok);
t('nothing in the profile: never a reason', G.eligibility('Must be a US citizen.', {}, ['US']).ok);

const la = (text) => G.language(text, me);
t('a language you do not list: out', !la('Fluent German is required.').ok && !la('Fluency in German and English.').ok && !la('English and German (fluent).').ok);
t('...with the posting\'s words', la('Fluent German is required.').said === 'Fluent German is required.');
t('a language that is a plus: in', la('German is a plus.').ok && la('Fluent English; German would be an advantage.').ok && la('Fluent English, Dutch is a plus.').ok);
t('a language named, not asked for: in', la('Support our German-speaking customers.').ok && la('Experience with the Irish market.').ok && la('We offer German language classes.').ok);
t('a language that is not required: in', la('Knowledge of German is not required.').ok);
t('one you list, at a higher bar: flagged, not out', la('Native-level French required.').ok && la('Native-level French required.').flags[0].have === 'conversational');
t('one you list at your level: nothing', la('Conversational French is required.').flags.length === 0);
t('English counts though the list leaves it out', G.language('Excellent written and spoken English.', { languages: 'French' }).ok);
t('no languages in the profile: never a reason', G.language('Fluent German is required.', {}).ok);

const now = new Date(2026, 9, 19).getTime();
const d = (s) => G.deadline(s, now);
const day = (r) => r && new Date(r.at).toDateString();
t('a closing date is read', day(d('Closing date: 30 October 2026')) === 'Fri Oct 30 2026' && !d('Closing date: 30 October 2026').passed);
t('...in the usual ways', day(d('Applications close on 1st October 2026.')) === 'Thu Oct 01 2026' && day(d('Deadline: 2026-10-22')) === 'Thu Oct 22 2026'
  && day(d('Apply by Friday, 23 October.')) === 'Fri Oct 23 2026' && day(d('Closing date 15/10/2026')) === 'Thu Oct 15 2026'
  && day(d('The deadline for applications is November 3, 2026')) === 'Tue Nov 03 2026');
t('a passed one is passed', d('Applications close on 1st October 2026.').passed);
t('one within a week is soon', d('Deadline: 2026-10-22').soon && !d('Closing date: 30 October 2026').soon);
t('no date, no deadline', d('Open until filled.') === null && d('Our office closes 24 December for the holidays.') === null);

t('a passed deadline is left out', G.check({ text: 'Data Analyst. Closing date: 1 October 2026.' }, me, now).skip);
t('...a clean posting is not', !G.check({ text: 'Data Analyst. SQL and Python. Closing date: 30 October 2026.', location: 'Dublin' }, me, now).skip);

t('the same role in another city is the same role', ['Data Analyst - Berlin', 'Data Analyst (London, Hybrid)', 'Data Analyst - Remote, UK', 'Data Analyst | Dublin or Cork'].every((x) => G.roleKey(x) === 'data analyst'));
t('...a different role is not', G.roleKey('Senior Data Analyst') !== 'data analyst' && G.roleKey('Product Manager - Payments') === 'product manager payments');
t('places are read from cities too', JSON.stringify(G.countriesOf(['London', 'Berlin, Germany', 'Remote - US', 'Remote'])) === '["GB","DE","US"]');

const Q = require('../bulk-queue.js');
const done = [{ url: 'https://jobs.lever.co/acme/1', title: 'Data Analyst - Berlin', company: 'Acme', status: 'submitted', finishedAt: now - 86400000 }];
t('Bulk Apply holds the same role posted for another city', /same role/.test(Q.holdFor({ url: 'https://jobs.lever.co/acme/2', title: 'Data Analyst (London)', company: 'Acme' }, done, { now })));
t('...not a different one', Q.holdFor({ url: 'https://jobs.lever.co/acme/3', title: 'Data Engineer', company: 'Acme' }, done, { now }) === '');

const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ap = src('autopilot.js');
t('Autopilot leaves them out before ranking what is left', /PG\.check\(/.test(ap) && /left\.push\(/.test(ap));
t('...closing soon goes first', /soon/.test(ap));
t('...and one role per employer per run', /roleKey/.test(ap));
t('loaded in the worker', /'autofill-core\.js', 'posting-gates\.js'/.test(src('background.js')));
t('Bulk Apply checks before tailoring', /PG\.check\(/.test(src('bulk-runner.js')) && src('bulk-runner.js').indexOf('window.PostingGates') > 0 && src('bulk-runner.js').indexOf('window.PostingGates') < src('bulk-runner.js').indexOf('origAttach'));
t('one job asks you first', /PostingGates\.check/.test(src('popup.js')));
t('the page loads it', /<script src="posting-gates\.js"><\/script>/.test(src('popup.html')));
t('no long dashes', !/[\u2013\u2014]/.test(src('posting-gates.js')));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
