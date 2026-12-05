// KEYWORD TAGS (3 Dec, live on Greenhouse / Tigera). The header phone keeps
// the trunk 0 on purpose (docx-generator normalizePhoneToken); form boxes drop it.
// Saved bullets ended in bracketed buzzword runs, "(MLOps) (distributed
// systems at scale, model serving, latency p99, throughput)", and every
// tailored CV copied them; the header carried "+353 08 742 61508".
const {test} = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
const P = require('../cv-polish.js');
const C = P.polishCv ? P : global.CvPolish;

test('trailing keyword tags are cut from a bullet', () => {
  assert.equal(C.dropTrailingTags('Cut response times by running downstream calls in parallel (MLOps) (distributed systems at scale, model serving, latency p99, throughput).'),
    'Cut response times by running downstream calls in parallel.');
  assert.equal(C.dropTrailingTags('Designed NLP systems that let clinicians intervene (Retrieval-Augmented Generation/RAG, prompt engineering).'),
    'Designed NLP systems that let clinicians intervene.');
});

test('abbreviations and figures in brackets stay', () => {
  assert.equal(C.dropTrailingTags('Moved 47 services to Google Cloud Platform (GCP).'), 'Moved 47 services to Google Cloud Platform (GCP).');
  assert.equal(C.dropTrailingTags('Cut costs by £3.2m (from 14 tools to 1).'), 'Cut costs by £3.2m (from 14 tools to 1).');
});

test('a tool list in brackets is the bullet\'s own and stays', () => {
  assert.equal(C.dropTrailingTags('Built monitoring for 40 services (Prometheus, Grafana, Datadog).'), 'Built monitoring for 40 services (Prometheus, Grafana, Datadog).');
});
