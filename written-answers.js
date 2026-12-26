/**
 * Job Genie - Answers to an application's written questions
 *
 * Every job already has a CV and cover letter tailored to it. The written
 * questions ask for the same material in a different box, so the answer
 * is taken from those two documents rather than written again:
 *
 *   why this company / role / interest   the cover letter's own reasons
 *   tell us about yourself                the CV's professional summary
 *   describe a time / an example of       the CV bullets closest to the question
 *   cover letter (a text box)             the whole cover letter
 *   anything else (optional)              left empty
 *
 * Nothing is invented: every sentence comes from your own tailored
 * documents, so no extra AI call and no cost. Answers are cut at a
 * sentence to fit the box's character limit.
 *
 * window.WrittenAnswers / module.exports
 */
(function (root) {
  'use strict';

  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const noDash = (s) => String(s || '').replace(/\s*[\u2014\u2013]\s*/g, ', ');
  const sentences = (t) => norm(t).split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).map((x) => x.trim()).filter((x) => x.length > 2);

  const STOP = new Set('a an the and or of to for in on at is are you your do does did have has had with this that these those what why how when where which who please describe tell us about be will would can could our we i me my it as by from was were been any give example time share walk through'.split(' '));
  const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+#. ]+/g, ' ').split(/\s+/)
    .map((w) => w.replace(/\.$/, '')).filter((w) => (w.length > 2 || /^(?:ai|ml|bi|qa|ux)$/.test(w)) && !STOP.has(w));

  const KIND = [
    // Asked of you in person: "Write it yourself", "no AI-written answers",
    // your own contributions with their links (Hugging Face, 26 Dec 2026).
    ['never', /\bwrite (?:it|this|these|them|your (?:own )?(?:answers?|responses?)) yourself\b|\b(?:do not|don['\u2019]?t|please avoid|without) (?:use|using|the use of|the help of|help from)\b.{0,30}\b(?:ai|llms?|chatgpt|generative)\b|\bai[- ](?:generated|written|assisted) (?:answers?|responses?|applications?|content|text)\b|\b(?:true|accurate|correct|honest)\b.{0,20}\band your own\b|\b(?:your|my) own (?:work|words) and not\b|\bwritten by (?:you|me)(?:rself|self)?\b.{0,30}\b(?:not|without)\b|\bdid (?:you|i) (?:use|write).{0,60}\b(?:ai|chatgpt|yourself)\b|\bexact (?:phrase|words?|sentence)\b|\b(?:share|list|name|give)\b.{0,40}\bopen[- ]source contributions\b/i],
    // Facts the profile owns: never a paragraph from the CV (Fenergo,
    // 13 Dec 2026: "What is your eligibility to work in Ireland/England?"
    // got two CV bullets about ranking models).
    ['never', /sponsor|\bvisa\b|authori[sz]|eligib|right to work|entitle\w* to work|work permit|citizenship|nationality|salary|compensation|pay expectation|notice period|start date|headline|\baddress\b|phone|e-?mail/i],
    ['cover', /^\s*cover letter\b|\bcover letter\b.*\b(paste|here|text)\b|^\s*(motivation|covering) letter/i],
    ['skip', /anything else|additional (information|comments?)|other information|is there anything|comments?\s*$/i],
    ['motivation', /\bwhy\b.*\b(company|role|position|job|team|us|join|work|apply|applying|interested|here)\b|what (interests|excites|attracts|motivates|draws) you|interest(ed)? in (this|the|our|joining|working)|motivat/i],
    ['about', /about yourself|introduce yourself|describe yourself|summary of (your|you)|professional summary|personal statement|who are you|your background|elevator pitch/i],
    ['experience', /describe (a|an|your)|tell us about (a|an|your|the)|give (us )?an example|example of|a time (when|you)|walk us through|experience (with|in|of)|how (have|did|do|would) you|what (is|was) (your|the) (biggest|greatest|most)|achievement|accomplishment|challenge|project/i],
  ];
  // A FACT OR A FOLLOW-UP, NOT A STORY (2,180 questions from 125 live forms,
  // 23 Dec 2026): a required box for a graduation date, a zip code, a start
  // date or "If yes, please elaborate" got two CV bullets. Left for you.
  const FACT = /\b(?:zip|postal|post) ?code\b|\bgraduat(?:ion|e) (?:date|year)\b|\bexpected graduation\b|\bresearch focus\b|^when (?:are|can|could|will|would|do|did) you\b|^(?:from )?where (?:are|do|would|will) you\b|^do you (?:currently )?(?:reside|live)\b|\blinks? (?:to|of)\b|\b(?:primary|main|most proficient|strongest) programming language\b|\bwhat stood out to you\b|\bsubmission\b|\b(?:shared )?url\b|\bcontact number\b|\b(?:adjustments?|accommodations?)\b|\bhours (?:a|per) week\b|^(?:what|which) position would you\b|^did you start\b|^if (?:you (?:have )?(?:answered|selected) )?['"\u2018\u201c]?(?:yes|no)\b/i;
  // A Yes/No question typed into a box ("Do you have a driver's license?",
  // "Do you speak Dutch?") wants yes or no, unless it asks about work done.
  const YESNO = /^\s*(?:do|are|have|has|will|can|could|would|did|is|were|was) (?:you|your|this|it|there)\b/i;
  const WORK = /experience|worked|integrat|implement|shipped|deployed|built|build|used|using|led|managed|familiar|delivered|describe|explain|example|tell us|project|how\b|comfortable/i;
  // The CV is in English: a question asked in another language is yours.
  const FOREIGN = /^\s*(?:[\u00bf]|(?:waarom|wat|welke?|hoe|wanneer|heb|ben|kun|je|warum|wie|welche|haben|sind|pourquoi|quelle?s?|comment|avez|\u00eates|por qu\u00e9|qu\u00e9|cu\u00e1l|perch\u00e9|quale)\s)/i;
  function kindOf(question) {
    const q = String(question || '');
    for (const [k, re] of KIND) if (re.test(q)) return k;
    return 'other';
  }

  /** Cut to a character limit at a sentence, never mid-word. */
  function fit(text, max) {
    const t = norm(noDash(text));
    if (!max || t.length <= max) return t;
    const ss = sentences(t);
    let out = '';
    for (const s of ss) {
      if ((out ? out.length + 1 : 0) + s.length > max) break;
      out = out ? out + ' ' + s : s;
    }
    if (out) return out;
    const cut = t.slice(0, max);
    const sp = cut.lastIndexOf(' ');
    return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:]$/, '') + '.';
  }

  /** The cover letter's body: no greeting, no sign-off, no contact block. */
  function letterBody(cover) {
    const lines = String(cover || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const body = [];
    for (const l of lines) {
      if (/^(dear|hi|hello|to whom)\b/i.test(l)) continue;
      if (/^(kind|best|warm)?\s*regards|^sincerely|^yours (sincerely|faithfully)|^thank you,?$|^many thanks/i.test(l)) break;
      if (/@|^\+?\d[\d\s]{7,}$|linkedin\.com/i.test(l) && l.length < 80) continue;
      body.push(l);
    }
    return body.join(' ');
  }

  /** The CV's summary paragraph. */
  function cvSummary(cv) {
    const m = String(cv || '').match(/(?:^|\n)\s*(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE|ABOUT ME)\s*\n+([\s\S]*?)(?:\n\s*\n|\n\s*[A-Z][A-Z &]{3,}\s*\n)/);
    return m ? norm(m[1]) : '';
  }

  /** CV bullets with the employer each belongs to. */
  function cvBullets(cv) {
    const out = [];
    let employer = '';
    let inExp = false;
    for (const raw of String(cv || '').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (/^[A-Z][A-Z &/]{3,}$/.test(line)) { inExp = /EXPERIENCE|EMPLOYMENT|WORK HISTORY|CAREER/.test(line); continue; }
      if (!inExp) continue;
      const bullet = line.match(/^[-•*▪◦]\s*(.+)$/);
      if (bullet) { out.push({ employer, text: norm(bullet[1]) }); continue; }
      // "Company | Title | dates", or "Company<TAB>Place" as the tailored CV
      // writes it: read as no company, two jobs were told as one ("I mentored
      // ... I also owned the product roadmap", Hostaway, 26 Dec 2026).
      const parts = line.split(/\s*[|\t]\s*/);
      if (parts.length >= 2) employer = parts[0];
    }
    return out;
  }

  // What a question word is usually looking for in a CV bullet.
  const INTENT = {
    improve: ['cut', 'reduced', 'increased', 'improved', 'faster', 'automated', 'streamlined', 'saved', 'grew'],
    improved: ['cut', 'reduced', 'increased', 'faster', 'automated', 'streamlined', 'saved'],
    process: ['automated', 'streamlined', 'workflow', 'reporting', 'reports', 'cut', 'reduced'],
    efficiency: ['cut', 'reduced', 'automated', 'faster', 'saved'],
    lead: ['led', 'managed', 'mentored', 'team', 'owned'],
    leadership: ['led', 'managed', 'mentored', 'team', 'owned'],
    team: ['team', 'led', 'cross-functional', 'collaborated'],
    stakeholder: ['stakeholders', 'executives', 'aligned', 'presented'],
    stakeholders: ['stakeholders', 'executives', 'aligned', 'presented'],
    conflict: ['aligned', 'negotiated', 'resolved', 'stakeholders'],
    challenge: ['resolved', 'fixed', 'recovered', 'turned', 'despite'],
    problem: ['resolved', 'fixed', 'root', 'cause', 'diagnosed'],
    data: ['sql', 'python', 'analysis', 'dashboards', 'reports', 'data'],
    customer: ['customers', 'clients', 'client', 'satisfaction', 'nps'],
    // "The latest AI feature you deployed": the AI work, not the mentoring.
    ai: ['pytorch', 'tensorflow', 'nlp', 'model', 'models', 'machine', 'learning'],
    ml: ['ai', 'pytorch', 'tensorflow', 'model', 'models', 'machine', 'learning'],
    llm: ['ai', 'language', 'model', 'nlp'],
    deployed: ['delivered', 'built', 'developed', 'designed', 'launched', 'shipped'],
    impact: ['increase', 'cutting', 'reduced', 'reducing', 'revenue', 'improvements'],
    risk: ['risk', 'controls', 'audit', 'compliance', 'assessments'],
  };

  const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

  /** "Risk analyst with five years..." read as "I am a risk analyst with five years...". */
  function firstPerson(summary) {
    const s = norm(summary);
    if (!s) return '';
    if (/^(i|i'm|i am|my)\b/i.test(s)) return s;
    const first = s.split(/\s+/)[0];
    if (/^[A-Z][a-z]+ed$/.test(first) || /^(Led|Built|Ran|Managed|Delivered)$/.test(first)) return 'I have ' + lowerFirst(s);
    const article = /^[aeiou]/i.test(s) ? 'an ' : 'a ';
    return 'I am ' + article + lowerFirst(s);
  }

  function bestBullets(question, ctx, n) {
    const bullets = cvBullets(ctx.cv);
    if (!bullets.length) return [];
    // The question's own words count most, with the kinds of result each
    // one is usually asking for; the role and the posting break ties.
    const q = new Set(words(question));
    for (const w of [...q]) for (const x of (INTENT[w] || [])) q.add(x);
    const subject = /\b(?:AI|artificial intelligence|machine learning|ML|LLMs?)\b/.test(question) ? /\bAI\b|\bML\b|machine learning|PyTorch|TensorFlow|\bNLP\b|language model/i : null;
    const jd = new Set(words((ctx.title || '') + ' ' + (ctx.description || '')).slice(0, 400));
    const scored = bullets.map((b, i) => {
      const w = words(b.text);
      let s = 0;
      for (const x of w) { if (q.has(x)) s += 4; else if (jd.has(x)) s += 1; }
      // The subject the question names has to be in the answer.
      if (subject && !subject.test(b.text)) s -= 12;
      if (/\d/.test(b.text)) s += 1;                 // a number is evidence
      return { b, s, i };
    }).sort((a, b) => b.s - a.s || a.i - b.i);
    return scored.slice(0, n).map((x) => x.b);
  }

  /** Bullets as sentences, "I also" when the employer repeats. */
  function bulletsText(bs) {
    let prev = null;
    return bs.map((b) => {
      const t = b.text.replace(/\.+$/, '');
      const same = prev !== null && b.employer === prev;
      prev = b.employer;
      if (same) return 'I also ' + lowerFirst(t) + '.';
      return (b.employer ? 'At ' + b.employer + ', I ' : 'I ') + lowerFirst(t) + '.';
    }).join(' ');
  }

  /**
   * An answer for one written question, or '' when the question should be
   * left empty. ctx: { cv, cover, title, company, description, profile }.
   */
  function compose(question, ctx, opts) {
    const c = ctx || {};
    const o = opts || {};
    const max = Number(o.max) > 0 ? Number(o.max) : 1500;
    const kind = kindOf(question);
    const body = letterBody(c.cover);
    const summary = cvSummary(c.cv);
    if (kind === 'never' || FACT.test(String(question || '').trim()) || FOREIGN.test(String(question || ''))) return '';
    if (kind !== 'skip' && YESNO.test(String(question || '')) && !WORK.test(String(question || ''))) return '';
    if (kind === 'skip') return o.required ? fit('Thank you for considering my application. My CV and cover letter are attached.', max) : '';
    if (kind === 'cover') {
      if (!c.cover) return '';
      // A cover letter box keeps its paragraphs.
      const full = noDash(String(c.cover).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim());
      return full.length <= max ? full : fit(full, max);
    }
    if (kind === 'motivation') {
      // The letter's paragraphs about this employer and role, first.
      const ss = sentences(body);
      const co = String(c.company || '').toLowerCase();
      const ranked = ss.map((s, i) => ({ s, i, w: (co && s.toLowerCase().includes(co) ? 2 : 0) + (/\b(because|drawn|interest|role|team|mission|product|customers?)\b/i.test(s) ? 1 : 0) }))
        .sort((a, b) => b.w - a.w || a.i - b.i).slice(0, 4).sort((a, b) => a.i - b.i).map((x) => x.s);
      const text = ranked.join(' ') || body;
      return text ? fit(text, max) : '';
    }
    if (kind === 'about') {
      const lead = firstPerson(summary);
      const extra = bulletsText(bestBullets(question, c, 1));
      return fit([lead, extra].filter(Boolean).join(' ') || body, max);
    }
    if (kind === 'experience') {
      const bs = bestBullets(question, c, 2);
      if (bs.length) return fit(bulletsText(bs), max);
      return summary ? fit(firstPerson(summary), max) : '';
    }
    // Anything else that is required gets the closest evidence.
    if (!o.required) return '';
    const bs = bestBullets(question, c, 2);
    if (bs.length) return fit(bulletsText(bs), max);
    return fit(firstPerson(summary) || body, max);
  }

  const api = { compose, kindOf, fit, letterBody, cvSummary, cvBullets, firstPerson };
  root.WrittenAnswers = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
