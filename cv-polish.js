/**
 * Job Genie - The last pass over the CV and cover letter, for the reader
 *
 * A recruiter decides in seconds whether to keep reading, and the page
 * gives them reasons to stop before the words do:
 *
 *   A BULLET THAT ENDS IN TWO WORDS. "...serving billions of / requests
 *   daily." leaves a line of white space, and a page of them reads as
 *   thin, padded and unfinished. Each bullet now ends on a full line or
 *   on one line: wording that says nothing ("in order to", "on a daily
 *   basis", "successfully") is cut, the least first, only as far as the
 *   bullet needs and never touching a job keyword or a number. A bullet
 *   no cut can fix is left as it was rather than lose a fact.
 *
 *   A WALL OF SKILLS. Forty comma-separated items in one paragraph, with
 *   spoken languages and "EU Citizen" in among them, is skipped by a
 *   reader and looks keyword-stuffed. It becomes labelled lines
 *   (Programming, Cloud & DevOps, Data & ML ...), every word kept, so an
 *   ATS still matches each one and a person finds theirs at a glance.
 *   The right to work is said in the header, so it leaves this list.
 *
 *   A TOOL NAME WRITTEN WRONG ("GitHub Action") reads as not knowing it.
 *
 *   THE LETTER'S DATE written the American way ("October 5, 2026") and
 *   labelled "Date:" on a letter from Dublin, and a letter header with
 *   no LinkedIn when the CV has one.
 *
 * Measured with the same widths as the DOCX (Calibri, 10.5pt body, A4).
 *
 * globalThis.CvPolish / module.exports
 */
(function (root) {
  'use strict';

  // Calibri widths per 1000 em (as docx-generator.js).
  const CALIBRI = { ' ': 226, a: 479, b: 525, c: 423, d: 525, e: 498, f: 305, g: 471, h: 525, i: 229, j: 239, k: 455, l: 229, m: 799,
    n: 525, o: 527, p: 525, q: 525, r: 349, s: 391, t: 335, u: 525, v: 452, w: 715, x: 433, y: 453, z: 395,
    A: 579, B: 544, C: 533, D: 615, E: 488, F: 459, G: 631, H: 623, I: 252, J: 319, K: 520, L: 420, M: 855, N: 646, O: 662,
    P: 517, Q: 673, R: 543, S: 459, T: 487, U: 642, V: 567, W: 890, X: 519, Y: 487, Z: 468,
    '0': 507, '1': 507, '2': 507, '3': 507, '4': 507, '5': 507, '6': 507, '7': 507, '8': 507, '9': 507,
    '.': 252, ',': 250, ':': 268, ';': 268, '-': 306, '/': 386, '@': 899, '+': 498, '(': 303, ')': 303, '|': 460, '%': 715,
    '£': 507, '$': 507, '€': 507, '&': 682, "'": 221, '’': 250, '"': 401 };
  const BODY_PT = 10.5;
  // A4 less the 900-twip margins, less the bullet's 360-twip indent.
  const BULLET_WIDTH_PT = ((11906 - 1800) - 360) / 20 * 0.97;
  const SHORT_TAIL = 0.4;   // a last line under 40% full is a short tail

  function widthPt(text, pt) {
    let w = 0;
    for (const ch of String(text || '')) w += CALIBRI[ch] || 520;
    return w * (pt || BODY_PT) / 1000;
  }

  /** Lines a bullet takes, and how full its last line is (0..1). */
  function layout(text, maxPt, pt) {
    const max = maxPt || BULLET_WIDTH_PT;
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const space = widthPt(' ', pt);
    let lines = 1, cur = 0;
    for (const w of words) {
      const ww = widthPt(w, pt);
      if (cur && cur + space + ww > max) { lines++; cur = ww; } else cur += (cur ? space : 0) + ww;
    }
    return { lines, tail: cur / max };
  }
  const shortTail = (text) => { const l = layout(text); return l.lines > 1 && l.tail < SHORT_TAIL; };

  // Words that carry nothing, cut least-first. Each is a whole phrase, so
  // what is left still reads as a sentence.
  const CUTS = [
    [/\bin order to\b/gi, 'to'],
    [/\bso that\b/gi, 'so'],
    [/\bon an? (daily|weekly|monthly|quarterly) basis\b/gi, '$1'],
    [/\bon an annual basis\b/gi, 'annually'],
    [/\bprior to\b/gi, 'before'],
    [/\bwith the aim of\b/gi, 'to'],
    [/\ba number of\b/gi, 'several'],
    [/\bapproximately\b/gi, 'about'],
    [/\butili[sz]ing\b/gi, 'using'],
    [/\butili[sz]ed\b/gi, 'used'],
    [/\butili[sz]e\b/gi, 'use'],
    [/,? which enabled\b/gi, ', enabling'],
    [/,? which allowed\b/gi, ', allowing'],
    [/\bas well as\b/gi, 'and'],
    [/\b(?:successfully|effectively|efficiently) (?=[a-z])/gi, ''],
    [/\s+(?:entirely|completely|altogether)(?=\s*[.;]?\s*$)/i, ''],
    [/\bthe team now uses\b/gi, 'the team uses'],
    [/\bthat the\b/gi, 'the'],
  ];

  /**
   * A bullet that ends in a short tail, tightened until it does not, with
   * no keyword lost. Returns the original when nothing helps.
   */
  function tightenBullet(text, keep) {
    const original = String(text || '');
    if (!shortTail(original)) return original;
    const keepLc = (keep || []).map((k) => String(k).toLowerCase()).filter(Boolean);
    const kept = (t) => keepLc.every((k) => original.toLowerCase().indexOf(k) === -1 || t.toLowerCase().indexOf(k) !== -1);
    const numbers = (t) => (t.match(/\d[\d.,]*/g) || []).join('|');
    let cur = original;
    for (const [re, to] of CUTS) {
      const next = cur.replace(re, to).replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
      if (next === cur || !kept(next) || numbers(next) !== numbers(original)) continue;
      cur = next;
      if (!shortTail(cur)) return cur.charAt(0).toUpperCase() + cur.slice(1);
    }
    return original;
  }

  // ---- skills in labelled lines ------------------------------------------
  const GROUPS = [
    ['Programming', /^(python|java|javascript|typescript|c\+\+|c#|go|golang|rust|ruby|php|scala|kotlin|swift|r|sql|t-sql|pl\/sql|bash|shell|powershell|html|css|matlab|vba|\.net|asp\.net|vb\.net)$/i],
    ['Frameworks', /\b(react|node(?:\.js)?|next\.js|angular|vue|django|flask|fastapi|spring|graphql|rest(?:ful)?(?: apis?)?|\.net|express|front[- ]?end|back[- ]?end|full[- ]?stack)\b/i],
    ['Cloud & DevOps', /\b(aws|azure|gcp|google cloud|kubernetes|docker|terraform|ansible|helm|jenkins|github actions|gitlab ci|ci\/cd|argo ?cd|linux|serverless|cloudformation|devops|sre|prometheus|grafana|datadog|microservices|git|gitops|github|gitlab|version control|continuous integration|continuous delivery|shell scripting|infrastructure as code|platform engineering|observability)\b/i],
    ['Data & ML', /\b(spark|pyspark|presto|trino|sql server|postgres(?:ql)?|mysql|mongodb|airflow|kafka|etl|elt|data pipelines?|dbt|snowflake|databricks|bigquery|redshift|hadoop|pandas|numpy|pytorch|tensorflow|scikit|keras|machine learning|deep learning|ml|ai|llms?|rag|nlp|computer vision|power bi|tableau|looker|excel|statistics|analytics|data modelling|data modeling|mlflow)\b/i],
    ['Risk & Compliance', /\b(iso ?27001|iso ?42001|soc ?2|gdpr|nist|risk|compliance|grc|audit|aml|kyc|dora|nis2|sox|pci|hipaa|(?<!version )controls?|governance|privacy)\b/i],
  ];
  const SPOKEN = /^(english|irish|french|spanish|german|italian|portuguese|dutch|polish|mandarin|chinese|cantonese|japanese|korean|arabic|hindi|russian|turkish|swedish|danish|norwegian|finnish|greek|romanian|hungarian|czech|ukrainian|yoruba|igbo|hausa)\b/i;
  const RTW = /\b(citizen|citizenship|sponsorship|right to work|work permit|visa)\b/i;
  const SKILLS_HEAD = /^(TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS|TECHNICAL PROFICIENCIES|CORE COMPETENCIES)$/;
  const isHeading = (t) => /^[A-Z][A-Z &/-]{3,}$/.test(t);
  const ROLE_TITLE_HEAD = /\b(?:engineer|developer|analyst|manager|architect|scientist|designer|consultant|specialist|administrator|lead|director|officer|associate|intern|accountant|executive|coordinator|technician|advisor|adviser|owner|head|president|vp)\b\s*$/i;

  function groupSkills(items) {
    const out = new Map();
    const add = (g, x) => { if (!out.has(g)) out.set(g, []); if (!out.get(g).some((y) => y.toLowerCase() === x.toLowerCase())) out.get(g).push(x); };
    for (let raw of items) {
      // "German (advanced) - EU Citizen": the right to work leaves, the
      // language stays.
      const bits = raw.split(/\s+[-–]\s+/).map((x) => x.trim()).filter(Boolean);
      for (const x of bits) {
        if (RTW.test(x)) continue;
        if (SPOKEN.test(x)) { add('Languages', x); continue; }
        const g = GROUPS.find(([, re]) => re.test(x));
        add(g ? g[0] : 'Professional', x);
      }
    }
    // A label over one item reads as a gap: frameworks join programming,
    // anything else joins the professional line.
    for (const [g, xs] of [...out]) {
      if (xs.length > 1 || g === 'Languages' || g === 'Professional' || g === 'Programming') continue;
      const into = g === 'Frameworks' ? 'Programming' : 'Professional';
      out.delete(g);
      for (const x of xs) add(into, x);
    }
    const order = ['Programming', 'Frameworks', 'Cloud & DevOps', 'Data & ML', 'Risk & Compliance', 'Professional', 'Languages'];
    return order.filter((g) => out.has(g)).map((g) => g + ': ' + out.get(g).join(', '));
  }

  /** The skills section as labelled lines, when it is one long list. */
  function labelSkills(lines) {
    const out = lines.slice();
    for (let i = 0; i < out.length; i++) {
      if (!SKILLS_HEAD.test(out[i].trim().toUpperCase())) continue;
      let j = i + 1;
      while (j < out.length && !out[j].trim()) j++;
      const body = [];
      let k = j;
      for (; k < out.length && out[k].trim() && !isHeading(out[k].trim()); k++) body.push(out[k].trim());
      // Already in labelled lines: left as it is.
      if (!body.length || body.some((b) => /^[A-Z][\w &/+-]{1,30}:\s/.test(b))) continue;
      const items = body.join(', ').split(/\s*[,;•|]\s*/).map((x) => x.trim()).filter(Boolean);
      if (items.length < 8) continue;
      const grouped = groupSkills(items);
      if (!grouped.length) continue;
      out.splice(j, k - j, ...grouped);
      i = j + grouped.length;
    }
    return out;
  }

  // SKILLS ALREADY IN LABELLED LINES, TIDIED. A requirement added late
  // lands on the last line ("Professional: .NET, Ad Tech, CA, ...").
  // A language, framework, cloud or data tool there moves to its own
  // line when the CV has one, and a two-letter code that names no skill
  // ("CA" from "San Francisco, CA") comes off. Nothing else changes.
  const SHORT_SKILLS = new Set(['ai', 'ml', 'bi', 'qa', 'ux', 'ui', 'go', 'r', 'c', 'pr', 'hr', 'it', 'ar', 'vr', 'ci', 'cd', '3d', '5g', 'c#', 'f#', 'os', 'db', 'ba', 'pm', 'gis', 'erp', 'crm']);
  function tidyLabelledSkills(lines) {
    const out = lines.slice();
    const at = out.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return out;
    const rows = [];
    for (let k = at + 1; k < out.length && !isHeading(out[k].trim()); k++) {
      const m = /^(\s*)([A-Z][\w &/+-]{1,30}):\s*(.*)$/.exec(out[k]);
      if (m) rows.push({ k, indent: m[1], label: m[2].trim(), items: m[3].split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean) });
    }
    if (!rows.length) return out;
    const byLabel = new Map(rows.map((r) => [r.label, r]));
    let changed = false;
    for (const r of rows) {
      if (r.label === 'Languages') {
        // "German (advanced), German": one entry per language, the one
        // that gives the level kept (12 Nov).
        const seen = new Map();
        for (const x of r.items) {
          const bare = x.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
          if (!seen.has(bare) || (/\(/.test(x) && !/\(/.test(seen.get(bare)))) seen.set(bare, x);
        }
        const one = [...seen.values()];
        if (one.length !== r.items.length) { r.items = one; changed = true; }
        continue;
      }
      const keep = [];
      for (const x0 of r.items) {
        // Half a phrase lifted from the ad ("Cross Functional", "Analytical
        // Ability") is written the way a person lists the skill.
        const x = SKILL_FRAGMENT[x0.toLowerCase()] || x0;
        if (x !== x0) changed = true;
        if (x !== x0 && r.items.concat(keep).some((y) => y !== x0 && y.toLowerCase() === x.toLowerCase())) continue;
        const bare = x.replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (/^[A-Za-z0-9#]{1,2}$/.test(bare) && !SHORT_SKILLS.has(bare.toLowerCase())) { changed = true; continue; }
        if (r.label === 'Professional' || /competenc|additional|other/i.test(r.label)) {
          const g = GROUPS.find(([, re]) => re.test(bare));
          const target = g && (byLabel.get(g[0]) || (g[0] === 'Frameworks' ? byLabel.get('Programming') : null));
          if (target && target !== r) {
            if (!target.items.some((y) => y.toLowerCase() === x.toLowerCase())) target.items.push(x);
            changed = true;
            continue;
          }
        }
        keep.push(x);
      }
      r.items = keep;
    }
    // A LONG PROFESSIONAL LINE, AS A PERSON WOULD WRITE IT. Every
    // requirement and soft skill stays; what goes is what says nothing
    // twice: "CRM" beside "Salesforce CRM" (the word is still on the
    // page for the screen to find), "Providing Application Support"
    // beside "Application Support", a bare "Mindset". A line still over
    // a dozen is split in two, the domain and tools first, then the
    // professional skills, so it does not read as one keyword dump.
    const others = rows.filter((r) => r.label !== 'Languages');
    for (const r of others) {
      if (!PRO_LABEL.test(r.label)) continue;
      const merged = mergeSkillItems(r.items, others.filter((x) => x !== r));
      if (merged.join('|') !== r.items.join('|')) { r.items = merged; changed = true; }
    }
    const pro = rows.find((r) => r.label === 'Professional');
    if (pro && pro.items.length > SPLIT_AT) {
      const soft = pro.items.filter((x) => SOFT.test(x));
      const hard = pro.items.filter((x) => !SOFT.test(x));
      if (soft.length >= 3 && hard.length >= 3) {
        const label = TOOLISH.test(hard.join(', ')) ? 'Domain & Tools' : 'Domain';
        const have = rows.find((r) => r.label === label);
        if (have) have.items = have.items.concat(hard.filter((x) => !have.items.some((y) => y.toLowerCase() === x.toLowerCase())));
        else pro.before = { label, items: hard };
        pro.items = soft;
        changed = true;
      }
    }
    // A LINE OF ONE ("Risk & Compliance: HIPAA", "Professional: Training")
    // reads as a gap: its item joins the Professional line, or the line
    // before when that is the one alone.
    const live = rows.filter((r) => r.items.length);
    const alone = live.filter((r) => r.items.length === 1 && r.label !== 'Languages' && r.label !== 'Programming' && !r.before);
    const proRow = live.find((r) => r.label === 'Professional');
    if (live.length >= 3 && alone.length && proRow && (proRow.items.length > 1 || alone.length >= 2)) {
      for (const r of alone) {
        if (r === proRow) continue;
        if (!proRow.items.some((y) => y.toLowerCase() === r.items[0].toLowerCase())) proRow.items.push(r.items[0]);
        r.items = [];
        changed = true;
      }
    }
    if (!changed) return out;
    for (const r of rows.slice().reverse()) {
      const line = r.items.length ? [r.indent + r.label + ': ' + r.items.join(', ')] : [];
      if (r.before) line.unshift(r.indent + r.before.label + ': ' + r.before.items.join(', '));
      out.splice(r.k, 1, ...line);
    }
    return out;
  }

  const PRO_LABEL = /^(?:professional|soft skills?|core competenc\w*|competenc\w*|additional(?: skills)?|other(?: skills)?|key skills)$/i;
  const SPLIT_AT = 12;
  const SOFT = /\b(?:problem[- ]solving|attention to detail|detail[- ]oriented|time management|prioriti[sz]\w*|multi[- ]?tasking|organi[sz]ation(?:al)?(?: skills)?|communication|collaborat\w*|teamwork|team ?player|leadership|ownership|accountab\w*|adaptab\w*|flexib\w*|commercial awareness|business acumen|interpersonal|mindset|initiative|critical thinking|analytical thinking|decision[- ]making|empathy|negotiat\w*|presentation|public speaking|innovat\w*|creativ\w*|customer[- ](?:focus\w*|centric\w*|obsess\w*)|relationship building|mentor\w*|coaching|resilien\w*|emotional intelligence|work ethic|self[- ]motivat\w*|proactiv\w*|learning agility|stakeholder management|conflict resolution|influenc\w*|judg(?:e)?ment|reliab\w*|integrity|curiosity|patience)\b/i;
  const TOOLISH = /\b(?:salesforce|crm|jira|confluence|servicenow|zendesk|freshdesk|intercom|hubspot|sap|oracle|workday|netsuite|excel|tableau|power bi|looker|sql|service desk|slack|notion|figma|asana|trello|monday|gainsight|totango|marketo|quickbooks|xero)\b/i;
  const FILLER = /^(?:mindset|skills?|awareness|ability|abilities|attitude|approach|experience|knowledge|expertise|proficiency|competenc(?:e|y|ies)|capabilit(?:y|ies))$/i;
  const LEAD_VERB = /^(?:providing|delivering|ensuring|offering|demonstrating|maintaining|having|being|strong|excellent|good|proven|solid|effective)\s+(?=\S)/i;
  const foldSkill = (x) => String(x || '').toLowerCase().replace(/&/g, ' and ').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').trim();

  /** One line's items with the ones that say nothing new taken out. */
  function mergeSkillItems(items, otherRows) {
    const cleaned = [];
    for (const raw of items) {
      let x = String(raw).trim();
      if (LEAD_VERB.test(x)) { x = x.replace(LEAD_VERB, ''); x = x.charAt(0).toUpperCase() + x.slice(1); }
      if (!x || FILLER.test(foldSkill(x))) continue;
      const f = foldSkill(x);
      if (cleaned.some((y) => { const g = foldSkill(y); return g === f || g === f + 's' || g + 's' === f; })) continue;
      cleaned.push(x);
    }
    const elsewhere = [].concat(...(otherRows || []).map((r) => r.items)).map(foldSkill);
    const inside = (a, b) => a !== b && (' ' + b + ' ').indexOf(' ' + a + ' ') !== -1;
    return cleaned.filter((x) => {
      const f = foldSkill(x);
      if (!f) return false;
      return !cleaned.some((y) => inside(f, foldSkill(y))) && !elsewhere.some((g) => inside(f, g) || g === f);
    });
  }

  // Tool names as their makers write them.
  const NAMES = [
    [/\bGitHub Action\b(?!s)/g, 'GitHub Actions'],
    [/\bGithub\b/g, 'GitHub'], [/\bGitlab\b/g, 'GitLab'], [/\bJavascript\b/g, 'JavaScript'], [/\bTypescript\b/g, 'TypeScript'],
    [/\bPowerBI\b/g, 'Power BI'], [/\bpower bi\b/gi, 'Power BI'], [/\bPostgresql\b/gi, 'PostgreSQL'], [/\bMongodb\b/g, 'MongoDB'], [/\bPytorch\b/g, 'PyTorch'],
    [/\bTensorflow\b/g, 'TensorFlow'], [/\bNode\.JS\b/g, 'Node.js'], [/\bFastApi\b/g, 'FastAPI'], [/\bLinkedin\b/g, 'LinkedIn'], [/\bN8[nN]\b/g, 'n8n'],
  ];
  const fixNames = (t) => NAMES.reduce((s, [re, to]) => s.replace(re, to), String(t || ''));

  const BULLET = /^(\s*(?:[•●▪◦‣∙·]|-|\*)\s+)(.*)$/;

  // ---- the posting's own names, cleaned --------------------------------
  // A careers page titled "Careers at Eucalyptus" gave the letter "the
  // Senior Product Designer position at Careers at Eucalyptus"; a title
  // scraped with its place gave "Senior Product Designer - CRO, London, UK"
  // under the name.
  function cleanEmployerName(v) {
    return String(v || '').replace(/^\s*(?:careers?|jobs?|work|working|life|join us)\s+(?:at|@|with)\s+/i, '')
      .replace(/^\s*join\s+(?=[A-Z])/, '')
      .replace(/\s*(?:[-|–:]\s*)?(?:careers?|jobs?|job board|careers page|hiring)\s*$/i, '')
      // "NextRoll Inc." is "NextRoll" in a sentence: the legal suffix gave
      // the letter "at NextRoll Inc.." and "NextRoll Inc. Sells the ...".
      .replace(/,?\s+(?:Inc\.?|Incorporated|LLC|L\.L\.C\.|Ltd\.?|Limited|plc|PLC|GmbH|S\.A\.?|B\.V\.?|Corp\.?|Corporation|Pty\.? Ltd\.?)\s*$/i, '').trim();
  }
  const PLACE_END = /(?:\s*[,|–-]\s*(?:[Rr]emote|[Hh]ybrid|[Oo]n[- ]?[Ss]ite|[Ii]n[- ][Oo]ffice))+\s*$|\s*,\s*[A-Z][\w .'-]{1,40}(?:,\s*(?:UK|U\.K\.|US|USA|[A-Z]{2}|United Kingdom|United States|Ireland|England|Scotland|Wales|Germany|France|Netherlands|Spain|Italy|Portugal|Belgium|Switzerland|Sweden|Denmark|Norway|Finland|Poland|Austria|Canada|Australia|India|Singapore))\s*$/;
  const REGION_WORDS = "UK|U\\.K\\.|GB|United Kingdom|Great Britain|England|Scotland|Wales|Ireland|Northern Ireland|US|USA|U\\.S\\.|United States|EU|EMEA|Europe|EEA|DACH|Nordics|Benelux|UKI|UK&I|UK & Ireland|UK and Ireland|APAC|LATAM|AMER|North America|Germany|France|Netherlands|Spain|Italy|Portugal|Belgium|Switzerland|Sweden|Denmark|Norway|Finland|Poland|Austria|Canada|Australia|India|Singapore";
  const COUNTRY_END = new RegExp('(?:\\s*,\\s*|\\s+[-\u2013\u2014|]\\s+)(?:(?:Remote|Hybrid)\\s*[-\u2013(,]?\\s*)?(?:' + REGION_WORDS + ')(?:\\s*[/&,]\\s*(?:' + REGION_WORDS + '))*\\)?(?:\\s*\\(?(?:Remote|Hybrid)\\)?)?\\s*$', 'i');
  const COUNTRY_PAREN = new RegExp('\\s*\\((?:(?:Remote|Hybrid)\\s*[-,]?\\s*)?(?:' + REGION_WORDS + ')(?:\\s*[/&,-]\\s*(?:' + REGION_WORDS + '|Remote|Hybrid))*\\)\\s*$', 'i');
  // "Experian Senior Software Engineer" for "Senior Software Engineer -
  // Python" (the browser tab's name cut at the dash, 25 Dec 2026): the job
  // title's own first words are not part of the employer.
  function employerNotTitle(company, title) {
    const c = String(company || '').trim().split(/\s+/), t = String(title || '').trim().toLowerCase().split(/\s+/);
    for (let n = Math.min(c.length - 1, t.length); n >= 2; n--) {
      if (c.slice(-n).join(' ').toLowerCase() === t.slice(0, n).join(' ')) return c.slice(0, -n).join(' ').replace(/[\s,|:\u2013\u2014-]+$/, '') || String(company || '');
    }
    return String(company || '');
  }
  function cleanJobTitle(v, location) {
    let t = String(v || '').trim();
    const loc = String(location || '').toLowerCase();
    // ", London, UK" first, then ", London" when London is where the job is.
    // "2026 - Senior Agentic AI Researcher/Engineer - Permanent" (Huawei,
    // 25 Dec 2026): the hiring year and the kind of contract are not the job.
    {
      // "(m/w/d)", "(d/f/m)", "(all genders)": the tag German ads must carry.
      t = t.replace(/\s*(?:[-\u2013|,]\s*)?[([](?:[mwfdxhi*]\s*[/|]\s*){1,3}[mwfdxhi*][)\]]/gi, '').replace(/\s*[([](?:all genders?|gn|any gender)[)\]]/gi, '')
        .replace(/\s+(?:[-\u2013|]\s*)?(?:[mwfdx]\/){2}[mwfdx]$/i, '').trim();
      const u = t.replace(/^20\d\d\s*(?:[-\u2013\u2014|:]\s*)?(?=[A-Z])/, '')
        .replace(/\s*(?:\s[-\u2013\u2014]|[,|])\s*(?:permanent|contract(?:or)?|full[- ]?time|part[- ]?time|fixed[- ]term|temporary|FTC|perm)(?:\s+(?:role|position|contract))?$/i, '')
        .replace(/\s*\((?:permanent|contract(?:or)?|full[- ]?time|part[- ]?time|fixed[- ]term|temporary|FTC|perm)\)$/i, '').trim();
      if (/[A-Za-z]{3}/.test(u)) t = u;
      // "Senior Backend Engineer, AI Platform - 100% Remote - Europe"
      // (Hostaway, 26 Dec 2026): how remote, and where, is not the job.
      t = t.replace(/\s*(?:[-\u2013\u2014,|]\s*)?\(?\b(?:100\s?%|fully|full)[\s-]remote\b\)?(?:\s*[-\u2013\u2014,|(]\s*[A-Z][A-Za-z ,&/]{1,30}\)?)?\s*$/i, '').trim() || t;
    }
    for (let i = 0; i < 3 && PLACE_END.test(t); i++) t = t.replace(PLACE_END, '').trim();
    // "Product AnalyticsDublin": the page ran the place onto the title (4 Dec).
    const city = String(location || '').split(/[,|(]/)[0].trim();
    const glued = /([a-z)])((?:Dublin|London|Berlin|Paris|Amsterdam|Madrid|Barcelona|Lisbon|Warsaw|Krakow|Prague|Munich|Zurich|Stockholm|Copenhagen|Oslo|Helsinki|Toronto|Vancouver|Montreal|Sydney|Melbourne|Singapore|Bangalore|Bengaluru|Hyderabad|Mumbai|Tokyo|Remote|Hybrid|Cork|Galway|Belfast|Edinburgh|Manchester|Glasgow|New York|San Francisco|Seattle|Austin|Boston|Chicago|Denver|Atlanta|Los Angeles|Tel Aviv|Dubai))(?:,\s*[A-Z][\w .]+)?$/;
    if (glued.test(t)) t = t.replace(glued, '$1').trim();
    else if (city.length > 2 && new RegExp('[a-z)]' + esc(city) + '$').test(t)) t = t.slice(0, t.length - city.length).trim();
    // A country or region at the end names where the job is, not the job
    // (Cohere "Solutions Architect (SA), UK", JumpCloud "Manager, Sales
    // Engineering - United Kingdom" on a remote role, 24 Dec 2026): it
    // went into the CV headline, the letter and the file name.
    for (let i = 0; i < 2; i++) {
      const before = t;
      t = t.replace(COUNTRY_END, '').trim();
      t = t.replace(COUNTRY_PAREN, '').trim();
      if (t === before) break;
    }
    // "Senior solutions architect" (WRITER on Ashby, 24 Dec 2026): a title
    // written in sentence case reads as a title in the CV and the letter.
    {
      const w = t.split(/\s+/);
      if (w.length >= 2 && w.length <= 7 && /^[A-Z]/.test(w[0]) && w.slice(1).every((x) => /^[a-z][a-z-]*$/.test(x)) && w.slice(1).some((x) => x.length > 3)) {
        t = w.map((x, k) => (k > 0 && /^(?:of|and|for|in|the|to|a|an|on|at|with|or)$/.test(x) ? x : x.charAt(0).toUpperCase() + x.slice(1))).join(' ');
      }
    }
    // "(SA)" after "Solutions Architect": the title's own initials.
    t = t.replace(/\s*\(([A-Z]{2,4})\)/g, (m0, ab) => {
      const words = t.replace(/\(.*?\)/g, '').split(/[\s,/-]+/).filter((w) => /^[A-Z]/.test(w));
      for (let k = 0; k + ab.length <= words.length; k++) {
        if (words.slice(k, k + ab.length).map((w) => w[0]).join('') === ab) return '';
      }
      return m0;
    }).trim();
    const m = /^(.*\S)(?:\s*[,|]\s*|\s+[-–]\s+)([A-Z][\w .'-]{1,40})$/.exec(t);
    // Only a real part of the location: "Data Analyst - London" in London.
    // Never "Global Solutions Architect - Cloud" because a misread location
    // held the word "cloud" (Rubrik, 19 Dec 2026).
    const segs = loc.split(/[,;|/()]+|\s+[-\u2013\u2014]\s+/).map((x) => x.trim()).filter(Boolean);
    if (m && segs.includes(m[2].toLowerCase().trim()) && loc.indexOf(t.toLowerCase()) === -1) t = m[1];
    return t;
  }

  // The header block: one headline under the name. A second one ("Software
  // Engineer | Go and AI", written by another pass) is dropped; it held
  // "|" and was taken for the contact line, which broke the header.
  const CONTACTISH = (t) => /@|https?:\/\/|www\.|\+?\d[\d\s().-]{6,}/.test(t)
    || /\b[\w-]+\.(?:com|io|dev|app|me|net|org|ai|co)\b/i.test(t);
  // THE HEADER TEXT AS THE DOCX SHOWS IT. The preview and Copy show the
  // text, and it still read "Email: ..." and "EU citizen, no visa
  // sponsorship needed" after the DOCX header had been shortened.
  const SHORT_RTW = [
    [/^\s*(?:irish|british) citizen,? (?:with )?full right to work in the uk and ireland\b.*$/i, 'UK & Ireland work authorised'],
    [/^\s*(?:eu|european union|eea) citizen\b.*$/i, 'EU work authorised'],
  ];
  // A US job, and the profile says you can work there: "US work
  // authorised", as short as "EU work authorised".
  const US_RTW = 'US work authorised';
  const RTW_SEG = /^\s*(?:(?:irish|british|eu|european union|eea|[a-z]+) citizen\b.*(?:sponsorship|right to work|authori[sz]ed).*|(?:uk & ireland|eu|us) work authorised|uk & irish work rights|no sponsorship needed|authori[sz]ed to work in the (?:us|usa|united states)\b.*)$/i;
  function tidyContactLine(line, o) {
    if (!CONTACTISH(line) || !/[|·]/.test(line)) return line;
    const opts = o || {};
    const segs = line.split(/\s*[|·]\s*/).map((x) => x.trim()).filter(Boolean).map((x) => {
      const lab = /^(?:e-?mail|phone|mobile|tel|linkedin|github|portfolio|website)\s*:\s*(.+)$/i.exec(x);
      if (lab) x = lab[1].trim();
      if (opts.usJob && opts.usAuthorised && RTW_SEG.test(x)) return US_RTW;
      const r = SHORT_RTW.find(([re]) => re.test(x));
      return r ? r[1] : x;
    });
    return segs.join('  |  ');
  }

  function oneHeadline(lines, o) {
    const first = lines.findIndex((l) => l.trim());
    if (first < 0) return lines;
    const out = lines.slice(0, first + 1);
    let headlines = 0, i = first + 1;
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) { out.push(lines[i]); continue; }
      if (/^[A-Z][A-Z &/-]{3,}$/.test(t)) break;       // first section heading
      if (CONTACTISH(t)) { out.push(tidyContactLine(lines[i], o)); continue; }
      headlines++;
      if (headlines === 1) out.push(lines[i].replace(PLACE_END, '').replace(PLACE_END, '').trimEnd());
      // any further headline line is dropped
    }
    return out.concat(lines.slice(i));
  }

  // "..., enhancing overall system efficiency and user experience." A
  // clause bolted on to fill a line, with no number and only vague words,
  // says nothing the bullet did not; it is cut.
  const VAGUE = /\b(overall|efficiency|experience|decision making|ownership|accessibility|reliability|effectively|seamless|robust|impactful|value|quality|engagement|collaboration|communication|teams?|performance|productivity|best practices?)\b/i;
  function cutPadding(text) {
    // ", enhancing ..." and "... and enhancing ..." at the end alike.
    const m = /^(.*?\S)(?:,\s+|\s+and\s+)((?:enhancing|improving|ensuring|boosting|driving|fostering|supporting|covering|strengthening|demonstrating|showcasing)\b[^,.;]*)\.?\s*$/i.exec(text);
    if (!m || /\d/.test(m[2]) || !VAGUE.test(m[2]) || m[1].length < 50) return text;
    return m[1].replace(/[,;]\s*$/, '') + '.';
  }
  // A lone "Contract." bullet goes back after the job title above it, as
  // "(Contract)": a bullet of one word reads as a broken line.
  const EMP_BULLET = /^\s*(?:[•●▪◦‣∙·]|-|\*)\s*(contract|contractor|part[\s-]?time|freelance|temporary|fixed[\s-]?term|interim|internship|secondment)\.?\s*$/i;
  const ROLE_DATE = /\b(?:19|20)\d{2}\b|\bpresent\b/i;
  function employmentTypeOnTitle(lines) {
    const out = lines.slice();
    for (let i = 0; i < out.length; i++) {
      const m = EMP_BULLET.exec(out[i]);
      if (!m) continue;
      let t = i - 1;
      while (t >= 0 && !out[t].trim()) t--;
      if (t < 0 || BULLET.test(out[t])) continue;
      // The title line, not the company-and-dates line.
      if (ROLE_DATE.test(out[t]) && t > 0 && !ROLE_DATE.test(out[t - 1])) { /* title above dates */ }
      const label = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
      if (!/\((?:contract|part|freelance|temporary|fixed|interim|intern|secondment)/i.test(out[t])) {
        const tab = out[t].indexOf('\t');
        out[t] = tab === -1 ? out[t].replace(/\s*$/, '') + ' (' + label + ')' : out[t].slice(0, tab).replace(/\s*$/, '') + ' (' + label + ')' + out[t].slice(tab);
      }
      out.splice(i, 1);
      i--;
    }
    return out;
  }
  // A WORD THAT IS NO TOOL. "React, TypeScript, Java, Frontend and
  // GraphQL", "Python, js and PyTorch": a fragment like "js" or "Frontend"
  // in a list of tools reads as a slip and is taken out. A tool in a
  // bullet's list is a claim about that work, so one your profile never
  // names goes too, even when the posting asks for it: "(Python, Node.js,
  // iOS and C++)" on a back-end bullet, "React Native" on a web tool
  // (4 Nov). The posting's word was never yours to claim there. With no
  // profile to check against, only the fragments go.
  const NOT_A_TOOL = /^(?:js|ts|ui|ux|api|apis|frontend|backend|front[- ]end|back[- ]end|fullstack|full[- ]stack|coding|programming|software|development|technology|tools?)$/i;
  function dropUnnamedTools(text, corpus, jobWords) {
    const has = (w) => !corpus || new RegExp('(^|[^a-z0-9+#.])' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9+#])', 'i').test(corpus);
    // A full stop belongs to a name only with a letter after it ("Node.js"):
    // "GraphQL. The old tool..." is a name and the next sentence.
    // "iOS", "macOS" and "jQuery" start lower-case and are names too.
    const ITEM = '(?:[A-Z](?:[\\w+#-]|\\.(?=\\w))*(?:\\s[A-Z](?:[\\w+#-]|\\.(?=\\w))*)?|[a-z]+[A-Z][\\w+#-]*|js|ts|[a-z][\\w-]*\\.js)';
    const LIST = new RegExp('\\b(' + ITEM + '(?:,\\s+' + ITEM + ')+,?\\s+and\\s+' + ITEM + ')(?![\\w+#-]|\\.\\w)', 'g');
    return String(text).replace(LIST, (list, _l, at, whole) => {
      // Places, offices and teams are facts, not tools.
      if (/\b(?:across|between|from|to)\s*$/i.test(whole.slice(0, at)) || /^\s*(?:offices?|markets?|countries|regions?|cities|sites?|teams?|hubs?)\b/i.test(whole.slice(at + list.length))) return list;
      const items = list.split(/,\s+|,?\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      if (items.length < 3) return list;
      const keep = items.filter((x) => /^(?:apis?|ui|ux)$/i.test(x) || (!NOT_A_TOOL.test(x) && has(x)));
      // Most of the list must be known tools, or it is not a list of tools.
      if (keep.length === items.length || keep.length < 2 || keep.length * 2 < items.length) return list;
      return keep.length === 2 ? keep[0] + ' and ' + keep[1] : keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1];
    });
  }
  // AN INTERNATIONAL NUMBER WITHOUT ITS TRUNK ZERO: "+353 087 426 1508"
  // is "+353 87 426 1508", "+44 (0)20" is "+44 20"; Italy (+39) keeps its
  // 0. NOT APPLIED to the CV or letter: the DOCX writes the trunk zero on
  // purpose (docx-generator.js normalizePhoneToken), because ATS parsers
  // read "+353 087 426 1508" as a phone and miss "+353 87 426 1508". Kept
  // for any place that needs the dialling form.
  function fixPhones(text) {
    return String(text || '').replace(/(^|[^\w+])\+(\d{1,3})(\s*\(0\)\s*|[\s.-]+0[\s.-]*)(?=\d)/g, (m0, pre, cc, sp) => (
      /^(?:39|378|379)$/.test(cc) ? m0 : pre + '+' + cc + ' '));
  }
  const ARTICLES = [[/\b(an?) (LLMs|APIs|SDKs|GPUs|KPIs)\b/g, (m0, a, w) => a + ' ' + w.slice(0, -1)]];
  const fixArticles = (t) => ARTICLES.reduce((s, [re, to]) => s.replace(re, to), t);

  // The old closing line, in the new words: "Interested in applying this
  // experience to the X role, bringing 9 years of relevant experience that
  // meets the position's stated experience requirement." reads as a
  // template. The role stays named (an ATS looks for it there).
  const OLD_CLOSE = /\s*Interested in applying (?:this|my|these) (?:experience|skills?) to the (.+?) role(?:,\s*bringing \d+ years of relevant experience[^.]*)?\./gi;

  /**
   * The CV, polished. opts.keep: the job's keywords (never cut).
   * Returns { text, changes: [what changed] }.
   */
  const WORD_NAMED_TOOL = /^(?:segment|heap|mode|linear|monday|notion|front|basecamp|loom|pitch|close|gong|outreach|clay)$/i;
  const SKILL_FRAGMENT = {
    'cross functional': 'Cross-functional Collaboration',
    'cross-functional': 'Cross-functional Collaboration',
    'analytical ability': 'Analytical Skills',
    'analytical abilities': 'Analytical Skills',
    'communication ability': 'Communication',
    'problem solving ability': 'Problem Solving',
  };

  // ── NEVER INSIDE A NOUN PHRASE (12 Nov) ─────────────────────────────
  // "cutting annual (operational efficiency) infrastructure cost": the
  // posting's word was dropped between an adjective and its noun. After an
  // ordinary lower-case word, a word in brackets goes only where the phrase
  // ends: before punctuation, the end, or a joining word such as "in",
  // "for" or "and". After a tool's name it reads as meant: "GitHub Actions
  // (CI/CD) pipelines".
  const MID_PHRASE = (rest) => /^\s+[A-Za-z]/.test(rest)
    && !/^\s+(?:in|on|for|with|and|or|but|by|to|across|from|at|of|that|which|who|so|while|within|into|using|via|through|after|before|during|over|under|as|then|than|cutting|reducing|saving|leading)\b/i.test(rest);

  // ── WHERE A POSTING'S WORD MAY GO BESIDE YOURS (25 Nov) ─────────────
  // A Lumos CV read "Authored (Documentation) the Terraform modules" and
  // "Replaced Jenkins with GitHub (version control) Actions": the word sat
  // after the opening verb, and inside a product's name. An ATS checker
  // marked the CV down for it. Never after the bullet's first word, never
  // after a past-tense verb, never between two words of a name.
  function GLOSS_FITS(body, at, hit) {
    if (at === 0) return false;
    // Never beside a bracket already there: "(MLOps) (distributed
    // systems at scale, ...)" stacked two (Terzo CV, 25 Nov).
    if (/^\s*\(/.test(body.slice(at + hit.length)) || /\)\s*$/.test(body.slice(0, at))) return false;
    if (/^[A-Za-z]+ed$/.test(hit) && !/^[A-Z]{2,}/.test(hit)) return false;
    const rest = body.slice(at + hit.length);
    if (/^[A-Z0-9]/.test(hit) && /^\s+[A-Z][\w.+#-]*/.test(rest) && !/^\s+(?:I|A)\b/.test(rest)) return false;
    return true;
  }

  // ── THE SAME BULLET UNDER TWO ROLES (25 Nov) ────────────────────────
  // Two Citi roles both read "Replaced a 40 tab Excel reporting pack..."
  // and "Trained 24 analysts...", one with "reducing", the other
  // "lowering". A recruiter reads a copied line as padding. The later copy
  // goes (the first, more recent role keeps it), unless that would leave a
  // role with no bullet at all.
  const SIG_WORDS = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 || /\d/.test(w)));
  function sameAs(a, b) {
    const A = SIG_WORDS(a), B = SIG_WORDS(b);
    if (A.size < 5 || B.size < 5) return false;
    let both = 0;
    for (const w of A) if (B.has(w)) both++;
    return both / Math.min(A.size, B.size) >= 0.75;
  }
  function experienceRoles(lines) {
    const roles = [];
    let inExp = false, cur = null, lastWasBullet = false;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; cur = null; continue; }
      if (isHeading(t)) { inExp = false; continue; }
      if (!inExp || !t) continue;
      if (BULLET.test(lines[i])) {
        if (!cur) { cur = { bullets: [] }; roles.push(cur); }
        cur.bullets.push(i); lastWasBullet = true;
      } else {
        if (lastWasBullet || !cur) { cur = { bullets: [] }; roles.push(cur); }
        lastWasBullet = false;
      }
    }
    return roles.filter((r) => r.bullets.length);
  }
  // A ROLE WHOSE ONLY BULLET IS A COPY (Lumos PDF, 25 Nov): Citi's Junior
  // Analyst role carried the Data Analyst role's "Replaced a 40 tab Excel
  // reporting pack" word for word, so one piece of work was claimed twice.
  // Its own bullet comes back from your profile when the profile has one
  // the CV does not already use; otherwise the copy goes and the role
  // stands on its title and dates.
  function ownBulletFromProfile(lines, r, profileText, used) {
    if (!profileText) return '';
    let s = r.bullets[0] - 1;
    while (s >= 0 && lines[s].trim() && !BULLET.test(lines[s]) && !isHeading(lines[s].trim())) s--;
    const head = lines.slice(s + 1, r.bullets[0]).map((l) => l.split('\t')[0].trim()).filter((l) => l.length >= 4 && !/\d{4}/.test(l));
    const title = head.find((l) => !/^(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(l) && l !== head[0]) || head[0];
    if (!title) return '';
    const P = String(profileText).split('\n');
    const core = title.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
    for (let k = 0; k < P.length; k++) {
      if (BULLET.test(P[k]) || P[k].toLowerCase().indexOf(core) === -1) continue;
      for (let j = k + 1; j < P.length && j < k + 30; j++) {
        if (!P[j].trim()) continue;
        const m = BULLET.exec(P[j]);
        if (!m) { if (j > k + 3) break; continue; }
        if (!used.some((u) => sameAs(u, m[2]))) return m[2].trim();
      }
    }
    // The profile's saved experience is JSON (the popup passes it that
    // way): the role's own entry runs from its title to the next "}",
    // and its bullets are the sentences quoted inside it.
    const flat = String(profileText);
    let from = flat.toLowerCase().indexOf(core);
    while (from !== -1) {
      const close = flat.indexOf('}', from);
      const entry = flat.slice(from, close === -1 ? from + 3000 : close);
      const said = entry.match(/"((?:[^"\\]|\\.){40,500})"/g) || [];
      for (const q of said) {
        const s = JSON.parse(q).replace(/^\s*(?:[•●▪◦‣∙·]|-|\*)\s+/, '').trim();
        if (/^[A-Z][a-z]+/.test(s) && /\s/.test(s) && !used.some((u) => sameAs(u, s))) return s;
      }
      from = flat.toLowerCase().indexOf(core, from + core.length);
    }
    return '';
  }
  function noRepeatedBullets(lines, changes, profileText) {
    const roles = experienceRoles(lines);
    // A copy is swapped for that role's own bullet from your profile; with
    // none found it stays. A bullet is never deleted (25 Nov).
    const swap = new Map();
    const seen = [];
    const all = roles.flatMap((r) => r.bullets.map((i) => BULLET.exec(lines[i])[2]));
    for (const r of roles) {
      for (const i of r.bullets) {
        const body = BULLET.exec(lines[i])[2];
        if (seen.some((s) => sameAs(s, body))) {
          const own = ownBulletFromProfile(lines, r, profileText, all.concat(seen, [...swap.values()]));
          if (own) { swap.set(i, own); seen.push(own); continue; }
        }
        seen.push(body);
      }
    }
    if (!swap.size) return lines;
    changes.push('repeated bullet');
    return lines.map((l, i) => (swap.has(i) ? BULLET.exec(l)[1] + swap.get(i) : l));
  }

  // ── ONE TENSE IN A ROLE (25 Nov) ─────────────────────────────────────
  // "Deliver ranking model improvements" and "Hold primary on-call" sat
  // among "Cut", "Rewrote" and "Rebuilt" in one role. Where most of a
  // role's bullets open in the past tense, the rest follow.
  const PRESENT_OPENER = { deliver: 'Delivered', manage: 'Managed', own: 'Owned', lead: 'Led', build: 'Built', run: 'Ran', hold: 'Held', design: 'Designed', develop: 'Developed', maintain: 'Maintained', support: 'Supported', drive: 'Drove', oversee: 'Oversaw', write: 'Wrote', partner: 'Partnered', mentor: 'Mentored', coordinate: 'Coordinated', create: 'Created', analyse: 'Analysed', analyze: 'Analyzed', automate: 'Automated', monitor: 'Monitored', review: 'Reviewed', handle: 'Handled', implement: 'Implemented', deploy: 'Deployed', operate: 'Operated', train: 'Trained', produce: 'Produced', provide: 'Provided', serve: 'Served', work: 'Worked', collaborate: 'Collaborated', ship: 'Shipped', architect: 'Architected', define: 'Defined', establish: 'Established', present: 'Presented', report: 'Reported', test: 'Tested', investigate: 'Investigated', resolve: 'Resolved' };
  let PAST_FORMS = null;
  function oneTenseInARole(lines, changes) {
    const out = lines.slice();
    let changed = false;
    for (const r of experienceRoles(lines)) {
      const first = r.bullets.map((i) => (/^([A-Za-z]+)/.exec(BULLET.exec(out[i])[2]) || [])[1] || '');
      if (!PAST_FORMS) PAST_FORMS = new Set(Object.values(IRREGULAR_PAST).concat(Object.values(PRESENT_OPENER)).map((w) => w.toLowerCase()));
      const past = first.filter((w) => /[a-z]ed$/i.test(w) || PAST_FORMS.has(w.toLowerCase())).length;
      if (past * 2 < first.length) continue;
      r.bullets.forEach((i, k) => {
        const to = PRESENT_OPENER[first[k].toLowerCase()];
        if (!to || !/^[A-Z]/.test(first[k])) return;
        const m = BULLET.exec(out[i]);
        out[i] = m[1] + to + m[2].slice(first[k].length);
        changed = true;
      });
    }
    if (changed) changes.push('tense');
    return out;
  }

  // ── A SUMMARY ABOUT THE JOB APPLIED FOR (25 Nov) ────────────────────
  // An IT Security Analyst CV's summary cited a credit-risk reporting
  // suite, while the bullet about leading security architecture through an
  // ISO 27001 pre-audit sat further down. An ATS checker read the CV as a
  // data analyst's. Where the summary's achievement names none of what the
  // posting asks for and a bullet of yours names several, that bullet's
  // work becomes the achievement. Your own words; nothing new is claimed.
  function summaryForTheJob(lines, asked, changes) {
    const want = (asked || []).map((x) => String(x || '').trim()).filter((x) => x.length >= 2);
    if (want.length < 3) return lines;
    const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !isHeading(lines[end].trim())) end++;
    while (end > at + 1 && !lines[end - 1].trim()) end--;   // the blank line before the next heading stays
    const para = lines.slice(at + 1, end).join(' ').replace(/\s+/g, ' ').trim();
    if (!para) return lines;
    const T = root.KeywordTaxonomy;
    const hits = (text) => want.filter((k) => {
      if (new RegExp('(?:^|[^\\w+#])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\w+#])', 'i').test(text)) return true;
      if (T && typeof T.appearsIn === 'function') { try { return T.appearsIn(text, k); } catch (e) {} }
      return false;
    }).length;
    const sentences = para.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [para];
    if (sentences.length < 3) return lines;
    // The opener and the "Bringing this experience..." close stay.
    const closeAt = sentences.findIndex((s) => /^\s*Bringing this experience to\b/i.test(s));
    const last = closeAt === -1 ? sentences.length : closeAt;
    if (last < 2) return lines;
    const middle = sentences.slice(1, last).join('').trim();
    // The role's own words count most: "security" in "IT Security Analyst".
    const role = closeAt === -1 ? '' : (/to the (.+?) role/i.exec(sentences[closeAt]) || [])[1] || '';
    const roleWords = role.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length >= 4 && !/^(?:senior|junior|lead|principal|staff|analyst|engineer|developer|manager|specialist|associate|officer|consultant|administrator|intern|graduate|head|director)$/.test(w));
    const named = (w, text) => new RegExp('(?:^|[^a-z])' + w, 'i').test(text);
    const score = (text) => hits(text) + 2 * roleWords.filter((w) => named(w, text)).length;
    // Kept when it already speaks to the job as well as any bullet could.
    // A summary that never names the role's field gives way to any bullet
    // that does and says more; otherwise it needs a clear margin.
    const offField = roleWords.length && !roleWords.some((w) => named(w, middle));
    let best = null, bestHits = score(middle) + (offField ? 0 : 1);
    // THE JOB ON THE HEADLINE DECIDES WHAT KIND OF PROOF FITS (McKesson,
    // 6 Dec 2026): "Owned the product roadmap and wrote requirements" led a
    // Sr. Java Software Engineer's summary. A product bullet fits a product,
    // project or analyst job; a security-audit bullet fits a security job.
    const headline = String((lines.slice(1, 4).find((l) => l.trim() && !/[@|]/.test(l)) || '')).trim();
    const offKind = (b) => (/\b(?:product roadmap|roadmap|acceptance criteria|requirements)\b/i.test(b) && headline && !/product|project|program|owner|analyst|business|consult|manager/i.test(headline))
      || (/\b(?:iso 27001|pre-audit|security architecture|segmentation)\b/i.test(b) && headline && !/secur|cyber|risk|compliance|architect/i.test(headline));
    for (const r of experienceRoles(lines)) {
      for (const i of r.bullets) {
        const raw = BULLET.exec(lines[i])[2];
        const b = raw.replace(/\s*\([^)]*\)/g, '').trim();
        if (b.length > 240 || offKind(b)) continue;
        const n = score(raw);
        if (n > bestHits) { best = b; bestHits = n; }
      }
    }
    if (!best) return lines;
    const rebuilt = [sentences[0].trim(), best.replace(/[.;,\s]*$/, '.')].concat(sentences.slice(last).map((s) => s.trim())).join(' ');
    changes.push('summary for the job');
    return lines.slice(0, at + 1).concat([rebuilt], lines.slice(end));
  }

  // ── A REQUIREMENT IS NOT A VERB (12 Nov) ────────────────────────────
  // "Ability to understand complex technical ecosystems" in a Stripe ad
  // came back as "Understood complex technical ecosystems by architecting
  // a UK retailer's migration...": the posting's line grafted on as the
  // bullet's opening, with the real work demoted to a "by ...ing" clause.
  // The graft goes; the work leads, in the past tense.
  const IRREGULAR_PAST = { lead: 'Led', build: 'Built', run: 'Ran', write: 'Wrote', drive: 'Drove', make: 'Made', take: 'Took', set: 'Set', cut: 'Cut', put: 'Put', bring: 'Brought', buy: 'Bought', sell: 'Sold', teach: 'Taught', win: 'Won', grow: 'Grew', hold: 'Held', keep: 'Kept', send: 'Sent', spend: 'Spent', meet: 'Met', find: 'Found', give: 'Gave', begin: 'Began', choose: 'Chose', deal: 'Dealt', shape: 'Shaped', rewrite: 'Rewrote', rebuild: 'Rebuilt', oversee: 'Oversaw', undertake: 'Undertook' };
  const GRAFT = /^(?:Understood|Demonstrated|Showed|Showcased|Exhibited|Displayed|Possessed|Proved|Evidenced|Applied (?:an? |my )?(?:ability|understanding|knowledge)|Leveraged (?:an? |my )?(?:ability|understanding|knowledge|expertise))\b[^,;.]{0,90}?\bby ([a-z]{3,}ing)\b\s*/;
  function graftPast(gerund) {
    const stem = gerund.replace(/ing$/, '');
    for (const base of [stem, stem + 'e', stem.replace(/(.)\1$/, '$1')]) if (IRREGULAR_PAST[base]) return IRREGULAR_PAST[base];
    return stem.charAt(0).toUpperCase() + stem.slice(1) + (/e$/.test(stem) ? 'd' : 'ed');
  }
  // A lower-case gloss left inside a noun phrase by an earlier run
  // ("annual (operational efficiency) infrastructure cost") comes out.
  const strayGloss = (s) => String(s || '').replace(/(^|[^\w-])([a-z][a-z-]*) \(([a-z][a-z /-]{3,40})\)(?=( [A-Za-z][\s\S]*)$)/g, (m0, pre, w, g, rest) => (MID_PHRASE(rest) ? pre + w : m0));
  function noGraftedAbility(body) {
    body = strayGloss(body);
    const m = GRAFT.exec(String(body || ''));
    if (!m) return body;
    return graftPast(m[1]) + ' ' + body.slice(m[0].length);
  }
  // The same graft inside a letter sentence: "I also understood complex
  // technical ecosystems by architecting..." -> "I also architected...".
  const LETTER_GRAFT = /\b(I(?: also)?) (?:understood|demonstrated|showed|showcased|exhibited|displayed|proved)\b[^,;.]{0,90}?\bby ([a-z]{3,}ing)\b/g;
  const letterGraftOut = (l) => strayGloss(l).replace(LETTER_GRAFT, (m0, who, ger) => who + ' ' + graftPast(ger).toLowerCase());

  // KEYWORD TAGS ARE NOT PART OF A BULLET (3 Dec). Saved bullets carried
  // trailing tags such as "...in parallel (MLOps) (distributed systems at
  // scale, model serving, latency p99, throughput)." and tailoring copied
  // them onto every CV: a recruiter reads a bracketed run of buzzwords as
  // padding. A bracket at the END of a bullet naming concepts is cut; a
  // tool list, an abbreviation of the words before it ("Google Cloud (GCP)") and
  // anything with a number in it stay.
  function isAbbrevOf(inner, before) {
    const a = String(inner || '').replace(/[^A-Za-z]/g, '');
    if (!/^[A-Z][A-Za-z]{1,7}$/.test(String(inner || '').trim()) || a.length < 2) return false;
    const words = String(before || '').split(/[\s/-]+/).filter(Boolean).slice(-a.length - 2);
    const initials = words.map((w) => w.charAt(0).toUpperCase()).join('');
    return initials.indexOf(a.toUpperCase()) !== -1;
  }
  function dropTrailingTags(text) {
    let t = String(text || '');
    for (let k = 0; k < 4; k++) {
      const m = /^(.*\S)\s*\(([^()]{1,160})\)\s*(\.?)\s*$/.exec(t);
      if (!m) break;
      const inner = m[2].trim();
      const items = inner.split(/\s*[,;]\s*/).filter(Boolean);
      // A tag run names concepts ("model serving", "prompt engineering"),
      // not the tools the work used: "(Prometheus, Grafana, Datadog)" and
      // "(Airflow, SQL Server)" are the bullet's own tools and stay. Once
      // one tag run is cut, a lone term left in brackets before it goes too.
      const concept = items.some((x) => (/^[a-z]/.test(x) && /\s/.test(x)) || (/\//.test(x) && (/[a-z]{3,} [a-z]/.test(x) || /^(?:agile|scrum|kanban|lean)\//i.test(x))));
      const tagLike = items.length && (concept || k > 0) && items.every((x) => x.split(/\s+/).length <= 5) && !/(?:^|[\s(,;])\d|%|£|\$|€/.test(inner)
        && !/\b(?:i|we|was|were|is|are|which|that|then|when)\b/i.test(inner);
      if (!tagLike || (items.length === 1 && isAbbrevOf(inner, m[1]))) break;
      t = m[1].replace(/[,;:]\s*$/, '') + (m[3] || (/[.!?]$/.test(m[1]) ? '' : '.'));
    }
    return t.replace(/\.\.$/, '.');
  }
  // "9+ years of experience across AWS, Cross-functional and stakeholder,
  // at Meta" (4 Dec, MongoDB): the strengths list carried adjectives and
  // half phrases. Only real names stay: a tool, a practice in capitals.
  function knownTool(x) {
    const T = root.KeywordTaxonomy;
    try { const c = T && T.categoryOf ? T.categoryOf(x) : ''; return !!c && c !== 'Soft Skills'; } catch (e) { return false; }
  }
  function scopeThatReads(line) {
    return String(line || '').replace(/(\d+\+? years of experience) across ([^.]+?)(, at |\.)/, (m0, yrs, list, tail) => {
      const items = list.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      const good = items.filter((x) => /^[A-Z0-9]/.test(x) && !/^[A-Z][a-z]+-[a-z]+$/.test(x)
        && !/(?:al|ive|ic|ous|ful|able|ible)$/.test(x) && !/^(?:and|or|the|stakeholder|stakeholders)$/i.test(x)
        // One plain word is a real name only when it is a known tool or an
        // acronym: "Vulnerability" was half of "Vulnerability Management".
        && (/\s/.test(x) || /^[A-Z0-9][A-Z0-9+#./-]+$/.test(x) || knownTool(x))
        // ...or a plain area of work in two to four words: "credit risk
        // reporting", "regulatory reporting" (ABBYY live, 7 Dec 2026).
        || /^[a-z][a-z0-9]+(?: [a-z0-9]+){1,3}$/.test(x) && !/(?:al|ive|ic|ous|ful|able|ible)$/.test(x.split(' ').pop()));
      if (good.length === items.length && good.length > 1) return m0;
      // One name left of a list ("across Python, at Meta") reads as a slip:
      // the employers carry the sentence on their own.
      if (good.length <= 1) return yrs + (tail === '.' ? '.' : tail.replace(/^, /, ' '));
      const joined = good.length === 1 ? good[0] : good.slice(0, -1).join(', ') + ' and ' + good[good.length - 1];
      return yrs + ' across ' + joined + tail;
    });
  }

  function polishCv(text, opts) {
    const o = opts || {};
    const changes = [];
    let lines = String(text || '').split('\n');
    const before = lines.join('\n');
    // A US job where the profile says you can work in the US.
    let usAuthorised = false;
    if (o.usJob && typeof o.authorisedFor === 'function') {
      try { usAuthorised = o.authorisedFor('Are you authorised to work in the United States?') === 'Yes'; } catch (e) {}
    }
    lines = employmentTypeOnTitle(oneHeadline(lines, { usJob: !!o.usJob, usAuthorised }));
    if (lines.join('\n') !== before) changes.push('headline');
    lines = lines.map((l) => {
      const m = BULLET.exec(l);
      if (!m) return l.replace(OLD_CLOSE, (m0, title) => ' Bringing this experience to the ' + (cleanJobTitle(title) || title) + ' role.');
      // ", ...through effective communication" bolts a keyword onto real work.
      const plain = claimPadding(m[2].replace(/,?\s+through effective (?:communication|collaboration|stakeholder management)(?: of [^,.]*)?(?=[,.]|$)/i, ''));
      const t = tightenBullet(cutPadding(dropUnnamedTools(noGraftedAbility(dropTrailingTags(plain)), o.profileText || '', o.keep)), o.keep);
      if (t !== m[2]) changes.push('bullet');
      return m[1] + t;
    });
    // The employer's own name is not one of your skills ("Domain & Tools:
    // New Relic, ..." on a CV for New Relic), unless your profile names it.
    const employer = cleanEmployerName(o.company || '');
    if (employer && !(o.profileText && new RegExp('\\b' + esc(employer) + '\\b', 'i').test(o.profileText))) {
      const skillsAt = lines.findIndex((l) => /^\s*(?:TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS|CORE COMPETENCIES)\s*$/i.test(l));
      if (skillsAt !== -1) {
        for (let i = skillsAt + 1; i < lines.length && !/^[A-Z][A-Z &/]{3,}$/.test(lines[i].trim()); i++) {
          const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(lines[i]);
          if (!m) continue;
          // "DataKind At DataKind" (5 Nov): any item naming the employer.
          const items = m[2].split(/\s*,\s*/).filter((x) => x && !new RegExp('(?:^|[^\\w])' + esc(employer) + '(?![\\w])', 'i').test(x));
          if (items.join(', ') !== m[2]) { lines[i] = items.length ? m[1] + items.join(', ') : ''; changes.push('employer not a skill'); }
        }
      }
    }
    lines = noCutOffBullets(lines, changes);
    lines = noAdjacentClaims(lines, o.profileText || '', changes);
    lines = educationYearOnly(lines, changes);
    // olderRolesCondensed no longer runs (25 Nov): every bullet is kept,
    // as the server's RULE 11b says. Tailoring rewrites a bullet; it
    // never takes one away.
    lines = noPerksInSkills(lines, o.posting || "", o.profileText || "", changes);
    lines = backedSkillsOnly(lines, o.profileText || '', changes, o.asked);
    lines = noRepeatedBullets(lines, changes, o.profileText || "");
    lines = oneTenseInARole(lines, changes);
    lines = postingWordBesideYours(lines, o.asked, changes);
    lines = summaryForTheJob(lines, o.asked, changes);
    lines = lines.map((l) => { const f = scopeThatReads(l); if (f !== l) changes.push('summary'); return f; });
    lines = toolsYouUsed(lines, changes);
    lines = skillLinesWithTheirPeers(lines, changes);
    lines = conceptsOutOfToolRows(lines, changes);
    lines = headlineYouCanBack(lines, o.profileText || '', changes);
    lines = skillsAPersonWrites(lines, changes);
    const labelled = skillsForTheFocus(tidyLabelledSkills(labelSkills(lines)), o.careerFocus, changes);
    if (labelled.join('\n') !== lines.join('\n')) changes.push('skills');
    let out = labelled.join('\n');
    const named = fixArticles(fixNames(out));
    if (named !== out) changes.push('names');
    out = named;
    return { text: out, changes, changed: out !== before };
  }

  // ── ONLY SKILLS YOU CAN SHOW ──────────────────────────────────────────
  // The AlphaSense CV (2 Nov) listed Intune, Equipment Lifecycle and Device
  // Management under Domain: the posting's words, named nowhere in the
  // profile or the work above. An ATS scores them; the recruiter asks about
  // them and finds nothing. A skill stays when the profile records it or the
  // CV's own experience shows it ("Major Incident Management" stands on an
  // incident-management bullet). Spoken languages are left alone, and when
  // most of the list would go the profile is too thin to judge by.
  // ── A PERK IS NOT A SKILL (Lumos PDF, 25 Nov) ────────────────────────
  // "FSA, HSA, T-Mobile" and "Core Competencies: Employee Assistance
  // Program (EAP)" reached the Skills section of an IT Security CV: the
  // posting's benefits list (health accounts, the EAP, a phone discount)
  // read as keywords. A benefit never goes on a CV, asked for or not; and a
  // word the posting uses only in its benefits, company blurb or legal
  // text (T-Mobile, a parent company) goes too, unless your CV or profile
  // shows it. Any skills line left empty comes off.
  const PERK = /^(?:fsas?|hsas?|eap|employee assistance program(?: \(eap\))?|health savings accounts?(?: \(hsas?\))?|flexible spending accounts?(?: \(fsas?\))?|401\s*\(?k\)?(?: plan)?|403\s*\(?b\)?|pto|paid time off|paid holidays|dental|vision|health insurance|life insurance|disability insurance|wellness(?: program)?|tuition (?:reimbursement|assistance)|parental leave|maternity leave|paternity leave|stock options|espp|rsus?|referral bonus(?:es)?|commuter benefits?|gym (?:membership|attendance)|bonus options?|employee discounts?|discounts?)$/i;
  const NOT_THE_JOB = new Set(['company', 'benefits', 'legal', 'application', 'working-conditions']);
  function noPerksInSkills(lines, posting, profileText, changes) {
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !/^[A-Z][A-Z &/]{3,}$/.test(lines[end].trim())) end++;
    const evidence = lines.slice(0, at).concat(lines.slice(end)).join('\n') + '\n' + (profileText || '');
    const has = (text, term) => new RegExp('(?:^|[^\\w+#])' + esc(term) + '(?![\\w+#])', 'i').test(text);
    let segs = null;
    const J = root.JDRequirements;
    if (posting && J && typeof J.segment === 'function') { try { segs = J.segment(posting); } catch (e) { segs = null; } }
    const onlyOutsideTheJob = (term) => {
      if (!segs || !segs.length) return false;
      const where = segs.filter((s) => has(s.text, term));
      return where.length > 0 && where.every((s) => NOT_THE_JOB.has(s.section));
    };
    const out = lines.slice();
    let changed = false;
    for (let i = at + 1; i < end; i++) {
      const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(out[i]);
      if (!m || /languages?|spoken/i.test(m[1])) continue;
      const items = m[2].split(/\s*,\s*/).filter(Boolean);
      const kept = items.filter((item) => {
        const term = item.trim();
        const bare = term.replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (PERK.test(term) || PERK.test(bare)) return false;
        if (has(evidence, bare)) return true;
        return !onlyOutsideTheJob(bare);
      });
      if (kept.length !== items.length) { out[i] = kept.length ? m[1] + kept.join(', ') : ''; changed = true; }
    }
    if (!changed) return lines;
    changes.push('perk not a skill');
    return out.filter((l, i) => !(i > at && i < end && l === '' && lines[i] !== ''));
  }

  // ── YOUR TOOLS STAY IN YOUR BULLETS (Terzo CV, 25 Nov) ───────────────
  // The rewrite turned "AWS microservices on EKS" into "AWS (cloud
  // infrastructure) microservices", "service-level objectives" into
  // "formal reliability targets", and left out the Jenkins to GitHub
  // Actions and ArgoCD bullet on a job asking for CI/CD. An ATS checker
  // then read Kubernetes, CI/CD and SLO as "in skills, absent from the
  // work". Two rules, from your own saved bullets only:
  //   1. A rewritten bullet that lost a tool your own bullet named goes
  //      back to your own words (the rewrite rule the tailoring is given:
  //      "keep the candidate's original sentence unchanged instead").
  //   2. A bullet of yours the rewrite left out comes back under its role
  //      (one per role, roles under five bullets) when it shows something
  //      the posting asks for that nothing else in the experience shows.
  // Nothing is invented: every word comes from your profile.
  function profileBullets(opts) {
    const out = [];
    const push = (employer, body) => {
      const s = String(body || '').replace(/^\s*(?:[•●▪◦‣∙·]|-|\*)\s+/, '').trim();
      if (employer && s.length >= 30 && /\s/.test(s)) out.push({ employer: String(employer).trim(), body: s });
    };
    for (const job of [].concat(opts.experience || [])) {
      if (!job || typeof job !== 'object') continue;
      const employer = job.company || job.employer || job.organisation || job.organization || job.company_name || '';
      for (const key of ['bullets', 'achievements', 'responsibilities', 'highlights', 'description', 'details', 'accomplishments']) {
        const v = job[key];
        if (Array.isArray(v)) v.forEach((x) => push(employer, typeof x === 'string' ? x : (x && (x.text || x.description)) || ''));
        else if (typeof v === 'string') v.split(/\n|(?:^|\s)•\s/).forEach((x) => push(employer, x));
      }
    }
    if (opts.baseCv) for (const b of cvBulletEmployers(opts.baseCv)) push(b.employer, b.body);
    return out;
  }
  const sameEmployer = (a, b) => { const x = String(a).toLowerCase().trim(), y = String(b).toLowerCase().trim(); return !!x && !!y && (x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0); };
  function toolsIn(text) {
    const T = root.KeywordTaxonomy;
    if (!T || typeof T.sweep !== 'function') return [];
    try {
      return T.sweep(text).map((x) => x.label).filter((l) => !VAGUE_SKILL.test(l) && (() => { try { return TOOL_KIND.has(T.categoryOf(l)); } catch (e) { return false; } })());
    } catch (e) { return []; }
  }
  function yourToolsStay(text, opts) {
    const o = opts || {};
    // A profile bullet put back here carries no keyword tag run: it was put
    // back raw after polishCv had cut the tags, so "(MLOps) (distributed
    // systems at scale, ...)" and "(vector databases, Pinecone/pgvector)"
    // reached a data analyst CV (2K, 17 Dec 2026).
    const mine = profileBullets(o).map((s) => Object.assign({}, s, { body: dropTrailingTags(s.body) }));
    if (!mine.length) return text;
    const T = root.KeywordTaxonomy;
    const shows = (hay, term) => (T && typeof T.appearsIn === 'function' ? (() => { try { return T.appearsIn(hay, term); } catch (e) { return false; } })() : new RegExp('(?:^|[^\\w])' + esc(term) + '(?![\\w])', 'i').test(hay));
    const lines = String(text || '').split('\n');
    // Each experience bullet, with its role's employer and last line.
    const roles = [];
    let inExp = false, employer = '', prevBullet = true, cur = null;
    lines.forEach((raw, i) => {
      const t = raw.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; prevBullet = true; return; }
      if (isHeading(t)) { inExp = false; return; }
      if (!inExp || !t) return;
      const b = BULLET.exec(raw);
      if (b) { if (cur) cur.bullets.push(i); prevBullet = true; return; }
      if (prevBullet) { employer = t.split('\t')[0].trim(); cur = { employer, bullets: [], head: i }; roles.push(cur); }
      cur.last = i;
      prevBullet = false;
    });
    const share1 = (a, b) => { const A = [...SIG_WORDS(a)]; const B = SIG_WORDS(b); return A.length ? A.filter((w) => B.has(w)).length / A.length : 0; };
    const share = (a, b) => Math.max(share1(a, b), share1(b, a));
    // The word itself: the taxonomy files on-call with incident response,
    // and a rewrite that kept only the second still lost the first.
    const literal = (hay, term) => new RegExp('(?:^|[^\\w-])' + esc(term) + '(?![\\w-])', 'i').test(hay);
    const implied = (hay, term) => shows(hay, term) || (T && typeof T.impliedIn === 'function' && (() => { try { return T.impliedIn(hay, term); } catch (e) { return false; } })());
    const asked = (o.asked || []).map((x) => String(x || '').trim()).filter((x) => x.length > 1);
    const out = lines.slice();
    const used = new Set();
    let changed = false;
    // 1. A rewrite that lost your tool.
    for (const r of roles) {
      for (const i of r.bullets) {
        const m = BULLET.exec(out[i]);
        let best = null, score = 0;
        mine.forEach((s, k) => { if (!sameEmployer(s.employer, r.employer)) return; const sc = share(s.body, m[2]); if (sc > score) { score = sc; best = k; } });
        if (best === null || score < 0.5) continue;
        used.add(best);
        // A tool you named, or a word the posting asks for (on-call), that
        // your bullet had and the rewrite lost.
        const lost = toolsIn(mine[best].body).filter((tool) => !shows(m[2], tool))
          .concat(asked.filter((term) => literal(mine[best].body, term) && !literal(m[2], term)));
        if (lost.length) { out[i] = m[1] + mine[best].body; changed = true; }
      }
    }
    // 2. EVERY BULLET IS KEPT (25 Nov, server RULE 11b): "i never asked to
    // remove bullets". Where a role came back with fewer bullets than your
    // profile gives it, the ones the rewrite left out come back, in your
    // order. Only as many as are missing, so a rewrite that changed a
    // bullet's words past recognition is never doubled.
    const adds = [];
    for (const r of roles) {
      const own = [];
      mine.forEach((s, k) => { if (sameEmployer(s.employer, r.employer) && !own.some((j) => share(mine[j].body, s.body) >= 0.8)) own.push(k); });
      let missing = own.length - r.bullets.length;
      if (missing <= 0) continue;
      const matched = (k) => r.bullets.some((i) => share(mine[k].body, BULLET.exec(out[i])[2]) >= 0.5);
      const lead = r.bullets.length ? BULLET.exec(out[r.bullets[0]])[1] : '• ';
      own.forEach((k, n) => {
        if (missing <= 0 || used.has(k) || matched(k)) return;
        // After the bullet that holds your previous one, else the role's end.
        let at = r.bullets.length ? r.bullets[r.bullets.length - 1] : r.last;
        for (let p = n - 1; p >= 0; p--) {
          const hit = r.bullets.find((i) => share(mine[own[p]].body, BULLET.exec(out[i])[2]) >= 0.5);
          if (hit !== undefined) { at = hit; break; }
        }
        used.add(k); missing--;
        adds.push({ at, seq: adds.length, line: lead + mine[k].body });
      });
    }
    adds.sort((a, b) => b.at - a.at || b.seq - a.seq).forEach((a) => { out.splice(a.at + 1, 0, a.line); changed = true; });
    return changed ? out.join('\n') : text;
  }

  // ── THE AD'S OWN SKILL WORDS GO IN (17 Dec 2026) ───────────────────
  // Jobscan scored Job Genie's 2K Sr. Data Analyst CV 60%: the ad asks for
  // "version control", "data quality", "experiments", "statistics",
  // "written and verbal communication" and "analytical" skills, and the CV
  // never used those words. An ATS matches the words, so each skill the
  // posting names goes into Skills in the posting's own wording.
  // THE EXCEPTION (Max, 17 Dec 2026): "make exceptions for Jobscan Soft and
  // Hard skills". A hard skill (a tool, a method, a field of study such as
  // Mathematics) or a soft skill the ad names goes on the Skills section
  // WITHOUT needing proof in the CV: Max has skills his CV never wrote
  // down (Databricks, code review). The exception covers the Skills
  // section only: bullets, figures, employers and dates are never made up.
  const AD_PHRASES = [
    { ad: /\bversion control(?: systems?)?\b/i, proof: /\b(?:git|github|gitlab|bitbucket)\b/i, as: (w) => w + ' (Git)' },
    { ad: /\bcode reviews?\b/i, proof: /\b(?:code reviews?|reviewed (?:code|pull requests)|pull requests?)\b/i },
    { ad: /\bdata quality\b/i, proof: /\b(?:data quality|validat(?:e|es|ed|ion|ing)|reconcil\w+|data integrity|data checks?)\b/i },
    { ad: /\bdata validation\b/i, proof: /\bvalidat(?:e|es|ed|ion|ing)\b/i },
    { ad: /\b(?:a\/b test(?:s|ing)?|experimentation|experiments?)\b/i, proof: /\b(?:a\/b|experiment\w*|live test\w*|split test\w*|controlled test\w*)\b/i },
    { ad: /\bstatistic(?:s|al analysis)\b/i, proof: /\b(?:statistic\w*|regression|hypothesis|significance|forecast\w*|ifrs 9|credit risk|staging criteria)\b/i },
    { ad: /\bdata visuali[sz]ation\b/i, proof: /\b(?:tableau|power bi|looker|dashboards?)\b/i },
    { ad: /\bdashboards?\b/i, proof: /\bdashboards?\b/i },
    { ad: /\b(?:data modell?ing)\b/i, proof: /\b(?:data models?|schemas?|dimensional|star schema)\b/i },
    { ad: /\betl\b/i, proof: /\b(?:etl|pipelines?|airflow)\b/i },
    { ad: /\bdocumentation\b/i, proof: /\b(?:documentation|design documents?|specifications?|runbooks?)\b/i },
    { ad: /\bstakeholder management\b/i, proof: /\bstakeholders?\b/i },
    { ad: /\bwritten and verbal communication(?: skills)?\b/i, proof: /\b(?:present(?:ed|ing)|authored|wrote|documentation)\b/i },
    { ad: /\b(?:excellent )?communication skills\b/i, proof: /\b(?:present(?:ed|ing)|authored|wrote|trained)\b/i, as: () => 'Communication skills' },
    { ad: /\banalytical\b/i, proof: /\banaly(?:sis|sed|zed|tics|tical)\b/i, as: () => 'Analytical' },
    { ad: /\bproblem[- ]solving\b/i, proof: /\b(?:resolved|diagnos\w+|root cause|fixed)\b/i, as: () => 'Problem-solving' },
    { ad: /\bleadership\b/i, proof: /\b(?:led|lead|mentored|managed)\b/i, as: () => 'Leadership' },
    { ad: /\bmentor(?:ing|ship)?\b/i, proof: /\bmentor\w*/i, as: () => 'Mentoring' },
    { ad: /\bcoach(?:ing)?\b/i, proof: /\b(?:coach\w*|mentor\w*|trained)\b/i, as: () => 'Coaching' },
    { ad: /\b(?:able to )?prioriti[sz](?:e|ing|ation)\b/i, proof: /\b(?:prioriti\w+|deadlines?|roadmap|backlog)\b/i },
    { ad: /\bcross[- ]functional\b/i, proof: /\bcross[- ]?(?:functional|team)\b/i, as: () => 'Cross-functional collaboration' },
    // Fields of study an ad names ("a degree in Mathematics, Statistics,
    // Economics"): Jobscan counts each as a hard skill.
    { ad: /\bmathematics\b/i, as: () => 'Mathematics' },
    { ad: /\beconomics\b/i, as: () => 'Economics' },
    { ad: /\bphysics\b/i, as: () => 'Physics' },
    { ad: /\bcomputer science\b/i, as: () => 'Computer Science' },
    { ad: /\bquantitative analysis\b/i, as: () => 'Quantitative analysis' },
    // Soft skills Jobscan reads word for word.
    { ad: /\bcreativity\b/i, as: () => 'Creativity' },
    { ad: /\bcuriosity\b/i, as: () => 'Curiosity' },
    { ad: /\bcritical thinking\b/i, as: () => 'Critical thinking' },
    { ad: /\battention to detail\b/i, as: () => 'Attention to detail' },
    { ad: /\bdecision[- ]making\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bteamwork\b/i, as: () => 'Teamwork' },
    { ad: /\bcollaboration\b/i, as: () => 'Collaboration' },
    { ad: /\btime management\b/i, as: () => 'Time management' },
    { ad: /\badaptab(?:le|ility)\b/i, as: () => 'Adaptability' },
    { ad: /\bself[- ]motivated\b/i, as: () => 'Self-motivated' },
    { ad: /\binfluenc(?:e|ing) (?:decisions|stakeholders)\b/i, as: (w) => w },
    { ad: /\bpresentation skills\b/i, as: () => 'Presentation skills' },
    { ad: /\bnegotiation\b/i, as: () => 'Negotiation' },
    // Fresh ads (Samsara Senior Data Engineer, 17 Dec 2026): Jobscan listed
    // these as missing, word for word, at 70%.
    { ad: /\bpublic cloud\b/i, as: () => 'Public cloud' },
    { ad: /\bgrowth mindset\b/i, as: () => 'Growth mindset' },
    { ad: /\bsolve complex problems\b/i, as: () => 'Solve complex problems' },
    { ad: /\bcustomer[- ]facing\b/i, as: () => 'Customer-facing' },
    { ad: /\bcustomer success\b/i, as: () => 'Customer success' },
    { ad: /\bcustomer service\b/i, as: () => 'Customer service' },
    { ad: /\b(?:highly )?motivated\b/i, as: () => 'Motivated' },
    { ad: /\bambitious\b/i, as: () => 'Ambitious' },
    { ad: /\bcommitted\b/i, as: () => 'Committed' },
    { ad: /\bownership\b/i, as: () => 'Ownership' },
    { ad: /\baccountability\b/i, as: () => 'Accountability' },
    { ad: /\bintegrity\b/i, as: () => 'Integrity' },
    { ad: /\bempathy\b/i, as: () => 'Empathy' },
    { ad: /\bresilien(?:ce|t)\b/i, as: () => 'Resilience' },
    { ad: /\bproactive\b/i, as: () => 'Proactive' },
    { ad: /\bdetail[- ]oriented\b/i, as: () => 'Detail-oriented' },
    { ad: /\binterpersonal skills\b/i, as: () => 'Interpersonal skills' },
    { ad: /\borgani[sz]ational skills\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bstrategic thinking\b/i, as: () => 'Strategic thinking' },
    { ad: /\bwork independently\b/i, as: () => 'Work independently' },
    { ad: /\bfast[- ]paced\b/i, as: () => 'Fast-paced environments' },
    { ad: /\bmultitasking\b/i, as: () => 'Multitasking' },
    { ad: /\bflexibility\b/i, as: () => 'Flexibility' },
    { ad: /\binitiative\b/i, as: () => 'Initiative' },
    // Fresh ads (GitLab Data Scientist, 17 Dec 2026): multi-word hard skills
    // Jobscan listed as missing at 70%, kept in the ad's own wording.
    { ad: /\bexploratory data analysis\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bbusiness intelligence\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bstatistical model(?:l)?ing\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bpredictive model(?:l)?ing\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bfeature engineering\b/i, as: () => 'Feature engineering' },
    { ad: /\bdata science\b/i, as: () => 'Data science' },
    { ad: /\bdata engineering\b/i, as: () => 'Data engineering' },
    { ad: /\bdata mining\b/i, as: () => 'Data mining' },
    { ad: /\bdata warehous(?:e|ing)\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bdata governance\b/i, as: () => 'Data governance' },
    { ad: /\bgo[- ]to[- ]market\b/i, as: () => 'Go-to-market' },
    { ad: /\bfinanc(?:e|ial) reporting\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bproduct analytics\b/i, as: () => 'Product analytics' },
    { ad: /\broot cause analysis\b/i, as: () => 'Root cause analysis' },
    { ad: /\bsoftware engineering\b/i, as: () => 'Software engineering' },
    { ad: /\btrustworth(?:y|iness)\b/i, as: () => 'Trustworthy' },
    { ad: /\breliab(?:le|ility)\b/i, as: () => 'Reliability' },
    // Fresh ads (Intercom Customer Success Manager, 17 Dec 2026): customer
    // and go-to-market skills Jobscan listed as missing at 53%.
    { ad: /\bproduct adoption\b/i, as: () => 'Product adoption' },
    { ad: /\boperational excellence\b/i, as: () => 'Operational excellence' },
    { ad: /\bplaybooks?\b/i, as: () => 'Playbooks' },
    { ad: /\bdigital engagement\b/i, as: () => 'Digital engagement' },
    { ad: /\bdigital content\b/i, as: () => 'Digital content' },
    { ad: /\bdata[- ]driven\b/i, as: () => 'Data-driven' },
    { ad: /\bSaaS\b/, as: () => 'SaaS' },
    { ad: /\bentrepreneurial\b/i, as: () => 'Entrepreneurial' },
    { ad: /\bcustomer onboarding\b/i, as: () => 'Customer onboarding' },
    { ad: /\bchange management\b/i, as: () => 'Change management' },
    { ad: /\bproject management\b/i, as: () => 'Project management' },
    { ad: /\bprocess improvement\b/i, as: () => 'Process improvement' },
    // Jobscan counts these adjectives as soft skills; written so they read
    // as skills on the page ('consistent with' is legal wording, not one).
    { ad: /\bconsistent(?:ly)?\b(?!\s+with)/i, as: () => 'Consistent delivery' },
    { ad: /\bconfident\b/i, as: () => 'Confident communicator' },
    // Intercom Principal Product Manager (17 Dec 2026), 52% on Jobscan.
    { ad: /\bsystems? architecture\b/i, as: () => 'System architecture' },
    { ad: /\btechnical fluency\b/i, as: () => 'Technical fluency' },
    { ad: /\bdata analysis\b/i, as: () => 'Data analysis' },
    { ad: /\bfeasibility\b/i, as: () => 'Feasibility assessment' },
    { ad: /\b(?:user |customer |market )?research\b(?!ers?\b)/i, as: () => 'Research' },
    { ad: /\bcustomer needs\b/i, as: () => 'Customer needs' },
    { ad: /\bcustomer focus\b/i, as: () => 'Customer focus' },
    { ad: /\barticulate\b/i, as: () => 'Articulate communicator' },
    // Stripe Backend Engineer (17 Dec 2026), 65% on Jobscan.
    { ad: /\bdistributed systems?\b/i, as: () => 'Distributed systems' },
    { ad: /\bdata structures?\b/i, as: () => 'Data structures' },
    { ad: /\balgorithms?\b/i, as: () => 'Algorithms' },
    { ad: /\bsoftware development\b/i, as: () => 'Software development' },
    { ad: /\bdata infrastructure\b/i, as: () => 'Data infrastructure' },
    { ad: /\bprogramming languages?\b/i, as: () => 'Programming languages' },
    { ad: /\bcollaboration skills\b/i, as: () => 'Collaboration skills' },
    // Intercom Director, Solutions Engineering (17 Dec 2026), 65% on Jobscan.
    { ad: /\b(?:pre-?)?sales experience\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\b(?:accurate |sales |revenue )?forecasts\b/i, as: (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() },
    { ad: /\bPoCs?\b|\bproofs? of concept\b/i, as: () => 'Proofs of concept (PoCs)' },
    { ad: /\bGTM\b/, as: () => 'GTM' },
    { ad: /\bwillingness to learn\b/i, as: () => 'Willingness to learn' },
  ];
  // Named tools an ad asks for ("Databricks, Snowflake, Redshift"), in the
  // keyword table's tool categories, written the way the ad writes them.
  const AD_TOOL_KIND = new Set(['Data Engineering', 'Programming', 'Programming Languages', 'Cloud & DevOps', 'Analytics & Reporting', 'Machine Learning', 'Tools & Platforms', 'Databases', 'Frameworks', 'Tools']);
  // A sentence about the company, not the job: "Intercom, now part of
  // Salesforce", "Together with Salesforce, the #1 AI CRM". A tool named
  // only there is the employer's brand, not a skill the job asks for.
  const ABOUT_US = /\b(?:part of|acquired|together with|future of|backed by|our mission|on a mission|we are|we're|founded|investors?|customers? (?:like|include)|trusted by|equal opportunity|headquartered|when you join|join us|applicants|for employment|pursuant|benefits|perks|limitless)\b/i;
  function adTools(ad, company) {
    const T = root.KeywordTaxonomy;
    const firm = String(company || '').trim().toLowerCase();
    if (!T || typeof T.sweep !== 'function' || typeof T.categoryOf !== 'function') return [];
    let found = [];
    try { found = T.sweep(ad, 80) || []; } catch (e) { return []; }
    const out = [];
    for (const f of found) {
      let label = f && f.label;
      if (!label || label.length < 2) continue;
      let kind = null;
      try { kind = T.categoryOf(label); } catch (e) {}
      if (!AD_TOOL_KIND.has(kind)) continue;
      // The ad's own casing ("ElasticSearch" for Elasticsearch, Stripe
      // Backend Engineer, 17 Dec 2026), when it is written as a name.
      const e0 = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!new RegExp('(?:^|[^A-Za-z0-9])' + e0 + '(?![A-Za-z0-9+#])').test(ad)) {
        const m = ad.match(new RegExp('(?:^|[^A-Za-z0-9])(' + e0 + ')(?![A-Za-z0-9+#])', 'i'));
        if (m && m[1].length > 3 && /^[A-Z]/.test(m[1]) && /[a-z]/.test(m[1])) label = m[1];
      }
      // Written as a name in the ad, mid-sentence: "What Will Make You"
      // is a heading, not the Make automation tool.
      const e = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const asName = new RegExp('(?:(?:^|\\s)[a-z][a-z-]*\\s+|[,(/:]\\s*)' + e + '(?![A-Za-z0-9+#])', 'm');
      // A tool list written as a bullet ("- Python, Django, Go, React", Klaviyo,
      // 19 Dec 2026) names its first tool at the line's start (3.13.60).
      const inList = new RegExp('^\\s*[-\u2022*\u25cf\u25aa]\\s*' + e + ',\\s*[A-Z]', 'm');
      if (!asName.test(ad) && !inList.test(ad)) continue;
      if (firm && label.toLowerCase() === firm) continue;
      // Every mention in a sentence about the company: not a job skill.
      const sentences = ad.split(/(?<=[.!?])\s+|\n+/).filter((x) => new RegExp('(?:^|[^A-Za-z0-9])' + e + '(?![A-Za-z0-9+#])').test(x));
      if (sentences.length && sentences.every((x) => ABOUT_US.test(x))) continue;
      // Written the way an ad names its employer ("now part of Salesforce",
      // "When you join Salesforce", "Salesforce is an equal opportunity
      // employer"): the employer, never a skill.
      if (new RegExp('(?:part of|join|joining|acquired by) ' + e + '[,.]|(?:^|\\n|\\. )' + e + ' (?:is an equal|will consider|is committed|offers|provides)').test(ad)) continue;
      // Only ever the first word of a longer name ("Apache Pinot",
      // "Google Cloud"): the ad means that product, not this word alone.
      const uses = [...ad.matchAll(new RegExp('(?:^|[^A-Za-z0-9])' + e + '(?![A-Za-z0-9+#])(.{0,20})', 'g'))];
      if (!/^[A-Z0-9/&+#.-]+$/.test(label) && uses.length && uses.every((u) => /^ [A-Z][A-Za-z0-9]+/.test(u[1]) && !/^ (?:and|or|for|with|to|in|on|at|the|a|as)\b/i.test(u[1]))) continue;
      out.push(label);
    }
    // In the ad's own order.
    const pos = (x) => { const i = ad.search(new RegExp('(?:^|[^A-Za-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])')); return i < 0 ? 1e9 : i; };
    return out.sort((a, b) => pos(a) - pos(b));
  }
  // ── THE HEADLINE NAMES THE JOB AND ITS TOP TOOLS (17 Dec 2026) ──────
  // Hiresume's 2K CV opened "Sr. Data Analyst | SQL, Python & Tableau": the
  // job title a recruiter searches for, then the three tools the ad asks
  // for most. Job Genie's said "Sr. Data Analyst" alone. The tools must be
  // ones the CV's work shows (a bullet, the summary or a project), never
  // one the Skills list alone names: the headline is the first claim read.
  // An en dash, not "|": the PDF reads "|" as the contact row.
  function headlineTools(text, opts) {
    const o = opts || {};
    const ad = String(o.posting || o.jobDescription || '');
    const lines = String(text || '').split('\n');
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    const h = i + 1;
    if (lines[h] && JF_PLACE.test(lines[h])) lines[h] = lines[h].replace(JF_PLACE, ' ').replace(/\s{2,}/g, ' ').trim();
    const head = String(lines[h] || '').trim();
    const T = root.KeywordTaxonomy;
    if (!ad.trim() || !head || !T || typeof T.sweep !== 'function') return { text: lines.join('\n'), tools: [] };
    if (/[|@–—]|\d{5,}|linkedin|github|https?:/i.test(head) || head.length > 60 || head.split(/\s+/).length > 8 || /^[A-Z][A-Z &/]{3,}$/.test(head)) return { text, tools: [] };
    const sk = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    let end = sk + 1;
    if (sk >= 0) while (end < lines.length && !/^[A-Z][A-Z &/]{3,}$/.test(lines[end].trim())) end++;
    const work = lines.filter((l, n) => n > h && (sk < 0 || n <= sk || n >= end)).join('\n');
    const firm = String(o.company || '').trim().toLowerCase();
    // The ad's named tools (one word: "SQL", "Tableau", "C++", never "AI"
    // or "Data Science"), most mentioned first, then in the ad's order.
    const esc2 = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const count = (t) => (ad.match(new RegExp('(?:^|[^A-Za-z0-9])' + esc2(t) + '(?![A-Za-z0-9+#])', 'g')) || []).length;
    const named = adTools(ad, o.company).filter((t) => /^\S+$/.test(t) && !/^(?:AI|ML|GenAI|Statistics|Make|Git|GitHub|Excel|Office)$/i.test(t) && t.toLowerCase() !== firm);
    const ranked = named.map((t, n) => ({ t, c: count(t), n })).sort((a, b) => b.c - a.c || a.n - b.n);
    const tools = [];
    for (const { t } of ranked) {
      if (tools.length >= 3) break;
      const re = new RegExp('(?:^|[^A-Za-z0-9])' + esc2(t) + '(?![A-Za-z0-9+#])', 'i');
      if (!re.test(work) || re.test(head)) continue;
      tools.push(t);
    }
    if (tools.length < 2) return { text, tools: [] };
    const list = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' & ' + x[x.length - 1] : x[0]);
    const pick = tools.slice();
    while (pick.length > 2 && (head + ' – ' + list(pick)).length > 70) pick.pop();
    const out = lines.slice();
    out[h] = lines[h].replace(head, head + ' – ' + list(pick));
    return { text: out.join('\n'), tools: pick };
  }
  const AD_BOILER = /\b(?:fair chance|equal opportunity|pursuant|benefits?|perks|work from home|reasonable accommodations?|disabilit(?:y|ies)|applicants|compensation|salary|paid time off|parental leave|privacy notice|fraudulent|we are committed to ensuring|veteran status)\b/i;
  function adPhrases(text, opts) {
    const o = opts || {};
    const ad = String(o.posting || o.jobDescription || '');
    const lines = String(text || '').split('\n');
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (!ad.trim() || at === -1) return { text, added: [] };
    let end = at + 1;
    while (end < lines.length && !/^[A-Z][A-Z &/]{3,}$/.test(lines[end].trim())) end++;
    const skills = lines.slice(at + 1, end).join('\n');
    // Proof is the CV's work, not its Skills list: a word in Skills alone
    // proves nothing.
    const work = lines.slice(0, at).concat(lines.slice(end)).join('\n') + '\n' + (o.profileText || '');
    const added = [];
    // The CV outside Skills (summary, bullets, education) already in the
    // ad's words: nothing to add.
    const rest = lines.slice(0, at).concat(lines.slice(end)).join('\n');
    const shownElsewhere = (w) => new RegExp('(?:^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '(?![A-Za-z0-9+#])', 'i').test(rest);
    const have = (w) => new RegExp('(?:^|[^A-Za-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z])', 'i').test(skills + '\n' + added.join('\n'));
    const cap = o.max == null ? 20 : o.max;
    const stem = (w) => String(w).toLowerCase().replace(/^apache /, '').split(/[^a-z0-9]+/)[0].slice(0, 7);
    const upgrade = [];
    // Legal, benefits and hiring-process lines are not the job: "Fair Chance
    // Initiative for Hiring", "flexibility to work from home", "committed to
    // ensuring equal opportunity" (Intercom, Samsara; 17 Dec 2026).
    const jobAd = ad.split(/(?<=[.!?])\s+|\n+/).filter((x) => !AD_BOILER.test(x)).join('\n');
    for (const r of AD_PHRASES) {
      if (added.length >= cap) break;
      // The longest way the ad says it: "able to prioritize", not the
      // bare "prioritize" a later line uses.
      const all = [...jobAd.matchAll(new RegExp(r.ad.source, 'gi'))];
      const m = all.sort((a, b) => b[0].length - a[0].length)[0];
      if (!m) continue;
      // Any way the ad says it already on the CV ("Experiments" for
      // "experimentation", "Prioritize" for "able to prioritize") is enough.
      const longest = m[0].replace(/^excellent /i, '');
      if (!have(longest) && !shownElsewhere(longest)) {
        // A shorter form sits in Skills as an item of its own: it becomes
        // the ad's full wording (Jobscan wants "Able to prioritize").
        const short = all.map((x) => x[0].replace(/^(?:excellent|able to) /i, '')).find((w) => w.length < longest.length && longest.toLowerCase().endsWith(' ' + w.toLowerCase()) && have(w));
        if (short) { upgrade.push([short, longest.charAt(0).toUpperCase() + longest.slice(1).toLowerCase()]); continue; }
      }
      // A shorter form of the ad's wording inside a Skills item ("Version
      // control (Git)" for "version control systems") takes the full wording.
      const inSkills = r.ad.exec(skills);
      if (inSkills && !have(longest) && longest.toLowerCase().startsWith(inSkills[0].toLowerCase() + ' ') && !/^(?:excellent|able to) /i.test(longest)) {
        upgrade.push([inSkills[0], inSkills[0].charAt(0) + longest.slice(1).toLowerCase()]);
        continue;
      }
      if (all.some((x) => have(x[0].replace(/^(?:excellent|able to) /i, '')) || shownElsewhere(x[0].replace(/^excellent /i, '')))) continue;
      if (r.ad.test(skills) || r.ad.test(added.join('\n'))) continue;
      // Proof only when the caller asks for the old rule.
      if (o.needProof && (!r.proof || !r.proof.test(work))) continue;
      const words = m[0].replace(/^excellent /i, '');
      // "ETL", not "Etl": a word the ad writes in capitals keeps them.
      const cased = words.split(' ').map((w, i) => (/^[A-Z0-9\/&]{2,6}$/.test(w) ? w : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join(' ');
      const label = r.as ? r.as(cased) : cased;
      // Already shown in the CV in the posting's own words: nothing to add.
      if (have(words) || have(label) || shownElsewhere(words)) continue;
      added.push(label);
    }
    const tools = [];
    if (!o.needProof) {
      for (const t of adTools(ad, o.company)) {
        if (added.length + tools.length >= cap) break;
        if (have(t) || tools.includes(t) || shownElsewhere(t)) continue;
        // "Statistics" next to "Statistical analysis": the same skill twice.
        const st = stem(t);
        if (st.length >= 5 && added.concat(tools).some((a) => stem(a) === st)) continue;
        tools.push(/^[a-z]/.test(t) && !/[A-Z]/.test(t) ? t.charAt(0).toUpperCase() + t.slice(1) : t);
      }
    }
    if (!added.length && !tools.length && !upgrade.length) return { text, added };
    const out = lines.slice();
    for (const [short, full] of upgrade) {
      const re = new RegExp('(^\\s*[^:]{1,40}:\\s*(?:[^,]*,\\s*)*?)' + short.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + '(?=\\s*(?:\\([^)]*\\))?\\s*(?:,|$))', 'i');
      for (let i = at + 1; i < end; i++) if (re.test(out[i])) { out[i] = out[i].replace(re, (_, pre) => pre + full); added.push(full); break; }
    }
    if (tools.length) {
      // On the last tools row, else a row of their own.
      let row = -1;
      for (let i = at + 1; i < end; i++) if (/^\s*(?:tools|technical|technologies|tools & technologies)[^:]{0,30}:/i.test(out[i])) row = i;
      if (row >= 0) out[row] = out[row].replace(/[,\s]+$/, '') + ', ' + tools.join(', ');
      else { out.splice(end, 0, 'Tools & technologies: ' + tools.join(', ')); end++; }
    }
    const fresh = added.filter((a) => !upgrade.some((u) => u[1] === a));
    if (!fresh.length) return { text: out.join('\n'), added: added.concat(tools) };
    const meth = out.slice(at + 1, end).findIndex((l) => /^\s*(?:methods|professional skills|soft skills|methods & professional skills)\b[^:]*:/i.test(l));
    if (meth >= 0) {
      const i = at + 1 + meth;
      out[i] = out[i].replace(/[,\s]+$/, '') + (/:\s*$/.test(out[i]) ? ' ' : ', ') + fresh.join(', ');
    } else {
      out.splice(end, 0, 'Methods & professional skills: ' + fresh.join(', '));
    }
    return { text: out.join('\n'), added: added.concat(tools) };
  }

  // ── THE SKILLS SECTION, READ LAST (Terzo CV, 25 Nov) ─────────────────
  // "Domain: SLO, Containerisation, ..., Security, Architecture, Policy,
  // Ray, Tradeoffs, Automation" and a lower-case "observability": words
  // from the posting's prose ("Privacy Policy", "technical tradeoffs") and
  // a tool (Ray) nothing in the CV or profile shows. This runs after the
  // keyword top-up, so nothing puts them back:
  //   - a lone word that names no skill a recruiter could ask about goes;
  //   - a named tool goes unless the CV's work or your profile shows it
  //     (a practice the posting asks for, like SLOs, stays);
  //   - a lower-case item gets its capital ("Observability").
  const VAGUE_SKILL = /^(?:security|architecture|policy|policies|tradeoffs?|trade-offs?|automation|ai|technology|innovation|strategy|quality|scale|scalability|performance|reliability|efficiency|operations|delivery|execution|impact|growth|excellence|best practices|systems?|platforms?|infrastructure|engineering|development|solutions?|processes?|tools?|tooling|data)$/i;
  const TOOL_KIND = new Set(['Programming Languages', 'Programming', 'Frameworks', 'Cloud & DevOps', 'Machine Learning', 'Data Engineering', 'Databases', 'Distributed Systems', 'Security Tools', 'Tools']);
  function skillsARecruiterReads(text, opts) {
    const o = opts || {};
    const lines = String(text || '').split('\n');
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return text;
    let end = at + 1;
    while (end < lines.length && !/^[A-Z][A-Z &/]{3,}$/.test(lines[end].trim())) end++;
    const evidence = lines.slice(0, at).concat(lines.slice(end)).join('\n') + '\n' + (o.profileText || '');
    const thin = String(o.profileText || '').length < 200;
    // What the posting asks for stays (4 Dec 2026: 100% per job).
    const keepSet = new Set([].concat(o.keep || []).map((k) => String(k).trim().toLowerCase()));
    const T = root.KeywordTaxonomy;
    const shown = (term) => {
      if (T && typeof T.appearsIn === 'function') { try { if (T.appearsIn(evidence, term)) return true; } catch (e) {} }
      return new RegExp('(?:^|[^\\w+#])' + esc(term) + '(?![\\w+#])', 'i').test(evidence);
    };
    // A product name: one capitalised word or a CamelCase name, in a tool
    // category. An acronym (SLO, CDC) is a practice as often as a product.
    const namedTool = (term) => /^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)*$/.test(term) && !SOFT_SKILL_ITEM.test(term)
      && !/(?:i[sz]ation|ing|ity|ment|ance|ence|ics|ism|ture|ure|ops)$/i.test(term)
      && T && typeof T.categoryOf === 'function' && (() => { try { return TOOL_KIND.has(T.categoryOf(term)); } catch (e) { return false; } })();
    const out = lines.slice();
    let changed = false;
    for (let i = at + 1; i < end; i++) {
      const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(out[i]);
      if (!m || /languages?|spoken/i.test(m[1])) continue;
      const items = m[2].split(/\s*,\s*/).filter(Boolean);
      const kept = items.filter((item) => {
        const term = item.trim().replace(/\s*\([^)]*\)\s*$/, '');
        const abbrK = /\(([^)]{2,12})\)\s*$/.exec(item.trim());
        const askedK = keepSet.has(term.toLowerCase()) || (abbrK && keepSet.has(abbrK[1].trim().toLowerCase()));
        // A word the posting itself asks for ("Automation") stays: 100% tailoring (4 Dec).
        if (VAGUE_SKILL.test(term) && !askedK) return false;
        if (!thin && namedTool(term) && !shown(term) && !keepSet.has(term.toLowerCase())) return false;
        return true;
      }).map((item) => (/^[a-z][a-z]/.test(item) && !/[A-Z]/.test(item) ? item.charAt(0).toUpperCase() + item.slice(1) : item));
      if (kept.join(', ') !== items.join(', ')) { out[i] = kept.length ? m[1] + kept.join(', ') : ''; changed = true; }
    }
    if (!changed) return text;
    return out.filter((l, i) => !(i > at && i < end && l === '' && lines[i] !== '')).join('\n');
  }

  const SECTION_HEAD = /^[A-Z][A-Z &/]{3,}$/;
  const SOFT_SKILL_ITEM = /^(?:communication(?: skills)?|written communication|verbal communication|leadership|collaboration|cross[- ]functional collaboration|teamwork|team ?work|decision[- ]making|problem[- ]solving|critical thinking|innovation|creativity|adaptability|flexibility|time management|prioriti[sz]ation|stakeholder management|stakeholder engagement|attention to detail|mentoring|coaching|negotiation|presentation(?: skills)?|interpersonal skills|ownership|initiative|accountability|emotional intelligence|conflict resolution|relationship building|customer focus|organi[sz]ation(?:al skills)?)$/i;
  const MODIFIER = /^(?:major|advanced|senior|enterprise|strategic|end[- ]to[- ]end|modern|effective|hands[- ]on|applied|core)\s+/i;
  // A certification, licence or clearance is a fact about you, not a
  // skill: "CompTIA Security+" on a Skills line reads as holding it (5 Nov).
  // One the profile does not name never goes on the CV.
  const CREDENTIAL = /(?:^|[^\w])(?:CompTIA\b|Security\+|Network\+|A\+(?![\w+])|CISSP|CISM|CISA|CCSP|CEH\b|OSCP|CCNA|CCNP|CCIE|PMP\b|PRINCE2|CSM\b|CSPO|CPA\b|ACCA|ACA\b|AAT\b|CGMA|CMA\b|CIA\b|CIMA\b|CFA\b|FRM\b|GIAC|ITIL\s*(?:v?\d|Foundation|Expert)|Six Sigma (?:Green|Black) Belt|\w*\s*certifi(?:ed|cations?|cates?)\b|licen[cs]ed\b|\blicen[cs]e\b|security clearance|chartered\b)/i;
  function backedSkillsOnly(lines, profileText, changes, asked) {
    if (!profileText) return lines;
    // A term the posting asks for stays: the skills section is where a
    // requirement is a statement about you, and taking it off is what left
    // the gauge under 100% (5 Nov). What the posting never asked for and
    // nothing shows still goes.
    const askedSet = new Set((asked || []).map((k) => String(k || '').toLowerCase().trim()).filter(Boolean));
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !SECTION_HEAD.test(lines[end].trim())) end++;
    const evidence = lines.slice(0, at).concat(lines.slice(end)).join('\n') + '\n' + profileText;
    const T = root.KeywordTaxonomy;
    const shown = (term) => {
      if (T && typeof T.appearsIn === 'function') { try { return T.appearsIn(evidence, term); } catch (e) {} }
      return new RegExp('(?:^|[^\\w+#])' + esc(term) + '(?![\\w+#])', 'i').test(evidence);
    };
    // SOFT SKILLS STAY, AND WORK THAT SHOWS A SKILL BACKS IT. The rule
    // took only the exact word as proof, so "Led the incident review" did
    // not back Leadership, HIPAA and ISO 27001 did not back Compliance,
    // and a whole Professional line (Communication, Leadership,
    // Collaboration, Decision Making) went: 16% coverage on 5 Nov. A soft
    // skill is never a tool claim, and a skill the work implies is backed;
    // a tool the profile never names (Intune) still goes.
    const implied = (term) => { if (T && typeof T.impliedIn === 'function') { try { return T.impliedIn(evidence, term); } catch (e) {} } return false; };
    const soft = (term) => SOFT_SKILL_ITEM.test(term)
      || (T && typeof T.categoryOf === 'function' && (() => { try { return T.categoryOf(term) === 'Soft Skills'; } catch (e) { return false; } })());
    const backed = (item) => {
      const term = item.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (!term) return true;
      if (CREDENTIAL.test(term) && !shown(term)) return false;
      // A product named like an ordinary word ("Segment", "Heap") is the
      // posting's verb or noun far more often than the tool: Stripe's
      // "segment" put a data tool on the CV nobody had used (12 Nov).
      if (WORD_NAMED_TOOL.test(term) && !shown(term)) return false;
      if (askedSet.has(term.toLowerCase()) || askedSet.has(item.trim().toLowerCase())) return true;
      if (T && typeof T.keyOf === 'function' && askedSet.size) {
        try { const key = T.keyOf(term); if ([...askedSet].some((a) => T.keyOf(a) === key)) return true; } catch (e) {}
      }
      if (shown(term) || shown(item.trim()) || soft(term) || implied(term)) return true;
      const plain = term.replace(MODIFIER, '');
      return plain !== term && plain.split(/\s+/).length >= 2 && shown(plain);
    };
    const out = lines.slice();
    let total = 0, dropped = 0;
    for (let i = at + 1; i < end; i++) {
      const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(out[i]);
      if (!m || /languages?|spoken/i.test(m[1])) continue;
      const items = m[2].split(/\s*,\s*/).filter(Boolean);
      const kept = items.filter(backed);
      total += items.length; dropped += items.length - kept.length;
      out[i] = kept.length ? m[1] + kept.join(', ') : '';
    }
    if (!dropped || dropped > total * 0.6) return lines;
    changes.push('unbacked skill');
    return out.filter((l, i) => !(i > at && i < end && l === '' && lines[i] !== ''));
  }

  // ── SKILLS A PERSON WOULD WRITE ───────────────────────────────────────
  // The GitLab CV (6 Nov) had a 29-item "Professional" line holding "June
  // 2025", "Programming", "Information Technology" and "IP" beside Okta,
  // Jamf Pro, macOS and Windows. Two fixes, for any posting: an item that
  // is a date or a word that names no skill comes off, and identity,
  // endpoint and workspace tools sitting on a catch-all line move to a
  // "Security & IT" line of their own when there are three or more.
  const NOT_A_SKILL = /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2}|q[1-4]\s+\d{4}|programming|information|information technology|technology|technologies|ip|tools?|skills?|software|systems?|experience|knowledge|various|etc\.?)$/i;
  const SECURITY_IT = /^(?:okta|ldap|active directory|office 365|microsoft 365|office 365 \(microsoft 365\)|exchange online|exchange|sharepoint|teams administration|group polic(?:y|ies)|iis|dns|dhcp|tcp\/ip|networking(?: concepts)?|server hardening|service desk|help ?desk|it support|windows server|azure ad(?: connect)?|intune|vpn|firewalls?|backup|disaster recovery|azure ad|entra id|sso|single sign-on|saml|scim|oauth|jamf(?: pro)?|fleetdm|intune|kandji|mdm|mobile device management|endpoint management|endpoint security|device management|google workspace|g suite|microsoft 365|office 365|windows|macos|ios|android|chromeos|devsecops|identity and access management|iam|zero trust|siem|edr|xdr|crowdstrike|sentinelone|vulnerability management|patch management|telemetry|1password|yubikey|mfa|multi-factor authentication)$/i;
  function skillsAPersonWrites(lines, changes) {
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !isHeading(lines[end].trim())) end++;
    const out = lines.slice();
    const rows = [];
    for (let k = at + 1; k < end; k++) {
      const m = /^(\s*)([A-Z][\w &/+-]{1,30}):\s*(.*)$/.exec(out[k]);
      if (m) rows.push({ k, head: m[1] + m[2] + ': ', label: m[2].trim(), items: m[3].split(/\s*,\s*/).filter(Boolean) });
    }
    if (!rows.length) return lines;
    let changed = false;
    for (const r of rows) {
      if (/^languages?$/i.test(r.label)) continue;
      const kept = r.items.filter((x) => !NOT_A_SKILL.test(x.trim()));
      if (kept.length !== r.items.length) { r.items = kept; changed = true; }
    }
    // "Version Control" under Risk & Compliance: a tool on the wrong line
    // goes to the line its group has, when the CV has one.
    for (const r of rows) {
      if (!/^risk/i.test(r.label)) continue;
      const risk = GROUPS.find(([g]) => g === 'Risk & Compliance')[1];
      for (const x of r.items.slice()) {
        if (risk.test(x)) continue;
        const g = GROUPS.find(([, re]) => re.test(x));
        const to = g && rows.find((y) => y.label === g[0]);
        if (to && to !== r) { r.items = r.items.filter((y) => y !== x); if (!to.items.includes(x)) to.items.push(x); changed = true; }
      }
    }
    const catchAll = rows.filter((r) => /^(?:professional|domain|core competencies|additional(?: skills)?|other|key skills|competencies)$/i.test(r.label));
    const moving = [];
    for (const r of catchAll) for (const x of r.items) if (SECURITY_IT.test(x.trim())) moving.push(x);
    let sec = rows.find((r) => /^security(?: & it)?$/i.test(r.label));
    if (moving.length >= 3 || (sec && moving.length)) {
      for (const r of catchAll) r.items = r.items.filter((x) => moving.indexOf(x) === -1);
      if (sec) { for (const x of moving) if (!sec.items.some((y) => y.toLowerCase() === x.toLowerCase())) sec.items.push(x); }
      else {
        const after = rows.find((r) => /cloud|devops/i.test(r.label)) || rows.find((r) => !catchAll.includes(r)) || rows[0];
        sec = { k: after.k + 0.5, head: 'Security & IT: ', label: 'Security & IT', items: [...new Set(moving)], fresh: true };
        rows.push(sec);
      }
      changed = true;
    }
    // Languages close the section: a skills line under them reads as an
    // afterthought ("Security & IT" below Languages, 6 Nov).
    const langRow = rows.find((r) => /^languages?$/i.test(r.label));
    const lastRowK = Math.max(...rows.map((r) => r.k));
    if (langRow && rows.some((r) => r !== langRow && r.k > langRow.k && r.items.length)) {
      const others = rows.filter((r) => r !== langRow).sort((a, b) => a.k - b.k);
      const slots = rows.map((r) => r.k).filter((k) => Number.isInteger(k)).sort((a, b) => a - b);
      // Re-seat the rows in order, Languages in the last slot.
      const order = others.filter((r) => Number.isInteger(r.k)).concat([langRow]);
      const fresh = rows.filter((r) => !Number.isInteger(r.k));
      order.forEach((r, i) => { r.k = slots[i]; });
      fresh.forEach((r) => { if (r.k > langRow.k) r.k = slots[slots.length - 2] + 0.5; });
      void lastRowK;
      changed = true;
    }
    if (!changed) return lines;
    changes.push('skills a person writes');
    const result = [];
    for (let i = 0; i < out.length; i++) {
      const r = rows.find((x) => x.k === i);
      if (r) { if (r.items.length) result.push(r.head + r.items.join(', ')); }
      else result.push(out[i]);
      const extra = rows.find((x) => x.fresh && x.k === i + 0.5);
      if (extra && extra.items.length) result.push(extra.head + extra.items.join(', '));
    }
    return result;
  }

  // ── THE POSTING'S WORD BESIDE YOUR OWN ────────────────────────────────
  // The IT Operations & Security Lead CV (5 Nov) listed Kubernetes and
  // Identity and Access Management in Skills only, while its bullets said
  // "47 AWS microservices on EKS" and "across access control": the same
  // work in other words. A requirement no bullet names gets the posting's
  // word beside your own, once, in the first bullet whose prose shows it:
  // "on EKS (Kubernetes)". Only where your term IS the posting's (EKS is
  // Kubernetes), never a guess, at most one per bullet and four per CV.
  const INSTANCE_OF = [
    ['Kubernetes', ['EKS', 'AKS', 'GKE', 'OpenShift']],
    ['Apache Spark', ['PySpark', 'Spark SQL']],
    ['Spark', ['PySpark', 'Spark SQL']],
    ['Identity and Access Management', ['role-based access control', 'access control', 'Okta', 'Azure AD', 'Entra ID', 'single sign-on']],
    ['IAM', ['role-based access control', 'access control', 'Okta', 'Azure AD', 'Entra ID', 'single sign-on']],
    ['Access Management', ['role-based access control', 'access control']],
    ['Infrastructure as Code', ['Terraform', 'CloudFormation', 'Pulumi']],
    ['CI/CD', ['GitHub Actions', 'GitLab CI', 'CircleCI', 'ArgoCD', 'Jenkins']],
    ['Incident Response', ['incident review', 'on-call', 'postmortem', 'post-mortem']],
    ['Observability', ['Prometheus', 'Grafana', 'Datadog', 'OpenTelemetry']],
    ['Machine Learning', ['PyTorch', 'TensorFlow', 'scikit-learn', 'XGBoost']],
    ['Containerization', ['Docker']],
    ['Microservices', ['microservice']],
  ];
  function postingWordBesideYours(lines, asked, changes) {
    const want = (asked || []).map((x) => String(x || '').trim()).filter(Boolean);
    if (!want.length) return lines;
    const out = lines.slice();
    const bullets = [];
    let inExp = false;
    for (let i = 0; i < out.length; i++) {
      const t = out[i].trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; continue; }
      if (isHeading(t)) { inExp = false; continue; }
      if (inExp && BULLET.test(out[i])) bullets.push(i);
    }
    if (!bullets.length) return lines;
    const touched = new Set();
    let added = 0;
    // THE LIMITS HOLD ACROSS RUNS. This pass runs again on every preview
    // and download. It forgot the word it had already put in a bullet, so
    // the second run gave the same bullet another ("GitHub Actions (CI/CD)
    // pipelines and Prometheus (observability)") and the file downloaded
    // was not the one previewed (9 Nov). A bullet that already carries one
    // of these words counts as done, and counts toward the four.
    let already = 0;
    const GLOSS = new RegExp('\\((?:' + INSTANCE_OF.map(([label]) => esc(label)).join('|') + ')\\)', 'i');
    for (const i of bullets) if (GLOSS.test(out[i])) { touched.add(i); already++; }
    for (const term of want) {
      if (added + already >= 4) break;
      const entry = INSTANCE_OF.find(([label]) => label.toLowerCase() === term.toLowerCase());
      if (!entry) continue;
      // The literal word, as an ATS reads it: "access control" counting
      // as Identity and Access Management for the gauge is not the
      // posting's word on the page.
      const literal = new RegExp('(?:^|[^\\w])' + esc(term) + '(?![\\w])', 'i');
      if (bullets.some((i) => literal.test(out[i]))) continue;
      for (const i of bullets) {
        if (touched.has(i)) continue;
        const m = BULLET.exec(out[i]);
        let done = false;
        for (const own of entry[1]) {
          const re = new RegExp('(^|[^\\w-])(' + esc(own) + ')(?![\\w-])', 'i');
          const hit = re.exec(m[2]);
          if (!hit) continue;
          const at = hit.index + hit[1].length;
          // In prose only: a "(...)" tool list already says it in its own way.
          const before = m[2].slice(0, at);
          if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;
          if (/^\s*\(/.test(m[2].slice(at + hit[2].length))) continue;
          if (/^[a-z]/.test(hit[2]) && MID_PHRASE(m[2].slice(at + hit[2].length))) continue;
          if (!GLOSS_FITS(m[2], at, hit[2])) continue;
          const word = /^[A-Z][a-z]+(?: (?:and|[a-z]+))+$/.test(term) && /^[a-z]/.test(hit[2]) ? term.toLowerCase() : term;
          out[i] = m[1] + m[2].slice(0, at + hit[2].length) + ' (' + word + ')' + m[2].slice(at + hit[2].length);
          touched.add(i); added++; done = true;
          break;
        }
        if (done) break;
      }
    }
    // ── IN THE BULLET THAT SHOWS IT, NOT ONLY IN SKILLS (9 Nov) ─────────
    // Fifteen requirements were added to a CV and all fifteen went to the
    // Skills section: a list of the posting's words with no work behind
    // them, which is what a recruiter calls keyword stuffing. A
    // requirement goes into the experience section when a bullet already
    // shows that very work in other words:
    //   - the same thing under another name takes the posting's name
    //     ("monthly close reporting" -> "month-end close reporting")
    //   - work that is an instance of it gets the posting's word beside
    //     it ("a four-week live test (A/B testing)", "built in PyTorch
    //     (deep learning)")
    // Only from the taxonomy's exact cues, never a guess; one per bullet,
    // six per CV; a requirement no bullet shows stays in Skills.
    const T = root.KeywordTaxonomy;
    const SAME_AS = [
      ['Month-End Close', ['monthly close', 'month end close', 'monthly closing', 'month-end closing']],
      ['Year-End Close', ['annual close', 'year end close']],
      ['CI/CD', ['continuous integration and delivery', 'continuous integration and deployment']],
      ['Stakeholder Management', ['managing stakeholders', 'stakeholder relationships']],
    ];
    const said = (text, term) => {
      if (new RegExp('(?:^|[^\\w])' + esc(term) + '(?![\\w])', 'i').test(text)) return true;
      if (T && typeof T.appearsIn === 'function') { try { return T.appearsIn(text, term); } catch (e) {} }
      return false;
    };
    // A phrase of ordinary words is written in lower case mid-sentence
    // ("month-end close"); a name or an acronym keeps its capitals.
    // "pipeline (Automation)": one ordinary noun is lower case too.
    const lower = (term) => (/ /.test(term) ? term.split(' ').map((w) => (/^[A-Z][a-z]+(?:-[A-Z][a-z]+)*$/.test(w) ? w.toLowerCase() : w)).join(' ')
      : /^[A-Z][a-z]+(?:tion|ment|ance|ence|ity|ing|ure|ics)$/.test(term) ? term.toLowerCase() : term);
    const anyGloss = new RegExp('\\((?:' + want.concat(INSTANCE_OF.map(([l]) => l)).map((x) => esc(x)).join('|') + ')\\)', 'i');
    for (const i of bullets) if (!touched.has(i) && anyGloss.test(out[i])) { touched.add(i); already++; }
    for (const term of want) {
      if (added + already >= 6) break;
      if (INSTANCE_OF.some(([label]) => label.toLowerCase() === term.toLowerCase())) continue;
      if (CREDENTIAL.test(term) || SOFT_SKILL.test(term)) continue;
      if (bullets.some((i) => said(out[i], term))) continue;
      // The same thing under another name: the posting's name replaces it.
      const same = SAME_AS.find(([label]) => label.toLowerCase() === term.toLowerCase());
      let done = false;
      if (same) {
        for (const i of bullets) {
          const m = BULLET.exec(out[i]);
          for (const own of same[1]) {
            const hit = new RegExp('(^|[^\\w-])(' + esc(own) + ')(?![\\w-])', 'i').exec(m[2]);
            if (!hit) continue;
            const at = hit.index + hit[1].length;
            const word = /^[A-Z]/.test(hit[2]) && at === 0 ? term : lower(term);
            out[i] = m[1] + m[2].slice(0, at) + word + m[2].slice(at + hit[2].length);
            added++; done = true;
            break;
          }
          if (done) break;
        }
      }
      if (done) continue;
      // An instance of it: the posting's word beside your own.
      const group = T && typeof T.groupOf === 'function' ? T.groupOf(term) : null;
      const cues = (T && T.IMPLIED_BY && (T.IMPLIED_BY[group ? group[0] : term] || T.IMPLIED_BY[term])) || [];
      if (!cues.length) continue;
      const stems = term.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 5).map((w) => w.slice(0, 6));
      for (const i of bullets) {
        if (touched.has(i)) continue;
        const m = BULLET.exec(out[i]);
        for (const cue of cues) {
          // The cue starts a word and runs to the end of it.
          const hit = new RegExp('(^|[^\\w-])(' + esc(cue) + '[\\w-]*)', 'i').exec(m[2]);
          if (!hit) continue;
          // "reconciliations (reconciliation)" says the same word twice.
          if (stems.some((s) => hit[2].toLowerCase().includes(s))) continue;
          const at = hit.index + hit[1].length;
          const before = m[2].slice(0, at);
          if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;
          if (/^\s*\(/.test(m[2].slice(at + hit[2].length))) continue;
          if (/^[a-z]/.test(hit[2]) && MID_PHRASE(m[2].slice(at + hit[2].length))) continue;
          if (!GLOSS_FITS(m[2], at, hit[2])) continue;
          out[i] = m[1] + m[2].slice(0, at + hit[2].length) + ' (' + lower(term) + ')' + m[2].slice(at + hit[2].length);
          touched.add(i); added++; done = true;
          break;
        }
        if (done) break;
      }
    }
    if (added) changes.push('posting word in bullet');
    return added ? out : lines;
  }

  // ── A SKILL LINE OF ONE, AND THE SAME LINE TWICE ──────────────────────
  // After the posting's requirements were added, an accountant's skills
  // read "Tools: Excel, SQL" and "Tools & Platforms: NetSuite, ERP" as two
  // lines, and "Analytics & Reporting: SOX" as a line of one under a
  // "Finance" line holding every other accounting term (9 Nov). A reader
  // sees a list assembled by a machine. So:
  //   - "Tools" and "Tools & Platforms" (or "Platforms") are one line
  //   - a line of one joins the line most of whose items are its kind
  // Nothing is dropped or reworded; Languages and Soft Skills stay put.
  function skillLinesWithTheirPeers(lines, changes) {
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !isHeading(lines[end].trim())) end++;
    const rows = [];
    for (let k = at + 1; k < end; k++) {
      const m = /^(\s*)([A-Z][\w &/+-]{1,30}):\s*(.*)$/.exec(lines[k]);
      if (m) rows.push({ k, head: m[1] + m[2] + ': ', label: m[2].trim(), items: m[3].split(/\s*,\s*/).filter(Boolean), gone: false });
    }
    if (rows.length < 2) return lines;
    const T = root.KeywordTaxonomy;
    const cat = (x) => { try { return (T && typeof T.categoryOf === 'function' && T.categoryOf(x)) || ''; } catch (e) { return ''; } };
    const FIXED = /^(?:languages?|spoken languages?|soft skills|certifications?|interests)$/i;
    const have = (row, x) => row.items.some((y) => foldSkill(y) === foldSkill(x));
    let changed = false;
    const TOOLS = /^(?:tools|platforms|tools (?:&|and) platforms|software|systems)$/i;
    const tools = rows.filter((r) => TOOLS.test(r.label));
    if (tools.length > 1) {
      for (const r of tools.slice(1)) {
        for (const x of r.items) if (!have(tools[0], x)) tools[0].items.push(x);
        r.gone = true; changed = true;
      }
    }
    for (const r of rows) {
      if (r.gone || r.items.length !== 1 || FIXED.test(r.label)) continue;
      const c = cat(r.items[0]);
      if (!c) continue;
      const home = rows.find((o) => o !== r && !o.gone && !FIXED.test(o.label) && o.items.length >= 2
        && o.items.filter((y) => cat(y) === c).length * 2 >= o.items.length);
      if (!home) continue;
      if (!have(home, r.items[0])) home.items.push(r.items[0]);
      r.gone = true; changed = true;
    }
    if (!changed) return lines;
    changes.push('skill lines joined');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const r = rows.find((x) => x.k === i);
      if (!r) out.push(lines[i]);
      else if (!r.gone) out.push(r.head + r.items.join(', '));
    }
    return out;
  }

  // ── THE TOOLS YOUR BULLETS NAME, IN YOUR SKILLS ───────────────────────
  // The Capco Data Engineer CV (2 Nov) listed "Programming: Python, SQL"
  // while its bullets named PySpark, Presto, Airflow, Kafka and SQL Server:
  // an ATS reads the skills section first, and a recruiter sees a data
  // engineer without their tools. A tool named in a bullet's "(...)" or a
  // project's tool line joins the skills line it belongs on, when the CV
  // has that line. "Data Pipeline (Data Pipelines)" says one thing once.
  function toolsYouUsed(lines, changes) {
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !isHeading(lines[end].trim())) end++;
    const rows = [];
    for (let k = at + 1; k < end; k++) {
      const m = /^(\s*)([A-Z][\w &/+-]{1,30}):\s*(.*)$/.exec(lines[k]);
      if (m) rows.push({ k, head: m[1] + m[2] + ': ', label: m[2].trim(), items: m[3].split(/\s*,\s*/).filter(Boolean) });
    }
    if (!rows.length) return lines;
    let changed = false;
    for (const r of rows) {
      r.items = r.items.map((x) => {
        const p = /^(.+?)\s*\(([^)]+)\)$/.exec(x.trim());
        if (!p) return x;
        const a = foldSkill(p[1]), b = foldSkill(p[2]);
        if (a === b || a + 's' === b || b + 's' === a) { changed = true; return p[1].trim(); }
        return x;
      });
    }
    const named = [];
    let inProjects = false;
    lines.forEach((l, i) => {
      if (i >= at && i < end) return;
      const t = l.trim();
      if (isHeading(t)) { inProjects = /PROJECT/.test(t); return; }
      const tail = /\(([^()]*(?:\([^)]*\)[^()]*)*)\)\.?\s*$/.exec(t);
      if (BULLET.test(l) && tail) named.push(...tail[1].split(/\s*,\s*|\s+and\s+/));
      else if (inProjects && !BULLET.test(l) && l.indexOf('\t') !== -1) named.push(...l.split('\t').pop().split(/\s*,\s*/));
      // Tools named in the sentence itself ("rebuilding the PySpark and
      // Presto pipeline"): a capitalised name only, so "risk" or "analytics"
      // in prose stays prose.
      if (BULLET.test(l)) {
        // "Led AI and NLP...": the opening verb is not part of the name, and
        // the name is read whole after it. "Introduced GitHub Actions
        // pipelines" was read as "Introduced GitHub", so Skills got
        // "GitHub" for a bullet about GitHub Actions (9 Nov).
        let said = BULLET.exec(l)[2];
        if (/^[A-Z][a-z]+\s+[A-Z]/.test(said)) said = said.replace(/^[A-Z][a-z]+\s+/, '');
        for (const m of said.matchAll(/\b[A-Z][\w+#.]*[\w+#](?:\s[A-Z][\w+#]*)?/g)) {
          named.push({ prose: m[0] });
        }
      }
    });
    const have = new Set([].concat(...rows.map((r) => r.items)).map(foldSkill));
    for (let x of named) {
      const prose = typeof x === 'object';
      x = (prose ? x.prose : x).replace(/\s*\([^)]*\)\s*$/, '').trim();
      const fx = foldSkill(x);
      if (!x || x.length > 30 || have.has(fx) || have.has(fx + 's') || have.has(fx.replace(/s$/, ''))) continue;
      // "AWS Transcribe" beside "AWS" says AWS again.
      if (/^(?:aws|azure|gcp|google cloud) /.test(fx) && [...have].some((h) => fx.startsWith(h + ' '))) continue;
      const g = GROUPS.find(([, re]) => re.test(x));
      if (!g || (prose && (g[0] === 'Risk & Compliance' || /^(?:excel|statistics|analytics)$/i.test(x)))) continue;
      const row = rows.find((r) => r.label === g[0]) || (g[0] === 'Frameworks' ? rows.find((r) => r.label === 'Programming') : null);
      if (!row) continue;
      row.items.push(x);
      have.add(foldSkill(x));
      changed = true;
    }
    if (!changed) return lines;
    changes.push('tools from bullets');
    const out = lines.slice();
    for (const r of rows) out[r.k] = r.head + r.items.join(', ');
    return out;
  }

  // ── A LINE OF TOOLS HOLDS TOOLS ───────────────────────────────────────
  // "Frameworks: React, GraphQL, Node.js, React Native, Front End" (4 Nov):
  // Front End is a kind of work, not a framework, and reads as filler in a
  // list of names. Out of the Programming, Frameworks, Cloud and Data
  // lines it goes; to the Domain line when the CV has one and says it
  // nowhere else, so the posting's word is still on the page.
  const CONCEPT = /^(?:front[- ]?end(?: development)?|back[- ]?end(?: development)?|full[- ]?stack(?: development)?|web development|software development|software engineering|programming|coding|development)$/i;
  const TOOL_ROW = /^(?:programming|languages & frameworks|frameworks|cloud & devops|cloud|devops|data & ml|data|tools|platforms|technologies)$/i;
  function conceptsOutOfToolRows(lines, changes) {
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !isHeading(lines[end].trim())) end++;
    const out = lines.slice();
    const moved = [];
    // With no Domain or Professional line to move a concept to, it was
    // deleted, not moved: a requirement off the CV. One the rest of the CV
    // already names can still come off the tool line.
    const hasHome = lines.some((l, k) => k > at && k < end && /^\s*(?:domain|professional|expertise)\s*:/i.test(l));
    const named = lines.slice(0, at).concat(lines.slice(end)).join('\n');
    const goesElsewhere = (x) => hasHome || new RegExp('(?:^|[^a-z])' + esc(x.toLowerCase()).replace(/[- ]/g, '[- ]?') + '(?![a-z])', 'i').test(named);
    for (let k = at + 1; k < end; k++) {
      const m = /^(\s*)([A-Z][\w &/+-]{1,30}):\s*(.*)$/.exec(out[k]);
      if (!m || !TOOL_ROW.test(m[2].trim())) continue;
      const items = m[3].split(/\s*,\s*/).filter(Boolean);
      const kept = items.filter((x) => !(CONCEPT.test(x.trim()) && goesElsewhere(x.trim())));
      if (kept.length === items.length || !kept.length) continue;
      moved.push(...items.filter((x) => !kept.includes(x)));
      out[k] = m[1] + m[2] + ': ' + kept.join(', ');
    }
    if (!moved.length) return lines;
    const elsewhere = lines.slice(0, at).concat(lines.slice(end)).join('\n');
    const dom = out.findIndex((l, k) => k > at && k < end && /^\s*(?:domain|professional|expertise)\s*:/i.test(l));
    const add = moved.filter((x) => !new RegExp('(?:^|[^a-z])' + esc(x.toLowerCase()).replace(/[- ]/g, '[- ]?') + '(?![a-z])', 'i').test(elsewhere))
      .filter((x) => dom === -1 || !new RegExp('(?:^|,\\s*|:\\s*)' + esc(x) + '(?:\\s*,|$)', 'i').test(out[dom]));
    if (dom !== -1 && add.length) out[dom] = out[dom].replace(/\s*$/, '') + ', ' + add.join(', ');
    changes.push('concept in tool line');
    return out;
  }

  // ── A HEADLINE YOU CAN BACK ───────────────────────────────────────────
  // "Data Engineer Informatica Intelligent Data Management Cloud (IDMC) &
  // ETL Development" under your name names a platform nothing on the CV
  // shows. The headline keeps the role; the posting's full title stays in
  // the letter's "Re:" line and the summary, where it reads as the job's
  // name rather than your claim.
  const ROLE_END = /^(.*?\b(?:Engineer|Developer|Analyst|Manager|Architect|Scientist|Designer|Consultant|Specialist|Administrator|Lead|Director|Officer))\b\s*[-–—:,|/]?\s+(.+)$/;
  const TITLE_WORDS = /^(?:development|developer|engineering|cloud|data|management|intelligent|platform|platforms|services|solutions|systems|integration|operations|analytics|senior|junior|lead|team|and|the|of|for|with|remote|hybrid|ii|iii|iv|engineer|developer|analyst|manager|architect|scientist|designer|consultant|specialist|administrator|director|officer)$/i;
  function headlineYouCanBack(lines, profileText, changes) {
    if (!profileText) return lines;
    const first = lines.findIndex((l) => l.trim());
    let h = first + 1;
    while (h < lines.length && !lines[h].trim()) h++;
    if (h >= lines.length || CONTACTISH(lines[h]) || isHeading(lines[h].trim())) return lines;
    const m = ROLE_END.exec(lines[h].trim());
    if (!m) return lines;
    // "Lead Accountant" is one title, not the role "Lead" with a claim
    // after it: cut there, the headline under your name read "Lead"
    // (9 Nov). A cut never leaves only a word of rank.
    if (/^(?:(?:Senior|Junior|Lead|Principal|Staff|Head|Chief|Associate|Assistant|Deputy|Interim|Group|Global)\s*)+$/i.test(m[1].trim())) return lines;
    // The work and the skills, not the summary, which repeats the title.
    const evidence = lines.slice(h + 1).filter((l) => BULLET.test(l) || /^\s*[A-Z][\w &/+-]{1,30}:\s/.test(l) || l.indexOf('\t') !== -1).join('\n') + '\n' + profileText;
    const names = (m[2].match(/[A-Z][A-Za-z0-9+#.]{2,}/g) || []).filter((w) => !TITLE_WORDS.test(w));
    const unshown = names.filter((w) => !new RegExp('(?:^|[^\\w])' + esc(w) + '(?![\\w])', 'i').test(evidence));
    if (!unshown.length) return lines;
    const out = lines.slice();
    out[h] = m[1];
    changes.push('headline claim');
    return out;
  }

  // ── A CLAIM BOLTED ONTO REAL WORK ─────────────────────────────────────
  // "Built a speech analysis pipeline, showing familiarity with
  // AI-assisted development tools by converting patient conversations...",
  // "Demonstrated initiative and the ability to work independently by
  // owning the roadmap", "enhancing business intelligence capabilities and
  // cutting month-end reporting...". Each states a quality the work does
  // not show, in the posting's words, and is the line a recruiter doubts.
  // The work stays, said plainly.
  const ING_PAST = { owning: 'owned', leading: 'led', building: 'built', delivering: 'delivered', managing: 'managed', running: 'ran', driving: 'drove',
    creating: 'created', designing: 'designed', developing: 'developed', shipping: 'shipped', writing: 'wrote', defining: 'defined', taking: 'took',
    coordinating: 'coordinated', launching: 'launched', automating: 'automated', mentoring: 'mentored', training: 'trained', resolving: 'resolved',
    closing: 'closed', replacing: 'replaced', cutting: 'cut', reducing: 'reduced', rebuilding: 'rebuilt', migrating: 'migrated', moving: 'moved',
    redesigning: 'redesigned', establishing: 'established', introducing: 'introduced', architecting: 'architected', raising: 'raised', ending: 'ended',
    meeting: 'met', giving: 'gave', bringing: 'brought', enabling: 'enabled', serving: 'served', presenting: 'presented', authoring: 'authored',
    integrating: 'integrated', converting: 'converted', clearing: 'cleared', automating: 'automated', scaling: 'scaled', securing: 'secured' };
  const pastOf = (v) => { const p = ING_PAST[String(v).toLowerCase()]; return p ? p.charAt(0).toUpperCase() + p.slice(1) : ''; };
  function claimPadding(b) {
    let s = String(b || '');
    // A duty from the posting stitched in front of the real work (Capco,
    // 2 Nov): "Worked with cross-functional teams to design, implement,
    // test and support reliable, scalable data engineering solutions,
    // closing all but three gaps..." and "Built and optimized data
    // transformation workflows, ensuring efficient data processing... by
    // replacing a 40-tab Excel pack". What follows is what was done.
    s = s.replace(/^(?:Worked|Collaborated|Partnered|Engaged)\s+(?:closely\s+)?with\s+(?:cross[- ]functional\s+)?(?:teams|stakeholders)\s+to\s+(?:\w+,\s+)+(?:\w+\s+)?and\s+\w+\s+[^.;]{3,140}?,\s+(\w+ing)\b/i,
      (m0, v) => pastOf(v) || m0);
    s = s.replace(/^(?:Built|Designed|Developed|Created|Delivered|Implemented)(?:\s+and\s+\w+)?\s+[^,.;]{3,80},\s+(?:ensuring|enabling|supporting|delivering)\s+[^.;]{3,200}?\s+by\s+(\w+ing)\b/i,
      (m0, v) => pastOf(v) || m0);
    // A posting's phrase as the object, then the real work: "Integrated AI
    // tools by building a speech analysis pipeline" is "Built a speech
    // analysis pipeline", "Leveraged modern technologies by migrating..."
    // is "Migrated...". Only these empty objects; "Implemented caching by
    // moving reads to Redis" says what was done and stays.
    s = s.replace(/^(?:Integrated|Leveraged|Applied|Utili[sz]ed|Used|Adopted|Embraced|Implemented|Championed|Drove)\s+(?:(?:new|modern|emerging|innovative|cutting[- ]edge|advanced|generative|gen|data[- ]driven|digital|cloud|automation|AI|ML|LLM|AI[- ]powered|AI[- ]driven)\s+){1,3}(?:tools|technologies|solutions|capabilities|practices|approaches|techniques|methods|platforms)\s+(?:to\s+\w+\s+[^,.;]{0,60}?\s+)?by\s+(\w+ing)\b/i,
      (m0, v) => pastOf(v) || m0);
    // The verb that ran beside the one put back reads the same way:
    // "Replaced a 40-tab Excel pack with dashboards and ending the manual
    // rebuild" is "...and ended the manual rebuild".
    // Both "-ing" verbs hung off the same "by", or the bullet arrived that
    // way: a past-tense opening, then "and ending" with no other "-ing"
    // word before it for it to run beside ("Led a team building X and
    // running Y" is left as it is).
    {
      const m = /^(\S+)\s(.*?)(,?\s+and\s+)(\w+ing)\b/.exec(s);
      if (m && ING_PAST[m[4].toLowerCase()] && /(?:ed|Built|Led|Ran|Drove|Wrote|Took|Cut|Rebuilt|Shipped|Set|Won|Grew|Made|Ran|Brought|Kept|Met)$/.test(m[1])
        && !/\b\w{3,}ing\b/i.test(m[2].replace(/\b(?:during|including|following|bring|string|thing|morning|evening|ceiling|pricing|funding|hosting|testing|reporting|billing|banking|marketing|engineering|training|scheduling|monitoring|alerting|tooling|caching|logging|computing|processing|learning|planning|staging|routing|matching|scoring|ranking|onboarding|offboarding|accounting|auditing|budgeting|forecasting|lending|trading|clearing|recruiting|hiring|messaging|networking|meeting|meetings|setting|settings|warning|warnings)\b/gi, ''))) {
        s = s.slice(0, m.index + m[0].length - m[4].length) + ING_PAST[m[4].toLowerCase()] + s.slice(m.index + m[0].length);
      }
    }
    // "...leading the incident review, communicating findings effectively
    // and authoring..." keeps "leading the incident review and authoring".
    s = s.replace(/,\s+communicating\s+(?:[\w-]+\s+){0,3}effectively\s+and\s+/i, ' and ');
    // ", showing familiarity with X by converting..." keeps ", converting...".
    s = s.replace(/,?\s+(?:showing|demonstrating|showcasing|highlighting|reflecting|evidencing)\s+(?:strong\s+|deep\s+|solid\s+|clear\s+)?(?:familiarity|proficiency|expertise|knowledge|competence|experience|understanding|skills?|(?:the\s+)?ability|aptitude|capability|commitment)\s+(?:with|in|of|to|for)\s+[^,.;]*?(?:\s+by\s+(?=\w+ing\b)|(?=[,.;]|$))/i,
      (m0) => (/\sby\s+$/.test(m0) ? ', ' : ''));
    // "Demonstrated initiative and the ability to work independently by
    // owning the roadmap" is "Owned the roadmap".
    s = s.replace(/^(?:Demonstrated|Showed|Showcased|Displayed|Exhibited)\s+[^,.;]{3,90}?\s+by\s+(\w+ing)\b/i,
      (m0, v) => (ING_PAST[v.toLowerCase()] ? ING_PAST[v.toLowerCase()].charAt(0).toUpperCase() + ING_PAST[v.toLowerCase()].slice(1) : m0));
    // "enhancing business intelligence capabilities and cutting..." keeps "cutting...".
    s = s.replace(/,?\s*\b(?:enhancing|strengthening|improving|boosting|elevating)\s+(?:[\w-]+\s+){0,3}(?:capabilities|capability|competencies|excellence)(?:\s+and\s+(?=\w+ing\b)|(?=[,.;]|$))/i,
      (m0) => (/\band\s+$/.test(m0) ? (/^,/.test(m0) ? ', ' : ' ') : ''));
    return s.replace(/\s{2,}/g, ' ').replace(/\s+([,.;])/g, '$1').replace(/,\s*,/g, ',');
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /**
   * The cover letter, polished: the date as the reader's country writes
   * it (opts.usStyle for the US), with no "Date:" label, and LinkedIn in
   * the header when it was left out (opts.linkedin).
   */

  // ── A RELATED SKILL IS NOT THE SAME SKILL (3 Dec) ────────────────────
  //
  // Quality assurance is not User Acceptance Testing, Agile is not being
  // a Scrum Master, Jira is not owning a backlog, data validation is not
  // running test cases, and meeting stakeholders is not executive
  // leadership. A posting that asks for one of these tempts a rewrite to
  // claim it from the related work. Each is kept only when your own
  // profile names it; otherwise it comes out of the CV and the letter.
  const ADJACENT = [
    { name: 'Scrum Master', claim: /\bscrum master\b/i, proof: /\bscrum master\b/i },
    { name: 'Product Owner', claim: /\bproduct owner\b/i, proof: /\bproduct owner\b/i },
    { name: 'UAT', claim: /\b(?:UAT|user acceptance testing)\b/i, proof: /\b(?:UAT|user acceptance test)/i },
    { name: 'test cases', claim: /\btest (?:cases?|plans?|scripts?)\b/i, proof: /\btest (?:cases?|plans?|scripts?)\b/i },
    { name: 'backlog ownership', claim: /\b(?:own(?:ed|ing)? (?:(?:the|a|our|product|team) ){0,2}backlogs?|backlog (?:ownership|owner|management|refinement|grooming)|(?:managed|prioriti[sz]ed|refined|groomed) (?:(?:the|a|our|product|team) ){0,2}backlogs?)\b/i, proof: /\bbacklog\b/i },
    { name: 'Scrum ceremonies', claim: /\b(?:scrum|agile) ceremonies\b|\bsprint (?:planning|reviews?|retrospectives?)\b/i, proof: /\b(?:ceremon|sprint|stand-?ups?|retrospective)/i },
    { name: 'executive leadership', claim: /\bexecutive leadership\b|\bC-suite\b|\bC-level\b/i, proof: /\bexecutive|\bC-suite\b|\bC-level\b|\bCTO\b|\bCEO\b|\bCFO\b/i },
    { name: 'people management', claim: /\bline[- ]manag(?:ed|ing|er)\b|\bdirect reports\b/i, proof: /\bline[- ]manag|\bdirect reports\b|\bmanaged (?:a )?team of\b/i },
  ];
  /** The adjacent terms in text that your profile does not name. */
  function unbackedAdjacent(text, evidence) {
    const t = String(text || ''), e = String(evidence || '');
    if (!e) return [];
    return ADJACENT.filter((a) => a.claim.test(t) && !a.proof.test(e));
  }
  /** A comma or "and" list item that is only the claim comes out; a trailing
   *  clause that makes the claim ("..., supporting UAT and release work")
   *  comes off. A claim in the main clause is reported, never rewritten. */
  function withoutClaim(text, a) {
    // A skills row's label ("Delivery: ") is kept aside so its first item is seen.
    const label = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(String(text));
    if (label && !/[.!?]\s/.test(label[1]) && a.claim.test(label[2])) {
      const rest = withoutClaim(label[2], a);
      return rest ? label[1] + rest : '';
    }
    let s = String(text);
    const parts = s.split(/(\s*,\s*|\s+and\s+|\s*;\s*)/);
    for (let i = 0; i < parts.length; i += 2) {
      const bare = parts[i].replace(/[.()]+$/g, '').replace(/^[(]/, '').trim();
      if (bare && a.claim.test(bare) && bare.replace(a.claim, '').replace(/\b(?:and|or|the|of|in|for|formal|end-to-end)\b/gi, '').trim().length < 3) {
        const before = i > 0 ? parts[i - 1] : '';
        parts.splice(i > 0 ? i - 1 : i, i > 0 ? 2 : 2);
        if (i === 0 && parts.length) parts[0] = parts[0].replace(/^\s*(?:,|and|;)\s*/, '');
        void before;
        s = parts.join('').replace(/\s*,\s*(?=[.)]|$)/, '').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim();
        return s;
      }
    }
    const comma = s.search(/,\s+(?:supporting|including|covering|through|via|with|while|and|alongside|plus)\b[^,]*$/i);
    if (comma > 0 && a.claim.test(s.slice(comma))) return s.slice(0, comma).replace(/[,;\s]+$/, '') + (/[.!?]$/.test(s) ? '.' : '');
    return s;
  }
  function noAdjacentClaims(lines, evidence, changes) {
    if (!evidence || String(evidence).length < 200) return lines;
    return lines.map((l) => {
      const bad = unbackedAdjacent(l, evidence);
      if (!bad.length || /^\s*[A-Z][A-Z &/]{3,}\s*$/.test(l)) return l;
      let out = l;
      for (const a of bad) out = withoutClaim(out, a);
      if (out !== l) changes.push('adjacent claim: ' + bad.map((a) => a.name).join(', '));
      return out || null;            // a skills row left with nothing goes
    }).filter((l) => l !== null);
  }

  // ── A BULLET ENDS AS A SENTENCE (3 Dec) ──────────────────────────────
  //
  // "automating the workflow by" and "to the appropriate queues and":
  // a bullet cut off mid-phrase reads as broken to a recruiter and as a
  // fragment to an ATS. The dangling words come off and the bullet ends
  // on what it said. An empty bullet goes.
  const DANGLING_END = /(?:[\s,;:]+(?:by|from|to|of|with|and|or|the|a|an|for|in|on|at|as|via|using|including|such as|while|through|into|across|within|that|which|whose|plus|but))+[\s,;:]*$/i;
  function noCutOffBullets(lines, changes) {
    const out = [];
    for (const l of lines) {
      const m = BULLET.exec(l);
      if (!m && /^\s*(?:[•●▪◦‣∙·]|-|\*)\s*$/.test(l)) { changes.push('empty bullet'); continue; }
      if (!m) { out.push(l); continue; }
      const body = m[2].replace(/\s+$/, '');
      if (!body) { changes.push('empty bullet'); continue; }
      if (!/[.!?)]$/.test(body) && DANGLING_END.test(body)) {
        const cut = body.replace(DANGLING_END, '').replace(/[,;:\s]+$/, '');
        if (cut.split(/\s+/).length >= 4) { out.push(m[1] + cut + '.'); changes.push('cut-off bullet'); continue; }
      }
      out.push(l);
    }
    return out;
  }

  // ── THE LETTER IS IN YOUR VOICE, AND NEVER POINTS AT A GAP (3 Dec) ───
  //
  // "Maxmilliam can help improve backlog clarity" is the letter talking
  // about you; it is "I can help". "My current clearance status is not
  // listed on my resume" volunteers a missing requirement and sends the
  // reader to look for it: the sentence goes.
  const GAP_ADMISSION = new RegExp([
    '\\b(?:is|are|was|were)\\s+not\\s+(?:yet\\s+)?(?:listed|shown|included|mentioned|stated|reflected|detailed|captured)\\s+(?:on|in)\\s+my\\s+(?:resume|r[ée]sum[ée]|cv)\\b',
    '\\bmy\\s+(?:resume|r[ée]sum[ée]|cv)\\s+(?:does\\s+not|doesn\'t|did\\s+not|may\\s+not)\\s+(?:show|list|mention|include|reflect|state)\\b',
    '\\b(?:although|while|though)\\s+(?:it\\s+is\\s+|this\\s+is\\s+)?not\\s+(?:on|in)\\s+my\\s+(?:resume|r[ée]sum[ée]|cv)\\b',
    '\\bI\\s+(?:do\\s+not|don\'t)\\s+(?:yet\\s+|currently\\s+)?(?:hold|have|possess)\\s+(?:the\\s+|a\\s+|an\\s+|any\\s+)?[^.]{0,40}(?:clearance|certification|certificate|licen[cs]e|degree)\\b',
    '\\b(?:lack|lacking)\\s+(?:formal\\s+|direct\\s+)?(?:experience|certification|clearance)\\b',
  ].join('|'), 'i');
  function rawSentences(p) { return String(p).match(/[^.!?]+(?:[.!?]+|$)\s*/g) || [String(p)]; }
  function letterOwnVoice(lines, o, changes) {
    const name = String((o && o.name) || '').trim();
    const first = name.split(/\s+/)[0] || '';
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    let close = lines.length;
    for (let i = lines.length - 1; i > dear; i--) {
      if (/^\s*(?:kind|best|warm)?\s*regards\b|^\s*(?:yours\s+)?sincerely\b|^\s*thank you,?\s*$|^\s*best,?\s*$/i.test(lines[i])) { close = i; break; }
    }
    const VERB = { can: 'I can', will: 'I will', would: 'I would', could: 'I could', has: 'I have', is: 'I am', was: 'I was', brings: 'I bring', offers: 'I offer', looks: 'I look', welcomes: 'I welcome', believes: 'I believe' };
    const who = first ? '(?:' + esc(name) + '|' + esc(first) + ')' : '';
    const third = who ? new RegExp('(^|[.!?]\\s+)' + who + '\\s+(' + Object.keys(VERB).join('|') + ')\\b', 'g') : null;
    const poss = who ? new RegExp('(^|[.!?]\\s+|\\s)' + who + '\'s\\b', 'g') : null;
    return lines.map((l, i) => {
      if (i <= dear || i >= close || !l.trim()) return l;
      let out = l;
      if (third) out = out.replace(third, (m, lead, verb) => lead + VERB[verb.toLowerCase()]);
      if (poss) out = out.replace(poss, (m, lead) => lead + (/^$|[.!?]\s+$/.test(lead) ? 'My' : 'my'));
      const kept = rawSentences(out).filter((s) => !GAP_ADMISSION.test(s));
      if (kept.length !== rawSentences(out).length) changes.push('gap admission');
      out = kept.join('').replace(/\s+$/, '');
      if (out !== l && out === l.replace(/\s+$/, '')) return l;
      if (out !== l) changes.push('own voice');
      return out;
    }).filter((l, i, all) => !(i > dear && i < close && !l.trim() && all[i - 1] !== undefined && !all[i - 1].trim()));
  }
  /** A letter sentence that claims an adjacent skill your profile does not name goes. */
  function letterNoAdjacentClaims(lines, evidence, changes) {
    if (!evidence || String(evidence).length < 200) return lines;
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    return lines.map((l, i) => {
      if (i <= dear || !l.trim()) return l;
      const sents = rawSentences(l);
      const kept = sents.filter((s) => !unbackedAdjacent(s, evidence).length);
      if (kept.length === sents.length) return l;
      changes.push('adjacent claim in letter');
      return kept.join('').replace(/\s+$/, '');
    });
  }


  // ── WHAT A RECRUITER NOTICES FIRST (4 Dec 2026, Virtu review) ─────────
  // 1. "Demonstrated strong understanding of threat and vulnerability
  //    management ... through security event and incident management
  //    experience": a bullet of yours retold in the posting's words and
  //    added beside the original. A cliché bullet that repeats another
  //    bullet of the same role goes.
  // 2. Citi's Junior Analyst role repeated three Data Analyst bullets word
  //    for word. A copy goes; the role, its title and dates stay.
  // 3. "Professional: Security Automation, IDS/IPS, SIEM, Windows": tools on
  //    the soft-skills line move to a technical line.
  // 4. "SIEM (SIEM Systems)": a bracket that only repeats the word goes.
  const CLICHE_OPEN = /^(?:demonstrated|showcased|exhibited|displayed|possess(?:ed|es)?|proven|leveraged)\s+(?:a\s+)?(?:strong|solid|deep|thorough|excellent|proven|good|sound)?\s*(?:understanding|knowledge|ability|expertise|experience|proficiency|track record|command)\b/i;
  // NO ROLE WITHOUT ITS WORK (4 Dec 2026, Virtu): an earlier pass moved the
  // internship's bullets into the later Citi role, leaving "Junior Analyst"
  // with a title and dates and nothing under them. Its own bullets come back
  // from your profile, taken back from the role they were moved to.
  function restoreEmptyRoles(lines, experience) {
    const exp = [].concat(experience || []).filter((e) => e && e.title && Array.isArray(e.bullets) && e.bullets.length);
    if (!exp.length) return lines;
    const start = lines.findIndex((l) => /^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(l.trim()));
    if (start === -1) return lines;
    const prefixLine = lines.find((l) => BULLET.test(l));
    const prefix = prefixLine ? BULLET.exec(prefixLine)[1] : '- ';
    for (const e of exp) {
      let end = start + 1;
      while (end < lines.length && !isHeading(lines[end].trim())) end++;
      const title = String(e.title).trim().toLowerCase();
      const yr = (/(\d{4})/.exec(String(e.startDate || e.dates || '')) || [])[1] || '';
      let at = -1;
      for (let i = start + 1; i < end; i++) {
        const t = lines[i].trim().toLowerCase();
        if (BULLET.test(lines[i]) || !t.startsWith(title)) continue;
        const near = lines.slice(Math.max(start, i - 2), i + 3).join(' ');
        if (yr && near.indexOf(yr) === -1) continue;
        if (e.company && near.toLowerCase().indexOf(String(e.company).toLowerCase()) === -1) continue;
        at = i; break;
      }
      if (at === -1) continue;
      let k = at + 1;
      while (k < end && lines[k].trim() && !BULLET.test(lines[k]) && !/\t/.test(lines[k]) && k - at < 3) k++;
      // A bullet already under the role: nothing to restore.
      let j = k; while (j < end && !lines[j].trim()) j++;
      if (j < end && BULLET.test(lines[j])) continue;
      const add = [];
      for (const b of e.bullets.slice(0, 3)) {
        const own = String(b || '').trim();
        if (own.length < 30) continue;
        const moved = lines.findIndex((l, n) => n > start && n < end && BULLET.test(l) && sameAs(BULLET.exec(l)[2], own));
        if (moved !== -1) { add.push(lines[moved]); lines.splice(moved, 1); if (moved < k) k--; end--; }
        else add.push(prefix + own.replace(/\.?$/, '.'));
      }
      if (add.length) lines.splice(k, 0, ...add);
    }
    return lines;
  }

  // COMPOUND WORDS KEEP THEIR HYPHEN (4 Dec 2026). The website strips
  // dashes, and with them "four-week live test", "role-based access",
  // "anti-money laundering" and "month-end" lost the hyphen a reader expects.
  const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty)';
  const UNIT_RE = new RegExp('\\b(' + NUM + ') (week|month|year|day|hour|minute|tab|person|step|stage|page|quarter|team)(?= [a-z])', 'gi');
  function compoundHyphens(line) {
    return String(line || '')
      .replace(UNIT_RE, '$1-$2')
      .replace(/\b(role|rule|risk|cloud|data|event|cost|Go|Python|evidence|value|team|account) based\b/g, '$1-based')
      .replace(/\banti money laundering\b/gi, (m) => m.replace(/^(anti) money/i, '$1-money'))
      .replace(/\b(month|year|quarter|week) end\b(?= [a-z])/gi, '$1-end')
      .replace(/\b(ticker|enterprise|production|entry|senior|board|user|line) level\b(?= [a-z])/gi, '$1-level')
      .replace(/\bcross team\b/gi, 'cross-team').replace(/\bcross functional\b/gi, 'cross-functional')
      .replace(/\bend to end\b/gi, 'end-to-end').replace(/\bright sizing\b/gi, 'right-sizing')
      .replace(/\breal time (?=[a-z])/gi, 'real-time ').replace(/\bon call\b/gi, 'on-call')
      .replace(/(?<!\bthe )\bsame day\b(?=[.,])/g, 'the same day');
  }

  function recruiterFinish(text, opts) {
    let lines = String(text || '').split('\n');
    if (opts && opts.experience) { try { lines = restoreEmptyRoles(lines, opts.experience); } catch (e) {} }
    // The summary a recruiter reads first: no list of one, no sentence
    // that stops inside a list.
    {
      const h = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/i.test(l.trim()));
      if (h !== -1 && lines[h + 1]) {
        lines[h + 1] = scopeThatReads(lines[h + 1])
          .replace(/,\s+(?:covering|including|such as|spanning)\s+[^,.]{2,40}\.\s*$/i, '.');
        // A summary sentence that is one of the bullets below, word for
        // word, says it twice: it becomes what the bullets add up to.
        const bl = lines.map((l) => BULLET.exec(l)).filter(Boolean).map((m) => m[2]);
        const sents = lines[h + 1].split(/(?<=\.)\s+/);
        if (sents.length > 1) {
          const ev = bl.join(' ').toLowerCase();
          const T = String((opts && opts.jobTitle) || '');
          const DOM = /secur|infosec|vulnerab|threat/i.test(T) ? ['incident response', 'access control', 'ISO 27001', 'encryption', 'network segmentation', 'audit logging']
            : /\b(?:sre|reliability|platform|devops|infrastructure)\b/i.test(T) ? ['incident response', 'on-call', 'Kubernetes', 'Terraform', 'monitoring']
            : /\b(?:machine learning|ml|nlp|data scien|applied scien)/i.test(T) ? ['PyTorch', 'TensorFlow', 'natural language processing', 'NLTK', 'ranking model']
            : /data (?:engineer|platform)|analytics engineer/i.test(T) ? ['PySpark', 'Presto', 'SQL', 'data warehouse', 'pipeline']
            : /product (?:manager|owner|lead)/i.test(T) ? ['product roadmap', 'requirements', 'acceptance criteria', 'stakeholder management']
            : /architect/i.test(T) ? ['AWS', 'EKS', 'microservices', 'GitHub Actions', 'security architecture']
            : [];
          const GEN = /^(?:policy|policies|delivery|delivering|roadmap|hiring|innovation|prototypes?|documentation|leadership|strategic planning|performance management|controls?|scalability|operational excellence|trade-?offs|software development|software engineering|customer success|customer support|help desk|collaboration|communication|architecture|reliability|security|ai|ip|dri|rest|payments|full stack|b2b|saas)$/i;
          const PRACT = /^(?:monitoring|automation|scripting|testing|documentation|communication|prioriti[sz]ation)$/i;
          const terms = [...new Set(DOM.filter((d) => ev.indexOf(d.toLowerCase()) !== -1).concat([].concat((opts && opts.keep) || []).filter((k) => k && k.length > 2 && !GEN.test(String(k).trim()) && ev.indexOf(String(k).toLowerCase()) !== -1)
            .map((k) => (!PRACT.test(k) && (/^[A-Z0-9/+#.-]{2,}$/.test(k) || /[A-Z].*[A-Z]/.test(k.replace(/^\w/, '')) || knownTool(k)) ? k : k.toLowerCase()))))].slice(0, 4);
          const out = sents.map((x, n) => {
            if (!n || !bl.some((b) => { const head = x.replace(/\.$/, '').toLowerCase(); return head.length > 30 && b.toLowerCase().indexOf(head) === 0; })) return x;
            return terms.length >= 2 ? 'Hands-on experience in ' + terms.slice(0, -1).join(', ') + ' and ' + terms[terms.length - 1] + '.' : '';
          }).filter(Boolean);
          lines[h + 1] = out.join(' ');
        }
        // "across AWS and TypeScript ... Hands-on experience in TypeScript,
        // Java, Incident Response and Backend" (Workable, SPD, 4 Dec 2026):
        // a name already said goes, and a practice is not capitalised.
        lines[h + 1] = lines[h + 1].replace(/(^|\.\s+)(Hands-on experience (?:in|with) )([^.]+)\./, (m0, pre, lead, list) => {
          const first = lines[h + 1].slice(0, lines[h + 1].indexOf(lead)).toLowerCase();
          const items = list.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean)
            .filter((x) => first.indexOf(x.toLowerCase()) === -1)
            .map((x) => (/^(?:backend|frontend|front[- ]end|back[- ]end|full[- ]stack|monitoring|automation|testing|security|networking|observability|microservices|scripting|debugging|reliability|scalability|(?:incident|access|risk|threat|vulnerability|project|product|stakeholder|change|data|network|distributed|machine|natural|cloud|software|system|systems|performance|quality|release|configuration) [a-z][a-z ]*)$/i.test(x) ? x.toLowerCase() : x)).map((x) => (/^(?:backend|frontend|back-end|front-end|full[- ]stack)$/.test(x) ? x + ' development' : x));
          if (!items.length) return pre.trim() ? pre : '';
          const said = items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] : items[0];
          return pre + lead + said + '.';
        }).replace(/\s{2,}/g, ' ').trim();
      }
    }
    lines = lines.map((l) => (BULLET.test(l) || /^(?:[A-Z][a-z]+ )?[A-Z][a-z]+ with \d/.test(l) ? compoundHyphens(l) : l));
    const drop = new Set();
    const roles = experienceRoles(lines);
    const body = (i) => BULLET.exec(lines[i])[2];
    const overlap = (a, b) => {
      const A = SIG_WORDS(a), B = SIG_WORDS(b);
      if (!A.size || !B.size) return 0;
      let n = 0; for (const w of A) if (B.has(w)) n++;
      return n >= 3 ? n / Math.min(A.size, B.size) : 0;
    };
    for (const r of roles) {
      for (const i of r.bullets) {
        if (!CLICHE_OPEN.test(body(i).trim())) continue;
        if (r.bullets.some((j) => j !== i && !drop.has(j) && overlap(body(i), body(j)) >= 0.2)) drop.add(i);
      }
    }
    // A BULLET LIVES IN ITS OWN ROLE (4 Dec 2026, Virtu). The tailoring
    // copied the internship's bullets into the later Citi role, and the
    // older copy went, leaving "Junior Analyst" with a title and nothing
    // under it. The copy kept is the one in the role with fewest bullets,
    // and no role is ever left empty.
    const live = (r) => r.bullets.filter((j) => !drop.has(j)).length;
    const norm = (i) => body(i).replace(/(\d)[\s-]+(?=[a-z])/gi, '$1 ');
    const flat = [];
    roles.forEach((r) => r.bullets.forEach((i) => { if (!drop.has(i)) flat.push({ r, i }); }));
    const done = new Set();
    for (const a of flat) {
      if (done.has(a.i) || drop.has(a.i)) continue;
      const group = flat.filter((x) => !drop.has(x.i) && (x.i === a.i || sameAs(norm(x.i), norm(a.i))));
      group.forEach((x) => done.add(x.i));
      if (group.length < 2) continue;
      const keep = group.slice().sort((x, y) => live(x.r) - live(y.r) || roles.indexOf(y.r) - roles.indexOf(x.r))[0];
      const spare = group.filter((x) => x !== keep && live(x.r) > 1);
      // Every copy is its role's only bullet: the work is shown once all
      // the same, and the role it was copied into keeps its title and dates.
      (spare.length ? spare : group.filter((x) => x !== keep)).forEach((x) => drop.add(x.i));
    }
    // TWO PAGES (4 Dec 2026, Max: target 2). The current role keeps five
    // bullets, the next two four, older roles three: the ones that answer
    // the posting most, in their own order. A bullet that is the only
    // place a requirement appears is never cut.
    const o = opts || {};
    const asked = [].concat(o.keep || []).map((x) => String(x || '').toLowerCase()).filter((x) => x.length > 1);
    const jdw = new Set(String(o.jobDescription || '').toLowerCase().match(/[a-z][a-z+#/.-]{2,}/g) || []);
    if (o.cap !== false && roles.length) {
      const has = (txt, k) => new RegExp('(?:^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])', 'i').test(txt);
      roles.forEach((r, n) => {
        const cap = n === 0 ? 5 : n < 3 ? 4 : 3;
        const keepI = r.bullets.filter((j) => !drop.has(j));
        if (keepI.length <= cap) return;
        const scoreOf = (j) => {
          const t = body(j).toLowerCase();
          let sc = asked.filter((k) => has(t, k)).length * 4;
          (t.match(/[a-z][a-z+#/.-]{2,}/g) || []).forEach((w) => { if (jdw.has(w)) sc += 0.3; });
          if (/\d/.test(t)) sc += 1;
          if (/secur|infosec|vulnerab|threat/i.test(o.jobTitle || '') && /secur|unsafe|vulnerab|incident|on-?call|access control|encrypt|audit|threat|credential|block/i.test(t)) sc += 3;
          if (!/\b(?:lead|manager|head|director|principal|staff|chief)\b/i.test(o.jobTitle || '') && /^(?:mentor|coach|trained|hired)\b/i.test(t)) sc -= 6;
          return sc;
        };
        const rest = () => lines.filter((l, k) => !drop.has(k)).join('\n');
        const ranked = keepI.slice().sort((x, y) => scoreOf(y) - scoreOf(x));
        for (const j of ranked.slice(cap).reverse()) {
          if (r.bullets.filter((k) => !drop.has(k)).length <= cap) break;
          drop.add(j);
          const t = body(j);
          if (asked.some((k) => has(t, k) && !has(rest(), k))) drop.delete(j);
        }
      });
    }
    lines = lines.filter((l, i) => !drop.has(i));
    // Skills rows.
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at !== -1) {
      let end = at + 1;
      while (end < lines.length && !SECTION_HEAD.test(lines[end].trim())) end++;
      const rowRe = /^(\s*([^:]{1,40}):\s*)(.*)$/;
      const plain = (x) => x.replace(/\s*\(([^)]*)\)\s*$/, (m0, inner) => {
        const head = x.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
        const inn = inner.trim().toLowerCase().replace(/\s+(?:systems?|tools?|skills?|platforms?|solutions?)$/, '');
        return inn === head || inn === head + 's' ? '' : m0;
      }).trim();
      const moved = [];
      let profRow = -1, techRow = -1;
      for (let i = at + 1; i < end; i++) {
        const m = rowRe.exec(lines[i]);
        if (!m) continue;
        let items = m[3].split(/\s*,\s*/).filter(Boolean).map(plain);
        if (/^(?:professional|soft skills|interpersonal)$/i.test(m[2].trim())) {
          profRow = i;
          const soft = (x) => SOFT_SKILL_ITEM.test(x) || SOFT_SKILL.test(x) || /^(?:self[- ]motivat\w*|prioriti[sz]ation|communication|organi[sz]ation|mentor(?:ing|ship)|coaching|influencing|ownership|curiosity|analytical(?: skills)?|escalation management)$/i.test(x);
          moved.push(...items.filter((x) => !soft(x)));
          items = items.filter(soft);
        } else if (/security|devops|cloud|tools|domain|technical|core competencies/i.test(m[2]) && techRow === -1) techRow = i;
        lines[i] = m[1] + items.join(', ');
      }
      if (moved.length) {
        const sec = moved.filter((x) => /secur|siem|ids|ips|edr|soc|vulnerab|threat|firewall|iam|identity|zero trust|pci|iso 27001|nist|grc|compliance|penetration|encryption/i.test(x));
        const rest = moved.filter((x) => sec.indexOf(x) === -1);
        const addRow = (label, xs) => {
          if (!xs.length) return;
          const hit = lines.findIndex((l, i) => i > at && i < end && new RegExp('^\\s*' + label + ':', 'i').test(l));
          if (hit !== -1) { lines[hit] = lines[hit].replace(/\s*$/, '') + ', ' + xs.join(', '); return; }
          lines.splice(profRow !== -1 ? profRow : end, 0, label + ': ' + xs.join(', ')); end++; if (profRow !== -1) profRow++;
        };
        addRow('Security', sec);
        addRow('Technical', rest);
      }
      lines = lines.filter((l, i) => !(i > at && i < end && /^\s*[^:]{1,40}:\s*$/.test(l)));
      lines = skillRowsThatRead(lines);
    }
    return lines.join('\n');
  }

  // SKILL ROWS A RECRUITER READS (4 Dec 2026, Virtu): "Windows" sat under
  // Technical and "Linux (Unix)" under Cloud & DevOps; "AWS Transcribe" next
  // to "AWS" on a security CV; a row of one ("Core Competencies: SIEM").
  // Operating systems get their own row, a sub-service goes when its
  // platform is listed, and a row of one joins the row it belongs with.
  function skillRowsThatRead(input) {
    let lines = input.slice();
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let end = at + 1;
    while (end < lines.length && !SECTION_HEAD.test(lines[end].trim())) end++;
    const rowRe = /^(\s*([^:]{1,40}):\s*)(.*)$/;
    const rows = [];
    for (let i = at + 1; i < end; i++) {
      const m = rowRe.exec(lines[i]);
      if (m) rows.push({ i, label: m[2].trim(), items: m[3].split(/\s*,\s*/).filter(Boolean) });
    }
    if (!rows.length) return lines;
    const fixed = (r) => /^(?:spoken\s+)?languages?$|citizenship|certific/i.test(r.label);
    const OS = /^(?:windows(?: server)?|linux|unix|macos|mac os|ubuntu|red hat|rhel|debian|centos)$/i;
    const os = [];
    rows.forEach((r) => {
      if (fixed(r) || /operating systems?/i.test(r.label)) return;
      r.items = r.items.flatMap((x) => {
        const m = /^(linux|unix)\s*\((linux|unix)\)$/i.exec(x.trim());
        if (m) { os.push(m[1], m[2]); return []; }
        if (OS.test(x.trim())) { os.push(x.trim()); return []; }
        return [x];
      });
    });
    const all = rows.flatMap((r) => r.items.map((x) => x.toLowerCase()));
    rows.forEach((r) => {
      if (fixed(r)) return;
      r.items = r.items.filter((x) => {
        const m = /^(AWS|Azure|GCP|Google Cloud)\s+\S/.exec(x);
        return !(m && all.indexOf(m[1].toLowerCase()) !== -1 && !/^(?:aws|azure|gcp)\s+(?:security|iam|lambda|eks|ecs|s3|ec2|devops)\b/i.test(x));
      });
    });
    const bulletsText = lines.filter((l) => BULLET.test(l)).join(' ').toLowerCase();
    rows.forEach((r) => {
      if (fixed(r)) return;
      r.items = r.items.map((x) => {
        const m = /^(.+?)\s*\(([A-Z][A-Z/&]{1,6})\)$/.exec(x.trim());
        if (!m) return x;
        const initials = m[1].split(/[\s-]+/).filter((w) => !/^(?:and|of|&|the|for)$/i.test(w)).map((w) => w[0].toUpperCase()).join('');
        return initials === m[2].replace(/[/&]/g, '') ? m[2] : x;
      }).filter((x) => !(/^(?:monitoring|automation|scripting|testing|documentation)$/i.test(x.trim()) && r.items.length > 3 && bulletsText.indexOf(x.trim().toLowerCase()) !== -1));
    });
    const osRow = rows.find((r) => /operating systems?/i.test(r.label));
    const osItems = [...new Set(os.map((x) => x.charAt(0).toUpperCase() + x.slice(1)))];
    if (osItems.length) {
      if (osRow) osRow.items = [...new Set(osRow.items.concat(osItems))];
      else {
        const before = rows.find((r) => /security|technical|tools|core competencies|domain/i.test(r.label)) || rows.find((r) => !fixed(r));
        rows.splice(rows.indexOf(before) + 1, 0, { i: -1, label: 'Operating Systems', items: osItems });
      }
    }
    const SEC = /secur|siem|ids|ips|edr|soc\b|vulnerab|threat|firewall|iam\b|identity|zero trust|pci|iso 27001|nist|grc|compliance|penetration|encryption|incident|malware|forensic|dependency management|static analysis/i;
    rows.filter((r) => !fixed(r) && r.items.length === 1 && /core competencies|^technical$|domain|^tools$|other|additional/i.test(r.label)).forEach((r) => {
      const x = r.items[0];
      const home = rows.find((q) => q !== r && !fixed(q) && q.items.length && (SEC.test(x) ? /secur/i.test(q.label) : /technical|tools|devops|engineering|core/i.test(q.label)))
        || rows.find((q) => q !== r && !fixed(q) && q.items.length > 1 && !/professional|soft/i.test(q.label));
      if (home) { home.items.push(x); r.items = []; }
    });
    // Security terms on the Technical row go to Security when there is one.
    const secRow = rows.find((r) => /^security/i.test(r.label));
    if (secRow) rows.forEach((r) => {
      if (r === secRow || fixed(r) || !/^(?:technical|core competencies|domain)/i.test(r.label)) return;
      const mv = r.items.filter((x) => SEC.test(x));
      if (mv.length && mv.length < r.items.length) { secRow.items.push(...mv); r.items = r.items.filter((x) => mv.indexOf(x) === -1); }
      else if (mv.length === r.items.length) { secRow.items.push(...mv); r.items = []; }
    });
    const out = rows.filter((r) => r.items.length).map((r) => r.label + ': ' + [...new Set(r.items)].join(', '));
    const other = lines.slice(at + 1, end).filter((l) => l.trim() && !rowRe.test(l));
    const tail = end > at + 1 && !lines[end - 1].trim() ? [''] : [];
    return lines.slice(0, at + 1).concat(out, other, tail, lines.slice(end));
  }

  // The letter's proof, in the candidate's voice: a sentence carrying the
  // same cliché is told with the CV bullet it was retold from.
  function letterFinish(letter, cvText) {
    const bullets = String(cvText || '').split('\n').map((l) => BULLET.exec(l)).filter(Boolean).map((m) => m[2].trim());
    let out = String(letter || '').replace(/(^|\n)([^\n]*?\bI\s+)((?:demonstrated|showcased|exhibited|displayed)\s+(?:a\s+)?(?:strong|solid|deep|thorough|excellent|proven)?\s*(?:understanding|knowledge|expertise|ability)[^.\n]*\.)/gi, (m0, nl, lead, claim) => {
      const A = SIG_WORDS(claim);
      let best = '', score = 0;
      for (const b of bullets) {
        if (CLICHE_OPEN.test(b)) continue;
        const B = SIG_WORDS(b); let n = 0; for (const w of A) if (B.has(w)) n++;
        if (n > score) { score = n; best = b; }
      }
      if (score < 2) return m0;
      return nl + lead + best.charAt(0).toLowerCase() + best.slice(1).replace(/\.?$/, '.');
    });
    // "experience in Python, PowerShell and Monitoring": a practice is not a name.
    out = out.replace(/(experience (?:in|with) )([^.\n]+?)(,? I would| and can|\.)/g, (m0, a, list, tail) =>
      a + list.replace(/\b(Monitoring|Automation|Scripting|Security|Delivery|Execution|Communication|Leadership|Collaboration)\b/g, (w) => w.toLowerCase()) + tail);
    return out;
  }

  // The country a job location names, as a letter would write it:
  // "Remote (Bulgaria)" -> "Bulgaria", "Sofia, BG" -> "Bulgaria",
  // "London, UK" -> "the UK". Null when no country is named.
  function jobCountryName(loc) {
    const db = (typeof globalThis !== 'undefined' && globalThis.ATSLocationDB) || null;
    if (!db || !db.findCountry) return null;
    const parts = String(loc || '').replace(/\b(?:remote|hybrid|on-?site|in office)\b/gi, ' ')
      .split(/[(),;|\/\-–—]+/).map((x) => x.trim()).filter(Boolean).reverse();
    for (const p of parts) {
      if (db.findCity && db.findCity(p) && !/^[A-Z]{2,3}$/.test(p)) continue;
      const c = db.findCountry(p);
      if (c) return { GB: 'the UK', US: 'the United States', NL: 'the Netherlands', CZ: 'the Czech Republic' }[c.iso2] || c.name;
    }
    return null;
  }

  function polishLetter(text, opts) {
    const o = opts || {};
    let lines = String(text || '').split('\n');
    // THE LETTER STARTS WITH WHO IT IS FROM. A letter that came back
    // starting at the date had no name or contact line, and the DOCX took
    // the date for the name.
    const name = String(o.name || '').trim();
    const firstAt = lines.findIndex((l) => l.trim());
    if (name && firstAt >= 0 && lines[firstAt].trim().toLowerCase() !== name.toLowerCase()) {
      const contact = [o.location, o.email, o.phone].map((x) => String(x || '').trim()).filter(Boolean).join('  |  ');
      const links = [o.linkedin, o.portfolio].map((x) => String(x || '').trim()).filter(Boolean)
        .map((u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^\/+/, ''))).join('  |  ');
      lines = [name].concat(contact ? [contact] : [], links ? [links] : [], [''], lines.slice(firstAt));
    }
    if (o.company) {
      const clean = cleanEmployerName(o.company);
      if (clean && clean !== o.company) lines = lines.map((l) => l.split(o.company).join(clean));
    }
    lines = lines.map((l) => l.replace(/\b(?:careers?|jobs?) at (?=[A-Z])/g, ''));
    // The subject line names the job, not its place.
    lines = lines.map((l) => /^\s*re:/i.test(l) ? l.replace(PLACE_END, '').replace(PLACE_END, '') : l);
    // ", showing my ability to create impactful solutions": a clause that
    // claims a quality instead of showing it.
    lines = lines.map((l) => l.replace(/,?\s*(?:showing|demonstrating|showcasing|highlighting|proving) (?:my|our|an?|the)? ?(?:ability|abilities|capabilit(?:y|ies)|skills?|talent|aptitude|commitment|passion|strength)\b[^.]*\./gi, '.'));
    lines = lines.map((l) => {
      const m = /^\s*(?:date:\s*)?([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})\s*$/i.exec(l);
      const n = /^\s*(?:date:\s*)?(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*$/i.exec(l);
      const month = (x) => MONTHS.find((mm) => mm.toLowerCase() === String(x).toLowerCase() || mm.slice(0, 3).toLowerCase() === String(x).toLowerCase());
      if (m && month(m[1])) return o.usStyle ? month(m[1]) + ' ' + Number(m[2]) + ', ' + m[3] : Number(m[2]) + ' ' + month(m[1]) + ' ' + m[3];
      if (n && month(n[2])) return o.usStyle ? month(n[2]) + ' ' + Number(n[1]) + ', ' + n[3] : Number(n[1]) + ' ' + month(n[2]) + ' ' + n[3];
      return l;
    });
    const li = String(o.linkedin || '').trim();
    if (li && !lines.slice(0, 8).some((l) => /linkedin\.com/i.test(l))) {
      // The header ends at the date, "Re:" or "Dear".
      let at = -1;
      for (let i = 1; i < Math.min(lines.length, 8); i++) {
        const t = lines[i].trim();
        if (/^(re:|dear\b)/i.test(t) || /^\d{1,2}\s+[A-Za-z]+\s+\d{4}$|^[A-Za-z]+\s+\d{1,2},\s+\d{4}$/.test(t)) break;
        if (/@|https?:\/\/|\+?\d[\d\s().-]{6,}/.test(t)) at = i;
      }
      if (at > 0) {
        const url = /^https?:\/\//i.test(li) ? li : 'https://' + li.replace(/^\/+/, '');
        const linkLine = lines.slice(1, at + 1).findIndex((l) => /https?:\/\//i.test(l) && !/@/.test(l));
        if (linkLine >= 0) lines[linkLine + 1] = url + '  |  ' + lines[linkLine + 1].trim();
        else lines.splice(at + 1, 0, url);
      }
    }
    // "Email: max@..." in the letter header: the address says what it is.
    const dearAt = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    lines = lines.map((l, i) => (dearAt === -1 || i < dearAt) && /[|·]/.test(l)
      ? l.replace(/(^|[|·]\s*)(?:e-?mail|phone|mobile|tel)\s*:\s*/gi, '$1') : l);
    lines = letterHeader(dropRepeatedSentences(humanLetter(lines, o)), o);
    lines = letterSpecifics(lines, o);
    lines = letterGrounded(lines, o);
    // "Capco builds data pipelines and integration solutions of financial
    // services" (2 Nov): built for a sector, not of it.
    lines = lines.map((l) => l.replace(/\b(solutions|services|platforms|products|software|systems|tools|pipelines) of (financial services|banks|insurers|retailers|healthcare|the (?:financial services|banking|insurance|retail|healthcare) (?:industry|sector))\b/g, '$1 for $2'));
    // A legal suffix left in the prose: "Inc.." and "Inc. Sells".
    lines = lines.map((l) => l.replace(/\b(Inc|Ltd|Corp|LLC|plc|GmbH)\.\.(?=\s|$)/g, '$1.')
      .replace(/\b(Inc|Ltd|Corp)\. (Is|Has|Was|[A-Z][a-z]{2,}(?:s|ed))\b(?= [a-z])/g, (m, a, b) => a + '. ' + b.toLowerCase()));
    lines = lines.map(letterGraftOut);
    // "I am happy to relocate to Dublin" from a candidate who lives in
    // Dublin (12 Nov): the sentence goes.
    const homeCity = String((o && o.location) || '').split(',')[0].trim();
    if (homeCity) {
      const re = new RegExp('\\s*I am (?:happy|willing|open) to relocate to ' + esc(homeCity) + '\\b[^.]*\\.', 'i');
      lines = lines.map((l) => l.replace(re, ''));
    }
    lines = languageTheAdAsks(noRepeatedOpeners(lines), o);
    const said = [];
    lines = letterOwnVoice(lines, o, said);
    lines = letterNoAdjacentClaims(lines, o.profileText || o.cvText || '', said);
    return letterVoice(fixNames(lines.join('\n')), o);
  }

  // ── "AT ACCENTURE, ... AT ACCENTURE, ..." (12 Nov) ──────────────────
  // Two sentences in a row opening on the same employer read as a form
  // being filled in. The second says "Also at Accenture," instead.
  function noRepeatedOpeners(lines) {
    let last = '';
    return lines.map((l) => {
      if (!l.trim()) return l;
      return sentencesOf(l).map((s) => {
        const m = /^(\s*)At ([A-Z][\w&.' -]{1,40}),\s/.exec(s);
        if (!m) { if (s.trim()) last = ''; return s; }
        if (m[2] === last) return s.replace(/^(\s*)At /, '$1Also at ');
        last = m[2];
        return s;
      }).join(' ');
    });
  }

  // ── THE LANGUAGE THE AD ASKS FOR, IN THE LETTER (12 Nov) ────────────
  // Stripe's "German fluency" role got a letter that never said German,
  // though the CV lists it. A language the ad asks for and the CV lists
  // is said once, with the CV's own level, before the closing line.
  function languageTheAdAsks(lines, o) {
    const jd = String((o && o.jobDescription) || '');
    const cv = String((o && o.cvText) || '');
    if (!jd || !cv) return lines;
    const row = (cv.split('\n').find((l) => /^\s*Languages?\s*:/i.test(l)) || '').replace(/^\s*Languages?\s*:\s*/i, '');
    if (!row) return lines;
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    // The role's own name ("Account Executive (German fluency)") says what
    // they want, not what you speak.
    const body = lines.slice(dear + 1, end).join(' ').replace(/\([^)]*\)/g, ' ');
    for (const item of row.split(/\s*,\s*/)) {
      const m = /^([A-Z][a-z]+)(?:\s*\(([^)]+)\))?$/.exec(item.trim());
      if (!m || /^English$/.test(m[1])) continue;
      const lang = m[1];
      const asks = new RegExp('\\b' + lang + '\\b[^.\\n]{0,40}\\b(?:fluen|proficien|speak|spoken|written|language|native)|\\b(?:fluen|proficien|speak)\\w*\\b[^.\\n]{0,40}\\b' + lang + '\\b', 'i');
      if (!asks.test(jd) || new RegExp('\\b' + lang + '\\b', 'i').test(body)) continue;
      const level = m[2] ? m[2].trim().toLowerCase() : '';
      const line = level === 'fluent' || level === 'native' ? 'I speak ' + lang + ' fluently.' : level ? 'I speak ' + lang + ' at ' + (/^[aeiou]/.test(level) ? 'an ' : 'a ') + level + ' level.' : 'I speak ' + lang + '.';
      let at = -1;
      for (let i = end - 1; i > dear; i--) if (lines[i].trim()) { at = i; break; }
      if (at === -1) return lines;
      const sents = sentencesOf(lines[at]);
      const close = sents.findIndex((s) => /\b(?:available|happy to talk|call|speak with|discuss)\b/i.test(s));
      if (close === -1) sents.push(line); else sents.splice(close, 0, line);
      lines = lines.slice();
      lines[at] = sents.join(' ');
      break;
    }
    return lines;
  }

  // A SENTENCE THAT ONLY REPEATS ITS NEIGHBOURS. "The tool had been slow
  // enough that sales engineers raised tickets rather than use it. At
  // Meta, I rewrote the tool... It had been slow enough that sales
  // engineers raised tickets rather than use it and the rewrite cleared
  // most of that queue." The first says nothing the next two do not, so
  // it goes. Within one paragraph of the letter's body, and only a
  // sentence whose every meaningful word is in the sentences around it.
  const _STOP = new Set('that this with from have been were they their them there then than when what which while would could should about into over also only very more most such some your our its his her had has was are the and for but not use used'.split(' '));
  const _words = (x) => (String(x).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).filter((w) => !_STOP.has(w));
  function dropRepeatedSentences(lines) {
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    const out = lines.slice();
    for (let i = dear + 1; i < out.length; i++) {
      const t = out[i].trim();
      if (!t || /^(?:sincerely|kind regards|best regards|regards|yours)/i.test(t)) { if (t) break; continue; }
      let sents = t.split(/(?<=[a-z0-9)][.!?])\s+(?=[A-Z])/);
      if (sents.length < 3) continue;
      for (let n = 0; n < sents.length; n++) {
        const mine = _words(sents[n]);
        if (mine.length < 6) continue;
        const others = new Set(_words(sents.filter((x, k) => k !== n).join(' ')));
        if (mine.filter((w) => others.has(w)).length / mine.length >= 0.9) { sents.splice(n, 1); break; }
      }
      const joined = sents.join(' ');
      if (joined !== t) out[i] = out[i].replace(t, joined);
    }
    return out;
  }

  // ── A LETTER A PERSON WROTE ─────────────────────────────────────────
  // What a recruiter reads as "written by ChatGPT", and bins: the
  // "aligns with your mission" opener, the stock closing line, the
  // vague adverbs, "Also," and "Alongside that," as openers, and broken
  // sentences nobody read before sending. And what is worse than any of
  // them: a right to work the candidate does not have, or a tool put at
  // an employer where the CV says it was not used.
  const PAST = { building: 'built', improving: 'improved', leading: 'led', designing: 'designed', developing: 'developed',
    delivering: 'delivered', creating: 'created', managing: 'managed', running: 'ran', writing: 'wrote', implementing: 'implemented',
    owning: 'owned', rebuilding: 'rebuilt', migrating: 'migrated', scaling: 'scaled', automating: 'automated', maintaining: 'maintained',
    shipping: 'shipped', supporting: 'supported', analysing: 'analysed', analyzing: 'analyzed', working: 'worked', architecting: 'architected' };
  const AD_SMALL_PRINT = /\b(?:unsolicited (?:headhunter |agency )?(?:resumes?|cvs?|applications?|submissions?)|headhunters?|(?:recruit(?:ment|ing)|staffing|search|third[- ]party) agenc(?:y|ies)|agency (?:fees?|resumes?|submissions?)|signed agreement with|equal (?:employment )?opportunity employer|without regard to (?:race|colou?r|religion|age|sex|gender)|reasonable accommodations?|background (?:checks?|screenings?)|e-?verify|drug[- ]free (?:workplace|employer)|protected (?:veteran|characteristic|class|status)|affirmative action)\b/i;
  const LETTER_RTW = /\b(?:right to work|authori[sz]ed to work|work authori[sz]ation|eligible to work|work permit|(?:visa |employer )?sponsorship)\b/i;
  const NOTICE = /\b(?:can provide|have|with|on) (an? [\w-]+(?:\s[\w-]+)? notice period)\b/i;
  const STOCK_CLOSE = /^(?:I (?:would )?welcome the (?:opportunity|chance) to discuss|I look forward to (?:the opportunity (?:of|to) )?discuss(?:ing)?|I would (?:love|welcome) the (?:opportunity|chance) to discuss) (?:how|my|the ways?)\b[^.]*\.$/i;
  const EXCITED = /^I am (?:excited|thrilled|eager|enthusiastic) (?:about|by|at) (?:the )?(?:opportunity|prospect|chance)\b[^.]*\.$/i;
  const CLOSE_LINE = 'I am available for a call whenever suits you.';
  const FIT_TALK = /\b(?:resonates? with|aligns? (?:well |closely |perfectly |strongly )?with (?:the |your |their )?(?:requirements|role|position|needs|values|goals|vision)|particularly (?:motivating|exciting|appealing)|professional values|I am confident (?:that )?(?:my|I)\b|(?:deeply |truly )?passionate about)\b/i;
  const FLUFF = /\b(?:effective|innovative|impactful|tailored|meaningful) (?:digital )?solutions\b|\bdirectly impact\w*|\bmake a (?:real |meaningful |lasting )?(?:difference|impact)\b|\binnovative digital\b/i;
  // A full stop inside "£3.2m" or "Node.js" does not end a sentence.
  const sentencesOf = (p) => (String(p).match(/(?:[^.!?]|[.!?](?![\s]|$))+(?:[.!?]+(?=\s|$)|$)/g) || []).map((s) => s.trim()).filter(Boolean);
  const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const DATE_START = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Present|Current|(?:19|20)\d{2})\b/i;
  // The employers in the CV, each with the text of its own section, and
  // the tools the CV names, so "Go at Meta" can be checked.
  // The employer among the lines above a role's dates: "Meta" over
  // "Software Engineer | Dublin, Ireland" over "January 2023 - Present"
  // is how the tailored text lays a role out, and taking the line just
  // above the dates named the job title as the employer ("At Software
  // Engineer, I...", 5 and 6 Nov). The first line that is not a job title.
  function employerAbove(heads) {
    for (const h of heads) {
      const name = String(h || '').split(/\s*[|\t]\s*/)[0].trim();
      if (name && !ROLE_TITLE_HEAD.test(name) && name.split(/\s+/).length <= 5 && !DATE_START.test(name)) return name;
    }
    return '';
  }
  function cvEmployers(cvText) {
    const lines = String(cvText || '').split('\n');
    const out = [];
    let inExp = false, cur = null, heads = [], wantName = false;
    for (const l of lines) {
      const t = l.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; continue; }
      if (/^[A-Z][A-Z &/]{3,}$/.test(t)) { inExp = false; cur = null; continue; }
      if (!inExp) continue;
      const bullet = /^[•●▪◦‣∙·*-]/.test(t);
      if (/\b(?:19|20)\d{2}\b/.test(t) && !bullet) {
        const name = t.split(/\s*[|\t]\s*/)[0].replace(/\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b.*$/i, '').replace(/\s+(?:19|20)\d{2}.*$/, '').trim();
        // A job title on the dates line: the employer is above it or, failing that, below it.
        if (name && ROLE_TITLE_HEAD.test(name)) {
          const above = employerAbove(heads);
          if (above) { cur = { name: above, text: '' }; out.push(cur); } else wantName = true;
          heads = []; continue;
        }
        // "August 2017 - March 2021" on its own line is a date, not an employer.
        if (name && name.split(/\s+/).length <= 5 && !DATE_START.test(name)) { cur = { name, text: '' }; out.push(cur); heads = []; continue; }
        // The dates on a line of their own: the employer is the first line above that is not a job title.
        const above = DATE_START.test(t) ? employerAbove(heads) : '';
        if (above) { cur = { name: above, text: '' }; out.push(cur); heads = []; continue; }
      }
      if (wantName && t && !bullet && !ROLE_TITLE_HEAD.test(t.split(/\s*[|\t]\s*/)[0].trim())) {
        cur = { name: t.split(/\s*[|\t]\s*/)[0].trim(), text: '' }; out.push(cur); wantName = false; heads = []; continue;
      }
      if (t && !bullet) heads.push(t); else if (t) heads = [];
      if (cur) cur.text += ' ' + t;
    }
    return out;
  }
  function cvTools(cvText) {
    const out = new Set();
    const m = /\n\s*(?:TECHNICAL SKILLS|SKILLS|CORE SKILLS)\s*\n([\s\S]*?)(?:\n\s*[A-Z][A-Z &/]{3,}\s*\n|$)/.exec('\n' + String(cvText || ''));
    if (!m) return out;
    for (const line of m[1].split('\n')) {
      const items = line.replace(/^[^:]{1,30}:\s*/, '').split(/,\s*/);
      for (const it of items) {
        const x = it.trim();
        // A tool's name: short, and written with a capital or a symbol.
        if (x && x.length <= 20 && x.split(/\s+/).length <= 2 && /[A-Z+#]/.test(x) && !/\((?:fluent|native|advanced|intermediate|basic)\)/i.test(x)) out.add(x);
      }
    }
    return out;
  }
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function wrongPlaceTools(sentence, employers, tools) {
    const named = employers.filter((e) => new RegExp('\\b' + esc(e.name) + '\\b').test(sentence));
    if (named.length !== 1) return sentence;
    const at = named[0];
    let s = sentence;
    for (const tool of tools) {
      const re = new RegExp('(^|[^\\w+#.])' + esc(tool) + '(?![\\w+#])');
      if (!re.test(s) || re.test(at.text)) continue;
      // Only a tool the CV puts somewhere else: it is a real tool of
      // yours, said at the wrong employer.
      if (!employers.some((e) => e !== at && re.test(e.text))) continue;
      const T = esc(tool);
      const before = s;
      s = s.replace(new RegExp('\\s+(?:using|with|in|on)\\s+' + T + '(?=[\\s,.;])(?!\\s+(?:and|,))'), '')
        .replace(new RegExp(',\\s+' + T + '(?=,|\\s+and\\b)'), '')
        .replace(new RegExp('(\\w)\\s+and\\s+' + T + '(?![\\w+#])'), '$1')
        .replace(new RegExp('\\b' + T + '(?:,\\s+|\\s+and\\s+)(?=[A-Z])'), '');
      if (s === before) return sentence;
    }
    return s.replace(/\s{2,}/g, ' ');
  }

  function humanLetter(lines, o) {
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    const company = cleanEmployerName(o.company || '');
    const out = lines.slice();
    // "Dear Sir or Madam" and "To whom it may concern" are from another century.
    if (/^\s*dear (?:sir(?: or |\/)madam|sirs?|madam|recruiter|recruitment team)\s*,?\s*$/i.test(out[dear]) || /to whom it may concern/i.test(out[dear])) {
      out[dear] = company && company.split(/\s+/).length <= 4 ? 'Dear ' + company + ' hiring team,' : 'Dear Hiring Manager,';
    }
    const employers = o.cvText ? cvEmployers(o.cvText) : [];
    const tools = o.cvText ? cvTools(o.cvText) : new Set();
    const roleLines = String(o.cvText || '').split('\n').filter((l) => /\t/.test(l) && !/^\s*[•●▪◦‣∙·*-]/.test(l)).join(' ');
    let haveClose = false;
    let lastAt = '';
    for (let i = dear + 1; i < out.length; i++) {
      const t = out[i].trim();
      if (!t) continue;
      if (/^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes)[,.]?$/i.test(t)) {
        // Kind regards in the UK and Ireland, Sincerely in the US.
        if (!o.usStyle && /^sincerely,?$/i.test(t)) out[i] = out[i].replace(/sincerely/i, 'Kind regards');
        break;
      }
      const kept = [];
      // 'Your posting says: "Nametag is building..."' quotes the advert
      // back at the reader. The fact is kept, said plainly.
      const plainT = t.replace(/Your (?:job )?(?:posting|advert|ad|listing) (?:says|states|mentions|notes):\s*["“]([^"”]+)["”]\.?/g,
        (m0, q) => (/^[A-Z]/.test(q) ? q.replace(/[.\s]*$/, '') + '.' : m0));
      for (let s of sentencesOf(plainT)) {
        // The job ad's legal small print is not a fact about the company:
        // "New Relic does not accept unsolicited headhunter and agency
        // resumes...", "an equal opportunity employer", "reasonable
        // accommodation", "background check".
        if (AD_SMALL_PRINT.test(s)) continue;
        // "That is the work I want to be part of" says "that" about the
        // sentence before it; with none left in its paragraph, it goes.
        if (/^That is the (?:work|kind of work|team) I want to be part of\b/i.test(s) && !kept.length) continue;
        // "Hold primary on-call for two critical services" came from a
        // bullet without its "I".
        s = s.replace(/^(Hold|Author|Mentor|Own|Lead|Run|Manage|Maintain|Support|Write|Build|Deliver|Chair|Coordinate|Oversee|Drive)\s+(?=[a-z])/, (m0, v) => 'I ' + v.toLowerCase() + ' ');
        // "I am eager to apply" is the opener every generated letter uses.
        s = s.replace(/^I am (?:eager|excited|thrilled|delighted|keen|happy|pleased) to apply\b/i, 'I am applying');
        // "...role at Eucalyptus, where I owned..." says you work there.
        if (company) s = s.replace(new RegExp('(\\bat ' + esc(company) + '),\\s+where I\\b[^.]*\\.'), '$1.');
        // "I am an EU citizen, no visa sponsorship needed." is not a sentence.
        s = s.replace(/\b(I am an? [A-Z][\w-]*(?: [A-Z][\w-]*)? citizen),\s+no (?:visa )?sponsorship (?:is )?(?:needed|required)\./, '$1 and do not need visa sponsorship.');
        // "During my time at SolimHealth," and "In my role at Accenture,"
        // are "At SolimHealth," and "At Accenture,".
        s = s.replace(/^(?:During my time at|In my (?:previous |recent |current |last )?role at|While (?:working )?at|Whilst at|When I was at|Working at) ([A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*){0,2}),\s+/, 'At $1, ');
        // "At Software Engineer, I cut response times..." (Naphora, 5 Nov):
        // a job title where the employer goes, from a saved role whose
        // company and title fields were the wrong way round. The employer
        // is the one the CV puts the same work under; with no such work,
        // the sentence says "In my <title> role".
        s = s.replace(/^At ([A-Z][\w&/+ .-]{1,50}?),\s+(I\s+[^.]*)/, (m0, at, rest) => {
          if (!ROLE_TITLE.test(at.trim()) || employers.some((e) => e.name === at)) return m0;
          const ws = new Set(lwords(rest));
          let best = null, score = 0;
          for (const b of cvBullets(o.cvText || '')) {
            const bw = lwords(b.text);
            const hit = bw.length && ws.size ? bw.filter((w) => ws.has(w)).length / Math.min(new Set(bw).size, ws.size) : 0;
            if (hit > score && b.at && !ROLE_TITLE.test(b.at)) { best = b.at; score = hit; }
          }
          if (score >= 0.4) return 'At ' + best + ', ' + rest;
          // The employer the CV's own headings put this title under.
          const under = titleEmployer(o.cvText || '', at.trim());
          return under ? 'At ' + under + ', ' + rest : 'In my ' + at.trim() + ' role, ' + rest;
        });
        // "In my Meta role, I increased..." is "At Meta, I increased...".
        // "In my AI Product Manager role, I..." is "At SolimHealth, I..."
        // when the CV's headings put that title under an employer.
        s = s.replace(/^In my ([A-Z][\w&.'/+ -]{1,50}?) role,\s+(I\s)/, (m0, at, i) => {
          const name = at.trim();
          if (employers.some((e) => e.name === name)) return 'At ' + name + ', ' + i;
          const under = titleEmployer(o.cvText || '', name);
          return under ? 'At ' + under + ', ' + i : m0;
        });
        // "I would bring hands-on Python and Terraform from that work" after
        // the letter has named both says nothing new (6 Nov).
        {
          const bring = /^For the .+? role(?: at [^,]+)?, I would bring hands-on (.+?) from that work\.$/.exec(s.trim());
          if (bring) {
            const rest = out.slice(dear + 1).join(' ').replace(s, '');
            const tools = bring[1].split(/,\s*|\s+and\s+/).filter(Boolean);
            if (tools.length && tools.every((x) => new RegExp('(?:^|[^\\w])' + esc(x) + '(?![\\w])', 'i').test(rest))) continue;
          }
        }
        // A tool list in brackets, "(Python, Go and C++)", or a keyword
        // gloss, "(Infrastructure as Code)", is CV shorthand: in a letter it
        // is the tell that the sentence was pasted from the CV (6 Nov).
        s = s.replace(/\s*\((?:[A-Z][\w.+#/-]*(?:\s(?:as|of|for|on|the|[A-Z][\w.+#/-]*)){0,4})(?:(?:,\s*|\s+and\s+)[A-Z][\w.+#/-]*(?:\s(?:as|of|for|on|the|[A-Z][\w.+#/-]*)){0,4})*\)(?=[\s,.;]|$)/g, '');
        // "I rewrote the diagnostics tool in TypeScript at Meta." reads
        // "At Meta, I rewrote the diagnostics tool in TypeScript."
        for (const e of employers) {
          const m = new RegExp('^I (\\w+) (.+?),? at ' + esc(e.name) + '\\.$').exec(s);
          // Only when the employer is where the whole sentence happened. "I am
          // applying for the role at TetraScience because it builds on the work
          // I did at Meta." became "At Meta, I am applying ... the work I did."
          // (Workable, 22 Dec 2026): there "at Meta" belongs to the last clause.
          if (m && /\b(?:because|since|which|that|applying|apply)\b|\b(?:did|done|led|built|had)$/i.test(m[2])) break;
          if (m) { s = 'At ' + e.name + ', I ' + m[1] + ' ' + m[2] + '.'; break; }
        }
        // The same employer as the sentence before: "I also".
        const atM = /^At ([A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*){0,2}),\s+I\s+(?!also\b)/.exec(s);
        if (atM && lastAt && atM[1] === lastAt) s = s.replace(atM[0], 'I also ');
        const named = /^(?:At|There,) ?([A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*){0,2})?/.exec(s);
        lastAt = atM ? atM[1] : (/^I also\b|^There,/.test(s) ? lastAt : (employers.find((e) => new RegExp('\\bat ' + esc(e.name) + '\\b').test(s)) || {}).name || '');
        void named;
        // "As a EU citizen" is "As an EU citizen".
        s = s.replace(/\b([Aa]) (EU|EEA)\b/g, '$1n $2');
        // The right to work names the JOB's country. Muck Rack, Remote
        // (Bulgaria), 12 Dec 2026: "I have the right to work in Belgium".
        if (LETTER_RTW.test(s) && o.jobLocation) {
          const jobC = jobCountryName(o.jobLocation);
          const said = /\bright to work in (the [A-Z][\w ]+?|[A-Z][\w-]+(?: [A-Z][\w-]+)?)(?= without\b|[.,]|$)/.exec(s);
          const euOnly = /\b(?:EU|EEA|European)\b/.test(s);
          const EU_EEA = /^(?:Austria|Belgium|Bulgaria|Croatia|Cyprus|Czech Republic|the Czech Republic|Denmark|Estonia|Finland|France|Germany|Greece|Hungary|Ireland|Italy|Latvia|Lithuania|Luxembourg|Malta|Netherlands|the Netherlands|Poland|Portugal|Romania|Slovakia|Slovenia|Spain|Sweden|Iceland|Liechtenstein|Norway)$/;
          if (jobC && said && (!euOnly || EU_EEA.test(jobC)) && jobCountryName(said[1].replace(/^the /, '')) && jobCountryName(said[1].replace(/^the /, '')) !== jobC) {
            s = s.replace(said[0], 'right to work in ' + jobC);
          }
        }
        // A right to work this candidate does not have, in this
        // country or the job's: the sentence goes, the notice period stays.
        if (LETTER_RTW.test(s) && typeof o.authorisedFor === 'function') {
          let answer = '';
          try { answer = o.authorisedFor(s) || ''; } catch (e) {}
          if (!answer && o.jobLocation) { try { answer = o.authorisedFor(s + ' ' + o.jobLocation) || ''; } catch (e) {} }
          if (answer === 'No') {
            const n = NOTICE.exec(s);
            if (n) kept.push('I can give ' + n[1] + '.');
            continue;
          }
          // True for the US: said in one short line.
          if (answer === 'Yes' && (/\bunited states\b/i.test(s) || /\bU\.?S\.?A?\b/.test(s))) {
            const n = NOTICE.exec(s);
            kept.push('I am authorised to work in the US.' + (n ? ' I can give ' + n[1] + '.' : ''));
            continue;
          }
        }
        // Broken sentences: "Js, having authored..." and "...where I
        // implemented to refine user experiences".
        if (/^[A-Za-z]{1,3},\s+having\b/.test(s) || /^having\b[^,]*\.$/i.test(s)) continue;
        s = s.replace(/,?\s+(?:where|which|and) I (?:implemented|developed|built|created|designed|delivered|led|worked) to (?:refine|improve|enhance|support|drive|ensure|optimi[sz]e|boost)\b[^.]*\./i, '.');
        // "...position at Nametag, where my experience with X aligns with
        // your mission to Y." keeps "...position at Nametag."
        s = s.replace(/,\s*(?:where|as|since|because)\s+(?:my|I)\b[^.]*?\balign(?:s|ed)?\s+(?:perfectly |closely |well |strongly )?with\b[^.]*\./i, '.');
        if (/\balign(?:s|ed)?\s+(?:perfectly |closely |well |strongly )?with (?:your|the company['’]s|its|our) (?:mission|values|vision|goals|purpose|culture)\b/i.test(s)) continue;
        if (EXCITED.test(s)) continue;
        // Sentences that only praise the fit, with nothing checkable in
        // them: "This experience aligns well with the requirements",
        // "This mission resonates with my experience", "...is
        // particularly motivating", "solutions that directly impact...".
        if (FIT_TALK.test(s) || (!/\d/.test(s) && FLUFF.test(s))) continue;
        // "As a Full Stack Engineer, I..." claims the job's title. Kept
        // only when the CV shows it was held.
        s = s.replace(/^As an? ([A-Z][\w&/+ -]{0,40}?\b(?:Engineer|Developer|Manager|Analyst|Designer|Architect|Scientist|Lead|Director|Consultant|Specialist|Officer|Administrator|Technician|Coordinator|Associate|Head|Executive|Advisor|Strategist|Researcher))(?=,| with\b)(?:\s+with\b[^,]*)?,\s+I\b/, (m0, title) => (roleLines && new RegExp('\\b' + esc(title) + '\\b', 'i').test(roleLines) ? m0 : 'I'));
        // "with a strong background in product design": a field the CV
        // never names is not claimed.
        s = s.replace(/,?\s+with an? (?:strong |solid |proven |deep |extensive )?(?:background|expertise|experience) in ([a-z][\w &/-]{2,40}?)(?=,|\.|\s+and\b|\s+I\b)/i, (m0, field) => (o.cvText && new RegExp('\\b' + esc(field) + '\\b', 'i').test(o.cvText) ? m0 : ''));
        s = cutPadding(s.replace(/,?\s+through effective (?:communication|collaboration)(?: of [^,.]*)?(?=[,.])/i, ''));
        if (STOCK_CLOSE.test(s)) {
          if (haveClose || /whenever suits you/i.test(out.slice(i).join(' '))) continue;
          s = CLOSE_LINE;
        }
        if (/whenever suits you/i.test(s)) { if (haveClose) continue; haveClose = true; }
        // Openers that say "here is another thing".
        s = s.replace(/^(?:Also|Additionally|Furthermore|Moreover|In addition|Alongside (?:that|this)|On top of (?:that|this)),\s+(\w)/, (m0, c) => c.toUpperCase());
        // "My work at Meta involved building..." is "At Meta, I built...".
        s = s.replace(/^my (?:work|experience|role|time) at ([A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*){0,2}) (?:has )?(?:involved|included) (\w+ing)\b/i,
          (m0, at, v) => (PAST[v.toLowerCase()] ? 'At ' + at + ', I ' + PAST[v.toLowerCase()] : m0));
        // The words that say nothing: the figure says it, or nothing does.
        s = s.replace(/\s+(?:significantly|substantially|dramatically|greatly|effectively|efficiently|seamlessly|successfully)(?=[\s,.;])/gi, '')
          .replace(/\b(?:impactful|innovative|cutting[- ]edge|state[- ]of[- ]the[- ]art|world[- ]class|best[- ]in[- ]class|seamless|robust)\s+/gi, '')
          .replace(/\bactionable insights\b/gi, 'insights')
          .replace(/\bartificial intelligence\b(?! \(AI\))/gi, 'AI').replace(/\bnatural language processing\b(?! \(NLP\))/gi, 'NLP').replace(/\bmachine learning \(ML\)/gi, 'machine learning')
          .replace(/\bleverag(e|es|ed|ing)\b/gi, (m0, e) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[e.toLowerCase()])
          .replace(/\butili[sz](e|es|ed|ing)\b/gi, (m0, e) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[e.toLowerCase()]);
        if (employers.length) {
          // Tools named after "using" or "with" count too: Go is in an
          // Accenture bullet, not in the skills list.
          const here = new Set(tools);
          for (const m of s.matchAll(/\b(?:using|with)\s+((?:[A-Z][\w.+#-]*)(?:(?:,\s+|\s+and\s+)[A-Z][\w.+#-]*)*)/g)) {
            for (const x of m[1].split(/,\s+|\s+and\s+/)) {
              // Never a place, title or employer from the CV's role lines.
              if (x && !employers.some((e) => e.name === x) && !new RegExp('\\b' + esc(x) + '\\b').test(roleLines)) here.add(x);
            }
          }
          s = wrongPlaceTools(s, employers, here);
        }
        s = upperFirst(s.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').trim());
        if (s && s !== '.') kept.push(s);
      }
      out[i] = kept.join(' ');
    }
    // The stock line, wherever it came from (this file wrote it once, and
    // the website's letter builder writes it too).
    for (let i = dear + 1; i < out.length; i++) out[i] = out[i].replace(STOCK_REASON, '');
    // THE COMPANY PARAGRAPH SAYS WHY. "Dragos is the global leader in xOT
    // cybersecurity, combining..." alone reads as a paragraph that stopped,
    // in the employer's own marketing words. The boast goes ("the global
    // leader in X" says "works in X") and one line says why it matters.
    if (company) {
      const paras = [];
      for (let i = dear + 1; i < out.length; i++) {
        const t = out[i].trim();
        if (!t) continue;
        if (/^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes)[,.]?$/i.test(t)) break;
        paras.push(i);
      }
      const role = String(cleanJobTitle(o.jobTitle || '') || '').trim();
      for (let k = 0; k < paras.length; k++) {
        const i = paras[k];
        let p = out[i].trim();
        if (p.indexOf(company) !== 0) continue;
        p = p.replace(new RegExp('^(' + esc(company) + ') is (?:the|a|an) (?:(?:global|world|industry|market|recognised|recognized)[- ])?(?:leading )?leader in\\b', 'i'), '$1 works in')
          .replace(new RegExp('^(' + esc(company) + ') is (?:the|a|an) (?:world|global|industry)[- ]leading\\b', 'i'), '$1 is a');
        const sents = sentencesOf(p);
        const next = paras[k + 1] !== undefined ? out[paras[k + 1]] : '';
        const closing = !next || /whenever suits you|notice period|right to work|authori[sz]ed to work|citizen/i.test(next);
        // THE EMPLOYER'S TAGLINE IS NOT A REASON. "TribalScale is a digital
        // innovation firm that helps organizations adapt and thrive in a
        // rapidly changing world. That is the work I want to be part of"
        // (4 Nov) is their marketing read back to them with a stock line
        // after it. A lone sentence about the company, with nothing of
        // yours in it, goes; the stock line never comes back. A paragraph
        // that says why in your own words stays.
        p = p.replace(STOCK_REASON, '').trim();
        if (sentencesOf(p).length <= 1 && !/\bI\b|\bmy\b|\bme\b/.test(p) && closing) p = '';
        out[i] = p;
      }
    }
    // A paragraph left with nothing in it goes, with the blank line after it.
    const res = [];
    for (let i = 0; i < out.length; i++) {
      if (i > dear && !out[i].trim() && lines[i].trim()) {
        if (out[i + 1] !== undefined && !out[i + 1].trim()) i++;
        continue;
      }
      res.push(out[i]);
    }
    return res;
  }

  // ── WHAT 23 SENT LETTERS GOT WRONG ────────────────────────────────────
  // Read side by side, the letters auto-apply sent were one letter with
  // the nouns swapped: "the role on your team" for a named job at a named
  // employer, "my engineering background" to a sales and a product role,
  // the AWS and Kubernetes certifications in a letter for sanitary
  // products, "I'm" and "I am" in alternate sentences, a closing that
  // asks for nothing, and once, "Your employer's name and role details
  // did not come through" sent to Checkout.com. Each is fixed here from
  // what is known about the job; nothing is invented.
  const ENG_JOB = /\b(?:engineer(?:ing)?|developer|programmer|sre|devops|architect|software|firmware)\b/i;
  const PLACEHOLDER = /\b(?:did not|didn['’]t|does not|doesn['’]t) come through\b|\b(?:writing|working) from my own (?:record|experience)\b|\b(?:no|without (?:the|any)) (?:job|role|company|employer)(?:['’]s)? (?:details|description|name|information)\b|\[(?:company|employer|role|job title|position|hiring manager|name|x)\b[^\]]*\]|\{\{[^}]*\}\}|<(?:company|role|job title)>/i;
  const GENERIC_ROLE = /\bthe (?:open |advertised |current |posted )?(?:(?:senior )?engineering |technical )?(?:role|position|opening|vacancy)(?: (?:on|in|with) your team| at your (?:company|organi[sz]ation))?(?![\w-])/i;
  const VAGUE_WHY = /\b(?:chose it with care|say so plainly|stood out to me|glad to join|(?:would|I['’]d) be glad to bring|caught my attention|fits where|sits where|land somewhere new|company I (?:can get behind|chose)|problems are new|put my [\w\s-]{0,40} to work|bring my [\w\s,-]{0,60} to (?:it|the work|the role)|points me toward|why this (?:application|company|position|role)|keep doing that work|is why\b|what you(?: are|['’]re) building)/i;
  const CERT_WORDS = /\b(?:certifications?|certified|certificates?|CKA|credentials?)\b/i;
  const CERT_JOB = /\b(?:aws|amazon web services|azure|gcp|google cloud|cloud[- ](?:platform|infrastructure|computing|engineer\w*|native|services|architect\w*|migration|security)|kubernetes|k8s|cka|certif\w*|devops|infrastructure|sre|site reliability|terraform|solutions architect)\b/i;
  const THANKS = /^thank you for (?:your (?:time and )?consideration|considering my application|your time)[.!]$/i;
  const GLAD = /^I(?: would|['’]d) (?:be glad|welcome the chance|love) to (?:bring|contribute|join)\b[^.]*\.$/i;
  const PARTICIPLE = /^(?:been|built|rebuilt|led|done|seen|made|had|run|grown|written|taken|spent|already|never|just|\w+ed)\b/i;

  // One register for the whole letter: the full forms a business letter uses.
  function fullForms(s) {
    const keepCase = (from, to) => (/^[A-Z]/.test(from) ? to.charAt(0).toUpperCase() + to.slice(1) : to);
    return s
      .replace(/\b(can|won|shan)['’]t\b/gi, (m, w) => keepCase(m, { can: 'cannot', won: 'will not', shan: 'shall not' }[w.toLowerCase()]))
      .replace(/\b(do|does|did|is|are|was|were|have|has|had|could|would|should|must|need)n['’]t\b/gi, (m, w) => w + ' not')
      .replace(/\bI['’]m\b/g, 'I am')
      .replace(/\b(you|we|they)['’]re\b/gi, (m, w) => w + ' are')
      .replace(/\b(I|you|we|they)['’]ve\b/gi, (m, w) => w + ' have')
      .replace(/\b(I|you|we|they|it|that)['’]ll\b/gi, (m, w) => w + ' will')
      .replace(/\b(I|you|we|they)['’]d\s+(\S+)/gi, (m, w, next) => w + (PARTICIPLE.test(next) ? ' had ' : ' would ') + next)
      .replace(/\b(it|that|there|here|what)['’]s\s+(\S+)/gi, (m, w, next) => w + (/^been\b/i.test(next) ? ' has ' : ' is ') + next);
  }
  // The job as a person says it: "Cloud Platform Product Manager", not
  // "... - UK Security Clearance eligibility required"; "Senior Data
  // Analyst", not "Senior Data Analyst, People Analytics".
  function shortTitle(t) {
    const full = cleanJobTitle(t || '').replace(/^\s*\([^)]*\)\s*/, '').trim();
    const head = full.split(/\s+[-\u2013|:]\s+|\s*\(|,\s+/)[0].trim();
    return head.split(/\s+/).length >= 2 || head === full ? head : full;
  }
  function countryOf(code) {
    if (/^(?:UK|US|EU|UAE)$/.test(code)) return code;
    try { const n = new Intl.DisplayNames(['en'], { type: 'region' }).of(code); return n && n !== code ? n : code; } catch (e) { return code; }
  }

  // The header: the job title under your name (the CV's headline), your
  // location written one way (Dublin, Ireland, not Dublin, IE on one
  // letter and nothing on the next), and the email in lower case.
  function letterHeader(lines, o) {
    const out = lines.slice();
    const first = out.findIndex((l) => l.trim());
    if (first === -1 || /^\s*dear\b/i.test(out[first])) return out;
    let end = out.findIndex((l, i) => i > first && (/^\s*(?:re:|dear\b)/i.test(l) || /^\s*(?:date:\s*)?(?:\d{1,2}\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2},\s+\d{4})\s*$/.test(l)));
    if (end === -1) return out;
    const expand = (seg) => seg.replace(/^(.+?),\s*([A-Z]{2,3})$/, (m, city, cc) => city + ', ' + countryOf(cc));
    for (let i = first + 1; i < end; i++) {
      if (!out[i].trim()) continue;
      out[i] = out[i].split(/(\s*[|·]\s*)/).map((seg) => (/[|·]/.test(seg) || !seg.trim() ? seg : seg.replace(seg.trim(), expand(seg.trim()))))
        .join('').replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (e) => e.toLowerCase());
    }
    // The same line twice ("https://linkedin.com/in/maxokafor" on two lines
    // of the AlphaSense letter, 2 Nov): written once.
    const seen = new Set();
    for (let i = first + 1; i < end; i++) {
      const key = out[i].trim().toLowerCase().replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/+$/, '');
      if (!key) continue;
      if (seen.has(key)) { out.splice(i, 1); i--; end--; continue; }
      seen.add(key);
    }
    const loc = expand(String(o.location || '').trim());
    const city = loc.split(',')[0].trim();
    const header = () => out.slice(first + 1, end).join('\n');
    if (city && !new RegExp('\\b' + esc(city) + '\\b', 'i').test(header())) {
      const at = out.findIndex((l, i) => i > first && i < end && /@|\+?\d[\d\s().-]{6,}/.test(l));
      if (at !== -1 && /[|·]/.test(out[at])) out[at] = loc + '  |  ' + out[at].trim();
      else if (at !== -1) { out.splice(at, 0, loc); end++; }
    }
    // A "Re:" line already names the job; the title is not said twice.
    const title = shortTitle(o.jobTitle);
    const hasRe = out.slice(0, out.findIndex((l) => /^\s*dear\b/i.test(l)) + 1).some((l) => /^\s*re:/i.test(l));
    if (title && !hasRe && title.length <= 70) {
      const second = out.findIndex((l, i) => i > first && l.trim());
      const t = second !== -1 && second < end ? out[second].trim() : '';
      if (t && !/[@|·,\d]|https?:|www\./i.test(t) && !(city && t.toLowerCase().includes(city.toLowerCase()))) out[second] = title;
      else out.splice(first + 1, 0, title);
    }
    return out;
  }

  function letterSpecifics(lines, o) {
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    // A recruiter's stand-in ("An innovative consumer intelligence
    // business", "FinTech", "Confidential") is not a name to write.
    let company = cleanEmployerName(o.company || '');
    if (/^(?:an?|the|our|my)\s+[a-z]/i.test(company) && /\s[a-z]{3,}/.test(company) || /^(?:fintech|confidential|stealth|startup|client|our client|company|undisclosed|anonymous)$/i.test(company)) company = '';
    const title = shortTitle(o.jobTitle).replace(/\s+(?:role|position)$/i, '');
    const jd = String(o.jobDescription || '');
    const nonEng = !!title && !ENG_JOB.test(title);
    const certsOff = !!jd && !CERT_JOB.test(jd + ' ' + title);
    const jdWords = new Set(lwords(jd));
    const shortCompany = company && company.split(/\s+/).length <= 4 ? company : '';
    const out = lines.slice();
    const hasCall = /whenever suits you|welcome a (?:short )?(?:call|conversation|chat)/i.test(out.join(' '));
    let named = !!(title && new RegExp('\\b' + esc(title) + '\\b', 'i').test(out.slice(dear).join(' ')) && company && out.slice(dear).join(' ').includes(company));
    let firstPara = true;
    for (let i = dear + 1; i < out.length; i++) {
      const t = out[i].trim();
      if (!t) continue;
      if (SIGNOFF.test(t)) break;
      let sents = sentencesOf(fullForms(t)).filter((s) => !PLACEHOLDER.test(s));
      sents = sents.map((s, k) => {
        // Name the job and the employer where the letter says "the role".
        if (!named && /\b(?:applying|apply|application|interested)\b/i.test(s) && GENERIC_ROLE.test(s) && (title || company)) {
          const ref = title && company ? 'the ' + title + ' role at ' + company : title ? 'the ' + title + ' role' : 'the role at ' + company;
          s = s.replace(GENERIC_ROLE, ref);
          named = true;
        } else if (nonEng) s = s.replace(/\bthe (?:senior )?engineering (role|position)\b/gi, 'the $1');
        // The reason given for applying, when it says nothing about this job.
        // Not the line openWithThem writes after the company's own paragraph
        // ("Stripe builds... That is why I am applying for the X role."):
        // this pass runs again on every preview and download, and it took
        // that line back out, so the letter sent never said what it was
        // applying for (9 Nov).
        if (firstPara && k === 1 && VAGUE_WHY.test(s) && !/\d/.test(s) && !(company && s.includes(company)) && !/^That is why I am applying for (?:the|this) /i.test(s)) return '';
        if (firstPara && k === 0) {
          const m = /^(I am applying for (?:the|this) [^,]*?\b(?:role|position)(?: at [^,]+?)?)(?:,?\s+and\s+|\s+because\s+|,\s+)(.+)\.$/i.exec(s);
          if (m) {
            const why = m[2];
            const onPoint = lwords(why).filter((w) => jdWords.has(w));
            if (VAGUE_WHY.test(why) || (jd && !new Set(onPoint).size && !(company && why.includes(company)))) s = m[1] + '.';
          }
        }
        if (nonEng) {
          s = s.replace(/\bmy (?:software )?engineering (background|experience|career|skills|work)\b/gi, 'my $1')
            .replace(/\bwhere I do my best engineering\b/gi, 'where I do my best work')
            .replace(/\bto engineering work\b/gi, 'to the work')
            .replace(/\bengineering (habits?|discipline)\b/gi, '$1');
        }
        // Certifications the job never asks for are not the closing argument.
        if (certsOff && CERT_WORDS.test(s)) {
          const parts = s.replace(/\.$/, '').split(/,\s*(?:and|plus)\s+|\s+and\s+(?=I\b)/);
          const kept = parts.filter((p) => !CERT_WORDS.test(p) && /\bI\b/.test(p));
          if (parts.length > 1 && kept.length) return upperFirst(kept.join(', and ').trim()) + '.';
          return '';
        }
        return s;
      }).filter(Boolean);
      // "At Meta, I resolved... That is what drew me to the Lead
      // Accountant role at New Relic." points back at a result that is not
      // a reason. The letter opens by naming the job instead.
      if (firstPara) {
        const at = sents.findIndex((x, k) => k > 0 && /^That is what drew me to (?:the|this) .+ (?:role|position)(?: at .+)?\.$/i.test(x));
        if (at > 0) {
          const m = /^That is what drew me to (?:the|this) (.+?) (?:role|position)(?: at (.+?))?\.$/i.exec(sents[at]);
          const role = title || shortTitle(m[1]);
          const where = company || (m[2] ? cleanEmployerName(m[2]) : '');
          sents.splice(at, 1);
          sents.unshift('I am applying for the ' + role + ' role' + (where ? ' at ' + where : '') + '.');
        }
      }
      // "For your team, I would bring..." names the employer.
      if (shortCompany && sents.length && !sents.join(' ').includes(shortCompany)) {
        sents[0] = sents[0].replace(/^(?:For|On|Within|To) your team,\s+|^In this role,\s+/i, 'At ' + shortCompany + ', ');
      }
      // The closing asks for the next step.
      if (sents.some((s) => THANKS.test(s) || GLAD.test(s)) && sents.every((s) => THANKS.test(s) || GLAD.test(s))) {
        const ask = 'I would welcome a short call about ' + (title ? 'the ' + title + ' role' : 'the role') + (company ? ' and how I could help ' + company : '') + '.';
        sents = ['Thank you for considering my application.'].concat(hasCall ? [] : [ask]);
      }
      out[i] = sents.join(' ');
      firstPara = false;
    }
    // A paragraph left empty goes, with the blank line after it.
    const res = [];
    for (let i = 0; i < out.length; i++) {
      if (i > dear && !out[i].trim() && lines[i].trim()) {
        if (out[i + 1] !== undefined && !out[i + 1].trim()) i++;
        continue;
      }
      res.push(out[i]);
    }
    return res;
  }

  const STOCK_REASON = /\s*That is the work I want to be part of(?: as your [^.]{2,80}| in the [^.]{2,80} role)?\./g;

  // ── A LETTER IN YOUR VOICE ────────────────────────────────────────────
  // Two slips that make a letter read like a CV pasted in (4 Nov):
  //   "Mentored two junior engineers and an intern..." is a CV line with
  //   no "I"; in a letter it is "I mentored two junior engineers...".
  //   The job title three times: the closing line names it again after
  //   the opening already did, so it becomes "I am available for a call
  //   whenever suits you."
  const PAST_OPENER = /^(?:[A-Z][a-z]+ed|Led|Built|Ran|Drove|Wrote|Took|Cut|Rebuilt|Shipped|Grew|Won|Made|Brought|Kept|Met|Set|Taught|Sold|Oversaw|Began|Spent)\s+(?!in\b|by\b|at\b|on\b|with\b|from\b|for\b|to\b|as\b|under\b|over\b|after\b|before\b|between\b|across\b|near\b)/;
  function letterVoice(text, opts) {
    const o = opts || {};
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    for (let i = dear + 1; i < end; i++) {
      if (!lines[i].trim()) continue;
      lines[i] = sentencesOf(lines[i]).map((sent) => {
        const t = sent.trim();
        // "Founded in 2010, Acme..." and "Based in London, ..." describe something else.
        if (!PAST_OPENER.test(t) || /^[^,]{0,25},/.test(t)) return sent;
        return sent.replace(t, 'I ' + t.charAt(0).toLowerCase() + t.slice(1));
      }).join(' ');
    }
    const role = String(cleanJobTitle(o.jobTitle || '') || '').trim();
    if (role) {
      const body = lines.slice(dear + 1, end);
      const named = body.filter((l) => l.toLowerCase().indexOf(role.toLowerCase()) !== -1).length;
      if (named >= 2) {
        for (let i = dear + 1; i < end; i++) {
          lines[i] = lines[i].replace(new RegExp('(available for a (?:call|chat|conversation))\\s+about the ' + esc(role) + '(?: role| position)?(?=\\s+(?:whenever|at your|at any))', 'i'), '$1');
        }
      }
    }
    return lines.join('\n');
  }

  // ── A LETTER WITH SOMETHING IN IT ─────────────────────────────────────
  // After the clean-up passes take out what says nothing, a letter can be
  // left at seventy words: an opening and a closing line. It gets what a
  // recruiter reads a letter for, taken only from the CV, never invented:
  // a proof paragraph (the two CV bullets that best answer the posting,
  // at the employer where the work happened) and one line on what you
  // would bring (the posting's own skills that the CV shows).
  const SIGNOFF = /^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes)[,.]?$/i;
  const SOFT_SKILL = /^(?:leadership|communication|collaboration|cross-functional collaboration|teamwork|innovation|ownership|prioriti[sz]ation|problem[- ]solving|decision making|adaptability|initiative|creativity|attention to detail|time management|stakeholder management|compliance|strategic planning|project management)$/i;
  const LSTOP = new Set('with from that this have will your their they work role team able into also more most such well what when where which while about across within using including other experience strong skills ability years plus must should would could'.split(' '));
  const lwords = (x) => (String(x || '').toLowerCase().match(/[a-z][a-z+#.-]{2,}/g) || []).filter((w) => !LSTOP.has(w) && w.length >= 4)
    .map((w) => (w.length > 5 ? w.replace(/(?:ing|ed|es|s)$/, '') : w));
  const ROLE_TITLE = /\b(?:engineer|developer|analyst|manager|architect|scientist|designer|consultant|specialist|administrator|lead|director|officer|associate|intern|accountant|executive|coordinator|technician|advisor|adviser|owner|head|president|vp)\b\s*$/i;
  // ── A LETTER A RECRUITER BELIEVES ─────────────────────────────────────
  // A letter from a typical AI template (9 Nov) never named the employer,
  // opened on "deep hands-on expertise in Python, PyTorch, TensorFlow,
  // MLOps, AWS, Kubernetes, and scalable system design", said "improved
  // performance" and "a revenue lift" where the CV had 38% and 2.1%, and
  // closed each paragraph on a sentence any candidate could have written
  // ("bridged technical and business stakeholders ... improved speed,
  // quality, and operational outcomes"). A recruiter reads all four as
  // mass-produced. Each is fixed only from the CV and the posting:
  //   - the opening names the employer
  //   - a list of five or more tools is cut to the three the posting asks
  //     for (topped up from the CV), never adding one the CV lacks
  //   - a sentence that tells a CV achievement without its number takes
  //     the CV bullet's own wording, number and all
  //   - a claim with no number, no tool and no employer in it goes, if its
  //     paragraph keeps a sentence
  //   - "to your team" names the team
  // The posting's word a CV bullet carries in brackets, "a live test (A/B
  // testing)", is CV shorthand. A bullet told in the letter drops it.
  const noGloss = (s) => String(s || '').replace(/\s*\((?![^)]*\d)[A-Za-z][\w.+#/-]*(?:\s[\w.+#/&-]+){0,3}\)/g, '');
  const GENERIC_CLAIM =/\b(?:bridg(?:ed|ing) (?:the gap between )?(?:technical|business|engineering)|translat(?:ed|ing) (?:business )?requirements into|(?:improv|deliver|driv)(?:ed|ing) (?:speed, quality|quality, speed|operational (?:outcomes|excellence)|business (?:value|outcomes))|strengthened (?:testing|quality|reliability)[^.]*(?:for|across) critical|proven track record|passion(?:ate)? (?:for|about)|results[- ]driven|wide range of|variety of (?:projects|stakeholders)|fast[- ]paced environment)\b/i;
  const LIST_LEAD = /\b((?:deep |strong |extensive |broad )?(?:hands-on )?(?:expertise|experience|skills?|proficiency|background) (?:in|with|across)|(?:skilled|proficient|experienced|fluent) (?:in|with))\s+((?:(?:(?!\b(?:with|in|across|including|and)\b)[^,.;]){1,30},\s+){4,}(?:and\s+)?(?:(?!\b(?:with|in|across|including|and)\b)[^,.;]){1,30}(?:\s+and\s+(?:(?!\b(?:with|in|across|including|and)\b)[^,.;]){1,30})?)(?=[.;]|,?\s+(?:and|as well as|plus)\s+(?:a|an|the|I)\b|$)/i;
  function letterGrounded(lines, o) {
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return lines;
    let company = cleanEmployerName(o.company || '');
    if (/^(?:an?|the|our|my)\s+[a-z]/i.test(company) && /\s[a-z]{3,}/.test(company) || /^(?:fintech|confidential|stealth|startup|client|our client|company|undisclosed|anonymous)$/i.test(company)) company = '';
    if (company.split(/\s+/).length > 4) company = '';
    const jd = String(o.jobDescription || '') + ' ' + String(o.jobTitle || '');
    const cv = String(o.cvText || '');
    // A number in figures or in words ("from six hours to under one").
    const NUMBERED = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|half|halved|doubled|tripled|quadrupled)\b/i;
    const bullets = cvBullets(cv).filter((b) => NUMBERED.test(b.text));
    const has = (text, term) => {
      const T = root.KeywordTaxonomy;
      if (T && typeof T.appearsIn === 'function') { try { return T.appearsIn(text, term); } catch (e) {} }
      return new RegExp('(?:^|[^\\w+#])' + esc(term) + '(?![\\w+#])', 'i').test(text);
    };
    const words = (x) => new Set((String(x).toLowerCase().match(/[a-z][a-z0-9+#-]{3,}/g) || []).filter((w) => !_STOP.has(w) && !LSTOP.has(w)));
    const out = lines.slice();
    let named = !company || out.slice(dear).some((l) => l.includes(company));
    for (let i = dear + 1; i < out.length; i++) {
      const t = out[i].trim();
      if (!t) continue;
      if (SIGNOFF.test(t)) break;
      let sents = sentencesOf(t);
      sents = sents.map((s) => {
        // The employer, named where the letter applies for the job.
        if (!named && /\b(?:apply|applying|application)\b/i.test(s)) {
          const m = /\b(the [^,.;]{2,80}? (?:role|position|opening|vacancy))(?! at\b| with\b)/i.exec(s);
          if (m) { s = s.replace(m[1], m[1] + ' at ' + company); named = true; }
        }
        s = s.replace(/^I am writing to apply for\b/, 'I am applying for');
        // A wall of tools: the posting's three.
        const lm = LIST_LEAD.exec(s);
        if (lm) {
          const items = lm[2].replace(/,?\s+and\s+(?=[^,]*$)/, ', ').split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
          const keep = items.filter((x) => has(jd, x)).slice(0, 3);
          for (const x of items) { if (keep.length >= 3) break; if (!keep.includes(x) && (!cv || has(cv, x))) keep.push(x); }
          if (keep.length >= 2 && keep.length < items.length) {
            const lead = lm[1].replace(/^(?:deep|strong|extensive|broad)\s+/i, '');
            const list = keep.length === 2 ? keep.join(' and ') : keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1];
            s = s.replace(lm[0], lead + ' ' + list);
          }
        }
        // The CV's number, where the letter tells the same result without it.
        // The sentence has no figure ("a four-week live test" names a
        // length, not a result); the bullet's number may be in words.
        if (!/\d/.test(s) && bullets.length) {
          const sw = words(s);
          let best = null, score = 0;
          for (const b of bullets) {
            let n = 0;
            for (const w of words(b.text)) if (sw.has(w)) n++;
            if (n > score) { score = n; best = b; }
          }
          if (best && score >= 4) {
            const lead = (/^(?:At [A-Z][^,]{1,40},\s*|In my (?:current |previous )?role at [^,]{1,40},\s*)/.exec(s) || [''])[0].replace(/^In my (?:current |previous )?role at /, 'At ');
            const also = /^(?:[^,]*,\s*)?I also\b/.test(s) ? 'also ' : '';
            // Without the CV's bracketed shorthand, "(Apache Spark)" or
            // "(Python, Go and C++)", which a letter never carries.
            const body = best.text.replace(/\.$/, '')
              .replace(/\s*\((?:[A-Z][\w.+#/-]*(?:\s(?:as|of|for|on|the|[A-Z][\w.+#/-]*)){0,4})(?:(?:,\s*|\s+and\s+)[A-Z][\w.+#/-]*(?:\s(?:as|of|for|on|the|[A-Z][\w.+#/-]*)){0,4})*\)(?=[\s,.;]|$)/g, '');
            s = (lead || '') + 'I ' + also + noGloss(body).charAt(0).toLowerCase() + noGloss(body).slice(1) + '.';
          }
        }
        return s;
      });
      // A claim anyone could make, if its paragraph keeps a sentence.
      const kept = sents.filter((s) => !(GENERIC_CLAIM.test(s) && !/\d/.test(s)));
      if (kept.length && kept.length < sents.length) sents = kept;
      let line = sents.join(' ');
      if (company) line = line.replace(/\b(to|join|with) your (?:team|company|organi[sz]ation)\b/g, '$1 ' + company);
      out[i] = out[i].replace(t, line);
    }
    return out;
  }

  function cvBullets(cvText) {
    const out = [];
    let inExp = false, at = '', prev = '', wantEmployer = false, heads = [];
    for (const raw of String(cvText || '').split('\n')) {
      const t = raw.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { inExp = true; continue; }
      if (/^[A-Z][A-Z &/]{3,}$/.test(t)) { inExp = false; continue; }
      if (!inExp || !t) continue;
      const b = BULLET.exec(raw);
      if (b) { if (at) out.push({ at, text: b[2].trim() }); prev = ''; heads = []; continue; }
      // The employer, not the job title: "Solutions Architect\tApril 2021
      // - July 2022" under "Accenture" gave "At Solutions Architect, I..."
      // (5 Nov). A title on the date line takes the employer beside it.
      if (wantEmployer && t && !/\b(?:19|20)\d{2}\b/.test(t) && !ROLE_TITLE.test(t.split('\t')[0].trim()) && t.split(/\s+/).length <= 6) {
        at = t.split(/\s*[|\t]\s*/)[0].trim(); wantEmployer = false; prev = ''; continue;
      }
      if (/\b(?:19|20)\d{2}\b|\bpresent\b/i.test(t)) {
        const name = t.split('\t')[0].replace(/\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b.*$/i, '').replace(/\s+(?:19|20)\d{2}.*$/, '').trim();
        if (name && ROLE_TITLE.test(name)) {
          const above = prev ? prev.split(/\s*[|\t]\s*/)[0].trim() : '';
          if (above && !ROLE_TITLE.test(above) && above.split(/\s+/).length <= 5) at = above;
          else wantEmployer = true;
        } else if (name && name.split(/\s+/).length <= 5 && !DATE_START.test(name)) at = name;
        // The dates on a line of their own: the employer is the first line
        // above them that is not a job title.
        else if (DATE_START.test(t) && heads.length) { const e = employerAbove(heads); if (e) at = e; }
        prev = ''; heads = [];
        continue;
      }
      prev = t; heads.push(t);
    }
    return out;
  }
  /** The employer a job title sits under in the CV's role headings, or ''. */
  function titleEmployer(cvText, title) {
    const want = String(title || '').trim().toLowerCase();
    if (!want) return '';
    const rows = String(cvText || '').split('\n').map((l) => l.trim());
    const first = (l) => l.split(/\s*[|\t]\s*/)[0].replace(/\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b.*$/i, '').replace(/\s+(?:19|20)\d{2}.*$/, '').trim();
    for (let i = 0; i < rows.length; i++) {
      if (first(rows[i]).toLowerCase() !== want) continue;
      // Employer above the title ("Meta  January 2023" then "Software Engineer"),
      // or below it when the title carries the dates.
      for (const j of [i - 1, i + 1]) {
        const r = rows[j];
        if (!r || BULLET.test(r) || /^[A-Z][A-Z &/]{3,}$/.test(r)) continue;
        const name = first(r);
        if (name && !ROLE_TITLE.test(name) && name.split(/\s+/).length <= 5 && !DATE_START.test(name)) return name;
      }
    }
    return '';
  }
  function letterFloor(text, opts) {
    const o = opts || {};
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1 || !o.cvText) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    const body = lines.slice(dear + 1, end).join(' ');
    const min = o.minWords || 140;
    if (lwords(body).length >= min / 3 && String(body).split(/\s+/).length >= min) return text;
    // A letter that already tells your work at a named employer is short,
    // not empty. Adding two more CV bullets to it is what made a letter
    // read as the CV said aloud (4 Nov).
    // It still gets the one line on what you would bring.
    const employers = [...new Set(cvBullets(o.cvText).map((b) => b.at).filter(Boolean))];
    const told = employers.some((e) => new RegExp('\\b' + esc(e) + '\\b').test(body));
    const want = new Set(lwords([o.jobTitle, o.jobDescription].join(' ')));
    const have = new Set(lwords(body));
    const scored = cvBullets(o.cvText).map((b) => {
      const ws = lwords(b.text);
      const hit = ws.filter((w) => want.has(w)).length;
      const said = ws.length ? ws.filter((w) => have.has(w)).length / ws.length : 0;
      return { b, score: hit * 2 + (/\d/.test(b.text) ? 2 : 0), said };
    }).filter((x) => x.said < 0.5).sort((a, b) => b.score - a.score);
    const pick = told ? [] : scored.slice(0, 2).map((x) => x.b);
    if (!pick.length && !told) return text;
    const asSentence = (b) => {
      let t = noGloss(b.text).replace(/,?\s+through effective (?:communication|collaboration)[^,.]*/i, '').replace(/[\s.;,]+$/, '');
      return t.charAt(0).toLowerCase() + t.slice(1) + '.';
    };
    let proof = pick.length ? 'At ' + pick[0].at + ', I ' + asSentence(pick[0]) : '';
    if (pick[1]) proof += pick[1].at === pick[0].at ? ' I also ' + asSentence(pick[1]) : ' At ' + pick[1].at + ', I ' + asSentence(pick[1]);
    // What you would bring: the posting's own skills that the CV shows.
    const skills = [];
    const m = /\n\s*(?:TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS)\s*\n([\s\S]*?)(?:\n\s*[A-Z][A-Z &/]{3,}\s*\n|$)/.exec('\n' + o.cvText);
    const jd = String(o.jobDescription || '').toLowerCase();
    const bulletText = cvBullets(o.cvText).map((b) => b.text).join(' ').toLowerCase();
    if (m && jd) {
      for (const line of m[1].split('\n')) {
        for (const it of line.replace(/^[^:]{1,30}:\s*/, '').split(/,\s*/)) {
          const x = it.replace(/\s*\([^)]*\)\s*$/, '').trim();
          // Only what your bullets show you doing, never a soft skill or a
          // keyword the skills list carries for the posting.
          if (x && x.length > 1 && !SOFT_SKILL.test(x) && new RegExp('(^|[^a-z])' + esc(x.toLowerCase()) + '(?![a-z])').test(jd)
            && new RegExp('(^|[^a-z0-9])' + esc(x.toLowerCase()) + '(?![a-z0-9])').test(bulletText) && skills.indexOf(x) === -1) skills.push(x);
        }
      }
    }
    // "I would bring hands-on AI from that work" (Bybit, 5 Nov): one vague
    // word is not a line worth writing. Two real names, or nothing.
    // And only tools the letter has not already named: "I would bring
    // hands-on Python and Terraform" after two paragraphs naming both reads
    // as a template line (GitLab, 6 Nov).
    // The proof about to be added counts as said: the line named the same
    // three things the proof just had, and the next run took it out again,
    // so the letter previewed was not the letter downloaded (9 Nov).
    const said = (lines.slice(dear + 1, end).join(' ') + ' ' + proof).toLowerCase();
    const list = skills.filter((x) => !/^(?:ai|ml|it|data|cloud|software|technology|automation|analytics)$/i.test(x))
      .filter((x) => !new RegExp('(^|[^a-z0-9])' + esc(x.toLowerCase()) + '(?![a-z0-9])').test(said)).slice(0, 3);
    // ONCE. This runs again on every preview and download; a short letter
    // that already had the line got a second one with the next three
    // skills (9 Nov).
    const hasBring = /\bI would bring hands-on\b/i.test(said);
    const bring = list.length >= 2 && !hasBring
      ? 'For the ' + (shortTitle(o.jobTitle) || 'role') + (o.company ? ' role at ' + cleanEmployerName(o.company) : ' role') + ', I would bring hands-on ' + (list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]) + ' from that work.'
      : '';
    const add = (proof ? [proof] : []).concat(bring ? [bring] : []);
    if (!add.length) return text;
    // Before the closing line, or before the sign-off.
    // "Thank you for considering my application. I would welcome a short
    // call..." is the closing this file writes itself; it was not
    // recognised, so the proof went in after the goodbye (9 Nov).
    let at = lines.findIndex((l, i) => i > dear && i < end && /whenever suits you|thank you for (?:your )?(?:time|consideration)|thank you for considering|welcome a (?:short )?(?:call|conversation|chat)/i.test(l));
    if (at === -1) at = end;
    const ins = [];
    for (const p of add) ins.push(p, '');
    if (lines[at - 1] && lines[at - 1].trim()) ins.unshift('');
    lines.splice(at, 0, ...ins);
    return letterVoice(lines.join('\n').replace(/\n{3,}/g, '\n\n'), o);
  }

  // ── WHAT THE POSTING ASKS YOU TO INCLUDE ──────────────────────────────
  // "Please include links to the AI products you have built" (Naphora,
  // 5 Nov): the letter carried no link at all, and the portfolio and
  // GitHub were on the profile. When a posting asks for links, work
  // samples, a portfolio or code, the letter gets your own links, once,
  // before its closing paragraph. Nothing is added that the profile does
  // not hold, and a letter that already has a link is left alone.
  const ASKS_FOR_LINKS = /\b(?:include|share|send|provide|attach|add)\b[^.]{0,60}\b(?:links?|urls?|portfolio|github|code samples?|examples? of (?:your|the) work|work samples?|case stud(?:y|ies))\b|\blinks? to (?:the |your |any )?(?:[\w-]+ ){0,3}(?:products?|projects?|work|apps?|portfolio|repos(?:itor(?:y|ies))?)\b|\b(?:portfolio|github profile|code samples?) (?:is|are) (?:required|a plus|preferred|welcome)\b/i;
  function linksWhenAsked(text, opts) {
    const o = opts || {};
    if (!ASKS_FOR_LINKS.test(String(o.jobDescription || ''))) return text;
    const url = (u) => { const t = String(u || '').trim(); return t ? (/^https?:\/\//i.test(t) ? t : 'https://' + t.replace(/^\/+/, '')) : ''; };
    const site = url(o.portfolio), code = url(o.github);
    if (!site && !code) return text;
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    if (lines.slice(dear + 1, end).some((l) => /https?:\/\/|www\.|github\.com|\.(?:app|io|dev|com)\b\/?/i.test(l))) return text;
    const sentence = site && code && site !== code
      ? 'You can see my work at ' + site + ' and my code at ' + code + '.'
      : 'You can see my work at ' + (site || code) + '.';
    const body = [];
    for (let i = dear + 1; i < end; i++) if (lines[i].trim()) body.push(i);
    if (!body.length) return text;
    // Before the closing paragraph when there is more than one; otherwise after the only one.
    const at = body.length >= 2 ? body[body.length - 1] : body[0] + 1;
    lines.splice(at, 0, sentence, '');
    return lines.join('\n');
  }

  // ── THE FIRST LINE IS ABOUT THEM ──────────────────────────────────────
  // "I am applying for the X role at Y." opens every letter a recruiter
  // reads (6 Nov). When the letter has a paragraph on the company itself
  // (it starts with the company's name), that paragraph opens the letter,
  // followed by "That is why I am applying for the X role."
  function openWithThem(text, opts) {
    const o = opts || {};
    const company = cleanEmployerName(o.company || '') || String(o.company || '').trim();
    if (!company) return text;
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    const body = [];
    for (let i = dear + 1; i < end; i++) if (lines[i].trim()) body.push(i);
    if (body.length < 2) return text;
    const firstSents = sentencesOf(lines[body[0]]);
    const m = /^I am (?:applying|writing to apply) for (the .+? (?:role|position))(?: at [^.]+)?\.$/i.exec((firstSents[0] || '').trim());
    if (!m) return text;
    const factAt = body.slice(1).find((i) => new RegExp('^' + esc(company) + '\\b').test(lines[i].trim()));
    if (factAt === undefined) return text;
    const fact = lines[factAt].trim().replace(/\s*$/, '');
    const rest = firstSents.slice(1).join(' ').trim();
    const out = lines.slice();
    out[body[0]] = fact + ' That is why I am applying for ' + m[1] + '.' + (rest ? '\n\n' + rest : '');
    out.splice(factAt, 1);
    // A blank line left doubled where the paragraph was.
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  // ── THEIR NEED, THEN YOUR PROOF ───────────────────────────────────────
  // A letter is the case for picking you: what the posting asks for, and
  // the work that shows you have done it (6 Nov). The letter told the
  // work and never said which need it answered. The first two proof lines
  // ("At Meta, I...") each gain the posting's own requirement in front of
  // them, only where the line shows it (named, or implied: Terraform is
  // infrastructure as code), a hard skill or domain, never a soft skill.
  function needThenProof(text, opts) {
    const o = opts || {};
    // "The role asks for operational efficiency" (12 Nov): the posting
    // never said it. With the ad's text to hand, a need is only one it
    // names in words.
    const adText = String(o.jobDescription || '');
    const inAd = (x) => !adText || new RegExp('(?:^|[^\\w])' + esc(x) + '(?![\\w])', 'i').test(adText);
    const asked = (o.asked || []).map((x) => String(x || '').trim()).filter((x) => x.length > 2 && inAd(x));
    if (!asked.length) return text;
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    // An opener from an earlier run naming a need the ad never says goes
    // back to a plain one, and is rebuilt below from what the ad says.
    if (adText) {
      for (let i = dear + 1; i < end; i++) {
        lines[i] = lines[i].replace(/^(\s*)The (.+? (?:role|position)(?: at [^.,]+)?) asks for (.+?), and I have done (?:it|both)\./, (m0, sp, role, needs) =>
          needs.split(/,\s*|\s+and\s+/).every((x) => inAd(x.trim())) ? m0 : sp + 'I am applying for the ' + role.replace(/^the /i, '') + '.');
      }
      text = lines.join('\n');
    }
    if (lines.slice(dear + 1, end).some((l) => /You need someone strong in |^The .+? (?:role|position)(?: at [^.]+)? asks for /.test(l.trim()))) return text;
    const T = root.KeywordTaxonomy;
    const soft = (term) => SOFT_SKILL.test(term) || SOFT_SKILL_ITEM.test(term)
      || (T && typeof T.categoryOf === 'function' && (() => { try { return /soft skills/i.test(T.categoryOf(term) || ''); } catch (e) { return false; } })())
      || /^(?:leadership|communication|collaboration|decision making|problem solving|innovation|delivery|english|ownership|judgment|tradeoffs|trade-offs|saas|ai|policy)$/i.test(term);
    // Named in the line, or implied only where the implication is exact
    // (Terraform is infrastructure as code). "Escalation management" was
    // read into an anti-money-laundering result (6 Nov).
    const SAFE_IMPLIED = /^(?:infrastructure as code|incident response|ci\/cd|observability|monitoring|machine learning|data engineering|cloud infrastructure|microservices|testing|mlops|security)$/i;
    // "pre-sales" is not "sales" (12 Nov): a hyphen joins, it does not part.
    const shows = (sent, term) => new RegExp('(?:^|[^\\w-])' + esc(term) + '(?![\\w-])', 'i').test(sent)
      || (SAFE_IMPLIED.test(term) && T && typeof T.impliedIn === 'function' && (() => { try { return T.impliedIn(sent, term); } catch (e) { return false; } })());
    // A tool keeps its capital ("Python"); a common word does not ("automation").
    const phrase = (term, sent) => (new RegExp('(?:^|[^\\w])' + esc(term) + '(?![\\w])').test(sent || '') && !/^[A-Z][a-z]+(?: (?:and|as|of|for|[A-Z][a-z]+))+$/.test(term)
      ? term : (/^[A-Z][a-z]+(?:\s|$)/.test(term) && !/[A-Z].*[A-Z]/.test(term.slice(1).replace(/ (?:and|as|of|for) /g, ' ')) || /^[A-Z][a-z]+(?: (?:and|as|of|for|[A-Z][a-z]+))+$/.test(term) ? term.toLowerCase() : term));
    // Every proof line and every need it shows; the posting's main needs
    // first, a bare programming language only after them.
    const LANGUAGE = /^(?:python|java|javascript|typescript|go|golang|c\+\+|c#|rust|ruby|php|scala|kotlin|swift|r|sql|bash|powershell)$/i;
    const titleWords = titleWordsOf(o.jobTitle);
    const ofTheTitle = (x) => titleWords.some((w) => new RegExp('(?:^|[^a-z])' + esc(w), 'i').test(x));
    const pairs = [];
    const split = {};
    for (let i = dear + 1; i < end; i++) {
      if (!lines[i].trim()) continue;
      split[i] = sentencesOf(lines[i]);
      split[i].forEach((sent, k) => {
        const t = sent.trim();
        if (!/^(?:At [A-Z][\w&.' -]{1,40},\s+I|I also)\s/.test(t)) return;
        // The role's needs before single tools, tools before a bare language.
        const tool = (x) => /^[A-Z][\w.+#-]*$/.test(x) && new RegExp('(?:^|[^\\w])' + esc(x) + '(?![\\w])').test(t);
        // What the job's own title names comes first: an IT Security
        // Analyst letter opened "asks for testing and GitHub" (25 Nov).
        // "asks for security, and I have done it" (Paddle, 3 Dec): a word
        // of the job's own title is not a need worth naming.
        asked.forEach((x, rank) => { if (!soft(x) && !(/^\S+$/.test(x) && titleWords.indexOf(x.toLowerCase()) !== -1) && shows(t, x)) pairs.push({ i, k, term: x, rank: rank + (LANGUAGE.test(x) ? 1000 : tool(x) ? 500 : 0) - (ofTheTitle(x) ? 2000 : 0) }); });
      });
    }
    pairs.sort((a, b) => a.rank - b.rank);
    const usedTerm = new Set(), usedSent = new Set(), picked = [];
    for (const p of pairs) {
      if (picked.length >= 2) break;
      const key = p.i + ':' + p.k;
      if (usedSent.has(key) || usedTerm.has(p.term.toLowerCase())) continue;
      usedSent.add(key); usedTerm.add(p.term.toLowerCase()); picked.push(p);
    }
    if (!picked.length) return text;
    // A letter still opening "I am applying for the X role at Y." opens
    // with what the role asks for instead, and the proof lines follow.
    const firstAt = Object.keys(split).map(Number).sort((a, b) => a - b)[0];
    const open = firstAt !== undefined ? /^I am (?:applying|writing to apply) for (the .+? (?:role|position))(?: at ([^.,]+))?(?:,[^.]*)?\.$/i.exec((split[firstAt][0] || '').trim()) : null;
    if (open) {
      const needs = picked.map((p) => phrase(p.term, split[p.i][p.k]));
      const at = open[2] ? ' at ' + open[2].trim() : '';
      const what = needs.length === 1 ? needs[0] : needs.slice(0, -1).join(', ') + ' and ' + needs[needs.length - 1];
      split[firstAt][0] = split[firstAt][0].replace(open[0], 'The ' + open[1].replace(/^the /i, '') + at + ' asks for ' + what + (needs.length > 1 ? ', and I have done both.' : ', and I have done it.'));
      lines[firstAt] = split[firstAt].join(' ');
      return lines.join('\n');
    }
    for (const p of picked) {
      const t = split[p.i][p.k].trim();
      // Mid-paragraph, the need starts a paragraph of its own: "...Presto
      // pipeline. You need someone strong in Airflow. I also scheduled..."
      // read as an interruption (9 Nov).
      // There, "I also" has nothing before it, so it names the employer
      // the paragraph was about.
      let proofLine = t;
      if (p.k > 0 && /^I also\s/.test(t)) {
        const emp = /^(At [A-Z][\w&.' -]{1,40}),\s/.exec((split[p.i][0] || '').trim());
        proofLine = (emp ? emp[1] + ', I ' : 'I ') + t.replace(/^I also\s+/, '');
      }
      split[p.i][p.k] = split[p.i][p.k].replace(t, (p.k > 0 ? '\n\n' : '') + 'You need someone strong in ' + phrase(p.term, t) + '. ' + proofLine);
    }
    for (const i of new Set(picked.map((p) => p.i))) lines[i] = split[i].join(' ').replace(/ \n\n/g, '\n\n');
    return lines.join('\n');
  }

  // ── THE POSTING'S KEYWORDS AT WORK, NOT JUST LISTED (8 Nov) ────────────
  // Three rules from Max's tailoring brief, applied after everything else
  // so nothing undoes them:
  //   1. A MUST keyword the Skills section lists and your own work shows
  //      also appears inside a work bullet: the bullet that tells that same
  //      story in your profile gets the posting's word in its tool list
  //      ("...pipeline run (Terraform)."), never a ", using X." tail.
  //      Never a bullet whose story does not have it.
  //   2. No keyword more than three times. Extra mentions come out of tool
  //      lists in brackets and repeated skills rows, never out of a
  //      sentence, and the summary or skills mention and one bullet
  //      mention always stay.
  //   3. Projects that show what the posting asks for come first.
  const HEAD_LINE = /^[A-Z][A-Z &/]{3,}$/;
  const EXP_HEAD = /^(?:PROFESSIONAL EXPERIENCE|EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i;
  const PROJ_HEAD = /^(?:SELECTED PROJECTS|PROJECTS|KEY PROJECTS|TECHNICAL PROJECTS)$/i;
  const termRe = (term, flags) => new RegExp('(?:^|[^\\w+#/.-])' + esc(term) + '(?![\\w+#-])', (flags || '') + (term.length <= 2 ? '' : 'i'));
  // The story words of a sentence: the lower-case ones, so two lists of
  // the same tools do not read as the same piece of work.
  const wordsOf = (s) => new Set((String(s || '').match(/(?:^|[^\w])([a-z][a-z-]{3,})/g) || []).map((w) => w.replace(/^[^a-z]+/, '')));
  // A tool or technology: a capital, a digit or a symbol, three words at
  // most, and not a soft skill or a credential.
  const TOOL_LIKE = (t) => /[A-Z0-9+#/.]/.test(t) && t.split(/\s+/).length <= 3 && !SOFT_SKILL_ITEM.test(t) && !CREDENTIAL.test(t);

  // ── THE SKILLS YOUR CAREER FOCUS NEEDS COME FIRST (12 Nov) ──────────
  // A CV that spans data, architecture, product and engineering is easier
  // to place when it leads with one track. With Settings > Career focus
  // set ("Machine Learning Engineer"), the skills line for that track is
  // the first one under the heading. Nothing is added or removed.
  const FOCUS_ROWS = [
    [/\b(?:machine learning|ml|ai|data scien|nlp|llm)\b/i, /^(?:data\s*&\s*ml|machine learning|ai|ml|data science)/i],
    [/\bdata (?:engineer|analyst|platform)|\banalytics\b/i, /^(?:data|analytics)/i],
    [/\b(?:architect|cloud|devops|platform|sre|infrastructure|reliability)\b/i, /^(?:cloud|devops|infrastructure|platform)/i],
    [/\b(?:product manager|product owner|product lead)\b/i, /^(?:product|professional)/i],
    [/\b(?:software|backend|back-end|full[\s-]?stack|frontend|front-end|developer)\b/i, /^(?:programming|languages & frameworks|frameworks)/i],
  ];
  function skillsForTheFocus(lines, focus, changes) {
    const f = String(focus || '').trim();
    if (!f) return lines;
    const pair = FOCUS_ROWS.find(([want]) => want.test(f));
    if (!pair) return lines;
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return lines;
    let first = -1, row = -1;
    for (let i = at + 1; i < lines.length && !SECTION_HEAD.test(lines[i].trim()); i++) {
      const m = /^\s*([A-Z][\w &/+-]{1,30}):/.exec(lines[i]);
      if (!m) continue;
      if (first === -1) first = i;
      if (row === -1 && pair[1].test(m[1].trim()) && !/^languages?$/i.test(m[1].trim())) row = i;
    }
    if (row === -1 || row === first) return lines;
    const out = lines.slice();
    const [moved] = out.splice(row, 1);
    out.splice(first, 0, moved);
    if (changes) changes.push('skills led by your career focus');
    return out;
  }

  // ── EDUCATION SHOWS THE GRADUATION YEAR (12 Nov) ────────────────────
  // "University of Derby  August 2016 - July 2020" beside "Citigroup
  // August 2017 - March 2021" reads as full-time study and a full-time
  // job at once, and a recruiter stops to work it out. The graduation
  // year is what an ATS reads as the education date and all a recruiter
  // needs: "University of Derby  2020". A course still running keeps its
  // range ("2024 - Present"). Nothing is invented or moved; the start
  // date is simply not shown.
  const MONTH_WORD = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const EDU_RANGE = new RegExp('(?:' + MONTH_WORD + '\\s+)?((?:19|20)\\d{2})\\s*(?:-|–|—|to)\\s*(?:' + MONTH_WORD + '\\s+)?((?:19|20)\\d{2})\\b', 'i');
  function educationYearOnly(lines, changes) {
    const at = lines.findIndex((l) => /^\s*(?:EDUCATION|EDUCATION AND QUALIFICATIONS|ACADEMIC BACKGROUND|ACADEMIC QUALIFICATIONS)\s*$/i.test(l));
    if (at === -1) return lines;
    const out = lines.slice();
    let n = 0;
    for (let i = at + 1; i < out.length && !SECTION_HEAD.test(out[i].trim()); i++) {
      const next = out[i].replace(EDU_RANGE, (m0, a, b) => b);
      if (next !== out[i]) { out[i] = next; n++; }
    }
    if (n) changes.push('education: graduation year only');
    return n ? out : lines;
  }

  // ── EARLIER AND SHORTER ROLES SAY LESS (12 Nov) ─────────────────────
  // Six bullets for a five-month role and five for a job that ended five
  // years ago take the page from the work a hiring manager reads first.
  // The latest role keeps all its bullets; the others keep four; a role
  // that ended more than five years ago, or lasted under a year, keeps
  // three. The bullets that go are the last ones, never the only bullet
  // naming something the posting asks for, and no role goes below two.
  const ROLE_DATES = new RegExp('(?:(' + MONTH_WORD + ')\\s+)?((?:19|20)\\d{2})\\s*(?:-|–|—|to)\\s*(?:(?:(' + MONTH_WORD + ')\\s+)?((?:19|20)\\d{2})|(present|current|now))', 'i');
  const MONTH_INDEX = (w) => (w ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(w.slice(0, 3).toLowerCase()) : -1);
  function olderRolesCondensed(lines, asked, changes, today) {
    const now = today instanceof Date ? today : new Date();
    const nowM = now.getFullYear() * 12 + now.getMonth();
    const kind = sectionOf(lines);
    // A role starts at a line in the experience section carrying a date
    // range; its bullets are the bullet lines up to the next such line.
    const roles = [];
    for (let i = 0; i < lines.length; i++) {
      if (kind[i] !== 'exp' || BULLET.test(lines[i])) continue;
      const m = ROLE_DATES.exec(lines[i]);
      if (!m) continue;
      const sm = MONTH_INDEX(m[1]), em = MONTH_INDEX(m[3]);
      const start = Number(m[2]) * 12 + (sm === -1 ? 0 : sm);
      const end = m[5] ? nowM : Number(m[4]) * 12 + (em === -1 ? 11 : em);
      roles.push({ at: i, start, end, bullets: [] });
    }
    if (roles.length < 2) return lines;
    for (let r = 0; r < roles.length; r++) {
      const stop = r + 1 < roles.length ? roles[r + 1].at : lines.length;
      for (let i = roles[r].at + 1; i < stop; i++) if (kind[i] === 'exp' && BULLET.test(lines[i])) roles[r].bullets.push(i);
    }
    const terms = (asked || []).map((x) => String(x || '').trim()).filter((x) => x.length > 1);
    const carries = (l, t) => new RegExp('(?:^|[^\\w])' + esc(t) + '(?![\\w])', 'i').test(l);
    const score = (l) => terms.reduce((n, t) => n + (carries(l, t) ? 1 : 0), 0);
    const latest = roles.reduce((a, b) => (b.end > a.end || (b.end === a.end && b.start > a.start) ? b : a));
    const drop = new Set();
    for (const role of roles) {
      if (role === latest) continue;
      const limit = (nowM - role.end > 60 || role.end - role.start < 12) ? 3 : 4;
      let extra = role.bullets.length - Math.max(2, limit);
      // Least related to the posting first ("technical lead on five
      // pre-sales bids" stays for a sales role), the later bullet on a tie.
      const order = role.bullets.map((i, k) => ({ i, k, s: score(lines[i]) })).sort((a, b) => a.s - b.s || b.k - a.k);
      for (const { i } of order) {
        if (extra <= 0) break;
        const text = lines[i];
        // The only bullet on the page naming a posting requirement stays.
        const sole = terms.some((t) => carries(text, t) && !lines.some((l, j) => j !== i && !drop.has(j) && kind[j] === 'exp' && carries(l, t)));
        if (sole) continue;
        drop.add(i); extra--;
      }
    }
    if (!drop.size) return lines;
    changes.push('earlier roles condensed');
    return lines.filter((l, i) => !drop.has(i));
  }

  function sectionOf(lines) {
    const kind = [];
    let cur = 'header';
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (EXP_HEAD.test(t)) { cur = 'exp'; kind.push('head'); continue; }
      if (PROJ_HEAD.test(t)) { cur = 'proj'; kind.push('head'); continue; }
      if (SKILLS_HEAD.test(t.toUpperCase())) { cur = 'skills'; kind.push('head'); continue; }
      if (/^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|CAREER SUMMARY)$/i.test(t)) { cur = 'summary'; kind.push('head'); continue; }
      if (HEAD_LINE.test(t)) { cur = 'other'; kind.push('head'); continue; }
      kind.push(cur);
    }
    return kind;
  }

  function mustAtWork(lines, must, profileText, changes) {
    const terms = (must || []).map((x) => String(x || '').trim()).filter((t) => t && TOOL_LIKE(t));
    if (!terms.length || !profileText) return lines;
    const out = lines.slice();
    const kind = sectionOf(out);
    const bullets = out.map((l, i) => (kind[i] === 'exp' && BULLET.test(l) ? i : -1)).filter((i) => i >= 0);
    if (!bullets.length) return lines;
    // Your own sentences, from the profile, that name each term.
    const sentences = String(profileText).replace(/\\n/g, '\n').split(/(?<=[.!?])\s+|\n|","|"\s*,\s*"|\["|"\]/).map((x) => x.trim()).filter((x) => x.length > 25);
    const touched = new Set();
    let added = 0;
    for (const term of terms) {
      if (added >= 6) break;
      const re = termRe(term);
      if (bullets.some((i) => re.test(out[i]))) continue;
      // A sentence about work, not a skills list: five words or more in
      // lower case.
      const own = sentences.filter((x) => re.test(x) && (x.match(/(?:^|\s)[a-z][a-z-]+/g) || []).length >= 5);
      if (!own.length) continue;
      let best = -1, bestScore = 0;
      for (const i of bullets) {
        if (touched.has(i)) continue;
        const b = wordsOf(out[i]);
        for (const sent of own) {
          const w = wordsOf(sent.replace(re, ' '));
          let shared = 0;
          for (const x of w) if (b.has(x)) shared++;
          const score = shared / Math.max(4, Math.min(w.size, b.size));
          if (score > bestScore) { bestScore = score; best = i; }
        }
      }
      if (best === -1 || bestScore < 0.3) continue;
      const m = BULLET.exec(out[best]);
      let body = m[2];
      const list = /\(([^()]{2,80})\)(\.?)\s*$/.exec(body);
      const listItems = list ? list[1].split(/\s*,\s*|\s+and\s+/).filter(Boolean) : [];
      if (list && listItems.every((x) => /[A-Za-z]/.test(x) && TOOL_LIKE(x.trim()))) {
        body = body.slice(0, list.index) + '(' + list[1].replace(/\s+and\s+/, ', ') + ', ' + term + ')' + list[2];
      } else if (/\(|\b(?:using|with)\b/i.test(body)) {
        continue;
      } else {
        // Never a ", using X." tail: the bullet gets a tool list in
        // brackets, the way the CV lists tools.
        body = body.replace(/\s*\.?\s*$/, '') + ' (' + term + ').';
      }
      out[best] = m[1] + body;
      touched.add(best);
      added++;
    }
    if (added) changes.push('must keyword in a bullet');
    return added ? out : lines;
  }

  function noMoreThanThree(lines, asked, changes) {
    const out = lines.slice();
    const kind = sectionOf(out);
    let cut = 0;
    for (const raw of asked || []) {
      const term = String(raw || '').trim();
      if (term.length < 2) continue;
      const re = termRe(term, 'g');
      const hits = [];
      for (let i = 0; i < out.length; i++) {
        if (kind[i] === 'header' || kind[i] === 'head') continue;
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(out[i]))) hits.push({ i, at: m.index });
      }
      if (hits.length <= 3) continue;
      const firstBullet = hits.find((h) => kind[h.i] === 'exp' && BULLET.test(out[h.i]));
      const firstListed = hits.find((h) => kind[h.i] === 'summary' || kind[h.i] === 'skills');
      let extra = hits.length - 3;
      // Latest first: the top of the CV keeps its mentions.
      for (const h of hits.slice().reverse()) {
        if (extra <= 0) break;
        if (h === firstBullet || h === firstListed) continue;
        const line = out[h.i];
        const one = new RegExp('(?:^|[^\\w+#/.-])' + esc(term) + '(?![\\w+#-])', term.length <= 2 ? '' : 'i');
        let next = line;
        if (kind[h.i] === 'skills') {
          const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(line);
          if (!m) continue;
          const items = m[2].split(/\s*,\s*/);
          const k = items.findIndex((x) => x.trim().toLowerCase() === term.toLowerCase());
          // A skill listed twice: the later row loses it.
          const elsewhere = out.some((l, j) => j < h.i && kind[j] === 'skills' && one.test(l));
          if (k === -1 || !elsewhere) continue;
          items.splice(k, 1);
          next = items.length ? m[1] + items.join(', ') : '';
        } else {
          // Only inside a tool list in brackets.
          let done = false;
          next = line.replace(/\(([^()]*)\)/g, (all, inside) => {
            if (done || !one.test(' ' + inside)) return all;
            const items = inside.split(/\s*,\s*|\s+and\s+/).filter((x) => x.trim().toLowerCase() !== term.toLowerCase());
            if (items.length === inside.split(/\s*,\s*|\s+and\s+/).length) return all;
            done = true;
            return items.length ? '(' + items.join(', ') + ')' : '';
          }).replace(/\s+\./g, '.').replace(/\s{2,}/g, ' ');
        }
        if (next !== line) { out[h.i] = next; extra--; cut++; }
      }
    }
    if (cut) changes.push('keyword repeats capped');
    return cut ? out : lines;
  }

  function projectsForTheJob(lines, asked, changes) {
    const at = lines.findIndex((l) => PROJ_HEAD.test(l.trim()));
    if (at === -1 || !(asked || []).length) return lines;
    let end = at + 1;
    while (end < lines.length && !HEAD_LINE.test(lines[end].trim())) end++;
    const body = lines.slice(at + 1, end);
    // Blocks: a project starts at a plain line after a blank, a bullet or
    // a links line (name, then its tool line, bullets and links).
    const blocks = [];
    let cur = null, prev = 'blank';
    for (const l of body) {
      const t = l.trim();
      const isBlank = !t, isBullet = BULLET.test(l), isLinks = /^(?:Live demo|Code|Demo|Repo|GitHub)\s*:/i.test(t);
      if (!isBlank && !isBullet && !isLinks && (prev === 'blank' || prev === 'bullet' || prev === 'links')) { cur = { lines: [] }; blocks.push(cur); }
      if (cur && !isBlank) cur.lines.push(l);
      prev = isBlank ? 'blank' : isBullet ? 'bullet' : isLinks ? 'links' : 'text';
    }
    if (blocks.length < 2) return lines;
    const lead = body.slice(0, body.findIndex((l) => blocks[0] && l === blocks[0].lines[0]));
    blocks.forEach((b, n) => { b.n = n; b.score = asked.filter((t) => termRe(String(t)).test(b.lines.join(' '))).length; });
    const sorted = blocks.slice().sort((a, b) => b.score - a.score || a.n - b.n);
    if (sorted.every((b, n) => b.n === n)) return lines;
    const blank = body.some((l) => !l.trim());
    const rebuilt = lead.concat(...sorted.map((b, n) => (blank && n ? [''] : []).concat(b.lines)));
    if (body.length && !body[body.length - 1].trim()) rebuilt.push('');
    changes.push('projects ordered for the job');
    return lines.slice(0, at + 1).concat(rebuilt, lines.slice(end));
  }

  // ── ACRONYM AND FULL FORM, ONCE EACH (8 Nov) ─────────────────────────
  // An ATS that searches "RAG" and one that searches "Retrieval-Augmented
  // Generation" should both find you. For a term the posting asks for and
  // the CV already names in one form, the first mention outside brackets
  // gets the other: "Retrieval-Augmented Generation (RAG)". Never for a
  // term the CV does not already name.
  const PAIRS = [
    ['RAG', 'Retrieval-Augmented Generation'], ['LLM', 'Large Language Model'], ['LLMs', 'Large Language Models'],
    ['NLP', 'Natural Language Processing'], ['ML', 'Machine Learning'], ['AI', 'Artificial Intelligence'], ['GenAI', 'Generative AI'],
    ['MLOps', 'Machine Learning Operations'], ['CI/CD', 'Continuous Integration and Continuous Delivery'], ['IaC', 'Infrastructure as Code'],
    ['SRE', 'Site Reliability Engineering'], ['ETL', 'Extract, Transform, Load'], ['ELT', 'Extract, Load, Transform'],
    ['IAM', 'Identity and Access Management'], ['SIEM', 'Security Information and Event Management'], ['SOC', 'Security Operations Centre'],
    ['GRC', 'Governance, Risk and Compliance'], ['DLP', 'Data Loss Prevention'], ['EDR', 'Endpoint Detection and Response'],
    ['MDM', 'Mobile Device Management'], ['SSO', 'Single Sign-On'], ['MFA', 'Multi-Factor Authentication'], ['RBAC', 'Role-Based Access Control'],
    ['PII', 'Personally Identifiable Information'], ['POC', 'Proof of Concept'], ['PoC', 'Proof of Concept'], ['TCO', 'Total Cost of Ownership'],
    ['SLA', 'Service Level Agreement'], ['SLO', 'Service Level Objective'], ['KPI', 'Key Performance Indicator'], ['OKR', 'Objectives and Key Results'],
    ['BI', 'Business Intelligence'], ['CRM', 'Customer Relationship Management'], ['ERP', 'Enterprise Resource Planning'],
    ['SaaS', 'Software as a Service'], ['SDLC', 'Software Development Life Cycle'], ['AWS', 'Amazon Web Services'], ['GCP', 'Google Cloud Platform'],
    ['AML', 'Anti-Money Laundering'], ['KYC', 'Know Your Customer'], ['RFP', 'Request for Proposal'], ['API', 'Application Programming Interface'],
    ['QA', 'Quality Assurance'], ['UX', 'User Experience'], ['TDD', 'Test-Driven Development'], ['DDD', 'Domain-Driven Design'],
  ];
  // Pairs the posting itself writes: "Proof of Concept (POC)", "POC (Proof of Concept)".
  function pairsInPosting(jd) {
    const out = [];
    const t = String(jd || '');
    const initialsFit = (long, short) => {
      const caps = short.replace(/[^A-Za-z]/g, '').replace(/s$/, '').toUpperCase();
      const words = long.split(/[\s-]+/).filter(Boolean);
      const all = words.map((w) => w[0].toUpperCase()).join('');
      const main = words.filter((w) => !/^(?:of|and|for|as|the|a|to|in)$/i.test(w)).map((w) => w[0].toUpperCase()).join('');
      return caps.length >= 2 && (caps === all || caps === main);
    };
    let m;
    const a = /\b([A-Z][A-Za-z]+(?:[\s-](?:of|and|for|as|the|to|in|[A-Z][A-Za-z]+)){1,5})\s*\(([A-Z][A-Za-z0-9/&]{1,8})\)/g;
    while ((m = a.exec(t))) if (initialsFit(m[1], m[2])) out.push([m[2], m[1]]);
    const b = /\b([A-Z][A-Z0-9/&]{1,8}s?)\s*\(([A-Z][A-Za-z]+(?:[\s-](?:of|and|for|as|the|to|in|[A-Z][A-Za-z]+)){1,5})\)/g;
    while ((m = b.exec(t))) if (initialsFit(m[2], m[1])) out.push([m[1], m[2]]);
    return out;
  }
  // Searched in both forms often enough to spell out even when the
  // posting writes only one.
  const BOTH_SEARCHED = new Set(['RAG', 'LLM', 'LLMs', 'NLP', 'MLOps', 'IaC', 'SRE', 'IAM', 'SIEM', 'GRC', 'POC', 'PoC', 'TCO', 'AML', 'KYC', 'DLP', 'EDR']);
  function bothForms(lines, asked, jd) {
    const want = (asked || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
    if (!want.length) return { lines, done: [] };
    const out = lines.slice();
    const kind = sectionOf(out);
    const body = out.filter((l, i) => kind[i] !== 'header').join('\n');
    const pairs = pairsInPosting(jd).concat(PAIRS);
    const seen = new Set();
    const done = [];
    for (const [short, long] of pairs) {
      const key = long.toLowerCase();
      if (seen.has(key)) continue;
      if (done.length >= 5) break;
      if (!want.includes(short.toLowerCase()) && !want.includes(key)) continue;
      // Only where it helps: the posting writes the other form too, it
      // declares the pair, or the term is searched both ways.
      const postingHasLong = new RegExp('(?:^|[^\\w-])' + esc(long) + '(?![\\w-])', 'i').test(String(jd || ''));
      const postingHasShort = new RegExp('(?:^|[^\\w/+#.-])' + esc(short) + '(?![\\w/+#-])').test(String(jd || ''));
      const reShort = new RegExp('(^|[^\\w/+#.-])(' + esc(short) + ')(?![\\w/+#-])');
      const reLong = new RegExp('(^|[^\\w-])(' + esc(long) + ')(?![\\w-])', 'i');
      const hasShort = reShort.test(body), hasLong = reLong.test(body);
      // The ad writes one form and the CV only the other ("Amazon Web
      // Services" against "AWS"): the ATS finds neither, so the CV spells
      // both, "Amazon Web Services (AWS)" (JobAlchemy study, 17 Dec 2026).
      const crossed = (postingHasLong && !postingHasShort && hasShort && !hasLong) || (postingHasShort && !postingHasLong && hasLong && !hasShort);
      if (!(postingHasLong && postingHasShort) && !BOTH_SEARCHED.has(short) && !crossed) continue;
      if (hasShort === hasLong) { if (hasShort) seen.add(key); continue; }
      const re = hasShort ? reShort : reLong;
      // The first mention outside brackets: the summary and bullets before
      // the skills rows.
      const order = out.map((l, i) => i).filter((i) => kind[i] !== 'header' && kind[i] !== 'head')
        .sort((x, y) => {
          const rank = (i) => (kind[i] === 'summary' || kind[i] === 'exp' ? 0 : kind[i] === 'skills' ? 1 : 2);
          return rank(x) - rank(y) || x - y;
        });
      for (const i of order) {
        // In a skills row, the items only, never its label ("AI: ...").
        const from = kind[i] === 'skills' ? Math.max(0, out[i].indexOf(':') + 1) : 0;
        const m = re.exec(out[i].slice(from));
        if (!m) continue;
        const at = from + m.index + m[1].length;
        const before = out[i].slice(0, at);
        if ((before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length) continue;
        if (/^\s*\(/.test(out[i].slice(at + m[2].length))) continue;
        const both = long + ' (' + short + ')';
        out[i] = out[i].slice(0, at) + both + out[i].slice(at + m[2].length);
        seen.add(key);
        done.push(short);
        break;
      }
    }
    return { lines: done.length ? out : lines, done };
  }

  // ── "ANY ONE OF" LISTS (8 Nov) ───────────────────────────────────────
  // "AWS, Azure or GCP" asks for one cloud, not three. The posting's
  // requirements that it lists as alternatives, as groups: a run of two or
  // more of its terms joined by commas or slashes with an "or" (or only
  // slashes, or "and/or"). A list joined by "and" asks for all of them.
  function anyOneOf(jd, terms) {
    const text = String(jd || '').replace(/\s+/g, ' ');
    const list = [...new Set((terms || []).map((x) => String(x || '').trim()).filter((x) => x.length >= 2))]
      .sort((a, b) => b.length - a.length);
    if (!text || list.length < 2) return [];
    // Where each term appears, longest first, never overlapping.
    const hits = [];
    const taken = new Array(text.length).fill(false);
    for (const term of list) {
      const re = new RegExp('(^|[^\\w+#.-])(' + esc(term) + ')(?![\\w+#-])', term.length <= 2 ? 'g' : 'gi');
      let m;
      while ((m = re.exec(text))) {
        const start = m.index + m[1].length, end = start + m[2].length;
        if (taken.slice(start, end).some(Boolean)) continue;
        for (let k = start; k < end; k++) taken[k] = true;
        hits.push({ term, start, end });
      }
    }
    hits.sort((a, b) => a.start - b.start);
    const groups = [];
    let run = hits.length ? [hits[0]] : [], joins = [];
    const close = () => {
      const terms2 = [...new Set(run.map((h) => h.term))];
      const said = joins.map((j) => j.replace(/and\/or/gi, 'or'));
      // "Airflow, Dagster, or similar" (ElevenLabs, 24 Dec 2026): the "or"
      // comes after the last tool, so any one of them is asked.
      const tail = run.length ? text.slice(run[run.length - 1].end, run[run.length - 1].end + 24) : '';
      const orSaid = said.some((j) => /\bor\b/i.test(j)) || /^,?\s*(?:or|and\/or)\s+(?:similar|equivalent|comparable|other|another|alike)\b/i.test(tail);
      const slashOnly = said.every((j) => /^\s*\/\s*$/.test(j));
      // "Kubernetes/Docker" usually means both: slashes alone count only
      // for three or more ("AWS/Azure/GCP").
      const any = !said.some((j) => /\band\b/i.test(j)) && (orSaid || (slashOnly && run.length >= 3));
      if (terms2.length >= 2 && any) groups.push(terms2);
      run = []; joins = [];
    };
    for (let k = 1; k < hits.length; k++) {
      const gap = text.slice(hits[k - 1].end, hits[k].start);
      if (/^\s*(?:,\s*(?:or\s+|and\/or\s+)?|\/\s*|(?:or|and\/or)\s+|,?\s+or\s+|,?\s+and\s+)$/i.test(gap) && gap.length <= 9) {
        run.push(hits[k]); joins.push(gap);
      } else { close(); run = [hits[k]]; }
    }
    if (run.length) close();
    return groups;
  }
  /** The requirements another one in its "any one of" group already meets. */
  function metByAlternative(groups, isMet) {
    const out = new Set();
    for (const g of groups || []) {
      if (!g.some((t) => isMet(t))) continue;
      for (const t of g) if (!isMet(t)) out.add(t.toLowerCase());
    }
    return out;
  }

  /** The three rules above, on the finished CV. { text, changes } */
  function keywordsAtWork(text, opts) {
    const o = opts || {};
    const changes = [];
    let lines = String(text || '').split('\n');
    lines = mustAtWork(lines, o.must, o.profileText, changes);
    lines = noMoreThanThree(lines, o.asked, changes);
    lines = projectsForTheJob(lines, o.asked, changes);
    const forms = bothForms(lines, o.asked, o.jobDescription);
    if (forms.done.length) { lines = forms.lines; changes.push('acronym and full form'); }
    return { text: lines.join('\n'), changes };
  }

  // ── WHERE YOU ARE AND WHEN YOU CAN START, ONCE, IN THE LETTER ─────────
  // A recruiter's first screening questions, answered before they ask:
  // "I am based in Dublin, need no sponsorship to work in Ireland, and can
  // start on one month's notice." Every part only from the profile, the
  // right to work only where the profile says so for the job's country,
  // and nothing when the letter already says any of it.
  const NUM_WORD = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 6: 'six', 8: 'eight', 12: 'twelve' };
  function noticePhrase(raw) {
    const t = String(raw || '').trim().toLowerCase();
    if (!t) return '';
    if (/immediate|asap|now|0 (?:days?|weeks?)/.test(t)) return 'can start immediately';
    const m = /(\d+)\s*(day|week|month)s?/.exec(t);
    if (!m) return '';
    const n = Number(m[1]);
    const unit = m[2] + (n === 1 ? "'s" : "s'");
    return 'can start on ' + (NUM_WORD[n] || n) + ' ' + unit + ' notice';
  }
  // ── THE LETTER, READ LAST (Lumos letter, 25 Nov) ─────────────────────
  // Three faults no earlier pass caught:
  //   "At Citi, 24 analysts were trained in SQL and Power BI." then "I
  //   trained 24 analysts ... in SQL and Power BI": the same fact twice. A
  //   sentence whose words all come again in the next one goes.
  //   "At Meta, I deliver ranking model improvements. I also replaced
  //   Jenkins with GitHub Actions": the Jenkins work was at Accenture. A
  //   sentence that is one of the CV's bullets says the employer the CV
  //   puts it under.
  //   One 180-word paragraph: a paragraph over 90 words is split where a
  //   new employer's story starts, so each reads on its own.
  // The words of a job title that name its field ("IT Security Analyst":
  // security), not its rank or kind.
  const TITLE_GENERIC = /^(?:senior|junior|lead|principal|staff|associate|assistant|head|chief|manager|engineer|engineering|analyst|specialist|consultant|developer|officer|administrator|coordinator|director|executive|intern|internship|contract|remote|hybrid|global|team|with|and|the|for)$/i;
  function titleWordsOf(title) {
    return String(title || '').toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length >= 4 && !TITLE_GENERIC.test(w));
  }
  const LETTER_STOP = new Set(['were', 'been', 'have', 'with', 'that', 'this', 'from', 'their', 'they', 'also']);
  function cvBulletEmployers(cvText) {
    const out = [];
    let employer = '', prevBullet = true;
    for (const raw of String(cvText || '').split('\n')) {
      const t = raw.trim();
      if (!t) continue;
      if (isHeading(t)) { employer = ''; prevBullet = true; continue; }
      const b = BULLET.exec(raw);
      if (b) { if (employer) out.push({ employer, body: b[2] }); prevBullet = true; continue; }
      if (prevBullet) employer = t.split('\t')[0].trim();
      prevBullet = false;
    }
    return out;
  }
  function letterReadsOnce(text, opts) {
    const o = opts || {};
    const lines = String(text || '').split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    let end = lines.findIndex((l, i) => i > dear && SIGNOFF.test(l.trim()));
    if (end === -1) end = lines.length;
    const bullets = cvBulletEmployers(o.cvText);
    const employers = [...new Set(bullets.map((b) => b.employer))];
    const sig = (s) => {
      let x = s;
      for (const e of employers) x = x.replace(new RegExp('\\b' + esc(e) + '\\b', 'g'), ' ');
      return [...SIG_WORDS(x)].filter((w) => !LETTER_STOP.has(w));
    };
    const out = lines.slice();
    let changed = false;
    for (let i = dear + 1; i < end; i++) {
      if (!out[i].trim()) continue;
      let sents = sentencesOf(out[i]);
      // The same fact twice: the first, shorter telling goes.
      // A set-up line with no "I" in it ("At Citi, 24 analysts were
      // trained...", "The analysts struggled with slow data requests.")
      // that the "I ..." sentence after it says again goes; its employer
      // moves to the sentence that stays.
      const FIRST = /(?:^|[\s,])(?:I|my|me)(?=[\s,.'’])/;
      const carry = {};
      sents = sents.filter((s, k) => {
        const a = sig(s);
        if (a.length < 3) return true;
        for (let j = k + 1; j <= k + 2 && j < sents.length; j++) {
          const next = sents[j];
          if (!/^I\s/.test(next) && !/^At [A-Z][^,]{0,40}, I\s/.test(next)) continue;
          const B = new Set(sig(next));
          const share = a.filter((w) => B.has(w)).length / a.length;
          const restated = FIRST.test(s) ? (share === 1 && next.length > s.length) : share >= 0.5;
          if (!restated) continue;
          const at = /^At ([A-Z][\w&.' -]{1,40}),/.exec(s);
          if (at && /^I\s/.test(next) && !carry[j]) carry[j] = at[1];
          changed = true;
          return false;
        }
        return true;
      }).map((s) => s);
      // (indices moved: carry is keyed by the old index, so match by text)
      const carried = Object.keys(carry).map((j) => ({ text: sentencesOf(out[i])[j], at: carry[j] }));
      sents = sents.map((s) => {
        const c = carried.find((x) => x.text === s);
        return c ? 'At ' + c.at + ', I ' + s.replace(/^I\s+/, '') : s;
      });
      // CV shorthand in brackets, "(feature engineering, A/B testing,
      // experimentation)", is not letter prose.
      sents = sents.map((s) => {
        const t = s.replace(/\s*\((?:[\w/+.#-]+(?: [\w/+.#-]+){0,3})(?:,\s*(?:[\w/+.#-]+(?: [\w/+.#-]+){0,3}))+\)(?=[\s,.;]|$)/g, '');
        if (t !== s) changed = true;
        return t;
      });
      // The employer the CV gives the work.
      let lastAt = '';
      sents = sents.map((s) => {
        // "I led the security architecture..." after a Meta sentence was
        // Accenture's work (Terzo letter, 25 Nov): a plain "I <verb>" too.
        const m = /^(?:At ([A-Z][\w&.' -]{1,40}),\s+I|I also|I(?= (?!am\b|would\b|will\b|can\b|have a\b|look\b|bring\b|hope\b|believe\b|want\b)[a-z]+\b))\s+(.+)$/.exec(s);
        if (!m) return s;
        const said = m[1] || lastAt;
        const hit = bullets.find((b) => sameAs(b.body, m[2]));
        if (!hit || hit.employer === said) { lastAt = said; return s; }
        changed = true;
        lastAt = hit.employer;
        return 'At ' + hit.employer + ', I ' + m[2];
      });
      // A long paragraph parts where a new employer's story begins.
      let joined = sents.join(' ');
      if (joined.split(/\s+/).length > 90) {
        const parts = [];
        let cur = [];
        sents.forEach((s, k) => {
          if (k && /^At [A-Z]/.test(s) && cur.length && cur.join(' ').split(/\s+/).length >= 12) { parts.push(cur.join(' ')); cur = []; }
          cur.push(s);
        });
        if (cur.length) parts.push(cur.join(' '));
        if (parts.length > 1) {
          // The story nearest the job's field goes first; an employer's
          // two stories sit together, the second as "I also".
          const tw = titleWordsOf(o.jobTitle);
          const score = (p) => tw.filter((w) => new RegExp('(?:^|[^a-z])' + esc(w), 'i').test(p)).length;
          const empOf = (p) => (/^At ([A-Z][\w&.' -]{1,40}),/.exec(p) || [])[1] || '';
          let ordered = parts.map((p, n) => ({ p, n, s: score(p) })).sort((a, b) => b.s - a.s || a.n - b.n).map((x) => x.p);
          const grouped = [];
          for (const p of ordered) {
            const e = empOf(p);
            const at = e ? grouped.findIndex((g) => empOf(g) === e) : -1;
            if (at === -1) grouped.push(p);
            else grouped[at] += ' ' + p.replace(new RegExp('^At ' + esc(e) + ',\\s+I\\s+'), 'I also ');
          }
          joined = grouped.join('\n\n'); changed = true;
        }
      }
      out[i] = joined;
    }
    if (!changed) return text;
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  // WHERE THE JOB IS, FOR YOU (Hostaway, 26 Dec 2026, live): a job open in
  // twenty countries showed Vienna first, and a Dublin CV said "Relocating to
  // Vienna, Austria". When the ad's own data lists your country, that is it.
  function jobPlaceFor(job, profile) {
    const j = job || {}, p = profile || {};
    const raw = String(j.rawLocation || j.location || '');
    const home = String(p.country || '').trim();
    const all = Array.isArray(j.placeCountries) ? j.placeCountries : [];
    if (home && all.length > 1 && all.some((c) => String(c).trim().toLowerCase() === home.toLowerCase())) {
      return [p.city, home].filter(Boolean).join(', ') + (/\bremote\b/i.test(raw) ? ' - Remote' : '');
    }
    return raw;
  }
  function availabilityLine(letter, opts) {
    const o = opts || {};
    let text = String(letter || '');
    if (!text.trim()) return text;
    const country = String(o.jobCountry || '').trim();
    const countryName = country === 'United States' ? 'the US' : country === 'United Kingdom' ? 'the UK' : country === 'Netherlands' ? 'the Netherlands' : country;
    // authorisedFor answers "are you authorised to work there?". It said
    // Yes to the sponsorship question too (it reads only the country), so
    // the old check "sponsor !== 'Yes'" never let the line in: JumpCloud's
    // UK letter had no right-to-work line at all (24 Dec 2026).
    let authorised = '';
    if (country && typeof o.authorisedFor === 'function') {
      try { authorised = o.authorisedFor('Are you legally authorised to work in ' + country + '?'); } catch (e) {}
    }
    // The right to work in the job's country, not another one: Cohere's UK
    // letter said only "the right to work in Ireland" (24 Dec 2026).
    if (authorised === 'Yes') {
      const re = /([^.!?\n]*\b(?:right to work|authori[sz]ed to work|eligible to work)\s+in\s+)((?:the\s+)?[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*(?:\s*(?:,|and|&)\s*(?:the\s+)?[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*)*)/;
      const m = re.exec(text);
      if (m) {
        const named = m[2].toLowerCase();
        const want = [country.toLowerCase(), countryName.toLowerCase(), country === 'United Kingdom' ? 'uk' : '', country === 'United States' ? 'us' : ''].filter(Boolean);
        if (!want.some((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(named))) {
          let lead = m[1];
          // EU citizenship is not why he can work in the UK or the US.
          const EU = /^(?:Austria|Belgium|Bulgaria|Croatia|Cyprus|Czech Republic|Czechia|Denmark|Estonia|Finland|France|Germany|Greece|Hungary|Ireland|Italy|Latvia|Lithuania|Luxembourg|Malta|Netherlands|Poland|Portugal|Romania|Slovakia|Slovenia|Spain|Sweden|Iceland|Norway|Liechtenstein)$/i;
          if (!EU.test(country)) lead = lead.replace(/\bAs an? (?:EU|European Union|EEA|Irish|French) citizen,\s*/i, '');
          text = text.replace(m[0], lead + countryName);
        }
      }
    }
    if (LETTER_RTW.test(text) || /\bnotice\b|\bstart (?:immediately|date)\b|\bbased in\b|\brelocat/i.test(text)) return text;
    const parts = [];
    const city = String(o.city || '').trim();
    if (city) parts.push('am based in ' + city);
    if (authorised === 'Yes') parts.push('need no sponsorship to work in ' + countryName);
    const notice = noticePhrase(o.notice);
    if (notice) parts.push(notice);
    if (!parts.length || (parts.length === 1 && city)) return text;
    const sentence = 'I ' + (parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + (parts.length > 2 ? ',' : '') + ' and ' + parts[parts.length - 1]) + '.';
    const lines = text.split('\n');
    // Before the closing line when there is one, otherwise at the end of
    // the last paragraph above the sign-off.
    let at = lines.findIndex((l) => l.includes(CLOSE_LINE));
    if (at !== -1) { lines[at] = lines[at].replace(CLOSE_LINE, sentence + ' ' + CLOSE_LINE); return lines.join('\n'); }
    const sign = lines.findIndex((l) => /^(?:Kind regards|Best regards|Regards|Sincerely|Yours (?:sincerely|faithfully)|Thank you|Many thanks|Best)\b,?\s*$/i.test(l.trim()));
    let last = (sign === -1 ? lines.length : sign) - 1;
    while (last >= 0 && !lines[last].trim()) last--;
    if (last < 0 || /^Dear\b/i.test(lines[last].trim())) return text;
    lines[last] = lines[last].replace(/\s*$/, '') + ' ' + sentence;
    return lines.join('\n');
  }

  // ── ONLY WHAT YOUR PROFILE BACKS, AS AI APPLY TAILORS (3 Dec) ─────────
  // The Paddle CV went out listing Okta, SentinelOne, Iru, Island, SOC 2,
  // PCI DSS, "Paddlers", "roleOur" and "doLead" as skills: every term the
  // posting asked for was put back on the skills line, named in the
  // profile or not, so the gauge read 100%. A recruiter asks about the
  // first of them and the application is over. A term stays when the
  // profile names it, the work implies it, it is a soft skill, or every
  // word of a two-word phrase is in the profile ("Cloud Security").
  // Words glued by a page read without its line breaks ("roleOur") and
  // the employer's own words ("Paddlers") never stay.
  const STOP_WORDS = new Set(['and', 'the', 'for', 'with', 'of', 'in', 'on', 'to', 'a', 'an', 'or']);
  function junkTerm(term, company) {
    const t = String(term || '').trim();
    if (!t) return true;
    if (/^[a-z]{2,}[A-Z][a-z]{2,}$/.test(t)) return true;
    const co = cleanEmployerName(company || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (co.length >= 3 && t.toLowerCase().replace(/[^a-z0-9]/g, '').indexOf(co) === 0) return true;
    return false;
  }
  function backedByProfile(term, profileText, company) {
    const raw = String(term || '').trim();
    if (junkTerm(raw, company)) return false;
    const prof = String(profileText || '');
    if (prof.length < 200) return true;
    const T = root.KeywordTaxonomy;
    const forms = [raw, raw.replace(/\s*\([^)]*\)\s*$/, '').trim()];
    const abbr = /\(([^)]{2,12})\)\s*$/.exec(raw);
    if (abbr) forms.push(abbr[1].trim());
    const appears = (x) => {
      if (!x) return false;
      if (T && typeof T.appearsIn === 'function') { try { if (T.appearsIn(prof, x)) return true; } catch (e) {} }
      return new RegExp('(?:^|[^\\w+#])' + esc(x) + '(?![\\w+#])', 'i').test(prof);
    };
    const implied = (x) => { if (T && typeof T.impliedIn === 'function') { try { return !!T.impliedIn(prof, x); } catch (e) {} } return false; };
    for (const f of forms) if (appears(f) || implied(f)) return true;
    const base = forms[1] || raw;
    if (SOFT_SKILL_ITEM.test(base) || SOFT_SKILL.test(base)) return true;
    if (T && typeof T.categoryOf === 'function') { try { if (T.categoryOf(base) === 'Soft Skills') return true; } catch (e) {} }
    const words = base.toLowerCase().split(/[\s/-]+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    if (words.length >= 2 && words.length <= 3 && words.every((w) => new RegExp('(?:^|[^a-z])' + esc(w), 'i').test(prof))) return true;
    return false;
  }
  // THE LAST STEP OF 100% TAILORING (4 Dec 2026): what the posting asks
  // for and the CV still lacks goes on the Skills section, a soft skill on
  // the Professional line, anything else on Core Competencies.
  function topUpSkills(text, terms, opts) {
    const o = opts || {};
    const T = root.KeywordTaxonomy;
    const want = [].concat(terms || []).map((x) => String(x || '').trim())
      .filter((x) => x && !junkTerm(x, o.company) && !CREDENTIAL.test(x));
    if (!want.length) return { text: String(text || ''), added: [] };
    const lines = String(text || '').split('\n');
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return { text: String(text || ''), added: [] };
    let end = at + 1;
    while (end < lines.length && !SECTION_HEAD.test(lines[end].trim())) end++;
    while (end > at + 1 && !lines[end - 1].trim()) end--;
    const soft = (x) => SOFT_SKILL_ITEM.test(x) || SOFT_SKILL.test(x) || /(?:al|ive)$/i.test(x)
      || (T && typeof T.categoryOf === 'function' && (() => { try { return T.categoryOf(x) === 'Soft Skills'; } catch (e) { return false; } })());
    const rowFor = (re) => { for (let i = at + 1; i < end; i++) if (re.test(lines[i]) && !/languages?\s*:/i.test(lines[i])) return i; return -1; };
    const added = [];
    for (const x of want) {
      const label = soft(x) ? 'Professional' : 'Core Competencies';
      let i = rowFor(new RegExp('^\\s*' + label + '\\s*:', 'i'));
      if (i === -1) { lines.splice(end, 0, label + ': ' + x); end++; }
      else lines[i] = lines[i].replace(/\s*$/, '') + (/:\s*$/.test(lines[i]) ? ' ' : ', ') + x;
      added.push(x);
    }
    return { text: lines.join('\n'), added };
  }

  function onlyBackedSkills(text, opts) {
    const o = opts || {};
    const prof = String(o.profileText || '');
    const lines = String(text || '').split('\n');
    const at = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    if (at === -1) return { text: String(text || ''), dropped: [] };
    let end = at + 1;
    while (end < lines.length && !SECTION_HEAD.test(lines[end].trim())) end++;
    const dropped = [];
    const keep = new Set([].concat(o.keep || []).map((k) => String(k).trim().toLowerCase()));
    const out = lines.slice();
    for (let i = at + 1; i < end; i++) {
      const m = /^(\s*[^:]{1,40}:\s*)(.*)$/.exec(out[i]);
      if (!m || /languages?|spoken|citizen/i.test(m[1])) continue;
      const items = m[2].split(/\s*,\s*/).filter(Boolean);
      const kept = items.filter((x) => {
        const bare = x.trim().replace(/\s*\([^)]*\)\s*$/, '').toLowerCase();
        // "Endpoint Detection and Response (EDR)" is the EDR the posting asked for.
        const abbr = /\(([^)]{2,12})\)\s*$/.exec(x.trim());
        const askedFor = keep.has(x.trim().toLowerCase()) || keep.has(bare) || (abbr && keep.has(abbr[1].trim().toLowerCase()));
        const ok = prof.length < 200 || askedFor ? !junkTerm(x, o.company) : backedByProfile(x, prof, o.company);
        if (!ok) dropped.push(x.trim());
        return ok;
      });
      out[i] = kept.length ? m[1] + kept.join(', ') : '';
    }
    if (!dropped.length) return { text: String(text || ''), dropped };
    return { text: out.filter((l, i) => !(i > at && i < end && l === '' && lines[i] !== '')).join('\n'), dropped };
  }

  // ── THE BULLETS THAT ANSWER THE AD COME FIRST (3 Dec) ─────────────────
  // AI Apply keeps every bullet and puts the ones the job asks about at
  // the top of each role. The Paddle CV led Meta with ads serving and
  // left the on-call and incident response bullet fifth, and Accenture's
  // ISO 27001 security architecture sat under three delivery bullets.
  // Within each role, bullets are ranked by the posting's terms they
  // show (the earlier a term in the posting's list, the more it weighs),
  // then by the ad's own words; ties keep your order.
  function bulletsForTheJob(text, opts) {
    const o = opts || {};
    const asked = (o.asked || []).map((x) => String(x || '').trim()).filter((x) => x.length > 1);
    const ad = String(o.jobDescription || '').toLowerCase();
    if (!asked.length && !ad) return { text: String(text || ''), moved: 0 };
    const T = root.KeywordTaxonomy;
    const shows = (b, term) => {
      if (T && typeof T.appearsIn === 'function') { try { if (T.appearsIn(b, term)) return true; } catch (e) {} }
      return new RegExp('(?:^|[^\\w+#])' + esc(term) + '(?![\\w+#])', 'i').test(b);
    };
    const titleWords = String(o.jobTitle || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && !/^(?:staff|senior|junior|principal|lead|engineer|manager|head|director|intern|associate|specialist|analyst|developer)$/.test(w));
    const adWords = new Set((ad.match(/[a-z][a-z0-9+#-]{3,}/g) || []).filter((w) => !/^(?:with|that|this|your|will|have|from|they|their|what|which|about|into|across|more|most|other|team|work|role|skills|experience|including)$/.test(w)));
    const score = (b) => {
      let s = 0;
      // A soft or one-word generic term ("Delivery", "Leadership") says
      // little about the job; the words of its title say most.
      asked.forEach((term, k) => {
        if (!shows(b, term)) return;
        const weak = SOFT_SKILL_ITEM.test(term) || SOFT_SKILL.test(term) || /^(?:ai|delivery|leadership|collaboration|automation|audit|monitoring|continuous improvement|escalation management)$/i.test(term);
        s += weak ? 3 : 10 + Math.max(0, 10 - k) / 2;
      });
      for (const w of titleWords) if (new RegExp('(?:^|[^a-z])' + esc(w), 'i').test(b)) s += 12;
      const ws = new Set((b.toLowerCase().match(/[a-z][a-z0-9+#-]{3,}/g) || []));
      for (const w of ws) if (adWords.has(w)) s += 1;
      return s;
    };
    const lines = String(text || '').split('\n');
    let moved = 0;
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 2 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const rows = idx.map((i, k) => ({ line: lines[i], k, s: score(BULLET.exec(lines[i])[2]) }));
      const sorted = rows.slice().sort((a, b) => b.s - a.s || a.k - b.k);
      sorted.forEach((row, k) => { if (row.k !== k) moved++; lines[idx[k]] = row.line; });
    }
    return { text: lines.join('\n'), moved };
  }

  // ── A REWRITE NEVER LOSES A FACT (3 Dec) ──────────────────────────────
  // "Hold primary on-call responsibility for two critical services, wrote
  // the incident response documentation the team uses, and led the
  // review..." came back as "Improved incident response capability by
  // documenting processes and leading reviews": the on-call duty and the
  // two critical services, the strongest proof for a security role, were
  // gone. A bullet that is a rewrite of one of yours (most of its words
  // are yours) and drops a figure or a count your bullet had goes back
  // to your wording.
  const COUNT_WORD = /\b(?:\d[\d,.]*%?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|hundreds?|thousands?|millions?|billions?|primary|on-call)\b/gi;
  function keepYourFacts(text, ownBullets) {
    const own = (ownBullets || []).map((b) => String(b || '').trim()).filter((b) => b.length > 30);
    if (!own.length) return { text: String(text || ''), restored: 0 };
    const words = (t) => new Set((String(t).toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !/^(?:with|that|this|from|into|over|their|which|were|have|across|team)$/.test(w)).map((w) => w.slice(0, 5)));
    const ownW = own.map(words);
    const lines = String(text || '').split('\n');
    const used = new Set(lines.map((l) => { const m = BULLET.exec(l); return m ? m[2].trim() : ''; }).filter(Boolean));
    let restored = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = BULLET.exec(lines[i]);
      if (!m) continue;
      const body = m[2].trim();
      if (own.indexOf(body) !== -1) continue;
      const bw = words(body);
      let best = -1, bestScore = 0;
      ownW.forEach((ow, k) => {
        let n = 0; for (const w of bw) if (ow.has(w)) n++;
        const sc = n / Math.max(1, Math.min(bw.size, ow.size));
        if (sc > bestScore) { bestScore = sc; best = k; }
      });
      if (best === -1 || bestScore < 0.5 || used.has(own[best])) continue;
      const had = (own[best].match(COUNT_WORD) || []).map((x) => x.toLowerCase());
      const has = new Set((body.match(COUNT_WORD) || []).map((x) => x.toLowerCase()));
      if (!had.some((x) => !has.has(x))) continue;
      lines[i] = m[1] + dropTrailingTags(own[best]);
      used.add(own[best]);
      restored++;
    }
    return { text: lines.join('\n'), restored };
  }

  /** Every bullet, at the very end: no bracketed tag run left on its tail. */
  function noTagTails(text) {
    return String(text || '').split('\n').map((l) => {
      const m = BULLET.exec(l);
      if (!m) return l;
      // "(automation)" dropped mid-sentence by a keyword top-up goes too.
      const body = dropTrailingTags(m[2]).replace(/\s\((?:automation|monitoring|security|delivery|leadership|collaboration|audit)\)(?=\s)/gi, '');
      return m[1] + body;
    }).join('\n');
  }

  // ── THE LAST WORD ON FACTS (Elastic, 13 Dec 2026) ──────────────────
  // Read after every other pass, AI Apply's included, because each of
  // these reached a finished CV or letter through a different one:
  //   "Ukrainian" on the Skills languages line, taken from a sanctions
  //   clause ("the Ukrainian territories annexed by Russia") - a language
  //   the candidate does not speak;
  //   a second "Languages:" line inside Skills ("Fluent") beside the
  //   LANGUAGES section ("Native");
  //   "I also rebuilded the PySpark and Presto pipeline" in the letter;
  //   Team Building, Strategic Planning and Mentoring listed as skills;
  //   the title line saying "Platform observability & Analytics".
  const SPOKEN_NAMES = /\b(?:English|Irish|Gaelic|French|Spanish|German|Italian|Portuguese|Dutch|Flemish|Polish|Czech|Slovak|Swedish|Danish|Norwegian|Finnish|Greek|Turkish|Arabic|Hebrew|Russian|Ukrainian|Belarusian|Romanian|Hungarian|Bulgarian|Croatian|Serbian|Mandarin|Cantonese|Chinese|Japanese|Korean|Hindi|Urdu|Bengali|Punjabi|Tamil|Malay|Indonesian|Vietnamese|Thai|Tagalog|Swahili|Persian|Farsi|Yoruba|Igbo|Hausa|Catalan|Welsh)\b/gi;
  const WRONG_PAST = { rebuilded: 'rebuilt', builded: 'built', runned: 'ran', leaded: 'led', writed: 'wrote', rewrited: 'rewrote', drived: 'drove',
    maked: 'made', taked: 'took', bringed: 'brought', teached: 'taught', holded: 'held', keeped: 'kept', sended: 'sent', spended: 'spent',
    winned: 'won', growed: 'grew', finded: 'found', gived: 'gave', choosed: 'chose', overseed: 'oversaw', cutted: 'cut', setted: 'set',
    meeted: 'met', selled: 'sold', buyed: 'bought', speaked: 'spoke', thinked: 'thought', undertaked: 'undertook', putted: 'put' };
  const LAST_SOFT_SKILL = /^(?:technical leadership|leadership|team building|team leadership|strategic planning|strategic thinking|mentoring|mentorship|coaching|communication(?: skills)?|written and verbal communication|teamwork|collaboration|cross[- ]functional collaboration|problem[- ]solving|critical thinking|time management|people management|adaptability|attention to detail|interpersonal skills|presentation skills|incident review|ownership|initiative)$/i;
  // Words that name no tool (Elastic, 13 Dec 2026: "Roadmap", "API" and
  // "Frontend" beside React, GraphQL and FastAPI).
  const API_KIND = /^(?:graphql|rest(?:ful)?(?: apis?)?|fastapi|grpc|openapi|soap|rest apis?|api design|api development)$/i;
  const LAYER_TOOLS = {
    frontend: /^(?:react|angular|vue(?:\.js)?|svelte|next\.js|typescript|javascript|html|css|tailwind(?: css)?|redux)$/i,
    backend: /^(?:node\.js|java|python|go|golang|c\+\+|c#|\.net|ruby|rails|django|flask|fastapi|spring(?: boot)?|kotlin|scala|rust|php)$/i,
  };
  function bareWord(item, all, jobTitle) {
    const w = item.trim().toLowerCase();
    if (/^(?:roadmaps?|roadmapping)$/.test(w)) return /\bproduct|program(?:me)?|project manager|\bowner\b/i.test(jobTitle || '') ? '' : 'roadmap';
    if (/^apis?$/.test(w)) return all.some((x) => API_KIND.test(x.trim())) ? 'api' : '';
    const layer = /^(?:front[- ]?end)$/.test(w) ? 'frontend' : /^(?:back[- ]?end)$/.test(w) ? 'backend' : '';
    if (layer) return all.some((x) => LAYER_TOOLS[layer].test(x.trim())) ? layer : '';
    return '';
  }
  // "Drove data pipelines by rebuilding the PySpark and Presto pipeline":
  // the keyword in front repeats what the bullet says, so the bullet goes
  // back to its own verb.
  const ING_BACK = { rebuild: 'Rebuilt', build: 'Built', rewrit: 'Rewrote', writ: 'Wrote', lead: 'Led', run: 'Ran', cutt: 'Cut', sett: 'Set', hold: 'Held', mak: 'Made', tak: 'Took', driv: 'Drove', bring: 'Brought', teach: 'Taught', keep: 'Kept', grow: 'Grew', runn: 'Ran', begin: 'Began', beginn: 'Began', win: 'Won', winn: 'Won', sell: 'Sold', overse: 'Oversaw', undertak: 'Undertook', giv: 'Gave', choos: 'Chose' };
  function ingToPast(g) {
    const b = g.toLowerCase().replace(/ing$/, '');
    const p = ING_BACK[b] || (b + 'ed');
    return p.charAt(0).toUpperCase() + p.slice(1);
  }
  function unrepeatWeave(body) {
    const m = /^(Drove|Strengthened|Advanced|Led|Drive|Strengthen|Advance|Lead)\s+([^,.;]{2,80}?)\s+by\s+([a-z]+ing)\b(.*)$/.exec(body);
    if (!m) return body;
    const [, , term, ger, rest] = m;
    const stems = (String(term).toLowerCase().split(/[\s/&,-]+/).filter((w) => w.length > 3 && !/^(?:data|code|with|and|from)$/.test(w))
      .map((w) => w.replace(/(?:ations?|ing|ies|es|s)$/, '')).filter((w) => w.length >= 4));
    if (!stems.some((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-z]*', 'i').test(ger + rest))) return body;
    const cut = rest.search(/,\s|;\s|\.\s/);
    const head = cut < 0 ? rest : rest.slice(0, cut), tail = cut < 0 ? '' : rest.slice(cut);
    return ingToPast(ger) + head.replace(/\band ([a-z]+ing)\b/, (m0, g2) => 'and ' + ingToPast(g2).toLowerCase()) + tail;
  }
  function fixWrongPast(text) {
    return String(text || '').replace(/\b[A-Za-z]+ed\b/g, (w) => {
      const f = WRONG_PAST[w.toLowerCase()];
      if (!f) return w;
      return /^[A-Z]/.test(w) ? f.charAt(0).toUpperCase() + f.slice(1) : f;
    });
  }
  function lastWordFacts(cv, letter, opts) {
    const o = opts || {};
    const notes = [];
    const known = new Set((String(o.languages || '').match(SPOKEN_NAMES) || []).map((x) => x.toLowerCase()));
    const lines = fixWrongPast(cv).split('\n');
    const HEAD = /^[A-Z][A-Z &/-]{3,}$/;
    const hasLangSection = lines.some((l) => /^\s*(?:SPOKEN\s+)?LANGUAGES?\s*$/.test(l));
    // Spoken languages the candidate has: the profile and the CV's own
    // LANGUAGES section. Without either there is nothing to judge by.
    if (!known.size && hasLangSection) {
      let inL = false;
      for (const l of lines) {
        const t = l.trim();
        if (HEAD.test(t)) { inL = /^(?:SPOKEN\s+)?LANGUAGES?$/.test(t); continue; }
        if (inL) for (const x of (t.match(SPOKEN_NAMES) || [])) known.add(x.toLowerCase());
      }
    }
    const spokenUnknown = (item) => {
      const names = String(item).match(SPOKEN_NAMES);
      return !!names && known.size > 0 && names.every((n) => !known.has(n.toLowerCase()))
        && String(item).replace(SPOKEN_NAMES, '').replace(/[()\s,-]|native|fluent|advanced|intermediate|basic|professional|working|proficiency|business|level|conversational|c[12]|b[12]|a[12]/gi, '') === '';
    };
    let section = '';
    const out = [];
    const title = String(o.jobTitle || '');
    const adText = String(o.posting || o.jobDescription || '').toLowerCase();
    const adNames = (t) => {
      const w = String(t || '').toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[- ]?');
      return !!adText && new RegExp('(?:^|[^a-z])' + w + '(?:$|[^a-z])').test(adText);
    };
    let seenName = false, titleDone = !title;
    for (const l of lines) {
      const t = l.trim();
      if (!t) { out.push(l); continue; }
      // The title line under the name keeps the posting's own capitals.
      if (!seenName) { seenName = true; out.push(l); continue; }
      if (!titleDone) {
        titleDone = true;
        const words = new Map(title.split(/[\s–—-]+/).filter(Boolean).map((w) => [w.toLowerCase(), w]));
        const fixed = l.replace(/[A-Za-z][\w&]*/g, (w) => (words.has(w.toLowerCase()) && words.get(w.toLowerCase()) !== w ? words.get(w.toLowerCase()) : w));
        if (fixed !== l) notes.push('title line capitals');
        out.push(fixed);
        continue;
      }
      if (HEAD.test(t)) { section = t; out.push(l); continue; }
      if (/EXPERIENCE|EMPLOYMENT|WORK HISTORY/.test(section)) {
        const bm = /^(\s*(?:[-•●▪*])\s+)(.*)$/.exec(l);
        if (bm) {
          const plain = unrepeatWeave(bm[2]);
          if (plain !== bm[2]) { notes.push('keyword repeated in bullet'); out.push(bm[1] + plain); continue; }
        }
      }
      if (/SKILL|COMPETENC|PROFICIENC/.test(section)) {
        const lang = /^\s*(?:spoken\s+)?languages?(?:\s*&\s*citizenship)?\s*:/i.test(l);
        if (lang && hasLangSection) { notes.push('second languages line in Skills'); continue; }
        const m = /^(\s*(?:[A-Za-z][A-Za-z &/+-]{0,40}:\s*)?)(.*)$/.exec(l);
        // "Technical Leadership" counted as the ad's "leadership" in
        // jobscanFit, then went as a soft word and took the ad's word with
        // it (GoCardless live, 19 Dec 2026). A soft phrase holding a soft
        // word the ad names keeps that word.
        let renamed = false;
        const items = m[2].split(/\s*,\s*/).map((x) => {
          const bare = x.trim().replace(/[.;]$/, '');
          if (!bare || !LAST_SOFT_SKILL.test(bare) || adNames(bare)) return x;
          // "Coaching" when the ad says "May coach" (ConnectWise, 19 Dec 2026:
          // Jobscan listed "Coach" and the CV lost it): the ad's own form.
          {
            const stem = bare.replace(/(?:ing|ship)$/i, '');
            if (stem !== bare && stem.length >= 4 && !/\s/.test(stem) && adNames(stem)) { notes.push('soft word ' + bare + ' kept as ' + stem); renamed = true; return stem.charAt(0).toUpperCase() + stem.slice(1).toLowerCase(); }
          }
          const ws = bare.split(/\s+/);
          for (let i = 1; i < ws.length; i++) {
            const sub = ws.slice(i).join(' ');
            if (LAST_SOFT_SKILL.test(sub) && adNames(sub)) { notes.push('soft phrase ' + bare + ' kept as ' + sub); renamed = true; return sub.charAt(0).toUpperCase() + sub.slice(1); }
          }
          return x;
        });
        const keep = items.filter((x) => {
          const bare = x.trim().replace(/[.;]$/, '');
          if (!bare) return false;
          // The ad's own soft skills stay (Max, 17 Dec 2026, the Jobscan
          // exception): GoCardless asked for leadership and mentoring, and
          // this pass took them back off after jobscanFit put them on
          // (live 3.13.53: 83 -> 79). A soft word the ad never uses still goes.
          if (LAST_SOFT_SKILL.test(bare) && !adNames(bare)) { notes.push('soft word ' + bare); return false; }
          if (bareWord(bare, items, title)) { notes.push('bare word ' + bare); return false; }
          if (spokenUnknown(bare)) { notes.push('language not in profile ' + bare); return false; }
          return true;
        });
        // "observability" beside "Monitoring & Observability" says it twice.
        const lowerAll = keep.map((x) => x.trim().toLowerCase());
        const deduped = keep.filter((x, k) => {
          const w = lowerAll[k];
          if (lowerAll.indexOf(w) !== k) return false;
          return !lowerAll.some((o, j) => j !== k && o.length > w.length && new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(o) && /\s/.test(o) && !/\s/.test(w));
        });
        if (deduped.length !== keep.length) notes.push('repeated skill');
        if (!deduped.length) continue;
        if (renamed || deduped.length !== items.length) { out.push(m[1] + deduped.join(', ')); continue; }
      }
      if (/^(?:SPOKEN\s+)?LANGUAGES?$/.test(section) && known.size) {
        const items = t.split(/\s*,\s*/);
        const keep = items.filter((x) => !spokenUnknown(x));
        if (keep.length !== items.length) { notes.push('language not in profile'); if (keep.length) out.push(keep.join(', ')); continue; }
      }
      out.push(l);
    }
    const letterOut = fixWrongPast(letter);
    if (letterOut !== String(letter || '')) notes.push('letter past tense');
    return { cv: out.join('\n'), letter: letterOut, notes };
  }

  // ============ JOBSCAN FIT (Max, 17 Dec 2026) ============
  //
  // Max wants 95-100% on Jobscan for every ad. All the ad's skills are
  // already on the CV (the Jobscan exception), so what was left is how
  // Jobscan reads the rest: (1) the summary opens with the ad's own job
  // title when his past roles back it, else with the closest role he held;
  // (2) the ad's main words appear about as often as in the ad, in the
  // summary and in bullets, only as honest rewordings (machine learning
  // work is AI work); (3) under 1,000 words, by dropping the bullets and
  // projects that say least about this ad. Every role keeps its bullets,
  // the newest keeps the most, nothing is invented.
  const JF_HEAD = /^[A-Z][A-Z0-9 &/,()'-]{2,40}$/;
  const JF_BUL = /^\s*(?:[-•●▪◦*])\s+/;
  const JF_FIELD = /^(?:data science|machine learning|statistics|analytics|data analysis|software engineering|data engineering)$/i;
  // The experience bullet the summary's proof sentence (its second sentence)
  // quotes: the one sharing the longest run of opening words, 5 or more
  // (3.13.51, server parity with Lovable 7c7e359).
  function jfProofLine(lines) {
    const at = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(String(l).trim()));
    if (at < 0) return -1;
    const sum = String(lines[at + 1] || '');
    const proof = (sum.split(/(?<=\.)\s+/)[1] || '').replace(/^At [^,]+,\s+/, '');
    if (!proof || /^Brings /.test(proof)) return -1;
    const key = (t) => String(t).toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean);
    const want = key(proof); let best = -1, run = 4, sec = '';
    lines.forEach((l, n) => {
      const t = String(l).trim();
      if (JF_HEAD.test(t) && !/\d{4}/.test(t) && t.split(/\s+/).length <= 5) sec = t;
      if (!JF_BUL.test(l) || !/EXPERIENCE|EMPLOYMENT/i.test(sec)) return;
      const got = key(l.replace(JF_BUL, '')); let k = 0;
      while (k < want.length && k < got.length && (want[k] === got[k] || (k < 3 && want[k].slice(0, 4) === got[k].slice(0, 4)))) k++;
      if (k > run) { run = k; best = n; }
    });
    return best;
  }
  const jfNoPlace = (t) => String(t || '').replace(JF_PLACE, ' ').replace(JF_DASH_PLACE, '').replace(/,(?=[A-Za-z])/g, ', ').replace(/\s{2,}/g, ' ').trim();
  // "Data modeling" and "Data Modelling" are one skill in two spellings.
  const jfSpellKey = (t) => String(t || '').toLowerCase().replace(/elling\b/g, 'eling').replace(/elled\b/g, 'eled').replace(/is(ation|e|ed|ing)\b/g, 'iz$1').replace(/our\b/g, 'or').replace(/[\s-]+/g, ' ').trim();
  // A sales territory is part of the job ("Customer Success Manager II - EMEA",
  // Tines, 18 Dec 2026: Jobscan reported the title missing once "- EMEA" was
  // cut). Cities and work modes are not.
  const JF_TERRITORY = /\s+[-–—]\s+(?:EMEA|APAC|APJ|LATAM|AMER|Americas|North America|Europe|DACH|Nordics|Benelux|UK&I|UKI|CEE|MENA)$/i;
  const JF_DASH_PLACE = /\s+[-–—]\s+(?:remote|hybrid|dublin|london|ireland|uk|us|usa|new york|san francisco|berlin|paris|amsterdam|toronto|singapore|sydney)(?:,\s*[A-Za-z ]+)?(?=\s+[–—|]|$)/i;
  const JF_PLACE = /\s*\((?=[^)]*(?:,|\b(?:remote|hybrid|on-?site|in-?office|uk|us|usa|emea|apac|ireland|london|dublin|united|europe|anywhere)\b))[^)]{2,60}\)/i;
  const jfEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Short all-capital terms (AI, SaaS, GTM) count case-sensitively.
  function jfRe(term, flags) {
    const t = String(term || '').trim();
    const cs = /^[A-Z][A-Za-z]{0,4}$/.test(t) && /[A-Z].*[A-Z]|^[A-Z]{2,}$/.test(t);
    // One long word counts in every form, as Jobscan counts it (collaborate = collaboration).
    const stem = /^[A-Za-z]{7,}$/.test(t) && /(?:ation|ion|ive|ing|ed|e)$/i.test(t) ? t.replace(/(?:ation|ion|ive|ing|ed|e)$/i, '') : '';
    if (stem) return new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(stem) + '[a-z]*(?![A-Za-z0-9+#])', (flags || 'g') + 'i');
    return new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/\\-|\s+/g, '[\\s-]+') + '(?![A-Za-z0-9+#])', (flags || 'g') + (cs ? '' : 'i'));
  }
  const jfCount = (text, term) => (String(text || '').match(jfRe(term)) || []).length;
  const jfWords = (text) => String(text || '').split(/\s+/).filter(Boolean).length;
  // Honest rewordings: each turns words the CV already says into the ad's word.
  const JF_SWAPS = {
    ai: [
      [/\bartificial intelligence and natural language processing\b/i, 'AI and natural language processing (NLP)'],
      [/\bartificial intelligence\b/i, 'AI'],
      [/\b(ranking|recommendation|prediction|predictive|language|speech|scoring) (models?)\b/i, 'AI $1 $2'],
      [/\b(?:an|a) LLM\b/, 'an AI language model (LLM)'],
      [/\bAI and NLP systems\b/, 'AI and NLP systems'],
      [/\bdeployed model\b/i, 'deployed AI model'],
      [/\bmodel training\b/i, 'AI model training'],
      [/\b(dementia detection product)\b/i, 'AI $1'],
      [/\bcredit risk API\b/i, 'AI credit risk API'],
      [/\b(speech analysis pipeline)\b/i, 'AI $1'],
      [/\bTensorFlow\.js avatar\b/, 'TensorFlow.js AI avatar'],
      // Never what those consultants were certified in: you did not say (Fin, 27 Dec 2026).
    ],
    algorithms: [[/\bRedesigned the grouping and scoring of\b/, 'Redesigned the grouping and scoring algorithms for']],
    analytics: [[/\bcredit risk reporting\b/i, 'credit risk reporting and analytics'], [/\bcampaign diagnostics tool\b/i, 'campaign diagnostics and analytics tool'], [/\bbehind impression reporting\b/i, 'behind impression reporting and analytics']],
    consistent: [[/\ball shipped on the dates committed\b/i, 'all shipped with consistent delivery on the dates committed'], [/\band it met every deadline thereafter\b/i, 'and it met every deadline thereafter with consistent delivery']],
    'data analysis': [[/\b(Led|led) the analysis\b/, '$1 the data analysis'], [/\banalysis of (\w+) data\b/i, 'data analysis of $1 data']],
    analytical: [[/\bLed the analysis\b/, 'Led the analytical work']],
    collaboration: [[/\bacross (four|three|two|five) (delivery )?teams\b/i, 'in collaboration with $1 $2teams'], [/\bCollected requirements from (\w+) stakeholder groups\b/, 'Collaborated with $1 stakeholder groups to collect requirements'], [/\bfor cross team changes\b/i, 'for cross team collaboration on changes']],
    'cross-functional': [[/\bcross team\b/i, 'cross-functional']],
    automation: [[/\bAutomated the\b/, 'Built automation for the'], [/\badded build pipeline checks\b/i, 'added build automation checks']],
    'data science': [[/\bmodel enhancements\b/i, 'data science model enhancements']],
    reliability: [[/\bformal reliability targets\b/i, 'formal reliability targets'], [/\bon-call responsibility\b/i, 'on-call reliability responsibility']],
    'machine learning': [[/\bmodel training\b/i, 'machine learning model training']],
    research: [[/\bLed the analysis\b/, 'Led the research and analysis']],
    stakeholders: [[/\bstakeholder groups\b/i, 'stakeholder groups']],
    'customer-facing': [[/\bpresenting proposed solutions to client CTOs\b/i, 'presenting proposed solutions to client CTOs in customer-facing meetings']],
  };
  const JF_PAST = { own: 'owned', manage: 'managed', maintain: 'maintained', operate: 'operated', support: 'supported', run: 'ran', lead: 'led' };
  const JF_SENIOR = /^(?:principal|staff|lead|director|head|vp|vice president|chief|distinguished)\b[\s,:-]*(?:of\s+)?/i;
  // Job families his CV backs: [ad title test, his role that backs it].
  const JF_HELD = [
    [/\b(?:software|backend|back-end|platform|full[- ]?stack|data|machine learning|ml|ai|gen ?ai|generative ai|infrastructure|cloud|devops|site reliability|python)\b.*\bengineer/i, 'Software Engineer'],
    // A Sales Engineer is pre-sales work: his Accenture technical lead on five
    // pre-sales bids backs it (Zscaler, 19 Dec 2026).
    [/\bsolutions?\s+(?:architect|engineer|engineering|consultant)|\barchitect\b|\bpre[- ]?sales\b|\bsales\s+engineer(?:ing)?\b/i, 'Solutions Architect'],
    [/\bproduct manager\b|\bproduct management\b|\bproduct owner\b/i, 'AI Product Manager'],
    [/\b(?:data|business|bi|reporting|risk|credit|insights?|analytics)\b.*\banalyst\b|\banalyst\b/i, 'Data Analyst'],
    [/\b(?:data|machine learning|ml|ai|applied)\s+scientist\b/i, 'Software Engineer'],
  ];
  // Kinds of work the keyword table files with the tools; never "working with" ones.
  const JF_NOT_TOOL = /^(?:back[- ]?end|front[- ]?end|full[- ]?stack|software engineering|cloud|cloud infrastructure|apis?|automation|observability|reliability|architecture|security|localization|microservices|distributed systems|data pipelines|monitoring|scripting|programming|coding|ci\/cd)$/i;
  function jfOpener(adTitle) {
    let t = String(adTitle || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    // "Director, Solutions Engineering" -> "Solutions Engineering"; the team after a comma goes.
    let core = t.replace(JF_SENIOR, '').replace(/^,\s*/, '').trim();
    if (/,/.test(core) && JF_SENIOR.test(t)) core = core.split(',').slice(-1)[0].trim();
    else core = core.split(/\s*[,|–—]\s*|\s+-\s+/)[0].trim();
    const held = JF_HELD.find(([re]) => re.test(core));
    if (!held) return '';
    if (/engineering$/i.test(core)) core = core.replace(/engineering$/i, 'Engineer');
    return core.charAt(0).toUpperCase() + core.slice(1);
  }
  // Skill-shaped phrases in the ad ("integration patterns", "business case",
  // "solutions architecture"): a domain word, then a skill noun. Jobscan lists
  // these as hard skills; a fixed word list cannot know every ad's.
  const JF_MINE_HEAD = 'engineering|technologies|patterns|tuning|support|analytics|processing|tools|software|sales|case|cases|architecture|evaluation|evaluations|strategy|security|testing|systems|intelligence|development|management|modeling|modelling|analysis|operations|automation|governance|integration|integrations|pipelines|infrastructure|optimization|optimisation|research|science|learning|quality|migration|migrations|monitoring|reporting|visualization|visualisation|warehousing|compliance|planning|enablement|deployment|frameworks|privacy|consulting|prototyping|experimentation|segmentation|attribution|instrumentation|orchestration|observability|retrieval|onboarding|adoption|implementation|scoping|discovery|forecasting|budgeting|auditing|mapping|requirements|methodology|methodologies|controls|principles|recognition|pricing|licensing|practices|design|models|data|integrity|marketing|generation|programming|techniques|assessment|assessments|database|databases|communication|leadership|interaction|interactions|demonstrations|presentations|services|environment|environments|specs|specifications|trails|applications|manipulation|knowledge|documentation|base';
  const JF_MINE_FIRST = new RegExp('^(?:' + ['data', 'cloud', 'solutions?', 'account', 'business', 'product', 'customer', 'technical', 'software', 'sales', 'security', 'platform', 'analytics', 'integration', 'performance', 'production', 'streaming', 'workflow', 'query', 'metadata', 'dimensional', 'statistical', 'feature', 'model', 'machine', 'deep', 'distributed', 'systems?', 'network', 'backend', 'frontend', 'full-stack', 'web', 'mobile', 'enterprise', 'financial', 'revenue', 'risk', 'market', 'marketing', 'user', 'quality', 'process', 'project', 'program', 'change', 'release', 'incident', 'capacity', 'cost', 'pricing', 'contract', 'vendor', 'supply', 'demand', 'workforce', 'inventory', 'portfolio', 'clinical', 'regulatory', 'information', 'knowledge', 'content', 'search', 'recommendation', 'experimentation', 'survival', 'power', 'a/b', 'time-series', 'sql', 'python', 'ci/cd', 'etl', 'elt', 'gtm', 'go-to-market', 'saas', 'devops', 'mlops', 'llm', 'nlp', 'ai', 'ml', 'automated', 'advanced', 'predictive', 'exploratory', 'real-time', 'batch', 'event', 'operational', 'pre-sales', 'presales', 'post-sales', 'digital', 'application', 'applied', 'cloud-native', 'open-source', 'embedded', 'hardware', 'unit', 'regression', 'load', 'penetration', 'threat', 'identity', 'access', 'developer', 'test', 'code', 'database', 'schema', 'pipeline', 'reliability', 'observability', 'prompt', 'retrieval', 'conversational', 'generative', 'language', 'vision', 'speech', 'fraud', 'payments?', 'billing', 'compliance', 'audit', 'tax', 'treasury', 'investment', 'trading', 'credit', 'expansion', 'renewal', 'commercial', 'solution', 'deployment', 'assurance', 'research', 'usability', 'growth', 'lifecycle', 'stakeholder', 'partner', 'channel', 'ecosystem', 'service', 'it',
    // Finance, analyst and science ads (Datadog, Bosch, Cloudflare, OpenAI, 17 Dec 2026).
    'internal', 'deal', 'accounting', 'emerging', 'computer', 'google', 'semi-structured', 'structured', 'unstructured', 'big', 'order', 'quote', 'sox', 'gaap', 'ifrs', 'agile', 'scrum', 'waterfall', 'requirements', 'system', 'api', 'interface', 'ux', 'ui', 'territory', 'account-based',
    // Lead-in labels and skill phrases of pre-sales, consulting and engineering ads (MongoDB, Airtable, Squarespace, 17 Dec 2026).
    'relational', 'database', 'design', 'effective', 'written', 'verbal', 'client', 'thought', 'lead', 'vector', 'graph', 'needs', 'executive', 'stakeholder', 'growth', 'content',
    // Okta, Databricks, Robinhood, Reddit, Affirm (17 Dec 2026).
    'professional', 'audit', 'domain', 'web', 'large-scale'].join('|') + ')$');
  // A skill noun that only reads as a skill after some words.
  const JF_MINE_ONLY = { intelligence: /^(?:business|threat|competitive|market|artificial|signals|customer|sales|revenue|security|cyber|geospatial|conversation|document)$/, demonstrations: /^(?:product|technical|live|customer)$/, presentations: /^(?:sales|executive|technical|customer|client)$/, services: /^(?:professional|cloud|web|data|managed|financial)$/, environment: /^(?:production|cloud|test|development|regulated)$/, environments: /^(?:production|cloud|test|development|regulated)$/, specs: /^(?:technical|product|design|api)$/, specifications: /^(?:technical|product|design|api|functional)$/, trails: /^(?:audit)$/, applications: /^(?:web|mobile|cloud|enterprise|data|ai|ml|business)$/, manipulation: /^(?:data)$/, documentation: /^(?:technical|product|api|user|system|process|engineering|software)$/, base: /^(?:knowledge)$/, knowledge: /^(?:domain|technical|product|business|industry)$/, marketing: /^(?:account-based|product|content|growth|digital|performance|b2b|field|partner)$/, generation: /^(?:demand|lead|pipeline|code)$/, programming: /^(?:database|systems?|python|sql|java|network|object-oriented|functional)$/, techniques: /^(?:sales|statistical|modell?ing|machine|optimi[sz]ation|design|testing|analytics?)$/, assessment: /^(?:risk|security|needs|technical|impact|vendor|control)$/, assessments: /^(?:risk|security|needs|technical|impact|vendor|control)$/, database: /^(?:relational|sql|vector|graph|cloud|document|distributed)$/, databases: /^(?:relational|sql|vector|graph|cloud|document|distributed)$/, communication: /^(?:effective|written|verbal|customer|technical|executive|stakeholder|business|client)$/, leadership: /^(?:business|technical|thought|product|engineering|executive)$/, interaction: /^(?:client|customer|user)$/, interactions: /^(?:client|customer|user)$/, patterns: /^(?:design|integration|architecture|architectural|data|software|cloud|security|api|usage|access)$/, integrity: /^(?:data|system|financial)$/, data: /^(?:semi-structured|structured|unstructured|big|time-series|geospatial|financial|clinical|transactional|master|reference)$/, practices: /^(?:accounting|engineering|security|devops|agile|coding|development|data)$/, design: /^(?:solution|system|product|data|api|database|schema|interface|ux|ui|experiment|experimental|software)$/, models: /^(?:predictive|statistical|machine|ml|ai|language|data|financial|risk|pricing|forecasting)$/, recognition: /^(?:revenue|speech|image|pattern)$/, pricing: /^(?:deal|product|usage|dynamic)$/, support: /^(?:production|customer|technical|it|sales|decision|user)$/, adoption: /^(?:product|customer|ai|cloud)$/, systems: /^(?:distributed|ai|ml|data|embedded|recommendation|search|payments?|billing|backend|real-time|accounting|financial|erp|crm|computer|information|operating)$/ };
  // Skill names Jobscan lists (from its real reports); certifications, clearance,
  // perks, languages and plain traits are left out.
  const JF_PROPER = { azure: 'Azure', microsoft: 'Microsoft', excel: 'Excel', ms: 'MS', github: 'GitHub', gitlab: 'GitLab', javascript: 'JavaScript', typescript: 'TypeScript', graphql: 'GraphQL', numpy: 'NumPy', pandas: 'pandas', rails: 'Rails', ruby: 'Ruby', 'c/c++': 'C/C++', sql: 'SQL', ai: 'AI', api: 'API', apis: 'APIs', rest: 'REST', ci: 'CI', 'ci/cd': 'CI/CD', aws: 'AWS', google: 'Google', 'node.js': 'Node.js', mlops: 'MLOps', 'scikit-learn': 'scikit-learn', saas: 'SaaS', 'go-to-market': 'Go-to-market', crm: 'CRM', b2b: 'B2B', b2c: 'B2C', llms: 'LLMs', nlp: 'NLP', iso: 'ISO', poc: 'PoC', pocs: 'PoCs', gtm: 'GTM', grc: 'GRC', ldap: 'LDAP', ssl: 'SSL', mcp: 'MCP', ui: 'UI', elasticsearch: 'Elasticsearch', salesforce: 'Salesforce', snowflake: 'Snowflake', tableau: 'Tableau', looker: 'Looker', redshift: 'Redshift', spark: 'Spark', hive: 'Hive', git: 'Git', python: 'Python', java: 'Java', french: 'French', 'a/b': 'A/B' };
  const JF_VOCAB = ["A/B Testing", "Ability to collaborate", "Ability to delegate", "Ability to lead", "Ability to work independently", "Able to prioritize", "Access control", "Access management", "Account Management", "Account Strategy", "Account-based marketing", "Accounting practices", "Accounting systems", "Accounts Receivable", "Adaptable", "Advanced analytics", "Advanced sql skills", "Advocacy", "Algorithms", "Analytical", "Analytics", "Analytics Engineering", "Analytics Tools", "API", "Articulate", "Artificial intelligence", "Attention to Detail", "Audit trails", "Automated Testing", "Automation", "AWS", "B2B", "B2C", "Best practice", "Bilingual", "Billing", "Brainstorming", "Build relationships", "Building teams", "Business analysis", "Business Analytics", "Business case", "Business intelligence", "Business leadership", "Business Requirements", "Business reviews", "Business strategy", "C/c++", "CI/CD", "Client interaction", "Cloud architecture", "Cloud hosting", "Cloud infrastructure", "Coach", "Coachable", "CloudFormation", "Code review", "Coding", "Collaboration", "Collaboration skills", "Collaborative", "Commercial acumen", "Committed", "Communication", "Communication skills", "Competitive landscape", "Computer systems", "Confidentiality", "Consistent", "Consulting", "Contact center", "Creative", "Creative problem solver", "Creativity", "Credit risk", "Critical thinker", "Critical thinking skills", "CRM", "Cross-functional collaboration", "Cross-functional team", "Customer focus", "Customer Needs", "Customer Success", "Customer-centric", "Customer-facing", "Cybersecurity", "Data analysis", "Data analytics", "Data Engineering", "Data governance", "Data Infrastructure", "Data integrity", "Data manipulation", "Data Modeling", "Data processing", "Data processing systems", "Data protection", "Data quality", "Data science", "Data security", "Data Structures", "Data warehouse", "Data warehousing", "Data-driven", "Database Programming", "Database technologies", "Deal pricing", "Debugging", "Decision making", "Deep learning", "Demand generation", "Demonstrations", "Dependable", "Design patterns", "Design templates", "Detail-oriented", "Digital content", "Digital engagement", "Distributed Systems", "Django", "Documentation", "Domain knowledge", "Educate customers", "Effective communication", "Elasticsearch", "Emerging technologies", "Empathy", "Encryption", "Engineering practices", "Entrepreneurial", "Excellent written communication", "Exercise sound judgment", "Experiments", "Exploratory data analysis", "Failure modes", "Feasibility", "Feature engineering", "Finance reporting", "Fintech", "Forecasts", "Full Stack", "Git", "Github", "Go-To-Market", "Google analytics", "Graphql", "GRC", "Growth mindset", "GTM", "Highly competitive", "Hive", "Honest", "Identify trends", "Identifying opportunities", "Incident response", "Independent thinker", "Instrumentation", "Integration patterns", "Intellectual property", "Interacting with customers", "Internal controls", "Interpersonal skills", "Java", "Knowledge base", "Javascript", "KYC", "Large Language Models", "Large scale distributed systems", "LDAP", "Leadership", "Leadership skills", "Licensing", "Listening", "LLMs", "Localization", "Looker", "Machine learning", "Manage a team", "Manage multiple projects", "Management consulting", "MCP", "Mentoring", "Mentorship", "Meticulous", "Microsoft azure", "Mlops", "Ms excel", "Network security", "Neural networks", "NLP", "Node.js", "Numpy", "Operational excellence", "Operational Support", "Organizational skills", "Outreach", "Pandas", "Patience", "Performance tuning", "Persistence", "Personal connection", "Platform Engineering", "Playbooks", "POCs", "Positive attitude", "Postgres", "Pragmatic", "Pre-sales", "Predictive analytics", "Predictive models", "Presentation Skills", "Pricing", "Prioritization", "Prioritizing", "Problem solver", "Problem-solving skills", "Process automation", "Procurement", "Product adoption", "Product demonstrations", "Product Operations", "Product usage", "Production environment", "Production Support", "Production systems", "Professional services", "Programming languages", "Programming skills", "Project Management", "Project methodology", "Provide guidance", "Public cloud", "Python", "Quoting", "Reconciliation", "Recruitment", "Redshift", "Reinforcement learning", "Relational Database", "Relationship management", "Reliability", "Research", "Researching", "Resilient", "Resolve issues", "REST APIs", "Revenue Operations", "Revenue recognition principles", "Risk Assessment", "Risk mitigation", "Root cause analysis", "Ruby on rails", "SaaS", "Sales", "Sales engineering", "Sales Operations", "Sales presentations", "Sales techniques", "Salesforce", "Scalability", "Scheduling", "Scikit-learn", "Scripting", "Security", "Semi-structured data", "Snowflake", "Social Impact", "Software Development", "Software engineering", "Software sales", "Solution design", "Solutions Architecture", "Solve complex problems", "Solving Problems", "Sound judgement", "Spark", "SQL", "Sql queries", "SSL", "Statistical analysis", "Statistical modeling", "Statistics", "Storyteller", "Strategic thinker", "Streaming technologies", "Strong problem-solving skills", "Supportive", "System architecture", "Systems analysis", "Tableau", "Technical account management", "Technical documentation", "Technical evaluation", "Technical experience", "Technical fluency", "Technical frameworks", "Technical Projects", "Technical specs", "Technical support", "Telemetry", "Territory planning", "Time management skills", "Troubleshoot", "Troubleshoot issues", "Troubleshooting", "Typescript", "User research", "User stories", "Verbal and written communication skills", "Verbal communication skills", "Version control", "Version Control Systems", "Warehousing", "Web Applications", "Willingness to learn", "Work autonomously", "Work cross-functionally", "Work Independently", "Work management", "Workflow software", "Written and oral communication skills", "Written and verbal communication", "Written Communication", "Written communication skills"];
  // An engineering ad that names no tools ("Staff Software Engineer - Hosting
  // Services", Airbnb, 19 Dec 2026) left the opener at "Software Engineer with
  // 9+ years of experience at Meta, ...": nothing of the job. It names the
  // ad's main kinds of work, most named first, that his jobs' bullets show
  // (3.13.60). Never beside a "working with" list.
  const JF_AREAS = [
    ['backend systems', /\bback[- ]?end\b/gi, /\bback[- ]?end\b/i],
    ['APIs', /\bAPIs?\b/g, /\bAPIs?\b|\bREST\b|GraphQL|\bendpoints?\b/],
    ['distributed systems', /\bdistributed (?:systems?|services|architectures?)\b/gi, /\bdistributed\b|\bmicroservices?\b/i],
    ['data pipelines', /\bdata pipelines?\b/gi, /\b(?:data|etl|elt|spark|pyspark|presto|streaming)\b[^.\n]{0,20}\bpipelines?\b/i],
    ['microservices', /\bmicroservices?\b/gi, /\bmicroservices?\b/i],
    ['cloud infrastructure', /\bcloud infrastructure\b/gi, /\b(?:AWS|Azure|GCP|EKS|Terraform)\b/],
  ];
  function jfOpenerAreas(sum, ad, bul, adTitle) {
    if (!/\b(?:engineer|developer|architect|programmer)\b/i.test(String(adTitle || ''))) return sum;
    if (/, (?:working with|building) [^.]+\./.test(sum.split(/(?<=\.)\s+/)[0] || '')) return sum;
    const hits = JF_AREAS.map(([label, adRe, workRe], n) => ({ label, c: (String(ad).match(adRe) || []).length, n, ok: workRe.test(bul) }))
      .filter((x) => x.c >= 2 && x.ok).sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 3).map((x) => x.label);
    if (!hits.length) return sum;
    const join = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
    return sum.replace(/^([^.]*?years? of experience at [^.]*?)\./, (m0, a) => a + ', building ' + join(hits) + '.');
  }
  // "<current title> with N+ years of experience at A, B and C, working with
  // Python, SQL and Tableau." from the role lines ("Meta<TAB>Dublin" / title /
  // "Jan 2023 - Present", or "Title | Employer 01/2023 – Present").
  function jfSeedOpener(lines, sec) {
    const DATE = /^\s*((?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?(\d{4}))\s*(?:[-–—]|to)\s*(?:Present|Current|Now|(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4})\s*$/i;
    const shortCo = (c) => { const p = /\(([^)]+)\)\s*$/.exec(c); return (p ? p[1] : c).replace(/\s+Platforms\b/, '').replace(/,?\s+(?:Inc\.?|plc|LLC|Ltd\.?|Limited|GmbH|S\.?A\.?)$/i, '').trim(); };
    const roles = []; let first = 9999 * 12;
    // Months since the first start: a year is counted when twelve months have passed, not when the calendar turns (1 Jan 2027: a career begun in August 2017 read "10+ years").
    const MO = 'janfebmaraprmayjunjulaugsepoctnovdec';
    const startOf = (s, y) => { const w = /^\s*([a-z]{3})/i.exec(s), n = /^\s*(\d{1,2})\//.exec(s); return y * 12 + (n ? +n[1] - 1 : w ? Math.max(0, MO.indexOf(w[1].toLowerCase()) / 3) : 0); };
    lines.forEach((l, n) => {
      if (!/EXPERIENCE|EMPLOYMENT/i.test(sec[n] || '')) return;
      let d = DATE.exec(l); let title = '', co = '';
      if (d && n >= 2) { title = String(lines[n - 1] || '').trim(); co = String(lines[n - 2] || '').split('\t')[0].trim(); }
      else {
        const m = /^\s*([^|\t]+?)\s+\|\s+(.+?)\s+((?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4}\s*[-–—]\s*\S.*)$/.exec(l);
        if (!m) return; d = DATE.exec(m[3]); if (!d) return; title = m[1].trim(); co = m[2].trim();
      }
      if (!title || !co || /^[-•●▪◦*]/.test(title) || title.split(/\s+/).length > 7) return;
      first = Math.min(first, startOf(d[1], +d[2]));
      roles.push({ title, co: shortCo(co) });
    });
    if (!roles.length || first > 3000 * 12) return '';
    const today = new Date();
    const years = Math.max(1, Math.floor((today.getFullYear() * 12 + today.getMonth() - first) / 12));
    const cos = roles.map((r) => r.co).filter((c, k, a) => c && a.indexOf(c) === k);
    const join = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
    return roles[0].title + ' with ' + years + '+ years of experience at ' + join(cos) + ', working with Python, SQL and Tableau.';
  }
  function jfMine(ad) {
    const cut = String(ad || '').split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
    const re = new RegExp('\\b([A-Za-z][A-Za-z+#/-]{1,24})\\s+(' + JF_MINE_HEAD + ')\\b', 'gi');
    const out = new Map();
    let m;
    while ((m = re.exec(cut))) {
      const w1 = m[1].toLowerCase(), h = m[2].toLowerCase();
      re.lastIndex = m.index + m[1].length + 1;
      if (!JF_MINE_FIRST.test(w1)) continue;
      if (JF_MINE_ONLY[h] && !JF_MINE_ONLY[h].test(w1)) continue;
      let form = m[1] + ' ' + m[2];
      const third = new RegExp('^\\s+(' + JF_MINE_HEAD + ')\\b', 'i').exec(cut.slice(m.index + m[0].length));
      if (third && /^(?:principles|controls|systems|practices|engineering|design|strategy|management|analytics)$/i.test(third[1])) form += ' ' + third[1];
      const k = form.toLowerCase();
      const v = out.get(k) || { form, n: 0 };
      v.n++; out.set(k, v);
    }
    return [...out.values()].sort((a, b) => b.n - a.n).map((v) => ({ t: v.form, n: v.n }));
  }

  const JF_NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50 };
  function jfFigures(line) {
    const W = Object.keys(JF_NUM).join('|');
    return String(line)
      .replace(new RegExp('\\b(' + W + ') and a half\\b', 'gi'), (m, w) => JF_NUM[w.toLowerCase()] + '.5')
      // "a two year backlog" -> "a 2-year backlog"; "five month contract" -> "5-month contract"
      .replace(new RegExp('\\b(' + W + ')[ -](year|month|week|day|hour|minute|person|step|stage|phase)\\b(?!s)', 'gi'), (m, w, u) => JF_NUM[w.toLowerCase()] + '-' + u)
      .replace(new RegExp('\\b(' + W + ')\\b(?=\\s+[a-z])', 'g'), (m, w) => String(JF_NUM[w]));
  }
  // How much AI work the job itself asks for. Lines about the employer's own
  // use of AI (hiring process, "AI at Toast") and about using AI tools day to
  // day do not make a backend job an AI job (Toast, 18 Dec 2026: 8 "AI", none
  // of them the work).
  function jfAdWork(ad) {
    return String(ad || '').split('\n').filter((l) => !/\bhiring process\b|\b(?:uses?|using|learning new) AI\b|\bAI tool(?:s|ing)?\b|^\s*AI at \w/i.test(l)).join('\n');
  }
  // The ad as far as its skills go (Terzo, 19 Dec 2026): not the employer's
  // pitch under "About <firm>" ("gives procurement and finance teams real
  // time answers"), not the equal opportunity lines ("We are committed to
  // building a team…" became the skill "Committed"), and not what the job
  // takes away ("without waiting on a human in the loop" became
  // "Human-in-the-loop Review").
  const JF_EEO = /\b(?:equal (?:employment )?opportunit|committed to (?:building|creating|fostering|providing|ensuring|diversity)|evaluate (?:all )?candidates|without regard to|protected (?:veteran|characteristic)|reasonable accommodations?|privacy (?:policy|notice)|e-verify)/i;
  // Both pure and asked for on every pass of the fit: kept once per ad.
  // Notices to applicants, not the job (132 ads from 22 employers, 23 Dec 2026):
  // "Stay alert to recruitment fraud", "export controls and licensing
  // requirements", "written communication be compatible with screen readers" put
  // Recruitment, Licensing and Written communication on the CV. Whole sentence
  // goes; the same word asked for anywhere else still counts.
  const JF_NOTICE = /\brecruitment (?:fraud|scams?|privacy)\b|\bcompatible with screen readers\b|\bcompatible screen reader\b|\bexport controls? and licensing\b|\bcameras? on during\b|\bautomated employment decision tools?\b|\bcandidate (?:information is|privacy (?:policy|notice|statement))\b|\baccommodations? (?:throughout|during|in) (?:the|our) (?:recruit\w*|hiring|interview|application)\b|\b(?:recruitment|recruiting) and hiring process\b/i;
  const JF_SKILL_AD_MEMO = new Map();
  function jfSkillAd(ad, company) {
    const mk = String(company || '') + '\u0000' + String(ad || '');
    if (JF_SKILL_AD_MEMO.has(mk)) return JF_SKILL_AD_MEMO.get(mk);
    if (JF_SKILL_AD_MEMO.size > 50) JF_SKILL_AD_MEMO.clear();
    const res = jfSkillAdOnce(ad, company);
    JF_SKILL_AD_MEMO.set(mk, res);
    return res;
  }
  function jfSkillAdOnce(ad, company) {
    const firm = String(company || '').trim().split(/\s+/)[0] || '';
    const ABOUT = new RegExp('^\\s*(?:about (?:us|the company|the business' + (firm.length > 1 ? '|' + jfEsc(firm) + '(?:\\s+[A-Z][a-z]+)?' : '') + ')|who we are|our (?:company|story))\\s*:?\\s*$', 'i');
    // "ABOUT THE ROLE:" ends the pitch too (Notion, 19 Dec 2026).
    const heading = (l) => { const t = l.trim(); return t.length > 1 && t.length <= 60 && !/[.!?;,]$/.test(t) && !/^[-•*●▪]/.test(t); };
    const out = [];
    let about = false;
    const all = String(ad || '').split('\n');
    all.forEach((l, i) => {
      // Only the pitch at the top: an "About <firm>" at the foot sits over the
      // legal lines Jobscan reads ("Confidentiality", OpenAI 17 Dec 2026).
      if (ABOUT.test(l) && i < all.length * 0.4) { about = true; return; }
      if (about && heading(l)) about = false;
      if (about) return;
      // Jobscan still reads these lines ("Building teams" in Asana's, 18 Dec
      // 2026): only "committed", a pledge and no skill, goes.
      // Nor a trait the employer claims for itself (45 Datadog ads, 22 Dec 2026):
      // "consistent with legal requirements" and "the creativity [our office
      // culture] brings to the table" put Consistent and Creativity on the CV.
      // "Resolve issues" in the same pitch stays: a real scan lists it.
      out.push(l.split(/(?<=[.!?])\s+/).filter((q) => !JF_NOTICE.test(q)).map((q) => (JF_EEO.test(q) ? q.replace(/\bcommitted\b/gi, ' ') : q))
        .map((q) => (/\b(?:office|company|our) culture\b/i.test(q) ? q.replace(/\bcreativity\b/gi, ' ') : q))
        .join(' ')
        .replace(/\b(?:(?:stays?|remains?|kept|keeps?)\s+consistent\b|consistent(?=\s+(?:with|across)\b))/gi, ' ')
        .replace(/\b(?:without|no longer|instead of|rather than|removing|remove|eliminat\w*)\s+(?:\w+\s+){0,3}(?:a\s+|the\s+)?humans?[- ]in[- ]the[- ]loop\b/gi, ' '));
    });
    return out.join('\n');
  }
  // The ad's own spelling of a keyword-table name: "Performance optimization"
  // and "Data modeling" in an American ad, never the table's "Optimisation"
  // or "Modelling" (Terzo, 19 Dec 2026: both forms on one CV).
  const JF_SPELL_MEMO = new Map();
  function jfAdSpelling(label, ad) {
    const mk = String(label) + '\u0000' + String(ad || '');
    if (JF_SPELL_MEMO.has(mk)) return JF_SPELL_MEMO.get(mk);
    if (JF_SPELL_MEMO.size > 2000) JF_SPELL_MEMO.clear();
    const res = jfAdSpellingOnce(label, ad);
    JF_SPELL_MEMO.set(mk, res);
    return res;
  }
  function jfAdSpellingOnce(label, ad) {
    const pat = jfEsc(String(label)).replace(/is(?=ation|e\b|ed\b|ing\b|er\b)/gi, 'i[sz]').replace(/iz(?=ation|e\b|ed\b|ing\b|er\b)/gi, 'i[sz]')
      .replace(/ll(?=ing\b|ed\b|er\b)/gi, 'll?').replace(/(?:\\s|[ -])+/g, '[\\s-]+');
    const m = new RegExp('(?:^|[^A-Za-z0-9])(' + pat + ')(?![A-Za-z0-9])', 'i').exec(String(ad || ''));
    if (!m) return label;
    const got = m[1].replace(/\s+/g, ' ');
    if (got.toLowerCase() === String(label).toLowerCase()) return label;
    const lw = String(label).split(/[\s-]+/), gw = got.split(/([\s-]+)/);
    let k = 0;
    return gw.map((w) => { if (/^[\s-]+$/.test(w)) return w; const L = lw[k++] || ''; return /^[A-Z]{2,}$/.test(L) ? w.toUpperCase() : /^[A-Z]/.test(L) ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join('');
  }
  function jfAiCount(ad) {
    const body = jfAdWork(ad);
    return jfCount(body, 'machine learning') + jfCount(body, 'AI') + jfCount(body, 'ML') + jfCount(body, 'NLP');
  }
// The themes a job ad stresses, each with the words Max's own bullets use
// for that work (proof-sentence ranking, 3.13.50).
const JF_FIGURE = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundreds?|thousands?|millions?|billions?)\b/i;
const JF_THEMES = [
  [/\b(?:deals?|quotes?|quote-to-\w+|CPQ|pricing|contracts?|sales|bids?|proposals?|commercial|pre-?sales|go-to-market|GTM|revenue)\b/gi, /\b(?:pre-sales|bids?|sales|deals?|proposals?|commercial|revenue)\b/i],
  [/\b(?:customers?|clients?|renewals?|retention|adoption|onboarding|executives?|relationships?|accounts?)\b/gi, /\b(?:clients?|customers?|CTOs?|presented|presenting|clinical team|committee)\b/i],
  [/\b(?:financ\w*|forecast\w*|audits?|reporting|revenue recognition|accounting|month[- ]end)\b/gi, /\b(?:financ\w*|reporting|month end|audit|IFRS|credit risk|regulatory)\b/i],
  [/\b(?:architect\w*|integrations?|cloud|migrat\w*|infrastructure|platforms?)\b/gi, /\b(?:architecture|AWS|migration|microservices|cloud|infrastructure|platform)\b/i],
  [/\b(?:process(?:es)?|automat\w*|workflows?|playbooks?|efficien\w*)\b/gi, /\b(?:automated|automation|process|pipeline|cycle)\b/i],
];
  // THE OWNER'S EXCLUDED TERMS (website Settings > Excluded terms) are never
  // added by this step (3.13.53). Max excluded "Hiring" (Recruiting,
  // Recruitment, Talent Acquisition); the live CVs of 18 Dec still gained
  // "Recruitment" from the ads' equal-opportunity text, because this last
  // step never asked. opts.isExcluded wins; else the extension's store.
  // The ways of working the summary may name, and the bullet words that show
  // each one at a given employer (19 Dec 2026).
  const JF_WAYS_AT = {
    leadership: /\bled\b|\blead(?:s|ing)?\b|\bleadership\b|\bheaded\b/i,
    collaboration: /collaborat|\bpartner(?:ed|ing)\b|cross[- ](?:team|functional)|\bwith (?:product|design|sales|engineering|clinicians|the client)\b/i,
    mentoring: /\bmentor/i, mentorship: /\bmentor/i, coaching: /\bcoach|\bmentor/i,
    communication: /\bpresent(?:ed|ing)\b|communicat|\bauthored\b|\bdocumentation\b/i,
    ownership: /\bown(?:ed|ership)\b|\bprimary on-call\b|\bresponsib/i,
    teamwork: /\bteams?\b/i, 'problem solving': /\bresolv|\bdiagnos|\btroubleshoot/i,
    creativity: /\b(?:re)?design(?:ed)?\b|\binvent/i, 'customer success': /\bcustomer success\b|\b(?:customer|client)[- ]facing\b/i,
  };
  // Each employer of the experience section with the text of its bullets, in
  // CV order ("Meta<TAB>Dublin, Ireland" opens a role block).
  function jfBringsAt(lines, secs) {
    const out = []; let cur = null;
    lines.forEach((l, n) => {
      if (!/EXPERIENCE|EMPLOYMENT/.test(String(secs[n] || '').toUpperCase())) return;
      if (!JF_BUL.test(l) && /\t/.test(l)) {
        const co = l.split('\t')[0].trim();
        cur = out.find((r) => r.co === co) || null;
        if (!cur && co) { cur = { co, text: '' }; out.push(cur); }
        return;
      }
      if (cur && JF_BUL.test(l)) cur.text += ' ' + l.replace(JF_BUL, '').trim();
    });
    return out.filter((r) => r.text.trim());
  }
  function jfExcluded(term, o) {
    const t = String(term || '').trim();
    if (!t) return false;
    try {
      if (o && typeof o.isExcluded === 'function') return !!o.isExcluded(t);
      // The profile's own list (excluded_keywords) or the extension's store:
      // either one saying so is enough.
      if (o && Array.isArray(o.excluded) && o.excluded.length) {
        const k = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
        const T = root.KeywordTaxonomy; const id = (x) => { try { return T && T.keyOf ? T.keyOf(x) : k(x); } catch (e) { return k(x); } };
        if (o.excluded.some((e) => { const terms = [].concat(e && e.term ? [e.term] : [], e && Array.isArray(e.covers) ? e.covers : [], typeof e === 'string' ? [e] : []); return terms.some((x) => k(x) === k(t) || id(x) === id(t)); })) return true;
      }
      const S = root.KeywordExclusions;
      return !!(S && typeof S.isExcluded === 'function' && S.isExcluded(t));
    } catch (e) { return false; }
  }
  // THE SAME CV HOWEVER MANY TIMES IT RUNS (3.13.53). The hosted service
  // already ran this step, and the popup and the page run it again: each
  // pass raised a count the last one had settled, rebuilt the "Brings"
  // sentence from different words, and the live Dataiku CV changed between
  // runs. It now runs until its own output comes back unchanged.
  function jobscanFit(text, opts) {
    let r = jobscanFitOnce(text, opts);
    const all = r.changes.slice();
    for (let n = 0; n < 4; n++) {
      const next = jobscanFitOnce(r.text, opts);
      if (next.text === r.text) break;
      next.changes.forEach((c) => all.push(c));
      r = next;
    }
    return Object.assign({}, r, { changes: all });
  }
  function jobscanFitOnce(text, opts) {
    const o = opts || {};
    const ad = String(o.posting || o.jobDescription || '');
    // The "Brings ..." sentence is rebuilt below from what the CV still
    // lacks; an old one left in counted its own words as present, so each
    // run named different ones (3.13.53).
    const src = String(text || '').replace(/\r/g, '').replace(/[ \t]*\bBrings [^\n]*? (?:to the [^\n]*? role|experience from [^\n.]*?)\.(?=[ \t]*(?:\n|$))/g, '');
    const maxWords = o.maxWords || 990;
    const changes = [];
    if (ad.trim().length < 200 || src.length < 400) return { text: src, changes };
    let lines = src.split('\n');
    const isHead = (l) => JF_HEAD.test(String(l || '').trim()) && !/\d{4}/.test(l) && String(l).trim().split(/\s+/).length <= 5;
    const secOf = () => { const s = []; let cur = ''; lines.forEach((l, n) => { if (isHead(l)) cur = l.trim(); s[n] = cur; }); return s; };
    // One skill, one spelling: "Data modelling" and "Data modeling" both in
    // Skills (Terzo, 19 Dec 2026). The ad's spelling stays, the other goes.
    {
      const sk = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      const key = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ')
        .map((w) => w.replace(/is(?=ation|e$|ed$|ing$|er$)/, 'iz').replace(/ll(?=ing$|ed$|er$)/, 'l')).join(' ');
      const inAd = (t) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i').test(ad);
      const seen = new Map();
      for (let n = sk + 1; sk >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        const c = lines[n].indexOf(':');
        const pre = c >= 0 && c < 45 ? lines[n].slice(0, c + 1) : '';
        const items = (pre ? lines[n].slice(c + 1) : lines[n]).split(/\s*,\s*/).map((v) => v.trim());
        items.forEach((v, i) => { if (!v) return; const k = key(v); const was = seen.get(k); if (!was) { seen.set(k, { n, i, v }); return; }
          if (was.v.toLowerCase() === v.toLowerCase()) return;
          seen.set(k, { n, i, v, other: was }); });
      }
      const drop = [];
      seen.forEach((x) => { if (!x.other) return; const a = x.other, b = x; const lose = inAd(b.v) && !inAd(a.v) ? a : b; drop.push(lose); if (lose === a) changes.push('one spelling: "' + b.v + '" as the ad writes it'); else changes.push('one spelling: "' + a.v + '"'); });
      drop.sort((a, b) => b.n - a.n || b.i - a.i).forEach((d) => {
        const c = lines[d.n].indexOf(':'); const pre = c >= 0 && c < 45 ? lines[d.n].slice(0, c + 1) + ' ' : '';
        const items = (pre ? lines[d.n].slice(c + 1) : lines[d.n]).split(/\s*,\s*/).map((v) => v.trim());
        items.splice(d.i, 1);
        lines[d.n] = pre + items.filter(Boolean).join(', ');
      });
      if (drop.length) lines = lines.filter((l, n) => !(drop.some((d) => d.n === n) && /^[^:,]{1,45}:\s*$/.test(l)));
    }
    // Headline (line 2): the ad's title. Never touched here.
    let first = 0; while (first < lines.length && !lines[first].trim()) first++;
    // "Software Engineer - AI Product (London, United Kingdom)": the place is
    // no part of the title (Figma, 17 Dec 2026).
    if (lines[first + 1]) lines[first + 1] = jfNoPlace(lines[first + 1]);
    const headline = String(lines[first + 1] || '').trim();
    let adTitle = jfNoPlace(String(o.jobTitle || '').trim()) || headline.split(/\s+[|–—]\s+/)[0];
    // The headline lost the ad's territory upstream ("Customer Success Manager
    // II" for "... II - EMEA"): it gets it back, as Jobscan reads the title.
    if (JF_TERRITORY.test(adTitle) && headline && adTitle.toLowerCase() !== headline.toLowerCase() && adTitle.toLowerCase().startsWith(headline.toLowerCase())) {
      lines[first + 1] = lines[first + 1].replace(headline, adTitle);
      changes.push('headline keeps the territory');
    }
    // The headline lost the part of the title after a dash upstream
    // ("Global Solutions Architect" for "Global Solutions Architect - Cloud",
    // Rubrik live run 19 Dec 2026: Jobscan's job title match failed). The
    // whole title goes back; places were taken off it above.
    else if (headline && adTitle.length <= 70 && adTitle.toLowerCase() !== headline.toLowerCase() && adTitle.toLowerCase().startsWith(headline.toLowerCase())
      && /^\s+[-\u2013\u2014]\s+[A-Za-z0-9]/.test(adTitle.slice(headline.length)) && !/speaking\)?$/i.test(adTitle)) {
      lines[first + 1] = lines[first + 1].replace(headline, adTitle);
      changes.push('headline keeps the whole title');
    }
    // The headline is the ad's title alone: tools appended upstream ("Senior
    // Data Scientist – SQL & Python") go, as the hosted step writes it.
    {
      const hNow = String(lines[first + 1] || '').trim();
      const core = adTitle.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
      if (core && hNow.toLowerCase().startsWith(core.toLowerCase()) && /^\s+[–—]\s+\S/.test(hNow.slice(core.length))) {
        lines[first + 1] = lines[first + 1].replace(hNow, core);
        changes.push('headline is the title alone');
      }
    }
    // A spoken-language tag in the title ("Customer Success Manager - French
    // Speaking") stays in the headline only when his CV lists that language
    // (3.13.52): the headline never claims what the CV does not show.
    {
      const hNow = String(lines[first + 1] || '').trim();
      const lm = /\s*[-–—,(]\s*((?:[A-Z][a-z]+)(?:\s*(?:\/|and|&|or)\s*[A-Z][a-z]+)*)[- ]speaking\)?$/i.exec(hNow);
      if (lm) {
        const langAt = lines.findIndex((l) => /^LANGUAGES$/i.test(l.trim()));
        const spoken = langAt >= 0 ? lines.slice(langAt + 1, langAt + 4).join(' ') : '';
        const missing = lm[1].split(/\s*(?:\/|and|&|or)\s*/).filter((x) => !new RegExp('\\b' + x + '\\b', 'i').test(spoken));
        if (missing.length) { lines[first + 1] = lines[first + 1].replace(hNow, hNow.slice(0, lm.index).trim()); changes.push('headline drops an unbacked language'); }
      }
    }
    // An excluded term leaves the Skills rows, whichever step put it there:
    // four of the five live CVs of 18 Dec reached this step with
    // "Recruitment" already on them (3.13.53).
    {
      const sx = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      if (sx >= 0) for (let n = sx + 1; n < lines.length && !isHead(lines[n]); n++) {
        const at = lines[n].indexOf(':');
        if (at < 0) continue;
        const parts = lines[n].slice(at + 1).split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
        const kept = parts.filter((x) => !jfExcluded(x.replace(/\s*\([^)]*\)\s*/g, ' ').trim(), o));
        if (kept.length !== parts.length) {
          parts.filter((x) => !kept.includes(x)).forEach((x) => changes.push('excluded:' + x));
          lines[n] = lines[n].slice(0, at + 1) + ' ' + kept.join(', ');
        }
      }
    }
    // The ad's words this CV already shows (Skills rows and tools), counted.
    const sk = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
    const items = [];
    if (sk >= 0) for (let n = sk + 1; n < lines.length && !isHead(lines[n]); n++) {
      const body = lines[n].includes(':') ? lines[n].slice(lines[n].indexOf(':') + 1) : lines[n];
      body.split(/\s*,\s*/).map((x) => x.replace(/\s*\([^)]*\)\s*/g, ' ').trim()).filter((x) => x.length >= 2 && x.length <= 40).forEach((x) => items.push(x));
    }
    const adLow = ad.toLowerCase();
    const terms = [];
    const addTerm = (t) => { if (t && !jfExcluded(t, o) && !terms.some((x) => x.toLowerCase() === t.toLowerCase())) terms.push(t); };
    items.forEach((t) => { if (jfCount(ad, t) >= 2) addTerm(t); });
    // Ad words Jobscan weighs that the Skills rows may name another way.
    ['AI', 'Algorithms', 'Analytics', 'Collaboration', 'Customer Success', 'Data analysis', 'Data science', 'Analytical', 'Reliability', 'Automation', 'Research', 'Machine learning', 'Cross-functional'].forEach((t) => {
      if (jfCount(ad, t) >= 2 && (jfCount(src, t) >= 1 || (JF_SWAPS[t.toLowerCase()] || []).some(([re]) => re.test(src)))) addTerm(t);
    });
    const need = () => {
      const cvNow = lines.join('\n');
      return terms.map((t) => { const a = jfCount(ad, t), c = jfCount(cvNow, t); return { t, a, c, want: Math.min(a, 12) }; })
        .filter((x) => x.c < x.want).sort((x, y) => (y.want - y.c) - (x.want - x.c));
    };
    // (1) The summary: the ad's title when his roles back it, the ad's words, short.
    const sumAt = lines.findIndex((l) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT)$/i.test(l.trim()));
    if (sumAt >= 0) {
      let end = sumAt + 1; while (end < lines.length && !isHead(lines[end])) end++;
      const para = lines.slice(sumAt + 1, end).join(' ').replace(/\s+/g, ' ').trim();
      // The hosted summary sometimes comes back without its opening sentence
      // ("Background in software engineering. Rebuilt the PySpark...", Tines,
      // live run 18 Dec 2026: Jobscan 60, job title not found). Build it from
      // the CV's own roles: current title, years since the first role, employers.
      let ptxt = para; let seeded = false;
      // An engine opener "with 9+ years of experience in data pipelines" names a
      // field, not his employers: it is rebuilt the same way (website parity, 3.13.52).
      if (!/^(.+?)\s+with\s+\d+\+?\s+years?\s+of\s+experience\s+at\b/i.test(para)) {
        const seed = jfSeedOpener(lines, secOf());
        if (seed) { ptxt = seed; seeded = true; }
      }
      const m = /^(.+?)\s+with\s+(\d+\+?\s+years?\b[^.]*\.)\s*/i.exec(ptxt);
      if (m) {
        const opener = jfOpener(adTitle);
        const was = m[1].trim();
        let lead = opener || (/\b(?:customer|client|account|success|support|onboarding|implementation|sales)\b/i.test(adTitle) ? 'Customer-facing Solutions Architect and Software Engineer' : was);
        // The ad's body may name the role another way ("As a Backend Engineer on
        // the Trust & Safety team"); Jobscan then takes that as the job title.
        // It joins the opener when a role he held backs it.
        {
          const am = /\bAs an?\s+((?:[A-Z][A-Za-z+#/-]*\s+){0,3}(?:Engineer|Developer|Architect|Analyst|Scientist|Consultant|Manager))\b/.exec(ad);
          const alt = am ? am[1].trim() : '';
          const core = (t) => t.toLowerCase().replace(/^(?:(?:senior|junior|intermediate|associate|lead|staff|principal|sr\.?|jr\.?)\s+)+/, '');
          // One role in two spellings is one role: "Fullstack Software Engineer
          // and Fullstack Engineer", "GenAI Engineer and Generative AI Engineer"
          // (Dataiku, 3.13.52).
          // A level is no other role: "Software Engineer II and Fullstack Software
          // Engineer" (Klaviyo, 19 Dec 2026) is one role, the body's fuller name (3.13.60).
          const wordsOf = (t) => t.toLowerCase().replace(/\bgen ?ai\b/g, 'generative ai').replace(/\bfull[- ]stack\b/g, 'fullstack').replace(/\bback[- ]end\b/g, 'backend').replace(/\bfront[- ]end\b/g, 'frontend').split(/[^a-z0-9+#]+/).filter((w) => w && !/^(?:i{1,3}|iv|[1-4])$/.test(w));
          const within = (a, b) => wordsOf(a).every((w) => wordsOf(b).includes(w));
          const same = alt && (within(alt, lead) || within(lead, alt));
          if (alt && !new RegExp('\\b' + jfEsc(alt) + '\\b', 'i').test(lead) && !new RegExp('\\b' + jfEsc(alt) + '\\b', 'i').test(adTitle) && JF_HELD.some(([re]) => re.test(alt))) {
            // Same role: the opener takes the body's spelling, the headline keeps the title's.
            const nested = core(alt).includes(core(lead)) || core(lead).includes(core(alt));
            if (same && !nested) lead = alt;
            else if (!same && !nested && lead.split(/\s+/).length <= 4) lead = lead + ' and ' + alt;
          }
        }
        const rest = ptxt.slice(m[0].length).trim();
        // Keep the first proof sentence only when no bullet already says it.
        const work = lines.filter((l) => JF_BUL.test(l)).join(' ').toLowerCase();
        const sents = rest.split(/(?<=\.)\s+/).filter(Boolean);
        const keep = sents.filter((s) => !/^Brings /.test(s)).filter((s) => { const k = s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(0, 7).join(' '); return k.length > 10 && !work.replace(/[^a-z0-9 ]+/g, ' ').includes(k); }).slice(0, 1);
        let sum = lead + ' with ' + m[2].trim() + (keep.length ? ' ' + keep.join(' ') : '');
        // A built opener gets the best-fitting bullet as its proof below; the
        // placeholder only holds its place and never survives.
        const JF_HOLD = 'Proof to follow.';
        if (!keep.length) sum += ' ' + JF_HOLD;
        const initials = (t) => t.split(/[\s-]+/).map((w) => w.charAt(0)).join('').toUpperCase();
        // Nouns only: "Brings analytical" does not read, nor a hyphenated
        // adjective ("Brings cross-functional", "customer-facing", 18 Dec 2026).
        // Only what his roles show (3.13.53). The ad's skills go on the Skills
        // rows without proof (Jobscan rule, 17 Dec 2026), never into a claim:
        // "Brings contact center" or "Brings recruitment" (the ad's equal
        // opportunity text) named a word only those rows held. A word his
        // bullets, roles or projects name, or a way of working he confirmed,
        // may be named; one he excluded on the website never is.
        const secs = secOf();
        const body = lines.filter((l, n) => !isHead(l) && secs[n] && !SKILLS_HEAD.test(secs[n].toUpperCase()) && !/^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|PERSONAL STATEMENT|LANGUAGES?|CERTIFICATIONS?)$/i.test(secs[n])).join('\n');
        const WAYS = /^(?:collaboration|ownership|leadership|coaching|mentoring|mentorship|communication|creativity|problem solving|teamwork|customer success)$/i;
        const all = need().filter((x) => (WAYS.test(x.t) || jfCount(body, x.t) >= 1) && !jfExcluded(x.t, o)).filter((x) => !jfRe(x.t, '').test(sum) && !/^[A-Za-z-]+(?:al|ous|ive|ible|able|ic|ed|ful)$/i.test(x.t) && !/^[a-z]+-[a-z]+ing$/i.test(x.t) && !/^[a-z]+-(?:driven|oriented|focused|based|minded|facing|centric|first|led|level|scale)$/i.test(x.t)
          // The keyword step may hand it back unhyphenated ("cross Functional",
          // live GoCardless run, 3.13.52): the last word decides.
          && !/^[a-z]+\s+(?:[a-z]+(?:al|ous|ive|ic|ful)|driven|oriented|focused|based|minded|facing|centric)$/i.test(x.t)).map((x) => x.t);
        // One form of a word: "go-to-market" or "GTM", never both.
        // No tools and no traits in the sentence (Atom, 17 Dec 2026: "Brings
        // collaboration, analytics, dagster, growth mindset..." read as an
        // unbacked list). Tools stay on the Skills rows; a tool is a word the
        // ad capitalises mid-sentence ("with Dagster").
        const isTool = (t) => !/\s/.test(t) && /^[a-z]/i.test(t) && !/^[A-Z]{2,}$/.test(t) && new RegExp('[a-z,;(]\\s+' + jfEsc(t.charAt(0).toUpperCase() + t.slice(1)) + '\\b').test(ad) && !new RegExp('[a-z]\\s+' + jfEsc(t.toLowerCase()) + '\\b').test(ad);
        const trait = /\b(?:mindset|attitude|passion|passionate|curiosity|self-starter|hungry|grit|humble|growth)\b/i;
        const taxTool = (t) => { try { const T = root.KeywordTaxonomy; return !!(T && T.categoryOf && AD_TOOL_KIND.has(T.categoryOf(t))); } catch (e) { return false; } };
        const left = all.filter((t, k) => !(/^[A-Z]{2,5}$/.test(t) && all.some((u, j) => j !== k && /\s|-/.test(u) && initials(u) === t)))
          .filter((t) => !isTool(t) && !taxTool(t) && !trait.test(t))
          // Nouns, not tasks: "Brings ... solve complex problems" (Tines, 18 Dec 2026).
          .filter((t) => !/^(?:solve|build|drive|manage|lead|deliver|work|create|develop|evaluate|identify|ensure|support|help|own|partner|collaborate|communicate|influence|prioriti[sz]e|troubleshoot|educate|resolve|negotiate)\b/i.test(t))
          // A bare acronym or modifier is not a noun: "Brings GTM", "Brings
          // go-to-market" read as "Brings go-to-market (GTM) experience" (3.13.52).
          .filter((t, k, a) => !(/^GTM$/i.test(t) && a.some((u) => /^go[- ]to[- ]market$/i.test(u))))
          .map((t) => (/^(?:GTM|go[- ]to[- ]market)$/i.test(t) ? 'go-to-market (GTM) experience' : t)).slice(0, 4);
        // The role, not its team or language tag: "the Customer Success Manager
        // role", never "the Customer Success Manager - French Speaking role" (3.13.52).
        const shortTitle = adTitle.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+[-–—]\s+.*$/, '').replace(/\s+/g, ' ').replace(/\s+([,;])/g, '$1').trim();
        const andJoin = (x) => (x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0]);
        const low = (t) => (/^[A-Z]{2,}|^[A-Z][a-z]*[A-Z]/.test(t) || /^(?:Customer Success)$/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
        // A word the Skills rows already spell keeps that spelling ("Snowflake", never "snowflake").
        const skForm = (t) => items.find((v) => v.toLowerCase() === t.toLowerCase()) || t;
        // Where he did it, or not at all (Max, 19 Dec 2026: "Brings research
        // to the Lead Data Analyst role" and "Brings pre-sales to the ...
        // role" read as generic). Each word names the employers whose bullets
        // show it; a word no role shows goes, and with none left the sentence
        // goes too.
        const atWork = jfBringsAt(lines, secs);
        let named = left;
        let from = '';
        if (atWork.length) {
          const cos = [];
          const reOf = (t) => JF_WAYS_AT[t.toLowerCase()] || jfRe(t.replace(/ experience$/i, ''), '');
          named = left.filter((t) => {
            const hit = atWork.filter((r) => reOf(t).test(r.text)).map((r) => r.co);
            hit.forEach((c) => { if (!cos.includes(c)) cos.push(c); });
            return hit.length > 0;
          }).slice(0, 3);
          // The roles that show every word named come first ("research and
          // collaboration ... from Meta", not "from Meta and Accenture" when
          // Accenture shows only one of them).
          const all = atWork.filter((r) => named.every((t) => reOf(t).test(r.text))).map((r) => r.co);
          const order = (all.length ? all : atWork.map((r) => r.co).filter((c) => cos.includes(c))).slice(0, 2);
          from = order.length ? ' experience from ' + andJoin(order) : '';
          if (!from) named = [];
        }
        const nameOf = (t) => (from ? t.replace(/ experience$/i, '') : t);
        // "to the <title> role" only when the opener names another title
        // (Airbnb: "Software Engineer with ..." for a Staff Software Engineer
        // ad); otherwise it repeats the opener, and its words cost a bullet
        // under the 990-word cap (Rubrik, 19 Dec 2026).
        const toRole = !from || !sum.toLowerCase().startsWith(shortTitle.toLowerCase() + ' with ') ? ' to the ' + shortTitle + ' role' : '';
        if (named.length && shortTitle) sum += ' Brings ' + andJoin(named.map(low).map((t) => nameOf(/^[a-z]/.test(t) && /^[A-Z]/.test(skForm(t)) && isTool(skForm(t)) ? skForm(t) : t))) + from + toRole + '.';
        // "working with Python, SQL and Tableau" on every CV whatever the job
        // (17 Dec 2026): the tools are the ad's, most named first, and only
        // ones his bullets show at work.
        {
          // His jobs' bullets only: a project's stack line is no job done with
          // the tool ("working with Kafka" from SignalDesk alone, Terzo 19 Dec 2026).
          const secW = secOf();
          const bul = lines.filter((l, n) => JF_BUL.test(l) && /EXPERIENCE|EMPLOYMENT|WORK HISTORY/i.test(secW[n] || '')).join('\n');
          const firm = String(o.company || '').trim().toLowerCase();
          // Tools, not fields: "working with Data Science, SQL and Python" (Monzo, 18 Dec 2026).
          // A kind of work is not a tool: "working with backend" (Scale AI, 19 Dec 2026).
          const tl = adTools(ad, o.company).filter((t) => t.toLowerCase() !== firm && !/^(?:AI|ML|GenAI|Git|Excel|Office|Make)$/i.test(t) && !JF_NOT_TOOL.test(t) && (/^\S+$/.test(t) || taxTool(t)) && !/^(?:data science|machine learning|statistics|analytics|data analysis|software engineering|data engineering)$/i.test(t))
            .map((t, n) => ({ t, c: jfCount(ad, t), n })).filter((x) => x.c >= 1 && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(x.t) + '(?![A-Za-z0-9+#])', 'i').test(bul))
            .sort((a, b) => b.c - a.c || a.n - b.n).slice(0, 3).map((x) => x.t);
          // Only tools his bullets prove: earlier steps may already have put the
          // ad's tools on the Skills rows (Toast, 18 Dec 2026: Kotlin, DynamoDB).
          // One ad tool still beats three the ad never names.
          // 3.13.51 (server parity, Lovable 7c7e359): only a tool stays in
          // "working with": one the ad's tool list or the taxonomy knows, never
          // a bare AI/ML ("working with AI, Training and Cross-functional"),
          // never a field.
          {
            const now0 = (/, working with ([^.]+)\./.exec(sum) || [])[1] || '';
            if (now0) {
              const adT = new Set(adTools(ad, o.company).map((t) => String(t).toLowerCase()));
              const parts = now0.split(/,\s*|\s+and\s+/).map((w) => w.trim()).filter(Boolean);
              const atJob = (w) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(w) + '(?![A-Za-z0-9+#])', 'i').test(bul);
              const kept = parts.filter((w) => !/^(?:AI|ML|GenAI)$/i.test(w) && !JF_FIELD.test(w) && !JF_NOT_TOOL.test(w) && (adT.has(w.toLowerCase()) || taxTool(w)) && atJob(w));
              if (kept.length !== parts.length) { sum = kept.length ? sum.replace(/(, working with )([^.]+?)\./, (m0, a) => a + andJoin(kept) + '.') : sum.replace(/, working with [^.]+\./, '.'); changes.push('working with names tools only'); }
            }
          }
          const nowW = (/working with ([^.]+)\./.exec(sum) || [])[1] || '';
          const nowAd = nowW.split(/,\s*|\s+and\s+/).some((w) => w.trim() && jfCount(ad, w.trim()) > 0);
          // 3.13.49 (server parity, Lovable 916fd94): an opener built from the
          // roles carries no tools of its own, so it names the ad's tools the
          // bullets prove, or none.
          if (!nowW && tl.length) {
            const s2 = sum.replace(/^([^.]*?years? of experience at [^.]*?)\./, (m0, a) => a + ', working with ' + andJoin(tl) + '.');
            if (s2 !== sum) { sum = s2; changes.push('opener names the ad tools at work'); }
          } else if (tl.length >= 2 || (tl.length === 1 && !nowAd)
            // Some of the ad's tools at work, beside ones it never names
            // ("working with Python, SQL and Tableau" for a Python-only ad,
            // Terzo 19 Dec 2026): only the ad's stay.
            || (tl.length && nowW.split(/,\s*|\s+and\s+/).some((w) => w.trim() && jfCount(ad, w.trim()) === 0)))
            sum = sum.replace(/(years? of experience[^.]*?, working with )([^.]+?)\./, (m0, a) => a + andJoin(tl) + '.');
          // No tool of the ad's at work in his bullets, and the ones there now are
          // none of the ad's ("Python, SQL and Tableau" on a Tines CSM CV, 18 Dec
          // 2026): the clause goes rather than claim tools the job never asks for.
          else if (!tl.length && nowW && !nowAd) {
            sum = sum.replace(/, working with [^.]+\./, '.');
            changes.push('no tools the ad never names');
          }
          {
            const s3 = jfOpenerAreas(sum, ad, bul, adTitle);
            if (s3 !== sum) { sum = s3; changes.push('opener names the ad work he did'); }
          }
        }
        // The proof sentence is the work closest to this ad: the dementia
        // product led a Customer Success Manager CV (Stripe, 17 Dec 2026).
        {
          const titleW = shortTitle.split(/[\s,/&-]+/).filter((w) => w.length > 3 && !/^(?:senior|junior|lead|staff|principal|associate|with|team)$/i.test(w));
          const pool = terms.concat(adTools(ad, o.company)).concat(titleW);
          try { const T = root.KeywordTaxonomy; if (T && typeof T.sweep === 'function') T.sweep(ad, 60).forEach((h) => pool.push(h.label)); } catch (e) {}
          if (/\bcustomer|\bclient/i.test(shortTitle)) pool.push('client', 'customer', 'stakeholder', 'presented');
          // Weighted by how often the ad says it: the ad's main themes decide,
          // not a word its company blurb names once.
          const tw = new Set(titleW.map((w) => w.toLowerCase()));
          const adWork = jfAdWork(ad);
          // The work the ad keeps coming back to, in Max's words as well as the
          // ad's: "5 pre-sales bids ... to client CTOs" is the proof for a deal
          // desk, a CSM or a solutions architect job though no ad says "bids"
          // (Vercel, PagerDuty, Asana, 18 Dec 2026).
          const themeW = JF_THEMES.map(([a, c]) => [Math.min((adWork.match(a) || []).length, 20) / 2, c]).filter((x) => x[0] >= 1.5);
          const fitOf = (t) => { const seen = new Set(); let n = 0; pool.forEach((w) => { const k = String(w).toLowerCase(); if (!seen.has(k) && jfRe(w, '').test(t)) { seen.add(k); n += tw.has(k) ? 5 : Math.min(jfCount(adWork, w), 5); } }); themeW.forEach(([w, c]) => { if (c.test(t)) n += w; }); return n; };
          const sents = sum.split(/(?<=\.)\s+/);
          const pi = sents.findIndex((x, n) => n > 0 && !/^Brings /.test(x));
          if (pi > 0) {
            let co = ''; const cand = [];
            const sec = secOf();
            lines.forEach((l, n) => {
              if (!/EXPERIENCE|EMPLOYMENT/.test(sec[n] || '')) return;
              if (!JF_BUL.test(l) && /\t/.test(l)) co = l.split('\t')[0].trim();
              // Teaching and mentoring are no proof of the job itself.
              if (JF_BUL.test(l) && !/^(?:mentor|train|coach|taught|chaired)/i.test(l.replace(JF_BUL, '').trim())) cand.push({ b: l.replace(JF_BUL, '').trim(), co });
            });
            // The words the summary will keep: the first clause, or two when
            // the figure is in the second.
            const clauseOf = (b) => { const parts = String(b).split(/(?<=[A-Za-z0-9)])\.\s+(?=[A-Z])/)[0].replace(/\.$/, '').split(/,\s+(?=[a-z])/); let cl = parts[0]; if (!JF_FIGURE.test(cl) && parts[1] && JF_FIGURE.test(parts[1]) && (cl + ', ' + parts[1]).split(/\s+/).length <= 34) cl += ', ' + parts[1];
              // A short clause keeps the "-ing" clause that says for whom
              // ("five pre-sales bids, ... presenting proposed solutions to client CTOs").
              else if (cl === parts[0] && parts[1] && cl.split(/\s+/).length < 12 && /^[a-z]+ing\b/.test(parts[1]) && (cl + ', ' + parts[1]).split(/\s+/).length <= 26) cl += ', ' + parts[1];
              return cl; };
            // The best bullet whose clause reads as a sentence (7+ words): a
            // short top clause ("Rewrote internal tools using React") must not
            // leave the summary with no proof at all (Contentful, 18 Dec 2026).
            const ranked = cand.map((x, k) => ({ x, k, f: fitOf(clauseOf(x.b)) + (JF_FIGURE.test(clauseOf(x.b)) ? 3 : 0) })).sort((a, b) => b.f - a.f || a.k - b.k);
            const best = ranked.find((r) => clauseOf(r.x.b).split(/\s+/).length >= 7) || ranked[0];
            // An AI or machine learning ad keeps the AI proof he already leads with.
            // When AI is only the product a customer or commercial job sells
            // (PagerDuty CSM, 18 Dec 2026), the job's own theme decides.
            const held = sents[pi] === JF_HOLD;
            const aiN = jfAiCount(ad);
            const aiJob = aiN >= 6 && (/\b(?:AI|ML|machine learning|data|engineer\w*|scientist|research\w*|developer)\b/i.test(shortTitle) || JF_THEMES.every(([a]) => (adWork.match(a) || []).length <= aiN));
            const aiAd = aiJob && /\b(?:AI|NLP|machine learning)\b/.test(sents[pi]);
            // An AI or machine learning job whose summary does not lead with AI
            // work: his AI and NLP achievement is the proof, not the backend
            // bullet (live Dataiku GenAI Engineer, website parity, 3.13.52).
            const AI_WORK = /\b(?:AI|NLP|artificial intelligence|natural language processing|machine learning)\b/;
            const aiBest = aiJob && !aiAd ? (cand.map((x, k) => ({ x, k, f: fitOf(clauseOf(x.b)) + (JF_FIGURE.test(clauseOf(x.b)) ? 3 : 0) })).filter((y) => AI_WORK.test(clauseOf(y.x.b))).sort((a, b) => b.f - a.f || a.k - b.k)[0] || {}).x || null : null;
            // The proof already in the summary is scored like the bullet it
            // came from (3.13.53): read bare, it lost the figure bonus and was
            // swapped on the next run for a bullet a rewording had just raised
            // (Samsara Senior Data Engineer: the regulatory feed, then the
            // stakeholder groups, 18 Dec 2026).
            const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
            const proofKey = (t) => String(t || '').replace(/^At [^,]+,\s*/, '').toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g, (w) => String(NUMW[w])).replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).slice(1, 9).join(' ');
            const curKey = proofKey(sents[pi]);
            const inc = !held && curKey.split(' ').length >= 6 ? ranked.find((r) => proofKey(clauseOf(r.x.b)) === curKey) : null;
            const curF = inc ? Math.max(inc.f, fitOf(sents[pi])) : fitOf(sents[pi]);
            if (aiBest) {
              const cl = clauseOf(aiBest.b).replace(/\bartificial intelligence and natural language processing\b/i, 'AI and natural language processing (NLP)');
              sents[pi] = (aiBest.co ? 'At ' + aiBest.co + ', ' + cl.charAt(0).toLowerCase() + cl.slice(1) : cl) + '.';
              sum = sents.join(' ');
            } else
            if (best && !aiAd && (held || best.f > curF * 1.25 + 2)) {
              const cl = clauseOf(best.x.b);
              if (held || cl.split(/\s+/).length >= 7) {
                // A present-tense bullet of the current role ("Build and own ...")
                // reads in the past after "At Meta," like every other proof (3.13.52).
                const PRES = Object.assign({ build: 'built', design: 'designed', develop: 'developed', deliver: 'delivered', drive: 'drove', create: 'created', write: 'wrote', ship: 'shipped', mentor: 'mentored' }, JF_PAST);
                const verb = (cl.charAt(0).toLowerCase() + cl.slice(1))
                  .replace(/^(build|design|develop|deliver|drive|create|write|ship|mentor|own|manage|maintain|operate|support|run|lead)(?: and (build|design|develop|deliver|drive|create|write|ship|mentor|own|manage|maintain|operate|support|run|lead))?\b/, (m0, a, b) => PRES[a] + (b ? ' and ' + PRES[b] : ''))
                  .replace(/^(\w+ed|built|led|wrote|ran) and (own|manage|maintain|operate|support|run|lead)\b/, (m0, a, v) => a + ' and ' + (JF_PAST[v] || v));
                sents[pi] = (best.x.co ? 'At ' + best.x.co + ', ' + verb : cl) + '.';
                sum = sents.join(' ');
              }
            }
          }
        }
        sum = sum.replace(/\s*Proof to follow\./, '').replace(/\s+/g, ' ').trim();
        if (sum !== para) {
          lines.splice(sumAt + 1, end - sumAt - 1, sum, '');
          changes.push('summary');
        }
      }
    }
    // (2) The ad's words as often as the ad says them: honest rewordings in bullets.
    for (const x of need()) {
      const swaps = JF_SWAPS[x.t.toLowerCase()];
      if (!swaps) continue;
      let c = x.c;
      for (const [re, to] of swaps) {
        if (c >= x.want) break;
        for (let n = 0; n < lines.length && c < x.want; n++) {
          if (!JF_BUL.test(lines[n])) continue;
          if (!re.test(lines[n])) continue;
          // Once per bullet: the hosted step may have reworded it already
          // ("data science data science model enhancements", live run 18 Dec 2026).
          if (jfCount(lines[n], x.t) > 0) continue;
          const next = lines[n].replace(re, to);
          if (next === lines[n] || jfCount(next, x.t) <= jfCount(lines[n], x.t)) continue;
          c += jfCount(next, x.t) - jfCount(lines[n], x.t);
          lines[n] = next; changes.push('reworded:' + x.t);
        }
      }
    }
    // The ad's hard skills Jobscan lists that no row names yet (Max, 17 Dec
    // 2026: the ad's hard skills go on Skills, no proof needed). Named tools
    // join the tools row, methods the methods row; never the employer.
    const adSk = jfSkillAd(ad, o.company);
    {
      const ad = adSk;
      const T = root.KeywordTaxonomy;
      const firm = String(o.company || '').trim().toLowerCase();
      const parent = (/\bpart of ([A-Z][A-Za-z0-9]+)|\bacquired by ([A-Z][A-Za-z0-9]+)/.exec(ad) || []).slice(1).filter(Boolean).map((x) => x.toLowerCase());
      const cvNow = lines.join('\n');
      const has = (t) => jfRe(t, '').test(cvNow);
      const want = [];
      // Named business tools too (Salesforce, Looker, NetSuite): Jobscan lists them as hard skills.
      const TECH = /^(?:Data Engineering|Machine Learning|Cloud & DevOps|Programming|Databases|Tools & Platforms|Analytics & Reporting)$/;
      // "our largest GTM segments" is not the product Segment: the ad must write
      // the name itself, capital and all (Datadog, 22 Dec 2026).
      const wordNotTool = (name) => /^(?:Segment|Heap)$/.test(name) && !new RegExp('[a-z,(/&]\\s*' + name + '\\b(?!\\s+[A-Z])').test(ad);
      try {
        if (T && typeof T.sweep === 'function') T.sweep(ad, 80).forEach((h) => {
          const cat = typeof T.categoryOf === 'function' ? T.categoryOf(h.label) : null;
          if (!cat || !TECH.test(cat) || h.label.length < 3 || /^(?:Make|R|C|Go|Rust)$/.test(h.label)) return;
          if (h.label.toLowerCase() === firm || parent.includes(h.label.toLowerCase()) || new RegExp('\\b' + jfEsc(h.label) + '\\b', 'i').test(firm)) return;
          if (/\bagents?\b/i.test(h.label)) return;
          if (wordNotTool(h.label)) return;
          const lab = jfAdSpelling(h.label, ad);
          if (!has(h.label) && !has(lab)) want.push({ t: lab, tool: /^[A-Z][A-Za-z0-9.+#]*$/.test(lab) && !/\s/.test(lab) });
        });
      } catch (e) {}
      // Words Jobscan lists as skills that no tool list names; the ad's own form is used.
      [[/\bMLOps\b/i, true], [/\bB2C\b/, false], [/\bB2B\b/, false], [/\bpricing\b/i, false], [/\bforecast(?:s|ing)?\b/i, false, 'Forecasting'],
        [/\bproduct usage\b/i, false], [/\breinforcement learning\b/i, false], [/\bneural networks?\b/i, false], [/\bprogramming skills\b/i, false],
        [/\bmath(?:ematics)?\b/i, false], [/\bcomputer vision\b/i, false], [/\bdata visuali[sz]ation\b/i, false], [/\bdata modell?ing\b/i, false],
        [/\bETL\b/, true], [/\bpragmatic\b/i, false], [/\blarge language models?\b/i, false], [/\bLLMs?\b/, true],
        [/\bgenerative AI\b/i, false], [/\bstatistical analysis\b/i, false], [/\bdata quality\b/i, false], [/\bunit testing\b/i, false],
        [/\bsystem design\b/i, false], [/\bAPIs?\b/, true], [/\bmicroservices\b/i, false], [/\bstakeholder management\b/i, false],
        // Named in the ad's own form, which Jobscan reads literally.
        [/\bC\/C\+\+/, true], [/\bHive\b/, true], [/\bAI\/ML\b/, true], [/\bGCP\b/, true], [/\bK8s\b/, true], [/\bJS\b/, true], [/\bdata warehouse\b/i, false],
        // Strategy, operations and business ads.
        [/\bmanagement consulting\b/i, false], [/\bbusiness analytics\b/i, false], [/\bbusiness strategy\b/i, false], [/\bidentify trends\b/i, false],
        [/\buser research\b/i, false], [/\bfintech\b/i, false], [/\bmarket research\b/i, false], [/\bcompetitive analysis\b/i, false],
        [/\bfinancial model(?:l)?ing\b/i, false], [/\bproduct strategy\b/i, false], [/\bstrategic planning\b/i, false], [/\bbudgeting\b/i, false],
        [/\bdata storytelling\b/i, false], [/\bprocess improvement\b/i, false], [/\broot cause analysis\b/i, false], [/\bproduct roadmaps?\b/i, false],
        [/\bExcel\b/, true], [/\bLooker\b/, true], [/\bdbt\b/, true], [/\bSnowflake\b/, true], [/\bBigQuery\b/, true], [/\bJira\b/, true],
        // Soft skills in the ad's own words (counted literally by Jobscan).
        [/\bexcellent (?:written|verbal|oral)? ?communication\b/i, false], [/\b(?:written|verbal|oral) communication skills\b/i, false],
        [/\bcollaborative\b/i, false], [/\bcreative\b/i, false], [/\bcuriou(?:s|sity)\b/i, false], [/\bdetail[- ]oriented\b/i, false],
        [/\bself[- ]starter\b/i, false], [/\bcritical thinking\b/i, false], [/\binterpersonal skills\b/i, false], [/\bpresentation skills\b/i, false],
        [/\btime management\b/i, false], [/\badaptab(?:le|ility)\b/i, false], [/\bproactive\b/i, false], [/\bresourceful\b/i, false],
        // One-word skills Jobscan lists, in the ad's form (17 Dec 2026).
        [/\bquoting\b/i, false], [/\blicensing\b/i, false], [/\bprocurement\b/i, false], [/\btroubleshooting\b/i, false], [/\btroubleshoot\b/i, false],
        [/\bscripting\b/i, false], [/\bdebugging\b/i, false], [/\binvoicing\b/i, false], [/\bnegotiation\b/i, false], [/\breconciliations?\b/i, false],
        [/\bprototyping\b/i, false], [/\bbilling\b/i, false], [/\bscheduling\b/i, false],
        // Compliance and business acronyms, as the ad writes them.
        [/\bSOC ?2\b/, true], [/\bSOC\b(?! ?2)/, true], [/\bGRC\b/, true], [/\bSOX\b/, true], [/\bGDPR\b/, true], [/\bHIPAA\b/, true], [/\bPCI(?:[- ]DSS)?\b/, true],
        [/\bKPIs?\b/, true], [/\bOKRs?\b/, true], [/\bSLAs?\b/, true], [/\bCRM\b/, true], [/\bERP\b/, true],
        [/\blistening\b/i, false], [/\bcoachable\b/i, false], [/\bwork autonomously\b/i, false], [/\bresilien(?:t|ce)\b/i, false], [/\bempath(?:y|etic)\b/i, false], [/\borgani[sz]ed\b/i, false], [/\b(?:MS|Microsoft) (?:Excel|Office|PowerPoint|Word|Power BI)\b/, true],
        // Soft skills as Jobscan names them.
        [/\b(?:verbal and written|written and verbal) communication skills\b/i, false], [/\bcritical thinking skills\b/i, false], [/\borgani[sz]ational skills\b/i, false],
        [/\bability to work independently\b/i, false], [/\bwork independently\b/i, false], [/\bmanage multiple projects\b/i, false], [/\bcritical thinker\b/i, false],
        [/\bcreative problem[- ]solver\b/i, false], [/\bproblem[- ]solver\b/i, false], [/\bpositive attitude\b/i, false], [/\bwork cross[- ]functionally\b/i, false],
        [/\bresolve issues\b/i, false], [/\bidentifying opportunities\b/i, false], [/\battention to detail\b/i, false], [/\bteam player\b/i, false],
        [/\bself[- ]motivated\b/i, false], [/\bmultitask(?:ing)?\b/i, false], [/\bsound judge?ment\b/i, false], [/\boperational excellence\b/i, false],
        [/\bstrategic thinking\b/i, false], [/\bproblem[- ]solving skills\b/i, false], [/\bhigh agency\b/i, false], [/\bstructured thinking\b/i, false],
        // One-word skills Jobscan lists in business and customer-facing ads.
        [/\bprocurement\b/i, false], [/\btroubleshoot(?:ing)?\b/i, false], [/\bdemonstrations?\b/i, false, 'Demonstrations'], [/\boutreach\b/i, false],
        [/\bconfidentiality\b/i, false], [/\bpre-?sales\b/i, false, 'Pre-sales'], [/\bnegotiation\b/i, false], [/\bprospecting\b/i, false],
        [/\bdocumentation\b/i, false], [/\bmentoring\b/i, false], [/\bdebugging\b/i, false], [/\bscripting\b/i, false], [/\bbenchmarking\b/i, false],
        [/\bability to collaborate\b/i, false], [/\binteracting with customers\b/i, false], [/\b(?:exercise )?sound judg(?:e)?ment\b/i, false],
        // Customer, leadership and engineering phrases Jobscan lists (Datadog, Stripe, Samsara, GitLab, Intercom, 17 Dec 2026).
        [/\bbuild(?:ing)? (?:strong )?relationships\b/i, false, 'Build relationships'], [/\badvocacy\b/i, false], [/\bbusiness reviews\b/i, false],
        [/\brelationship management\b/i, false], [/\bbilingual\b/i, false], [/\bmeticulous\b/i, false], [/\bprovide guidance\b/i, false],
        [/\btechnical experience\b/i, false], [/\bfailure modes\b/i, false], [/\bsolving problems\b/i, false], [/\bmanage a team\b/i, false],
        [/\brecruitment\b/i, false], [/\bcompetitive landscape\b/i, false], [/\boperational support\b/i, false], [/\bRuby on Rails\b/, true],
        [/\bcross-functional teams?\b/i, false],
        [/\bhighly competitive\b/i, false], [/\bconsistent\b/i, false], [/\bprioriti[sz]ing\b/i, false],
        // Five new ads scanned once each (MongoDB, Figma, Squarespace, Airtable, 17 Dec 2026).
        [/\bMCP\b/, true], [/\bmarketing\b[\s\S]*\bmarketing\b/i, false, 'Marketing'], [/\bcustomer[- ]centric\b/i, false], [/\bstoryteller\b/i, false], [/\bstorytelling\b/i, false],
        [/\bbrainstorming\b/i, false], [/\bsupportive\b/i, false], [/\bcommitted\b/i, false], [/\bability to lead\b/i, false], [/\bpersonal connections?\b/i, false],
        [/\bshipping (?:[a-z-]+ )?(?:features|products|software|code)\b/i, false, 'Shipping features'], [/\bobjection handling\b/i, false], [/\bwhiteboarding\b/i, false],
        // Okta, Databricks, Robinhood, Reddit, Affirm (17 Dec 2026): acronyms, the ad's verb phrases and traits Jobscan lists.
        [/\bLDAP\b/, true], [/\bSSL\b/, true], [/\bTLS\b/, true], [/\bSSO\b/, true], [/\bSAML\b/, true], [/\bOAuth\b/, true], [/\bUI\b/, true], [/\bUX\b/, true], [/\bREST\b/, true],
        [/\beducate customers\b/i, false], [/\btroubleshoot issues\b/i, false], [/\bbest practices?\b/i, false], [/\binstrumentation\b/i, false], [/\bmentorship\b/i, false],
        [/\bdecision[- ]making\b/i, false, 'Decision making'], [/\bpersistence\b/i, false], [/\bpatience\b/i, false], [/\bdependable\b/i, false], [/\bsocial impact\b/i, false],
        [/\blarge[- ]scale distributed systems\b/i, false],
        // Platform and agent ads (Terzo Agent Platform, 19 Dec 2026): the ad's
        // own terms Max listed as missing.
        [/\bdistributed systems\b/i, false], [/\bcloud[- ]native\b/i, false], [/\bevent[- ]driven (?:systems|architectures?)\b/i, false],
        [/\bworkflow engines?\b/i, false], [/\bstate machines?\b/i, false], [/\bagent orchestration\b/i, false], [/\bknowledge graphs?\b/i, false],
        [/\bdistributed,? (?:cloud[- ]native )?(?:environments|systems)\b/i, false, 'Distributed systems'], [/\brelational (?:and non[- ]?relational )?(?:data ?stores|databases)\b/i, false],
        [/\bAzure Service Bus\b/, true], [/\bdistributed compute frameworks?\b/i, false]].forEach(([re, tool, label]) => {
        const m = re.exec(ad);
        if (!m) return;
        if (new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(m[0]) + '(?![A-Za-z0-9])', 'i').test(cvNow)) return;
        const raw = label || m[0];
        const t = /^[a-z]/.test(raw) ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
        want.push({ t, tool, cur: true });
      });
      // Every skill name Jobscan has listed in a real report (70 reports, 333
      // names, 17-18 Dec 2026) that this ad writes word for word: Jobscan reads
      // the same names in every ad, so one list beats learning them ad by ad
      // (Asana: "Commercial acumen", "Work management", "Cloud hosting",
      // "Independent thinker", "Ability to delegate", "Building teams").
      {
        const cutAd = ad.split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
        const cvNow2 = lines.join('\n');
        const firmV = String(o.company || '').trim().toLowerCase();
        JF_VOCAB.forEach((name) => {
          if (firmV && name.toLowerCase() === firmV) return;
          if (wordNotTool(name)) return;
          const re = new RegExp('(?:^|[^A-Za-z0-9])(' + jfEsc(name).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + ')(?![A-Za-z0-9])', 'i');
          const m = re.exec(cutAd);
          if (!m) return;
          // A name the ad repeats counts in Skills even when the headline already
          // says it: "Technical support" 3 times in the ConnectWise ad, the CV's
          // only one was "Technical Support Engineer" under the name (19 Dec 2026).
          const headOnly = jfCount(ad, name) >= 2 && re.test(lines[first + 1] || '');
          const notHead = headOnly ? lines.filter((l, k) => k !== first + 1).join('\n') : cvNow2;
          // The ad's own joining: "root-cause analysis" in the ad, "Root cause
          // analysis" on the CV read 0 of 2 on Jobscan (Scale AI, 19 Dec 2026).
          {
            const cvM = re.exec(notHead);
            const sep = (x) => x.replace(/[^\s-]+/g, '').replace(/\s+/g, ' ');
            // Only when the ad never writes the CV's way: Affirm says both
            // "decision-making" and "decision making", Jobscan listed the latter.
            const adAlso = cvM && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(cvM[1]) + '(?![A-Za-z0-9])', 'i').test(cutAd);
            if (cvM && !adAlso && cvM[1] !== m[1] && sep(cvM[1]) !== sep(m[1]) && /-/.test(m[1] + cvM[1])) {
              const form = /^[A-Z]/.test(cvM[1]) ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : m[1];
              const exact = new RegExp('(^|[^A-Za-z0-9])' + jfEsc(cvM[1]) + '(?![A-Za-z0-9])', 'g');
              for (let k = 0; k < lines.length; k++) if (k !== first + 1) lines[k] = lines[k].replace(exact, (x, pre) => pre + form);
              changes.push('spelt "' + cvM[1] + '" as the ad does: "' + form + '"');
              return;
            }
          }
          if (re.test(notHead) || (!headOnly && has(name)) || want.some((w) => w.t.toLowerCase() === name.toLowerCase())) return;
          // "Microsoft Azure" when the CV says "Azure": the tools row is renamed later.
          const bare = name.replace(/^(?:Microsoft|MS|Google)\s+/i, '');
          if (bare !== name && has(bare)) return;
          // Jobscan's own label ("Commercial acumen", not the ad's heading
          // "Commercial Acumen:"), unless the ad spells a product name with inner
          // capitals ("GitHub", "JavaScript").
          const adForm = m[1].replace(/\s+/g, ' ');
          const inner = /[a-z][A-Z]|\b[A-Z]{2,}/.test(adForm) && !/[a-z][A-Z]|\b[A-Z]{2,}/.test(name);
          // Sentence case, acronyms and product names kept ("Revenue operations",
          // "Microsoft Azure", "Ruby on Rails", "GitHub").
          const raw = inner ? adForm : name.split(' ').map((w, k) => {
            const p = JF_PROPER[w.toLowerCase()];
            if (p) return p;
            if (/^[A-Z0-9/+&.-]{2,}$/.test(w) || /[a-z][A-Z]/.test(w)) return w;
            return k ? w.toLowerCase() : w;
          }).join(' ');
          want.push({ t: raw.charAt(0).toUpperCase() + raw.slice(1), tool: false, vocab: true });
        });
      }
      // Every "... skills" phrase of the ad, whole ("Written and oral communication
      // skills", "leadership skills"): Jobscan lists them literally.
      {
        const cutAd = ad.split(/\n\s*(?:benefits|what we offer|perks|equal (?:employment )?opportunity|our benefits|compensation)\b/i)[0];
        const SK_W = /^(?:written|verbal|oral|communication|leadership|interpersonal|presentation|analytical|problem[- ]solving|organi[sz]ational|programming|technical|negotiation|people|management|collaboration|listening|time|critical|thinking|coding|consulting|customer|service|sales|storytelling|writing|research|quantitative|mathematical|relationship|decision[- ]making|and|or|&)$/i;
        const sre = /((?:[A-Za-z&-]+\s+){1,5})skills\b/g;
        let sm;
        while ((sm = sre.exec(cutAd))) {
          const tok = sm[1].trim().split(/\s+/);
          let i = tok.length;
          while (i > 0 && SK_W.test(tok[i - 1])) i--;
          while (i < tok.length && /^(?:and|or|&)$/i.test(tok[i])) i++;
          const ph = tok.slice(i).join(' ') + ' skills';
          if (tok.length - i < 1) continue;
          if (new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(ph) + '(?![A-Za-z0-9])', 'i').test(cvNow)) continue;
          want.push({ t: ph.charAt(0).toUpperCase() + ph.slice(1), tool: false, cur: true });
        }
      }
      // The employer's own product, when the ad is built on it ("Databricks" 12
      // times in a Databricks ad) and it is a named tool: Jobscan lists it.
      // Only when the ad names its products ("Databricks Lakehouse", "GitLab Duo");
      // Notion's ads name the firm only, and Jobscan does not list it.
      try {
        const T2 = root.KeywordTaxonomy;
        const nm = String(o.company || '').trim();
        if (nm && T2 && typeof T2.categoryOf === 'function' && TECH.test(T2.categoryOf(nm) || '') && jfCount(ad, nm) >= 5 && new RegExp('\\b' + jfEsc(nm) + "(?:'s)?\\s+[A-Z][a-z]").test(ad) && !has(nm)) want.push({ t: nm, tool: true, cur: true });
      } catch (e) {}
      // The ad's own skill phrases (the most repeated first), never the employer's name.
      jfMine(ad).forEach((x) => {
        if (has(x.t) || (firm && x.t.toLowerCase().includes(firm))) return;
        const low = x.t.toLowerCase().replace(/(^|[\s/])(ai|ml|sql|etl|elt|gtm|saas|llm|nlp|ci|cd|a|b|it|api)(?=$|[\s/])/g, (w0, p1, w) => p1 + (w === 'saas' ? 'SaaS' : w.toUpperCase())).replace(/\bdevops\b/g, 'DevOps');
        const t = low.charAt(0).toUpperCase() + low.slice(1);
        // One form: "Technical evaluation" or "Technical evaluations", not both.
        const stem = t.toLowerCase().replace(/s$/, '');
        const same = want.find((w) => w.t.toLowerCase().replace(/s$/, '') === stem);
        // A named skill the ad also writes as its own phrase counts among the ad's phrases.
        if (same) { same.also = true; return; }
        want.push({ t, tool: false, mined: x.n });
      });
      const seen = new Set();
      const rank = (x) => (x.cur ? 0 : x.tool ? 1 : x.mined ? 3 + 1 / (x.mined + 1) : 2);
      const uniq = want.filter((x) => { const k = x.t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => rank(a) - rank(b));
      // Up to 14 named skills as before, and up to 16 of the ad's own phrases beside them.
      // A named skill the ad also writes as its own phrase always goes in.
      const named = uniq.filter((x) => !x.mined && !x.vocab);
      // Jobscan's own skill names come on top of the caps: they never push out a skill already chosen.
      const add = [...named.filter((x, k) => k < 20 || x.also), ...uniq.filter((x) => x.vocab), ...uniq.filter((x) => x.mined).slice(0, 22)].filter((x) => !jfExcluded(x.t, o));
      // Never a skill the rows already hold, however it is spelt: a one-line
      // Skills row without a label gained "Decision making" on every run
      // (Dataiku GenAI, 3.13.53).
      {
        // One word in two forms is one skill: "Technical evaluation" held,
        // "Technical evaluations" is not added (OpenAI, 3.13.53).
        // UK and US spellings are one skill too: "Data modelling" held and
        // "Data modeling" added made two (Terzo, 19 Dec 2026); the ad's
        // spelling is the one kept.
        const nk = (v) => String(v || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[^a-z0-9+#]+/g, ' ').trim().split(' ').map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
          .map((w) => w.replace(/is(?=ation|e$|ed$|ing$|er$)/, 'iz').replace(/ll(?=ing$|ed$|er$)/, 'l')).join(' ');
        const held = new Map();
        const s0 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
        for (let n = s0 + 1; s0 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
          const body = lines[n].includes(':') ? lines[n].slice(lines[n].indexOf(':') + 1) : lines[n];
          body.split(/\s*,\s*/).forEach((v) => { if (v.trim()) held.set(nk(v), { v: v.trim(), n }); });
        }
        const inAd = (t) => new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(t).replace(/(?:\\s|[ -])+/g, '[\\s-]+') + '(?![A-Za-z0-9])', 'i').test(ad);
        for (let k = add.length - 1; k >= 0; k--) {
          const key = nk(add[k].t);
          const h = held.get(key);
          if (h) {
            if (h.n != null && h.v.toLowerCase() !== add[k].t.toLowerCase() && inAd(add[k].t) && !inAd(h.v)) {
              const form = /^[A-Z]/.test(h.v) ? add[k].t.charAt(0).toUpperCase() + add[k].t.slice(1) : add[k].t;
              lines[h.n] = lines[h.n].replace(new RegExp('(^|[,:]\\s*)' + jfEsc(h.v) + '(?=\\s*(?:,|$))'), (x, pre) => pre + form);
              changes.push('spelt "' + h.v + '" as the ad does: "' + form + '"');
              held.set(key, { v: form, n: h.n });
            }
            add.splice(k, 1);
          } else held.set(key, { v: add[k].t, n: null });
        }
      }
      if (add.length) {
        const sk3 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
        let toolRow = -1, methRow = -1;
        for (let n = sk3 + 1; sk3 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
          if (/^\s*Tools/i.test(lines[n])) toolRow = n;
          if (/^\s*Methods/i.test(lines[n])) methRow = n;
        }
        if (methRow < 0) methRow = toolRow;
        if (toolRow < 0) toolRow = methRow;
        // One Skills line and no Tools/Methods rows: the ad's skills join that line.
        if (toolRow < 0 && sk3 >= 0) {
          let best = -1;
          for (let n = sk3 + 1; n < lines.length && !isHead(lines[n]); n++) {
            const l = lines[n].trim();
            if (!l || /^(?:languages?|certifications?|interests|awards)\b/i.test(l)) continue;
            if (best < 0 || l.length > lines[best].trim().length) best = n;
          }
          toolRow = methRow = best;
        }
        if (toolRow >= 0) {
          add.forEach((x) => { const n = x.tool ? toolRow : methRow; lines[n] = lines[n].replace(/\s*$/, '') + ', ' + x.t; changes.push('skill:' + x.t); });
        }
      }
    }
    // The Skills row names AI beside the machine learning it lists.
    if (jfCount(ad, 'AI') >= 3) {
      const sk2 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      for (let n = sk2 + 1; sk2 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        if (/\bAI\b/.test(lines[n]) || !/\bMachine Learning\b/i.test(lines[n])) continue;
        lines[n] = lines[n].replace(/\bMachine Learning\b/i, (m) => 'AI & ' + m); changes.push('skills:AI'); break;
      }
    }
    // Jobscan names Microsoft's cloud "Microsoft Azure" and does not count a bare "Azure" for it.
    {
      const sk4 = lines.findIndex((l) => SKILLS_HEAD.test(l.trim().toUpperCase()));
      for (let n = sk4 + 1; sk4 >= 0 && n < lines.length && !isHead(lines[n]); n++) {
        if (/\bMicrosoft Azure\b/.test(lines.join('\n'))) break;
        if (/(?:^|[,:]\s*)Azure(?=\s*(?:,|$))/.test(lines[n])) { lines[n] = lines[n].replace(/((?:^|[,:]\s*))Azure(?=\s*(?:,|$))/, '$1Microsoft Azure'); changes.push('skills:Microsoft Azure'); break; }
      }
    }
    // THE HEADER NAMES THE CITY (Max, 29 Dec 2026: "Lucan" stood in it). This
    // step used to add the postal town for Jobscan's address check; now a town
    // already there gives way to its city: "Lucan, Co. Dublin, Ireland" is
    // "Dublin, Ireland", as on the letter and on every form.
    {
      const c = lines.findIndex((l, n) => n <= first + 4 && /@|\+\d/.test(l));
      if (c >= 0) {
        const next = lines[c].replace(/^(\s*)[A-Za-z\u00C0-\u017F .'-]{2,30},\s*(?:Co\.?|County)\s+(Dublin|Cork|Galway|Limerick|Waterford),\s*(Ireland)(?=\s*(?:[|\u00B7\u2022]|$))/i, '$1$2, $3')
          .replace(/^(\s*)Lucan,\s*(?:Dublin,\s*)?(Ireland)(?=\s*(?:[|\u00B7\u2022]|$))/i, '$1Dublin, $2');
        if (next !== lines[c]) { lines[c] = next; changes.push('address'); }
      }
    }
    // (3) Under maxWords: projects first (the two that fit the ad stay), then bullets.
    const adTerms = (() => {
      const T = root.KeywordTaxonomy;
      const out = terms.slice();
      try { if (T && typeof T.sweep === 'function') T.sweep(ad, 60).forEach((h) => out.push(h.label)); } catch (e) {}
      return out;
    })();
    const fit = (s) => adTerms.reduce((n, t) => n + (jfRe(t, '').test(s) ? 1 : 0), 0);
    const words = () => jfWords(lines.join('\n'));
    if (words() > maxWords) {
      const sec = secOf();
      const pAt = lines.findIndex((l, n) => /^PROJECTS?$|^(?:TECHNICAL|KEY|SELECTED|PERSONAL) PROJECTS$/.test(l.trim()));
      if (pAt >= 0) {
        let end = pAt + 1; while (end < lines.length && !isHead(lines[end])) end++;
        const groups = []; let g = null;
        for (let n = pAt + 1; n < end; n++) {
          if (!lines[n].trim()) { g = null; continue; }
          if (!g) { g = { from: n, to: n, text: '' }; groups.push(g); }
          g.to = n; g.text += ' ' + lines[n];
        }
        if (groups.length > 2) {
          const ranked = groups.map((x, k) => ({ x, k, f: fit(x.text) })).sort((a, b) => b.f - a.f || a.k - b.k);
          const drop = ranked.slice(2).map((r) => r.x).sort((a, b) => b.from - a.from);
          for (const d of drop) {
            if (words() <= maxWords) break;
            let to = d.to + 1; while (to < end && !lines[to].trim()) to++;
            lines.splice(d.from, to - d.from); end -= to - d.from;
            changes.push('dropped project');
          }
        }
      }
      void sec;
    }
    // "I NEVER ASKED TO REMOVE BULLETS" (Max; again on five live ads, 25 Dec
    // 2026: 2 to 6 of 25 were gone while Skills held a hundred ad phrases).
    // With keepBullets the room comes from Skills: first what neither the ad
    // nor your work names, then the ad's phrases nothing of yours backs. What
    // is still over the rule stays over it.
    if (o.keepBullets && words() > maxWords) {
      const sec = secOf();
      const inSkills = (n) => /SKILL|COMPETENC/.test(sec[n] || '') && !isHead(lines[n]) && lines[n].indexOf(',') !== -1;
      const work = lines.filter((l, n) => /EXPERIENCE|EMPLOYMENT|PROJECTS?/.test(sec[n] || '')).join('\n') + '\n' + String(o.ownSkills || '');
      const has = (s, v) => jfRe(v, '').test(s);
      const rank = (v) => (!has(ad, v) && !has(work, v) ? 0 : has(ad, v) && !has(work, v) ? 1 : 2);
      for (const want of [0, 1]) {
        for (let n = lines.length - 1; n >= 0 && words() > maxWords; n--) {
          if (!inSkills(n)) continue;
          const c = lines[n].indexOf(':'); const pre = c >= 0 && c < 45 ? lines[n].slice(0, c + 1) + ' ' : '';
          const its = (pre ? lines[n].slice(c + 1) : lines[n]).split(/\s*,\s*/).map((v) => v.trim()).filter(Boolean);
          for (let k = its.length - 1; k >= 0 && its.length > 4 && words() > maxWords; k--) {
            if (rank(its[k]) !== want) continue;
            changes.push('Skills made room for a bullet: ' + its[k]);
            its.splice(k, 1);
            lines[n] = pre + its.join(', ');
          }
        }
      }
    }
    if (!o.keepBullets && words() > maxWords) {
      // Roles in order; each keeps at least 3 bullets (2 for a role of 3 or fewer).
      const sec = secOf();
      const roles = []; let role = null;
      for (let n = 0; n < lines.length; n++) {
        if (!/EXPERIENCE|EMPLOYMENT/.test(sec[n] || '')) { role = null; continue; }
        const t = lines[n].trim();
        if (!JF_BUL.test(lines[n]) && /(?:19|20)\d{2}/.test(t) && t.length < 60) { role = { idx: [] }; roles.push(role); continue; }
        if (JF_BUL.test(lines[n]) && role) role.idx.push(n);
      }
      const cand = [];
      // The bullet the summary's proof sentence quotes is never trimmed, so
      // the summary claims nothing the CV no longer shows (Vercel, PagerDuty,
      // 3.13.51). It takes one of its role's kept places.
      const proofN = jfProofLine(lines);
      roles.forEach((r, k) => {
        const floor = r.idx.length <= 3 ? 2 : (k === 0 ? 4 : 3);
        const ranked = r.idx.filter((n) => n !== proofN).map((n, p) => ({ n, p, f: fit(lines[n]) + (/\d/.test(lines[n]) ? 1 : 0) + (p === 0 ? 100 : 0) })).sort((a, b) => a.f - b.f || b.p - a.p);
        ranked.slice(0, Math.max(0, r.idx.length - floor)).forEach((x) => cand.push({ n: x.n, f: x.f, k }));
      });
      // Least about the ad first; the oldest role gives first on a tie.
      cand.sort((a, b) => a.f - b.f || b.k - a.k);
      const gone = new Set();
      // The newest role keeps the most bullets (Max, 17 Dec 2026): one of its
      // bullets goes only while it still has at least as many as every other
      // role (3.13.51, parity with website 92e46b5; Asana had Meta 4,
      // Accenture 6).
      const left = roles.map((r) => r.idx.length);
      const over = () => jfWords(lines.filter((l, n) => !gone.has(n)).join('\n')) > maxWords;
      const others = () => Math.max(0, ...left.slice(1));
      // A bullet holding the CV's only mention of one of the ad's terms is
      // cut last, after every other candidate (Samsara AI Engineer lost
      // "Monitoring" with its Prometheus/Grafana/Datadog bullet, 3.13.52).
      const adRes = adTerms.filter(Boolean).map((t) => jfRe(t, ''));
      const sole = (n) => adRes.some((re) => re.test(lines[n]) && !lines.some((l, j) => j !== n && !gone.has(j) && re.test(l)));
      for (const spare of [true, false]) {
        let moved = true;
        while (moved && over()) {
          moved = false;
          for (const c of cand) {
            if (!over()) break;
            if (gone.has(c.n)) continue;
            if (c.k === 0 && roles.length > 1 && left[0] - 1 < others()) continue;
            if (spare && sole(c.n)) continue;
            gone.add(c.n); left[c.k]--; moved = true;
          }
        }
      }
      if (gone.size) { lines = lines.filter((l, n) => !gone.has(n)); changes.push('dropped ' + gone.size + ' bullets'); }
    }
    // One phrase once on the professional-skills row: "Verbal Communication"
    // beside "Written and verbal communication skills", "Troubleshoot" beside
    // "Troubleshooting" (17 Dec 2026). The longer form keeps the ad's words.
    lines = lines.map((l) => {
      const m = /^(\s*(?:methods|professional skills|soft skills)[^:]{0,40}:\s*)(.*)$/i.exec(l);
      if (!m) return l;
      const its = m[2].split(/\s*,\s*/).filter(Boolean);
      const keep = its.filter((v, k) => !its.some((u, j) => j !== k && u.length > v.length && new RegExp('(?:^|[^A-Za-z0-9])' + jfEsc(v) + (/^[A-Za-z]{6,}$/.test(v) ? '' : '(?![A-Za-z0-9])'), 'i').test(u))
        && its.findIndex((u) => jfSpellKey(u) === jfSpellKey(v)) === k);
      return keep.length === its.length ? l : m[1] + keep.join(', ');
    });
    // Figures as numerals in bullets: "Mentored two junior engineers" ->
    // "Mentored 2 junior engineers". Same facts; ATS checks count digits
    // (Atom, 17 Dec 2026: "25% of bullets contain a figure; aim for 40%+").
    // One tense per bullet: "Built and own" reads "Built and owned".
    // Also "Built and manage", "Developed and maintain" (live run, 18 Dec 2026).
    lines = lines.map((l) => (JF_BUL.test(l) ? jfFigures(l).replace(/^(\s*(?:[-•●▪◦*])\s+(?:[A-Z][a-z]+ed|Built|Led|Wrote|Ran)) and (own|manage|maintain|operate|support|run|lead)\b/, (m0, a, v) => a + ' and ' + (JF_PAST[v] || v)) : l));
    // A rewording can put a vowel sound after "a" ("a AI product"): fix the article.
    const out = lines.join('\n').replace(/\n{3,}/g, '\n\n')
      .replace(/\b([Aa]) (?=(?:AI|ML|NLP|API|SQL|AWS|ETL|LLM|MLOps|SaaS|[AEIOae]\w|i[mn]\w|o[bfnprtuv]\w)\b)/g, (m0, a1) => a1 + 'n ');
    return { text: out, changes, words: jfWords(out) };
  }

  // ── THE LAST CHECKS, ON EVERY ROUTE (24 Dec 2026) ─────────────────────
  // Five live ads on 3.13.80 came out with faults the panel's passes had
  // fixed on one route and not the other (the page tailors on its own on
  // Greenhouse, the panel on Ashby and Lever). Both routes now end here:
  //   - the employer and the company that owns it are not skills
  //     ("Salesforce" for Fin, "now part of Salesforce");
  //   - a tool the posting never asks for is not claimed in the summary
  //     or the letter ("working with Go" from "go above and beyond");
  //   - one bullet once ("Deliver AI ranking…" and "Delivered AI ranking…");
  //   - one skill once ("Problem-solving skills", "Strong problem-solving
  //     skills"): the ad's own wording stays;
  //   - Certifications only when the profile's switch keeps them;
  //   - the letter's header names the job once, its tools keep their
  //     names' capitals ("airflow" is Airflow) and it closes the way your
  //     own letters close ("Warm regards,").
  // Each retelling replaced once, in both cases, wherever it stands --
  // never again inside the sentence that replaced it.
  function swapAll(text, swaps) {
    let y = String(text);
    const lc1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    const keep = [];
    swaps.forEach(([a, b]) => {
      if (y.toLowerCase().indexOf(String(b).toLowerCase()) !== -1) return;
      [[a, b], [lc1(a), lc1(b)]].forEach(([from, to]) => {
        if (!from) return;
        if (y.indexOf(from) === -1) return;
        keep.push(to);
        y = y.split(from).join('\u0000' + (keep.length - 1) + '\u0000');
      });
    });
    return y.replace(/\u0000(\d+)\u0000/g, (m0, k) => keep[+k]);
  }

  // ── READ LIKE A STRICT RECRUITER (25 Dec 2026) ─────────────────────────
  // Last of all, on every CV and letter. It rearranges and shortens what is
  // already there and adds no claim.
  const TITLE_NOUN = '(?:engineer|developer|programmer|analyst|manager|architect|consultant|scientist|designer|administrator|specialist|executive|representative|associate|coordinator|director|officer|adviser|advisor|technician|accountant|recruiter|researcher|tester|owner|strategist|assistant|writer|editor|auditor|planner|buyer|trader|lawyer|solicitor|teacher|nurse|partner|supervisor|agent|clerk)';
  const TITLE_AREA = /^(?:senior|junior|lead|graduate|associate|assistant|software|backend|back-end|frontend|front-end|full|stack|full-stack|web|mobile|ios|android|java|python|data|machine|learning|ml|ai|artificial|intelligence|nlp|deep|cloud|platform|infrastructure|devops|devsecops|site|reliability|security|cyber|cybersecurity|network|systems?|embedded|qa|quality|assurance|test|automation|integration|solutions?|technical|support|customer|success|service|sales|pre-sales|presales|account|key|business|development|product|project|program|programme|delivery|operations|marketing|digital|content|growth|brand|finance|financial|risk|credit|compliance|fraud|investment|research|quantitative|analytics|bi|reporting|database|sql|etl|implementation|onboarding|human|resources|hr|people|talent|acquisition|office|executive|legal|supply|chain|logistics|procurement|ux|ui|graphic|it|information|technology|applications?|release|scrum|and|&|of|commercial|enterprise|regional|general|clinical|healthcare|design)$/i;
  function knownTitle(t) {
    const w = String(t || '').trim().split(/[\s/]+/).filter(Boolean);
    return w.length > 0 && w.length <= 6 && new RegExp('^' + TITLE_NOUN + '$', 'i').test(w[w.length - 1]) && w.slice(0, -1).every((x) => TITLE_AREA.test(x));
  }
  // The years an ad asks for, highest first ("7+ years of software experience").
  // "Ramp is building the smart infrastructure for finance teams, embedded
  // in ..." → "as Ramp builds the smart infrastructure for finance teams".
  // '' unless the ad says it plainly, in a few words, of the employer itself.
  function whatTheyDo(posting, company) {
    const co = String(company || '').trim().replace(/[.,]+$/, '');
    if (co.length < 2) return '';
    const text = String(posting || '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const name = co.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const THIRD = { building: 'builds', build: 'builds', builds: 'builds', develops: 'develops', developing: 'develops', provides: 'provides', providing: 'provides', helps: 'helps', helping: 'helps', makes: 'makes', making: 'makes', enables: 'enables', enabling: 'enables', connects: 'connects', connecting: 'connects', powers: 'powers', powering: 'powers' };
    const tidy = (s) => {
      let t = s.split(/\s[-–—]\s|[,;:(.!?—]/)[0].replace(/\bthe (?:world|industry|market|nation|country)'s (?:(?:most|leading|best|largest|first|top|premier|only|fastest|#1|number one)\s+(?:[a-z]+ing\s+)?)+/gi, '').replace(/\s+(?:and|or|by|for|to|that|which|with|from|in|of|while|as|through)$/i, '').trim();
      const n = t.split(/\s+/).length;
      // "provide a highly available, secure and" stopped on an adjective.
      if (/(?:able|ible|ive|ful|ous|ent|ant|ic|al|ed|er)$/i.test(t) && /^\s*,/.test(s.slice(s.indexOf(t) + t.length))) return '';
      return n < 3 || n > 13 || /\b(?:we|our|us|you|your|you'll|i|this|these|here|join|role|team members|applicants?|candidates?|employees?|people|individuals|benefits|accommodations?|disabilit\w*|encryption|compl(?:y|ies|iance)|laws?|legal|diverse|diversity|inclusive|workplace|culture|equal|opportunit\w*|sponsorship|salary|pay|leading|best|largest|fastest|amazing|exciting|trusted|billions?|millions?|\$?\d\S*)\b/i.test(t) || /[<>{}|@#&/"]|https?/.test(t) ? '' : t;
    };
    const tries = [
      [new RegExp("\\b(?:at " + name + ",? our|" + name + "'s|our)(?: company)? mission(?: at " + name + ")? is to ([a-z][^.!?]{8,160})", 'i'), (m) => ['works to', m[1]]],
      [new RegExp('\\b' + name + "(?: is|'s)? (?:[^.!?]{0,70} )?on a mission to ([a-z][^.!?]{8,160})", 'i'), (m) => ['works to', m[1]]],
      [new RegExp('(?:^|[.!?] |\\b(?:About|Company|Overview|Us|Role|' + name + '):? )(?:At )?' + name + ' (?:is )?(building|builds|develops|developing|provides|providing|helps|helping|makes|making|enables|enabling|connects|connecting|powers|powering) ([a-z][^.!?]{8,200})'), (m) => [THIRD[m[1].toLowerCase()], m[2]]],
    ];
    for (const [re, f] of tries) {
      const m = re.exec(text); if (!m) continue;
      const [v, rest] = f(m), t = tidy(rest);
      if (t) return 'as ' + co + ' ' + v + ' ' + t;
    }
    return '';
  }
  // ── THE LETTER, READ BY A STRICT HIRING MANAGER (25 Dec 2026) ───────────
  // "Be a professional cover letter writer ... make it perfect to all". The
  // facts stay; the stock phrases a reader has seen a hundred times go. A
  // need is tied to the employer whose bullets show it, or not named at all.
  // A deployment pipeline is no data pipeline (The Trade Desk, 25 Dec 2026).
  const NEED_SHOWN = [[/^data pipelines?$|^etl$|data engineering/i, /Spark|Airflow|\bETL\b|data feed|(?:data|Presto|analysis|reporting) pipeline/i], [/pre-?sales/i, /pre-?sales/i], [/^back-?end/i, /back-?end|\bAPIs?\b|micro-?services/i], [/pipeline|^etl$|data engineering/i, /pipeline|\bETL\b|Airflow|Spark|data feed/i],
    [/infrastructure as code/i, /Terraform|infrastructure as code|Helm/i], [/^monitoring|observability/i, /monitoring|alerting|Prometheus|Datadog/i], [/^(?:LLMs?|large language models?|generative AI|gen ?AI|RAG|AI agents?|agentic AI)$/i, /\bLLMs?\b|language models?|\bRAG\b|\bagentic\b|\bAI agents?\b/i], [/^(?:AI|ML|machine learning|artificial intelligence)$/i, /\bAI\b|\bML\b|PyTorch|TensorFlow|machine learning|language model/i],
    [/^ci\/cd/i, /CI\/CD|GitHub Actions|ArgoCD|Jenkins|build pipeline/i], [/kubernetes/i, /Kubernetes|\bEKS\b/i], [/^security/i, /security|access control|ISO 27001/i], [/microservices/i, /micro-?services/i], [/cloud/i, /\bAWS\b|\bAzure\b|cloud/i],
    [/^incident response/i, /on-call|incident response/i], [/^automated testing/i, /pytest|automated test/i], [/^solution architecture/i, /architecture|architect/i], [/^web front ends/i, /\bReact\b/],
    [/^data analysis|analytics/i, /\banalys[ie]s\b|reporting suite|dashboard/i], [/requirements/i, /requirements/i], [/presentation/i, /\bpresent(?:ed|ing)\b/i]];
  function letterRead(letter, cv, posting) {
    let l = String(letter || '');
    const ad = String(posting || '');
    const changes = [];
    if (!/^\s*dear\b/im.test(l)) return { letter: l, changes };
    const lines = String(cv || '').split('\n');
    const roles = cvRoles(lines).filter((r) => r.co && r.bullets.length);
    const firstBullet = lines.findIndex((x, n) => BULLET.test(x) && lines.slice(0, n).some((y) => /^(?:PROFESSIONAL |WORK )?EXPERIENCE$/i.test(y.trim())));
    const current = roles.length && firstBullet > 0 && /\b(?:present|current)\b/i.test(lines.slice(Math.max(0, firstBullet - 4), firstBullet).join(' ')) ? roles[0].co : '';
    const say = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
    const set = (y, why) => { if (y !== l) { l = y; changes.push(why); } };
    // "Data Engineering Senior Associate- Finance"
    set(l.replace(/(applying for the [^.\n]*?\w)\s*- (\w[^.\n]*? role\b)/, (m0, a, b) => (/\w - \w/.test(m0) && !/\w- \w/.test(m0) ? m0 : a + ', ' + b)), 'letter title reads as words');
    // "because it matches the work I do best" says nothing (MongoDB, Stripe
    // and GitLab, 25 Dec 2026): what the title is about, when bullets show it.
    const jobTitle = (/applying for the ([^\n]*?) role\b/.exec(l) || [])[1] || '';
    const kind = [[/full[- ]?stack/i, ['backend services']], [/pre-?sales|solutions? (?:architect|engineer|consultant)|sales engineer/i, ['solution architecture', 'technical pre-sales']], [/machine learning|\bML\b/i, ['machine learning']],
      [/\bdata (?:engineer|platform|lake|proc)|datalake|dataproc/i, ['data pipelines']], [/devops|platform engineer|reliability|infrastructure|cloud/i, ['cloud infrastructure']], [/backend|back-end/i, ['backend services']],
      [/support engineer|technical support/i, ['incident response']], [/data analyst|analytics/i, ['data analysis']], [/front-?end/i, ['web front ends']], [/software|full[- ]?stack|developer/i, ['backend services']]].find((z) => z[0].test(jobTitle));
    const kindNeeds = (kind ? kind[1] : []).filter((k) => { const al = NEED_SHOWN.find((z) => z[0].test(k)); return al && roles.some((r) => r.bullets.some((b) => al[1].test(b))); });
    if (ad && (ad.match(/\btest(?:s|ing|ability)?\b/gi) || []).length >= 6 && /engineer|developer/i.test(jobTitle)) kindNeeds.push('automated testing');
    if (kindNeeds.length) set(l.replace(/ because it matches the work I do best\./, () => ' because it centres on ' + say(kindNeeds) + ', the work I have been doing in my recent roles.'), 'letter opener names the work');
    // WHERE THE WORK WAS DONE, not "in my recent roles".
    set(l.replace(/ because it centres on ([^.]+?), the work I have been doing in my recent roles\./, (m0, list) => {
      const at = [], keep = [], shown = [];
      list.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean).forEach((need) => {
        const al = NEED_SHOWN.find((z) => z[0].test(need));
        const re = al ? al[1] : new RegExp('(^|[^A-Za-z0-9])' + esc(need) + '(?![A-Za-z0-9])', 'i');
        const cos = {};
        roles.forEach((r) => { const n = r.bullets.filter((b) => re.test(b)).length; if (n) cos[r.co] = (cos[r.co] || 0) + n; });
        if (/^(?:git|github|gitlab|jira)$/i.test(need) && /,| and /.test(list)) return;
        // Only "a plus" in the ad: not what the job centres on.
        const inAd = ad.split(/\n+|(?<=[.!?])\s+/).filter((s) => new RegExp('(^|[^A-Za-z0-9])' + esc(need) + '(?![A-Za-z0-9+#])', 'i').test(s));
        if (/^(?:Go|C\+\+|Java|Rust|Scala|Python|SQL)$/i.test(need) && inAd.length && inAd.every((s) => /\b(?:a plus|bonus|nice to have|preferred|advantage)\b/i.test(s)) && list.split(/,| and /).length > 1) return;
        if (Object.keys(cos).length) { keep.push(need); shown.push(cos); }
      });
      // Every named tool was only "a plus": the work the title names stands in.
      if (!keep.length) kindNeeds.slice(0, 1).forEach((k) => {
        const al = NEED_SHOWN.find((z) => z[0].test(k)), cos = {};
        roles.forEach((r) => { const n = r.bullets.filter((b) => al[1].test(b)).length; if (n) cos[r.co] = (cos[r.co] || 0) + n; });
        if (Object.keys(cos).length) { keep.push(k); shown.push(cos); }
      });
      if (!keep.length) return m0;
      // An architect job is about architecture: "It centres on CI/CD, Kubernetes and AWS" named
      // three tools and never the work (GE Vernova, 29 Dec 2026).
      if (/\barchitect\b/i.test(jobTitle) && kindNeeds.indexOf('solution architecture') !== -1 && !keep.some((k) => /architect/i.test(k))) {
        const al = NEED_SHOWN.find((z) => z[0].test('solution architecture')), cos = {};
        roles.forEach((r) => { const n = r.bullets.filter((b) => al[1].test(b)).length; if (n) cos[r.co] = (cos[r.co] || 0) + n; });
        if (Object.keys(cos).length) { keep.unshift('solution architecture'); shown.unshift(cos); if (keep.length > 3) { keep.length = 3; shown.length = 3; } }
      }
      // "monitoring and Airflow" for a job that asks for Python, SQL and
      // Airflow (Salesforce, 25 Dec 2026): the languages and tools the ad
      // names most, that a bullet shows, come before a general practice.
      if (ad && keep.length < 3 && !/pre-?sales|customer|product|sales|account|manager/i.test(keep.join(' ') + ' ' + ((/applying for the ([^\n]*?) role\b/.exec(l) || [])[1] || ''))) {
        const count = (t) => (ad.match(new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9+#])', 'g')) || []).length;
        // A single tool is not what a job centres on ("It centres on Airflow").
        if (kindNeeds.length && !keep.some((q) => /services|engineering|pipelines|architecture|infrastructure|analysis|systems|learning|testing|response/i.test(q))) {
          const k = kindNeeds[0], al = NEED_SHOWN.find((z) => z[0].test(k)), cos = {};
          roles.forEach((r) => { const n = r.bullets.filter((b) => al[1].test(b)).length; if (n) cos[r.co] = (cos[r.co] || 0) + n; });
          keep.unshift(k); shown.unshift(cos);
        }
        const more = ['Python', 'SQL', 'Java', 'TypeScript', 'React', 'GraphQL', 'Airflow', 'Spark', 'PySpark', 'Kubernetes', 'Terraform', 'AWS', 'PyTorch', 'FastAPI', 'Docker', 'C++']
          .filter((t) => !keep.some((k) => k.toLowerCase() === t.toLowerCase())).filter((t) => !(t === 'C++' || t === 'Java') || !new RegExp(esc(t) + '[^.\\n]{0,80}\\b(?:a plus|bonus)\\b').test(ad)).map((t, n) => ({ t, n, c: count(t) })).filter((z) => z.c > 0).sort((a, b) => b.c - a.c || a.n - b.n);
        const add = [];
        more.forEach((z) => {
          if (keep.length + add.length >= 3 + (keep.some((k) => /^monitoring$/i.test(k)) ? 1 : 0)) return;
          const re = new RegExp('(^|[^A-Za-z0-9])' + esc(z.t) + '(?![A-Za-z0-9+#])'), cos = {};
          roles.forEach((r) => { const n = r.bullets.filter((b) => re.test(b)).length; if (n) cos[r.co] = (cos[r.co] || 0) + n; });
          if (Object.keys(cos).length) { add.push(z.t); shown.push(cos); }
        });
        keep.push(...add);
        const mon = keep.findIndex((k) => /^monitoring$/i.test(k));
        if (mon !== -1 && keep.length > 2) { keep.splice(mon, 1); shown.splice(mon, 1); }
      }
      // The fewest employers that show every need, the strongest first.
      // Picked last, from everything the sentence names: "Python, the work I did
      // at Accenture" when only Meta and Citi show it (ElevenLabs, 25 Dec 2026).
      let left = shown.slice();
      while (left.length) {
        const best = roles.map((r) => r.co).map((c) => ({ c, n: left.filter((z) => z[c]).length, b: left.reduce((a, z) => a + (z[c] || 0), 0) })).sort((a, b) => b.n - a.n || b.b - a.b)[0];
        at.push(best.c); left = left.filter((z) => !z[best.c]);
      }
      const where = roles.map((r) => r.co).filter((c, n, a) => at.indexOf(c) !== -1 && a.indexOf(c) === n).slice(0, 3);
      const work = where.length === 1 ? (where[0] === current ? 'the work I do at ' : 'the work I did at ') + where[0] : 'work I have done at ' + say(where);
      return '. It centres on ' + say(keep) + ', ' + work + '.';
    }), 'letter opener says where the work was done');
    // The job held today is called that.
    if (current && !/\bcurrent role\b/i.test(l)) set(l.replace(new RegExp('(^|\\n)At ' + esc(current) + ', I '), (m0, a) => a + 'In my current role at ' + current + ', I '), 'letter names the current job');
    // A fourth story in a letter already long enough is one too many.
    const body = l.slice(l.search(/^\s*dear\b/im)).split(/\s+/).length;
    const extra = /\s+It also calls for [^:.\n]{2,60}: at [^,\n]{2,40}, I [^\n]*?\.(?=\s|$)(?: (?:It|This|They) [^\n]*?\.(?=\s|$))?/;
    const ex = extra.exec(l);
    if (ex && body - ex[0].split(/\s+/).length >= 185) set(l.replace(extra, ''), 'letter keeps its strongest stories');
    // "The role is built around AI: at Solim Health, I built ..."
    set(l.replace(/\b(?:The role is built around|The role also calls for|It also calls for) ([^:.\n]{2,60}): at ([^,\n]{2,40}), I /g, (m0, what, co) => 'At ' + co + ', I also '), 'letter introduces its last story plainly');
    // The employer the opener has just named is not named again at once.
    set(l.replace(/(the work I do at ([^.\n]+)\.\n\n)In my current role at ([^,\n]+), I /, (m0, a, x, y) => (x === y ? a + 'In my current role, I ' : m0)), 'letter names the employer once');
    set(l.replace(/(the work I did at ([^.\n]+)\.\n\nAs an? [^,.\n]{3,60}?) at ([^,\n]+), I /, (m0, a, x, y) => (x === y ? a + ' there, I ' : m0)), 'letter names the employer once');
    set(l.replace(/,?\s+rather than after it(?=\.)/g, ''), 'letter says it once');
    set(l.replace(/I would welcome the opportunity to discuss how I can contribute\b/, 'I would welcome a conversation about how I can help'), 'letter closes plainly');
    // A paragraph that opens "I also redesigned ..." says where.
    set(l.replace(/((?:^|\n)[^\n]*\b[Aa]t ([A-Z][^,\n]{1,40}), I (?:(?!\b[Aa]t [A-Z][^,\n]{1,40}, I )[^\n])*\n\n)I also (?!bring\b)/, (m0, a, co) => a + 'At ' + co + ', I also '), 'letter paragraph names its employer');
    if (!/I would welcome a conversation/.test(l)) set(l.replace(/I am available for a call whenever suits you\b/, 'I would welcome a conversation about how I can help'), 'letter closes plainly');
    return { letter: l, changes };
  }
  function yearsAsked(ad) {
    let top = 0;
    const re = /\b(\d{1,2})\s*(?:\+|plus|or more)?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?\s*)?years?\b([^.\n]{0,80})/gi;
    let m;
    while ((m = re.exec(String(ad || '')))) {
      const near = String(ad).slice(Math.max(0, m.index - 40), m.index) + m[3];
      if (+m[1] <= 15 && /experience|background|track record|working (?:in|with|as)|expertise|hands.on/i.test(near)) top = Math.max(top, +m[1]);
    }
    return top;
  }
  function cvRoles(lines) {
    const roles = []; let on = false, head = [], cur = null;
    const dated = /\s*\b(?:(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4})\s*(?:[-–—]|to)\s*(?:present|current|now|(?:[A-Z][a-z]{2,8}\.?\s+|\d{1,2}\/)?\d{4}).*$/i;
    for (const x of lines) {
      const t = x.trim();
      if (/^(?:PROFESSIONAL EXPERIENCE|WORK EXPERIENCE|EXPERIENCE|EMPLOYMENT(?: HISTORY)?)$/i.test(t)) { on = true; head = []; cur = null; continue; }
      if (!on || !t) continue;
      if (isHeading(t)) break;
      if (!BULLET.test(x)) {
        // A sentence is never an employer or a title.
        if (t.length > 90 && /[.a-z]$/.test(t) && !/\s\|\s|\t/.test(x) && !dated.test(t)) continue;
        if (cur) { head = []; cur = null; } head.push(x); continue; }
      if (!cur) {
        const hs = head.map((h) => h.replace(dated, '')).filter((h) => h.trim());
        const bar = hs.find((h) => /\s\|\s/.test(h));
        const title = bar ? bar.split('|')[0] : hs[1] || '', co = bar ? bar.split('|')[1] : (hs[0] || '').split('\t')[0];
        const p = /\(([^)]+)\)\s*$/.exec(co.trim());
        cur = { title: title.replace(/\s*\([^)]*\)\s*$/, '').trim(), co: (p ? p[1] : co).replace(/\s+Platforms\b/, '').replace(/,?\s+(?:Inc\.?|plc|LLC|Ltd\.?|Limited|GmbH|S\.?A\.?)\s*$/i, '').trim(), bullets: [], months: 0 };
        // How long, from the dates on its own lines.
        const D = [], now = new Date();
        for (const m of head.join('  ').matchAll(/(?:(\d{1,2})\/|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?\b((?:19|20)\d{2})\b|\b(Present|Current|Now)\b/gi)) {
          D.push(m[4] ? now.getFullYear() * 12 + now.getMonth() + 1 : +m[3] * 12 + (m[1] ? +m[1] : m[2] ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1 : 1));
        }
        if (D.length > 1) cur.months = Math.max(0, D[1] - D[0]);
        roles.push(cur);
      }
      cur.bullets.push(x.replace(/^\s*[-•●▪◦*]\s+/, '').trim());
    }
    return roles;
  }
  const _rrWords = (s) => (String(s || '').toLowerCase().match(/[a-z0-9+#]{3,}/g) || []);
  // How much of one sentence is the other, word for word (0 to 1).
  function copied(a, b) {
    const x = _rrWords(a), y = new Set(_rrWords(b));
    return x.length < 8 ? 0 : x.filter((w) => y.has(w)).length / x.length;
  }
  // "..., delivering 47 services in 11 months and cutting annual cost through
  // right-sizing." → the first result only. The CV keeps the whole of it.
  function firstResult(s) {
    const m = /^(.*,\s+[a-z]+ing\b.*?)(?:,\s+and\s+(?:cut|reduced|improved|increased|saved|ended|raised)|,?\s+and\s+(?:cutting|reducing|saving|improving|increasing|removing|ending|raising))\b([^.]*)\.$/.exec(String(s).trim());
    return m && m[1].split(/\s+/).length >= 12 && !/\d|[A-Z]/.test(m[2]) ? m[1] + '.' : s;
  }
  // One point, said once: the aside in the middle goes, the work and what
  // came of it stay, in your words. The bullet itself keeps all of it.
  const ASIDE = '(?:wrote|introduced|authored|added|built|created|documented|developed)';
  function onePoint(s) {
    const t = String(s)
      .replace(/^([^,]{25,}), including [^,]+, (?=which |and )/, '$1, ')
      .replace(new RegExp('^([^,]{25,}?) and ' + ASIDE + ' [^,]+, (?=(?:taking|cutting|reducing|moving|bringing|saving)\\b)'), '$1, ')
      .replace(new RegExp('^([^,]{25,}), ' + ASIDE + ' [^,]+, and (?=(?:led|cut|closed|reduced)\\b)'), '$1 and ');
    return t.split(/\s+/).length >= 12 ? t : s;
  }
  // Your bullet that fits this ad best, its first result only.
  function bestProof(roles, ad, said, longest, about, head) {
    // A software job is shown by building work, not by an analyst's report.
    const builds = /\b(?:engineer|developer|programmer|architect|SMTS|MTS)\b/i.test(head || '') && !/\b(?:data|analytics|BI|sales|customer|client|reporting)\b/i.test(head || '');
    // What the ad says more than once is what it is about.
    const adw = new Map();
    const one = (w) => (w.length > 4 ? w.replace(/(?<!s)s$/, '') : w);      // services, service
    _rrWords(ad).map(one).forEach((w) => adw.set(w, (adw.get(w) || 0) + 1));
    const PLAIN = /^(?:including|include|which|when|where|what|have|has|had|was|were|are|our|you|your|they|across|through|within|while|both|more|most|other|than|then|test|tests|live|held|delivered|derived|produced|improvements?|use|used|uses|day|days|weeks?|months?|not|can|will|help|ability|every|single|set|using|with|from|the|and|for|their|that|this|into|work|team|teams|years|before|after|over|under|all|its|per|new|one|time|data|role)$/;
    const sells = sellingJob(head);
    const withClients = (t) => sells && /\bpre-?sales\b|\bbids?\b|\bproposals?\b|\bpresent(?:ed|ing)\b[^,]*\b(?:clients?|customers?|CTOs?|executives?)\b/i.test(t);
    let best = null;
    roles.forEach((r, ri) => r.bullets.forEach((b, bi) => {
      if (!r.co || (ri === 0 && bi === 0) || said.some((s) => copied(b, s) > 0.6) || /\.\s+[A-Z]/.test(b)) return;
      if (!/^(?:[A-Z][a-z]+ed|Built|Rebuilt|Led|Cut|Rewrote|Held|Set|Ran|Wrote|Won|Grew)\b/.test(b)) return;
      const first1 = firstResult(b.replace(/[.;\s]+$/, '').replace(sells ? /\s*\([^)]*\)$/ : /\s*\([^)]*[,\/][^)]*\)$/, '') + '.');
    const short = about ? onePoint(first1) : first1;
      if (short.split(/\s+/).length > longest) return;
      const hit = Array.from(new Set(_rrWords(short).filter((w) => !PLAIN.test(w)).map(one))).filter((w) => adw.has(w) && !PLAIN.test(w)).reduce((n, w) => n + Math.min(3, adw.get(w)), 0);
      const score = hit + (/\d/.test(short) ? 3 : 0) - (/^(?:Mentored|Trained|Chaired|Presented|Attended)\b/.test(short) ? 15 : 0) - (/pre-?sales/i.test(short) && !sells && !/pre-?sales|\bsales\b|\bbids?\b|proposals?\b/i.test((head || '') + ' ' + ad) ? 10 : 0) - ri * 0.5 - (about && short.split(/\s+/).length > 32 ? 6 : 0)
        // A number that measures something: "47 services in 11 months", "to 3".
        + (about && /\b(?:from|to|in|by|every|under)\s+(?:a release every\s+)?\d|\d+\s*%|\d[\d,.]*[kmb]?\s+(?:services|users|requests|hours|days|weeks|months)/i.test(short) ? 3 : 0)
        // It shows one of the skill areas the summary has just named.
        + (about || []).reduce((n, re, k) => n + (re.test(short) ? ([8, 4, 2, 1, 1][k] || 0) : 0), 0)
        // An AI job wants AI work, a security job security work.
        + ((/\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head || '') && /\bAI\b|[Aa]rtificial intelligence|natural language|\bNLP\b|PyTorch|TensorFlow(?!\.js)|machine learning/.test(short.split(',')[0]))
          || (/front-?end|full[- ]?stack|\bUI\b/i.test(head || '') && /\bReact\b/.test(short.split(',')[0])) || (/\bsecurity\b/i.test(head || '') && /security|access control/i.test(short)) ? (/\bmodels?\b|PyTorch/.test(short.split(',')[0]) ? 18 : 12) : 0)
        // A data engineering job wants a pipeline, not an app migration (ElevenLabs).
        + (/\bdata engineer/i.test(head || '') && /pipeline|data feed|PySpark|Airflow/i.test(short) ? 8 : 0)
        // An account, sales or customer success job is shown by work done with clients,
        // not by Terraform modules a client runs (Customer Success Manager, 30 Dec 2026).
        + (withClients(short) ? 25 : 0)
        - (builds && /\banalyst\b/i.test(r.title) ? 10 : 0);
      if ((hit > 0 || withClients(short)) && (!best || score > best.score)) best = { score, text: 'At ' + r.co + ', ' + (/^[A-Z][a-z]/.test(short) ? short.charAt(0).toLowerCase() : short.charAt(0)) + short.slice(1) };
    }));
    return best;
  }

  // ── THE SUMMARY AS A RECRUITER SCANS IT (25 Dec 2026) ──────────────────
  // "Developer might be better as it can work for all roles ... not to start
  // with the job title tailoring to, but you can end with the job title":
  // who you are, what you can do, the tools and languages, one result, and
  // the job. Every word of it is on the CV or the profile already.
  // [what it is called, how an ad says it, what on your side shows it]
  const SELLING = /\b(?:sales|pre-?sales|account|business development|customer success|client (?:partner|director|manager|executive|success|relationship)|partnerships?)\b/i;
  const sellingJob = (head) => SELLING.test(head || '') && !/\b(?:developer|programmer|software|back-?end|front-?end|full[- ]?stack|data (?:engineer|scientist|analyst)|machine learning)\b/i.test(head || '');
  const SUM_AREAS = [
    ['backend services', /\bback-?end\b|server-side/gi, /\bback-?end\b/i],
    ['REST APIs', /\bREST(?:ful)?\b|\bAPIs?\b/g, /\bREST\b|\bAPIs?\b|FastAPI|GraphQL/],
    ['microservices', /micro-?services?/gi, /micro-?services?/i],
    ['distributed systems', /distributed (?:systems?|computing)|large-scale|high-scale|at scale/gi, /distributed systems?|micro-?services|billions of requests/i],
    ['cloud infrastructure', /\bcloud\b|\bAWS\b|\bAzure\b|\bGCP\b|infrastructure/gi, /\bAWS\b|\bAzure\b|Terraform/],
    ['CI/CD', /CI\/CD|continuous (?:integration|delivery|deployment)|deployment pipelines?/gi, /CI\/CD|GitHub Actions|Jenkins/],
    ['incident response', /on-?call|incident|production support|tier-?0/gi, /on-?call|incident response/i],
    ['production monitoring', /monitoring|observability|reliability|\bSLOs?\b/gi, /Prometheus|Grafana|Datadog|monitoring/i],
    ['machine learning', /machine learning|\bML\b|\bAI models?\b|deep learning/gi, /PyTorch|TensorFlow|machine learning|AI model/i],
    ['large language models', /\bLLMs?\b|language models?|generative AI|\bRAG\b/gi, /\bLLMs?\b|language model/i],
    ['natural language processing', /\bNLP\b|natural language/gi, /\bNLP\b|natural language processing/i],
    ['data pipelines', /data pipelines?|\bETL\b|\bELT\b|data engineering|data warehous|data lakehouse|streaming (?:pipelines?|infrastructure)|Apache Spark/gi, /PySpark|Airflow|\bETL\b|data pipelines?/i],
    ['data analysis', /data analy|analytics|analy[sz]e data|analytical/gi, /\banalys[ie]s\b|\banalyst\b/i],
    ['reporting dashboards', /dashboards?|reporting|business intelligence|data visuali[sz]ation/gi, /Power BI|Tableau|dashboard|reporting/i],
    ['credit risk analysis', /credit risk|\brisk (?:analysis|management|model)/gi, /credit risk/i],
    ['regulatory reporting', /regulat(?:ory|ion)/gi, /regulatory/i],
    ['security architecture', /security architect|information security|cyber ?security|access control|ISO 27001/gi, /security architecture|access control/i],
    ['solution architecture', /solutions? (?:architect|design)|architecture/gi, /solutions? architect|architecture/i],
    ['technical pre-sales', /\bpre-?sales\b|\bsales\b|\bproposals?\b|\bRFPs?\b|\bdemos?\b/gi, /pre-?sales/i],
    ['stakeholder management', /\bclients?\b|customer-facing|stakeholders?/gi, /\bclients?\b|\bstakeholders?\b/i],
    ['web front ends', /front-?end|full[- ]?stack|user interfaces?|web (?:applications?|experiences?)/gi, /\bReact\b|front-?end/i],
    ['product management', /product (?:management|roadmap|owner|strategy)|roadmaps?/gi, /product manager|product owner/i],
    ['automated testing', /test automation|automated test\w*|unit test\w*/gi, /pytest|automated test/i],
    ['Agile delivery', /\bagile\b|\bscrum\b/gi, /\bagile\b|\bscrum\b/i],
    ['mentoring engineers', /mentor\w*|coaching/gi, /mentored \d* ?(?:junior )?engineers?/i],
  ];
  // "Go" is the language only where the ad writes it as one: "Go-to-market",
  // "go above and beyond" and "press go" are not it.
  const GO_NAMED = /\b[Gg][Oo][Ll][Aa][Nn][Gg]\b|(?:[,/(&+•|:]|^\s*-|\b(?:and|or|in|with|using|like|as|of|both|preferably))\s*\bG[oO]\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)|\bG[oO]\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)(?=\s*[,/)&+;|]|-based\b|\s+(?:and|or)\s+[A-Z]|\s+(?:services?|micro-?services?|developers?|engineers?|programming|language|experience|code(?:base)?|back-?end|modules?|\d))|[,/(]\s*go\s*[,/)]|\bin go\b(?!\s*[-/]?\s*(?:[Tt][Oo]|[Ll][Ii][Vv][Ee]|[Nn][Oo]|[Aa]bove|[Bb]eyond|[Tt]hrough|[Oo]ut|[Hh]ome|[Aa]head|[Ff]orward|[Mm]arket|the extra)\b)|^\s*G[oO]\s*$/m;
  const SUM_LANG = /^(?:Python|Java|Go|Golang|SQL|C|C\+\+|C#|TypeScript|JavaScript|Scala|Kotlin|Ruby|Rust|PHP|Swift|R|Bash|Perl|MATLAB|Dart|Elixir)$/;
  const SUM_NOT_TOOL = /^(?:roadmaps?|roadmapping|research|pre-?sales|customer-facing|back-?end|front-?end|audits?|auditing|compliance|agile.*|scrum|saas|paas|iaas|rest(?:ful)?(?: apis?)?|apis?|etl|elt|nlp|ci\/cd|micro-?services|cloud.*|public cloud|ai\b.*|ml|machine learning|deep learning|llms?.*|crm|html|css|.*\b(?:skills?|systems?|infrastructure|structures|patterns|algorithms|management|communication|development|security|analysis|analytics|design|testing|automation|orchestration|success|services?|networking|engineering|monitoring|modell?ing|visuali[sz]ation|warehousing|delivery|reporting))$/i;
  const listAnd = (x) => (x.length > 1 && x.some((t) => / and /.test(t)) ? x.slice(0, -1).join(', ') + ', and ' + x[x.length - 1] : x.length > 1 ? x.slice(0, -1).join(', ') + ' and ' + x[x.length - 1] : x[0] || '');
  function degreeWords(lines) {
    const st = lines.findIndex((x) => /^EDUCATION\b/i.test(x.trim()));
    if (st === -1) return '';
    const E = [];
    for (let n = st + 1; n < lines.length && !isHeading(lines[n].trim()); n++) if (lines[n].trim()) E.push(lines[n].trim());
    const KIND = [[/\b(?:PhD|Ph\.D\.?|Doctor(?:ate)?)\b/i, 'a PhD'], [/\bMBA\b/, 'an MBA'], [/\b(?:Master(?:'?s)?|MSc|M\.Sc\.?|MEng|MPhil)\b/i, 'a Master\'s'], [/\b(?:Bachelor(?:'?s)?|BSc|B\.Sc\.?|BEng)\b/i, 'a Bachelor\'s']];
    const SCHOOL = /\b(?:University|College|Institute|School|Polytechnic)\b/;
    const clean = (t) => t.replace(/\t.*$/, '').replace(/[,|]?\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}.*$/, '').replace(/[\s|,·]+$/, '').trim();
    for (const [re, word] of KIND) {
      const n = E.findIndex((x) => re.test(x));
      if (n === -1) continue;
      const parts = E[n].split(/\s*\|\s*|\t+/).map(clean).filter(Boolean);
      const deg = parts.find((x) => re.test(x)) || '';
      const f = /\bin\s+([A-Z][^|(]{2,70})/.exec(deg) || /\b(?:MSc|BSc|MEng|BEng|PhD)\)?,?\s+([A-Z][^|(]{2,70})/.exec(deg);
      const school = parts.find((x) => x !== deg && SCHOOL.test(x))
        || [E[n - 1], E[n + 1]].filter((x) => x && SCHOOL.test(x) && !KIND.some((k) => k[0].test(x))).map((x) => clean(x.split(/\t|\s\|\s/)[0]))[0] || '';
      return word + (f && word !== 'an MBA' ? ' in ' + clean(f[1]) : '') + (school ? ' from ' + school : '');
    }
    return '';
  }
  function composeSummary(lines, roles, ad, o) {
    if (!ad || !roles.length) return '';
    const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    const yr = /\b(\d{1,2})\+ years/.exec(lines[si + 1] || '');
    if (!yr) return '';
    const bul = roles.reduce((x, r) => x.concat(r.bullets), []).join('\n');
    // The job, as the headline prints it: what it names comes first.
    const head = lines.slice(1, Math.max(1, si)).map((x) => x.trim()).find((x) => x && !/[@|]|\d{4}|https?:|\.com|\+\d/.test(x) && x.length <= 70) || '';
    // Your skills as the CV lists them (spoken languages are another section).
    const items = []; let sec = '';
    lines.forEach((x) => {
      if (isHeading(x.trim())) { sec = x.trim(); return; }
      const m = /SKILLS/i.test(sec) && /^[^:]{3,60}:\s*(.+)$/.exec(x);
      if (m) m[1].split(/\s*,\s*/).forEach((t) => { if (t.trim() && items.indexOf(t.trim()) === -1) items.push(t.trim()); });
    });
    const at = (s, w) => { const m = new RegExp('(^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])', /^(?:Go|R|C|Rust|Swift|Dart)$/.test(w) ? '' : 'i').exec(s); return m ? m.index : -1; };
    const mine = items.filter((t) => !o.profileText || at(bul, t) !== -1 || at(o.profileText, t) !== -1);
    // Go is one piece of deployment tooling on this CV: named here only when
    // the ad asks for it, never to fill the row (Toast, DOCOsoft and Zinc,
    // 27 Dec 2026).
    const isGo = (t) => /^go(?:lang)?$/i.test(t);
    // C++ fills the row only where the ad wants a typed, object-oriented
    // language ("Python, C++, Terraform" for an Azure platform job).
    const noFill = (t) => t === 'C++' && !/object[- ]oriented|strongly[- ]typed|statically[- ]typed|systems programming|low[- ]latency/i.test(ad);
    const inAd = (t) => (isGo(t) ? ad.search(GO_NAMED) : at(ad, t));
    const order = (x) => x.map((t) => [t, inAd(t)]).filter((p) => p[1] !== -1).sort((p, q) => p[1] - q[1]).map((p) => p[0]);
    // "Skilled in" is for what your bullets show: the ad's own first, then
    // your others, so it is never one word long. What only your profile
    // names stays in Skills.
    // Your projects count as well as your jobs; EKS is Kubernetes.
    let part = '';
    const work = lines.filter((x) => { if (isHeading(x.trim())) { part = x.trim(); return false; } return /EXPERIENCE|EMPLOYMENT|PROJECTS?/i.test(part); }).join('\n');
    const shown = (t) => at(work, t) !== -1 || (/^Kubernetes$/i.test(t) && /\b(?:EKS|AKS|GKE)\b/.test(work));
    const pick = (x, min, max) => { const y = order(x.filter(shown)).slice(0, max); for (const t of x) if (y.length < min && y.indexOf(t) === -1 && !isGo(t) && !noFill(t) && shown(t)) y.push(t); return y; };
    const isTool = (t) => !SUM_LANG.test(t) && !/^(?:infrastructure as code|design patterns|data structures|runbooks?|dashboards?|(?!Spring$)[A-Za-z-]+(?:tion|ing|ment|ity|ship|ence|ical|ive|ness))$/i.test(t) && !SUM_AREAS.some((x) => x[0] === t.toLowerCase()) && /^[A-Za-z]/.test(t) && /[A-Z]/.test(t) && t.split(' ').length <= 3 && !SUM_NOT_TOOL.test(t);
    const codeAd = mine.some((t) => SUM_LANG.test(t) && inAd(t) !== -1) || /\b(?:software|developer|programming|coding|back-?end|front-?end)\b/i.test(ad);
    const langs = pick(mine.filter((t) => SUM_LANG.test(t)), !codeAd ? 0 : /\b(?:data|analyst|analytics|BI|reporting)\b/i.test(head) ? 2 : 3, 5);
    // What fills the row when the ad names fewer than three: tools of this
    // kind of job first, web tools last ("React, GraphQL and FastAPI" for a
    // pre-sales architect and a data engineer, 25 Dec 2026).
    const near = /\b(?:data|analyst|analytics|BI|reporting)\b/i.test(head) ? /^(?:Apache )?(?:Airflow|Spark|PySpark|Presto|Snowflake|Power BI|Tableau|SQL Server|dbt|BigQuery|Redshift)$/i
      : /\b(?:AI|machine learning|ML|NLP|LLM)\b/i.test(head) ? /^(?:PyTorch|TensorFlow|NLTK|MLflow|LangChain|AWS|Kubernetes|Docker)$/i : /^(?:AWS|Microsoft Azure|Azure|GCP|Kubernetes|Docker|Terraform|Helm)$/i;
    const web = /front-?end|full[- ]?stack|\bUI\b|\bweb\b/i.test(head) ? 0 : 2;
    const rank = (t) => (near.test(t) ? 0 : /^(?:React|GraphQL|Next\.js|Node\.js|Angular|Vue(?:\.js)?|FastAPI|Express)$/i.test(t) ? web : 1);
    const toolList = mine.filter(isTool).map((t, n) => ({ t, n })).sort((a, b) => rank(a.t) - rank(b.t) || a.n - b.n).map((z) => z.t);
    const tools = pick(toolList, 3, 6);
    if (langs.length + tools.length < 3) return '';
    const own = [bul, items.join('\n'), roles.map((r) => r.title).join('\n')].join('\n');
    // The job title decides first (Figma "AI Engineer", Ramp "Software
    // Engineer, Security, Cloud", 25 Dec 2026): an AI job is about machine
    // learning whatever else its ad mentions, and "work with product
    // managers" does not make an engineer one.
    const titleArea = (t) => (/\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head) && t === 'machine learning')
      || (/\bdata engineer/i.test(head) && t === 'data pipelines')
      || (/\bsecurity\b/i.test(head) && t === 'security architecture') ? 12
      // Beside it, the AI work the ad names comes before its reporting
      // ("machine learning and reporting dashboards", 25 Dec 2026).
      : /\b(?:AI|artificial intelligence|machine learning|ML)\b/i.test(head) && /^(?:large language models|natural language processing|data pipelines)$/.test(t)
        && ad.match(SUM_AREAS.find((x) => x[0] === t)[1]) ? 6 : 0;
    const offTitle = (t) => (t === 'product management' && !/\bproduct\b/i.test(head))
      // "backend services and technical pre-sales" (Stripe, 25 Dec 2026).
      || (t === 'technical pre-sales' && !/sales|solution|architect|consult|customer|client|partner|account|deployment|success/i.test(head));
    const top = SUM_AREAS.map((x, n) => ({ t: x[0], n, hit: x[2].test(own) && !offTitle(x[0]) ? titleArea(x[0]) + (ad.match(x[1]) || []).length + 4 * (head.match(x[1]) || []).length
        + (x[0] === 'technical pre-sales' && /\b(?:sales|account|pre-?sales)\b/i.test(head) ? 8 : 0) : 0 }))
      .filter((x) => x.hit).sort((p, q) => q.hit - p.hit || p.n - q.n).slice(0, 5);
    const about = top.map((x) => SUM_AREAS[x.n][2]);
    const code = roles.some((r) => /\b(?:engineer|developer|programmer|architect)\b/i.test(r.title));
    const known = roles.find((r) => knownTitle(r.title));
    // An architect job reads the architect title you held, not "Developer" (GE Vernova,
    // 29 Dec 2026: "Developer with a strong background ..." for a Delivery Solution Architect).
    const arch = /\barchitect\b/i.test(head) && roles.find((r) => /^(?:(?:Senior|Lead|Principal) )?(?:Solutions?|Cloud|Data|Software|Enterprise|Technical|Security|Integration) Architect$/i.test(String(r.title || '').trim()));
    // An account or sales job reads the title that met clients and wrote bids, and
    // leads with that work ("Developer with a strong background in cloud" for a
    // Major Account Manager, 30 Dec 2026). A coding job in a sales team stays a coding job.
    const selling = sellingJob(head);
    const client = selling && roles.find((r) => /^(?:(?:Senior|Lead|Principal) )?(?:(?:Solutions?|Enterprise|Technical|Pre-?sales) (?:Architect|Consultant|Engineer)|(?:Sales|Account|Customer Success|Client)\b.*)$/i.test(String(r.title || '').trim()));
    const who = arch ? arch.title.trim() : client ? client.title.trim() : code ? 'Developer' : known ? known.title : '';
    if (!who) return '';
    // "Best X: data, cloud and AI" (25 Dec 2026): what "Developer" alone
    // leaves out. Each only when a job held, or the degree, shows it; the
    // job's own field comes first.
    const eduAt = lines.findIndex((x) => /^EDUCATION\b/i.test(x.trim()));
    const edu = eduAt === -1 ? '' : lines.slice(eduAt, eduAt + 8).join('\n');
    const titled = (re) => roles.some((r) => re.test(r.title));
    const FIELD = {
      data: titled(/\b(?:analyst|data|analytics)\b/i) || /PySpark|Airflow|data pipelines?|Power BI|Tableau/.test(bul),
      cloud: /\b(?:AWS|Azure|GCP|Google Cloud|Terraform|EKS)\b/.test(bul),
      AI: /\bAI\b|machine learning|PyTorch|TensorFlow|\bNLP\b/i.test(bul) || /artificial intelligence|machine learning/i.test(edu),
      'client consulting': /\bclients?\b/i.test(bul) && (titled(/architect|consultant|pre-?sales/i) || /pre-?sales/i.test(bul)),
    };
    const first3 = client ? ['client consulting', 'cloud', 'data', 'AI'] : /\b(?:sales|account|customer|client|consultant|consulting|solutions? engineer|pre-?sales|success)\b/i.test(head) ? ['cloud', 'data', 'client consulting', 'AI']
      : /\b(?:AI|artificial intelligence|machine learning|ML|NLP|LLM|deep learning|data scientist)\b/i.test(head) ? ['AI', 'data', 'cloud']
      : /\b(?:data|analyst|analytics|BI|business intelligence|reporting|database|SQL|ETL)\b/i.test(head) ? ['data', 'cloud', 'AI'] : ['cloud', 'data', 'AI'];
    const fields = first3.filter((f) => FIELD[f]).slice(0, 3);
    // The employers you were at longest, in the CV's own order.
    const cos = [];
    roles.forEach((r) => { const c0 = cos.find((c) => c.co === r.co); if (c0) c0.n += r.months; else if (r.co) cos.push({ co: r.co, n: r.months, k: cos.length }); });
    const at3 = cos.slice().sort((p, q) => q.n - p.n || p.k - q.k).slice(0, 3).sort((p, q) => p.k - q.k).map((c) => c.co);
    const span = yr[1] + '+ years ' + (at3.length ? 'at ' + listAnd(at3) : 'of experience');
    const out = [who + ' with ' + (fields.length > 1 ? 'a strong background in ' + listAnd(fields) + ', and ' + span : span) + '.'];
    // The ad's two main skills your work shows, in the words recruiters search
    // for, and the tools. ("Cloud" is said already.)
    const two = top.map((x) => x.t).filter((t) => !(t === 'cloud infrastructure' && fields.indexOf('cloud') !== -1)).slice(0, 2);
    const kit = listAnd(langs.slice(0, 3).concat(tools).slice(0, 6));
    out.push(two.length ? 'Skilled in ' + listAnd(two) + ', with ' + kit + '.' : 'Works with ' + kit + '.');
    const p = bestProof(roles, ad, out, o.proof || 36, about, head);
    if (p) out.push(p.text);
    // The credential, and a spoken language when the ad asks for one you have.
    // Written short: "MSc in AI and Machine Learning, Imperial College London".
    const deg = degreeWords(lines).replace(/^an? /, '').replace(/^Master's(?= in )/, () => (/\bMSc\b/.test(edu) ? 'MSc' : 'Master\'s')).replace(/^Bachelor's(?= in )/, () => (/\bBSc\b/.test(edu) ? 'BSc' : 'Bachelor\'s'))
      .replace(/\bArtificial Intelligence\b/, 'AI').replace(/ from (?=[A-Z])/, ', ');
    if (deg) out.push(deg + '.');
    let ls = '';
    const spoken = [];
    lines.forEach((x) => {
      if (isHeading(x.trim())) { ls = x.trim(); return; }
      if (/^LANGUAGES$/i.test(ls)) for (const m of x.matchAll(/\b([A-Z][a-z]{3,11})\s*\((Native|Fluent|Advanced|Professional|Bilingual)[^)]*\)/g)) if (m[1] !== 'English' && new RegExp('\\b' + m[1] + '\\b').test(ad)) spoken.push(m[1] + ' (' + m[2].toLowerCase() + ')');
    });
    if (spoken.length) out.push('Speaks ' + listAnd(spoken) + '.');
    // The job, last.
    if (head) out.push('Aiming to apply this expertise to the ' + head.replace(/\s+(?:role|position)$/i, '') + ' role' + (o.company ? ' at ' + String(o.company).trim().replace(/\.$/, '') : '') + '.');
    return out.join(' ');
  }

  function recruiterRead(cv, letter, posting, profileText, company, maxWords) {
    let c = String(cv || ''), l = String(letter || '');
    const ad = String(posting || ''), changes = [];
    const cap = Math.max(7, yearsAsked(ad));
    const years = (s) => s.replace(/\b(\d{1,2})\+ years\b/g, (m0, n) => {
      if (+n <= 7 || +n <= yearsAsked(ad)) return m0;
      return Math.min(+n, cap) + '+ years';
    });
    const lines = c.split('\n');
    const roles = cvRoles(lines);
    const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    if (si !== -1 && lines[si + 1] && lines[si + 1].trim()) {
      const was = lines[si + 1];
      let y = years(was);
      if (y !== was) changes.push('years no higher than the ad needs');
      // 1. A job title every recruiter knows. The headline keeps the ad's own.
      const m = /^(.{2,90}?)(?= with \d{1,2}\+ years)/.exec(y);
      if (m) {
        const held = (w) => roles.some((r) => new RegExp('\\b' + w + '\\b', 'i').test(r.title));
        let t = m[1].trim();
        t = t.replace(/^(?:Senior[ /])?(Staff|Principal|Distinguished) (?=[A-Z])/, (m0, w) => (held(w) ? m0 : ''));
        // "Customer-facing Solutions Architect and Software Engineer": both known.
        if (!knownTitle(t) && !t.replace(/^Customer-facing /i, '').split(/\s+and\s+/).every(knownTitle)) {
          const part = t.split(/\s*[,(–—|]\s*|\s+-\s+/)[0].trim();
          const now = roles.find((r) => knownTitle(r.title));
          if (knownTitle(part)) t = part; else if (now) t = now.title;
        }
        if (t !== m[1].trim()) { y = t + y.slice(m[1].length); changes.push('summary opens on a job title everyone knows'); }
      }
      // 2. Up to four of the ad's tools that your bullets show, not one or two.
      const bul = roles.reduce((a, r) => a.concat(r.bullets), []).join('\n');
      const has = (s, w) => new RegExp('(^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9+#])').test(s);
      const row = lines.find((x) => /^(?:Tools|Programming|Languages)\b[^:]*:/.test(x.trim())) || '';
      const items = row.replace(/^[^:]*:/, '').split(',').map((x) => x.trim()).filter((x) => /^[A-Z]/.test(x) && x.split(' ').length <= 2);
      y = y.replace(/, working with ([^.]+)\./, (m0, list) => {
        const cur = list.split(/\s*,\s*|\s+and\s+/).filter(Boolean);
        if (cur.length > 2) return m0;
        const add = items.filter((t) => cur.indexOf(t) === -1 && has(ad, t) && has(bul, t)).slice(0, 4 - cur.length);
        if (!add.length) return m0;
        const all = cur.concat(add);
        changes.push('summary names the ad\'s tools your work shows');
        return ', working with ' + all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1] + '.';
      });
      // "Brings ownership experience from Meta to the X role." says nothing.
      {
        const S0 = y.split(/(?<=\.)\s+(?=[A-Z])/);
        const S1 = S0.filter((s, n) => n === 0 || !/^(?:Brings?|Bringing|Offers?) [^.]{0,80}\bto the [^.]+ role\.$/.test(s));
        if (S1.length < S0.length && S1.length > 1) { y = S1.join(' '); changes.push('filler sentence out of the summary'); }
      }
      // 3. The proof is not the line printed right under it.
      const first = roles[0] && roles[0].bullets[0];
      const S = y.split(/(?<=\.)\s+(?=[A-Z])/);
      const k = first ? S.findIndex((s, n) => n > 0 && copied(s.replace(/^At [^,]{2,40},\s+/, ''), first) >= 0.75) : -1;
      if (k !== -1) {
        const best = bestProof(roles, ad, S, 36);
        if (best) { S[k] = best.text; y = S.join(' '); changes.push('summary proof is not your first bullet again'); }
      }
      lines[si + 1] = y;
    }
    // 4. Ad wording that is nobody's skill, backed by nothing you wrote.
    if (profileText) {
      const own = (profileText + '\n' + roles.reduce((a, r) => a.concat(r.bullets), []).join('\n')).toLowerCase();
      let sec = '';
      lines.forEach((x, n) => {
        if (isHeading(x.trim())) { sec = x.trim(); return; }
        const m = /SKILLS/.test(sec) && /^([^:]{3,60}:\s*)(.+)$/.exec(x);
        if (!m) return;
        const parts = m[2].split(/\s*,\s*/);
        const cloud = /\b(?:AWS|Azure|Google Cloud|GCP)\b/.test(lines.join(' '));
        const keep = parts.filter((p) => !(/^(?!cloud|test|build|process|marketing|sales|workflow)\S+(?: \S+)? (?:orchestration|automation|infrastructure|enablement)$/i.test(p) && own.indexOf(p.toLowerCase()) === -1)
          && !(cloud && /^public cloud$/i.test(p)));
        if (keep.length && keep.length < parts.length) { lines[n] = m[1] + keep.join(', '); changes.push('ad wording out of Skills'); }
      });
    }
    // After Skills is final, so the summary never names what Skills dropped.
    if (si !== -1 && lines[si + 1] && lines[si + 1].trim()) {
      let whole = composeSummary(lines, roles, ad, { profileText, company });
      let en = si + 2; while (en < lines.length && lines[en].trim() && !isHeading(lines[en].trim())) en++;
      // Over the length rule, the degree is left to Education: a bullet never pays.
      const count = (t) => t.split(/\s+/).filter(Boolean).length;
      let room = maxWords ? maxWords - count(lines.join('\n')) + count(lines.slice(si + 1, en).join('\n')) : 999;
      const noDeg = (t) => t.replace(/ (?:MSc|BSc|Master's|Bachelor's|PhD|MBA)\b[^.]*\.(?= (?:Speaks|Aiming) )/, '');
      if (whole && count(whole) > room) whole = noDeg(whole);
      // Then up to 12 words of Skills this ad never names, last first.
      if (whole && count(whole) > room && count(whole) - room <= 12) {
        let sk = ''; const rows = [];
        lines.forEach((x, n) => { if (isHeading(x.trim())) sk = x.trim(); else if (/SKILLS/i.test(sk) && /^[^:]{3,60}:\s*\S/.test(x)) rows.push(n); });
        const low = ad.toLowerCase();
        for (const n of rows.reverse()) {
          const m = /^([^:]{3,60}:\s*)(.+)$/.exec(lines[n]), items = m[2].split(/\s*,\s*/);
          for (let k = items.length - 1; k >= 0 && items.length > 4 && count(whole) > room; k--) {
            if (low.indexOf(items[k].toLowerCase()) !== -1 || whole.indexOf(items[k]) !== -1) continue;
            room += count(items[k]); items.splice(k, 1);
          }
          lines[n] = m[1] + items.join(', ');
        }
      }
      for (const proof of [24, 20, 16, 12]) {
        if (!whole || count(whole) <= room) break;
        whole = composeSummary(lines, roles, ad, { profileText, company, proof: proof });
        whole = noDeg(whole);
      }
      if (whole && whole !== lines[si + 1]) {
        lines.splice(si + 1, en - si - 1, whole);
        changes.push('summary: who you are, what you can do, your tools, one result, the job');
      }
    }
    c = lines.join('\n');
    // 5. The letter is not the CV read aloud.
    if (l.trim()) {
      const l0 = l = years(l);
      const all = roles.reduce((a, r) => a.concat(r.bullets), []);
      l = l.split('\n').map((p) => p.split(/(?<=\.)\s+(?=[A-Z])/).map((s) => (all.some((b) => copied(b, s) >= 0.8) ? firstResult(s) : s)).join(' ')).join('\n');
      if (l !== l0) changes.push('the letter gives the result once, the CV the rest');
    }
    return { cv: c, letter: l, changes };
  }

  // ONE PASS CAN HOLD A BULLET BACK THAT THE NEXT ONE LETS IN (Holafly,
  // 25 Dec 2026, live): a restore is refused while the CV is over 990
  // words, and the steps after it shorten the CV. "Serving billions of
  // requests daily" and the "4 week live test" stayed out with room to
  // spare. The checks run once more on their own result when the first
  // pass changed something; a third pass never adds anything.
  // SKILLS AS ONE PLAIN LIST (Experian, ElevenLabs, Salesforce, 25 Dec 2026):
  // tailored from the popup they carry no "Tools: ..." label, every check
  // below reads labelled rows only, and so the new summary was never written
  // and no Skills check ran. The list gets a label for the checks and loses
  // it again after: the page looks as it did.
  const PLAIN_SKILLS = 'Skills list: ';
  function lastChecks(cv, letter, opts) {
    let sec = '', plain = false;
    const lines = String(cv || '').split('\n').map((x) => {
      if (isHeading(x.trim())) { sec = x.trim(); return x; }
      if (!SKILLS_HEAD.test(sec) || x.indexOf(':') !== -1 || x.split(',').length < 4) return x;
      plain = true;
      return PLAIN_SKILLS + x.trim();
    });
    if (!plain) return lastChecksOnRows(cv, letter, opts);
    const r = lastChecksOnRows(lines.join('\n'), letter, opts);
    return Object.assign({}, r, { cv: r.cv.split('\n').map((x) => (x.indexOf(PLAIN_SKILLS) === 0 ? x.slice(PLAIN_SKILLS.length) : x)).join('\n') });
  }
  // A Skills row a strict recruiter laughs at (Octopus Energy, 25 Dec 2026):
  // "Pricing" and "Billing" are what the employer's product does, and no
  // bullet or profile shows them; "Creative" alone is no skill's name.
  const SUBJECT_WORD = /^(?:pricing|billing|discounting|payments|charging|checkout|logistics|bookings?|subscriptions?|marketplace|insurance|retail|energy|healthcare|travel|gaming|media)$/i;
  const SKILL_NAME = { creative: 'Creativity', collaborative: 'Collaboration', analytical: 'Analytical skills', curious: 'Curiosity', proactive: 'Initiative', resilient: 'Resilience', troubleshoot: 'Troubleshooting', 'team player': 'Teamwork', adaptable: 'Adaptability', flexible: 'Flexibility', mentor: 'Mentoring' };
  function plainSkillRows(cv, profileText) {
    const lines = String(cv || '').split('\n');
    const st = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS$/.test(x.trim()));
    if (st === -1) return cv;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const rest = lines.slice(0, st).concat(lines.slice(end)).join('\n') + ' ' + String(profileText || '');
    const seen = new Set(lines.slice(st + 1, end).join(',').split(/[,:]/).map((t) => t.trim().toLowerCase()));
    const out = [];
    for (let n = st + 1; n < end; n++) {
      const m = /^([^:]{3,60}:\s*)?(.+)$/.exec(lines[n]);
      if (!m || !/\S/.test(lines[n])) { out.push(lines[n]); continue; }
      const items = m[2].split(/\s*,\s*/).map((t) => t.trim()).filter(Boolean).filter((t) => !SUBJECT_WORD.test(t) || new RegExp('\\b' + esc(t) + '\\b', 'i').test(rest))
        .map((t) => { const y = SKILL_NAME[t.toLowerCase()]; return !y ? t : seen.has(y.toLowerCase()) ? '' : y; }).filter(Boolean);
      if (items.length) out.push((m[1] || '') + items.join(', '));
    }
    return lines.slice(0, st + 1).concat(out, lines.slice(end)).join('\n');
  }
  // The CV leads with what the letter tells (MongoDB, 25 Dec 2026: the React
  // work stood last of seven under Meta). Bullets only change places.
  function storiesFirst(cv, letter) {
    const lines = String(cv || '').split('\n');
    const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const l = norm(letter);
    if (!l) return cv;
    // Without the first word: "Build" in one can be "built" in the other.
    const told = (x) => { const w = norm(BULLET.exec(x)[2]).split(' ').slice(1, 7); return w.length === 6 && l.indexOf(' ' + w.join(' ') + ' ') !== -1; };
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 2 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const rows = idx.map((i) => lines[i]);
      rows.filter(told).concat(rows.filter((x) => !told(x))).forEach((x, k) => { lines[idx[k]] = x; });
    }
    return lines.join('\n');
  }
  // UNDER 1,000 WORDS WITH EVERY BULLET (Toast, 25 Dec 2026, live: 1,033).
  // Your bullets are never cut. The room comes from what says a thing twice:
  // first Skills neither the ad nor a bullet names, then the summary's closing
  // line (the headline carries the same title), then Skills the ad does not ask
  // for and a bullet already shows. When all of that is still not
  // enough, nothing is touched: a CV over the rule loses nothing for nothing.
  const SUM_DEGREE = / (?:MSc|BSc|Master's|Bachelor's|PhD|MBA)\b[^.]*\.(?=\s*$| (?:Speaks|Aiming) )/;
  const MAX_WORDS = 999, CLOSER = / Aiming to apply this expertise to the [^\n]*\.\s*$/;
  const realWords = (t) => String(t || '').split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  function underTheRule(cv, ad) {
    if (realWords(cv) <= MAX_WORDS) return cv;
    const lines = String(cv).split('\n');
    const names = (s, v) => new RegExp('(^|[^A-Za-z0-9])' + esc(v) + '(?![A-Za-z0-9+#])', 'i').test(s);
    let sec = '';
    const at = lines.map((x) => { if (isHeading(x.trim())) sec = x.trim(); return sec; });
    const work = lines.filter((x, n) => /EXPERIENCE|EMPLOYMENT|PROJECT/i.test(at[n])).join('\n');
    // A tool the summary names stays in Skills.
    const kept = ad + '\n' + lines.filter((x, n) => /SUMMARY|PROFILE/i.test(at[n])).map((x) => x.replace(CLOSER, '')).join('\n');
    const over = () => realWords(lines.join('\n')) > MAX_WORDS;
    const rows = lines.map((x, n) => n).filter((n) => /SKILL/i.test(at[n]) && !isHeading(lines[n].trim()) && lines[n].indexOf(',') !== -1);
    const total = () => rows.reduce((a, n) => a + lines[n].split(',').length, 0);
    for (const want of [0, 1]) {
      const n = want && over() ? lines.findIndex((x) => CLOSER.test(x)) : -1;
      if (n !== -1) lines[n] = lines[n].replace(CLOSER, '');
      // Then the degree, which Education prints in full (Zinc, 26 Dec 2026: it
      // cost Terraform, FastAPI and the end of a project).
      const d = want && over() ? lines.findIndex((x, k) => /SUMMARY|PROFILE/i.test(at[k]) && SUM_DEGREE.test(x)) : -1;
      if (d !== -1) lines[d] = lines[d].replace(SUM_DEGREE, '');
      for (let r = rows.length - 1; r >= 0 && over(); r--) {
        const m = /^([^:,]{3,60}:\s*)?(.+)$/.exec(lines[rows[r]]);
        const its = m[2].split(/\s*,\s*/).filter(Boolean);
        for (let k = its.length - 1; k >= 0 && its.length > 3 && total() > 18 && over(); k--) {
          if (names(kept, its[k]) || (names(work, its[k]) ? 1 : 0) !== want) continue;
          its.splice(k, 1);
          lines[rows[r]] = (m[1] || '') + its.join(', ');
        }
      }
    }
    // Last, the tail of a long project line ("..., citing the source line
    // behind every signal and testing itself for hallucination"): what the
    // project does stays, its links carry the rest. Never a job's bullet.
    for (let n = lines.length - 1; n >= 0 && over(); n--) {
      if (!/^(?:SELECTED |KEY |PERSONAL )?PROJECTS?$/i.test(at[n]) || !/^\s*[-\u2022*]\s/.test(lines[n])) continue;
      const m = /^(\s*[-\u2022*]\s+[^,]{45,}?),\s.*$/.exec(lines[n]);
      if (m) lines[n] = m[1].replace(/[.\s]+$/, '') + '.';
    }
    return over() ? cv : lines.join('\n');
  }
  // SIX REAL CVS READ AS A RECRUITER READS THEM (26 Dec 2026: Toast,
  // DOCOsoft, BlueVoyant, Zinc, Post Acute Analytics, Ornua). Every word put
  // back is your own.
  /** A project line cut short ("... in a deployed model, then retrains.") gets
   *  your own ending back when there is room, else stops at the clause before. */
  function projectLinesWhole(cv, profileText) {
    const lines = String(cv || '').split('\n');
    const own = String(profileText || '').replace(/\\"/g, '"');
    let sec = '', words = realWords(cv);
    lines.forEach((x, n) => {
      if (isHeading(x.trim())) { sec = x.trim(); return; }
      const m = /^(\s*[-\u2022*]\s+)(.+?)\.?\s*$/.exec(x);
      if (!m || !/PROJECTS?$/i.test(sec)) return;
      const cut = /^(.{40,}?),\s+(?:and\s+)?then\s+[a-z]+$/.exec(m[2]);
      // Where your own line goes on after the last words printed here
      // ("ticker-level" is "ticker level" on some profiles).
      const tail = m[2].split(/[\s-]+/).slice(-5).map(esc).join('[\\s-]+');
      const hit = m[2].split(/\s+/).length < 8 ? null : new RegExp(tail + '(,[^."\\n]*)', 'i').exec(own);
      const rest = hit ? hit[1].trimEnd() : '', more = rest ? realWords(rest) : 0;
      if (rest && words + more <= MAX_WORDS) { lines[n] = m[1] + m[2] + rest + '.'; words += more; }
      else if (cut) lines[n] = m[1] + cut[1] + '.';
    });
    return lines.join('\n');
  }
  /** A degree keeps the name the university gave it ("MSc Artificial Intelligence and ML"). */
  function degreeNamesWhole(cv) {
    let sec = '';
    return String(cv || '').split('\n').map((x) => {
      if (isHeading(x.trim())) { sec = x.trim(); return x; }
      if (!/^EDUCATION\b/i.test(sec) || !/\b(?:MSc|BSc|MEng|BEng|PhD|Master|Bachelor|Degree)\b/i.test(x)) return x;
      return x.replace(/\bMachine Learning \(ML\)|\bML\b/g, 'Machine Learning').replace(/\bArtificial Intelligence \(AI\)|\bAI\b/g, 'Artificial Intelligence');
    }).join('\n');
  }
  /** A tool the ad names and your profile lists is in Skills (DOCOsoft, 26 Dec
   *  2026, live: "Platform Engineer (Azure SaaS)" names Azure five times, the
   *  profile lists it, and the CV never said it). */
  function profileTools(profileText) {
    const t = String(profileText || '').trim();
    if (t[0] !== '[') return [];
    let depth = 0, str = false, end = -1;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === '[') depth++; else if (c === ']' && !--depth) { end = i; break; }
    }
    let list = [];
    try { list = JSON.parse(t.slice(0, end + 1)); } catch (e) { return []; }
    // A nested list first ([[...skills], [...]]) reads the same.
    if (Array.isArray(list[0])) list = list[0];
    return list.filter((x) => typeof x === 'string' || (x && !/soft/i.test(x.category || ''))).map((x) => String(typeof x === 'string' ? x : x.name || '').trim())
      .filter((x) => x.length > 1 && x.length <= 40 && !SOFT_SKILL_ITEM.test(x));
  }
  const TOOL_ALSO = [[/^(?:google cloud(?: platform)?|gcp)$/i, 'Google Cloud(?: Platform)?|GCP'], [/^(?:microsoft )?azure$/i, 'Azure'], [/^aws$/i, 'AWS|Amazon Web Services'], [/^(?:apache )?spark$/i, '(?:Apache |Py)?Spark'],
    [/^nlp$/i, 'NLP|[Nn]atural [Ll]anguage [Pp]rocessing'], [/^ci\/cd$/i, 'CI/CD'], [/^node\.js$/i, 'Node(?:\\.js|JS)'], [/^kubernetes$/i, 'Kubernetes|K8s'], [/^machine learning$/i, '[Mm]achine [Ll]earning'], [/^deep learning$/i, '[Dd]eep [Ll]earning'], [/^frontend$/i, '[Ff]ront-?end']];
  function toolsBothName(cv, ad, profileText) {
    const lines = String(cv || '').split('\n');
    const st = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS$/.test(x.trim()));
    if (st === -1 || !ad) return cv;
    const row = lines.findIndex((x, n) => n > st && /\S/.test(x));
    if (row === -1 || lines[row].indexOf(',') === -1 || isHeading(lines[row].trim())) return cv;
    const add = [];
    for (const t of profileTools(profileText)) {
      const al = TOOL_ALSO.find((z) => z[0].test(t));
      const re = new RegExp('(^|[^A-Za-z0-9])(?:' + (al ? al[1] : esc(t)) + ')(?![A-Za-z0-9+#])', 'g');
      const n = (ad.match(re) || []).length;
      re.lastIndex = 0;
      if (n && !re.test(String(cv)) && !jfExcluded(t, {})) add.push({ t, n });
    }
    if (!add.length) return cv;
    add.sort((a, b) => b.n - a.n);
    lines[row] = lines[row].replace(/\s*$/, '') + ', ' + add.map((x) => x.t).join(', ');
    return lines.join('\n');
  }
  /** The first skills a recruiter reads are tools, not "Testing" or "Access
   *  Control"; Machine Learning is no "professional skill". Nothing is dropped. */
  const SKILL_AREA = /^(?:testing|scripting|automation|access (?:control|management)|saas|paas|incident (?:response|management)|(?:technical|team) leadership|leadership|observability|reliability|(?:[a-z-]+ )?(?:engineering|documentation|management|governance))$/i;
  const HARD_SKILL = /^(?:machine learning|deep learning|nlp|natural language processing|feature engineering|a\/b testing|computer vision)$/i;
  function toolsLeadSkills(cv, profileText) {
    const lines = String(cv || '').split('\n');
    const st = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS$/.test(x.trim()));
    if (st === -1) return cv;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const rows = [];
    for (let n = st + 1; n < end; n++) { const m = /^([^:]{3,60}:\s*)?(.+)$/.exec(lines[n]); if (m && /\S/.test(lines[n])) rows.push({ n, label: m[1] || '', items: m[2].split(/\s*,\s*/).filter(Boolean) }); }
    if (!rows.length) return cv;
    // A roadmap is no tool (GitLab, Senior Solutions Architect, live 29 Dec
    // 2026: "Python, TypeScript, SQL, Roadmap, Docker"): a skill only for a
    // product or programme job.
    const si0 = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    const job0 = lines.slice(1, Math.max(1, si0)).filter((x) => !/@/.test(x)).join(' ');
    if (!/\bproduct|program(?:me)?|project manager|\bowner\b/i.test(job0)) rows.forEach((r) => { const k = r.items.filter((t) => !/^(?:roadmaps?|roadmapping)$/i.test(t.trim())); if (k.length) r.items = k; });
    const first = rows[0];
    const soft = rows.find((r) => /professional|soft/i.test(r.label));
    const hard = soft ? soft.items.filter((t) => HARD_SKILL.test(t)) : [];
    if (hard.length && hard.length < soft.items.length && first !== soft) {
      soft.items = soft.items.filter((t) => !HARD_SKILL.test(t));
      const have = first.items.map((t) => t.toLowerCase());
      first.items = first.items.concat(hard.filter((t) => have.indexOf(t.toLowerCase()) === -1));
    }
    if (!first.label || first.label === PLAIN_SKILLS) {
      // What your work shows first, then what only the profile lists ("Java").
      const work = lines.slice(0, st).join('\n');
      const ALSO = [[/^kubernetes$/i, /\bEKS\b/], [/spark$/i, /PySpark/], [/^infrastructure as code$/i, /Terraform/], [/^ETL$/i, /pipeline|data feed/], [/^ci\/cd$/i, /GitHub Actions|Jenkins/], [/^LLMs?$/i, /\bLLMs?\b|language model/], [/^NLP$/i, /natural language/i], [/^(?:machine|deep) learning$/i, /PyTorch|TensorFlow/]];
      const shown = (t) => new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9+#])', 'i').test(work) || ALSO.some((z) => z[0].test(t) && z[1].test(work))
        // You are certified in it.
        || new RegExp('"[^"]*Certif[^"]*\\b' + esc(t) + '(?![A-Za-z0-9+#])[^"]*"').test(String(profileText || ''));
      const tools = first.items.filter((t) => !SKILL_AREA.test(t));
      if (tools.length >= 3) first.items = tools.filter(shown).concat(tools.filter((t) => !shown(t)), first.items.filter((t) => SKILL_AREA.test(t)));
    }
    rows.forEach((r) => { lines[r.n] = r.label + fixNames(r.items.join(', ')); });
    return lines.join('\n');
  }
  /** Mentoring is not the second thing an analyst or engineer is hired for: in
   *  a role it follows the work, unless the job leads people or the letter tells it. */
  function workBeforeMentoring(cv, letter) {
    const lines = String(cv || '').split('\n');
    const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    const head = lines.slice(1, Math.max(1, si)).filter((x) => !/@/.test(x)).join(' ');
    if (/\b(?:lead|manager|head|director|principal|staff|chief|vp|president|training|trainer|coach|enablement)\b/i.test(head)) return cv;
    const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const l = flat(letter);
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 3 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const people = (x) => { const t = BULLET.exec(x)[2]; return /^(?:Mentor(?:ed)?|Coached|Trained)\b/.test(t) && l.indexOf(flat(t).split(' ').slice(1, 7).join(' ')) === -1; };
      const rows = idx.map((i) => lines[i]);
      rows.filter((x) => !people(x)).concat(rows.filter(people)).forEach((x, k) => { lines[idx[k]] = x; });
    }
    return lines.join('\n');
  }
  /** Every summary shows one result (DOCOsoft and Post Acute Analytics had
   *  none: the CV was full). Its room comes from Skills the ad never names and
   *  a project's closing words, never from a job's bullet. */
  function resultInSummary(cv, ad) {
    const lines = String(cv || '').split('\n');
    const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    let sum = si === -1 ? '' : String(lines[si + 1] || '').trim();
    const ruled = underTheRule(String(cv || ''), String(ad || ''));
    if (!ad || !/\b\d{1,2}\+ years\b/.test(sum)) return ruled;
    const over = realWords(ruled) > MAX_WORDS, RESULT = /^(?:At|In) [A-Z][^,.]{1,40}, [a-z]/;
    let S = sum.split(/(?<=\.)\s+(?=[A-Z])/);
    const projects = (t) => { let sec = ''; return t.split('\n').filter((x) => { if (isHeading(x.trim())) sec = x.trim(); return /PROJECTS?$/i.test(sec); }).join('\n'); };
    const was = projects(String(cv)), had = S.some((x) => RESULT.test(x));
    if (had) {
      if (!over && projects(ruled) === was) return ruled;
      // Too long with this one: a shorter result, not a CV over the rule and
      // not a project without its ending.
      S = (S.filter((x) => !RESULT.test(x)).join(' ')).replace(CLOSER, '').replace(SUM_DEGREE, '').split(/(?<=\.)\s+(?=[A-Z])/);
      sum = S.join(' ');
    }
    const head = lines.slice(1, si).map((x) => x.trim()).find((x) => x && !/[@|]|\d{4}|https?:|\.com|\+\d/.test(x) && x.length <= 70) || '';
    // Work, not a board chaired or people trained.
    const roles = cvRoles(lines).map((r, n) => Object.assign({}, r, { bullets: r.bullets.filter((b, k) => (!n && !k) || !/^(?:Mentor|Train|Chair|Coach)ed\b/.test(b)) }));
    const about = SUM_AREAS.filter((x) => new RegExp('\\b' + esc(x[0]) + '\\b', 'i').test(sum)).map((x) => x[2]);
    const at = (T) => { const out = lines.slice(); out[si + 1] = T.join(' '); return underTheRule(out.join('\n'), ad); };
    let second = '';
    for (const longest of [36, 30, 26, 24, 22, 20, 18]) {
      const p = bestProof(roles, ad, S, longest, about, head);
      if (!p) continue;
      // The same result without its second half ("... in the browser and kept
      // patients engaged through an uncomfortable assessment").
      const half = /^(.{90,}?[a-z)]),? and (?:kept|cut|led|closed|removed|presented|ended|added|reduced|introduced) [^,]+\.$/.exec(p.text);
      for (const t of half ? [p.text, half[1] + '.'] : [p.text]) {
        const T = S.slice(); T.splice(Math.min(2, T.length), 0, t);
        const fit = at(T);
        if (realWords(fit) > MAX_WORDS) continue;
        if (projects(fit) === was) return fit;
        second = second || fit;               // it costs a project its last words
      }
    }
    if (had && !over) return ruled;
    if (second) return second;
    if (!over) return ruled;
    const bare = at(S);
    return realWords(bare) < realWords(ruled) ? bare : ruled;
  }
  /** A job about language models is told about yours (Zinc, "AI Harness
   *  Engineer", 26 Dec 2026: 15 lines on agents and LLMs, and the letter told a
   *  dashboard). Your own project line takes the place of the last story. */
  function modelWorkInLetter(letter, cv, ad, profileText) {
    const l = String(letter || ''), LM = /\bLLMs?\b|language models?/i;
    if (!/^\s*dear\b/im.test(l) || LM.test(l)) return l;
    const a0 = String(ad || ''), about = /\bLLMs?\b|language models?|\bagentic\b|\bAI agents?\b|generative AI|\bRAG\b|prompt engineering|\bClaude\b|\bOpenAI\b/gi;
    const n0 = (a0.match(about) || []).length;
    // "An agent per team": agents count once the ad is about models at all.
    if (n0 + (n0 ? (a0.match(/\bagents?\b/gi) || []).length : 0) < 3) return l;
    const lines = String(cv || '').split('\n');
    let sec = '', name = '', last = '', found = null;
    lines.forEach((x) => {
      const t = x.trim();
      if (isHeading(t)) { sec = t; name = ''; last = ''; return; }
      if (!/PROJECTS?$/i.test(sec) || !t || found) return;
      const b = /^[-\u2022*]\s+(.+)$/.exec(t);
      if (!b) { if (!/https?:|,/.test(t) && t.length < 40) name = t; last = t; return; }
      if (name && LM.test(b[1]) && /^[A-Z][a-z]+s\b/.test(b[1])) found = { name, text: b[1] };
    });
    if (!found) return l;
    let text = found.text.replace(/[.\s]+$/, '').replace(/an AI language model \(LLM\)/, 'an LLM');
    const own = String(profileText || ''), at = own.indexOf(text);
    if (at !== -1) text = text + (/^[^."\n]*/.exec(own.slice(at + text.length)) || [''])[0].trimEnd();
    const said = 'My own project ' + found.name + ' ' + text.charAt(0).toLowerCase() + text.slice(1) + '.';
    const P = l.split(/\n\s*\n/);
    const end = P.findIndex((x) => /I would welcome a conversation|right to work|can start on|notice/i.test(x));
    if (end < 3) return l;
    const S = P[end - 1].split(/(?<=\.)\s+(?=[A-Z])/);
    // Only a second or third story gives way; each employer keeps its first.
    if (S.length === 1 && /^At [^,]{2,40}, I also\b/.test(S[0])) P[end - 1] = said;
    else if (S.length > 1 && /^I\b/.test(S[S.length - 1])) { S.pop(); P[end - 1] = S.join(' '); P.splice(end, 0, said); }
    else return l;
    return P.join('\n\n');
  }
  // The opener names the employers the letter goes on to tell about (Toast,
  // 25 Dec 2026: "work I have done at Meta and Solim Health", then Meta and
  // Accenture), when their bullets show every need it lists. "I also" once
  // in the letter; and no keyword left in brackets at the end of a sentence (Huawei:
  // "... for customers (model monitoring).").
  function openerMatchesStories(letter, cv, ad) {
    let l = String(letter || '');
    if (!/^\s*dear\b/im.test(l)) return l;
    // "press go on everything" does not make a job centre on Go (Zinc on
    // Pinpoint, 26 Dec 2026): named only when the ad writes the language.
    if (ad && !GO_NAMED.test(ad)) {
      l = l.replace(/(\bIt centres on |because it centres on )([^.\n]+?)(, (?:the )?work I\b)/, (m0, a, list, z) => {
        const keep = list.split(/\s*,\s*|\s+and\s+/).filter((x) => x && !/^go(?:lang)?$/i.test(x));
        return keep.length ? a + (keep.length > 1 ? keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1] : keep[0]) + z : m0;
      });
    }
    const roles = cvRoles(String(cv || '').split('\n')).filter((r) => r.co && r.bullets.length);
    const told = Array.from(new Set(roles.map((r) => r.co))).filter((c, k) => new RegExp('\\bat ' + esc(c) + ',? I\\b', 'i').test(l)
      // "In my current role, I ..." tells about the first employer (Hostaway,
      // 26 Dec 2026: the opener dropped Meta, which the letter told first).
      || (c === (roles[0] && roles[0].co) && /\bIn my current role,? I\b/.test(l)));
    l = l.replace(/(\bIt centres on )([^.\n]+?), (?:the )?work I (?:have done|did|do) at ([^.\n]+)\./, (m0, a, list, where) => {
      const now = where.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      if (!told.length) return m0;
      const shows = (need, c) => {
        const al = NEED_SHOWN.find((z) => z[0].test(need));
        const re = al ? al[1] : new RegExp('(^|[^A-Za-z0-9])' + esc(need) + '(?![A-Za-z0-9])', 'i');
        return roles.some((r) => r.co === c && r.bullets.some((b) => re.test(b)));
      };
      let left = list.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      // The employer the letter tells first is named when it shows a need.
      const lead = roles[0].co, leads = told.indexOf(lead) !== -1 && now.indexOf(lead) === -1 && left.some((x) => shows(x, lead));
      if (!leads && now.every((c) => told.indexOf(c) !== -1)) return m0;
      const pick = [];
      while (left.length) {
        const best = told.map((c) => ({ c, n: left.filter((x) => shows(x, c)).length })).sort((x, y) => y.n - x.n)[0];
        if (!best.n) return m0;                       // only the other employer shows it: it stays
        pick.push(best.c); left = left.filter((x) => !shows(x, best.c));
      }
      const w = told.filter((c) => pick.indexOf(c) !== -1);
      const first = roles[0] && roles[0].co;
      const work = w.length > 1 ? 'work I have done at ' + w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1]
        : (w[0] === first && /In my current role/.test(l) ? 'the work I do at ' : 'the work I did at ') + w[0];
      return a + list + ', ' + work + '.';
    });
    l = l.replace(/(\w) \(([a-z][a-z-]+(?: [a-z-]+){0,3})\)(?=[.,])/g, '$1');
    return alsoOnce(l);
  }
  /** "I also" once in the whole letter (DOCOsoft, 27 Dec 2026: three sentences
   *  began with it). After "Previously, at X, I ..." the next one reads "While
   *  there, I ..."; any other says "I ...". The website's underTheRule.ts has
   *  the same rule. */
  function alsoOnce(letter) {
    let seen = false, there = false;
    return plainAlso(letter).split(/(\n\s*\n)/).map((para) => {
      let past = false;
      return para.replace(/(\bPreviously, at [A-Z][^,.\n]{1,40}, |\b[Aa]t [A-Z][^,.\n]{1,40}, |\bIn my current role, )?\bI ((?:also )*)(?=[a-z])/g, (m0, lead, al, at) => {
        if (lead) past = /^Previously/.test(lead);
        if (!al) return m0;
        if (!seen) { seen = true; return (lead || '') + 'I also '; }
        if (!lead && past && !there && /[.!?]\s+$/.test(para.slice(0, at))) { there = true; return 'While there, I '; }
        return (lead || '') + 'I ';
      });
    }).join('');
  }
  /** The checks below read "I also"; the last step varies it again. */
  function plainAlso(letter) { return String(letter || '').replace(/\bWhile there, I (?=[a-z])/g, 'I also '); }
  // ── THE CV IN THE ORDER THIS AD READS IT (27 Dec 2026) ─────────────────
  // Eleven real CVs read as a strict recruiter: a Cloud Security job found the
  // security architecture third under Accenture, a pre-sales job the bids
  // sixth and the MongoDB work fifth, an ML job opened Solim Health on HIPAA.
  // Bullets and projects only change places; every word is your own.
  // [how the ad says it, what in a bullet shows it, how much it counts]
  const FIT_AREAS = [
    [/machine learning|\bML\b|deep learning|\bAI models?\b|\bAI (?:engineer|scientist)/gi, /PyTorch|machine learning|ranking model|natural language|\bNLP\b|speech analysis/i, 1, 10, /\bAI\b|machine learning|\bML\b|\bdata scien/i],
    [/\bLLMs?\b|language models?|natural language|\bNLP\b|generative AI|\bagentic\b|\bAI agents?\b/gi, /natural language|\bNLP\b|speech analysis|language model/i, 1],
    [/data (?:pipelines?|engineer\w*|platforms?|warehous\w+|infrastructure|feeds?)|lakehouse|\bETL\b|\bELT\b|\bSpark\b|\bAirflow\b|streaming (?:pipelines?|infrastructure)/gi, /Spark|Airflow|data feed|data warehouse|data pipeline/i, 1],
    [/data analy\w+|analytics|reporting|dashboards?|Power BI|Tableau|business intelligence|visuali[sz]ation/gi, /Power BI|Tableau|reporting|analysis behind|dashboard/i, 1],
    [/back-?end|\bAPIs?\b|micro-?services|distributed systems?|low latency|high(?:ly)?[- ]availab\w+/gi, /back-?end|micro-?services|billions of requests/i, 1],
    [/front-?end|full[- ]?stack|\bReact\b|\bVue\b|user interfaces?|web (?:experiences?|applications?)/gi, /\bReact\b|front-?end/i, 1],
    [/\bcloud\b|\bAWS\b|\bAzure\b|\bGCP\b|Kubernetes|containeri[sz]ation/gi, /\bEKS\b|\bAWS\b(?! Transcribe| certif)|Terraform|Kubernetes/i, 1, 3],
    [/infrastructure[- ]as[- ]code|Terraform|Bicep|provision\w*|self-service|platform engineer\w*/gi, /Terraform|Helm/i, 1],
    [/CI\/CD|continuous (?:integration|delivery|deployment)|release engineering|rollbacks?|\bcanary\b|progressive delivery|deployment pipelines?/gi, /GitHub Actions|Jenkins|build pipeline checks/i, 1],
    [/monitoring|observability|alerting|\bSLOs?\b|on-?call|incidents?\b|reliability/gi, /Prometheus|Grafana|on-?call|incident response/i, 1],
    [/\bsecurity\b|least[- ]privilege|access (?:control|management)|encryption|ISO 27001|threats?\b/gi, /security architecture|access control|encryption/i, 1, 14],
    [/pre-?sales|\bsales (?:teams?|engineer\w*|cycles?|executives?|organi[sz]ation|partnership|process)|proposals?\b|\bRFPs?\b|\bdemos?\b|customer[- ]facing/gi, /pre-?sales/i, 1, 8, /sales|solutions? (?:architect|engineer|consult)|account/i],
    [/stakeholders?|roadmaps?|product manage\w+|requirements gathering|user stories/gi, /stakeholder|roadmap/i, 0.6],
    [/automated test\w*|test automation|unit test\w*|\btesting\b/gi, /pytest|acceptance testing|automated test/i, 0.8],
    [/\bclinical\b|clinicians?|health ?care|patients?\b/gi, /clinic|patient/i, 0.6],
    [/credit risk|\brisk\b|\bfraud\b|\bAML\b|regulatory|fintech|payments?\b|reconcil\w+/gi, /credit risk|money-laundering|regulatory|IFRS/i, 0.8],
  ];
  const headOf = (lines) => { const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
    return lines.slice(1, Math.max(1, si)).map((x) => x.trim()).find((x) => x && !/[@|\u00b7]|\d{4}|https?:|\.com|\+\d/.test(x) && x.length <= 160) || ''; };
  const LEADS_PEOPLE = /\b(?:lead|manager|head|director|principal|staff|chief|vp|president|training|trainer|coach|enablement)\b/i;
  const timesIn = (t, re) => (String(t).match(re) || []).length;
  /** Words an older rewording added after the end of your bullet, on this CV or
   *  in a draft from the website: you never said them (Fin, 27 Dec 2026). */
  const ADDED_ENDING = /(through AWS certification), including machine learning and AI\b|(solutions to client CTOs) in close collaboration with their teams\b/g;
  function bulletsForThisAd(cv, ad, letter) {
    const lines = String(cv || '').replace(ADDED_ENDING, (m0, a, b) => a || b).split('\n');
    if (!ad || String(ad).length < 200) return storiesFirst(lines.join('\n'), letter);
    const head = headOf(lines), said = notTheJob(ad).yes;
    const areas = FIT_AREAS.map((a) => { const n = timesIn(said, a[0]); return { show: a[1], w: a[2] * (Math.min(8, n) + (n && (a[4] || a[0]).test(head) ? a[3] || 8 : 0)) }; }).filter((a) => a.w >= 1);
    FIT_AREAS.forEach((a) => { a[0].lastIndex = 0; if (a[4]) a[4].lastIndex = 0; });
    const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), l = ' ' + flat(letter) + ' ';
    for (const r of experienceRoles(lines)) {
      const idx = r.bullets;
      if (idx.length < 2 || idx.some((i, k) => k && i !== idx[k - 1] + 1)) continue;
      const rows = idx.map((i, k) => {
        const t = BULLET.exec(lines[i])[2];
        const w = flat(t).split(' ').slice(1, 7), told = w.length === 6 && l.indexOf(' ' + w.join(' ') + ' ') !== -1;
        const names = Array.from(new Set(t.replace(/^\S+\s/, '').match(/\b[A-Z][A-Za-z]*(?:[.+#][A-Za-z+#]*)*/g) || [])).filter((x) => x.length > 2 || /[+#]/.test(x));
        const tools = names.reduce((n, x) => n + Math.min(3, timesIn(said, new RegExp('(^|[^A-Za-z0-9])' + esc(x) + '(?![A-Za-z0-9+#])', 'g'))), 0);
        const people = /^(?:Mentor(?:ed)?|Coached|Trained|Chaired)\b/.test(t);
        // What a bullet is mostly about counts in full; what it also names,
        // less: five words in passing do not make it the security work.
        const about = areas.filter((a) => a.show.test(t)).map((a) => a.w).sort((x, y) => y - x).slice(0, 3).reduce((n, x, j) => n + x * [1, 0.5, 0.25][j], 0);
        return { x: lines[i], s: about + Math.min(6, tools) + (told ? 5 : 0) + (people ? (LEADS_PEOPLE.test(head) ? Math.min(4, 2 * timesIn(said, /\bmentor\w*|\bcoach\w*/gi)) - 3 : -20) : 0) + (/\d/.test(t) ? 1 : 0), k };
      });
      rows.sort((a, b) => b.s - a.s || a.k - b.k).forEach((z, k) => { lines[idx[k]] = z.x; });
    }
    return lines.join('\n');
  }
  /** What the ad says the job is, without the part headed "What you won't
   *  own" (Zinc: "Procurement" and "Vendor management" stood in Skills). */
  function notTheJob(ad) {
    const yes = [], no = [];
    let out = false;
    String(ad || '').split('\n').forEach((x) => {
      const t = x.trim();
      if (/^(?:what (?:you|this (?:role|job|position))\W{0,2}\s*(?:won.?t|will not|don.?t|do not|isn.?t|is not|are not)\b|(?:this|the) (?:role|job) (?:is not|isn.?t) (?:about|for)\b|out of scope|not in scope)/i.test(t) && t.length < 80) { out = true; no.push(t); return; }
      if (out && t && t.length < 60 && !/[.;]$/.test(t) && /^[A-Z]/.test(t)) out = false;
      (out ? no : yes).push(x);
    });
    return { yes: yes.join('\n'), no: no.join('\n') };
  }
  /** The company that owns the employer ("Fin, now part of Salesforce") is no
   *  skill of the job, however often its notices name it, unless the ad asks
   *  for the product ("experience with Salesforce", "Salesforce CRM"). */
  const OWNED_BY = /(?:,\s*(?:now\s+|a\s+|proudly\s+)*|\b(?:is|are|now|became|becoming)\s+(?:now\s+|a\s+|proudly\s+)*)(?:part of|acquired by|owned by|(?:subsidiary|division|unit) of)\s+(?:the\s+)?([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,2})/g;
  function ownerNotSkill(ad, term) {
    const text = String(ad || ''), t = String(term || '').trim().toLowerCase();
    if (t.length < 2) return false;
    const names = Array.from(text.matchAll(OWNED_BY)).map((m) => m[1].replace(/\s+(?:Group|Inc|Ltd|LLC|Company|Corp(?:oration)?)$/, ''));
    const name = names.find((n) => n.toLowerCase() === t);
    if (!name) return false;
    const e = esc(name);
    return !new RegExp('\\b(?:[Ee]xperienced?|[Kk]nowledge|[Pp]roficien\\w*|[Ff]amiliar\\w*|[Ee]xpertise|[Ss]kill(?:s|ed)|[Hh]ands-on|[Uu]sing|[Ii]ntegrat\\w*|[Aa]dminist\\w*|[Cc]onfigur\\w*|[Cc]ertified)\\b[^.\\n]{0,60}(?<!\\b(?:at|join|joining|by|from|of) )\\b' + e + '(?![\\w-])(?! (?:employ|journey|famil|team|cultur|benefit))'
      + '|\\b' + e + ' (?:CRM|Apex|admin\\w*|APIs?|Lightning|Flow|CPQ|SOQL|certif\\w*|integrations?)\\b|[,:(/]\\s*' + e + '\\s*[,/)] ?(?:and |or )?[A-Z]').test(text);
  }
  /** Skills named the way a person lists them: no adjective ("Supportive"),
   *  no half name ("Apache"), no word misread ("embed security" is not
   *  embeddings), nothing this job leaves to others. The ad's two spellings
   *  ("GCP", "Google Cloud") both stay: a keyword scan reads them literally. */
  const TRAIT_ONLY = /^(?:pragmatic|supportive|motivated|passionate|apache|positive|energetic|hands-on|self-starter|organi[sz]ed)$/i;
  const SAY_SKILL = { researching: 'Research', prioritization: 'Prioritisation', microservices: 'Microservices',
    'verbal and written communication skills': 'Communication skills', 'written and verbal communication skills': 'Communication skills', 'pre-sales experience': 'Pre-sales' };
  function skillsForThisAd(cv, ad, profileText) {
    const lines = String(cv || '').split('\n');
    const st = lines.findIndex((x) => /^(?:[A-Z& ]*)SKILLS$/.test(x.trim()));
    if (st === -1) return cv;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const J = notTheJob(ad), rest = lines.slice(0, st).concat(lines.slice(end)).join('\n') + '\n' + String(profileText || '');
    const has = (s, t) => new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9+#])', 'i').test(s);
    // "Transforming customer service through AI" is what the employer sells.
    const serves = /\b(?:customer|client|sales|support|success|account|service|solutions?|consultant)\b/i.test(headOf(lines));
    const seen = new Set();
    let left = 0;
    const rows = [];
    for (let n = st + 1; n < end; n++) {
      const m = /^([^:]{3,60}:\s*)?(.+)$/.exec(lines[n]);
      if (!m || !/\S/.test(lines[n])) { rows.push({ n, keep: true }); continue; }
      const items = m[2].split(/\s*,\s*/).map((t) => t.trim()).filter(Boolean)
        .filter((t) => !TRAIT_ONLY.test(t) || has(rest, t) && !/^apache$/i.test(t))
        .filter((t) => !(J.no && has(J.no, t) && !has(J.yes, t) && !has(rest, t)))
        // "Embed security by design" is not embeddings; no KPI is asked for.
        .filter((t) => !(/^(?:embeddings?|KPIs?)$/i.test(t) && !has(rest, t) && !/\b(?:embeddings|KPIs?)\b/i.test(ad)))
        .filter((t) => !(!serves && /^(?:customer (?:service|support|success|experience)|crm)$/i.test(t) && !has(rest, t)))
        // "At Salesforce, we believe in equality": the owner, not a tool.
        .filter((t) => !(ownerNotSkill(ad, t) && !has(rest, t)))
        // "DynamoDB for core persistence" is a database, not a trait.
        .filter((t) => !(/^persistence$/i.test(t) && /\b(?:core|data|for|storage) persistence\b/i.test(ad)))
        .map((t) => SAY_SKILL[t.toLowerCase()] || t)
        .filter((t) => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
      left += items.length;
      rows.push({ n, text: items.length ? (m[1] || '') + items.join(', ') : null });
    }
    if (left < 6) return cv;
    const body = rows.filter((r) => r.keep || r.text !== null).map((r) => (r.keep ? lines[r.n] : r.text));
    return lines.slice(0, st + 1).concat(body, lines.slice(end)).join('\n');
  }
  /** Your saved projects, wherever they stand in the profile text. */
  function ownProjects(profileText) {
    const t = String(profileText || ''), out = [];
    const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object' && v.name && Array.isArray(v.bullets) && v.bullets.length && (v.techStack || v.liveUrl || v.codeUrl)) out.push(v); };
    for (let i = 0; i < t.length; i++) {
      if (t[i] !== '[') continue;
      let depth = 0, str = false, end = -1;
      for (let j = i; j < t.length; j++) {
        const c = t[j];
        if (str) { if (c === '\\') j++; else if (c === '"') str = false; continue; }
        if (c === '"') str = true; else if (c === '[') depth++; else if (c === ']' && !--depth) { end = j; break; }
      }
      if (end === -1) continue;
      try { walk(JSON.parse(t.slice(i, end + 1))); i = end; } catch (e) { /* not JSON: read on */ }
    }
    return out;
  }
  const PROJECT_WANTS = [
    [/\bLLMs?\b|language models?|generative AI|\bRAG\b|\bagentic\b|\bagents?\b|\bprompts?\b|hallucinat\w*|\bClaude\b|\bOpenAI\b/gi, /\bLLMs?\b|language model/i],
    [/\bMLOps\b|\bdrift\b|retrain\w*|\bcanary\b|progressive delivery|rollbacks?|\bCI\/CD\b|Kubernetes|model (?:monitoring|deployment)|machine learning|deployment strateg\w+/gi, /\bdrift\b|canary/i],
    [/\bcredit\b|\brisk\b|fairness|explainab\w*|fintech|\bpayments?\b|\baudits?\b/gi, /\bcredit risk\b/i],
    [/\bstreaming\b|\bKafka\b|\bPulsar\b|event-driven|real-time/gi, /Kafka/i],
  ];
  const projectText = (p) => [p.name, p.techStack, [].concat(p.bullets).join(' ')].join(' ');
  function projectScore(text, ad) {
    const tools = Array.from(new Set(String(text).match(/\b[A-Z][A-Za-z]*(?:[.+#/][A-Za-z+#]*)*/g) || [])).filter((x) => x.length > 2);
    return PROJECT_WANTS.reduce((n, a) => n + (a[1].test(text) ? Math.min(6, timesIn(ad, a[0])) : 0), 0)
      + Math.min(6, tools.reduce((n, x) => n + Math.min(2, timesIn(ad, new RegExp('(^|[^A-Za-z0-9])' + esc(x) + '(?![A-Za-z0-9+#])', 'g'))), 0));
  }
  function projectBlocks(lines) {
    const st = lines.findIndex((x) => /^(?:SELECTED |KEY |PERSONAL |TECHNICAL )?PROJECTS?$/i.test(x.trim()) && isHeading(x.trim()));
    if (st === -1) return null;
    let end = lines.findIndex((x, n) => n > st && isHeading(x.trim())); if (end === -1) end = lines.length;
    const blocks = [];
    let first = st + 1; while (first < end && !lines[first].trim()) first++;
    for (let n = first; n < end; n++) {
      const t = lines[n].trim(), prev = n > first ? lines[n - 1].trim() : '';
      if (t && !BULLET.test(lines[n]) && !/https?:|,/.test(t) && t.length < 40 && (n === first || !prev || /https?:/.test(prev) || BULLET.test(lines[n - 1]))) blocks.push({ name: t, rows: [] });
      if (blocks.length) blocks[blocks.length - 1].rows.push(lines[n]);
    }
    return blocks.length ? { first, end, blocks } : null;
  }
  /** The two projects this ad would ask about (DOCOsoft wants canary releases
   *  and rollback; the CV showed the credit risk API, not DriftGuard). */
  function projectsForThisAd(cv, ad, profileText) {
    const lines = String(cv || '').split('\n'), P = projectBlocks(lines);
    if (!P || !ad || P.blocks.length < 2) return cv;
    const said = notTheJob(ad).yes, own = ownProjects(profileText), key = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    const of = (name) => own.find((p) => key(p.name) === key(name));
    if (own.length < 2 || P.blocks.some((b) => !of(b.name) || b.rows.filter((x) => BULLET.test(x)).length !== 1)) return cv;
    const score = (p) => projectScore(projectText(p), said);
    const on = P.blocks.map((b) => ({ b, p: of(b.name) })).map((z) => Object.assign(z, { s: score(z.p) }));
    for (const p of own.filter((q) => !on.some((z) => z.p === q)).map((q) => ({ p: q, s: score(q) })).sort((x, y) => y.s - x.s)) {
      const low = on.slice().sort((x, y) => x.s - y.s)[0];
      if (p.s < low.s + 5 || !p.p.liveUrl || !p.p.codeUrl) continue;
      const rows = low.b.rows.map((x, n) => (n === 0 ? p.p.name : BULLET.test(x) ? BULLET.exec(x)[1] + String(p.p.bullets[0]).replace(/[.\s]+$/, '') + '.'
        : /https?:/.test(x) ? x.replace(/https?:\S+/g, (u) => (/github\.com/.test(u) ? p.p.codeUrl : p.p.liveUrl)) : /,/.test(x) ? String(p.p.techStack || '').replace(/\bGitHub Action\b(?!s)/, 'GitHub Actions') : x));
      on[on.indexOf(low)] = { b: { name: p.p.name, rows }, p: p.p, s: p.s, fresh: true };
    }
    const ends = P.blocks.map((b) => { let n = 0; while (n < b.rows.length && !b.rows[b.rows.length - 1 - n].trim()) n++; return b.rows.slice(b.rows.length - n); });
    const was = on.map((z) => z.p);
    if (on.length === 2 && on[1].s >= on[0].s + 4) on.reverse();
    if (!on.some((z) => z.fresh) && on.every((z, k) => z.p === was[k])) return cv;
    const body = [];
    on.forEach((z, k) => { const r = z.b.rows.slice(); while (r.length && !r[r.length - 1].trim()) r.pop(); body.push(...r, ...ends[k]); });
    return lines.slice(0, P.first).concat(body, lines.slice(P.end)).join('\n');
  }
  /** The end of a project line that answers this ad is not what gives way to
   *  the word limit ("testing itself for hallucination" on an AI agents job). */
  const ENDING_WANTED = [[/hallucinat/i, /\bLLMs?\b|language models?|hallucinat\w*|guardrails?|\bagents?\b|evaluat\w+ (?:systems?|for AI)/gi], [/canary|retrain/i, /\bcanary\b|rollbacks?|progressive delivery|\bMLOps\b|retrain\w*|\bCI\/CD\b/gi]];
  function endingsThisAdWants(cv, ad, profileText, maxWords) {
    let lines = String(cv || '').split('\n');
    const P = projectBlocks(lines), own = ownProjects(profileText), said = notTheJob(ad).yes;
    if (!P || !own.length || !ad) return cv;
    const key = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    const askedDegree = /\b(?:MSc|Master'?s?|PhD|postgraduate|advanced (?:degree|education))\b/i.test(said);
    for (const b of P.blocks) {
      const p = own.find((q) => key(q.name) === key(b.name)), row = b.rows.find((x) => BULLET.test(x));
      if (!p || !row || p.bullets.length !== 1) continue;
      const full = String(p.bullets[0]).replace(/[.\s]+$/, '').replace(/\bticker level\b/, 'ticker-level') + '.';
      const want = ENDING_WANTED.find((z) => z[0].test(full));
      if (!want || want[0].test(row) || timesIn(said, want[1]) < 3) continue;
      const T = lines.slice(), at = T.indexOf(row);
      if (at === -1) continue;
      T[at] = BULLET.exec(row)[1] + full;
      const raw = (t) => t.split(/\s+/).filter(Boolean).length, cap = maxWords ? Math.max(maxWords, raw(lines.join('\n'))) : Infinity;
      const over = () => { const t = T.join('\n'); return realWords(t) > MAX_WORDS || raw(t) > cap; };
      if (over()) T[at] = T[at].replace(/ without human intervention\.$/, '.');
      const si = T.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
      if (over() && si !== -1) T[si + 1] = T[si + 1].replace(CLOSER, '');
      if (over() && si !== -1 && !askedDegree) T[si + 1] = T[si + 1].replace(SUM_DEGREE, '');
      // Then Skills this ad never names, last first; the tools stay twelve.
      let sec = '';
      const rows = T.map((x, n) => { if (isHeading(x.trim())) { sec = x.trim(); return -1; } return /SKILL/i.test(sec) && x.indexOf(',') !== -1 ? n : -1; }).filter((n) => n !== -1);
      const total = () => rows.reduce((a, n) => a + T[n].split(',').length, 0);
      for (const n of rows.slice().reverse()) {
        const m = /^([^:,]{3,60}:\s*)?(.+)$/.exec(T[n]), its = m[2].split(/\s*,\s*/).filter(Boolean);
        for (let k = its.length - 1; k >= 0 && its.length > 3 && total() > 12 && over(); k--) {
          if (new RegExp('(^|[^A-Za-z0-9])' + esc(its[k]) + '(?![A-Za-z0-9+#])', 'i').test(said + '\n' + (T[si + 1] || ''))) continue;
          its.splice(k, 1); T[n] = (m[1] || '') + its.join(', ');
        }
      }
      // Then the other project's ending, when the ad does not ask for that.
      for (const o of P.blocks) {
        const y = o === b ? null : T.findIndex((x) => o.rows.indexOf(x) !== -1 && BULLET.test(x));
        if (y === null || y === -1 || !over() || ENDING_WANTED.some((z) => z[0].test(T[y]) && timesIn(said, z[1]) >= 3)) continue;
        const m = /^(\s*[-\u2022*]\s+[^,]{45,}?),\s.*$/.exec(T[y]);
        if (m) T[y] = m[1].replace(/[.\s]+$/, '') + '.';
      }
      // Last, the second half of the summary's result: its bullet says it.
      if (over() && si !== -1) T[si + 1] = T[si + 1].replace(/( (?:At|In) [A-Z][^,.]{1,40}, [^.]{70,}?),? and (?:kept|cut|cutting|led|closed|removed|removing|presented|presenting|ended|ending|reduced|reducing)\b[^.]*\.(?=\s|$)/, '$1.');
      if (!over()) lines = T;
    }
    return lines.join('\n');
  }
  function lastChecksOnRows(cv, letter, opts) {
    // The summary is written last, in the room your bullets leave.
    const finish = (r) => {
      const o = opts || {};
      const rr = recruiterRead(degreeNamesWhole(bulletsForThisAd(projectsForThisAd(r.cv, String(o.posting || ''), o.profileText), String(o.posting || ''), r.letter)), r.letter, String(o.posting || ''), String(o.profileText || ''), o.company, o.maxWords || 990);
      const lr = letterRead(rr.letter, rr.cv, o.posting);
      const LS = root.LetterStory;
      const why = o.why && LS && LS.whyFor ? LS.whyFor(o.why, { company: o.company, title: o.whyTitle, description: o.posting }) : '';
      // "environment Provisioning": the ad's capital, in your sentence.
      const low = (t) => String(t || '').replace(/([a-z+#] )(Provisioning|Monitoring|Automation|Reporting|Deployment|Troubleshooting|Backend|Frontend)(?= [a-z])/g, (m, a, w) => a + w.toLowerCase());
      lr.letter = low(lr.letter); rr.cv = rr.cv.split('\n').map((x) => (BULLET.test(x) ? low(x).replace(/\b(?:an?|the) Large (?:AI )?Language Model\b(?:\s*\(LLM\))?/g, 'a large language model (LLM)') : x)).join('\n');
      const model = modelWorkInLetter(lr.letter, rr.cv, String(o.posting || ''), o.profileText);
      if (model !== lr.letter) lr.changes.push('letter tells your own language model work');
      lr.letter = model;
      const said = why ? LS.addWhy(lr.letter, why) : lr.letter;
      if (said !== lr.letter) lr.changes.push('letter gives your own reason for this employer');
      const led = bulletsForThisAd(rr.cv, String(o.posting || ''), said);
      if (led !== rr.cv) lr.changes.push('the work this ad asks about leads each role');
      const cleaned = skillsForThisAd(plainSkillRows(led, o.profileText), String(o.posting || ''), o.profileText);
      if (cleaned !== led) lr.changes.push('skills row keeps real skills');
      const both = toolsBothName(cleaned, String(o.posting || ''), o.profileText);
      if (both !== cleaned) lr.changes.push('tools the ad names and your profile lists are in Skills');
      const proven = resultInSummary(both, String(o.posting || ''));
      if (proven !== both) lr.changes.push('under 1,000 words, every bullet kept, one result in the summary');
      const short = toolsLeadSkills(degreeNamesWhole(projectLinesWhole(endingsThisAdWants(proven, String(o.posting || ''), o.profileText, o.maxWords || 990), o.profileText)), o.profileText);
      if (short !== proven) lr.changes.push('project lines whole, degree in full, tools lead Skills');
      const spoken = openerMatchesStories(said, short, String(o.posting || ''));
      if (spoken !== said) lr.changes.push('letter opener and stories agree');
      return { cv: short, letter: spoken, changes: r.changes.concat(rr.changes, lr.changes) };
    };
    const first = lastChecksOnce(cv, letter, opts);
    if (!first.changes.length || (opts && opts._again)) return finish(first);
    const again = lastChecksOnce(first.cv, first.letter, opts);
    if (again.cv === first.cv && again.letter === first.letter) return finish(first);
    return finish({ cv: again.cv, letter: again.letter, changes: first.changes.concat(again.changes.filter((x) => first.changes.indexOf(x) === -1 || /your own bullet back/.test(x))) });
  }
  function lastChecksOnce(cv, letter, opts) {
    const o = opts || {};
    const posting = String(o.posting || '');
    let c = String(cv || '');
    let l = plainAlso(letter);
    const changes = [];
    const esc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const JDR = root.JDRequirements;
    // Who the employer is, with its owner.
    let family = [String(o.company || '').trim()].filter(Boolean);
    try {
      if (JDR && JDR.employerFamily && posting) {
        if (JDR.setEmployer) JDR.setEmployer(o.company || '');
        family = Array.from(new Set(family.concat(JDR.employerFamily(posting))));
      }
    } catch (e) {}
    const isFamily = (t) => family.some((n) => n && String(t).trim().toLowerCase() === n.toLowerCase());
    // Is a short tool name asked for by this posting at all?
    const asked = (t, strict) => {
      if (!posting) return true;
      try {
        if (JDR && JDR.filterAgainstPosting) {
          const r = JDR.filterAgainstPosting([t], posting);
          if (r.kept.length) return true;
          if (strict) return false;
        }
      } catch (e) {}
      // Literal, written as a name (case kept for short names), not a verb.
      const w = String(t);
      const re = new RegExp('(^|[^A-Za-z0-9])' + esc(w) + '(?![A-Za-z0-9+#])', w.length <= 3 ? 'g' : 'gi');
      let m;
      while ((m = re.exec(posting))) {
        const after = posting.slice(m.index + m[0].length, m.index + m[0].length + 14);
        if (/^go$/i.test(w) && /^[\s-]+(?:to|above|beyond|through|live|the extra|out|further|far)\b/i.test(after)) continue;
        return true;
      }
      return false;
    };

    // A skill neither this posting asks for nor your profile names was
    // invented: "CRM" from "Salesforce, the #1 AI CRM" (Fin), "Salesforce"
    // from WRITER's investor list ("Salesforce Ventures").
    const prof = String(o.profileText || '');
    const T0 = root.KeywordTaxonomy;
    const invented = (it) => {
      if (prof.length < 200 || !posting) return false;
      const t = String(it).trim();
      if (new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9])', t.length <= 3 ? '' : 'i').test(prof)) return false;
      try { if (T0 && T0.appearsIn && T0.appearsIn(prof, t)) return false; } catch (e) {}
      try { if (backedByProfile(t, prof, o.company || '')) return false; } catch (e) {}
      // "Git" in "GitHub Actions": a tool your work names inside another.
      if (t.length >= 3 && new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '[A-Z]').test(prof)) return false;
      // Only what the ad does not say at all as a skill: written nowhere,
      // or only in its owner's sentences, or only inside another name
      // ("Salesforce Ventures"). The ad's own words ("natural curiosity",
      // "ambitious") stay, as the Jobscan rule keeps them.
      const owners = family.filter((n) => n.toLowerCase() !== String(o.company || '').trim().toLowerCase());
      const sentences = posting.split(/(?<=[.!?])\s+|\n+/);
      const re = new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9])', t.length <= 3 ? '' : 'i');
      const said = sentences.filter((x) => re.test(x));
      const real = said.filter((x) => !owners.some((n) => new RegExp('(^|[^A-Za-z0-9])' + esc(n) + '(?![A-Za-z0-9])').test(x)))
        .filter((x) => { const m = new RegExp(esc(t) + '\\s+([A-Z][a-z]+)').exec(x); return !(m && /^(?:Ventures|Capital|Partners|Foundation|Inc|Group|Fund|Labs)$/.test(m[1])); });
      if (real.length) return false;
      if (said.length) return true;
      return !asked(t, true);
    };
    // "Airflow, Dagster, or similar" asks for one of them: with Airflow
    // yours, Dagster is not added (ElevenLabs, 24 Dec 2026).
    let metByOther = new Set();
    try {
      if (prof.length >= 200 && posting) {
        const items = [];
        c.split('\n').forEach((x) => { const m = /^\s*[^:\n]{2,60}:\s*(.+)$/.exec(x); (m ? m[1] : (/,/.test(x) ? x : '')).split(/\s*,\s*/).forEach((t) => { if (t.trim()) items.push(t.trim()); }); });
        const has = (t) => new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9])', String(t).length <= 3 ? '' : 'i').test(prof);
        metByOther = metByAlternative(anyOneOf(posting, items), has);
        metByOther = new Set(Array.from(metByOther).filter((t) => !has(t)));
      }
    } catch (e) { metByOther = new Set(); }
    // A WORD THE AD SAYS ABOUT ITSELF IS NOT A SKILL (Vodafone, 24 Dec
    // 2026): "Committed" from "Vodafone is committed to ensuring...",
    // "Resilience" from "our cyber resilience", "Flexibility" from the
    // benefits ("The flexibility to work how you perform best"). A plain
    // word your profile does not name, which the ad uses only in its
    // benefits or in sentences about the company, is left out. Anything
    // the ad also asks of you stays.
    const employerVoiceOnly = (() => {
      if (!posting) return () => false;
      const OFFER = /what'?s in it for you|what we offer|benefits|perks|why (?:join|work)|our commitment|equal opportunit|not a perfect fit|diversity|inclusion|about (?:us|the company)|life at /i;
      const ASK = /who we'?re looking for|who you are|what you'?ll (?:do|bring|need)|you'?ll bring|requirements|qualifications|responsibilit|great if you|nice to have|about the role|the role|skills|experience/i;
      const tagged = [];
      let inOffer = false;
      posting.split(/\n+/).forEach((ln) => {
        const t = ln.trim();
        if (!t) return;
        if (t.length < 70 && ASK.test(t)) inOffer = false;
        else if (t.length < 70 && OFFER.test(t)) inOffer = true;
        t.split(/(?<=[.!?])\s+/).forEach((x) => tagged.push({ x, offer: inOffer }));
      });
      const co = String(o.company || '').trim();
      const coRe = co ? new RegExp('(^|[^A-Za-z0-9])' + esc(co) + '(?![A-Za-z0-9])', 'i') : null;
      return (it) => {
        const t = String(it).trim();
        if (!/^[A-Za-z][a-z]+(?: [a-z]+){0,3}$/.test(t)) return false;
        if (prof.length >= 200 && new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9])', 'i').test(prof)) return false;
        const re = new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9])', 'i');
        const said = tagged.filter((s) => re.test(s.x));
        if (!said.length) return false;
        // The company's own: its benefits, a sentence naming it, or "our
        // cyber resilience" -- the word said of the company, not of you.
        const ours = new RegExp('\\bour\\s+(?:[a-z-]+\\s+){0,2}' + esc(t.toLowerCase()) + '\\b', 'i');
        const self = new RegExp('(^|[^A-Za-z0-9])' + (co ? esc(co) : '\\u0000') + '\\s+(?:is|are)\\s+(?:[a-z-]+\\s+){0,2}' + esc(t.toLowerCase()) + '\\b', 'i');
        return said.every((s) => s.offer || ours.test(s.x) || self.test(s.x));
      };
    })();
    // Sections of the CV.
    let lines = c.split('\n');
    const HEAD = /^[A-Z][A-Z &/]{3,}$/;
    const sectionAt = [];
    { let cur = ''; lines.forEach((x, n) => { if (HEAD.test(x.trim())) cur = x.trim(); sectionAt[n] = cur; }); }
    const SKILLROW = /^(\s*[^:\n]{2,60}:\s*)(.+)$/;
    // 1. Skills rows: no employer, one skill once.
    const normSkill = (t) => String(t).toLowerCase().replace(/\b(?:strong|excellent|good|great|solid|proven|effective|outstanding|exceptional)\b/g, '')
      .replace(/\bskills?\b/g, '').replace(/[-\s]+/g, ' ').trim();
    const postingLow = posting.toLowerCase();
    lines = lines.map((x, n) => {
      if (!/SKILL/.test(sectionAt[n] || '')) return x;
      const m = SKILLROW.exec(x);
      if (!m) return x;
      const items = m[2].split(/\s*,\s*/).map((s) => s.trim()).filter(Boolean);
      const out = [];
      for (let it of items) {
        if (isFamily(it)) { changes.push('dropped the employer from Skills: ' + it); continue; }
        // A tool as the ad writes it: "Dbt" is dbt (ElevenLabs, 24 Dec 2026).
        if (it.length <= 14 && /^[A-Za-z][\w.+#-]*$/.test(it)) {
          const forms = (posting.match(new RegExp('(?:^|[^A-Za-z0-9])(' + esc(it) + ')(?![A-Za-z0-9])', 'gi')) || [])
            .map((x) => x.replace(/^[^A-Za-z0-9]/, '')).filter((x, k, a) => a.indexOf(x) === k);
          // (Names like dbt only: "monitoring" in a sentence is no spelling.)
          if (it !== 'Go' && !/[aeiou]/i.test(it) && forms.length === 1 && forms[0] !== it && /^[a-z]/.test(forms[0]) && /^[A-Z][a-z]/.test(it)) { changes.push('written as the ad writes it: ' + forms[0]); it = forms[0]; }
        }
        if (invented(it)) { changes.push('dropped a skill neither the ad nor your profile names: ' + it); continue; }
        if (employerVoiceOnly(it)) { changes.push('dropped a word the ad says about itself, not about you: ' + it); continue; }
        if (metByOther.has(it.toLowerCase())) { changes.push('the ad asks for one of these, and you have another: ' + it); continue; }
        const k = normSkill(it);
        const j = out.findIndex((u) => normSkill(u) === k);
        if (j === -1) { out.push(it); continue; }
        // The ad's own words win; else the plainer one.
        const inAd = (s) => postingLow.indexOf(s.toLowerCase()) !== -1;
        // Both in the ad: the fuller one carries more of its words.
        if ((inAd(it) && !inAd(out[j])) || (inAd(it) && inAd(out[j]) && it.length > out[j].length)
          || (!inAd(it) && !inAd(out[j]) && it.length < out[j].length)) out[j] = it;
        changes.push('one skill once: ' + it);
      }
      // "Communication and interpersonal skills" beside both halves.
      const final = out.filter((it) => {
        const mm = /^(.+?)\s+and\s+(.+?)(?:\s+skills)?$/i.exec(it);
        if (!mm) return true;
        const a = normSkill(mm[1]); const b = normSkill(mm[2]);
        const has = (z) => out.some((u) => u !== it && normSkill(u).split(' ').pop() === z.split(' ').pop() && normSkill(u).indexOf(z) !== -1);
        return !(has(a) && has(b));
      });
      // "Management skills" beside "Stakeholder management", "Leadership
      // skills" beside "Technical leadership skills" (Vodafone, 24 Dec
      // 2026): the bare word says less than the skill already listed.
      const allRows = lines.filter((y, q) => /SKILL/.test(sectionAt[q] || '') && SKILLROW.test(y))
        .map((y) => SKILLROW.exec(y)[2]).join(', ').split(/\s*,\s*/).map((z) => z.trim()).filter(Boolean);
      const final2 = final.filter((it) => {
        const k = normSkill(it);
        if (!k || /\s/.test(k)) return true;
        const wider = allRows.find((u) => u !== it && normSkill(u).split(' ').length > 1 && normSkill(u).split(' ').pop() === k);
        if (wider) { changes.push('the wider skill only: ' + wider + ', not ' + it); return false; }
        return true;
      });
      return final2.length ? m[1] + final2.join(', ') : '';
    }).filter((x, n, a) => !(x === '' && n > 0 && /SKILL/.test(sectionAt[n] || '') && a[n - 1] === ''));
    const echoes = [];
    const swaps = [];
    // 2b. THE SAME ACHIEVEMENT TOLD TWICE IN ONE ROLE (Vodafone, 24 Dec
    // 2026): "Designed AI systems for early dementia detection, improving
    // clinical intervention..." beside "Designed and delivered artificial
    // intelligence and natural language processing systems for a dementia
    // detection product..."; "Led incident response efforts, creating
    // documentation..." beside "Held primary on-call responsibility...,
    // wrote the incident response documentation...". Words compared by
    // their stem, AI and NLP spelled out; the vaguer one goes -- the one
    // without figures, else the shorter.
    {
      const BUL = /^\s*[-•●▪◦*]\s+/;
      const STOP2 = /^(?:the|and|for|with|that|this|from|into|their|them|they|our|your|was|were|are|has|had|have|been|its|which|who|each|over|across|than|then|also|more|most|such|only|every|all|so|but|through|using|while|within)$/;
      const SPELL = { ai: 'artificial intelligence', nlp: 'natural language processing', ml: 'machine learning', ci: 'continuous integration', cd: 'continuous delivery' };
      const stems = (b) => new Set(b.replace(BUL, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
        .map((w) => SPELL[w] || w).join(' ').split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP2.test(w)).map((w) => w.slice(0, 6)));
      const roles = [];
      let cur = null;
      lines.forEach((x, n) => {
        if (BUL.test(x)) { if (!cur) { cur = []; roles.push(cur); } cur.push(n); }
        else if (x.trim()) cur = null;
      });
      const drop2 = new Set();
      roles.forEach((idx) => {
        for (let i = 0; i < idx.length; i++) for (let j = i + 1; j < idx.length; j++) {
          const a = idx[i], b = idx[j];
          if (drop2.has(a) || drop2.has(b)) continue;
          const A = stems(lines[a]), B = stems(lines[b]);
          let k = 0; A.forEach((w) => { if (B.has(w)) k++; });
          const small = Math.min(A.size, B.size);
          if (small < 6 || k < 4 || k / small < 0.4) continue;
          // A number both tell ("ISO 27001") is a name, not a result
          // (Vodafone run 7: "Directed security architecture..., ensuring
          // compliance with ISO 27001 standards" beside your bullet).
          const numsOf = (x) => x.match(/\d[\d,.]*/g) || [];
          const na = numsOf(lines[a]), nb = numsOf(lines[b]);
          const fa = na.filter((v) => nb.indexOf(v) === -1).length, fb = nb.filter((v) => na.indexOf(v) === -1).length;
          // Only an echo: two bullets that both carry figures are two results.
          if (fa && fb) continue;
          const loser = fa !== fb ? (fa > fb ? b : a) : (lines[a].length >= lines[b].length ? b : a);
          drop2.add(loser);
          echoes.push(lines[loser].replace(BUL, '').trim());
          // The summary or letter that quotes the dropped one now quotes the kept one.
          swaps.push([lines[loser].replace(BUL, '').trim().replace(/[.;\s]+$/, ''), lines[loser === a ? b : a].replace(BUL, '').trim().replace(/[.;\s]+$/, '')]);
          changes.push('one achievement once: ' + lines[loser].replace(BUL, '').slice(0, 50));
        }
      });
      if (drop2.size) lines = lines.filter((x, n) => !drop2.has(n));
      if (swaps.length) lines = lines.map((x) => swapAll(x, swaps));
    }
    // 1b. A LOOSER RETELLING OF ONE OF YOUR BULLETS GOES BACK TO YOURS
    // (Vodafone, 24 Dec 2026). The writer turned "Led the security
    // architecture for a regulated financial services client, covering
    // access control, credential rotation, network segmentation and
    // encryption, and closed all but three of their ISO 27001 pre-audit
    // gaps" into "Led security architecture initiatives for regulated
    // clients, addressing gaps identified in ISO 27001 audits" -- one client
    // became several and the detail went. It also added "Led incident
    // response efforts and author critical documentation..." at Meta, a
    // vaguer copy of the on-call bullet already there. A bullet that says
    // less than one of yours, in mostly your words, is replaced by yours,
    // or dropped when yours is already on the CV. The same wording in the
    // summary and the letter follows.
    if (prof.length >= 200) {
      const BUL = /^(\s*[-•●▪◦*]\s+)(.+)$/;
      const STOP = /^(?:the|and|for|with|that|this|from|into|their|them|they|our|your|was|were|are|has|had|have|been|its|which|who|each|over|across|than|then|also|more|most|such|only|every|all|so|but)$/;
      const toks = (x) => new Set(String(x).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP.test(w))
        .map((w) => { const v = w.replace(/ies$/, 'y').replace(/(?:ing|ed|s)$/, ''); return v.length >= 3 ? v : w; }));
      const nums = (x) => (String(x).match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]$/, ''));
      const ovl = (a, b) => { const A = toks(a), B = toks(b); if (!A.size) return 0; let k = 0; A.forEach((w) => { if (B.has(w)) k++; }); return k / A.size; };
      const flat = prof.replace(/\\n/g, '\n');
      const pool = flat.split(/[•●▪]|\n\s*[-*]\s+|"\s*,\s*"|\[\s*"|"\s*\]|\n{2,}/)
        // A bullet ends where the next role or section starts ("Data
        // Analyst · Citi", "05/2019 – 03/2021", "EDUCATION").
        .map((x) => x.split(/\n(?=[^\n]{0,80} [·|] [^\n]{2,60}\n|\s*(?:\d{2}\/)?(?:19|20)\d{2}\s*[–—-]|[A-Z][A-Z &/]{3,}\s*(?:\n|$))/)[0])
        .map((x) => x.replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim().replace(/^["\s]+|["\s]+$/g, ''))
        .map((x) => x.replace(/(?:\s*\([^()]*\))+\s*\.?\s*$/, '.'))
        .filter((x) => x.length >= 60 && x.length <= 420);
      // NO MONEY FIGURE COMES BACK (rule of 18 Dec: you took "£2.6bn" and
      // "£3.2m" out of your bullets). Your profile text holds both your
      // bullets and the CV you once uploaded; the old copy with the amount
      // loses to your bullet without it, and no restore brings one back.
      const MONEY = /[£$€]\s?\d[\d,.]*\s?(?:bn|m|k|million|billion)?/i;
      for (let q = pool.length - 1; q >= 0; q--) {
        if (MONEY.test(pool[q]) && pool.some((r, k) => k !== q && !MONEY.test(r) && ovl(pool[q], r) >= 0.75)) pool.splice(q, 1);
      }
      const WORDNUM = { two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
      // "Hold primary on-call..., wrote the... and led the review" (one
      // copy of your source mixes tenses): the first verb follows the rest.
      const PAST1 = { hold: 'Held', build: 'Built', own: 'Owned', deliver: 'Delivered', mentor: 'Mentored', lead: 'Led', run: 'Ran', write: 'Wrote', author: 'Authored', manage: 'Managed', design: 'Designed', drive: 'Drove' };
      const oneTense = (t) => {
        const m0 = /^([A-Z][a-z]+)\b/.exec(t);
        if (!m0 || !PAST1[m0[1].toLowerCase()]) return t;
        if (!/,\s+(?:and\s+)?(?:wrote|led|built|ran|drove|[a-z]{3,}ed)\b/.test(t)) return t;
        return PAST1[m0[1].toLowerCase()] + t.slice(m0[1].length);
      };
      const secNow = [];
      { let cur = ''; lines.forEach((x, n) => { if (HEAD.test(x.trim())) cur = x.trim(); secNow[n] = cur; }); }
      const expAt = (n) => /EXPERIENCE|EMPLOYMENT|WORK HISTORY/.test(secNow[n] || '');
      const drop = new Set();
      lines.forEach((x, n) => {
        const m = BUL.exec(x);
        if (!m || !expAt(n)) return;
        const body = m[2].trim();
        if (toks(body).size < 6) return;
        if (flat.indexOf(body.slice(0, 50)) !== -1) {                // already your words
          // ...unless a figure of yours fell out further on (Vodafone run
          // 6: "Rebuilt the credit risk reporting suite in SQL and Python
          // for a consumer lending portfolio" -- no "£2.6bn").
          const dg = (x) => (String(x).replace(/[£$€]\s?\d[\d,.]*\s?(?:bn|m|k|million|billion)?/gi, ' ').replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORDNUM[w.toLowerCase()] || w).match(/\d[\d,.]*/g) || []).map((v) => v.replace(/[,.]$/, ''));
          const mine = pool.find((q) => q.indexOf(body.slice(0, 50)) !== -1);
          if (!mine || mine.length < body.length || (MONEY.test(mine) && !MONEY.test(body))) return;
          const bn0 = dg(body);
          if (!dg(mine).some((v) => bn0.indexOf(v) === -1) || dg(body).some((v) => dg(mine).indexOf(v) === -1)) return;
          const own0 = oneTense(mine.replace(/(?:\s*\([^()]*\))+\s*\.?\s*$/, '').replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORDNUM[w.toLowerCase()] || w).replace(/[.;\s]+$/, '') + '.').replace(/[\u2018\u2019]/g, "'");
          const wc = (t) => String(t).split(/\s+/).filter(Boolean).length;
          if (wc(lines.join('\n')) - wc(body) + wc(own0) > (o.maxWords || 990)) return;
          lines[n] = m[1] + own0;
          swaps.push([body.replace(/[.;\s]+$/, ''), own0.replace(/[.;\s]+$/, '')]);
          changes.push('your own bullet back, with the figure it lost');
          return;
        }
        let best = null, bestO = 0;
        for (const cand of pool) {
          if (cand.length < body.length * 1.2) continue;
          // Your profile's keyword tags, "(MLOps) (model serving, ...)", are
          // not part of what you did; the plain bullet wins a tie.
          const o1 = ovl(body, cand) - (/\([^()]*,[^()]*\)\s*\.?$/.test(cand) ? 0.01 : 0);
          if (o1 > bestO) { bestO = o1; best = cand; }
        }
        // THE SAME OPENING, A WEAKER CLAIM (Vodafone, 24 Dec 2026): "Chaired
        // architecture review boards, ensuring compliance with security
        // standards and best practices" opens like yours ("Chaired the
        // architecture review board across three client accounts and
        // mentored four consultants") and then says what you never wrote;
        // "Rebuilt credit risk reporting systems..." dropped "£2.6bn" and
        // "four conflicting sources". Too few shared words for the test
        // above, the same first four words as yours: yours goes back.
        const lead4 = (x) => Array.from(toks(x)).slice(0, 4).join(' ');
        const bodyLead = lead4(body);
        let sameLead = false;
        // "serving billions of requests daily" is a figure too (DOCOsoft, 27 Dec
        // 2026: "optimising for high availability and low latency" stood there).
        const scale = /\b(?:hundreds|thousands|millions|billions) of\b/i, lostScale = !!best && bestO >= 0.35 && scale.test(best) && !scale.test(body);
        if (!lostScale && (!best || bestO < 0.55)) {
          const cand = toks(body).size >= 6 && pool.find((q) => q.length >= body.length && lead4(q) === bodyLead && toks(q).size >= 6);
          if (!cand) return;
          best = cand; sameLead = true;
        } else sameLead = lead4(best) === bodyLead;
        const bn = nums(best);
        if (nums(body).some((v) => bn.indexOf(v) === -1)) return;   // it carries a figure yours lacks
        // Yours is already on the CV: this one is only an echo.
        const twin = lines.findIndex((y, q) => q !== n && !drop.has(q) && BUL.test(y) && ovl(best, BUL.exec(y)[2]) >= 0.6);
        if (twin !== -1) { drop.add(n); changes.push('dropped a vaguer copy of a bullet already on the CV'); return; }
        // Otherwise a retelling stays, unless it lost what made yours
        // count: your figures gone, or one of something made several
        // ("a regulated financial services client" -> "regulated clients").
        // (Only a retelling of the whole bullet: one that kept a part of
        // yours on purpose is the writer's choice.)
        const noFigures = !/\d/.test(body) && /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|billion)s?\b/i.test(best)
          && (ovl(best, body) >= 0.6 || sameLead);
        // A figure of yours gone while another stayed (Vodafone run 6, 24
        // Dec 2026): "...for a consumer lending portfolio, replacing 4
        // conflicting sources" lost "£2.6bn"; "addressing access control and
        // encryption gaps before ISO 27001 audit" lost "closed all but three
        // ... gaps". Mostly your words, one of your figures missing.
        const digits = (x) => nums(String(x).replace(/[£$€]\s?\d[\d,.]*\s?(?:bn|m|k|million|billion)?/gi, ' ').replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORDNUM[w.toLowerCase()] || w))
          .concat((String(x).match(/\b(?:hundreds|thousands|millions|billions)\b/gi) || []).map((w) => w.toLowerCase()));
        const bodyN = digits(body);
        // (Only when it kept one of your figures and dropped another: a bullet
        // trimmed to no figures at all is the writer's choice.)
        const bestN = digits(best);
        const lostFigure = bestO >= 0.7 && bodyN.some((v) => bestN.indexOf(v) !== -1) && bestN.some((v) => bodyN.indexOf(v) === -1);
        const B = String(best).toLowerCase();
        const grown = (String(body).toLowerCase().match(/\b[a-z]{4,}s\b/g) || [])
          .some((w) => new RegExp('\\b' + w.slice(0, -1) + '\\b').test(B) && !new RegExp('\\b' + w + '\\b').test(B));
        // FIGURES OUT, PADDING IN (Vodafone run 8, 24 Dec 2026): "Led
        // incident response documentation and on-call responsibilities for
        // critical services, improving operational resilience" -- your "two
        // critical services" and "monthly for over a year" gone, "improving
        // operational resilience" added. A trim that adds nothing stays.
        const bestT = toks(best);
        const added = Array.from(toks(body)).filter((w) => !bestT.has(w)).length;
        const padded = bestO >= 0.55 && added >= 2 && bestN.length > 0 && bestN.some((v) => bodyN.indexOf(v) === -1);
        // (Below 0.6 shared words only padding or the same opening counts.)
        if (!lostScale && !noFigures && !lostFigure && !padded && !(grown && bestO >= 0.6) && !(sameLead && bestO < 0.6)) return;
        if (MONEY.test(best) && !MONEY.test(body)) return;   // never an amount you took out
        let own = best.replace(/(?:\s*\([^()]*\))+\s*\.?\s*$/, '')
          .replace(/\b(two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORDNUM[w.toLowerCase()] || w).replace(/[.;\s]+$/, '') + '.';
        own = oneTense(own).replace(/[\u2018\u2019]/g, "'");
        // Never past the length rule (990 words).
        const words = (t) => String(t).split(/\s+/).filter(Boolean).length;
        const cap = o.maxWords || 990;
        if (words(lines.join('\n')) - words(body) + words(own) > cap) return;
        lines[n] = m[1] + own;
        swaps.push([body.replace(/[.;\s]+$/, ''), own.replace(/[.;\s]+$/, '')]);
        changes.push('your own bullet back in place of a looser retelling');
      });
      if (drop.size) lines = lines.filter((x, n) => !drop.has(n));
      if (swaps.length) lines = lines.map((x) => swapAll(x, swaps));
    }
    // 1b. SALESFORCE (25 Dec 2026): "Agile", "Agile/Scrum" and "Agile
    // development" side by side; "CRM" and "Customer success" out of
    // "Salesforce is the #1 AI CRM ..."; and Go and SQL, which the ad asks
    // for and the bullets show, missing from Skills.
    {
      const rowsAt = [];
      lines.forEach((x, n) => { if (/SKILL/.test(sectionAt[n] || '') && SKILLROW.test(x) && !/^\s*(?:spoken\s+)?languages?\s*:/i.test(x)) rowsAt.push(n); });
      // (The section marks are from before any line was removed.)
      const itemsOf = (n) => SKILLROW.exec(lines[n])[2].split(/\s*,\s*/).map((z) => z.trim()).filter(Boolean);
      const aligned = rowsAt.length && rowsAt.every((n) => /SKILL/.test((() => { let k = n; while (k > 0 && !HEAD.test(lines[k].trim())) k--; return lines[k]; })()));
      if (aligned) {
        const all = [].concat(...rowsAt.map(itemsOf));
        const longer = (it, re) => all.some((u) => u !== it && re.test(u));
        const coName = String(o.company || '').trim();
        const slogan = (it) => {
          if (!coName || prof.length < 200 || !posting) return false;
          const re = new RegExp('(^|[^A-Za-z0-9])' + esc(it) + '(?![A-Za-z0-9])', 'i');
          if (re.test(prof)) return false;
          const said = posting.split(/(?<=[.!?])\s+|\n+/).filter((x) => re.test(x));
          return said.length > 0 && said.every((x) => new RegExp('^\\W*' + esc(coName) + ' (?:is|are) (?:the|a|an)\\b', 'i').test(x));
        };
        const drop = (it) => (/^agile$/i.test(it) && longer(it, /^agile\b.+/i))
          || (/^(?:written|oral|verbal) communication(?: skills)?$/i.test(it) && longer(it, new RegExp('\\b' + it.split(' ')[0] + '\\b.*\\bcommunication\\b', 'i')))
          || slogan(it);
        rowsAt.forEach((n) => {
          const was = itemsOf(n); const now = was.filter((it) => !drop(it));
          if (now.length === was.length || !now.length) return;
          lines[n] = SKILLROW.exec(lines[n])[1] + now.join(', ');
          changes.push('Skills without: ' + was.filter(drop).join(', '));
        });
        // Languages the ad names and a job of yours shows.
        const bul = lines.filter((x, n) => /^\s*[-•●▪◦*]\s+/.test(x)).join('\n');
        const word = (t) => new RegExp('(^|[^A-Za-z0-9])' + esc(t) + '(?![A-Za-z0-9+#])');
        const listed = [].concat(...rowsAt.map(itemsOf));
        const add = posting ? ['Go', 'Java', 'Python', 'SQL', 'C++', 'C#', 'TypeScript', 'JavaScript', 'Scala', 'Kotlin', 'Rust', 'Ruby']
          .filter((t) => word(t).test(bul) && asked(t) && word(t).test(posting) && !listed.some((u) => new RegExp('^' + esc(t) + '(?:$|[ (/](?!Server))').test(u))) : [];
        if (add.length) {
          const at = rowsAt.find((n) => !/methods|professional skills|soft skills/i.test(lines[n]));
          if (at !== undefined) { const m = SKILLROW.exec(lines[at]); lines[at] = m[1] + add.concat(itemsOf(at)).join(', '); changes.push('asked for and shown in your work: ' + add.join(', ')); }
        }
      }
    }
    // 2. One bullet once in a role: the same first words, whatever the tense.
    {
      const BUL = /^\s*[-•●▪◦*]\s+/;
      const stem = (b) => b.replace(BUL, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
        .map((w) => w.replace(/(?:ed|d|s)$/, '')).slice(0, 6).join(' ');
      let roleStart = 0;
      const drop = new Set();
      for (let n = 0; n < lines.length; n++) {
        if (!BUL.test(lines[n])) { if (lines[n].trim() && !BUL.test(lines[n])) roleStart = n; continue; }
        for (let k = roleStart; k < n; k++) {
          if (drop.has(k) || !BUL.test(lines[k])) continue;
          if (stem(lines[k]).length > 12 && stem(lines[k]) === stem(lines[n])) {
            // Keep the one with figures and detail.
            const score = (b) => (/\d/.test(b) ? 100 : 0) + b.length;
            drop.add(score(lines[k]) >= score(lines[n]) ? n : k);
            changes.push('one bullet once');
          }
        }
      }
      if (drop.size) lines = lines.filter((x, n) => !drop.has(n));
    }
    // 3. Certifications only when your profile keeps them.
    if (o.showCertifications === false) {
      const st = lines.findIndex((x) => /^(?:CERTIFICATIONS?|CERTIFICATES|LICENSES?\s*(?:&|AND)\s*CERTIFICATIONS?)$/i.test(x.trim()));
      if (st !== -1) {
        let en = lines.length;
        for (let n = st + 1; n < lines.length; n++) if (HEAD.test(lines[n].trim())) { en = n; break; }
        let s0 = st; while (s0 > 0 && !lines[s0 - 1].trim()) s0--;
        lines = lines.slice(0, s0).concat([''], lines.slice(en));
        changes.push('Certifications left out, as your profile asks');
      }
    }
    // A GRADE IS NOT WHAT YOU ARE: "Software Engineering SMTS with 9+ years"
    // (Salesforce's own grade). The headline keeps the ad's title; the
    // sentence says the job.
    {
      const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
      if (si !== -1 && lines[si + 1]) {
        const y = lines[si + 1].replace(/^(?:(?:Senior|Lead|Principal|Associate) )?Software Engineer(?:ing)?,? (?:A|S|L|P)?MTS(?= with \d)/, 'Software Engineer');
        if (y !== lines[si + 1]) { lines[si + 1] = y; changes.push('summary says the job, not the grade'); }
      }
    }
    // 4. The summary claims no tool the posting does not ask for.
    {
      const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
      if (si !== -1 && lines[si + 1]) {
        lines[si + 1] = lines[si + 1].replace(/,\s*working with ([^.]+)\./, (m0, list) => {
          const parts = list.split(/\s*,\s*|\s+and\s+/).map((p) => p.trim()).filter(Boolean);
          const keep = parts.filter((p) => !isFamily(p) && asked(p));
          if (keep.length === parts.length) return m0;
          changes.push('summary names only tools the posting asks for');
          if (!keep.length) return '.';
          return ', working with ' + (keep.length > 1 ? keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1] : keep[0]) + '.';
        });
      }
    }
    // 5. A SUMMARY SENTENCE CUT MID-LIST (Vodafone, 24 Dec 2026): "At
    // Accenture, led the security architecture for a regulated financial
    // services client, covering access control." stops where your bullet
    // goes on ("..., credential rotation, network segmentation and
    // encryption, and closed all but 3 gaps..."). The sentence takes the
    // whole bullet.
    {
      const si = lines.findIndex((x) => /^(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)$/.test(x.trim()));
      if (si !== -1 && lines[si + 1] && lines[si + 1].trim()) {
        const buls = lines.filter((x) => /^\s*[-•●▪◦*]\s+/.test(x)).map((x) => x.replace(/^\s*[-•●▪◦*]\s+/, '').trim());
        const sents = lines[si + 1].split(/(?<=\.)\s+(?=[A-Z])/);
        let hit = false;
        const out = sents.map((x) => {
          const m = /^((?:Previously, )?(?:At|In my current role at) [^,]{2,40},\s+)?(.+?)\.?$/.exec(x.trim());
          if (!m) return x;
          const tail = m[2].toLowerCase();
          if (tail.length < 40) return x;
          const b = buls.find((y) => y.toLowerCase().indexOf(tail) === 0 && /^,/.test(y.slice(tail.length)));
          if (!b) return x;
          hit = true;
          const full = b.replace(/[.;\s]+$/, '') + '.';
          return m[1] ? m[1] + full.charAt(0).toLowerCase() + full.slice(1) : full;
        });
        if (hit) { lines[si + 1] = out.join(' '); changes.push('summary sentence finished as your bullet says it'); }
      }
    }
    // 6. Skills rows read as the PDF draws them: a "continued" row joins its
    // list, no blank line inside the section.
    {
      const st = lines.findIndex((x) => /^(?:TECHNICAL\s+)?SKILLS(?:\s+&\s+\w+)?$/.test(x.trim()));
      if (st !== -1) {
        let en = st + 1; while (en < lines.length && !HEAD.test(lines[en].trim())) en++;
        const rows = [];
        lines.slice(st + 1, en).forEach((x) => {
          const m = /^\s*([A-Z][\w &/+().-]{1,40}?)(\s+continued)?:\s*(.+)$/.exec(x);
          if (!m) { if (x.trim()) rows.push(x); return; }
          // (Case stays as the ad writes it: an earlier check sets it.)
          const items = m[3].split(/\s*,\s*/).filter(Boolean);
          const prev = m[2] ? rows.find((r) => typeof r === 'object' && r[0] === m[1].trim()) : null;
          if (prev) prev[1].push(...items); else rows.push([m[1].trim(), items]);
        });
        const out = rows.map((r) => (typeof r === 'object' ? r[0] + ': ' + r[1].join(', ') : r));
        const before = lines.slice(st + 1, en).filter((x) => x.trim()).join('\n');
        if (out.join('\n') !== before) { lines.splice(st + 1, en - st - 1, ...out, ''); changes.push('skills rows as the PDF shows them'); }
      }
    }
    c = lines.join('\n').replace(/\n{3,}/g, '\n\n');

    // The headline is the job's title, without the board's country.
    {
      const C = c.split('\n');
      if (C[1] && !/[@|]/.test(C[1]) && C[1].trim().length < 90) {
        const t1 = cleanJobTitle(C[1].trim(), '');
        if (t1 && t1 !== C[1].trim()) { C[1] = t1; c = C.join('\n'); changes.push('headline without the country'); }
      }
    }
    // THE LETTER.
    if (l.trim()) {
      if (swaps.length) l = swapAll(l, swaps);
      // The echo the CV dropped is not told in the letter either: "At Meta,
      // I led incident response efforts, creating documentation... I also
      // held primary on-call responsibility..." keeps the second, as "At
      // Meta, I held...".
      echoes.forEach((e) => {
        const head = e.replace(/[.;\s]+$/, '').slice(0, 40).toLowerCase();
        if (head.length < 25) return;
        l = l.replace(/(^|\n|(?<=[.!?]) )((?:(?:Previously, )?(?:At|In my current role at) [^,.\n]{2,40}, )?I )([^.\n]+\.)( ?)(I also )?/g, (m0, pre, lead, rest, sp, also) => {
          if (rest.toLowerCase().indexOf(head) !== 0) return m0;
          changes.push('the letter tells it once');
          if (also) return pre + lead;
          return pre;
        });
      });
      // ONE EMPLOYER AT A TIME IN A PARAGRAPH (Vodafone, 24 Dec 2026): "At
      // Accenture, ... At Solim Health, ... At Accenture, ... At Solim
      // Health, ..." becomes each employer's sentences together, the second
      // as "I also ...".
      l = l.split(/\n\n/).map((para) => {
        const sents = para.split(/(?<=[.!?])\s+(?=[A-Z])/);
        const LEAD = /^(Previously, at|At|In my current role at) ([^,]{2,40}), I (.+)$/;
        const tagged = sents.map((x) => { const m = LEAD.exec(x); return { x, who: m ? m[2] : '', m }; });
        const whos = tagged.filter((t) => t.who).map((t) => t.who);
        if (whos.length < 3 || new Set(whos).size === whos.length) return para;
        const order = [];
        tagged.forEach((t) => { const k = t.who || ('\u0000' + order.length); if (order.indexOf(k) === -1) order.push(k); });
        const out = [];
        order.forEach((k) => {
          const mine = k.charAt(0) === '\u0000' ? [] : tagged.filter((t) => t.who === k);
          mine.forEach((t, n) => out.push(n === 0 ? t.x : 'I also ' + t.m[3]));
        });
        // Sentences without an employer lead stay where they were, after.
        tagged.filter((t) => !t.who).forEach((t) => out.push(t.x));
        changes.push('letter takes one employer at a time');
        return out.join(' ');
      }).join('\n\n');
      // THE SAME STORY TWICE, WORD FOR WORD (Vodafone run 6, 24 Dec 2026):
      // "At Meta, I held primary on-call... I also held primary on-call..."
      // -- once a looser retelling went back to your words, both sentences
      // read the same. The second goes.
      {
        const seenS = new Set();
        const core = (x) => x.replace(/^(?:(?:Previously, )?(?:at|At|In my current role at) [^,]{2,40},\s+)?I (?:also )?/, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        l = l.split(/\n\n/).map((para) => {
          const sents = para.split(/(?<=[.!?])\s+(?=[A-Z])/);
          const keep = sents.filter((x) => {
            const k = core(x);
            if (k.split(' ').length < 8) return true;
            if (seenS.has(k)) { changes.push('the letter tells it once'); return false; }
            seenS.add(k); return true;
          });
          return keep.join(' ');
        }).filter((para, n, a) => para.trim() || n === a.length - 1).join('\n\n');
      }
      // ONE EMPLOYER, ONE PLACE IN THE LETTER (Vodafone, 24 Dec 2026):
      // "Previously, at Accenture, I led..." then "At Accenture, I chaired
      // ..." as the next paragraph (run 5), or after the Citi paragraph (run
      // 9) -- the later story joins the first, right after its last sentence
      // about that employer, as "I also ...".
      {
        const P = l.split(/\n\n/);
        const LEADW = /^(?:Previously, at|At|In my current role at) ([^,]{2,40}), I (?:also )?/;
        const sentsOf = (x) => x.split(/(?<=[.!?])\s+(?=[A-Z])/);
        for (let n = 1; n < P.length; n++) {
          const m = LEADW.exec(P[n].trim());
          if (!m) continue;
          const w = m[1];
          for (let k = 0; k < n; k++) {
            const S = sentsOf(P[k]);
            let last = -1;
            for (let q = 0; q < S.length; q++) {
              const mq = LEADW.exec(S[q].trim());
              if (mq) { if (mq[1] === w) last = q; else if (last !== -1) break; }
              else if (last !== -1 && !/^I also\b/.test(S[q].trim())) break;
              else if (last !== -1) last = q;
            }
            if (last === -1) continue;
            const moved = sentsOf(P[n].trim()).map((x, i) => (i === 0 ? x.replace(LEADW, 'I also ') : x));
            S.splice(last + 1, 0, ...moved);
            P[k] = S.join(' ');
            P.splice(n, 1); n--;
            changes.push('one place per employer in the letter');
            break;
          }
        }
        l = P.join('\n\n');
      }
      // "Previously, at Accenture, ... Previously, at Solim Health, ..."
      // (Vodafone, 24 Dec 2026): the word once.
      {
        let seen = 0;
        l = l.replace(/\bPreviously, at /g, (m0) => (seen++ ? 'At ' : m0));
        if (seen > 1) changes.push('letter says "Previously" once');
      }
      // "As a Solutions Architect at Accenture, I acted... At Accenture, I led
      // ..." (Fin, 25 Dec 2026): the second sentence is "I also led".
      l = l.split(/\n\n/).map((para) => {
        let who = '';
        return para.split(/(?<=[.!?])\s+(?=[A-Z])/).map((x) => {
          const m = /^(?:(?:Previously, )?(?:[Aa]t|In my current role at|As an? [^,.]{3,50} at)) ([^,.]{2,40}), I (?!also\b)/.exec(x);
          if (m && m[1] === who && /^At /.test(x)) { changes.push('one employer named once in a row'); return x.replace(m[0], 'I also '); }
          if (m) who = m[1]; else if (!/^I also\b/.test(x)) who = '';
          return x;
        }).join(' ');
      }).join('\n\n');
      let L = l.split('\n');
      for (let n = 1; n < Math.min(L.length, 4); n++) {
        const x = L[n].trim();
        if (!x || /[@|]|^https?:/.test(x) || /^Dear\b/.test(x) || x.length > 90) continue;
        const t1 = cleanJobTitle(x, '');
        if (t1 && t1 !== x) { L[n] = t1; changes.push('letter header without the country'); }
      }
      // The job title once in the header.
      for (let n = 1; n < Math.min(L.length, 6); n++) {
        if (L[n].trim() && L[n].trim() === L[n - 1].trim()) { L.splice(n, 1); n--; changes.push('letter header names the job once'); }
      }
      l = L.join('\n');
      // A tool the posting never asks for is not claimed.
      l = l.replace(/With hands-on experience in ([^,]+(?:,\s*[^,]+)*?), I can take on/g, (m0, list) => {
        const parts = list.split(/\s*,\s*|\s+and\s+/).map((p) => p.trim()).filter(Boolean);
        const keep = parts.filter((p) => !isFamily(p) && asked(p));
        if (keep.length === parts.length) return m0;
        changes.push('letter claims only what the posting asks for');
        if (!keep.length) return 'I can take on';
        return 'With hands-on experience in ' + (keep.length > 1 ? keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1] : keep[0]) + ', I can take on';
      });
      // The opener names what this job centres on, from the posting: "it
      // centres on Kubernetes and AWS" for a JumpCloud ad that names
      // neither (24 Dec 2026).
      l = l.replace(/because it centres on ([^.]+?), the work I have been doing in my recent roles\./, (m0, list) => {
        const parts = list.split(/\s*,\s*|\s+and\s+/).map((p) => p.trim()).filter(Boolean);
        // ("backend engineering" is this check's own wording of "backend".)
        const plain = (p) => p.toLowerCase().replace(/^(back-?end|front-?end|full-?stack) engineering$/, '$1');
        const keep = parts.filter((p) => asked(p) || new RegExp('(^|[^a-z0-9])' + esc(plain(p)) + '([^a-z0-9]|$)').test(postingLow));
        if (keep.length === parts.length) return m0;
        changes.push('opener names only what the posting asks for');
        if (!keep.length) return 'because it matches the work I do best.';
        return 'because it centres on ' + (keep.length > 1 ? keep.slice(0, -1).join(', ') + ' and ' + keep[keep.length - 1] : keep[0]) + ', the work I have been doing in my recent roles.';
      });
      // "it centres on backend," is no sentence.
      l = l.replace(/(because it centres on )([^.]+?)(, the work I have been doing)/, (m0, a, list, z) => {
        const y = list.replace(/\b(back-?end|front-?end|full-?stack)(?=,| and |$)/gi, '$1 engineering');
        if (y !== list) changes.push('opener names the kind of work in full');
        return a + y + z;
      });
      // THE CLOSE SAYS WHAT THIS EMPLOYER DOES, in its own ad's words (25 Dec
      // 2026: "no personal reason for choosing the company"). Only a fact
      // the ad states; no liking for it is claimed on your behalf.
      {
        const does = whatTheyDo(posting, o.company);
        if (does) {
          const l2 = l.replace(/(discuss how I can contribute)\.(?=\s|$)/, (m0, a) => a + ' ' + does + '.');
          if (l2 !== l) { l = l2; changes.push('letter close names what the employer does'); }
        }
      }
      // Tool names keep their capitals: the CV's Skills say how.
      {
        const COMMON = /^(?:microservices|containers|serverless|go|make|excel|swift|rust|express|spark|flask|ruby|pandas|chef|puppet|salt|jest|ansible|helm|keras|dash|bash|shell|git|r|c|access|word|teams|slack|notion|zoom|figma|jira|confluence|looker|mode|segment|heap|amplitude)$/i;
        const names = new Set();
        const cl = c.split('\n'); let sec = '';
        cl.forEach((x) => {
          if (HEAD.test(x.trim())) { sec = x.trim(); return; }
          if (!/SKILL/.test(sec)) return;
          const m = SKILLROW.exec(x) || (/,/.test(x) ? [x, '', x] : null);
          if (!m) return;
          m[2].split(/\s*,\s*/).forEach((it) => { const t = it.trim(); if (/^[A-Z][A-Za-z0-9.+#-]{2,}$/.test(t) && /[A-Z]/.test(t) && !COMMON.test(t)) names.add(t); });
        });
        // Only tools: a taxonomy tool or a name with an inner capital.
        const T = root.KeywordTaxonomy;
        names.forEach((t) => {
          let tool = /[a-z][A-Z]|[A-Z]{2}|[.+#]/.test(t);
          try { if (!tool && T && T.categoryOf) tool = !!T.categoryOf(t) && !/soft|method|domain|business/i.test(String(T.categoryOf(t))); } catch (e) {}
          if (!tool) return;
          const re = new RegExp('(^|[^A-Za-z0-9/.@-])' + esc(t.toLowerCase()) + '(?![A-Za-z0-9])', 'g');
          if (re.test(l)) { l = l.replace(re, (m0, a) => a + t); changes.push('tool named as it is written: ' + t); }
        });
      }
      // Your own sign-off.
      const own = String(o.signOff || '').trim().replace(/,?$/, ',');
      if (own.length > 2) {
        L = l.split('\n');
        for (let n = L.length - 1; n >= Math.max(0, L.length - 6); n--) {
          if (/^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes|best|many thanks|thank you)[,.]?$/i.test(L[n].trim())) {
            if (L[n].trim() !== own) { L[n] = own; changes.push('closes with your own sign-off'); }
            break;
          }
        }
        l = L.join('\n');
      }
    }
    return { cv: c, letter: l, changes };
  }
  // The profile's certifications switch, read as recruiter-audit reads it:
  // hidden unless the profile explicitly keeps them.
  function certificationsShown(profile) {
    const p = profile || {};
    if (!Object.keys(p).length) return undefined;
    return p.show_certifications === true || p.showCertifications === true || p.certifications_visible === true
      || p.certificationsVisible === true || p.certifications_hidden === false || p.certificationsHidden === false
      || p.hide_certifications === false || p.hideCertifications === false;
  }
  // The closing your own letters use ("Warm regards,"), read from the
  // letter saved on your profile.
  function ownSignOff(profileLetter) {
    const L = String(profileLetter || '').split('\n').map((x) => x.trim()).filter(Boolean);
    for (let n = L.length - 1; n >= Math.max(0, L.length - 4); n--) {
      if (/^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes|best|many thanks|thank you|cheers|all the best)[,.]?$/i.test(L[n])) return L[n].replace(/[.]$/, '').replace(/,?$/, ',');
    }
    return '';
  }

  const api = { jobPlaceFor, jobscanFit, jobscanFitOnce, jfOpener, adPhrases, AD_PHRASES, adTools, headlineTools, lastWordFacts, fixWrongPast, unrepeatWeave, bareWord, recruiterFinish, letterFinish, keepYourFacts, topUpSkills, onlyBackedSkills, backedByProfile, junkTerm, bulletsForTheJob, noTagTails, polishCv, polishLetter, dropTrailingTags, unbackedAdjacent, noCutOffBullets, letterOwnVoice, ADJACENT, letterReadsOnce, noPerksInSkills, skillsARecruiterReads, yourToolsStay, letterFloor, keywordsAtWork, bothForms, pairsInPosting, anyOneOf, metByAlternative, mustAtWork, noMoreThanThree, projectsForTheJob, availabilityLine, noticePhrase, linksWhenAsked, needThenProof, openWithThem, NOT_A_SKILL, postingWordBesideYours, CREDENTIAL, letterVoice, fixPhones, cvBullets, tightenBullet, dropUnnamedTools, layout, labelSkills, groupSkills, mergeSkillItems, fixNames, widthPt, BULLET_WIDTH_PT,
    cleanEmployerName, employerNotTitle, cleanJobTitle, oneHeadline, cutPadding, claimPadding, lastChecks, recruiterRead, letterRead, storiesFirst, bulletsForThisAd, notTheJob, ownerNotSkill, skillsForThisAd, projectsForThisAd, endingsThisAdWants, workBeforeMentoring, knownTitle, yearsAsked, whatTheyDo, ownSignOff, certificationsShown };
  root.CvPolish = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
