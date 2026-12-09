// The CV carries the job ad's exact spelling of a skill, once: "GCP" with
// an ad asking for "Google Cloud Platform" became "Google Cloud Platform
// Platform", because the swap re-read its own output.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const log = console.log; console.log = () => {};
const R = require('../recruiter-audit.js');
console.log = log;
const m = (cv, jd) => R.mirrorJdVocabulary(cv, jd).text;
t('GCP for an ad saying Google Cloud Platform, once', m('Used GCP and Google Cloud daily.', 'Google Cloud Platform experience') === 'Used Google Cloud Platform and Google Cloud Platform daily.', m('Used GCP and Google Cloud daily.', 'Google Cloud Platform experience'));
t('no word ever doubled', !/Platform Platform|PostgreSQL SQL|Kubernetes Kubernetes/.test(m('GCP, Google Cloud, Google Cloud Platform, Postgres, PostgreSQL, K8s', 'Google Cloud Platform, PostgreSQL, Kubernetes')));
t('the ad\'s own form is left as it is', m('Used GCP daily.', 'Experience with GCP') === 'Used GCP daily.');
t('Node becomes Node.js when the ad says Node.js', m('Skills: Node, React', 'Node.js and React') === 'Skills: Node.js, React');
t('...but a Kubernetes node pool is not Node.js', /Kubernetes node pools/.test(m('Scaled Kubernetes node pools.', 'Node.js')) && /Node pools/.test(m('Scaled Node pools.', 'Node.js')));
t('a name containing the form is untouched', m('TensorFlow.js avatar', 'JavaScript') === 'TensorFlow.js avatar');
t('Postgres and K8s take the ad\'s spelling', m('Postgres, K8s', 'PostgreSQL, Kubernetes') === 'PostgreSQL, Kubernetes');
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
