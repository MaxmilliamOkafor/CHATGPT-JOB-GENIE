// The joining words a model opens sentences with ("Furthermore",
// "Consequently", "In conclusion") are gone from the letter and the
// email, and three of them never become three "Also"s.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const P = require('../plain-wording.js');
const L = 'Dear Jane,\n\nI built the risk models at Acme. Furthermore, I cut review time by 40%. Moreover, I trained six analysts.\n\n'
  + 'Additionally, I led the migration to AWS. Consequently, costs fell 18%. Nevertheless, I kept the audit trail. In conclusion, I would like to talk.\n\n'
  + 'Firstly, the role fits. In addition, the team is strong.';
const out = P.clean(L, 'letter', []);
t('one "Also" at most', (out.match(/\bAlso,/g) || []).length === 1, out);
t('no stiff joining word is left', !/\b(?:Furthermore|Moreover|Additionally|Consequently|Nevertheless|In conclusion|In addition|Firstly)\b/.test(out), out);
t('the sentence after a dropped word starts with a capital, even after "AWS."', /migration to AWS\. Costs fell 18%\./.test(out), out);
t('"Nevertheless" reads "Still"', /Still, I kept the audit trail\./.test(out));
t('every fact and number stays', /40%/.test(out) && /18%/.test(out) && /six analysts/.test(out) && /audit trail/.test(out));
t('"U.S." and "Ph.D." are not sentence ends', P.clean('I moved to the U.S. market and the Ph.D. programme.', 'letter', []) === 'I moved to the U.S. market and the Ph.D. programme.');
t('an initial is not a sentence end', /J\. smith/.test(P.clean('Ask J. smith today.', 'email', [])));
t('the email gets the same', !/\bFurthermore\b/.test(P.clean('Thanks. Furthermore, I attached my CV.', 'email', [])));
t('a CV bullet is left as it is', P.clean('- Consequently, cut costs', 'cv', []) === '- Consequently, cut costs');
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
