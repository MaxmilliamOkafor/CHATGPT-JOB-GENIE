// A NAME AND THE COMPANY'S OWN FORMAT, WITH NO PAID LOOKUP.
//
// When no address is published but a person is known (the recruiter on
// the posting, the LinkedIn poster, someone from the people search), the
// address is built from the format the employer's OWN published addresses
// use. Two addresses must agree before a format is trusted, the domain
// must take mail, and the result always needs review before sending.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'email-reveal.js'));
const F = require(path.join(__dirname, '..', 'email-format-finder.js'));

console.log('NAMES');
{
  const n = F.splitName('Dr. Aoife Ní Bhriain-Walsh, PhD');
  t('  titles and suffixes go, accents fold', n && n.first === 'aoife' && n.lastFull === 'nibhriainwalsh', JSON.stringify(n));
  t('  one word is not a name', F.splitName('Recruiting') === null, '');
  t('  jane.doe is first.last for Jane Doe', F.formatsFor('jane.doe', 'Jane Doe').join() === 'first.last', F.formatsFor('jane.doe', 'Jane Doe'));
  t('  jdoe is flast', F.formatsFor('jdoe', 'Jane Doe').join() === 'flast', '');
  t('  a mismatch fits nothing', F.formatsFor('jsmith', 'Jane Doe').length === 0, '');
}

console.log('\nLEARNING THE FORMAT');
{
  const two = F.learnFormat([
    { email: 'mark.hughes@acme.ie', context: 'Media contact: Mark Hughes, mark.hughes@acme.ie' },
    { email: 'sinead.kelly@acme.ie', context: 'Sinead Kelly (Head of Comms) sinead.kelly@acme.ie' },
    { email: 'press@acme.ie', context: 'press@acme.ie' },
  ], 'acme.ie');
  t('  two named addresses agree -> confident first.last', two.confident && two.format === 'first.last', JSON.stringify(two));
  t('  a role mailbox is not evidence', two.evidence.indexOf('press@acme.ie') === -1, JSON.stringify(two.evidence));

  const one = F.learnFormat([{ email: 'mark.hughes@acme.ie', context: 'Mark Hughes mark.hughes@acme.ie' }], 'acme.ie');
  t('  one sighting is not a format', !one.confident, JSON.stringify(one));

  const split = F.learnFormat([
    { email: 'mark.hughes@acme.ie', context: 'Mark Hughes' },
    { email: 'skelly@acme.ie', context: 'Sinead Kelly' },
  ], 'acme.ie');
  t('  two addresses that disagree -> not confident', !split.confident, JSON.stringify(split));

  const other = F.learnFormat([
    { email: 'mark.hughes@gmail.com', context: 'Mark Hughes' },
    { email: 'sinead.kelly@partner.com', context: 'Sinead Kelly' },
  ], 'acme.ie');
  t('  addresses on other domains do not count', !other.format, JSON.stringify(other));

  const noNames = F.learnFormat([
    { email: 'customer.care@acme.ie' }, { email: 'sales.team@acme.ie' }, { email: 'jobs@acme.ie' },
  ], 'acme.ie');
  t('  "customer.care" and "sales.team" are not people', !noNames.format, JSON.stringify(noNames));

  const flast = F.learnFormat([
    { email: 'mhughes@acme.ie', context: 'Mark Hughes, Director mhughes@acme.ie' },
    { email: 'skelly@acme.ie', context: 'Contact Sinead Kelly at skelly@acme.ie' },
  ], 'acme.ie');
  t('  flast learned from names', flast.confident && flast.format === 'flast', JSON.stringify(flast));
  t('  ...and built for the recruiter', F.buildAddress(flast.format, 'Aoife Byrne', 'acme.ie') === 'abyrne@acme.ie', '');
}

console.log('\nTHE WHOLE LOOKUP, AGAINST A FAKE WEB');
const site = (pages, mx) => async (url) => {
  const ok = (body, json) => ({ ok: true, text: async () => body, json: async () => json });
  if (/dns-query|dns\.google/.test(url)) return ok('', { Answer: mx ? [{ type: 15, data: '10 mx.acme.ie.' }] : [] });
  for (const [re, body] of pages) if (re.test(url)) return ok(body);
  return { ok: false, status: 404, text: async () => '' };
};
(async () => {
  const PEOPLE = [{ name: 'Aoife Byrne', title: 'Senior Technical Recruiter', tier: 'recruiter' }];
  {
    const r = await F.find({ domain: 'acme.ie', people: PEOPLE, fetchFn: site([
      [/duckduckgo/, '<div class="result">Press release ... Media: Mark Hughes, mark.hughes@acme.ie</div>'
        + '<div class="result">Speaker Sinead Kelly <a>sinead.kelly@acme.ie</a></div>'],
    ], true) });
    t('  found from search snippets', r.email === 'aoife.byrne@acme.ie', JSON.stringify(r));
    t('  ...labelled format-matched, never verified', r.verification === 'format-matched' && r.requiresReview === true, JSON.stringify(r));
    t('  ...and it says what it was built from', r.evidence.length === 2, JSON.stringify(r.evidence));
  }
  {
    const cfKey = 0x33;
    const cf = (e) => cfKey.toString(16) + [...e].map((c) => (c.charCodeAt(0) ^ cfKey).toString(16).padStart(2, '0')).join('');
    const r = await F.find({ domain: 'acme.ie', people: PEOPLE, fetchFn: site([
      [/acme\.ie\/impressum/, '<p>Geschäftsführer: Mark Hughes <span data-cfemail="' + cf('mhughes@acme.ie') + '">[email&#160;protected]</span></p>'],
      [/acme\.ie\/press/, '<p>Sinead Kelly, skelly@acme.ie</p>'],
    ], true) });
    t('  found from the company\'s own pages, through Cloudflare', r.email === 'abyrne@acme.ie', JSON.stringify(r));
  }
  {
    const r = await F.find({ domain: 'acme.ie', people: PEOPLE, fetchFn: site([
      [/duckduckgo/, 'Mark Hughes mark.hughes@acme.ie'],
    ], true) });
    t('  one sighting -> nothing built', !r.email && r.status === 'format-not-confirmed', JSON.stringify(r));
  }
  {
    const r = await F.find({ domain: 'acme.ie', people: PEOPLE, fetchFn: site([
      [/duckduckgo/, 'Mark Hughes mark.hughes@acme.ie. Sinead Kelly sinead.kelly@acme.ie'],
    ], false) });
    t('  a domain that takes no mail -> nothing built', !r.email && r.status === 'domain-takes-no-mail', JSON.stringify(r));
  }
  {
    const r = await F.find({ domain: 'acme.ie', people: [], fetchFn: site([], true) });
    t('  no person -> nothing built', !r.email && r.status === 'no-person', JSON.stringify(r));
  }
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
