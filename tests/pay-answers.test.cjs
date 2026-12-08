const AC = require(require('path').join(__dirname, '..', 'autofill-core.js'));
const P = (loc, extra) => Object.assign({ expected_salary: '60000', _jobLocation: loc, first_name: 'Max' }, extra || {});
const cases = [
  ['Expected salary', 'Dublin, Ireland', '60000'],
  ['What are your salary expectations?', 'London, United Kingdom', '50000'],
  ['Expected annual salary', 'Warsaw, Poland', '266000'],
  ['Desired salary', 'Zurich, Switzerland', '56000'],
  ['Expected salary', 'Stockholm', '673000'],
  ['Expected salary', 'Oslo, Norway', '645000'],
  ['Expected salary', 'Copenhagen', '448000'],
  ['Desired salary', 'New York, NY', '130000'],
  ['Expected hourly rate', 'Austin, TX', '74'],
  ['Desired salary (the range is $150,000 - $190,000)', 'Seattle, WA', '150000'],
  ['Expected salary', 'Toronto, Canada', '60000'],
  ['Expected salary in EUR', 'London', '60000'],
  ['Day rate', 'Dublin', '270'],
];
let fail = 0;
for (const [q, loc, want] of cases) { const got = AC.answerFor(q, P(loc)); const ok = got === want; if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', q, '|', loc, '->', got, ok ? '' : '(want ' + want + ')'); }
const yn = AC.yesNoFor('The pay range for this role is $150,000 - $190,000. Is that acceptable?', P('Remote'));
console.log(yn === 'Yes' ? 'ok  ' : 'FAIL', 'range ok ->', yn); if (yn !== 'Yes') fail++;
const yn2 = AC.answerFor('Is the salary range for this role acceptable to you?', P('San Francisco, CA'));
console.log(yn2 === 'Yes' ? 'ok  ' : 'FAIL', 'range ok US ->', yn2); if (yn2 !== 'Yes') fail++;
const cur = AC.answerFor('Which currency?', P('London'));
console.log(cur === 'GBP' ? 'ok  ' : 'FAIL', 'currency ->', cur); if (cur !== 'GBP') fail++;
const dd = AC.chooseOption('Desired salary', ['$70,000 - $100,000', '$100,000 - $130,000', '$130,000 - $160,000'], P('Chicago, IL'), '');
console.log(dd === '$100,000 - $130,000' ? 'ok  ' : 'FAIL', 'US dropdown ->', dd); if (dd !== '$100,000 - $130,000') fail++;
const dd2 = AC.chooseOption('Salary expectations', ['£40,000 - £49,999', '£50,000 - £59,999', '£60,000+'], P('Manchester, UK'), '');
console.log(dd2 === '£50,000 - £59,999' ? 'ok  ' : 'FAIL', 'UK dropdown ->', dd2); if (dd2 !== '£50,000 - £59,999') fail++;
const cs = AC.answerFor('Current salary', P('London', { current_salary: '55000' }));
console.log(cs === '55000' ? 'ok  ' : 'FAIL', 'current salary untouched ->', cs); if (cs !== '55000') fail++;
console.log(fail ? fail + ' FAILED' : 'all passed');
process.exit(fail ? 1 : 0);
