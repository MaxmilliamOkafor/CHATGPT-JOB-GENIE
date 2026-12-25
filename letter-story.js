/**
 * Job Genie - The cover letter opens with your own story
 *
 * Every letter a recruiter reads this year opens "I am applying for the X
 * position at Y, where my experience aligns with your mission". The one
 * that opens with something that really happened at work, tied to what
 * this employer does, is the one that gets read to the end.
 *
 * The stories are yours, written once in Settings ("My stories"), in your
 * own words. Nothing here writes a story: it picks the one that fits this
 * job, tidies its punctuation, and puts it first, followed by one plain
 * line naming the role. When no story fits the job, nothing is forced in
 * and the letter opens plainly.
 *
 * A story is kept professional: one about a personal tragedy, health,
 * religion, politics or money is never used, and only the first three
 * sentences are.
 *
 * Format of the box (a blank line between stories, tags optional):
 *
 *   [risk, fraud, banking, compliance]
 *   At Citigroup, the anti money laundering team had a two-year backlog...
 *
 * globalThis.LetterStory / module.exports
 */
(function (root) {
  'use strict';

  // Personal and sensitive subjects. Work about patients or fraud is
  // fine; your own hardship in a cover letter is not.
  const SENSITIVE = /\b(?:suicid\w*|self[- ]harm|passed away|died|death of|funeral|grief|bereave\w*|my (?:illness|diagnosis|cancer|depression|anxiety|disability|condition)|mental health|abus(?:e|ed|ive)|assault\w*|divorc\w*|pregnan\w*|miscarr\w*|religio\w*|church|mosque|synagogue|temple|politic\w*|election|addict\w*|rehab\w*|arrest\w*|prison|jail|lawsuit|sued|i was fired|got fired|laid off|my salary|my debt)\b/i;

  // Words every job advert uses; they say nothing about this job.
  const STOP = new Set(('the and for with that this from your our you are was were will have has had into onto over under about across their they them then than when where which while who whom what how why all any each every more most many much some such very also just only both either other same own few can could would should may might must shall not but nor yet out off per via its it\'s his her him she he we us i me my mine ours yours etc '
    + 'experience experienced team teams work working worked role roles job jobs company companies business skill skills ability able strong excellent great good new including include includes '
    + 'years year plus minimum required requirement requirements preferred desirable responsibilities responsible opportunity opportunities candidate candidates looking join help helping make making build '
    + 'across within using use used based level senior junior lead leading support supporting ensure ensuring deliver delivering provide providing well key help day days time people world').split(/\s+/));

  const stem = (w) => {
    let s = w.toLowerCase();
    if (s.length > 5) s = s.replace(/(?:ations?|ments?|ings?|ities|ity|ers?|ed|es|s)$/, '');
    else if (s.length > 3) s = s.replace(/s$/, '');
    return s;
  };
  const words = (text) => String(text || '').toLowerCase().match(/[a-z][a-z0-9+#.-]*[a-z0-9+#]|[a-z]/g) || [];
  const tokens = (text) => new Set(words(text).filter((w) => w.length > 2 && !STOP.has(w)).map(stem));

  // "a - b", "a — b", "a – b" read as one clause.
  function tidy(text) {
    let t = String(text || '').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\s+-\s+/g, ', ')
      .replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
    if (!t) return '';
    const sentences = t.match(/(?:[^.!?]|[.!?](?!\s|$))+(?:[.!?]+(?=\s|$)|$)/g) || [t];
    t = sentences.slice(0, 3).join(' ').replace(/\s+/g, ' ').trim();
    if (t.split(/\s+/).length > 80 && sentences.length > 1) t = sentences.slice(0, 2).join(' ').trim();
    if (!/[.!?]$/.test(t)) t += '.';
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /** The box's text, as stories: [{ text, tags }]. Unusable ones are left out. */
  function parseStories(raw) {
    const out = [];
    for (const block of String(raw || '').replace(/\r/g, '').split(/\n\s*\n/)) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      let tags = [];
      const m = /^\[([^\]]*)\]\s*(.*)$/.exec(lines[0]) || /^tags?:\s*(.*)$/i.exec(lines[0]);
      if (m) {
        tags = String(m[1]).split(/[,;]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
        lines[0] = m[2] && /^\[/.test(lines[0]) ? m[2] : '';
      }
      const text = tidy(lines.filter(Boolean).join(' '));
      if (!text || text.split(/\s+/).length < 8 || SENSITIVE.test(text)) continue;
      out.push({ text, tags });
    }
    return out;
  }

  /**
   * The story that fits this job best, or null when none fits well enough.
   * job: { title, description, keywords: [] }
   */
  function pickStory(stories, job) {
    const j = job || {};
    const jobText = [j.title, j.description, [].concat(j.keywords || []).join(' ')].join(' ').toLowerCase();
    const titleT = tokens(j.title);
    const keyT = tokens([].concat(j.keywords || []).slice(0, 40).join(' '));
    // The words this advert keeps coming back to.
    const freq = new Map();
    for (const w of words(j.description)) {
      if (w.length < 4 || STOP.has(w)) continue;
      const s = stem(w);
      freq.set(s, (freq.get(s) || 0) + 1);
    }
    const themeT = new Set([...freq].filter(([, n]) => n >= 2).map(([s]) => s));
    let best = null;
    for (const st of [].concat(stories || [])) {
      if (!st || !st.text) continue;
      const sT = tokens(st.text);
      const tagHits = (st.tags || []).filter((t) => t && new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/s$/, '') + 's?($|[^a-z0-9])').test(jobText)).length;
      let titleHits = 0, keyHits = 0, themeHits = 0;
      for (const w of sT) {
        if (titleT.has(w)) titleHits++;
        if (keyT.has(w)) keyHits++;
        if (themeT.has(w)) themeHits++;
      }
      const score = 4 * tagHits + 3 * titleHits + 2 * keyHits + Math.min(6, themeHits);
      // Relatable to THIS role: a tag, the title or the job's own
      // keywords must be in it, not only words any advert shares.
      const relatable = tagHits > 0 || titleHits > 0 || keyHits >= 2;
      if (relatable && score >= 6 && (!best || score > best.score)) best = { text: st.text, tags: st.tags || [], score };
    }
    return best;
  }

  const OPENER = /^(?:I am|I'm) (?:writing|applying|excited|thrilled|delighted|pleased|eager|keen|interested)\b|^Please accept\b|^With (?:great|keen) (?:interest|enthusiasm)\b|^I (?:wish|would like|want) to (?:apply|express|submit)\b|^It is with\b/i;
  const SIGN_OFF = /^(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best wishes|many thanks|thank you)[,.]?$/i;
  const sentencesOf = (p) => (String(p).match(/(?:[^.!?]|[.!?](?!\s|$))+(?:[.!?]+(?=\s|$)|$)/g) || []).map((s) => s.trim()).filter(Boolean);

  /** Already in the letter, word for word or nearly. */
  function alreadyIn(letter, story) {
    const want = [...tokens(story)];
    if (!want.length) return true;
    const have = tokens(letter);
    return want.filter((w) => have.has(w)).length / want.length >= 0.75;
  }

  /**
   * The letter, opening with the story and one line naming the role.
   * job: { title, company }
   */
  function placeOpening(letter, story, job) {
    const text = String(letter || '');
    const s = tidy(story && story.text ? story.text : story);
    if (!text || !s) return text;
    const lines = text.split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return text;
    const body = [];
    for (let i = dear + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      if (SIGN_OFF.test(t)) break;
      body.push(i);
    }
    if (!body.length) return text;
    const j = job || {};
    const CP = root.CvPolish;
    const title = String((CP && CP.cleanJobTitle ? CP.cleanJobTitle(j.title || '') : j.title) || '').trim();
    const company = String((CP && CP.cleanEmployerName ? CP.cleanEmployerName(j.company || '') : j.company) || '').trim();
    const bridge = title
      ? 'That is what drew me to the ' + title + ' role' + (company && company.toLowerCase() !== title.toLowerCase() ? ' at ' + company : '') + '.'
      : '';
    // The first paragraph only: the story is not repeated if it is there.
    // When the website kept the story but not a line naming the role,
    // that line is added.
    if (alreadyIn(lines.slice(body[0], body[0] + 1).join(' '), s)) {
      const p1 = lines[body[0]];
      const names = [title, company].filter((x) => x && x.length > 2);
      if (bridge && names.length && !names.some((n) => p1.toLowerCase().indexOf(n.toLowerCase()) !== -1)) {
        const out = lines.slice();
        out[body[0]] = p1.replace(/\s*$/, '') + ' ' + bridge;
        return out.join('\n');
      }
      return text;
    }
    // The stock opening sentence goes; the rest of the first paragraph
    // moves to the start of the next, so the letter keeps its shape.
    const first = sentencesOf(lines[body[0]]);
    let k = 0;
    while (k < first.length && OPENER.test(first[k])) k++;
    const rest = first.slice(k).join(' ');
    const lead = (s + (bridge ? ' ' + bridge : '')).trim();
    const out = lines.slice();
    out[body[0]] = lead;
    if (rest) {
      if (body.length > 1) out[body[1]] = rest + ' ' + out[body[1]].trim();
      else out.splice(body[0] + 1, 0, '', rest);
    }
    // "At SolimHealth, ..." twice in a row: the second says "There, I also".
    const at = /^At ([A-Z][\w&.'-]*(?:\s[A-Z][\w&.'-]*){0,2}),\s+/.exec(s);
    const next = out.findIndex((l, i) => i > body[0] && l.trim());
    if (at && next > 0) {
      out[next] = out[next].replace(new RegExp('^\\s*At ' + at[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ',\\s+I\\s+(?!also\\b)'), 'There, I also ');
    }
    return out.join('\n');
  }

  // A later sentence that retells the story ("I reworked the grouping and
  // scoring of anti money laundering alerts at Citigroup") goes: it says
  // the same thing twice.
  function dropRetelling(letter, story) {
    const st = tokens(story);
    if (st.size < 6) return letter;
    const lines = String(letter).split('\n');
    const dear = lines.findIndex((l) => /^\s*dear\b/i.test(l));
    if (dear === -1) return letter;
    let first = -1;
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (i <= dear || !t || SIGN_OFF.test(t) || first === -1) {
        if (i > dear && t && first === -1 && !SIGN_OFF.test(t)) first = i;
        out.push(lines[i]);
        continue;
      }
      if (lines.slice(i).every((l) => !l.trim() || SIGN_OFF.test(l.trim())) ) { out.push(lines[i]); continue; }
      const kept = sentencesOf(t).filter((x) => {
        const xt = [...tokens(x)];
        return xt.length < 4 || xt.filter((w) => st.has(w)).length / xt.length < 0.6;
      });
      if (kept.length) out.push(kept.join(' '));
      else if (out.length && !out[out.length - 1].trim() && lines[i + 1] !== undefined && !lines[i + 1].trim()) i++;
    }
    return out.join('\n');
  }

  function applyOpening(letter, story, job) {
    const placed = placeOpening(letter, story, job);
    const s = tidy(story && story.text ? story.text : story);
    return s ? dropRetelling(placed, s) : placed;
  }

  // YOUR REASON FOR THE EMPLOYER (25 Dec 2026). One line each, in your own
  // words: "Octopus Energy: ..." for one employer, or "energy, climate: ..."
  // for every ad about that. The employer's own line wins. Nothing is ever
  // written for you: no matching line, no reason in the letter.
  function whyFor(raw, job) {
    const j = job || {};
    const fold = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();
    // The job's title says what it is about; the small print does not.
    const ti = ' ' + fold(j.title) + ' ';
    const co = fold(j.company), ad = ' ' + fold(j.description) + ' ';
    let topic = '', most = 0, every = '';
    for (const line of String(raw || '').split(/\r?\n/)) {
      const m = /^\s*([^:]{2,200}):\s*(\S.{9,400})$/.exec(line);
      if (!m) continue;
      const keys = m[1].split(',').map(fold).filter((k) => k.length > 1);
      const text = m[2].trim().replace(/([^.!?])$/, '$1.');
      if (co && keys.some((k) => k === co || (k.length > 2 && (co + ' ').indexOf(k + ' ') === 0))) return text;
      // "Every job: ..." is yours too, used when no company or topic line fits.
      if (keys.some((k) => /^(?:every|any|all) (?:other )?(?:jobs?|roles?)$/.test(k))) { every = every || text; continue; }
      const n = keys.reduce((a, k) => a + ad.split(new RegExp('(?<= )' + k + '(?= )')).length - 1 + (ti.indexOf(' ' + k + ' ') !== -1 ? 12 : 0), 0);
      if (n >= 3 && n > most) { most = n; topic = text; }
    }
    return topic || every;
  }
  /** Puts it at the end of the opening paragraph, once. */
  function addWhy(letter, why) {
    const l = String(letter || '');
    if (!why || l.indexOf(why) !== -1) return l;
    return l.replace(/(^|\n)(I am applying for [^\n]+)/, (m0, a, p) => a + p.trim() + ' ' + why);
  }
  const api = { whyFor, addWhy, parseStories, pickStory, applyOpening, tidy, SENSITIVE, _alreadyIn: alreadyIn };
  root.LetterStory = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
