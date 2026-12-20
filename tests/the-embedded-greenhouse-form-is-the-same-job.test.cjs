// ONE GREENHOUSE JOB, THREE ADDRESSES (Jump Trading, 20 Dec 2026): the board
// page, the form a careers page embeds (with a one-time validityToken) and
// the careers page (?gh_jid=). They are one job; another number is another job.
const assert = require('assert');
const Q = require('../bulk-queue.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const EMBED = 'https://job-boards.greenhouse.io/embed/job_app?for=jumptrading&validityToken=L_D5-EHyARYX1K_boclC603HwP3D7D7YH163BYgh0LaaHtxlfEV9ePHLOTfQ%3D%3D&token=8236517';
const PAGE = 'https://www.jumptrading.com/hr/job?gh_jid=8236517';
const BOARD = 'https://job-boards.greenhouse.io/jumptrading/jobs/8236517';
t('the job number is read from each address', () => {
  assert.strictEqual(Q.greenhouseId(EMBED), '8236517');
  assert.strictEqual(Q.greenhouseId(PAGE), '8236517');
  assert.strictEqual(Q.greenhouseId(BOARD), '8236517');
  assert.strictEqual(Q.postingId(EMBED), '8236517');
});
t('embedded form, careers page and board page are one job', () => {
  assert.ok(Q.samePosting(EMBED, PAGE));
  assert.ok(Q.samePosting(PAGE, BOARD));
  assert.ok(!Q.anotherPosting(EMBED, PAGE));
});
t('another job number is another job', () => {
  const other = 'https://www.jumptrading.com/hr/job?gh_jid=8236599';
  assert.ok(!Q.samePosting(EMBED, other));
  assert.ok(Q.anotherPosting(EMBED, other));
});
t('the one-time validityToken is not part of the posting', () => {
  assert.strictEqual(Q.canonical(EMBED), 'https://job-boards.greenhouse.io/embed/job_app?for=jumptrading&token=8236517');
  assert.strictEqual(Q.canonical(EMBED), Q.canonical(EMBED.replace('L_D5', 'ZZZZ')));
});
t('a token on another site is not a Greenhouse job', () => {
  assert.strictEqual(Q.greenhouseId('https://example.com/apply?token=123456'), '');
});
console.log(n + ' passed');
