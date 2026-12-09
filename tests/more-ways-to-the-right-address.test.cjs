// More free places to learn an employer's email format (its sitemap, its
// public GitHub commits, old copies of its team pages), and Gravatar as
// proof a built address belongs to someone.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const crypto = require('crypto');
const F = require('../email-format-finder.js');
const sha = (e) => crypto.createHash('sha256').update(e).digest('hex');
const res = (status, body) => ({ status, ok: status >= 200 && status < 300, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), json: async () => body });
function web(routes) {
  return async (url) => {
    for (const [re, r] of routes) if (re.test(url)) return typeof r === 'function' ? r(url) : r;
    return res(404, '');
  };
}
const mx = [/dns-query|dns\.google/, res(200, { Answer: [{ type: 15 }] })];
(async () => {
  // GitHub commits name the person beside the address.
  let f = web([mx, [/api\.github\.com\/orgs\/acme$/, res(200, { blog: 'https://acme.com' })],
    [/orgs\/acme\/repos/, res(200, [{ name: 'core' }])],
    [/repos\/acme\/core\/commits/, res(200, [{ commit: { author: { name: 'Jane Doe', email: 'jane.doe@acme.com' } } }, { commit: { author: { name: 'Sam Lee', email: 'sam.lee@acme.com' } } }, { commit: { author: { name: 'Bot', email: 'bot@users.noreply.github.com' } } }])]]);
  let r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 5000 });
  t('two GitHub commit addresses confirm first.last', r.email === 'sarah.kelly@acme.com' && r.status === 'format-matched', r);
  // A GitHub organisation that is not this employer is not used.
  f = web([mx, [/api\.github\.com\/orgs\/acme$/, res(200, { blog: 'https://acme-games.io' })],
    [/repos\/acme\/core\/commits/, res(200, [{ commit: { author: { name: 'Jane Doe', email: 'jane.doe@acme.com' } } }])]]);
  t('a GitHub organisation of another company is not used', (await F.githubSightings('acme.com', f)).length === 0);
  // The sitemap leads to the team page.
  f = web([mx, [/sitemap\.xml$/, res(200, '<urlset><url><loc>https://acme.com/company/our-team</loc></url><url><loc>https://acme.com/blog/x</loc></url></urlset>')],
    [/company\/our-team$/, res(200, '<p>Jane Doe jane.doe@acme.com</p><p>Sam Lee sam.lee@acme.com</p>')]]);
  r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 5000 });
  t('the sitemap leads to a team page with the format', r.email === 'sarah.kelly@acme.com', r);
  // The Wayback Machine keeps a page that is gone.
  f = web([mx, [/web\.archive\.org\/cdx.*team/, res(200, [['urlkey', 'timestamp', 'original'], ['x', '20230101000000', 'https://acme.com/team']])],
    [/web\.archive\.org\/web\/20230101000000id_\//, res(200, '<li>Jane Doe - jdoe@acme.com</li><li>Sam Lee - slee@acme.com</li>')]]);
  r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 5000 });
  t('an old copy of the team page gives flast', r.email === 'skelly@acme.com', r);
  // No format at all: exactly one likely address with a Gravatar is used.
  f = web([mx, [new RegExp('gravatar\\.com/avatar/' + sha('sarah.kelly@acme.com')), res(200, '')]]);
  r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 3000 });
  t('one likely address with a Gravatar is used, for review', r.email === 'sarah.kelly@acme.com' && r.status === 'gravatar-matched' && r.requiresReview === true, r);
  f = web([mx, [/gravatar\.com\/avatar\//, res(200, '')]]);
  r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 3000 });
  t('several with a Gravatar (a catch-all): none is used', r.email === '', r);
  f = web([mx]);
  r = await F.find({ domain: 'acme.com', people: [{ name: 'Sarah Kelly' }], fetchFn: f, budgetMs: 3000 });
  t('no evidence at all: no address', r.email === '' && r.status === 'no-format-evidence', r.status);
  t('Gravatar: 404 is "no", an error is "unknown"', (await F.gravatarHas('x@y.com', async () => res(404, ''))) === false && (await F.gravatarHas('x@y.com', async () => res(500, ''))) === null);
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
