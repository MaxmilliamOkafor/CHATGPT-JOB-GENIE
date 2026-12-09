// A 422 IS THE ANSWER, NOT A HICCUP.
//
// extract-keywords-ai returns 422 when the model found nothing usable in
// the posting, and says so in the body: retryable: false. The extension
// retried it anyway -- five attempts, each with a 2.5s throttle, a paid
// model call and backoff -- so every affected job cost up to forty
// seconds and five OpenAI charges for an answer that was never going to
// change. The caller already falls back to local extraction on a throw.
//
// This runs the real method, lifted out of popup.js, against a fake
// server, with the throttles collapsed to zero so it finishes instantly.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const start = src.indexOf('  async performAIKeywordExtraction(onAttempt) {');
const end = src.indexOf('  /**\n   * OPTIMIZED: Fast single-pass keyword extraction fallback');
if (start < 0 || end < 0) throw new Error('could not find performAIKeywordExtraction in popup.js');
const body = src.slice(start, end).replace('async performAIKeywordExtraction(onAttempt)', 'async function run(onAttempt)');

function harness(respond) {
  let calls = 0;
  const fakeFetch = async () => { calls++; return respond(calls); };
  // Every delay in the method is a throttle or a backoff; none of them is
  // what is being tested, so they resolve immediately.
  const instant = (fn) => { fn(); return 0; };
  const run = new Function('fetch', 'setTimeout', 'clearTimeout', 'AbortController',
    'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'console',
    body + '; return run;')(fakeFetch, instant, () => {}, class { constructor() { this.signal = null; } abort() {} },
    'https://x.supabase.co', 'anon', { log() {}, warn() {}, error() {} });
  const self = {
    currentJob: { description: 'We need Python and SQL.', title: 'Analyst', company: 'Acme' },
    session: { access_token: 't' },
    safeJobDescription() { return this.currentJob.description; },
    sweepKnownRequirements(_, k) { return k; },
  };
  return { go: () => run.call(self, () => {}), calls: () => calls };
}

const reply = (status, obj) => ({
  ok: status >= 200 && status < 300, status,
  text: async () => JSON.stringify(obj),
});

(async () => {
  console.log('A 422 MARKED NOT RETRYABLE IS ASKED ONCE');
  {
    const h = harness(() => reply(422, { error: 'No keywords', retryable: false }));
    let threw = null;
    try { await h.go(); } catch (e) { threw = e; }
    t('  it throws, so the caller falls back to local extraction', !!threw, 'it swallowed the failure');
    t('  ...after exactly one call, not five', h.calls() === 1, h.calls() + ' calls');
    t('  ...and the error says it is not retryable', threw && threw.retryable === false,
      JSON.stringify(threw && { retryable: threw.retryable, status: threw.status }));
  }

  console.log('\nANY OTHER 4xx IS ASKED ONCE TOO');
  {
    const h = harness(() => reply(400, { error: 'bad request' }));
    try { await h.go(); } catch (_) {}
    t('  a 400 with no retry hint', h.calls() === 1, h.calls() + ' calls');
  }

  console.log('\nBUT THE GENUINELY TRANSIENT ONES STILL RETRY');
  {
    // Fails twice with a rate limit, then works.
    const h = harness((n) => n < 3 ? reply(429, { error: 'slow down' })
      : reply(200, { all: ['Python', 'SQL'], highPriority: ['Python'] }));
    const out = await h.go();
    t('  a 429 is retried until it succeeds', h.calls() === 3, h.calls() + ' calls');
    t('  ...and the keywords come back', out && out.all && out.all.length === 2, JSON.stringify(out));
  }
  {
    const h = harness((n) => n < 2 ? reply(503, { error: 'down' })
      : reply(200, { all: ['Python'] }));
    const out = await h.go();
    t('  a 503 is retried', h.calls() === 2 && out.all.length === 1, h.calls() + ' calls');
  }
  {
    // The service can override the status either way.
    const h = harness((n) => n < 2 ? reply(422, { error: 'try again', retryable: true })
      : reply(200, { all: ['SQL'] }));
    await h.go();
    t('  a 4xx that says retryable: true is honoured', h.calls() === 2, h.calls() + ' calls');
  }

  console.log('\nAND A 200 WITH NOTHING IN IT IS STILL RETRIED');
  {
    // Unchanged on purpose: a rate-limited or out-of-quota backend answers
    // 200 with an empty list, and that one CAN come good on a retry.
    const h = harness((n) => n < 2 ? reply(200, { all: [] }) : reply(200, { all: ['Kafka'] }));
    const out = await h.go();
    t('  an empty 200 gets another go', h.calls() === 2 && out.all[0] === 'Kafka', h.calls() + ' calls');
  }

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
