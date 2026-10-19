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
 * keeps a board only when its name matches the employer (a Workday site
 * by its tenant name), and adds it to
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
  // Established tech employers with hiring hubs in Europe and the UK
  // (your list of 300, less the ones already on the starter list or
  // below). Most post on Workday; the other names are the names their
  // Workday or job-board sites go by. Looked up first.
  const ESTABLISHED = [
    ['Microsoft'], ['Google'], ['Amazon', 'aws'], ['Apple'], ['Meta', 'facebook'], ['Oracle'], ['IBM'], ['Salesforce'], ['SAP'],
    ['Adobe'], ['Cisco'], ['Intel'], ['NVIDIA'], ['AMD'], ['Qualcomm'], ['Dell Technologies', 'dell'], ['HP Inc.', 'hp'],
    ['Hewlett Packard Enterprise', 'hpe'], ['Samsung Electronics', 'samsung'], ['Arm'], ['ASML'], ['Infineon'],
    ['STMicroelectronics'], ['NXP'], ['Nokia'], ['Ericsson'], ['Siemens'], ['Bosch', 'boschgroup'], ['Philips'],
    ['Schneider Electric'], ['ABB'], ['Analog Devices'], ['Texas Instruments'], ['Micron', 'microntechnology'], ['Synopsys'],
    ['Cadence Design Systems', 'cadence'], ['Keysight'], ['NetApp'], ['Logitech'], ['ServiceNow'], ['Workday'], ['Atlassian'],
    ['Autodesk'], ['Intuit'], ['Broadcom / VMware', 'broadcom', 'vmware'], ['Red Hat'], ['Snowflake'], ['Confluent'],
    ['Zendesk'], ['DocuSign'], ['Dynatrace'], ['New Relic'], ['Akamai'], ['OVHcloud'], ['Unity', 'unity3d', 'unitytechnologies'],
    ['Dassault Systèmes', '3ds'], ['Sage', 'sagegroup'], ['OpenText'], ['Sitecore'], ['Temenos'], ['Finastra'], ['Murex'],
    ['Amadeus'], ['Bentley Systems', 'bentley'], ['PTC'], ['Hexagon'], ['AVEVA'], ['Visma'], ['Unit4'], ['Exact'],
    ['TeamViewer'], ['SUSE'], ['Canonical'], ['JetBrains'], ['Xero'], ['UiPath'], ['Zoom', 'zoomvideo'], ['Shopify'], ['Box'],
    ['Pure Storage'], ['Wix', 'wixcom'], ['monday.com', 'monday'], ['Canva'], ['Indeed'], ['LinkedIn'], ['Snap', 'snapchat'],
    ['TikTok / ByteDance', 'tiktok', 'bytedance'], ['Yahoo'], ['Booking.com', 'booking', 'bookingholdings'], ['Zalando'],
    ['Delivery Hero'], ['Just Eat Takeaway', 'justeat', 'takeaway'], ['Uber'], ['Expedia', 'expediagroup'], ['Skyscanner'],
    ['Trivago'], ['eBay'], ['Vinted'], ['Allegro'], ['Otto Group', 'otto'], ['ASOS'],
    ['Ocado Technology', 'ocado', 'ocadogroup'], ['Adevinta'], ['Auto Trader UK', 'autotrader'], ['Rightmove'],
    ['Prosus / OLX', 'prosus', 'olx', 'olxgroup'], ['HERE Technologies'], ['TomTom'], ['Tesla'],
    ['BMW Group IT', 'bmwgroup', 'bmw'], ['Mercedes-Benz Tech Innovation', 'mercedesbenz', 'mbtech'],
    ['CARIAD / Volkswagen', 'cariad', 'volkswagen', 'volkswagengroup'], ['Continental'],
    ['Warner Bros. Discovery', 'warnerbros', 'wbd'], ['Disney', 'disneycareers'], ['Sky'], ['BBC'], ['DAZN'], ['SiriusXM'],
    ['AdsWizz'], ['Thomson Reuters'], ['RELX / Elsevier', 'relx', 'elsevier'], ['Wolters Kluwer'], ['Bloomberg'],
    ['Springer Nature'], ['Pearson'], ['Garmin'], ['Flutter Entertainment', 'flutter', 'flutterint'], ['Entain'], ['bet365'],
    ['Sportradar'], ['Trustpilot'], ['Sony Interactive Entertainment', 'sonyglobal', 'sie', 'sony'], ['Electronic Arts', 'ea'],
    ['Ubisoft'], ['Activision Blizzard / King', 'activisionblizzard', 'activision', 'king'], ['Rockstar Games'], ['Riot Games'],
    ['Epic Games'], ['Supercell'], ['Rovio'], ['CD Projekt', 'cdprojektred'], ['Paradox Interactive', 'paradox'],
    ['Embracer Group', 'embracer'], ['Playtika'], ['Wargaming'], ['Jagex'], ['Frontier Developments'], ['Creative Assembly'],
    ['Nintendo European R&D', 'nintendo'], ['Sega Europe', 'sega'], ['Roblox'], ['PayPal'], ['Klarna'], ['Revolut'],
    ['Starling Bank', 'starling'], ['Worldpay'], ['Mastercard'], ['Visa'], ['American Express', 'aexp'], ['Fiserv'],
    ['FIS', 'fisglobal'], ['Global Payments', 'tsys'], ['Nexi'], ['Worldline'],
    ['Block / Square', 'block', 'square', 'squareup'], ['Euronext'], ['LSEG'], ['Deutsche Börse', 'deutscheboerse'],
    ['S&P Global', 'spglobal', 'spgi'], ['Moody\'s'], ['MSCI'], ['FactSet'], ['Experian'],
    ['SS&C', 'ssc', 'ssctech', 'ssctechnologies'], ['Citco'], ['Avaloq'], ['eToro'], ['Equifax'], ['TransUnion'],
    ['Morningstar'], ['Broadridge'], ['Jane Street'], ['Citadel / Citadel Securities', 'citadel', 'citadelsecurities'],
    ['Optiver'], ['IMC Trading', 'imc'], ['Flow Traders'], ['Two Sigma'], ['Jump Trading'], ['Hudson River Trading', 'wehrtyou'],
    ['DRW', 'drweng'], ['G-Research'], ['XTX Markets', 'xtxmarketstechnologies'], ['Man Group'],
    ['Squarepoint', 'squarepointcapital'], ['Susquehanna / SIG', 'susquehanna', 'sig'],
    ['Tower Research', 'towerresearchcapital'], ['CrowdStrike'], ['Palo Alto Networks'], ['Fortinet'], ['Check Point'],
    ['Darktrace'], ['Sophos'], ['Rapid7'], ['Tenable'], ['Zscaler'], ['Proofpoint'], ['Mimecast'], ['ESET'],
    ['Gen Digital / Avast', 'gendigital', 'avast'], ['WithSecure'], ['SentinelOne'], ['CyberArk'], ['Trend Micro'], ['Vodafone'],
    ['BT Group', 'bt'], ['Deutsche Telekom / T-Systems', 'telekom', 'deutschetelekom', 'tsystems'], ['Orange'], ['Telefónica'],
    ['Liberty Global'], ['Virgin Media O2'], ['Three UK'], ['Swisscom'], ['KPN'], ['Accenture'], ['Deloitte'], ['PwC'], ['KPMG'],
    ['EY', 'eyglobal'], ['Capgemini'], ['CGI'], ['Atos / Eviden', 'atos', 'eviden'], ['Sopra Steria'], ['Infosys'], ['TCS'],
    ['Wipro'], ['HCLTech', 'hcl'], ['Cognizant'], ['Tech Mahindra'], ['NTT DATA'], ['Fujitsu'], ['DXC Technology', 'dxc'],
    ['EXL Service', 'exl'], ['Endava'], ['EPAM', 'epamsystems'], ['Globant'], ['SoftServe'], ['Netcompany'], ['Tietoevry'],
    ['Computacenter'], ['Softcat'], ['Logicalis'], ['Expleo'], ['Alten'], ['Akkodis'], ['Inetum'], ['Indra'], ['Reply'],
    ['Avanade'], ['BCG X', 'bcg'], ['McKinsey / QuantumBlack', 'mckinsey', 'quantumblack'],
  ];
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
  ];
  const ALL = ESTABLISHED.concat(LIST).map(([name, ...also]) => ({ name, also }));

  const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  const keyOf = (e) => fold(e.name);
  // A board name may add one of these to the employer's name.
  const SUFFIX = /^(?:careers?|jobs|inc|hq|io|group|global|app|tech|com|eu|uk|ie|ltd|gmbh|ai|labs?|bank|technologies|software|team|hiring|corp|corporate|external|ext|plc|se|ag|international|intl)?$/;

  /** True when this board name belongs to this employer. */
  // A Workday token is "<host>/<tenant>/<site>": the tenant is the name.
  function tenantOf(token) {
    const s = String(token || '');
    if (!/myworkday(?:jobs|site)\.com\//i.test(s)) return s;
    return s.split('/')[1] || '';
  }
  function matches(entry, token) {
    const t = fold(tenantOf(token));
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
    const name = entry.name.split(' / ')[0];
    return '"' + name + '" (site:myworkdayjobs.com OR site:job-boards.greenhouse.io OR site:boards.greenhouse.io OR site:jobs.lever.co OR site:jobs.ashbyhq.com)';
  }

  /** The employers to look up this run, in list order. */
  function due(state, n, now) {
    const t = Number(now) || Date.now();
    const s = state || {};
    return ALL.filter((e) => {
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

  const api = { LIST: ALL, KEY, due, matches, queryFor, record, keyOf, tenantOf };
  root.NamedEmployers = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
