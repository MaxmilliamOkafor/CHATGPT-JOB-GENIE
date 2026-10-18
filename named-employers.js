/**
 * Job Genie - Employers you named
 *
 * Employers from the list you gave (UK, Ireland, the rest of Europe and
 * remote), left out where the employer only hires elsewhere, has closed or
 * been bought, or keeps its jobs off Greenhouse, Lever and Ashby. Ones
 * already on the starter list are not repeated.
 *
 * A name is not a board: Miro's Greenhouse board is "realtimeboardglobal".
 * So each Autopilot run looks a few of them up on DuckDuckGo and Bing,
 * keeps a board only when its name matches the employer, and adds it to
 * your list, where it is checked like every other employer (and dropped
 * if it later answers "not found"). One with no matching board after three
 * looks is left alone for 60 days. One you removed from your list is not
 * added back.
 *
 * globalThis.NamedEmployers = { LIST, KEY, due, matches, queryFor }
 */
(function (root) {
  'use strict';
  const KEY = 'jg_named_employers';
  const TRIES = 3;
  const REST_DAYS = 60;

  // [name, ...other names its board may use]
  const LIST = [
    // Ireland
    ['BrowserStack'], ['Nitro', 'gonitro', 'nitrosoftware'], ['Odeko'], ['Teamwork.com', 'teamwork'],
    // United Kingdom
    ['Accredible'], ['Adthena'], ['AlphaSights'], ['Benefex', 'hellobenefex'], ['BrightHR'], ['busuu'],
    ['Container Solutions', 'containersolutions'], ['Contino'], ['Cookpad'], ['Elvie', 'chiaro'], ['Equal Experts', 'equalexperts'],
    ['Fluidly'], ['FreeAgent'], ['Freetrade'], ['FundApps'], ['Kahoot!', 'kahoot'], ['Lab49'], ['Made Tech', 'madetech'],
    ['MyTutor'], ['Octopus Energy', 'octopusenergy'], ['Permutive'], ['Redgate', 'redgatesoftware'], ['RVU', 'rvu', 'uswitch'],
    ['Signal AI', 'signalai'], ['Simply Business', 'simplybusiness'], ['SuperAwesome'], ['tails.com', 'tails', 'tailscom'],
    ['Tes', 'tes'], ['ThreatSpike Labs', 'threatspike'], ['V7', 'v7labs'], ['YLD'], ['YunoJuno'], ['Zencargo'], ['Xplor', 'xplortechnologies'],
    ['Flower Labs', 'flower', 'flowerlabs'], ['InfoSum'], ['Cossack Labs', 'cossacklabs'],
    ['Bumble', 'bumble', 'bumbleinc'], ['Thoughtworks', 'thoughtworks'], ['Unboxed'], ['Red Badger', 'redbadger'], ['SaleCycle'],
    ['Firemind'], ['Enki'], ['Cognitran'], ['Collabora'], ['Formidable', 'formidablelabs', 'nearform'],
    // Rest of Europe
    ['Algolia'], ['Anyfin'], ['Auto1', 'auto1group'], ['AutoScout24', 'autoscout24'], ['Backbase'], ['BRYTER'], ['Cabify'],
    ['CARTO'], ['Cashlink'], ['Haiilo', 'coyo'], ['DataChef'], ['DigitalService', 'digitalservicebund'], ['Dixa'], ['Doctolib'],
    ['Kleinanzeigen', 'kleinanzeigen', 'adevintakleinanzeigen'], ['Eidu'], ['Engel & Völkers Technology', 'engelvoelkers', 'engelvolkers'],
    ['Facile.it', 'facileit', 'facile'], ['Filestage'], ['Flatfox'], ['Fonoa'], ['Freeletics'], ['Funda'], ['Gcore', 'gcorelabs'],
    ['Holaluz'], ['InvestSuite'], ['JustWatch'], ['Kiwi.com', 'kiwicom', 'kiwi'], ['Leapsome'], ['Mapbox'], ['Monite'],
    ['NewStore'], ['Nmbrs'], ['Native Instruments', 'nativeinstruments'], ['Nord Security', 'nordsecurity', 'nordsec', 'nordpass'],
    ['Oda'], ['Smartly.io', 'smartly', 'smartlyio'], ['Storytel'], ['STRV'], ['Taxdoo'], ['Toggl'], ['Tooploox'], ['uberall'],
    ['Wallapop'], ['WeTransfer'], ['Exoscale'], ['Paessler'], ['Ataccama'], ['Doist'], ['RapidAPI'], ['Convious'], ['Dentolo'],
    ['Emarsys'], ['Legalstart'], ['Ori', 'oriindustries'], ['Pygmalios'], ['Rebase', 'rebaseconsulting'], ['Reaktor'],
    ['Resourcify'], ['Sahaj', 'sahajsoftware'], ['Stacc'], ['Surglogs'], ['Trendency'], ['Valuemotive'],
    ['Visma e-conomic', 'eeconomic'],
    // Remote
    ['Automattic'], ['Buffer'], ['DuckDuckGo', 'duckduckgo', 'duckduckgojobs'], ['Mozilla'], ['Wikimedia Foundation', 'wikimedia'],
    ['Mattermost'], ['Platform.sh', 'platformsh', 'upsun'], ['Svix'], ['Close', 'closeio'], ['ConvertKit', 'kitcom'], ['Articulate'],
    ['Sourcegraph'], ['CircleCI'], ['CloudBees'], ['Netlify'], ['Posit', 'rstudio', 'positsoftware'], ['Kinsta'], ['Plane', 'planeso'],
    ['Webflow'], ['Bugcrowd'], ['PagerDuty'], ['Fairwinds'], ['Axelerant'], ['Gruntwork'], ['Test Double', 'testdouble'],
    ['Shortcut'], ['Ghost Inspector', 'ghostinspector'], ['Hashnode'], ['SerpApi'], ['Rockerbox'], ['Varsity Tutors', 'varsitytutors'],
    ['Zensurance'], ['GitHub'],
  ].map(([name, ...also]) => ({ name, also }));

  const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  const keyOf = (e) => fold(e.name);
  // A board name may add one of these to the employer's name.
  const SUFFIX = /^(?:careers?|jobs|inc|hq|io|group|global|app|tech|com|eu|uk|ie|ltd|gmbh|ai|labs?|bank|technologies|software|team|hiring)?$/;

  /** True when this board name belongs to this employer. */
  function matches(entry, token) {
    const t = fold(token);
    if (t.length < 2) return false;
    const names = [entry.name].concat(entry.also || []).map(fold).filter(Boolean);
    for (const n of names) {
      if (t === n) return true;
      // "remotecom" for Remote, "gocardlessjobs" for GoCardless.
      if (n.length >= 5 && t.startsWith(n) && SUFFIX.test(t.slice(n.length))) return true;
    }
    // A shorter board name ("octopus" for Octopus Energy) could be another
    // company: only the names listed for the employer count.
    return false;
  }

  /** The search that finds this employer's board. */
  function queryFor(entry) {
    return '"' + entry.name + '" (site:job-boards.greenhouse.io OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:jobs.ashbyhq.com)';
  }

  /** The employers to look up this run, in list order. */
  function due(state, n, now) {
    const t = Number(now) || Date.now();
    const s = state || {};
    return LIST.filter((e) => {
      const st = s[keyOf(e)];
      if (!st) return true;
      if (st.found) return false;
      return (st.tries || 0) < TRIES || t - (st.at || 0) > REST_DAYS * 86400000;
    }).slice(0, Math.max(0, Number(n) || 0));
  }

  /** The state after looking `entry` up: found boards, or one more try. */
  function record(state, entry, found, now) {
    const s = Object.assign({}, state || {});
    const k = keyOf(entry);
    const prev = s[k] || {};
    const t = Number(now) || Date.now();
    // After a rest, the count starts again.
    const tries = prev.at && t - prev.at > REST_DAYS * 86400000 ? 0 : (prev.tries || 0);
    s[k] = found && found.length ? { found: found.map((f) => f.board + ':' + f.token), at: t } : { tries: tries + 1, at: t };
    return s;
  }

  const api = { LIST, KEY, due, matches, queryFor, record, keyOf };
  root.NamedEmployers = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
