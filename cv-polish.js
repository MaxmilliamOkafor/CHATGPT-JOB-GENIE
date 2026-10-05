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
    ['Programming', /^(python|java|javascript|typescript|c\+\+|c#|go|golang|rust|ruby|php|scala|kotlin|swift|r|sql|t-sql|pl\/sql|bash|shell|powershell|html|css|matlab|vba)$/i],
    ['Frameworks', /\b(react|node(?:\.js)?|next\.js|angular|vue|django|flask|fastapi|spring|graphql|rest(?:ful)?(?: apis?)?|\.net|express|front[- ]?end|back[- ]?end|full[- ]?stack)\b/i],
    ['Cloud & DevOps', /\b(aws|azure|gcp|google cloud|kubernetes|docker|terraform|ansible|helm|jenkins|github actions|gitlab ci|ci\/cd|argo ?cd|linux|serverless|cloudformation|devops|sre|prometheus|grafana|datadog|microservices)\b/i],
    ['Data & ML', /\b(spark|airflow|kafka|etl|elt|data pipelines?|dbt|snowflake|databricks|bigquery|redshift|hadoop|pandas|numpy|pytorch|tensorflow|scikit|keras|machine learning|deep learning|ml|ai|llms?|rag|nlp|computer vision|power bi|tableau|looker|excel|statistics|analytics|data modelling|data modeling|mlflow)\b/i],
    ['Risk & Compliance', /\b(iso ?27001|iso ?42001|soc ?2|gdpr|nist|risk|compliance|grc|audit|aml|kyc|dora|nis2|sox|pci|hipaa|controls?|governance|privacy)\b/i],
  ];
  const SPOKEN = /^(english|irish|french|spanish|german|italian|portuguese|dutch|polish|mandarin|chinese|cantonese|japanese|korean|arabic|hindi|russian|turkish|swedish|danish|norwegian|finnish|greek|romanian|hungarian|czech|ukrainian|yoruba|igbo|hausa)\b/i;
  const RTW = /\b(citizen|citizenship|sponsorship|right to work|work permit|visa)\b/i;
  const SKILLS_HEAD = /^(TECHNICAL SKILLS|SKILLS|CORE SKILLS|KEY SKILLS|TECHNICAL PROFICIENCIES|CORE COMPETENCIES)$/;
  const isHeading = (t) => /^[A-Z][A-Z &/-]{3,}$/.test(t);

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

  // Tool names as their makers write them.
  const NAMES = [
    [/\bGitHub Action\b(?!s)/g, 'GitHub Actions'],
    [/\bGithub\b/g, 'GitHub'], [/\bGitlab\b/g, 'GitLab'], [/\bJavascript\b/g, 'JavaScript'], [/\bTypescript\b/g, 'TypeScript'],
    [/\bPowerBI\b/g, 'Power BI'], [/\bPostgresql\b/gi, 'PostgreSQL'], [/\bMongodb\b/g, 'MongoDB'], [/\bPytorch\b/g, 'PyTorch'],
    [/\bTensorflow\b/g, 'TensorFlow'], [/\bNode\.JS\b/g, 'Node.js'], [/\bFastApi\b/g, 'FastAPI'], [/\bLinkedin\b/g, 'LinkedIn'],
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
      .replace(/\s*(?:[-|–:]\s*)?(?:careers?|jobs?|job board|careers page|hiring)\s*$/i, '').trim();
  }
  const PLACE_END = /(?:\s*[,|–-]\s*(?:[Rr]emote|[Hh]ybrid|[Oo]n[- ]?[Ss]ite|[Ii]n[- ][Oo]ffice))+\s*$|\s*,\s*[A-Z][\w .'-]{1,40}(?:,\s*(?:UK|U\.K\.|US|USA|[A-Z]{2}|United Kingdom|United States|Ireland|England|Scotland|Wales|Germany|France|Netherlands|Spain|Italy|Portugal|Belgium|Switzerland|Sweden|Denmark|Norway|Finland|Poland|Austria|Canada|Australia|India|Singapore))\s*$/;
  function cleanJobTitle(v, location) {
    let t = String(v || '').trim();
    const loc = String(location || '').toLowerCase();
    // ", London, UK" first, then ", London" when London is where the job is.
    for (let i = 0; i < 3 && PLACE_END.test(t); i++) t = t.replace(PLACE_END, '').trim();
    const m = /^(.*\S)(?:\s*[,|]\s*|\s+[-–]\s+)([A-Z][\w .'-]{1,40})$/.exec(t);
    if (m && loc && loc.indexOf(m[2].toLowerCase()) !== -1) t = m[1];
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
  function tidyContactLine(line) {
    if (!CONTACTISH(line) || !/[|·]/.test(line)) return line;
    const segs = line.split(/\s*[|·]\s*/).map((x) => x.trim()).filter(Boolean).map((x) => {
      const lab = /^(?:e-?mail|phone|mobile|tel|linkedin|github|portfolio|website)\s*:\s*(.+)$/i.exec(x);
      if (lab) x = lab[1].trim();
      const r = SHORT_RTW.find(([re]) => re.test(x));
      return r ? r[1] : x;
    });
    return segs.join('  |  ');
  }

  function oneHeadline(lines) {
    const first = lines.findIndex((l) => l.trim());
    if (first < 0) return lines;
    const out = lines.slice(0, first + 1);
    let headlines = 0, i = first + 1;
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) { out.push(lines[i]); continue; }
      if (/^[A-Z][A-Z &/-]{3,}$/.test(t)) break;       // first section heading
      if (CONTACTISH(t)) { out.push(tidyContactLine(lines[i])); continue; }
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
  // in a list of tools reads as a slip and is taken out. The job's keywords
  // always stay (the ATS asks for them). Any other item, named neither in
  // the profile nor in the job, goes too. With no profile to check
  // against, only the fragments go.
  const NOT_A_TOOL = /^(?:js|ts|ui|ux|api|apis|frontend|backend|front[- ]end|back[- ]end|fullstack|full[- ]stack|coding|programming|software|development|technology|tools?)$/i;
  function dropUnnamedTools(text, corpus, jobWords) {
    const wanted = new Set([].concat(jobWords || []).map((k) => String(k).toLowerCase().trim()));
    const has = (w) => !corpus || wanted.has(w.toLowerCase()) || new RegExp('(^|[^a-z0-9+#.])' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9+#])', 'i').test(corpus);
    const ITEM = '(?:[A-Z][\\w.+#-]*(?:\\s[A-Z][\\w.+#-]*)?|js|ts|[a-z][\\w-]*\\.js)';
    const LIST = new RegExp('\\b(' + ITEM + '(?:,\\s+' + ITEM + ')+,?\\s+and\\s+' + ITEM + ')(?![\\w.+#-])', 'g');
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
  const ARTICLES = [[/\b(an?) (LLMs|APIs|SDKs|GPUs|KPIs)\b/g, (m0, a, w) => a + ' ' + w.slice(0, -1)]];
  const fixArticles = (t) => ARTICLES.reduce((s, [re, to]) => s.replace(re, to), t);

  // The old closing line, in the new words: "Interested in applying this
  // experience to the X role, bringing 9 years of relevant experience that
  // meets the position's stated experience requirement." reads as a
  // template. The role stays named (an ATS looks for it there).
  const OLD_CLOSE = /\s*Interested in applying (?:this|my|these) (?:experience|skills?) to the (.+?) role(?:,\s*bringing (\d+) years of relevant experience[^.]*)?\./gi;

  /**
   * The CV, polished. opts.keep: the job's keywords (never cut).
   * Returns { text, changes: [what changed] }.
   */
  function polishCv(text, opts) {
    const o = opts || {};
    const changes = [];
    let lines = String(text || '').split('\n');
    const before = lines.join('\n');
    lines = employmentTypeOnTitle(oneHeadline(lines));
    if (lines.join('\n') !== before) changes.push('headline');
    lines = lines.map((l) => {
      const m = BULLET.exec(l);
      if (!m) return l.replace(OLD_CLOSE, (m0, title, years) => ' Bringing ' + (years ? years + ' years of relevant experience' : 'this experience') + ' to the ' + (cleanJobTitle(title) || title) + ' role.');
      const t = tightenBullet(cutPadding(dropUnnamedTools(m[2], o.profileText || '', o.keep)), o.keep);
      if (t !== m[2]) changes.push('bullet');
      return m[1] + t;
    });
    const labelled = labelSkills(lines);
    if (labelled.join('\n') !== lines.join('\n')) changes.push('skills');
    let out = labelled.join('\n');
    const named = fixArticles(fixNames(out));
    if (named !== out) changes.push('names');
    out = named;
    return { text: out, changes, changed: out !== before };
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /**
   * The cover letter, polished: the date as the reader's country writes
   * it (opts.usStyle for the US), with no "Date:" label, and LinkedIn in
   * the header when it was left out (opts.linkedin).
   */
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
    return fixNames(lines.join('\n'));
  }

  const api = { polishCv, polishLetter, tightenBullet, dropUnnamedTools, layout, labelSkills, groupSkills, fixNames, widthPt, BULLET_WIDTH_PT,
    cleanEmployerName, cleanJobTitle, oneHeadline, cutPadding };
  root.CvPolish = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
