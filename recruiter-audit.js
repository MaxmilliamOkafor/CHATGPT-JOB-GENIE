/**
 * Job Genie - Recruiter Audit (post-process pass)
 *
 * Runs after CV + cover letter are generated. Five recruiter-grade checks
 * derived from 40-years-of-hiring patterns: strip auto-gen noise, ensure
 * quantification, mirror exact JD vocabulary, echo the JD job title in the
 * scan zone, and verify the first-six-seconds layout of the CV.
 *
 * Pure text utility, no DOM, no network, target <50ms total.  Every check
 * is opt-out via flags so callers can disable any single behaviour.
 */
(function (global) {
  'use strict';

  // ===================================================================
  // v2 — FILLER WORD STRIP
  // -------------------------------------------------------------------
  // Single adverbs that add zero information ("very", "really", "just",
  // "basically", "actually"...).  Safe to remove because dropping an
  // adverb leaves a grammatical sentence.  We DO NOT touch them inside
  // proper nouns or quoted strings.
  // ===================================================================

  const FILLER_WORDS = [
    'very', 'really', 'just', 'basically', 'actually', 'literally',
    'essentially', 'absolutely', 'totally', 'simply', 'honestly',
    'definitely', 'certainly', 'obviously', 'clearly', 'quite',
    // NOTE: 'rather' deliberately excluded -- it is load-bearing in
    // "rather than X" constructions used by the cover-letter templates.
    'somewhat', 'arguably',
  ];

  function stripFillers(text) {
    if (!text || typeof text !== 'string') return { text: text || '', removed: 0 };
    let out = text;
    let removed = 0;
    for (const w of FILLER_WORDS) {
      const re = new RegExp(`\\b${w}\\b\\s*`, 'gi');
      const before = out;
      out = out.replace(re, '');
      if (out !== before) removed++;
    }
    out = out
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/[ \t]+([.,;:])/g, '$1')
      .replace(/[ \t]+$/gm, '');
    // Re-capitalise: start of any bullet, and start of any sentence after
    // a sentence-end punctuation (filler removal at sentence-start lower-
    // cases the next word otherwise).
    out = out
      .replace(/(^|\n)([\-*•]|\d+\.)\s+([a-z])/g, (_, lf, b, c) => `${lf}${b} ${c.toUpperCase()}`)
      .replace(/([.!?]\s+)([a-z])/g, (_, p, c) => `${p}${c.toUpperCase()}`);
    return { text: out, removed };
  }

  // ===================================================================
  // PADDING TACKED ONTO THE END OF A BULLET
  // -------------------------------------------------------------------
  // The same bullet shipped plain on one CV and padded on the next:
  //
  //   "...cutting the overnight run from six hours to under one so the
  //    data is ready before the reporting team's deadline rather than
  //    after it, ensuring end-to-end efficiency."
  //   "...clearing the backlog of tickets raised by sales engineers due
  //    to performance issues through effective communication."
  //   "...consolidating three duplicated services behind one interface,
  //    enhancing frontend performance."
  //
  // Each tail is a verb and an abstract noun, carries no number and no
  // object a reader could check, and the last one claims something the
  // work never did. A tail is only cut when EVERY word in it is from
  // that abstract vocabulary: "ensuring production issues were detected
  // by the platform" names a thing and is left alone. A posting keyword
  // whose only mention was in a cut tail goes on the skills line, so
  // coverage is never the price of the fix.
  // ===================================================================
  const _PAD_VERB = '(?:enhancing|ensuring|improving|driving|boosting|fostering|promoting|supporting|'
    + 'optimi[sz]ing|demonstrating|showcasing|highlighting|reflecting|increasing|strengthening|'
    + 'maximi[sz]ing|elevating|facilitating|contributing to|resulting in|leading to|delivering)';
  const _PAD_ADJ = '(?:the|overall|improved|enhanced|increased|greater|better|significant|seamless|'
    + 'optimal|team|end[- ]to[- ]end|operational|frontend|front[- ]end|backend|back[- ]end|system|'
    + 'platform|business|cross[- ]team|cross[- ]functional|customer|organi[sz]ational|high|'
    + 'stakeholder|user|overall|and)';
  const _PAD_NOUN = '(?:efficiency|performance|communication|collaboration|quality|excellence|success|'
    + 'scalability|reliability|alignment|growth|value|impact|outcomes?|results?|productivity|'
    + 'innovation|satisfaction|effectiveness|experience|visibility|engagement|delivery|operations|'
    + 'efficiencies|standards|agility|transparency|teamwork|trust)';
  const _PAD_TAILS = [
    new RegExp(',\\s*' + _PAD_VERB + '(?:\\s+' + _PAD_ADJ + '){0,3}\\s+' + _PAD_NOUN
      + '(?:\\s+(?:and|&)\\s+' + _PAD_NOUN + ')?\\s*$', 'i'),
    new RegExp('\\s+(?:through|via|with)\\s+(?:effective|strong|clear|excellent|proactive|close|'
      + 'open|consistent|seamless)?\\s*(?:communication|collaboration|teamwork|stakeholder '
      + '(?:engagement|management|communication)|cross[- ]functional collaboration)\\s*$', 'i'),
  ];
  function stripPaddingTails(cvText, jobKeywords) {
    const text = String(cvText || '');
    if (!text) return { text, cut: 0, samples: [] };
    const lines = text.split('\n');
    const samples = [];
    let cut = 0;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(\s*(?:[-*•▪◦]|\d+\.)\s+)(.*?)(\.?)\s*$/);
      if (!m) continue;
      let body = m[2];
      for (const re of _PAD_TAILS) {
        const hit = body.match(re);
        if (!hit || /\d/.test(hit[0])) continue;
        const kept = body.slice(0, hit.index).replace(/[\s,;:]+$/, '');
        // What is left has to be a bullet in its own right.
        if (kept.split(/\s+/).length < 6) continue;
        samples.push(hit[0].replace(/^[\s,]+/, ''));
        body = kept;
        cut++;
      }
      if (body !== m[2]) lines[i] = m[1] + body + '.';
    }
    if (!cut) return { text, cut: 0, samples: [] };
    let out = lines.join('\n');

    // A requirement whose only mention was in a cut tail.
    const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy)
      || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
    const has = (t, k) => (TX && typeof TX.appearsIn === 'function' ? TX.appearsIn(t, k)
      : t.toLowerCase().indexOf(String(k).toLowerCase()) !== -1);
    const lost = [];
    for (const k of _flatKeywords(jobKeywords)) {
      if (!k || lost.indexOf(k) !== -1) continue;
      try { if (has(text, k) && !has(out, k)) lost.push(String(k)); } catch (e) {}
    }
    if (lost.length) {
      const ol = out.split('\n');
      let headAt = ol.findIndex((l) => _SKILLS_HEAD_RE.test(l.trim()));
      if (headAt !== -1) {
        let target = -1;
        for (let j = headAt + 1; j < ol.length && ol[j].trim(); j++) {
          if (/^\s*[A-Z][^:]{1,40}:\s*\S/.test(ol[j]) && !/^\s*Languages/i.test(ol[j])) {
            target = j;
            if (/core competenc|additional|domain expertise/i.test(ol[j])) break;
          }
        }
        if (target !== -1) {
          ol[target] = ol[target].replace(/\s*$/, '') + ', ' + lost.map(_titleCaseItem).join(', ');
          out = ol.join('\n');
        }
      }
    }
    return { text: out, cut, samples: samples.slice(0, 5), kept: lost };
  }

  // ===================================================================
  // v2 — WEAK-VERB FLAG ("Responsible for", "Helped with", "Assisted")
  // -------------------------------------------------------------------
  // These verbs describe presence, not impact.  Recruiters discount any
  // bullet that opens with one.  Surfaced as warnings (not auto-rewritten
  // because the right replacement requires real domain knowledge).
  // ===================================================================

  // Longest first, so "assisted with" is reported rather than "assisted".
  const WEAK_BULLET_OPENERS = [
    'responsibilities included', 'responsible for', 'duties included', 'role involved',
    'participated in', 'contributed to', 'helped with', 'helped to', 'assisted with',
    'assisted in', 'involved in', 'in charge of', 'tasked with', 'worked on',
    'worked with', 'supported', 'supporting', 'assisted', 'helped',
  ];
  const _openerOf = (line) => {
    const lower = String(line || '').trim().replace(/^([\-*•●▪]|\d+\.)\s+/, '').toLowerCase();
    return WEAK_BULLET_OPENERS.find((o) => lower.startsWith(o + ' ') || lower === o) || '';
  };

  // ===================================================================
  // WEAK VERBS THE TAILORING ADDED. "Supported the migration of 47
  // services" where your own CV says "Led the migration ... 47 services":
  // the tailoring weakened a claim you made, and a recruiter discounts
  // the bullet. Your bullets are read from the original CV and the
  // profile's experience. A bullet that clearly retells one of yours
  // (half its words or more) gets your verb back, but only when the
  // sentence still reads ("Supported the migration" -> "Led the
  // migration"); otherwise it is flagged. A verb is never made stronger
  // than the one you wrote.
  // ===================================================================
  const _OPENER_STOP = new Set('the a an and or of to in for with on at by from as into over our its their this that these those was were is are be been'.split(' '));
  const _openerWords = (t) => new Set((String(t || '').toLowerCase().match(/[a-z0-9£$€%+#.]+/g) || [])
    .map((w) => w.replace(/[.]+$/, '')).filter((w) => w.length > 2 && !_OPENER_STOP.has(w)));
  function _originalBullets(originalCV, experience) {
    const out = [];
    for (const raw of String(originalCV || '').split('\n')) {
      const m = /^\s*(?:[\-*•●▪]|\d+\.)\s+(.{12,})$/.exec(raw);
      if (m) out.push(m[1].trim());
    }
    const walk = (v, depth) => {
      if (depth > 4 || v == null) return;
      if (typeof v === 'string') { for (const part of v.split(/\n+/)) { const t = part.replace(/^\s*(?:[\-*•●▪]|\d+\.)\s+/, '').trim(); if (t.length >= 12) out.push(t); } return; }
      if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
      if (typeof v === 'object') for (const k of ['bullets', 'achievements', 'responsibilities', 'description', 'highlights', 'points']) if (k in v) walk(v[k], depth + 1);
    };
    walk(experience, 0);
    return [...new Set(out)];
  }
  function _closestOriginal(line, originals) {
    const mine = _openerWords(line);
    if (mine.size < 4) return null;
    let best = null, score = 0;
    for (const o of originals) {
      const theirs = _openerWords(o);
      let same = 0;
      for (const w of mine) if (theirs.has(w)) same++;
      const r = same / Math.min(mine.size, theirs.size || 1);
      if (r > score) { score = r; best = o; }
    }
    return score >= 0.5 ? best : null;
  }
  // ===================================================================
  // A REWORD THAT ADDS NOTHING GOES BACK TO YOUR WORDS
  // -------------------------------------------------------------------
  // "Architected a UK retailer's migration ... to 47 AWS microservices on
  // EKS, all delivered within 11 months and cut annual infrastructure
  // cost" and "Reduced environment provisioning from a multi-week request
  // to a single automated pipeline run and Helm charts the client still
  // operates" (4 Nov): the same work, the same figures, no word from the
  // posting gained, and the grammar lost on the way. A tailored bullet
  // that is your profile bullet said again, with the same numbers and no
  // posting keyword yours lacks, is your bullet. A reword that brought a
  // posting keyword in, or cut yours shorter, stays as it is.
  // ===================================================================
  const _NUMS = (t) => [...new Set((String(t || '').match(/[£$€]?\d[\d.,]*\s*(?:%|[kmb]n?\b|x\b)?/gi) || []).map((n) => n.replace(/[.,]+$/, '').replace(/\s+/g, '').toLowerCase()))].sort().join('|');
  function restoreYourWording(text, originals, jobKeywords) {
    if (!text || !originals || !originals.length) return { text: text || '', restored: [] };
    const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy) || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
    const has = (t, k) => (TX && TX.appearsIn ? TX.appearsIn(t, k) : _strict(t, k));
    const kws = _flatKeywords(jobKeywords).map((k) => String((k && (k.keyword || k.term)) || k || '').trim()).filter(Boolean);
    const used = new Set();
    const restored = [];
    let inExp = false;
    const out = String(text).split('\n').map((raw) => {
      const bare = raw.trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; return raw; }
      if (_ANY_HEAD.test(bare)) { inExp = false; return raw; }
      const m = /^(\s*(?:[\-*•●▪]|\d+\.)\s+)(.+)$/.exec(raw);
      if (!inExp || !m) return raw;
      const mine = _openerWords(m[2]);
      if (mine.size < 5) return raw;
      let best = null, score = 0;
      for (const o of originals) {
        if (used.has(o)) continue;
        const theirs = _openerWords(o);
        let same = 0;
        for (const w of mine) if (theirs.has(w)) same++;
        const r = Math.min(same / mine.size, same / (theirs.size || 1));
        if (r > score) { score = r; best = o; }
      }
      if (!best || score < 0.6) return raw;
      const norm = (x) => x.replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim().toLowerCase();
      if (norm(best) === norm(m[2])) { used.add(best); return raw; }
      if (_NUMS(best) !== _NUMS(m[2])) return raw;                    // a figure changed: not the same claim
      // A cut is the tailoring's call (a shorter bullet for one page); a
      // reword of about the same length is the case this is for.
      if (m[2].length < best.length * 0.9) return raw;
      if (kws.some((k) => has(m[2], k) && !has(best, k))) return raw;  // it brought a posting word in
      used.add(best);
      const mine2 = best.replace(/\s+$/, '');
      restored.push({ from: m[2].slice(0, 80), to: mine2.slice(0, 80) });
      return m[1] + (/[.!?]$/.test(mine2) ? mine2 : mine2 + '.');
    });
    return { text: restored.length ? out.join('\n') : String(text), restored };
  }

  // ===================================================================
  // A TOOL THAT DID NOT EXIST YET
  // -------------------------------------------------------------------
  // "FLUX Kontext" on a role that ended in December 2022 (4 Nov): it came
  // out in 2025. Anyone who knows the tool sees it, and doubts the rest.
  // The year each tool first came out; a role that ended before it is
  // flagged for you to correct in your profile. Nothing is rewritten:
  // only you know what you actually used. Names that are also ordinary
  // words (Cursor, Bun, Astro, Chroma) or older acronyms (MCP, a Microsoft
  // certification long before 2024) are left out.
  // ===================================================================
  const _FIRST_YEAR = [
    ['FLUX Kontext', 2025], ['FLUX.1', 2024], ['FLUX', 2024], ['Claude Code', 2025], ['Model Context Protocol', 2024],
    ['GPT-4o', 2024], ['GPT-4', 2023], ['ChatGPT', 2022], ['GPT-3', 2020], ['Claude', 2023], ['Gemini', 2023], ['Llama 3', 2024], ['Llama 2', 2023], ['LLaMA', 2023],
    ['Mistral', 2023], ['Mixtral', 2023], ['DeepSeek', 2023], ['Ollama', 2023], ['vLLM', 2023], ['LangGraph', 2024], ['LangChain', 2022], ['LlamaIndex', 2022],
    ['CrewAI', 2023], ['AutoGen', 2023], ['DSPy', 2023], ['ChromaDB', 2022], ['Pinecone', 2021], ['Stable Diffusion', 2022], ['Midjourney', 2022],
    ['DALL-E 3', 2023], ['DALL-E 2', 2022], ['Whisper', 2022], ['Sora', 2024], ['GitHub Copilot', 2021], ['Vercel AI SDK', 2023],
    ['shadcn/ui', 2023], ['Next.js App Router', 2023], ['SvelteKit', 2022], ['Vite', 2020], ['Deno', 2020], ['Supabase', 2020], ['Polars', 2020],
    ['DuckDB', 2019], ['Jetpack Compose', 2021], ['SwiftUI', 2019], ['visionOS', 2023], ['Apple Vision Pro', 2023], ['Microsoft Fabric', 2023], ['Copilot Studio', 2023],
  ];
  const _MONTH_IDX = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function toolsBeforeTheyExisted(cvText) {
    const lines = String(cvText || '').split('\n');
    const out = [];
    let inExp = false, endYear = null, role = '';
    for (const raw of lines) {
      const bare = raw.trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; continue; }
      if (!inExp || !bare) continue;
      const d = /\b(?:([A-Za-z]{3})[a-z]*\.?\s+)?((?:19|20)\d{2})\s*[-\u2013\u2014]\s*(?:(present|current|now)|(?:[A-Za-z]{3}[a-z]*\.?\s+)?((?:19|20)\d{2}))/i.exec(bare);
      if (d && !/^[-•*▪◦]/.test(bare)) {
        endYear = d[3] ? null : Number(d[4]);
        role = bare.split('\t')[0].replace(/\s+(?:[A-Za-z]{3,9}\.?\s+)?(?:19|20)\d{2}.*$/, '').trim();
        continue;
      }
      if (!endYear || !/^[-•*▪◦]/.test(bare)) continue;
      const taken = new Set();
      for (const [tool, year] of _FIRST_YEAR) {
        if (year <= endYear) continue;
        // Case as the tool writes it: "whisper" or "claude" in prose is not the tool.
        const re = new RegExp('(?<![\\w.+#-])' + _esc(tool) + '(?![\\w+#-])');
        if (!re.test(bare) || [...taken].some((t) => t.indexOf(tool) !== -1)) continue;
        taken.add(tool);
        out.push({ tool, year, role, endYear, sample: bare.replace(/^[-•*▪◦]\s*/, '').slice(0, 90) });
      }
    }
    return out;
  }

  // ===================================================================
  // A BULLET CUT TO ITS TAIL, OR GLUED TO A POSTING DUTY
  // -------------------------------------------------------------------
  // Senior Solutions Consultant, 5 Nov. The tailoring returned, for your
  // own bullets:
  //   "Replaced four conflicting sources."   (from "...by rebuilding the
  //       credit risk reporting suite in SQL and Python, replacing four
  //       conflicting sources")
  //   "Reported team's deadline."            (from "...before the
  //       reporting team's deadline")
  //   "Included a TensorFlow.js avatar..."   (from "Developed the
  //       clinician dashboard..., including a TensorFlow.js avatar")
  //   "Delivered assignments within scope according to budget and
  //       schedule by architecting..."  and "Showed outstanding
  //       organizational and time management skills by meeting..."
  //       (the posting's words in front of your work)
  // Either the work went and a trailing "-ing" word became the verb, or
  // the posting's wording was put in front of it. Your bullet comes back.
  // ===================================================================
  const _stem = (w) => w.toLowerCase().replace(/(?:ing|ed|es|s|d)$/, '');
  const _words = (t) => (String(t || '').toLowerCase().match(/[a-z][a-z0-9+#.'-]{2,}/g) || [])
    .map((w) => w.replace(/[.']+$/, '').replace(/'s$/, '')).filter((w) => w.length > 2 && !_OPENER_STOP.has(w));
  function repairCutAndStitchedBullets(text, originals, jdText) {
    if (!text || !originals || !originals.length) return { text: text || '', repaired: [] };
    const jd = new Set(_words(jdText).map(_stem));
    const repaired = [];
    const used = new Set();
    let inExp = false;
    const out = String(text).split('\n').map((raw) => {
      const bare = raw.trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; return raw; }
      if (_ANY_HEAD.test(bare)) { inExp = false; return raw; }
      const m = /^(\s*(?:[\-*•●▪]|\d+\.)\s+)(.+)$/.exec(raw);
      if (!inExp || !m) return raw;
      const mine = _words(m[2]).map(_stem);
      if (!mine.length) return raw;
      let best = null, bestScore = 0;
      for (const o of originals) {
        const theirs = new Set(_words(o).map(_stem));
        const inside = mine.filter((w) => theirs.has(w)).length / mine.length;
        if (inside > bestScore) { bestScore = inside; best = o; }
      }
      if (!best) return raw;
      const orig = _words(best).map(_stem);
      const origSet = new Set(orig);
      const kept = orig.filter((w) => mine.indexOf(w) !== -1).length / (orig.length || 1);
      const first = (m[2].match(/^[A-Za-z]+/) || [''])[0];
      const origFirst = (best.match(/^[A-Za-z]+/) || [''])[0];
      let why = '';
      // CUT TO ITS TAIL: every word of it is yours, most of yours is gone,
      // and its verb is a later "-ing" word of yours made past tense.
      if (bestScore >= 0.9 && kept < 0.8 && first && first.toLowerCase() !== origFirst.toLowerCase()
        && !new RegExp('\\b' + origFirst + '\\b', 'i').test(m[2])) {
        const tailVerb = new RegExp('\\b' + _stem(first) + '\\w*ing\\b', 'i').test(best.replace(/^\S+/, ''));
        if (tailVerb) why = 'cut to its last clause';
      }
      // GLUED TO A POSTING DUTY: all your words are there, and what was
      // added is the posting's own wording.
      if (!why && kept >= 0.85) {
        const added = mine.filter((w) => !origSet.has(w));
        const fromJd = added.filter((w) => jd.has(w)).length;
        if (added.length >= 4 && fromJd / added.length >= 0.6) why = 'posting wording added in front of your work';
        else if (added.length >= 4 && /^(?:showed|demonstrated|displayed|exhibited|delivered|ensured|provided)\b/i.test(m[2]) && / by \w+ing\b/.test(m[2])) why = 'posting wording added in front of your work';
      }
      if (!why) return raw;
      // Your bullet once, never twice on the page.
      if (used.has(best) || String(text).indexOf(best.replace(/[.\s]+$/, '')) !== -1) return raw;
      used.add(best);
      const mineText = best.replace(/\s+$/, '');
      repaired.push({ from: m[2].slice(0, 90), to: mineText.slice(0, 90), why });
      return m[1] + (/[.!?]$/.test(mineText) ? mineText : mineText + '.');
    });
    return { text: repaired.length ? out.join('\n') : String(text), repaired };
  }

  const _STARTS_NOUN_PHRASE = /^(?:the|a|an|our|its|their|all|every|each|two|three|four|five|six|seven|eight|nine|ten|\d|[£$€]|[A-Z])/;
  function restoreStrongOpeners(text, originals) {
    if (!text || !originals || !originals.length) return { text: text || '', restored: [] };
    const restored = [];
    const out = String(text).split('\n').map((raw) => {
      const m = /^(\s*(?:[\-*•●▪]|\d+\.)\s+)(.+)$/.exec(raw);
      if (!m) return raw;
      const opener = _openerOf(m[2]);
      if (!opener) return raw;
      const orig = _closestOriginal(m[2], originals);
      if (!orig || _openerOf(orig)) return raw;            // yours was weak too, or no match
      const verb = (orig.match(/^[A-Z][a-z]+(?:-[a-z]+)?/) || [''])[0];
      if (!verb || !/(?:ed|led|built|ran|wrote|drove|cut|set|won|grew|made|took|shipped|oversaw|taught|sold|began|rebuilt|spent)$/i.test(verb)) return raw;
      const rest = m[2].slice(opener.length).trim();
      if (!_STARTS_NOUN_PHRASE.test(rest)) return raw;      // "Helped reduce..." stays for you to check
      restored.push({ from: m[2].slice(0, 70), to: verb + ' ' + rest.slice(0, 60), original: orig.slice(0, 70) });
      return m[1] + verb + ' ' + rest;
    });
    return { text: out.join('\n'), restored };
  }

  function weakVerbAudit(text, originals) {
    if (!text) return { weak: [] };
    const weak = [];
    const lines = text.split('\n');
    for (const raw of lines) {
      const line = raw.trim().replace(/^([\-*•●▪]|\d+\.)\s+/, '');
      if (!line) continue;
      const opener = _openerOf(line);
      if (opener) {
        // Added by the tailoring when your own version of the bullet did
        // not open weakly (or has no counterpart at all).
        const orig = originals && originals.length ? _closestOriginal(line, originals) : null;
        const added = !!(originals && originals.length) && !(orig && _openerOf(orig));
        weak.push({ opener, sample: line.slice(0, 110), added, original: orig ? orig.slice(0, 110) : '' });
      }
      if (weak.length >= 8) break;
    }
    return { weak };
  }

  // ===================================================================
  // v2 — ACTION-VERB BULLET CHECK
  // -------------------------------------------------------------------
  // Bullets that lead with a strong past-tense action verb skim well.
  // Bullets that open with anything else (article, pronoun, gerund,
  // weak verb) get flagged.  Pure warning — no auto-rewrite.
  // ===================================================================

  const STRONG_ACTION_VERBS = new Set([
    'built', 'shipped', 'designed', 'launched', 'deployed', 'scaled', 'led',
    'managed', 'drove', 'delivered', 'owned', 'created', 'developed', 'engineered',
    'architected', 'rebuilt', 'reduced', 'increased', 'grew', 'doubled', 'tripled',
    'cut', 'saved', 'generated', 'closed', 'won', 'shipped', 'launched', 'mentored',
    'hired', 'rolled', 'migrated', 'consolidated', 'modernised', 'modernized',
    'automated', 'instrumented', 'productionised', 'productionized', 'open-sourced',
    'authored', 'published', 'presented', 'negotiated', 'partnered', 'enabled',
    'unblocked', 'fixed', 'optimised', 'optimized', 'restructured', 'refactored',
    'translated', 'consulted', 'advised',
  ]);

  function actionVerbAudit(text) {
    if (!text) return { weakOpeners: [] };
    const weakOpeners = [];
    const lines = text.split('\n');
    for (const raw of lines) {
      const line = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(line)) continue;
      const stripped = line.replace(/^([\-*•]|\d+\.)\s+/, '').trim();
      const firstWord = stripped.split(/\s+/)[0]?.toLowerCase().replace(/[.,;:]$/, '');
      if (!firstWord) continue;
      if (STRONG_ACTION_VERBS.has(firstWord)) continue;
      // Allow numbers / metrics openers ("$2M saved...", "30% reduction...")
      if (/^[\$\d]/.test(firstWord)) continue;
      weakOpeners.push({ firstWord, sample: stripped.slice(0, 110) });
      if (weakOpeners.length >= 8) break;
    }
    return { weakOpeners };
  }

  // ===================================================================
  // v2 — COVER LETTER LENGTH + PRONOUN BALANCE
  // -------------------------------------------------------------------
  // Recruiter rule of thumb: cover letter <= 350 words, opener mentions
  // company/role more than self.  Auto-flag (not auto-trim) because
  // shortening risks losing important content.
  // ===================================================================

  // A LETTER THAT BEGINS "ADDITIONALLY" LOST ITS FIRST PARAGRAPH.
  //
  // Measured on a real delivered .docx. The whole body was:
  //
  //   Dear Hiring Manager,
  //   Additionally, I mentored two junior engineers, facilitating their
  //   transition to permanent roles, ...
  //
  // "Additionally" refers back to something, and there is nothing behind
  // it. The opening paragraph -- the one that says what the application
  // is and why -- was never written or was cut, and every pass after
  // that tidied the remains without noticing the hole. The letter went
  // out at 85 words of body: four sentences, no opening, no argument.
  //
  // The connective is the tell, and it is cheap to look for. So is the
  // length: a body this short is a fragment, whatever it says.
  const _SALUTATION = /^\s*(?:dear|hello|hi|to whom)\b/i;
  const _SIGNOFF = /^\s*(?:sincerely|kind regards|best regards|warm regards|regards|yours (?:sincerely|faithfully|truly)|best|thank you)\s*,?\s*$/i;
  const _ORPHAN_CONNECTIVE = /^(?:additionally|furthermore|moreover|in addition|also|secondly|second|similarly|likewise|besides|what(?:'s| is) more|on top of that|as well)\b/i;

  function coverLetterBody(coverText) {
    const lines = String(coverText || '').split('\n');
    let from = 0;
    for (let i = 0; i < lines.length; i++) {
      if (_SALUTATION.test(lines[i])) { from = i + 1; break; }
    }
    let to = lines.length;
    for (let i = from; i < lines.length; i++) {
      if (_SIGNOFF.test(lines[i])) { to = i; break; }
    }
    return lines.slice(from, to).filter((l) => l.trim());
  }

  function coverLetterHealth(coverText) {
    if (!coverText) {
      return { wordCount: 0, tooLong: false, iCount: 0, youCount: 0, selfHeavy: false,
        bodyWords: 0, tooShort: false, opensOnConnective: false, opening: '' };
    }
    const text = String(coverText);
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const iCount = (text.match(/\bI\b/g) || []).length;
    const youCount = (text.match(/\b(you|your|we|our)\b/gi) || []).length;
    const body = coverLetterBody(text);
    const bodyWords = body.join(' ').split(/\s+/).filter(Boolean).length;
    const opening = (body[0] || '').trim();
    return {
      wordCount,
      tooLong: wordCount > 350,
      iCount,
      youCount,
      selfHeavy: iCount > 0 && youCount > 0 && iCount / (iCount + youCount) > 0.65,
      bodyWords,
      // 120, not 150. The line being drawn is "structurally incomplete",
      // not "could be longer": three tight paragraphs come to about 130
      // words and are a whole letter, while the one that prompted this
      // was 85 with no opening at all. A floor that flags a complete
      // letter for being brief is a warning nobody thanks you for.
      tooShort: bodyWords > 0 && bodyWords < 120,
      opensOnConnective: !!opening && _ORPHAN_CONNECTIVE.test(opening),
      opening: opening.slice(0, 120),
    };
  }

  // ===================================================================
  // EVERY COVER LETTER IS CHECKED AFTER IT IS WRITTEN, AND FIXED
  // -------------------------------------------------------------------
  // Two letters from the same day:
  //
  //   "My recent work involved rebuilding a credit risk reporting suite
  //    ..., achieving a significant reduction of the reporting cycle
  //    from nine working days to three."
  //
  // On the CV that figure belongs to the Power BI replacement, and the
  // next paragraph described Power BI anyway. A reader holding both
  // documents sees one achievement twice, once with the wrong number.
  // The same letters carried "resonates with my passion", "I believe my
  // background ... will allow me" and "well-prepared to contribute", and
  // the Engineering Manager one came to 120 words with nothing about the
  // people he has led.
  //
  // Everything here is a repair, not a warning, and every word it adds
  // is the candidate's own: a stock sentence is removed; a figure that
  // belongs to another achievement, or to none, has its clause cut; a
  // short body is brought up to length with the CV's own quantified
  // bullets, people first on a management application.
  // ===================================================================
  const _CL_STOCK = [
    /\bresonates? with\b/i,
    /\bpassion(?:ate)? (?:for|about)\b/i,
    /\bmy passion\b/i,
    /\bI (?:am|feel) (?:well[- ]prepared|well[- ]positioned|well[- ]equipped|confident|excited|thrilled|eager|delighted)\b/i,
    /\bwell[- ](?:prepared|positioned|equipped) to contribute\b/i,
    /\bI believe (?:that )?(?:my|I)\b/i,
    /\bI am confident (?:that )?(?:my|I)\b/i,
    /\ba perfect (?:fit|match)\b/i,
    /\bideal candidate\b/i,
    // From a real Starlink letter: the sentences a recruiter skims past.
    /\bstrong foundation\b/i,
    /\baligns? (?:well|closely|perfectly|nicely|directly|strongly) with\b/i,
    /\b(?:has|have) (?:equipped|prepared) me\b/i,
    /\bequipped me with\b/i,
    /\bwell[- ]suited\b/i,
    /\buniquely (?:positioned|qualified)\b/i,
    /\bmakes? me an? (?:ideal|strong|excellent|great|perfect) (?:fit|candidate)\b/i,
    /\bI am (?:writing|excited) to (?:express|apply)\b/i,
  ];
  // A vague outcome tacked onto a real one: ", which significantly
  // improved operational efficiency". The work is kept, the claim goes.
  const _CL_TAIL = /,?\s*(?:which|that|thereby)\s+(?:significantly |greatly |substantially |dramatically |notably )?(?:improved|enhanced|increased|boosted|streamlined|optimi[sz]ed|elevated)\s+(?:the\s+)?(?:\w+\s+){0,2}(?:efficiency|performance|productivity|effectiveness|outcomes|operations|processes|quality|accuracy|visibility|collaboration)\s*(?=[.!?]\s*$)/i;
  const _CL_NUM_WORD = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
    nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50,
    hundred: 100 };
  const _CL_STOP = new Set(['about', 'after', 'again', 'their', 'there', 'these', 'those', 'which',
    'while', 'where', 'would', 'could', 'should', 'being', 'having', 'other', 'every', 'within',
    'across', 'using', 'rather', 'before', 'under', 'through', 'recent', 'previous', 'experience',
    'involved', 'significant', 'reduction', 'improved', 'improvement', 'enhanced', 'working']);
  const _clStems = (s) => (String(s).toLowerCase().match(/[a-z]{5,}/g) || [])
    .filter((w) => !_CL_STOP.has(w)).map((w) => w.slice(0, 5));
  // The figures in a piece of text, as the numbers they state.
  const _clFigures = (s) => {
    const out = [];
    const txt = String(s);
    const from = /\bfrom\s+(?:a\s+|an\s+)?([£$€]?\d[\d,.]*\w*|[a-z]+)\b[^.;]{0,40}?\bto\s+(?:under\s+|over\s+|just\s+|about\s+)?([£$€]?\d[\d,.]*\w*|[a-z]+)\b/gi;
    let m;
    while ((m = from.exec(txt))) {
      const a = _clNumOf(m[1]), b = _clNumOf(m[2]);
      if (a !== null && b !== null) out.push({ at: m.index, text: m[0], nums: [a, b] });
    }
    const dig = /[£$€]?\b\d[\d,]*(?:\.\d+)?\s?(?:bn|m|k|%)?/gi;
    while ((m = dig.exec(txt))) {
      const n = _clNumOf(m[0]);
      if (n === null || (n >= 1900 && n <= 2100)) continue;
      if (out.some((f) => m.index >= f.at && m.index < f.at + f.text.length)) continue;
      out.push({ at: m.index, text: m[0], nums: [n] });
    }
    return out;
  };
  function _clNumOf(tok) {
    const t = String(tok || '').toLowerCase().replace(/[£$€,\s]/g, '');
    if (_CL_NUM_WORD[t] !== undefined) return _CL_NUM_WORD[t];
    const m = t.match(/^(\d+(?:\.\d+)?)(bn|m|k|%)?/);
    if (!m) return null;
    return parseFloat(m[1]) * ({ bn: 1e9, m: 1e6, k: 1e3 }[m[2]] || 1);
  }
  const _clNumsIn = (s) => {
    const set = new Set();
    for (const f of _clFigures(s)) for (const n of f.nums) set.add(n);
    for (const w of String(s).toLowerCase().match(/[a-z]+/g) || []) {
      if (_CL_NUM_WORD[w] !== undefined) set.add(_CL_NUM_WORD[w]);
    }
    return set;
  };

  // Each CV bullet with the employer it sits under.
  const _CL_JOB_TITLE = /\b(?:engineer|developer|analyst|manager|architect|scientist|designer|consultant|specialist|administrator|lead|director|officer|associate|intern|accountant|executive|coordinator|technician|advisor|adviser|owner|head|president|vp)\s*$/i;
  function _clCvBullets(cvText) {
    const out = [];
    let inExp = false, company = '', expectHeader = true;
    for (const raw of String(cvText || '').split('\n')) {
      const l = raw.trim();
      if (_EXP_HEAD.test(l)) { inExp = true; expectHeader = true; continue; }
      if (_ANY_HEAD.test(l) && !/^[-•*]/.test(l)) { if (inExp) inExp = false; continue; }
      if (!inExp || !l) continue;
      if (/^[-•*▪◦]\s*\S/.test(l)) {
        out.push({ text: l.replace(/^[-•*▪◦]\s*/, '').trim(), company });
        expectHeader = true;
        continue;
      }
      if (expectHeader) {
        const name = l.split('\t')[0]
          .replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b.*$/i, '')
          .replace(/\b\d{4}\s*-\s*(?:\d{4}|present|current).*$/i, '')
          .replace(/[\s,|]+$/, '').trim();
        // "Solutions Architect" above "Accenture" (5 Nov: "At Solutions
        // Architect, ..."): a job title is not the employer, so the line
        // after it is.
        if (_CL_JOB_TITLE.test(name)) { company = ''; continue; }
        company = name;
        expectHeader = false;
      }
    }
    return out;
  }

  // On a full stop followed by a space, so "£2.6bn" is one figure and
  // not the end of a sentence.
  const _clSentences = (p) => String(p).split(/(?<=[.!?])\s+/).filter((x) => x.trim());

  function repairCoverLetter(cvText, coverText, { jdTitle = '', jobKeywords = null } = {}) {
    const text = String(coverText || '');
    if (!text) return { text, fixes: [] };
    const lines = text.split('\n');
    let from = -1, to = lines.length;
    for (let i = 0; i < lines.length; i++) if (_SALUTATION.test(lines[i])) { from = i + 1; break; }
    if (from === -1) return { text, fixes: [] };
    for (let i = from; i < lines.length; i++) if (_SIGNOFF.test(lines[i])) { to = i; break; }
    const paras = lines.slice(from, to);
    const fixes = [];

    // 1. Stock sentences out. The closing paragraph keeps at least one
    // sentence; any other paragraph that empties is removed.
    const lastBody = (() => { for (let i = paras.length - 1; i >= 0; i--) if (paras[i].trim()) return i; return -1; })();
    for (let i = 0; i < paras.length; i++) {
      if (!paras[i].trim()) continue;
      const sents = _clSentences(paras[i]).map((x) => {
        const cut = x.replace(_CL_TAIL, '');
        if (cut !== x) fixes.push({ kind: 'vague-outcome', text: x.trim() });
        return cut;
      });
      const keep = sents.filter((x) => !_CL_STOCK.some((re) => re.test(x)));
      if (keep.length === sents.length) {
        const joined = keep.map((x) => x.trim()).join(' ');
        if (joined !== paras[i].trim()) paras[i] = joined;
        continue;
      }
      if (!keep.length && i === lastBody) continue;
      for (const x of sents) if (keep.indexOf(x) === -1) fixes.push({ kind: 'stock-sentence', text: x.trim() });
      paras[i] = keep.map((x) => x.trim()).join(' ');
    }

    // 2. Figures. Each one must be on the CV, and on the achievement the
    // sentence is about.
    const bullets = _clCvBullets(cvText);
    if (bullets.length) {
      const df = new Map();
      for (const b of bullets) for (const st of new Set(_clStems(b.text))) df.set(st, (df.get(st) || 0) + 1);
      const weigh = (a, b) => {
        const B = new Set(_clStems(b));
        let w = 0;
        for (const st of new Set(_clStems(a))) if (B.has(st)) w += 1 / (df.get(st) || 1);
        return w;
      };
      for (let i = 0; i < paras.length; i++) {
        if (!paras[i].trim()) continue;
        const sents = _clSentences(paras[i]);
        let changed = false;
        for (let k = 0; k < sents.length; k++) {
          let sent = sents[k];
          for (const fig of _clFigures(sent).sort((a, b) => b.at - a.at)) {
            const owners = bullets.filter((b) => fig.nums.every((n) => _clNumsIn(b.text).has(n)));
            // The sentence without the figure's own clause is what says
            // which achievement it is about.
            const clauseAt = (() => {
              const head = sent.slice(0, fig.at);
              let at = -1;
              for (const mark of [', ', ' by ', ' achieving ', ' reducing ', ' cutting ', ' which ', ' and ']) {
                const j = head.lastIndexOf(mark);
                if (j > at) at = j;
              }
              return at;
            })();
            const about = clauseAt > 0 ? sent.slice(0, clauseAt) : sent.slice(0, fig.at);
            let wrong = !owners.length;
            if (!wrong) {
              const own = Math.max(...owners.map((b) => weigh(about, b.text)));
              const other = Math.max(0, ...bullets.filter((b) => owners.indexOf(b) === -1)
                .map((b) => weigh(about, b.text)));
              wrong = other >= 0.75 && other > own * 1.5;
            }
            if (!wrong) continue;
            const end = fig.at + fig.text.length;
            const tail = sent.slice(end).replace(/^[^,.;!?]*/, '');
            const kept = clauseAt > 0 ? sent.slice(0, clauseAt).replace(/[\s,]+$/, '') + tail : '';
            fixes.push({ kind: owners.length ? 'figure-on-wrong-achievement' : 'figure-not-on-cv',
              figure: fig.text.trim() });
            sent = kept.split(/\s+/).filter(Boolean).length >= 6
              ? kept.replace(/\s*([.!?]*)\s*$/, '') + '.' : '';
            if (!sent) break;
          }
          if (sent !== sents[k]) { sents[k] = sent; changed = true; }
        }
        if (changed) paras[i] = sents.map((x) => x.trim()).filter(Boolean).join(' ');
      }
    }

    // 3. A short body is made whole with the CV's own work.
    const words = () => paras.join(' ').split(/\s+/).filter(Boolean).length;
    if (bullets.length && words() < 150) {
      const letter = paras.join(' ');
      const people = _PEOPLE_TITLE.test(String(jdTitle || ''));
      const hasPeople = _PEOPLE_BULLET.test(letter);
      const letterStems = new Set(_clStems(letter));
      const df = new Map();
      for (const b of bullets) for (const st of new Set(_clStems(b.text))) df.set(st, (df.get(st) || 0) + 1);
      // Already told in the letter: two of its own distinctive words, or one
      // of its figures, are there. One shared word ("client", "reducing")
      // is a coincidence, and treating it as the same story left letters
      // short with achievements unused.
      const letterNums = _clNumsIn(letter);
      const used = (b) => _clStems(b.text).filter((st) => (df.get(st) || 0) <= 1 && letterStems.has(st)).length >= 2
        || [..._clNumsIn(b.text)].some((n) => n >= 10 && letterNums.has(n));
      const asked = _flatKeywords(jobKeywords).map((k) => String(k || '').toLowerCase().trim())
        .filter((k) => k.length > 2);
      const titleWords = String(jdTitle || '').toLowerCase().split(/[^a-z]+/)
        .filter((w) => w.length > 3 && !/^(?:staff|senior|junior|principal|lead|engineer|manager|head|director|intern|associate|specialist|analyst|developer)$/.test(w));
      const pool = bullets
        // Half a bullet ("across access control, credential rotation...")
        // starts lower-case: it is not an achievement on its own.
        .filter((b) => /^[A-Z]/.test(b.text) && b.company)
        .filter((b) => b.text.split(/\s+/).length >= 8 && b.text.split(/\s+/).length <= 40)
        .filter((b) => !used(b))
        .map((b, idx) => ({ b, idx, score:
          (people && !hasPeople && _PEOPLE_BULLET.test(b.text) ? 10 : 0)
          // What the posting asked for outranks what is merely big.
          // (3 Dec, Paddle) "Technical lead on five pre-sales bids" won a
          // Staff Security Engineer letter on its number alone, over the
          // ISO 27001 security architecture. The job title's own words and
          // the posting's terms now decide; a figure only breaks ties.
          + Math.min(3, asked.filter((k) => b.text.toLowerCase().indexOf(k) !== -1).length) * 4
          + (titleWords.some((w) => new RegExp('(?:^|[^a-z])' + w, 'i').test(b.text)) ? 8 : 0)
          - (!people && /\b(?:pre-?sales|sales|bids?|roadmap)\b/i.test(b.text) && !/\b(?:sales|account|business development)\b/i.test(String(jdTitle || '')) ? 6 : 0)
          + (_clNumsIn(b.text).size ? 2 : 0) + (/[£$€]\s?\d|\b\d+(?:\.\d+)?\s?(?:bn|m)\b/i.test(b.text) ? 2 : 0) }))
        .sort((a, b) => (b.score - a.score) || (a.idx - b.idx));
      const added = [];
      let lastCo = null;
      let linkAt = 0;
      for (const { b } of pool) {
        // Two at most: a letter of CV lines read out is the thing a
        // recruiter skips (4 and 5 Nov), and a short letter is not.
        if (words() + added.join(' ').split(/\s+/).length >= 150 || added.length >= 2) break;
        const first = b.text.split(/\s+/)[0];
        const lead = /^[A-Z][a-z]+$/.test(first) ? first.toLowerCase() : first;
        const body = lead + b.text.slice(first.length).replace(/\s*[.;]*\s*$/, '') + '.';
        // "At Citigroup" once. A second opener naming the same employer
        // reads as a list; "I also" carries it.
        const named = b.company && new RegExp('\\bAt ' + b.company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(paras.join(' ') + ' ' + added.join(' '));
        // And not "I also" three times over: the connectors rotate.
        const LINKS = ['I also ', 'Alongside that, I ', 'Separately, I ', 'In the same period, I '];
        const at = b.company && b.company.split(/\s+/).length <= 6 && b.company !== lastCo && !named
          ? 'At ' + b.company + ', I ' : LINKS[(linkAt++) % LINKS.length];
        lastCo = b.company;
        added.push(at + body);
      }
      if (added.length) {
        // With the other proof, in the second paragraph, where a reader
        // looks for it: not after the company paragraph near the end,
        // which is where "I also acted as technical lead on five pre-sales
        // bids" landed on a sales application. A letter too short to have
        // one gets it before the closing paragraph.
        const live = paras.map((p, i) => (p.trim() ? i : -1)).filter((i) => i !== -1);
        if (live.length >= 3) paras[live[1]] = paras[live[1]].replace(/\s*$/, '') + ' ' + added.join(' ');
        else {
          const close = live.length ? live[live.length - 1] : paras.length;
          paras.splice(close, 0, added.join(' '));
        }
        fixes.push({ kind: 'body-made-whole', added: added.length });
      }
    }

    if (!fixes.length) return { text, fixes };
    // Empty paragraphs go, and so does a connective left with nothing
    // before it to connect to.
    const body = paras.filter((p) => p.trim());
    if (body.length && _ORPHAN_CONNECTIVE.test(body[0].trim())) {
      body[0] = body[0].trim().replace(_ORPHAN_CONNECTIVE, '').replace(/^[\s,]+/, '');
      body[0] = body[0].charAt(0).toUpperCase() + body[0].slice(1);
    }
    const blank = lines.slice(from, to).some((l) => !l.trim());
    const joined = blank ? body.join('\n\n') : body.join('\n');
    const out = lines.slice(0, from).concat(blank ? [''] : [], joined.split('\n'), blank ? [''] : [], lines.slice(to));
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n'), fixes };
  }

  // ===================================================================
  // 1. BUZZWORD PURGE
  // -------------------------------------------------------------------
  // Only multi-word adjective phrases get auto-removed -- these almost
  // always sit as standalone modifiers ("a results-driven engineer who...")
  // so removal leaves clean English.  Verb-phrase noise ("I leverage...",
  // "I am passionate about...") is too risky to auto-rewrite and is
  // surfaced as a warning instead.
  // ===================================================================

  const BUZZWORD_PHRASE_REPLACEMENTS = [
    [/\bresults[- ]driven\b/gi, ''],
    [/\bresults[- ]oriented\b/gi, ''],
    [/\bgoal[- ]oriented\b/gi, ''],
    [/\bdetail[- ]oriented\b/gi, 'thorough'],
    [/\bteam[- ]oriented\b/gi, ''],
    [/\bbest[- ]in[- ]class\b/gi, ''],
    [/\bworld[- ]class\b/gi, ''],
    [/\bcutting[- ]edge\b/gi, ''],
    [/\bbleeding[- ]edge\b/gi, ''],
    [/\bnext[- ]generation\b/gi, ''],
    [/\bgame[- ]changing\b/gi, ''],
    [/\bvalue[- ]add(ed)?\b/gi, ''],
    // ---- "track record", in every form -------------------------------
    // Banned outright, not softened. The system used to MANUFACTURE it:
    // the prompt listed "track record" as the approved replacement for
    // "proven track record", the prompt's own example summary opened
    // "Strong track record in designing scalable solutions" (models copy
    // examples), two client-side maps rewrote "proven track record" into
    // it, and two hard-coded fallback paragraphs contained it. Removing
    // the qualifier while keeping the phrase was never going to work.
    //
    // Ordered longest-first so the article and qualifier are consumed
    // with it -- replacing only the phrase would leave "with a
    // experience of".
    // The preposition has to survive or be re-chosen. "track record of
    // delivering" -> "experience delivering" reads correctly because the
    // next word is a gerund, but the same rule turns "track record with
    // Kubernetes" into "experience Kubernetes". So look at what follows.
    [/\b(?:(?:a|an)\s+)?(?:(?:proven|strong|demonstrated|successful|solid|consistent|excellent|established|long)\s+)?track\s+record\s+(of|in|with|for)\s+(?=(\w+))/gi,
      (_m, prep, next) => (/ing$/i.test(next)
        ? 'experience '                       // experience delivering
        : 'experience ' + (/^(?:for)$/i.test(prep) ? 'in' : prep.toLowerCase()) + ' ')],
    [/\b(?:a|an)\s+(?:(?:proven|strong|demonstrated|successful|solid|consistent|excellent|established|long)\s+)?track\s+record\b/gi, 'experience'],
    [/\b(?:proven|strong|demonstrated|successful|solid|consistent|excellent|established|long)\s+track\s+record\b/gi, 'experience'],
    [/\btrack\s+record\b/gi, 'experience'],
    [/\bextensive experience\b/gi, 'experience'],
    [/\bsubject matter expert\b/gi, 'expert'],
    [/\b(strong|excellent|great|outstanding) (communication|interpersonal) skills\b/gi, ''],

    // ---- the verbs that read as machine-written -----------------------
    // The tailoring prompt already bans these, but a prompt ban has two
    // dependencies: the model obeying it, and the edge function being
    // deployed. Neither holds for text that arrives from the user's own
    // profile, and neither holds before a deploy. This is the layer that
    // actually builds the document, so it enforces the same list.
    //
    // These are one-for-one swaps, so grammar is unaffected: the verb is
    // replaced, not deleted.
    [/\bspearheaded\b/gi, 'led'],
    [/\bspearheading\b/gi, 'leading'],
    [/\bspearhead\b/gi, 'lead'],
    [/\bleveraged\b/gi, 'used'],
    [/\bleveraging\b/gi, 'using'],
    [/\bleverages\b/gi, 'uses'],
    [/\bleverage\b/gi, 'use'],
    [/\bsynergised\b/gi, 'combined'],
    [/\bsynergising\b/gi, 'combining'],
    [/\bsynergise\b/gi, 'combine'],
    [/\bsynergies\b/gi, 'shared gains'],
    [/\bsynergy\b/gi, 'collaboration'],
    [/\borchestrated\b/gi, 'directed'],
    [/\bchampioned\b/gi, 'led'],
    [/\bhelmed\b/gi, 'led'],

    // ---- filler adjectives --------------------------------------------
    // Deleted rather than swapped, so each pattern takes the trailing
    // space with it and, where the word sits in a pair, the conjunction
    // too. Removing only the adjective is what turned "Dynamic and
    // results-driven professional" into "Dynamic and professional".
    //
    // "dynamic" is matched ONLY as a leading personal adjective. The
    // word is legitimate in "dynamic pricing" and the candidate's own
    // history mentions Dynamics 365.
    [/^\s*dynamic\s+and\s+/gim, ''],
    [/\bdynamic\s+(?=professional\b|engineer\b|leader\b)/gi, ''],
    [/\band\s+dynamic\b/gi, ''],
    // Only where it modifies something vague. "High-impact solutions"
    // is filler; "high-impact incidents" is how incident management
    // actually classifies severity, and deleting it loses real meaning.
    [/\bhigh[- ]impact\s+(?=(?:solutions?|results?|outcomes?|projects?|initiatives?|work|contributions?|deliverables?)\b)/gi, ''],
    [/\bfast[- ]paced\s+/gi, ''],
    [/\btransformational\s+/gi, ''],
    [/\binnovative\s+/gi, ''],
  ];

  // Risky phrases that warp a sentence if removed -- flag, don't fix.
  const BUZZWORD_PHRASE_FLAGS = [
    /\bI am (a |an )?(highly )?passionate\b/i,
    /\bpassionate about\b/i,
    /\bteam player\b/i,
    /\bhit the ground running\b/i,
    /\bthink outside the box\b/i,
    /\bgo[- ]getter\b/i,
    /\bself[- ]starter\b/i,
    /\bmove the needle\b/i,
    /\bgame[- ]changer\b/i,
    /\bthought leader(ship)?\b/i,
    // Common AI-generated tells (recruiter-spotted, kill credibility on sight)
    /\bspearhead(ed|ing)?\b/i,
    /\brobust\b/i,
    /\bseamless(ly)?\b/i,
    /\bcutting[- ]edge\b/i,
    /\bbleeding[- ]edge\b/i,
    /\bdelve(d|s|ing)?\s+into\b/i,
    /\bin (today'?s|the)\s+fast[- ]paced\b/i,
    /\bever[- ]evolving\b/i,
    /\bnavigate the complex(it(y|ies))?\b/i,
    /\bunlock(ed|ing)? (the )?potential\b/i,
    /\b(synergiz|harmoniz)e\b/i,
    /\btestament to\b/i,
    /\bvibrant ecosystem\b/i,
  ];

  // Single words that are problematic but cannot be safely auto-removed
  // (removing them mid-sentence breaks grammar).  These are reported as
  // warnings so the user can rewrite manually.
  const BUZZWORD_FLAGS = [
    'passionate', 'dynamic', 'synergy', 'synergies', 'leverage', 'leveraging',
    'leveraged', 'utilize', 'utilise', 'utilized', 'utilised', 'proactive',
    'proactively', 'rockstar', 'ninja', 'guru', 'evangelist', 'disruptive',
    'visionary',
    // AI-generated tells (recruiter-spotted; kill credibility on sight)
    'spearheaded', 'spearhead', 'robust', 'seamless', 'seamlessly',
    'cutting-edge', 'bleeding-edge', 'ever-evolving', 'meticulous',
    'meticulously', 'plethora', 'myriad', 'pivotal', 'paramount',
  ];

  function purgeBuzzwords(text) {
    if (!text || typeof text !== 'string') return { text: text || '', removed: 0, flagged: [] };
    let out = text;
    let removed = 0;
    for (const [re, repl] of BUZZWORD_PHRASE_REPLACEMENTS) {
      const before = out;
      out = out.replace(re, repl);
      if (out !== before) removed++;
    }
    // Tidy: collapse extra inline spaces (PRESERVE newlines), drop
    // orphan commas, drop orphan prepositions left dangling by phrase
    // removal ("with ." -> ".", "and ." -> "."), drop empty parens.
    out = out
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/,\s*,/g, ',')
      .replace(/,\s*(and|but|or)\s+/gi, ' $1 ')
      .replace(/\b(with|and|or|of|in|on|to|for|by)\s+([.,;:])/gi, '$2')
      // A removed adjective leaves the conjunction that joined it to the
      // next one: "Dynamic and results-driven professional" became
      // "Dynamic and professional", and stripping the other adjective
      // instead leaves a sentence opening with "and". Both read as a
      // typo, which is worse than the buzzword was.
      .replace(/^([ \t]*)(?:and|or|but)\s+/gim, '$1')
      .replace(/\s+\b(and|or)\s+\1\b/gi, ' $1')
      .replace(/\b(an?)\s+(?=[.,;:])/gi, '')
      .replace(/^\s*,\s*/gm, '')
      .replace(/[ \t]+([.,;:])/g, '$1')
      .replace(/\(\s*\)/g, '')
      .replace(/[ \t]+$/gm, '');

    // Re-capitalise any line the purge left starting lower-case: cutting
    // the opening adjective promotes the next word to first position.
    //
    // Prose sentences only. A skills line is a comma list whose first
    // entry may legitimately be lower-case -- dbt and pgvector are
    // written that way by their own projects -- and capitalising it is
    // a different kind of wrong.
    out = out.split('\n').map((l) => {
      const t = l.trimStart();
      if (!t || /^[-•*]/.test(t)) return l;
      if (t[0] !== t[0].toLowerCase() || !/[a-z]/.test(t[0])) return l;
      const looksLikeSentence = /[.!?]\s*$/.test(t) && /\s/.test(t) && !/^[^\s,]+,/.test(t);
      if (!looksLikeSentence) return l;
      const lead = l.slice(0, l.length - t.length);
      return lead + t[0].toUpperCase() + t.slice(1);
    }).join('\n');

    // Human-readable phrase labels for the warning report.
    const PHRASE_LABELS = [
      'I am passionate', 'passionate about', 'team player', 'hit the ground running',
      'think outside the box', 'go-getter', 'self-starter', 'move the needle',
      'game-changer', 'thought leadership',
    ];
    const lower = out.toLowerCase();
    const flagged = [
      ...BUZZWORD_FLAGS.filter((w) => new RegExp(`\\b${w}\\b`).test(lower)),
      ...PHRASE_LABELS.filter((p) => lower.includes(p.toLowerCase().replace(/-/g, '[- ]?'))),
    ];
    return { text: out, removed, flagged };
  }

  // ===================================================================
  // 2. QUANTIFICATION AUDIT
  // -------------------------------------------------------------------
  // Scan bullet lines (start with - * • or digit-then-dot) and flag any
  // that have no number/percentage/scale word.  We do NOT auto-invent
  // metrics -- inventing is the worst possible failure mode.  We surface
  // the unquantified bullets so the popup can show the user the gap.
  // ===================================================================

  const SCALE_WORDS = /\b(\d|million|billion|thousand|k\b|m\b|x\b|x\d+|first|only|sole|all|every)\b|%/i;

  function quantificationAudit(text) {
    if (!text || typeof text !== 'string') return { unquantified: [], total: 0 };
    const lines = text.split('\n');
    const unquantified = [];
    let total = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(line)) continue;
      total++;
      if (line.length < 25) continue;        // headers / short labels are fine
      if (SCALE_WORDS.test(line)) continue;
      unquantified.push(line.replace(/^([\-*•]|\d+\.)\s+/, '').slice(0, 120));
    }
    return {
      unquantified,
      total,
      ratio: total === 0 ? 1 : (total - unquantified.length) / total,
    };
  }

  // ===================================================================
  // 3. JD VOCABULARY MIRROR
  // -------------------------------------------------------------------
  // When the JD uses a specific term and the CV uses a synonym, swap the
  // CV term to the exact JD wording. Recruiters and ATS keyword scans
  // both reward exact-string matches.  We only swap when the candidate
  // has the adjacent skill (i.e. the synonym is already in the CV) --
  // never invent a skill that isn't there.
  // ===================================================================

  const SYNONYM_GROUPS = [
    ['rag pipeline', 'rag pipelines', 'retrieval pipeline', 'retrieval workflow', 'retrieval workflows'],
    ['llm', 'large language model', 'large language models', 'llms'],
    ['ml', 'machine learning'],
    ['ci/cd', 'ci cd', 'continuous integration', 'continuous deployment'],
    ['kubernetes', 'k8s'],
    ['aws', 'amazon web services'],
    ['gcp', 'google cloud', 'google cloud platform'],
    ['azure', 'microsoft azure'],
    ['rest api', 'rest apis', 'restful api', 'restful apis', 'rest endpoint', 'rest endpoints'],
    ['graphql', 'graph ql'],
    ['grpc', 'g rpc'],
    ['postgres', 'postgresql'],
    ['typescript', 'ts '],
    ['javascript', 'js '],
    ['react.js', 'react', 'reactjs'],
    ['next.js', 'nextjs', 'next js'],
    ['node.js', 'nodejs', 'node js'],
    ['frontend', 'front end', 'front-end'],
    ['backend', 'back end', 'back-end'],
    ['fullstack', 'full stack', 'full-stack'],
    ['devops', 'dev ops'],
    ['mlops', 'ml ops'],
    ['llmops', 'llm ops'],
    ['stakeholder management', 'stakeholder engagement', 'managing stakeholders'],
    ['user research', 'user interviews', 'customer research'],
    ['product discovery', 'discovery work'],
    ['a/b test', 'ab test', 'split test'],
    ['observability', 'observable', 'observable systems', 'monitoring and tracing'],
  ];

  // Which spelling does the JD actually use? Returns it with the JD's own
  // capitalisation, so the CV can carry the posting's exact string.
  //
  // This used to be `jdLower.includes(term)` over a group ordered
  // shortest-first, and both halves were wrong:
  //
  //   substring, not word boundary -- a JD mentioning "MLOps" contains
  //   "ml", so "ml" was chosen and every "Machine Learning" in the CV was
  //   rewritten to it. "PostgreSQL" contains "postgres"; "REST APIs"
  //   contains "rest api".
  //
  //   first hit wins -- with the groups ordered shortest-first, the
  //   ABBREVIATION always beat the full term.
  //
  // The result was a CV advertising "ML, Postgres, rest API" against a
  // posting asking for "Machine Learning, PostgreSQL, REST APIs" -- three
  // exact-match keywords lost to a function whose entire purpose is to
  // mirror the JD's vocabulary. A recruiter searching the full term finds
  // the other candidate.
  //
  // Longest match wins now: the most specific phrase the posting actually
  // uses is the one worth carrying.
  function _findCanonicalForJd(jdText, group) {
    let best = null;
    for (const term of group) {
      const re = new RegExp('\\b' + term.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      const m = jdText.match(re);
      if (!m) continue;
      if (!best || m[0].length > best.length) best = m[0];   // JD's own casing
    }
    // Postings often set requirement headings in capitals ("MACHINE
    // LEARNING"), and carrying that verbatim would shout on the CV.
    // Genuine acronyms are short and single-word, so only fold a
    // multi-word all-caps match back to title case.
    if (best && / /.test(best) && best === best.toUpperCase()) {
      best = best.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
    }
    return best;
  }

  function mirrorJdVocabulary(cvText, jdText) {
    if (!cvText || !jdText) return { text: cvText || '', swaps: 0 };
    let out = cvText;
    let swaps = 0;
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    for (const group of SYNONYM_GROUPS) {
      const canonical = _findCanonicalForJd(jdText, group);
      if (!canonical) continue;
      // If the JD uses one specific variant, swap every other variant in
      // the CV to that exact string -- only when the CV actually contains
      // a variant (i.e. the candidate has the experience).
      //
      // ONE PASS, LONGEST FIRST. Swapping variant by variant re-read the
      // text already swapped: "GCP" became "Google Cloud Platform", then
      // the "Google Cloud" inside it was swapped again, and the CV read
      // "Google Cloud Platform Platform". One expression over every form,
      // the posting's own included, reads each place once.
      //
      // NOT INSIDE ANOTHER NAME. "js " was matched with \b on both
      // sides, so the ".js" of "TensorFlow.js avatar" was replaced and
      // its trailing space eaten: "TensorFlow.Javascriptavatar" on a
      // real CV. A form is only swapped where it stands alone: not after
      // a letter, digit or dot (TensorFlow.js, Node.js), and not before
      // one; the space around it is left where it was.
      const forms = [...new Set(group.map((v) => v.trim()).concat(canonical.trim()))].sort((a, b) => b.length - a.length);
      const re = new RegExp('(?<![\\w.])(?:' + forms.map(esc).join('|') + ')(?![\\w])(?!\\.\\w)', 'gi');
      out = out.replace(re, (m) => { if (m !== canonical.trim()) swaps++; return canonical.trim(); });
      // "Node" on its own, written as the runtime is (capital N), when the
      // posting says Node.js. Never a Kubernetes node or a graph node.
      if (/^node\.js$/i.test(canonical.trim())) {
        out = out.replace(/(?<![\w.])Node(?![\w.])(?!\s+(?:pools?|clusters?|groups?|graphs?|types?|count|labels?|affinity))/g, () => { swaps++; return canonical.trim(); });
      }
    }
    return { text: out, swaps };
  }

  // ===================================================================
  // ACRONYM PAIRING -- both forms on the page when the posting uses both
  // -------------------------------------------------------------------
  // An ATS dictionary matches one exact string; the human who searches
  // the pile afterwards types whichever form they think in. When the
  // posting writes "Anti-Money Laundering (AML)", one candidate's CV
  // says "AML" and another's says "anti money laundering" -- and each
  // is invisible to half the searches. The vocabulary mirror above
  // makes it worse, not better: it swaps the CV to the JD's canonical
  // form, so exactly one form survives.
  //
  // THE POSTING DEFINES ITS OWN PAIRS. There is no curated list here
  // to go stale or to pair "SQL" with an expansion nobody writes: a
  // pair exists only where the JD itself prints the long form with the
  // acronym in parentheses. And nothing is claimed the CV does not
  // already claim -- a CV carrying NEITHER form is left alone; one
  // carrying either form gains the other beside it, once, at the first
  // occurrence.
  const _ACRO_DEF_RE = /\b([A-Z][A-Za-z&-]*(?:[ -][A-Za-z&-]+){0,5})\s*\(\s*([A-Z]{2,7})\s*\)/g;

  function _initialsOf(phrase) {
    return phrase.split(/[ \-/]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('');
  }
  // "Know Your Customer" -> KYC exactly; "Continuous Integration and
  // Delivery" -> CIAD contains CID in order. Subsequence tolerates the
  // minor words a phrase carries and an acronym skips.
  function _isSubsequence(short, initials) {
    let i = 0;
    for (const ch of initials) if (ch === short[i]) i++;
    return i === short.length;
  }

  // ===================================================================
  // THE DEGREE, IN THE WORDS THE AD USES FOR IT
  // -------------------------------------------------------------------
  // "Bachelor's degree required" is a filter on Optimatch, a box on
  // HiredScore ("Relevant academic degree") and the word a recruiter
  // types into a Boolean search. An LLM knows a BSc is a bachelor's; a
  // keyword filter and a search for "bachelor" do not. Where the posting
  // asks for that level of degree, an education line that opens with the
  // abbreviation gains the full name before it: "BSc Computer Science"
  // becomes "Bachelor of Science (BSc) in Computer Science". Only the
  // education section, only a degree the CV already states.
  // ===================================================================
  const _DEGREES = [
    { re: /^(B\.?\s?Sc\.?|BS)(?=\s|,|$)/, full: 'Bachelor of Science', level: 'bachelor' },
    { re: /^(B\.?\s?A\.?)(?=\s|,|$)/, full: 'Bachelor of Arts', level: 'bachelor' },
    { re: /^(B\.?\s?Eng\.?)(?=\s|,|$)/, full: 'Bachelor of Engineering', level: 'bachelor' },
    { re: /^(BBA)(?=\s|,|$)/, full: 'Bachelor of Business Administration', level: 'bachelor' },
    { re: /^(B\.?\s?Com\.?)(?=\s|,|$)/, full: 'Bachelor of Commerce', level: 'bachelor' },
    { re: /^(LLB)(?=\s|,|$)/, full: 'Bachelor of Laws', level: 'bachelor' },
    { re: /^(M\.?\s?Sc\.?|MS)(?=\s|,|$)/, full: 'Master of Science', level: 'master' },
    { re: /^(M\.?\s?A\.?)(?=\s|,|$)/, full: 'Master of Arts', level: 'master' },
    { re: /^(M\.?\s?Eng\.?)(?=\s|,|$)/, full: 'Master of Engineering', level: 'master' },
    { re: /^(MBA)(?=\s|,|$)/, full: 'Master of Business Administration', level: 'master' },
    { re: /^(Ph\.?\s?D\.?|DPhil)(?=\s|,|$)/, full: 'Doctor of Philosophy', level: 'doctorate' },
  ];
  const _LEVEL_ASKED = {
    bachelor: /\bbachelor'?s?\b|\bundergraduate degree\b|\b(?:university|college|third[- ]level) degree\b/i,
    master: /\bmaster'?s?\b|\bpostgraduate degree\b/i,
    doctorate: /\bph\.?\s?d\b|\bdoctorate\b|\bdoctoral\b/i,
  };
  function degreeInAdWords(cvText, jdText) {
    const text = String(cvText || '');
    const jd = String(jdText || '');
    if (!text || !jd) return { text, expanded: [] };
    const lines = text.split('\n');
    const expanded = [];
    let inEdu = false;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (/^\s*EDUCATION(?:\s+(?:&|AND)\s+[A-Z ]+)?\s*:?\s*$/i.test(bare)) { inEdu = true; continue; }
      if (inEdu && _ANY_HEAD.test(bare) && !/^\s*EDUCATION/i.test(bare)) { inEdu = false; continue; }
      if (!inEdu || !bare) continue;
      const lead = bare.replace(/^[-•*]\s*/, '');
      for (const d of _DEGREES) {
        const m = lead.match(d.re);
        if (!m || !_LEVEL_ASKED[d.level].test(jd)) continue;
        if (lead.toLowerCase().indexOf(d.full.toLowerCase()) !== -1) break;
        const rest = lead.slice(m[0].length).replace(/^\s*(?:in\s+|,\s*)?/i, '');
        const rebuilt = d.full + ' (' + m[1] + ')' + (rest ? ' in ' + rest : '');
        lines[i] = lines[i].replace(lead, rebuilt);
        expanded.push(m[1]);
        break;
      }
    }
    return { text: lines.join('\n'), expanded };
  }

  function pairJdAcronyms(cvText, jdText) {
    if (!cvText || !jdText) return { text: cvText || '', paired: [] };
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let out = cvText;
    const paired = [];
    const done = new Set();
    let m;
    _ACRO_DEF_RE.lastIndex = 0;
    while ((m = _ACRO_DEF_RE.exec(jdText)) !== null) {
      const rawLong = m[1].trim();
      const short = m[2].trim();
      if (done.has(short)) continue;
      // The capture reaches greedily leftwards ("We need experience
      // with Anti-Money Laundering"), so shrink to the SHORTEST
      // trailing phrase whose first word starts with the acronym's
      // first letter and whose initials still produce the acronym.
      // That is also what rejects junk: "modern tools (SQL)" and
      // "Data (AI)" leave no trailing phrase that qualifies, and a
      // one-word phrase is not a long form at all.
      const tokens = rawLong.split(/[ -]+/).filter(Boolean);
      let long = null;
      for (let s = tokens.length - 2; s >= 0; s--) {
        const cand = tokens.slice(s);
        if (cand[0][0].toUpperCase() !== short[0]) continue;
        if (!_isSubsequence(short, _initialsOf(cand.join(' ')))) continue;
        // Recover the phrase with its ORIGINAL separators -- the JD
        // hyphenates where the CV uses spaces, or the reverse.
        const tail = new RegExp('(?:^|[ -])(' + cand.map(esc).join('[ -]+') + ')$').exec(rawLong);
        long = (tail ? tail[1] : cand.join(' ')).trim();
        break;
      }
      if (!long) continue;
      const longRe = new RegExp(
        '\\b' + long.split(/[ -]+/).map(esc).join('[ -]+') + '\\b', 'i');
      const shortRe = new RegExp('\\b' + esc(short) + '\\b');
      const hasLong = longRe.test(out);
      const hasShort = shortRe.test(out);
      if (hasLong === hasShort) continue;   // both there, or neither claimed
      if (hasLong) {
        out = out.replace(longRe, (hit) => hit + ' (' + short + ')');
      } else {
        out = out.replace(shortRe, long + ' (' + short + ')');
      }
      done.add(short);
      paired.push(long + ' (' + short + ')');
    }
    return { text: out, paired };
  }

  // ===================================================================
  // THE MODEL'S ENVELOPE, AND A ROLE HEADER THE RENDERER CANNOT READ
  // -------------------------------------------------------------------
  // A generated document went out with "{" as the candidate's name and
  // '"tailoredResume": "Maxmilliam Okafor' as the headline. The model
  // had wrapped its answer in the JSON the server asked for, the parse
  // upstream failed (the string held LITERAL newlines, which JSON
  // forbids), and the raw envelope reached the renderer as if it were
  // a CV. Everything downstream then failed quietly -- the text had no
  // PROFESSIONAL EXPERIENCE heading and listed each title ABOVE its
  // company in shouted caps, so not one role was recognised: no bold
  // companies, no header grid, no held-title headline, and every
  // guarantee that walks the roles found nothing to walk.
  //
  // These run FIRST, because until they have run, nothing else in this
  // file is looking at a CV.
  function stripJsonEnvelope(text, keys) {
    const t = String(text || '');
    const KEYS = keys && keys.length ? keys
      : ['tailoredResume', 'tailored_resume', 'tailoredCV', 'cv', 'resume'];
    const looksWrapped = /^\s*(```|\{)/.test(t)
      || KEYS.some((k) => t.indexOf('"' + k + '"') !== -1);
    if (!looksWrapped) return { text: t, stripped: false };
    const unfence = t.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
    // 1. It might actually be valid JSON.
    try {
      const o = JSON.parse(unfence);
      if (o && typeof o === 'object') {
        for (const k of KEYS) {
          if (typeof o[k] === 'string' && o[k].trim()) {
            return { text: o[k].trim(), stripped: true };
          }
        }
      }
    } catch (e) {}
    // 2. The usual failure: a quoted value holding literal newlines.
    //    Take from the key's opening quote to the closing quote before
    //    the next key or the closing brace, then unescape.
    for (const k of KEYS) {
      const m = unfence.match(new RegExp('"' + k + '"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"|\\})'));
      if (m && m[1].trim()) {
        const v = m[1].replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\\t/g, '\t')
          .replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        return { text: v.trim(), stripped: true };
      }
    }
    // 3. Truncated output: everything after the key's opening quote.
    for (const k of KEYS) {
      const at = unfence.indexOf('"' + k + '"');
      if (at === -1) continue;
      const q = unfence.indexOf('"', unfence.indexOf(':', at) + 1);
      if (q === -1) continue;
      const v = unfence.slice(q + 1).replace(/"\s*\}?\s*$/, '')
        .replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\\t/g, '\t')
        .replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      if (v.trim()) return { text: v.trim(), stripped: true };
    }
    return { text: t, stripped: false };
  }

  // Headings the pipeline genuinely honours -- NOT _ANY_HEAD, because a
  // shouted job title ("SOFTWARE ENGINEER") is all-caps too and must
  // not read as a section here.
  const _KNOWN_HEAD_RE = /^(PROFESSIONAL SUMMARY|SUMMARY|PROFILE|CAREER SUMMARY|PROFESSIONAL EXPERIENCE|WORK EXPERIENCE|EMPLOYMENT HISTORY|EXPERIENCE|TECHNICAL SKILLS|CORE COMPETENCIES|KEY SKILLS|SKILLS|TECHNICAL PROFICIENCIES|SELECTED PROJECTS|PROJECTS|CERTIFICATIONS|ACHIEVEMENTS|AWARDS|EDUCATION|ACADEMIC BACKGROUND|QUALIFICATIONS)\b:?\s*$/;

  function ensureExperienceHeading(cvText) {
    const text = String(cvText || '');
    if (!text || _EXP_HEAD_MULTILINE.test(text)) return { text, added: false };
    const lines = text.split('\n');
    let section = '';
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].trim();
      if (_KNOWN_HEAD_RE.test(s.toUpperCase())) { section = s.toUpperCase(); continue; }
      if (!ROLE_DATE_RE.test(s)) continue;
      // Only a date in the preamble or under the summary starts an
      // unlabelled experience block; a date under EDUCATION or
      // CERTIFICATIONS belongs to that section.
      if (section && !/SUMMARY|PROFILE|OBJECTIVE/.test(section)) continue;
      // The block starts above the date: up to three non-empty,
      // non-bullet header lines (title, company, perhaps a location).
      let s0 = i, back = 0;
      for (let j = i - 1; j >= 0 && back < 3; j--) {
        const u = lines[j].trim();
        // A role header line is a short name -- a title, a company, a
        // city. Prose (the summary paragraph sitting right above the
        // first unlabelled role) is where the walk stops.
        if (!u || u.length > 60 || /^[-•*]/.test(u) || ROLE_DATE_RE.test(u)
          || _KNOWN_HEAD_RE.test(u.toUpperCase())) break;
        s0 = j; back++;
      }
      if (!back) continue;              // a date with nothing above it is not a role
      lines.splice(s0, 0, 'PROFESSIONAL EXPERIENCE');
      return { text: lines.join('\n'), added: true };
    }
    return { text, added: false };
  }

  // Title-first role headers, and shouted titles, repaired against the
  // PROFILE's own company names -- never a guess. "SOFTWARE ENGINEER /
  // Meta / January 2023" becomes "Meta / Software Engineer / January
  // 2023", which is the one shape everything downstream reads.
  const _TITLE_CASE_ACRONYMS = new Set(['AI', 'ML', 'QA', 'BI', 'IT', 'EBS', 'ERP',
    'CRM', 'API', 'AWS', 'GCP', 'SAP', 'HR', 'PMO', 'UX', 'UI', 'SRE', 'NLP', 'SQL',
    'ETL', 'II', 'III', 'IV', 'VP', 'SVP', 'CTO', 'CIO', 'HRIS', 'SDET']);
  function repairRoleHeaders(cvText, experience) {
    const roles = Array.isArray(experience) ? experience : [];
    const comps = [];
    for (const r of roles) {
      const k = _eduNorm(r && (r.company || r.employer || r.organisation
        || r.organization || r.name) || '');
      if (k.length >= 2) comps.push(k);
    }
    const text = String(cvText || '');
    if (!comps.length || !text) return { text, swapped: 0, deshouted: 0 };
    const lines = text.split('\n');
    const isCompany = (line) => {
      const n = _eduNorm(String(line || '').split('\t')[0]);
      if (n.length < 2) return false;
      return comps.some((c) => c === n
        || (n.length >= 3 && c.indexOf(n) !== -1) || n.indexOf(c) !== -1);
    };
    let swapped = 0, deshouted = 0;
    for (let i = 2; i < lines.length; i++) {
      if (!ROLE_DATE_RE.test(lines[i].trim())) continue;
      const above = (lines[i - 1] || '').trim();
      const above2 = (lines[i - 2] || '').trim();
      if (!above || !above2 || /^[-•*]/.test(above) || /^[-•*]/.test(above2)) continue;
      if (isCompany(above) && !isCompany(above2)
        && !_KNOWN_HEAD_RE.test(above2.toUpperCase())) {
        const t0 = lines[i - 2]; lines[i - 2] = lines[i - 1]; lines[i - 1] = t0;
        swapped++;
      }
      // After any swap the title sits directly above the date. A title
      // in full caps reads as a heading to every all-caps detector in
      // the pipeline AND on the page; fold it to title case, keeping
      // real acronyms.
      const title = (lines[i - 1] || '').trim();
      if (title && title === title.toUpperCase() && /[A-Z]{2}/.test(title)
        && isCompany((lines[i - 2] || '').trim()) && !isCompany(title)
        && !_KNOWN_HEAD_RE.test(title)) {
        lines[i - 1] = lines[i - 1].replace(title, title.split(/\s+/).map((w) => {
          const bare = w.replace(/[^A-Za-z&]/g, '');
          if (_TITLE_CASE_ACRONYMS.has(bare.toUpperCase())) return w.toUpperCase();
          return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        }).join(' '));
        deshouted++;
      }
    }
    return { text: lines.join('\n'), swapped, deshouted };
  }

  // ===================================================================
  // 4. JOB TITLE ECHO
  // -------------------------------------------------------------------
  // The exact JD job title MUST appear in (a) the CV summary line and
  // (b) the cover letter opener. Recruiters skim for the title; if it's
  // not there, applications get filtered as "not interested in this role".
  // ===================================================================

  // Postings carry requisition numbers, locations and employment-type
  // noise in the title field. Writing that verbatim into a CV produced
  // "(1526) Microsoft Dynamics 365 Project Manager Experienced Microsoft
  // Dynamics 365 Project Manager with..." -- the req number leaked, and
  // because the raw string never matched the summary's own wording, the
  // title was ALSO prepended, so it appeared twice.
  // Site furniture that is never part of a job title.
  const _TITLE_NOISE_RE = /^(careers?|jobs?|job|vacanc(?:y|ies)|openings?|apply|application|hiring|we are hiring|join us|home|current openings|job details?|job description|job posting|greenhouse|workday|lever|smartrecruiters|linkedin|indeed|glassdoor)\b/i;

  function normaliseJobTitle(raw) {
    let t = String(raw || '').trim().replace(/\s+/g, ' ');
    // A SCRAPED PAGE TITLE IS NOT A JOB TITLE.
    //
    // The headline read "GTM Strategy/Operations Associate | Datadog
    // Careers" -- the browser tab's title, pipes and all, printed under
    // the candidate's name. Page titles are "<role> | <company>
    // Careers" or "<role> at <company>" almost universally, and the
    // role is the FIRST segment.
    //
    // Only the leading segment is kept, and only when the trailing
    // segments look like site furniture rather than part of the title:
    // "Analyst, Risk | Markets" is one title with a comma, and cutting
    // a real title in half is worse than a tidy one left long.
    const segs = t.split(/\s*[|·•‧–—]\s*|\s+[-]\s+/).map((s) => s.trim()).filter(Boolean);
    if (segs.length > 1) {
      const tail = segs.slice(1).join(' ');
      const furniture = _TITLE_NOISE_RE.test(tail)
        || /\b(careers?|jobs?|hiring|apply|openings?)\b/i.test(tail)
        || segs.length > 2;
      if (furniture && segs[0].length >= 3) t = segs[0];
    }
    // "Software Engineer at Datadog" / "... - Datadog Careers"
    t = t.replace(/\s+(?:at|@|with|для)\s+[A-Z][\w&.,' -]{1,40}$/i, '');
    t = t.replace(/[\s,-]+(?:careers?|jobs?|job board|openings?)\s*$/i, '');
    // A segment that is ONLY furniture leaves nothing behind.
    if (_TITLE_NOISE_RE.test(t.trim())) return '';
    t = t.replace(/^[\s\-|,]*\(?\s*(?:req(?:uisition)?\.?\s*(?:id|no\.?|#)?\s*)?[#]?\d{3,10}\s*\)?[\s\-|,:]*/i, '');
    t = t.replace(/^[\s\-|,]*\b(?:JR|R|REQ|JOB)[-_]?\d{3,10}\b[\s\-|,:]*/i, '');
    t = t.replace(/[\s\-|,(]*\b(?:req(?:uisition)?\.?\s*(?:id|no\.?|#)?\s*)?[#]?\d{4,10}\)?\s*$/i, '');
    t = t.replace(/\s*[-|(]\s*(remote|hybrid|on-?site|full[- ]?time|part[- ]?time|contract|permanent|temporary|fte)\b[^)]*\)?\s*$/i, '');
    t = t.replace(/\s*[-|]\s*[A-Z][a-z]+(?:,\s*[A-Z]{2,})?\s*$/, '');
    // WHAT A RECRUITER BOLTS ON IS NOT THE TITLE.
    //
    // "Starlink Global Operations Manager (Country Launch)" went into the
    // summary as "...applying this experience to the Starlink Global
    // Operations Manager (Country Launch) role", which reads as pasted
    // from the advert, and the same for "(12 months)", "(m/f/d)",
    // "[Hybrid]" and a star or emoji in front. The role is the words; a
    // bracketed aside, symbols and decoration are dropped wherever the
    // title is written. C++, C# and .NET keep their characters.
    t = t.replace(/\s*[(\[{][^)\]}]*[)\]}]/g, ' ');
    t = t.replace(/[^\p{L}\p{N}\s&/+#.,'’-]/gu, ' ');
    t = t.replace(/\s+/g, ' ');
    t = t.replace(/[\s\-|,:]+$/, '').replace(/^[\s\-|,:]+/, '');
    return t.replace(/\s+/g, ' ').trim();
  }

  // THE RAW TITLE IS SCRUBBED WHEREVER THE MODEL PUT IT.
  //
  // Cleaning the title at the point where THIS code writes it is not
  // enough: the model is handed the same raw string and pastes it into
  // its own headline and its own "Re:" line, and every presence check
  // downstream then passes -- the dirty string CONTAINS the clean one,
  // so nothing looks missing and nothing gets fixed. The result was a
  // CV headed
  //
  //     GTM Strategy/Operations Associate
  //     GTM Strategy/Operations Associate  |  Datadog Careers
  //
  // and a letter opening "Re: Application for GTM Strategy/Operations
  // Associate | Datadog Careers".
  //
  // So the dirty form is replaced with the clean one across the whole
  // document, once, before anything else reads either. Nothing else
  // needs to know the title was ever dirty.
  function scrubRawTitle(text, rawTitle) {
    const raw = String(rawTitle || '').replace(/\s+/g, ' ').trim();
    if (!raw || !text) return { text: String(text || ''), scrubbed: 0 };
    const clean = normaliseJobTitle(raw);
    if (!clean || clean === raw) return { text, scrubbed: 0 };
    // Whitespace in the document may differ from the scraped string
    // ("Associate  |  Datadog" vs "Associate | Datadog").
    const pattern = raw.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    const re = new RegExp(pattern, 'gi');
    let scrubbed = 0;
    const out = String(text).replace(re, () => { scrubbed++; return clean; });
    return { text: out, scrubbed };
  }

  function echoJobTitle(text, jdTitle, { kind = 'cv' } = {}) {
    if (!text || !jdTitle) return { text: text || '', injected: false };
    const cleanedTitle = normaliseJobTitle(jdTitle);
    if (cleanedTitle.length < 3 || cleanedTitle.length > 80) {
      return { text, injected: false };
    }
    // Strip any legacy robotic "Target role: X." label BEFORE checking
    // presence -- otherwise a label from an earlier generation satisfies
    // the includes() check and survives forever (and reads as a duplicate:
    // "Target role: X. Experienced X with..."). The label is often INLINE
    // at the start of the summary paragraph (the summary clamp joins
    // lines), and titles contain periods ("Sr."), so we remove the label
    // plus the KNOWN title precisely rather than splitting on sentences.
    const escT = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let hadLabel = false;
    if (kind !== 'coverLetter' && /Target role:/i.test(text)) {
      hadLabel = true;
      // 1) Label followed by this exact title (inline or own line).
      text = text.replace(new RegExp('[ \\t]*Target role:\\s*' + escT(cleanedTitle) + '\\.?\\s*', 'gi'), '');
      // 2) Any leftover label on its own line (different/older title).
      text = text.replace(/^[ \t]*Target role:[^\n]*\n?/gim, '');
      // 3) A bare inline label prefix: drop just the label words.
      text = text.replace(/Target role:\s*/gi, '');
      text = text.replace(/\n{3,}/g, '\n\n');
    }
    // Two subject lines are a fault whether or not the title is
    // present, so the dedupe runs BEFORE the presence check below can
    // return early.
    if (kind === 'coverLetter') {
      const l0 = text.split('\n');
      const first = l0.findIndex((l) => /^\s*(re|subject)\s*:/i.test(l));
      if (first !== -1) {
        let dropped = 0;
        for (let i = l0.length - 1; i > first; i--) {
          if (/^\s*(re|subject)\s*:/i.test(l0[i])) { l0.splice(i, 1); dropped++; }
        }
        if (dropped) text = l0.join('\n').replace(/\n{3,}/g, '\n\n');
      }
    }
    if (text.toLowerCase().includes(cleanedTitle.toLowerCase())) {
      return { text, injected: hadLabel };
    }

    if (kind === 'coverLetter') {
      const lines = text.split('\n');
      // A LETTER HAS ONE SUBJECT LINE.
      //
      // The presence check above compares the WHOLE cleaned title, so a
      // letter already opening "Re: Application for Project Manager"
      // failed it when the posting was "Project Manager - Enterprise
      // Solutions" -- the shorter form is not the longer string. A
      // second subject line was then inserted below the salutation, and
      // the letter went out reading
      //
      //     Re: Application for Project Manager
      //     Dear Hiring Manager,
      //     Re: Project Manager - Enterprise Solutions
      //
      // An existing subject line is UPGRADED in place instead: it keeps
      // whatever wording the model chose and gains the full title.
      const subjectAt = lines.findIndex((l) => /^\s*(re|subject)\s*:/i.test(l));
      if (subjectAt !== -1) {
        const existing = lines[subjectAt];
        // "Re: Application for X" keeps its lead-in; a bare "Re: X"
        // just takes the fuller title.
        const lead = (existing.match(/^\s*(?:re|subject)\s*:\s*(.*?)$/i) || [])[1] || '';
        const prefix = (lead.match(/^(application for|applying for|role of|position of)\s+/i) || [])[1];
        lines[subjectAt] = 'Re: ' + (prefix ? prefix + ' ' : '') + cleanedTitle;
        // And no OTHER subject line survives.
        let removed = 0;
        for (let i = lines.length - 1; i > subjectAt; i--) {
          if (/^\s*(re|subject)\s*:/i.test(lines[i])) { lines.splice(i, 1); removed++; }
        }
        return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n'),
          injected: true, upgraded: true, removedDuplicates: removed };
      }
      // No subject line at all: insert one, above the salutation where a
      // letter's subject belongs, not below it.
      const dearIdx = lines.findIndex((l) => /^dear/i.test(l.trim()));
      if (dearIdx > 0) {
        lines.splice(dearIdx, 0, `Re: ${cleanedTitle}`, '');
        return { text: lines.join('\n'), injected: true };
      }
      return { text: `Re: ${cleanedTitle}\n\n${text}`, injected: true };
    }

    // CV: the exact JD title must appear in the summary -- but NEVER as a
    // robotic "Target role:" label, and never twice back-to-back
    // ("Target role: X. Experienced X with..."). Strip any legacy label
    // line first; the logic below re-ensures the title properly.
    text = text.replace(/^[ \t]*Target role:[^\n]*\n?/gim, '');
    if (text.toLowerCase().includes(cleanedTitle.toLowerCase())) {
      return { text, injected: false };
    }
    // Preferred: MERGE into a title the summary already carries
    // ("Experienced Sr. Software Engineer with..." + JD "Sr. Software
    // Engineer (Data Science)" -> replace the partial title with the exact
    // JD string, so it appears ONCE). Fallback: a bare headline line under
    // the summary header, which reads like a standard CV headline.
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Core title = JD title minus any parenthetical qualifier.
    const coreTitle = cleanedTitle.replace(/\s*\([^)]*\)\s*$/, '').trim();
    // Try the core title and its Sr./Senior sibling as merge anchors.
    const anchors = [coreTitle];
    if (/\bSr\.?\s/i.test(coreTitle)) anchors.push(coreTitle.replace(/\bSr\.?\s/i, 'Senior '));
    else if (/\bSenior\s/i.test(coreTitle)) anchors.push(coreTitle.replace(/\bSenior\s/i, 'Sr. '));
    for (const anchor of anchors) {
      if (anchor.length < 5) continue;
      const re = new RegExp(esc(anchor), 'i');
      if (re.test(text)) {
        return { text: text.replace(re, cleanedTitle), injected: true };
      }
    }
    // NO SIMILAR TITLE TO MERGE INTO.
    //
    // The old behaviour prepended the JD title as a headline. On a genuine
    // pivot that manufactures a claim the CV cannot support -- a Software
    // Engineer whose summary suddenly announces "Microsoft Dynamics 365
    // Project Manager", with no Dynamics 365 anywhere beneath it. A
    // recruiter reads that as a lie in the first line and stops, which is
    // the exact outcome the tailoring is supposed to avoid.
    //
    // Mirroring the JD's vocabulary is legitimate; asserting a job history
    // the candidate does not have is not. So when there is nothing to
    // merge into, the summary is left alone and the mismatch is reported
    // instead, for the user to decide on.
    return { text, injected: false, titleUnsupported: true, normalisedTitle: cleanedTitle };
  }


  // ===================================================================
  // STRICT REVERSE-CHRONOLOGICAL ORDER (opt-in)
  // -------------------------------------------------------------------
  // ATS date checks read the sequence of START dates and expect them
  // strictly descending. Concurrent work legitimately breaks that: a
  // part-time contract begun after a still-current full-time role sorts
  // ABOVE it by start date, even though the full-time role is the
  // candidate's primary position.
  //
  // So this is OPT-IN, not automatic. Enabling it clears the flag without
  // altering a single date; the cost is that the first entry a recruiter
  // reads may be a part-time contract rather than the current role. That
  // is a judgement about audience, not a correctness fix, so the choice
  // stays with the user.
  // ===================================================================
  const ROLE_DATE_RE = /^\s*(?:([A-Za-z]{3,9})\.?\s+(\d{4})|(\d{1,2})\/(\d{4})|(\d{4}))\s*[-\u2013\u2014]\s*(present|current|.+)$/i;

  function _startMonths(dateLine) {
    const m = ROLE_DATE_RE.exec(String(dateLine || ''));
    if (!m) return null;
    const MON = { jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,
      january:1,february:2,march:3,april:4,june:6,july:7,august:8,september:9,october:10,november:11,december:12 };
    if (m[1]) return (parseInt(m[2],10) * 12) + (MON[m[1].toLowerCase()] || 1);
    if (m[3]) return (parseInt(m[4],10) * 12) + parseInt(m[3],10);
    if (m[5]) return (parseInt(m[5],10) * 12) + 1;
    return null;
  }

  // ===================================================================
  // BULLET ORDER WITHIN A ROLE
  // -------------------------------------------------------------------
  // Reviewers read the first three bullets of a role and stop. Bullets
  // arrive in whatever order the source CV recorded them, which is
  // usually the order the work happened -- not the order that answers
  // THIS posting.
  //
  // A real example: the strongest bullet for a Business Analyst posting
  // was "Investigated trading-system anomalies with SQL and Pandas,
  // built Tableau dashboards and presented root-cause findings and
  // recommendations to VP-level stakeholders." It was the LAST bullet of
  // the FOURTH role. Nobody reading top-down would reach it.
  //
  // This changes ORDER ONLY. No word is rewritten, no fact moves between
  // roles, chronology between roles is untouched. It is therefore the one
  // relevance improvement with no fabrication risk at all.
  //
  // Scoring is deliberately blunt: how many of the posting's keywords the
  // bullet contains, plus a small bonus for carrying a number, because a
  // quantified bullet outperforms an unquantified one for the same
  // keyword count. Ties keep their original order, so a role whose
  // bullets are equally relevant is left exactly as it was.
  //
  // Scope is the experience section and nothing else. An EDUCATION or
  // CERTIFICATIONS list is in date order on purpose -- ranking those by
  // keyword would put the BSc above the MSc, which is a worse document,
  // not a more relevant one.
  const _BACKREF = /^\s*[-•*]?\s*(on top of that|additionally|also|separately|in addition|this |these |that work|building on|alongside this)/i;
  const _EXP_HEAD = /^\s*(?:PROFESSIONAL\s+|WORK\s+|RELEVANT\s+)?(?:EXPERIENCE|EMPLOYMENT(?:\s+HISTORY)?|CAREER\s+HISTORY)\s*:?\s*$/i;
  const _ANY_HEAD = /^\s*[A-Z][A-Z &/'-]{3,}\s*:?\s*$/;

  function orderBulletsByRelevance(cvText, jobKeywords) {
    const kws = _flatKeywords(jobKeywords)
      .map((k) => String(k || '').trim().toLowerCase())
      .filter((k) => k.length > 2);
    if (!kws.length || !cvText) return { text: cvText || '', moved: 0 };

    const lines = String(cvText).split('\n');
    const isBullet = (l) => /^\s*[-•*]\s*\S/.test(l);
    let moved = 0;
    let inExperience = false;
    let i = 0;
    while (i < lines.length) {
      if (_EXP_HEAD.test(lines[i])) { inExperience = true; i++; continue; }
      if (_ANY_HEAD.test(lines[i])) { inExperience = false; i++; continue; }
      if (!inExperience || !isBullet(lines[i])) { i++; continue; }
      let j = i;
      while (j < lines.length && isBullet(lines[j])) j++;
      const run = lines.slice(i, j);
      // A single bullet, or a run short enough that order cannot matter.
      if (run.length >= 3) {
        const score = (b) => {
          const low = b.toLowerCase();
          let n = 0;
          for (const k of kws) if (low.includes(k)) n++;
          if (/\d/.test(b)) n += 0.5;
          // A bullet that opens by referring back to the previous one
          // cannot lead. Keep it where it is rather than produce
          // "Also, I..." as the first thing a reviewer reads.
          if (_BACKREF.test(b)) n -= 100;
          return n;
        };
        const ranked = run
          .map((b, idx) => ({ b, idx, s: score(b) }))
          .sort((x, y) => (y.s - x.s) || (x.idx - y.idx))
          .map((x) => x.b);
        if (ranked.some((b, k) => b !== run[k])) {
          for (let k = 0; k < ranked.length; k++) lines[i + k] = ranked[k];
          moved++;
        }
      }
      i = j;
    }
    return { text: lines.join('\n'), moved };
  }

  // ===================================================================
  // HOW MANY BULLETS A ROLE GETS
  // -------------------------------------------------------------------
  // As many as the profile records.
  //
  // capBulletsPerRole used to live here, trimming each role to six
  // bullets for the two most recent and four for the rest, on the
  // reasoning that attention is finite and a role from eight years ago
  // spends the reader's patience. That reasoning is sound in general
  // and was the wrong call here: it deleted work its owner had
  // deliberately written down, from code that has never seen the
  // posting being answered, and it did so on every CV whether or not
  // space was actually short.
  //
  // Reported twice, in their words: "why did you limit my professional
  // experience roles bullets to 2 each? I never asked for that", and
  // then "remove that limit as it might also be preventing the actual
  // tailor of bullet points".
  //
  // Two things still shape a role, and both earn it. orderBulletsByRelevance
  // puts the bullets that answer THIS posting first, which is tailoring
  // and costs nothing. fitToOnePage trims only when trimming actually
  // reaches a page, and puts everything back when it cannot. A page is a
  // real constraint. Six was an opinion.

  // ===================================================================
  // EACH ROLE CARRIES WHERE IT HAPPENED
  // -------------------------------------------------------------------
  // Workday's "Apply with Resume" has a Location field on every
  // work-experience block, and it is not alone. With nothing in the CV to
  // fill it, the field arrives empty and gets typed by hand, once per
  // role, on every application.
  //
  // The location is attached to the COMPANY line with a tab, so the
  // renderer can set it right-aligned against the employer it belongs to.
  // That keeps a role header at two lines -- company + location, then
  // title + dates -- where it currently takes three, so adding a field
  // makes the CV shorter rather than longer.
  //
  // Nothing is invented. A location is attached only when the profile
  // records one for a company the CV already names.
  // A COMPANY LINE THAT ALREADY SWALLOWED ITS LOCATION.
  //
  // A live parse returned Company = "Meta, Dublin, Ireland". The tailoring
  // model, once the profile carried locations, wrote them straight into
  // the company line comma-joined, and a comma is not a delimiter a parser
  // can act on: the whole string lands in the Company field, so matching
  // an employer named "Meta" fails, exactly as "Meta (formerly Facebook
  // Inc)" and "Meta, Software Engineer" did before it.
  //
  // Split on the FIRST comma whose tail looks like a place: a short,
  // capitalised, comma-separated trail with no digits and no company
  // suffix. "Meta, Dublin, Ireland" splits; "Booz Allen Hamilton, Inc."
  // and "Marks, Spencer and Co" do not.
  const _CO_SUFFIX = /\b(?:inc|llc|ltd|limited|plc|gmbh|ag|sa|bv|nv|oy|ab|as|pty|co|corp|corporation|company|group|holdings|partners|llp|lp)\b\.?$/i;
  const _PLACE_TAIL = /^[A-Z][A-Za-z.'\u00C0-\u024F -]{1,28}(?:,\s*[A-Z][A-Za-z.'\u00C0-\u024F -]{1,28}){0,2}$/;

  function _splitCompanyAndPlace(line) {
    const raw = String(line || '');
    if (raw.indexOf('\t') !== -1) return null;          // already delimited
    const bits = raw.split(',');
    if (bits.length < 2) return null;
    for (let cut = 1; cut < bits.length; cut++) {
      const head = bits.slice(0, cut).join(',').trim();
      const tail = bits.slice(cut).join(',').trim();
      if (!head || !tail) continue;
      if (/\d/.test(tail)) continue;                    // dates, street numbers
      if (_CO_SUFFIX.test(head) && cut === 1) continue;  // "Acme, Inc." is the name
      if (_CO_SUFFIX.test(tail.replace(/,.*$/, ''))) continue;
      if (!_PLACE_TAIL.test(tail)) continue;
      return { company: head, place: tail };
    }
    return null;
  }

  // THE LOCATION IS TYPED BY A HUMAN INTO A FREE-TEXT BOX.
  //
  // Company and location are joined with a TAB, so a tab inside the
  // location makes three fields where the renderer expects two, and a
  // newline truncates it: "Dublin\nIreland" arrived as "Meta\tDublin"
  // with the country silently dropped. Neither is visible until an ATS
  // reads it back wrong.
  //
  // Everything collapses to single spaces, and the field is capped -- a
  // location long enough to wrap would push the right-aligned text off
  // its tab stop and back onto the company name.
  //
  // KEY NAME AND SHAPE, DEFENSIVELY.
  //
  // The profile is edited in a separate app, so neither the exact key
  // this lands under nor its shape is under this code's control. Reading
  // only "location" means a near-miss like "role_location" does nothing
  // at all AND says nothing; and a form that saves {city, country} as an
  // object would put "[object Object]" on the page through String().
  // Accept the names the same field plausibly gets, in either shape.
  function _roleLocationOf(src) {
    const raw = (src && (src.location || src.city || src.role_location
      || src.roleLocation || src.job_location || src.jobLocation
      || src.work_location || src.workLocation || src.based_in
      || src.basedIn || src.locationName)) || '';
    const s = (raw && typeof raw === 'object')
      ? [raw.city || raw.town, raw.state || raw.region || raw.county, raw.country]
        .filter(Boolean).map(String).join(', ')
      : String(raw);
    return s
      .replace(/[\t\r\n\v\f]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 60)
      .trim();
  }

  function attachRoleLocations(cvText, experience) {
    const text = String(cvText || '');
    if (!text) return { text, attached: 0 };
    const lines = text.split('\n');

    let inExp = false, attached = 0;
    const claimed = new Set();
    for (let i = 0; i < lines.length; i++) {
      if (_EXP_HEAD.test(lines[i])) { inExp = true; continue; }
      if (_ANY_HEAD.test(lines[i])) { inExp = false; continue; }
      if (!inExp) continue;

      const l = lines[i].trim();
      if (!l || /^\s*[-•*]/.test(l) || l.indexOf('\t') !== -1) continue;
      if (ROLE_DATE_RE.test(l) || /\b(?:19|20)\d{2}\b/.test(l)) continue;
      // A company line is the one whose NEXT line is the job title. A
      // title line matched here would put the city beside the title.
      const next = (lines[i + 1] || '').trim();
      if (!next || !_TITLE_WORD.test(next)) continue;

      // A company line that already carries its location comma-joined is
      // re-delimited here, with or without profile data, because the
      // damage is done by the comma rather than by the location.
      const split = _splitCompanyAndPlace(l);
      if (split) {
        lines[i] = split.company + '\t' + split.place;
        attached++;
        continue;
      }

      const key = _eduNorm(l);
      if (key.length < 2) continue;
      for (let e = 0; e < experience.length; e++) {
        if (claimed.has(e)) continue;
        const src = experience[e] || {};
        const co = _eduNorm(src.company || src.employer || src.organisation
          || src.organization || src.name);
        if (!co || (co.indexOf(key) === -1 && key.indexOf(co) === -1)) continue;
        const loc = _roleLocationOf(src);
        if (!loc) { claimed.add(e); break; }
        lines[i] = lines[i].replace(/\s+$/, '') + '\t' + loc;
        claimed.add(e);
        attached++;
        break;
      }
    }
    return { text: lines.join('\n'), attached };
  }

  // ===================================================================
  // THE HEADLINE UNDER THE NAME
  // -------------------------------------------------------------------
  // A one-line role under the name is the first thing a recruiter's eye
  // lands on. Reading a CV goes down the left edge and across the top --
  // the "F" pattern -- so the line directly beneath the name is prime
  // real estate, and leaving it empty wastes the only glance some
  // applications get.
  //
  // It was removed for a good reason and the reason was not parsing.
  // Scored against OpenResume's own name features, the bold name gets
  // +3 for letters-only and +2 for bold, and a headline gets +3; the
  // name wins every time, so a headline cannot steal the Name field.
  // What it CAN do is manufacture a claim: prepending the posting's
  // title gives a software engineer a CV announcing "Microsoft Dynamics
  // 365 Project Manager", which is a lie in the first line.
  //
  // So the line comes back, with the claim checked. The posting's title
  // is used when the employment history actually contains it -- that is
  // both true and the best keyword match available. Otherwise the
  // candidate's own most recent title is used, which is always true.
  // Nothing is invented, and the slot is never left empty when a real
  // title exists to fill it.
  // ===================================================================
  // A COVER LETTER THAT READS OUT THE CV IS A WASTED PAGE
  // -------------------------------------------------------------------
  // Measured on a real pair of documents, both substantive paragraphs of
  // the letter were restatements of CV bullets:
  //
  //   55%  "I led the migration of a UK retail client's legacy
  //         application to AWS microservices, delivering all 47 services
  //         in 11 months"
  //   vs   "Architected a UK retail client's migration from a legacy
  //         application to AWS microservices on EKS, delivering all 47
  //         services in 11 months"
  //
  // The recruiter reads the letter, then the CV, and gets the same two
  // stories twice. The CV answers what the candidate has done. The
  // letter is the only document that can say what they would do HERE,
  // and spending it on repetition throws that away.
  //
  // This reports rather than rewrites. Rewriting a paragraph well needs
  // the source material and a judgement about what the work involved,
  // which is the writing model's job with the profile in hand. What was
  // missing was anyone noticing.
  const _CONTENT_WORD = /[a-z0-9][a-z0-9+#.-]{3,}/g;
  const _LETTER_STOP = new Set(['that', 'this', 'with', 'from', 'have', 'been', 'were',
    'which', 'their', 'there', 'would', 'could', 'about', 'into', 'your', 'they',
    'them', 'then', 'than', 'when', 'what', 'where', 'while', 'also', 'more', 'most',
    'over', 'under', 'across', 'through', 'role', 'team', 'work', 'working', 'experience']);

  function _contentWords(s) {
    const out = new Set();
    for (const w of String(s || '').toLowerCase().match(_CONTENT_WORD) || []) {
      if (!_LETTER_STOP.has(w)) out.add(w);
    }
    return out;
  }

  /**
   * Cover-letter paragraphs that restate a CV bullet.
   *
   * Overlap is measured against the SMALLER of the two word sets, so a
   * short paragraph lifted from a long bullet still scores high. Forty
   * per cent is the line: below it two texts about the same job share
   * ordinary vocabulary, above it they are the same sentence rewritten.
   */
  // ===================================================================
  // THE REQUIRED QUALIFICATIONS, AS WORKDAY GRADES THEM
  // -------------------------------------------------------------------
  // HiredScore gives a B only when every basic (required) qualification
  // is met, and its Fit & Gap view points the recruiter to where in the
  // work history each one is shown. So: how many of the posting's
  // required items the work history shows, and which sit only in the
  // skills list or nowhere on the page.
  // ===================================================================
  function requiredQualifications(cvText, jobKeywords) {
    const req = (jobKeywords && !Array.isArray(jobKeywords) && Array.isArray(jobKeywords.highPriority) ? jobKeywords.highPriority : [])
      .map((k) => String((k && (k.keyword || k.term)) || k || '').trim()).filter((k) => k.length > 1);
    if (!req.length) return null;
    const TXr = (typeof window !== 'undefined' && window.KeywordTaxonomy) || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
    const has = (t, k) => (TXr && TXr.appearsIn ? TXr.appearsIn(t, k) : String(t).toLowerCase().indexOf(String(k).toLowerCase()) !== -1);
    const cv = String(cvText || '');
    let inExp = false;
    const work = [];
    // The work history ends at the next SECTION, not at any line in
    // capitals: "KPMG" or "ACME CORPORATION" on its own line is an employer.
    const NEXT = /^\s*(?:(?:TECHNICAL|CORE|KEY|PROFESSIONAL)\s+)?(?:SKILLS?|COMPETENCIES|PROFICIENCIES|PROJECTS|CERTIFICATIONS?|LICEN[CS]ES|EDUCATION|LANGUAGES|AWARDS|ACHIEVEMENTS|PUBLICATIONS|VOLUNTEER(?:ING)?|INTERESTS|REFERENCES|TRAINING|COURSES|SUMMARY|PROFILE)(?:\s+(?:&|AND)\s+[A-Z ]+)?\s*:?\s*$/i;
    for (const l of cv.split('\n')) {
      if (_EXP_HEAD.test(l.trim())) { inExp = true; continue; }
      if (NEXT.test(l.trim())) { inExp = false; continue; }
      if (inExp) work.push(l);
    }
    const workText = work.join('\n');
    const uniq = [...new Set(req)];
    return {
      total: uniq.length,
      shown: uniq.filter((k) => has(workText, k)).length,
      listedOnly: uniq.filter((k) => !has(workText, k) && has(cv, k)),
      absent: uniq.filter((k) => !has(cv, k)),
    };
  }

  // ===================================================================
  // THE LETTER ANSWERS WHAT THE AD ASKS
  // -------------------------------------------------------------------
  // An ad that says "please quote reference HR-2291" gets a letter that
  // quotes it. A job in another country, where the CV header already says
  // "Relocating to London", gets one plain line saying so in the letter,
  // so the first question a recruiter has about a foreign address is
  // answered. A question the profile cannot answer (notice period, salary
  // expectations) is named for you rather than guessed.
  // ===================================================================
  const _REF_ASK = /\b(?:quote|quoting|include|including|mention|cite|state|reference)\b[^.\n]{0,40}?\b(?:reference|ref\.?|job (?:id|code|number|ref)|vacancy (?:number|code|ref)|requisition(?: id| number)?)\s*(?:number|no\.?|code|id)?\s*[:#]?\s*([A-Z0-9][A-Z0-9_/-]{2,19})\b/i;
  function letterAnswersTheAd(cvText, coverText, { jdText = '' } = {}) {
    let out = String(coverText || '');
    const added = [], asks = [];
    if (!out.trim()) return { text: out, added, asks };
    const body = coverLetterBody(out);
    const bodyText = body.join(' ');
    // The reference the ad asked to be quoted.
    const ref = (String(jdText || '').match(_REF_ASK) || [])[1];
    if (ref && /\d/.test(ref) && out.indexOf(ref) === -1) {
      const lines = out.split('\n');
      const re = lines.findIndex((l) => /^\s*Re:\s*\S/i.test(l));
      if (re !== -1) { lines[re] = lines[re].replace(/\s*$/, '') + ', reference ' + ref; out = lines.join('\n'); added.push('reference ' + ref); }
      else asks.push('the ad asks you to quote reference ' + ref);
    }
    // Moving for the job, as the CV header already says.
    const reloc = (String(cvText || '').split('\n').slice(0, 6).join(' ').match(/Relocating to ([^|\n]+?)(?:\s*\||$)/) || [])[1];
    // Never "relocate" to the city the header already lives in: a Dublin
    // candidate once got "I am happy to relocate to Dublin".
    const homeLine = (String(cvText || '').split('\n').slice(0, 6).find((l) => /Relocating to/.test(l)) || '');
    const home = (homeLine.split(/\s*[|·•]\s*/)[0] || '').split(',')[0].trim().toLowerCase();
    const relocCity = String(reloc || '').split(',')[0].trim().toLowerCase();
    if (reloc && body.length && relocCity !== home && !/\brelocat|\bmov(?:e|ing) to\b/i.test(bodyText)) {
      const city = reloc.split(',')[0].trim();
      const last = body[body.length - 1];
      const sents = last.trim().split(/(?<=[.!?])\s+/);
      const at = sents.findIndex((x) => /\b(?:available|happy to talk|call|speak|discuss)\b/i.test(x));
      const line = 'I am happy to relocate to ' + city + '.';
      if (at === -1) sents.push(line); else sents.splice(at, 0, line);
      out = out.replace(last, last.replace(last.trim(), sents.join(' ')));
      added.push('relocation to ' + city);
    }
    // What the ad asks that the profile cannot answer.
    const jd = String(jdText || '');
    if (/\b(?:notice period|earliest (?:possible )?start(?:ing)? date|when (?:could|can) you start|availability to start)\b/i.test(jd)
      && !/\b(?:notice|available (?:to start|from|immediately)|start(?:ing)? date|can start)\b/i.test(bodyText)) asks.push('your notice period or start date (add it to your profile and the letter states it)');
    if (/\b(?:salary expectations?|expected salary|desired salary|compensation expectations?)\b/i.test(jd)) asks.push('your salary expectations (answer on the application form; the letter leaves them out)');
    return { text: out, added, asks };
  }

  // ===================================================================
  // YOUR JOB TITLES, AS YOU HELD THEM
  // -------------------------------------------------------------------
  // A model "improving" a CV upgrades titles: "AI Product Manager"
  // becomes "Senior Product Manager", which a reference check or a
  // LinkedIn glance disproves in seconds. Each role's title goes back to
  // the profile's own, wherever its employer is found; an employment label
  // the pipeline added ("(Contract)") and the place or dates beside it
  // stay. Casing and Sr./Senior differences are not changes.
  // ===================================================================
  const _TITLE_ABBR = { sr: 'senior', snr: 'senior', jr: 'junior', jnr: 'junior', mgr: 'manager', eng: 'engineer', engr: 'engineer',
    dev: 'developer', assoc: 'associate', asst: 'assistant', dir: 'director', vp: 'vice president', svp: 'senior vice president', '&': 'and' };
  const _titleKey = (t) => String(t || '').toLowerCase()
    .replace(/\((?:contract|contractor|part[\s-]?time|freelance|temporary|temp|fixed[\s-]?term|interim|internship|seasonal|secondment)[^)]*\)/g, ' ')
    .replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
    .map((w) => _TITLE_ABBR[w] || w).join(' ');
  function lockRoleTitles(cvText, experience) {
    const roles = (Array.isArray(experience) ? experience : []).map((r) => ({
      company: _eduNorm(r && (r.company || r.employer || r.organisation || r.organization || r.name) || ''),
      title: String(r && (r.title || r.role || r.position || r.job_title || r.jobTitle) || '').replace(/\s+/g, ' ').trim(),
      years: (JSON.stringify([r && (r.dates || r.date || r.start_date || r.startDate || r.start), r && (r.end_date || r.endDate || r.end)]).match(/(?:19|20)\d{2}/g) || []),
    })).filter((r) => r.company.length >= 2 && r.title);
    const text = String(cvText || '');
    if (!roles.length || !text) return { text, restored: [] };
    const lines = text.split('\n');
    const restored = [];
    let inExp = false;
    for (let i = 0; i + 1 < lines.length; i++) {
      if (_EXP_HEAD.test(lines[i])) { inExp = true; continue; }
      if (_ANY_HEAD.test(lines[i])) { inExp = false; continue; }
      if (!inExp || /^\s*[-•*▪◦]/.test(lines[i])) continue;
      const coKey = _eduNorm(lines[i].split('\t')[0]);
      if (coKey.length < 2) continue;
      const here = roles.filter((r) => r.company === coKey || (coKey.length >= 3 && r.company.indexOf(coKey) !== -1) || coKey.indexOf(r.company) !== -1);
      if (!here.length) continue;
      const titleLine = lines[i + 1];
      if (!titleLine || !titleLine.trim() || /^\s*[-•*▪◦]/.test(titleLine) || _ANY_HEAD.test(titleLine)) continue;
      const tab = titleLine.indexOf('\t');
      const shown = (tab === -1 ? titleLine : titleLine.slice(0, tab)).trim();
      if (!shown || ROLE_DATE_RE.test(shown)) continue;
      if (here.some((r) => _titleKey(r.title) === _titleKey(shown))) continue;
      // Which of your roles there: by the years on these two lines when
      // you held more than one.
      let role = here.length === 1 ? here[0] : null;
      if (!role) {
        const ys = (lines[i] + ' ' + titleLine).match(/(?:19|20)\d{2}/g) || [];
        const byYear = here.filter((r) => ys.length && r.years.length && r.years[0] === ys[0]);
        if (byYear.length === 1) role = byYear[0];
      }
      if (!role) continue;
      const label = (shown.match(/\((?:contract|contractor|part[\s-]?time|freelance|temporary|temp|fixed[\s-]?term|interim|internship|seasonal|secondment)[^)]*\)/i) || [''])[0];
      const fixed = role.title + (label && !/\(/.test(role.title) ? ' ' + label : '');
      lines[i + 1] = titleLine.replace(shown, fixed);
      restored.push({ from: shown, to: fixed });
      i++;
    }
    return { text: lines.join('\n'), restored };
  }

  // ===================================================================
  // EVERY NUMBER IS ONE YOU GAVE
  // -------------------------------------------------------------------
  // "Cut costs by 40%" or "a team of 12" that your own CV never said is
  // the claim an interviewer asks about first. Each figure in the CV's
  // bullets and summary, and in the letter's body, must appear somewhere
  // you wrote: your CV and profile, your stories, or the job ad itself
  // (its reference number, "ISO 27001"). A CV bullet with a figure from
  // nowhere goes back to your own bullet it came from; a letter sentence
  // with one comes out when the paragraph keeps another sentence. One
  // with no safe fix is named for you. Years, dates, phone numbers and
  // version numbers ("Python 3") are not claims and are not checked.
  // ===================================================================
  const _NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 };
  const _MONTH_RE = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  function _figures(text) {
    const t = String(text || '')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|https?:\/\/\S+|www\.\S+/gi, ' ')
      .replace(new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+' + _MONTH_RE + '\\.?,?\\s+\\d{4}\\b|\\b' + _MONTH_RE + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b|\\b' + _MONTH_RE + '\\.?\\s+\\d{4}\\b', 'gi'), ' ')
      .replace(/\+?\d[\d ()-]{8,}\d/g, ' ')                // phone numbers
      .replace(/\b(?:19|20)\d{2}\b/g, ' ');                  // years
    const out = [];
    const re = /(?<![\w.])([£$€])?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s?(%|k|m|mn|bn|b|x|\+|million|billion|thousand)?(?![\w])/gi;
    let m;
    while ((m = re.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 30), m.index);
      const prev = (before.match(/([A-Za-z][\w+#.-]*)\s*$/) || [])[1] || '';
      // Capitalised only because it opens the sentence ("Led 12 analysts").
      const clause = before.split(/[.!?:;]\s+|\n/).pop().replace(/^\s*(?:[-*•▪◦]|\d+\.)\s+/, '');
      const atStart = clause.trim().split(/\s+/).filter(Boolean).length <= 1;
      // A version or a standard ("Python 3", "SOC 2", "Java 17").
      if (!m[1] && !m[4] && /^[A-Z]/.test(prev) && !atStart && m[2].length <= 5 && !/^(?:Led|Managed|Mentored|Hired|Grew|Cut|Over|Across|Top|Saved|Built|Ran)$/.test(prev)) continue;
      let v = Number(m[2].replace(/,/g, '') + (m[3] ? '.' + m[3] : ''));
      const unit = String(m[4] || '').toLowerCase();
      if (unit === 'k' || unit === 'thousand') v *= 1e3;
      else if (unit === 'm' || unit === 'mn' || unit === 'million') v *= 1e6;
      else if (unit === 'b' || unit === 'bn' || unit === 'billion') v *= 1e9;
      if (!Number.isFinite(v)) continue;
      // A plain count is only the same claim with the same thing counted:
      // "12 analysts" is not "12 hours".
      const bare = !m[1] && !m[4];
      // Money and scale ("£2.6bn", "$400k", "3.2m") is the claim a
      // recruiter doubts first.
      const money = !!m[1] || /^(?:k|m|mn|bn|b|million|billion|thousand)$/.test(unit);
      out.push({ text: m[0].trim(), value: v, raw: Number(m[2].replace(/,/g, '') + (m[3] ? '.' + m[3] : '')), bare, money, noun: bare ? _nounAfter(t.slice(re.lastIndex)) : '' });
    }
    return out;
  }
  const _NOUN_SKIP = new Set(['more', 'new', 'additional', 'extra', 'of', 'senior', 'junior', 'key', 'major', 'different', 'separate', 'other', 'full', 'time', 'full-time', 'part-time', 'small', 'large', 'distinct', 'internal', 'external', 'global', 'local', 'cross', 'functional', 'cross-functional']);
  function _nounAfter(rest) {
    const words = (String(rest || '').match(/^[\s-]+((?:[A-Za-z][\w-]*\s*){1,4})/) || ['', ''])[1].toLowerCase().split(/\s+/).filter(Boolean);
    const w = words.find((x) => !_NOUN_SKIP.has(x)) || '';
    return w.replace(/(?:es|s)$/, '');
  }
  function _allowedValues(sources) {
    const vals = new Set();
    const pairs = new Set();
    // Each stored string on its own line, so a bullet's first word starts
    // a line as it does on the CV ("Trained 24 analysts" is a count, not
    // a version number after the end of the bullet before it).
    const text = sources.filter(Boolean).map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n').replace(/\\n/g, '\n').replace(/"\s*[,:\[\]{}]\s*"/g, '"\n"');
    for (const f of _figures(text)) { vals.add(f.value); vals.add(f.raw); if (f.noun) pairs.add(f.raw + '|' + f.noun); }
    // A count written in words ("a team of four analysts") is the same
    // claim as "4 analysts".
    const wre = new RegExp('\\b(' + Object.keys(_NUM_WORDS).join('|') + ')\\b', 'gi');
    let m;
    while ((m = wre.exec(text))) {
      const n = _NUM_WORDS[m[1].toLowerCase()];
      vals.add(n);
      const noun = _nounAfter(text.slice(wre.lastIndex));
      if (noun) pairs.add(n + '|' + noun);
    }
    return { vals, pairs, text };
  }
  // THE AI NEVER SEES A MONEY FIGURE YOUR BULLETS DO NOT STATE. Your
  // achievements and saved letter go to the tailoring with the bullets,
  // and an old "£3.2m" there was copied into a new CV after you had taken
  // it out of your bullets. Any sentence in those fields carrying an
  // amount your work history does not state is left out of what is sent.
  function workOnlyMoney(value, experience) {
    const work = _allowedValues([experience]);
    const ok = (f) => !f.money || work.vals.has(f.value) || work.vals.has(f.raw);
    const scrub = (str) => String(str).split(/(?<=[.!?;])\s+/).filter((x) => _figures(x).every(ok)).join(' ');
    const walk = (v) => (typeof v === 'string' ? scrub(v)
      : Array.isArray(v) ? v.map(walk)
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
    return walk(value);
  }

  function inventedNumberAudit(cvText, coverText, { originalCV = '', sources = [], jdText = '', experience = null } = {}) {
    const allowed = _allowedValues([originalCV, jdText, experience].concat(sources));
    // A MONEY FIGURE ONLY FROM YOUR WORK HISTORY. You took "£2.6bn" and
    // "£3.2m" out of your bullets and they came back: the old figures were
    // still in other fields of the profile (a saved letter, achievements,
    // the uploaded CV), and anything anywhere in the profile counted. An
    // amount now has to be in your experience or project bullets.
    const work = (experience && (!Array.isArray(experience) || experience.length)) || String(originalCV || '').trim()
      ? _allowedValues([originalCV, experience]) : allowed;
    const known = (f) => {
      if (f.money && !(work.vals.has(f.value) || work.vals.has(f.raw))) return false;
      if (!(allowed.vals.has(f.value) || allowed.vals.has(f.raw))) return false;
      // "12 analysts" needs 12 of something called analysts somewhere you wrote.
      if (f.bare && f.noun && f.raw > 1 && f.raw < 1000 && !allowed.pairs.has(f.raw + '|' + f.noun)) return false;
      return true;
    };
    if (!String(originalCV || '').trim() && !sources.some(Boolean)) return { cvText, coverText, reverted: [], removed: [], flagged: [] };
    const originals = _originalBullets(originalCV, experience);
    const reverted = [], removed = [], flagged = [];
    // CV: bullets and the summary.
    let inSummary = false;
    const lines = String(cvText || '').split('\n').map((raw) => {
      const head = raw.trim();
      if (_KNOWN_HEAD_RE.test(head.toUpperCase())) { inSummary = /SUMMARY|PROFILE/.test(head.toUpperCase()); return raw; }
      const bullet = /^(\s*(?:[-*•●▪◦]|\d+\.)\s+)(.+)$/.exec(raw);
      if (!bullet && !inSummary) return raw;
      const body = bullet ? bullet[2] : raw;
      const bad = _figures(body).filter((f) => !known(f));
      if (!bad.length) return raw;
      if (bullet) {
        const orig = _closestOriginal(body, originals);
        if (orig && _figures(orig).every(known)) { reverted.push({ from: body.slice(0, 80), to: orig.slice(0, 80), figures: bad.map((f) => f.text) }); return bullet[1] + orig; }
      }
      // A summary sentence carrying the figure goes, when others remain.
      if (!bullet) {
        const sents = raw.split(/(?<=[.!?])\s+/);
        const keep = sents.filter((x) => !_figures(x).some((f) => !known(f)));
        if (keep.length && keep.length < sents.length) { removed.push({ where: 'CV summary', sentence: sents.find((x) => !keep.includes(x)).slice(0, 90), figures: bad.map((f) => f.text) }); return keep.join(' '); }
      }
      flagged.push({ where: 'CV', line: body.slice(0, 90), figures: bad.map((f) => f.text) });
      return raw;
    });
    // Letter: the body only, sentence by sentence.
    const body = new Set(coverLetterBody(coverText).map((l) => l.trim()));
    const letter = String(coverText || '').split('\n').map((raw) => {
      if (!body.has(raw.trim())) return raw;
      const sents = raw.trim().split(/(?<=[.!?])\s+(?=[A-Z])/);
      const isBad = (x) => _figures(x).some((f) => !known(f));
      if (!sents.some(isBad)) return raw;
      const keep = sents.filter((x) => !isBad(x));
      if (keep.length) {
        for (const x of sents.filter(isBad)) removed.push({ where: 'cover letter', sentence: x.slice(0, 90), figures: _figures(x).filter((f) => !known(f)).map((f) => f.text) });
        return raw.replace(raw.trim(), keep.join(' '));
      }
      flagged.push({ where: 'cover letter', line: raw.trim().slice(0, 90), figures: _figures(raw).filter((f) => !known(f)).map((f) => f.text) });
      return raw;
    });
    return { cvText: lines.join('\n'), coverText: letter.join('\n'), reverted, removed, flagged };
  }

  // ===================================================================
  // WRITING THAT READS AS GENERATED, WHERE NO SAFE FIX EXISTS
  // -------------------------------------------------------------------
  // plain-wording.js swaps what can be swapped without changing what was
  // said. These are the shapes a model writes in that only a person can
  // rewrite ("not just a job, a chance to grow", a closing one-liner,
  // three sentences of the same length). They are named, with the line,
  // so they can be fixed before sending. From Wikipedia's "Signs of AI
  // writing" and the claude-resume-kit fingerprint list; none of the
  // wording is theirs.
  // ===================================================================
  const _AIP_SHAPES = [
    ['"not just X, but Y"', /\bnot (?:just|only|merely|simply) [^.!?\n]{1,80}?[,;]?\s*(?:but|it'?s|it is|they are|this is)\b|\b(?:it'?s|this is|that is) not (?:about )?[^.!?\n]{1,60}[,;]\s*(?:it'?s|but)\b/i],
    ['a line that sounds deep instead of saying something', /\b(?:at its core|what really matters|the real question is|the heart of the matter|the deeper issue)\b/i],
    ['answering an objection nobody raised', /\b(?:I'?m not saying|I am not saying|don'?t get me wrong|this is not to say|some might say|you might think)\b/i],
    ['a row of short fragments', /(?:^|[.!?]\s+)(?:No|Just|Zero|Pure|Only|Real) [^.!?\n]{1,25}\.\s+(?:No|Just|Zero|Pure|Only|Real) [^.!?\n]{1,25}\./],
    ['flattering the company', /\b(?:renowned|world[- ]class|industry[- ]leading|commitment to excellence|rich (?:culture|heritage|history)|nestled|in the heart of|esteemed|prestigious|vibrant|unparalleled|second to none|stunning|breathtaking)\b/i],
    ['"associated with" instead of saying what you did', /\b(?:associated with|in association with|in connection with)\b/i],
    ['unnamed experts', /\b(?:experts (?:agree|say|believe|argue)|studies (?:show|suggest)|research shows|industry reports (?:show|suggest))\b/i],
    ['a stock phrase', /\b(?:demonstrated ability to|strong foundation in|this experience has taught me|at the intersection of|in an era of|at the forefront of|a testament to|deeply committed to|uniquely qualified)\b/i],
  ];
  const _AIP_WORDS = ['comprehensive', 'extensive', 'diverse', 'innovative', 'groundbreaking', 'tapestry', 'realm', 'paradigm',
    'crucial', 'intricate', 'enduring', 'transformative', 'invaluable'];
  const _aipSentences = (text) => String(text || '').split(/(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  const _aipWords = (x) => x.split(/\s+/).filter(Boolean).length;

  function aiPatternAudit(cvText, coverText, jobKeywords) {
    const found = [];
    const add = (label, where, sample) => {
      if (found.length < 12 && !found.some((f) => f.label === label && f.where === where)) found.push({ label, where, sample: String(sample || '').trim().slice(0, 90) });
    };
    const keep = _flatKeywords(jobKeywords).map((k) => String((k && (k.keyword || k.term)) || k || '').toLowerCase());
    const body = coverLetterBody(coverText);
    const cvLines = String(cvText || '').split('\n');
    const bullets = cvLines.filter((l) => /^\s*(?:[-*•▪◦]|\d+\.)\s+/.test(l));
    for (const [where, text] of [['letter', body.join('\n')], ['CV', cvLines.join('\n')]]) {
      for (const [label, re] of _AIP_SHAPES) {
        if (!re.test(text)) continue;
        // The sentence it is in (a row of fragments spans two).
        const hit = _aipSentences(text.replace(/\n+/g, ' ')).find((x) => re.test(x)) || (text.match(re) || [''])[0];
        add(label, where, hit.replace(/^\s*(?:[-*•▪◦]|\d+\.)\s+/, ''));
      }
      const low = text.toLowerCase();
      for (const w of _AIP_WORDS) {
        if (keep.some((k) => k.includes(w))) continue;
        const wre = new RegExp('\\b' + w + '\\b', 'i');
        if (!wre.test(low)) continue;
        add('a word models overuse ("' + w + '")', where, (_aipSentences(text.replace(/\n+/g, ' ')).find((x) => wre.test(x)) || '').replace(/^\s*(?:[-*•▪◦]|\d+\.)\s+/, ''));
      }
    }
    // A CV bullet that ends on an "-ing" phrase with nothing in it a
    // reader could check: the strongest single sign of a generated CV.
    for (const b of bullets) {
      const m = b.match(/,\s*((?:enabling|driving|supporting|helping|allowing|advancing|empowering|ensuring|improving|enhancing|contributing to|resulting in|leading to|making)\b[^,.;\d]{3,70})\.?\s*$/i);
      if (m && !/\d/.test(m[1])) { add('a bullet ending on an "-ing" phrase with no result in it', 'CV', b.replace(/^\s*\S+\s+/, '')); break; }
    }
    // The letter, as a whole.
    if (body.length) {
      const sents = _aipSentences(body.join(' '));
      const triads = sents.filter((x) => /\b[\w-]+(?: [\w-]+){0,2}, [\w-]+(?: [\w-]+){0,2},? and [\w-]+/.test(x));
      if (triads.length > 2) add('more than two "X, Y and Z" lists', 'letter', triads[2]);
      for (let i = 0; i + 2 < sents.length; i++) {
        const n = [sents[i], sents[i + 1], sents[i + 2]].map(_aipWords);
        if (Math.min(...n) >= 10 && Math.max(...n) - Math.min(...n) <= 2) { add('three sentences in a row of the same length', 'letter', sents[i]); break; }
      }
      // "I" opens plenty of human paragraphs; "My experience... My work..."
      // is the tell, so "I" counts only with the word after it.
      const firsts = body.map((l) => { const w = l.trim().toLowerCase().match(/^([a-z']+)(?:\s+([a-z']+))?/) || []; return w[1] === 'i' ? 'i ' + (w[2] || '') : (w[1] || ''); });
      for (let i = 0; i + 1 < firsts.length; i++) {
        if (firsts[i] && firsts[i] === firsts[i + 1] && body.length >= 3) { add('paragraphs that start the same way ("' + body[i].trim().split(/\s+/).slice(0, firsts[i].split(' ').length).join(' ') + '...")', 'letter', body[i + 1]); break; }
      }
      // A short closing line that only points back at what was said
      // ("That is what I bring.", "This is why it matters.").
      for (const l of body) {
        const last = _aipSentences(l).pop() || '';
        if (_aipWords(last) <= 8 && !/\d/.test(last) && /^(?:that|this|it|which|and that|so that)(?:'s|\s)/i.test(last)
          && /\b(?:is|was|matters|shows|says|counts|means|bring|offer|do)\b/i.test(last)) { add('a short closing line that only restates', 'letter', last); break; }
      }
    }
    return found;
  }

  function coverLetterRestatesCv(cvText, coverText, threshold) {
    const limit = typeof threshold === 'number' ? threshold : 0.4;
    const bullets = String(cvText || '').split('\n')
      .filter((l) => /^\s*[\u2022\-*]/.test(l) && l.trim().split(/\s+/).length > 6);
    const paras = String(coverText || '').split(/\n+/)
      .filter((l) => l.trim().split(/\s+/).length > 12);
    if (!bullets.length || !paras.length) return [];
    const found = [];
    for (const para of paras) {
      const A = _contentWords(para);
      if (A.size < 5) continue;
      let best = null, bestScore = 0;
      for (const bullet of bullets) {
        const B = _contentWords(bullet);
        if (!B.size) continue;
        let shared = 0;
        for (const w of A) if (B.has(w)) shared += 1;
        const score = shared / Math.min(A.size, B.size);
        if (score > bestScore) { bestScore = score; best = bullet.trim(); }
      }
      if (bestScore >= limit) {
        found.push({ paragraph: para.trim(), bullet: best, overlap: Math.round(bestScore * 100) });
      }
    }
    return found;
  }

  // ===================================================================
  // THE HEADER IS FIVE LINES AND NONE OF THEM REPEATS
  // -------------------------------------------------------------------
  // A real CV went out reading
  //
  //   Maxmilliam Okafor
  //   Grupo QuintoAndar
  //   Grupo QuintoAndar
  //   Dublin, IE (open to relocation) | +353 ... | Email: max@...
  //   Dublin, Ireland | +353 ... | Email: max@...
  //
  // The employer's name where the role belongs, twice, above two contact
  // lines. Several passes write into this block -- the model writes a
  // headline, the extension inserts one, the location pass rewrites the
  // contact line -- and each checked only the one line it cared about,
  // so no pass ever saw the block as a whole.
  //
  // This is that missing pass. It looks only at the header, only
  // removes, and leaves the first of anything it keeps.
  function tidyHeader(cvText, jdCompany) {
    const text = String(cvText || '');
    if (!text) return { text, removed: [] };
    const lines = text.split('\n');

    let nameAt = -1;
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].trim()) { nameAt = i; break; }
    }
    if (nameAt === -1) return { text, removed: [] };

    // The header runs to the first section heading or the first blank
    // line after real content, whichever comes first. Eight lines is a
    // ceiling, not a target: no CV header is longer than that.
    let end = nameAt + 1;
    while (end < lines.length && end < nameAt + 9) {
      const l = lines[end];
      if (!l.trim()) break;
      if (_ANY_HEAD.test(l)) break;
      end += 1;
    }
    const block = lines.slice(nameAt, end);
    if (block.length < 2) return { text, removed: [] };

    const norm = (x) => String(x || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const company = norm(jdCompany);
    const removed = [];
    const kept = [];
    const seen = new Set();
    // Among contact lines, the fullest one wins: the location pass adds
    // "(open to relocation)" to its copy, and dropping that copy would
    // undo a correction another pass deliberately made.
    // AN EMAIL ADDRESS, not "anything that looks contact-ish". A header
    // legitimately carries a phone-and-email line AND a separate links
    // line, and treating both as the same kind made the longer links
    // line evict the phone number. Only lines bearing an address compete
    // with each other, which is exactly the duplication seen live.
    const isContact = (l) => l.indexOf('@') !== -1;
    const contacts = block.filter(isContact);
    const bestContact = contacts.slice().sort((a, b) => b.length - a.length)[0];
    let contactKept = false;

    for (let i = 0; i < block.length; i += 1) {
      const line = block[i];
      const key = norm(line);
      if (i > 0 && key && seen.has(key)) { removed.push(line.trim()); continue; }
      // The employer's name is not part of the candidate's header.
      if (i > 0 && company && key === company) { removed.push(line.trim()); continue; }
      if (i > 0 && isContact(line)) {
        if (contactKept || line !== bestContact) { removed.push(line.trim()); continue; }
        contactKept = true;
      }
      seen.add(key);
      kept.push(line);
    }
    if (!removed.length) return { text, removed: [] };
    return { text: lines.slice(0, nameAt).concat(kept, lines.slice(end)).join('\n'), removed };
  }

  /**
   * THE TITLE IN THE HEADLINE IS NOT THE TITLE IN THE SUMMARY.
   *
   * A real scan of a delivered CV reported "The job title 'Customer
   * Support Coach' was not found in your resume". It was found: line two
   * of the text layer, literal selectable text, one clean hit. What the
   * scanner means is narrower. It compares the posting's title against
   * the titles it read out of the employment history, plus the summary,
   * and a line standing on its own under the name parses as part of the
   * name and contact block rather than as a position.
   *
   * So the title goes in the summary too, in the one form that does not
   * claim a job that was never held. Only when the history does NOT
   * already contain it: a candidate who has held the title is found
   * through the employment block, and writing "candidate" over a genuine
   * match sells it short.
   */
  function ensureTitleInSummary(cvText, jdTitle, jdCompany, jobText) {
    // The old closing line, in the new words, so a saved CV that has it
    // reads the same as a new one.
    const text = String(cvText || '').replace(
      /Interested in applying (?:this|my|these) (?:experience|skills?) to the (.+?) role(?:,\s*bringing \d+ years of relevant experience[^.]*)?\./gi,
      (m0, t) => 'Bringing this experience to the ' + t + ' role.');
    let title = normaliseJobTitle(jdTitle);
    // "Senior Product Designer - CRO, London, UK role": the place is not
    // part of the title.
    try {
      const CP = (typeof globalThis !== 'undefined' && globalThis.CvPolish)
        || (typeof require === 'function' ? require('./cv-polish.js') : null);
      if (CP && CP.cleanJobTitle && title) title = CP.cleanJobTitle(title) || title;
    } catch (e) { /* keep the title as it is */ }
    if (!text || !title) return { text, added: false };
    const _same = (a, b) => {
      const n = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      const A = n(a), B = n(b);
      return !!A && !!B && (A === B || A.indexOf(B) === 0 || B.indexOf(A) === 0);
    };
    if (_same(title, jdCompany)) return { text, added: false };

    const lines = text.split('\n');

    // The summary's extent.
    let head = -1;
    for (let i = 0; i < lines.length; i++) {
      if (SUMMARY_HEADER_RE.test(lines[i].trim())) { head = i; break; }
    }
    if (head === -1) return { text, added: false };
    let end = lines.length;
    for (let i = head + 1; i < lines.length; i++) {
      if (_ANY_HEAD.test(lines[i])) { end = i; break; }
    }
    let body = -1;
    for (let i = head + 1; i < end; i++) {
      if (lines[i].trim()) { body = i; break; }
    }
    if (body === -1) return { text, added: false };

    // A SENIORITY WORD IS NOT A DIFFERENT PROFESSION.
    //
    // Without this, a Data Analyst applying for Senior Data Analyst got
    // "Senior Data Analyst candidate with a background as a Software
    // Engineer" bolted onto a summary that already opened "Data Analyst
    // with five years in credit risk analytics" -- which is worse than
    // the red X it was clearing, and led on the least relevant of his
    // two real titles.
    const _LEVEL = /^(?:senior|sr\.?|junior|jr\.?|lead|principal|staff|associate|assistant|deputy|chief|head of|entry[- ]level|graduate|trainee|intern)\s+/i;
    const core = (s) => {
      let out = String(s || '').trim();
      for (let i = 0; i < 2 && _LEVEL.test(out); i++) out = out.replace(_LEVEL, '').trim();
      return out;
    };
    const body14 = lines.slice(head + 1, end).join(' ').toLowerCase();
    // Already said, in the summary itself, under this name or the same
    // title without its level word.
    // The level-stripped form is only usable as an "already said" test
    // while it still names a profession. core("Principal Engineer") is
    // "Engineer", which appears in most engineering summaries ever
    // written, and matching on it silenced this pass on nearly every
    // application. Two words or more, or the full title only.
    const coreTitle = core(title);
    const coreUsable = /\s/.test(coreTitle);
    // As whole words: "software engineering" is not "Software Engineer".
    const said = (w) => new RegExp('(?:^|[^a-z0-9])' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(body14);
    if (said(title) || (coreUsable && said(coreTitle))) {
      return { text, added: false };
    }

    // The held titles, read the way ensureHeadline reads them, and the
    // employers alongside them.
    //
    // A COMPANY NAME IS NOT A JOB TITLE, and a scrape hands one over
    // often enough that ensureHeadline already refuses it. Comparing
    // against jdCompany is not enough here: the caller does not always
    // have one, and a CV whose history names Meta is all the evidence
    // needed that "Meta" is not the role. Without this the summary
    // opened "Meta candidate with a background as a Software Engineer."
    let inExp = false;
    const held = [];
    const employers = [];
    for (const l of lines) {
      if (_EXP_HEAD.test(l)) { inExp = true; continue; }
      if (_ANY_HEAD.test(l)) { inExp = false; continue; }
      if (!inExp || !l.trim() || /^\s*[-•*]/.test(l)) continue;
      if (ROLE_DATE_RE.test(l) || /\b(?:19|20)\d{2}\b/.test(l)) {
        // "Meta January 2023 - Present", or "Meta | Engineer | 2023 -".
        for (const part of l.split('|')) {
          const name = part.replace(ROLE_DATE_RE, '')
            .replace(/\b(?:19|20)\d{2}\b.*$/, '')
            .replace(/[-–—,]+\s*$/, '').trim();
          if (name && name.split(/\s+/).length <= 5) employers.push(name);
        }
        continue;
      }
      if (_TITLE_WORD.test(l) && l.trim().split(/\s+/).length <= 7) {
        const clean = l.replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (clean && held.indexOf(clean) === -1) held.push(clean);
      }
    }
    // Held it, under this name or a longer one ("Software Engineer II"
    // answers a posting for "Software Engineer"). The history states it
    // with dates, which is stronger than anything the summary could say.
    // A title already held is still named: the owner wants the job title
    // in the summary, where an ATS looks for it below the header.
    if (employers.some((e) => _same(e, title))) return { text, added: false };
    if (!held.length) return { text, added: false };

    // AT THE END, NOT THE FRONT.
    //
    // A first version opened the summary with the title: "Customer
    // Support Coach candidate with a background as a Software
    // Engineer." Two passes downstream read the OPENING of a summary to
    // decide what profession it announces, and both were right to.
    // repairSummary took it for a claim to an unheld job and rebuilt the
    // paragraph around it, producing "Meta candidate with a background
    // as a Software Engineer" on a payroll application.
    // summaryNamesAnotherProfession went permanently silent, because
    // every summary now led with the target.
    //
    // A closing line leaves the opening saying what it said -- the real
    // profession, which is what those two passes need to see -- and
    // still puts the exact title in the summary.
    //
    // It claims nothing. Not the title, not a number of years, not a
    // level. "Applying that experience to X" is true of anyone who
    // pressed send.
    let last = body;
    for (let i = body; i < end; i++) if (lines[i].trim()) last = i;

    // NO NUMBER OF YEARS. "Bringing 9 years of relevant experience" can
    // read as overqualified, counts roles that are not relevant, and the
    // dates in the experience section already say it. The owner asked for
    // the plain line only.
    const sentence = 'Bringing this experience to the ' + title + ' role.';
    lines[last] = lines[last].replace(/\s+$/, '').replace(/([^.!?])$/, '$1.')
      + ' ' + sentence;
    return { text: lines.join('\n'), added: true, sentence };
  }

  // One title line restating another: the shorter is where the longer
  // starts, and is at least three words, so "Engineer" never swallows
  // "Engineering Manager, Payments".
  function _sharesTitlePrefix(x, y) {
    const A = String(x || '').trim().toLowerCase(), B = String(y || '').trim().toLowerCase();
    if (!A || !B) return false;
    const [short, long] = A.length <= B.length ? [A, B] : [B, A];
    return short.split(/\s+/).length >= 3 && long.indexOf(short) === 0
      && (long.length === short.length || /^[\s,(\-–|:]/.test(long.slice(short.length)));
  }

  function ensureHeadline(cvText, jdTitle, jdCompany) {
    const text = String(cvText || '');
    if (!text) return { text, added: false };
    const lines = text.split('\n');

    let nameAt = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim()) { nameAt = i; break; }
    }
    if (nameAt === -1) return { text, added: false };

    // The role lines, for both the containment test and the fallback.
    let inExp = false;
    const roleLines = [];
    for (const l of lines) {
      if (_EXP_HEAD.test(l)) { inExp = true; continue; }
      if (_ANY_HEAD.test(l)) { inExp = false; continue; }
      if (!inExp) continue;
      if (/^\s*[-•*]/.test(l) || !l.trim()) continue;
      roleLines.push(l.trim());
    }
    if (!roleLines.length) return { text, added: false };

    // Through the cleaner, not raw. This line prints under the name, so
    // a scraped page title arrived here as "GTM Strategy/Operations
    // Associate | Datadog Careers" and printed exactly that.
    // echoJobTitle already normalised its copy; this did not.
    const title = normaliseJobTitle(jdTitle);
    const blob = roleLines.join(' | ').toLowerCase();

    let headline = '';
    // THE LINE UNDER THE NAME IS THE ROLE BEING APPLIED FOR.
    //
    // This used to replace a posting title the history did not contain
    // with the closest held title, on the reasoning that a parser reads
    // the line as the job held NOW. The owner of this CV has decided
    // otherwise, twice and explicitly: the line is the target role. It
    // is positioning, it sits above an employment block that states
    // every real title with its dates, and the posting's own words in
    // the first line the screener reads is worth more than the
    // distinction.
    // A COMPANY NAME IS NOT A JOB TITLE.
    //
    // A real CV went out reading
    //
    //   Maxmilliam Okafor
    //   Grupo QuintoAndar
    //   Grupo QuintoAndar
    //
    // because the scrape of that posting produced the employer's name
    // where the role should be, and this accepted whatever it was given.
    // The first line a screener reads named their own company as the
    // candidate's job title, twice.
    //
    // Comparing against the company is the precise test, and it costs
    // nothing: a genuine title is never the employer's name. Falling
    // through picks the closest held title instead, which is what the
    // branch below already does when there is no posting title at all.
    const _sameAsCompany = (a, b) => {
      const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
      const A = norm(a), B = norm(b);
      return !!A && !!B && (A === B || A.indexOf(B) === 0 || B.indexOf(A) === 0);
    };
    const titleIsCompany = _sameAsCompany(title, jdCompany);
    if (titleIsCompany) {
      try {
        console.warn('[RecruiterAudit] The posting title scraped as the company name ('
          + title + '); using a held title for the headline instead.');
      } catch (e) { /* console is optional */ }
    }
    if (title && !titleIsCompany) {
      headline = title;
    } else if (title && !titleIsCompany && blob.indexOf(title.toLowerCase()) !== -1) {
      headline = title;
    } else {
      // ALL the held titles, then the one CLOSEST to the posting's
      // title. This used to take the first title on the page -- the
      // most recent role -- so a Business Analyst application went out
      // headlined "Software Engineer" while "Data Analyst" sat three
      // roles down sharing a word with the posting. The headline is
      // the one line a screener reads for relevance; among the titles
      // the history genuinely contains, the most relevant one leads.
      // No word overlap at all -> most recent, as before.
      const held = [];
      for (let i = 0; i < roleLines.length; i++) {
        const l = roleLines[i];
        if (ROLE_DATE_RE.test(l) || /\b(?:19|20)\d{2}\b/.test(l)) continue;
        if (_TITLE_WORD.test(l) && l.split(/\s+/).length <= 7) {
          // Without the employment-type parenthetical. The role line
          // still carries "(Contract, part-time)" at this point -- a
          // later pass moves it into the first bullet -- and a headline
          // reading "Data Analyst (Internship)" under the name sells
          // the job short in the one line that gets read first.
          const clean = l.replace(/\s*\([^)]*\)\s*$/, '').trim();
          if (clean && held.indexOf(clean) === -1) held.push(clean);
        }
      }
      if (held.length) {
        const want = (titleIsCompany ? '' : title)
          .toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
        let best = held[0], bestScore = 0;
        for (const h of held) {
          const hw = h.toLowerCase().split(/[^a-z0-9]+/);
          const score = want.filter((w) => hw.indexOf(w) !== -1).length;
          if (score > bestScore) { best = h; bestScore = score; }
        }
        headline = best;
      }
    }
    if (!headline) return { text, added: false };

    // TWO WRITERS, TWO SPELLINGS, TWO LINES.
    //
    // A live CV went out reading
    //
    //   Maxmilliam Okafor
    //   Manager, Payroll Operations - Sub Saharan
    //   Manager, Payroll Operations
    //
    // because the tailoring model writes the target title on the line
    // under the name (the prompt tells it to) AND the extension inserts
    // its own copy above it. The two cleaned the scraped title
    // differently, so neither recognised the other, and every check
    // here only ever looked at ONE line -- nameAt + 1 -- so the second
    // copy was never examined.
    //
    // The line after the headline is swept for a restatement of it: a
    // short title-ish line that is a prefix of the headline, or that
    // the headline is a prefix of. A contact line, a summary heading
    // and an unrelated title are all left exactly where they are.
    const _dropEcho = () => {
      const settled = (lines[nameAt + 1] || '').trim().toLowerCase();
      const after = (lines[nameAt + 2] || '').trim();
      if (!settled || !after) return;
      const a = after.toLowerCase();
      if (after.indexOf('|') !== -1 || after.indexOf('@') !== -1) return;   // contact line
      if (_ANY_HEAD.test(after)) return;                                    // a section heading
      // Long posting titles run past eight words; a restatement of the
      // line above is still one.
      if (after.split(/\s+/).length > 8
        && a !== settled && !_sharesTitlePrefix(a, settled)) return;
      // NOT ONLY AN ECHO THAT LOOKS LIKE A TITLE.
      //
      // This required the repeated line to contain a word like
      // "engineer" or "manager", so when the headline was a company name
      // the duplicate underneath it was never examined and both shipped.
      // An exact repeat of the line above is a duplicate whatever it
      // says; the title-word test still guards the looser prefix match
      // below, where a false positive would delete a real line.
      // A LONG SHARED PREFIX IS A RESTATEMENT TOO. "Customer Advocacy &
      // Customer Marketing Graduated Internship (12 months)" and the same
      // title without "(12 months)" shipped one above the other, because
      // "Internship" is not a title word. Three words matching from the
      // start is not a coincidence a real line survives by.
      const longPrefix = _sharesTitlePrefix(a, settled);
      if (a !== settled && !_TITLE_WORD.test(after) && !longPrefix) return;
      if (a === settled || settled.indexOf(a) === 0 || a.indexOf(settled) === 0) {
        lines.splice(nameAt + 2, 1);
      }
    };

    // Already there, in any form? Adding a second one would read as a
    // stutter directly under the name.
    const next = (lines[nameAt + 1] || '').trim();
    if (next && next.toLowerCase() === headline.toLowerCase()) {
      _dropEcho();
      return { text: lines.join('\n'), added: false };
    }
    // A DIRTY COPY OF THE SAME HEADLINE IS A HEADLINE, NOT A CONTACT
    // LINE. The model writes the raw scraped title ("... | Datadog
    // Careers"); the branch below rejects any line containing a pipe as
    // contact details, so the clean headline was INSERTED above the
    // dirty one and the CV carried both. Same role, so replace.
    // The same holds the other way round: the model's copy with the
    // posting's "(12 months)" trimmed off is the same role, not a second
    // line to keep underneath it.
    if (next && headline && (next.toLowerCase().indexOf(headline.toLowerCase()) === 0
      || (next.indexOf('|') === -1 && next.indexOf('@') === -1
        && next.split(/\s+/).length <= 12 && _sharesTitlePrefix(next, headline)))) {
      lines[nameAt + 1] = headline;
      _dropEcho();
      return { text: lines.join('\n'), added: false, replaced: true, headline, was: next };
    }
    // THE SLOT IS THE SLOT, TITLE WORD OR NOT. "Desktop Support" carries
    // no word like Engineer or Manager, so the branch below did not see
    // it as a headline and a second one went in above it: the CV read
    // "IT Support Specialist / Desktop Support" under the name. A short
    // line sitting between the name and the contact line is the line
    // under the name, whatever words it uses.
    const _afterNext = (lines[nameAt + 2] || '').trim();
    const _contactBelow = /@|\||\+?\d[\d\s()-]{7,}|linkedin\.com|https?:\/\//i.test(_afterNext);
    if (next && _contactBelow && !_TITLE_WORD.test(next) && next.indexOf('|') === -1 && next.indexOf('@') === -1
      && !/\d/.test(next) && !_ANY_HEAD.test(next) && next.split(/\s+/).length <= 8) {
      lines[nameAt + 1] = headline;
      return { text: lines.join('\n'), added: false, replaced: true, headline, was: next };
    }
    if (next && _TITLE_WORD.test(next) && next.indexOf('|') === -1
      && next.indexOf('@') === -1 && next.split(/\s+/).length <= 8) {
      // A HEADLINE THIS CODE DID NOT WRITE IS NOT AUTOMATICALLY TRUE.
      //
      // This returned here, unconditionally, on the reasoning that a
      // headline already existed so there was nothing to add. The check
      // above -- only ever a title the history contains -- was therefore
      // applied to headlines this function WROTE and to no others.
      //
      // The tailoring prompt tells the model to put the posting's title
      // on exactly this line ("TARGET TITLE LINE: the line immediately
      // after the candidate's name is the job title being applied for").
      // So the model writes it, this pass sees a headline and steps
      // aside, and the document goes out claiming a title the candidate
      // has never held -- "Business Operations Sr Analyst" above an
      // employment block whose top entry reads "Software Engineer,
      // Meta, January 2023 - Present". Verified on a real generated
      // file: "Director of Business Operations" survives this pass with
      // no warning.
      //
      // The prompt calls that positioning rather than a claim. A parser
      // cannot read intent. EVERY resume parser takes the line under the
      // name as the title held now, so the stored candidate record says
      // one thing and the employment history says another, and the
      // recruiter reading both sees a person misrepresenting their job.
      // On an ATS that merges candidates by email address, the stored
      // headline also changes on every application to the same employer.
      //
      // So the truthfulness rule applies to the line however it got
      // there. A held title stays. An unheld one is replaced by the real
      // most recent title, which is the same value this function would
      // have written into an empty slot.
      if (next.toLowerCase() === headline.toLowerCase()) return { text, added: false };
      // With a posting title in hand the line becomes that title; with
      // none, an existing line the history contains is left alone.
      if (!title && blob.indexOf(next.toLowerCase()) !== -1) return { text, added: false };
      lines[nameAt + 1] = headline;
      _dropEcho();
      return { text: lines.join('\n'), added: false, replaced: true,
        headline, was: next };
    }

    lines.splice(nameAt + 1, 0, headline);
    _dropEcho();
    return { text: lines.join('\n'), added: true, headline };
  }

  // ===================================================================
  // THE HEADER SAYS WHERE YOU LIVE, NOT WHERE THE JOB IS
  // -------------------------------------------------------------------
  // A CV generated for a Sao Paulo posting went out reading
  //
  //   Sao Paulo, BR  |  +353 087 426 1508  |  maxokafordev@gmail.com
  //
  // A Brazilian address and an Irish phone number, on one line. The
  // location is rewritten to the POSTING's location on the theory that
  // it matches what the recruiter is filtering for. It does, and that
  // is the problem: it wins the filter by asserting a fact that is not
  // true, and the contradiction is visible in the next eight characters
  // of the same line, on a document sitting beside a LinkedIn profile
  // that says Dublin.
  //
  // Two things follow and both are worse than not matching the filter.
  // A screening question about work authorisation is now answered
  // against a country the candidate does not live in. And a recruiter
  // who notices reads it as a false statement on an application rather
  // than as aggressive targeting, which ends that application and any
  // future one at the same employer.
  //
  // Relocation is a real and sayable thing. "Dublin, Ireland  |
  // Relocating to London, United Kingdom" claims nothing untrue, keeps
  // the candidate in the running for a role elsewhere, and reads as a
  // plan rather than a residence. So the real location goes back on the
  // page, and the move is stated in words beside it.
  //
  // Only ever the profile's own value. With no profile location to put
  // back this does nothing at all, because guessing is what produced
  // the problem.
  const _CONTACT_LINE = /[|·•]/;
  // THE MOVE IN A FEW WORDS (Max, 29 Dec 2026): "Relocating to North
  // Rhine-Westphalia, Germany (EU citizen)" took half the contact line. The
  // city and country while they are short, then the country's short name,
  // then the country alone. The right to work is the letter's to say.
  function shortMove(city, country) {
    const full = [city, country].filter(Boolean).join(', ');
    if (full.length <= 23 || !country) return full;
    const abbr = { 'united kingdom': 'UK', 'united states': 'US', 'united arab emirates': 'UAE' }[String(country).toLowerCase()];
    if (abbr && city && (city + ', ' + abbr).length <= 23) return city + ', ' + abbr;
    return /^(?:united|netherlands)/i.test(country) ? 'the ' + (abbr || country) : country;
  }
  function ensureTruthfulLocation(cvText, profileLocation, jobLocation, citizenship, opts = {}) {
    const text = String(cvText || '');
    const real = String(profileLocation || '').replace(/\s+/g, ' ').trim();
    if (!text || !real) return { text, changed: false };

    const lines = text.split('\n');
    // The contact line: the first line with a pipe, an email or a phone,
    // inside the first handful of lines.
    let at = -1;
    for (let i = 0; i < Math.min(lines.length, 8); i++) {
      const l = lines[i];
      if (!l.trim()) continue;
      if (_CONTACT_LINE.test(l) && (/@/.test(l) || /\+?\d[\d\s().-]{6,}/.test(l))) { at = i; break; }
    }
    if (at === -1) return { text, changed: false };

    const before = lines[at].split(/\s*[|·•]\s*/).map((p) => p.trim()).filter(Boolean);
    // A relocation segment from an earlier run is recomposed below, never
    // kept, so a note written for last week's posting cannot survive
    // into this one.
    const RELOC_SEG = /^(relocating\b|open to relocat|willing to relocat)/i;
    const parts = before.filter((p) => !RELOC_SEG.test(p));
    if (!parts.length) return { text, changed: false };

    // The location segment is the one that is not an email, a phone or a
    // URL. Conventionally the first, but not assumed to be.
    let seg = -1;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (/@/.test(p) || /https?:|www\.|\.com|\.io|\.dev|\.app/i.test(p)) continue;
      if (/\+?\d[\d\s().-]{6,}/.test(p)) continue;
      if (!/[A-Za-z]/.test(p)) continue;
      seg = i; break;
    }
    // NO PLACE AT ALL (2K Sr. Data Analyst, 17 Dec 2026): the header came
    // back as phone | email | links only. An ATS (Jobscan: "We did not find
    // an address") then cannot place you, so your own city goes first and
    // the rest of this check runs on that line.
    if (seg === -1) {
      if (opts && opts._added) return { text, changed: false };
      const sep = (/\s*\|\s*/.exec(lines[at]) || ['  |  '])[0];
      lines[at] = real + sep + lines[at].trim();
      const again = ensureTruthfulLocation(lines.join('\n'), profileLocation, jobLocation, citizenship, Object.assign({}, opts, { _added: true }));
      return Object.assign({}, again, { changed: true });
    }

    const shown = parts[seg];
    // A CORRECT CITY IS NOT THE END OF THE JOB.
    //
    // This returned here whenever the header already named the right
    // city, which meant the relocation note could only ever appear on a
    // run that was fixing a WRONG header. On a CV that already said
    // "Dublin, Ireland" -- every run after the first -- a posting in
    // Berlin got no note at all. The whole line is composed below and
    // compared against what is there, so the only early exit is "what
    // is there is already exactly right".
    const city = (s) => String(s).split(',')[0].trim().toLowerCase();

    // ── WHEN A RELOCATION NOTE IS WORTH SAYING ───────────────────────
    //
    // It was appended whenever the posting's city differed from the
    // candidate's, which fired on two cases where it says nothing and
    // costs a line of the six seconds a header gets:
    //
    //   REMOTE. "Remote", "Remote (EMEA)", "Anywhere" -- there is
    //   nothing to relocate to, and offering to move for a remote job
    //   reads as not having understood the posting.
    //
    //   THE SAME COUNTRY. Dublin to Cork is a commute or a move nobody
    //   needs reassuring about, and no filter is screening it out.
    //
    // Reported exactly that way: fine for remote and Irish roles, but
    // not something that was asked for. It earns its place only on a
    // posting in ANOTHER COUNTRY, where a recruiter's first question
    // about a foreign address is whether the candidate would actually
    // move, and where staying silent invites the assumption that they
    // would not.
    const job = String(jobLocation || '').replace(/\s+/g, ' ').trim();
    const REMOTE = /\b(remote|anywhere|work from home|wfh|distributed|virtual)\b/i;
    const ISO = { ie: 'ireland', gb: 'united kingdom', uk: 'united kingdom', england: 'united kingdom',
      scotland: 'united kingdom', wales: 'united kingdom', 'northern ireland': 'united kingdom',
      us: 'united states', usa: 'united states', de: 'germany', fr: 'france',
      nl: 'netherlands', es: 'spain', it: 'italy', pt: 'portugal', br: 'brazil',
      ca: 'canada', au: 'australia', in: 'india', sg: 'singapore', ch: 'switzerland',
      be: 'belgium', at: 'austria', se: 'sweden', dk: 'denmark', fi: 'finland', no: 'norway',
      pl: 'poland', lu: 'luxembourg', cz: 'czechia',
      // "Budapest, HU" printed "Relocating to Budapest, Hu" (ABBYY, 6 Dec).
      hu: 'hungary', ro: 'romania', gr: 'greece', bg: 'bulgaria', hr: 'croatia', sk: 'slovakia',
      si: 'slovenia', ee: 'estonia', lv: 'latvia', lt: 'lithuania', cy: 'cyprus', mt: 'malta',
      is: 'iceland', rs: 'serbia', ua: 'ukraine', tr: 'turkey', ae: 'united arab emirates',
      il: 'israel', jp: 'japan', cn: 'china', hk: 'hong kong', nz: 'new zealand', za: 'south africa', mx: 'mexico' };
    // Workday writes three-letter codes: "Cork, IRL - 3300 Cork Airport
    // Business Pk (C210)" (McKesson, 13 Dec 2026) printed "Relocating to
    // Cork, Irl - 3300 Cork Airport Business Pk" on an Irish job.
    Object.assign(ISO, { irl: 'ireland', gbr: 'united kingdom', usa: 'united states', deu: 'germany',
      fra: 'france', nld: 'netherlands', esp: 'spain', ita: 'italy', prt: 'portugal', bel: 'belgium',
      aut: 'austria', swe: 'sweden', dnk: 'denmark', fin: 'finland', nor: 'norway', pol: 'poland',
      che: 'switzerland', lux: 'luxembourg', can: 'canada', aus: 'australia', ind: 'india',
      sgp: 'singapore', cze: 'czechia', hun: 'hungary', rou: 'romania', grc: 'greece', isr: 'israel',
      jpn: 'japan', mex: 'mexico', bra: 'brazil', nzl: 'new zealand', zaf: 'south africa' });
    const norm = (c) => ISO[c] || c;
    const COUNTRY_NAMES = new Set(Object.values(ISO).concat(['ireland', 'united kingdom', 'united states', 'germany', 'france',
      'netherlands', 'spain', 'italy', 'portugal', 'belgium', 'austria', 'sweden', 'denmark', 'finland', 'norway', 'poland',
      'switzerland', 'luxembourg', 'canada', 'australia', 'india', 'singapore', 'czechia', 'czech republic', 'greece', 'hungary', 'romania']));
    const titleCase = (t) => String(t).toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    // WHERE A POSTING IS, AS CITY AND COUNTRY.
    //
    // Sites write it many ways: "Berlin, Germany (Hybrid)", "Hybrid -
    // London, England, United Kingdom; Manchester", and Workday's "UK -
    // London" with the country first. That last one was read from its
    // end ("IN" taken for India) and printed as it came: "Relocating to
    // Uk - London, IN". A leading country code or name before a dash is
    // now the country, and the city follows it.
    const placeOf = (v) => {
      let first = String(v).split(/\s*(?:;|\/|\bor\b)\s*/i)[0].replace(/\([^)]*\)/g, ' ')
        .replace(/^\s*(hybrid|on[- ]?site|onsite|in[- ]office|office|remote)\s*[-–:,]?\s*/i, '').replace(/\s+/g, ' ').trim();
      const lead = /^([A-Za-z][A-Za-z .]{1,30}?)\s+[-–]\s+(.+)$/.exec(first);
      if (lead) {
        const c = lead[1].trim().toLowerCase().replace(/\./g, '');
        if (ISO[c] || COUNTRY_NAMES.has(c)) {
          const city = lead[2].split(',')[0].trim();
          return { city: /^[a-z\s-]+$|^[A-Z\s-]+$/.test(city) ? titleCase(city) : city, country: norm(c) };
        }
      }
      let bits = first.split(',').map((x) => x.trim()).filter(Boolean);
      // "Cork, IRL - 3300 Cork Airport Business Pk": after the country
      // comes the office's street address, which is not a place to move to.
      const addr = bits.findIndex((x, i) => i > 0 && /^([A-Za-z][A-Za-z .]{1,30}?)\s+[-–]\s+/.test(x)
        && (() => { const c = x.split(/\s+[-–]\s+/)[0].trim().toLowerCase().replace(/\./g, ''); return !!(ISO[c] || COUNTRY_NAMES.has(c)); })());
      if (addr > 0) bits = bits.slice(0, addr).concat([bits[addr].split(/\s+[-–]\s+/)[0].trim()]);
      const country = bits.length > 1 ? norm(bits[bits.length - 1].toLowerCase()) : '';
      // "HQ - London", "Head Office - London": the office is not the city.
      let city = bits[0] || '';
      const office = /^(hq|head ?office|headquarters|main office|office|campus|site|location|base)\s+[-–]\s+(.+)$/i.exec(city);
      if (office) city = office[2].trim();
      return { city, country };
    };
    // "Berlin, Germany (Hybrid)" is in Germany, not "germany (hybrid)".
    const countryOf = (v) => placeOf(v).country;
    // Where an EU citizenship is an actual right to work. The UK is
    // deliberately absent.
    const _IN_EU = new Set(['ireland', 'germany', 'france', 'netherlands', 'spain',
      'italy', 'portugal', 'belgium', 'austria', 'sweden', 'denmark', 'finland',
      'poland', 'czechia', 'czech republic', 'greece', 'hungary', 'romania',
      'bulgaria', 'croatia', 'slovakia', 'slovenia', 'estonia', 'latvia',
      'lithuania', 'luxembourg', 'malta', 'cyprus']);
    const realCountry = norm(countryOf(real));
    // SEVERAL CITIES TO CHOOSE FROM (Jump Trading, 19 Dec 2026): "Mumbai,
    // Hong Kong or London" was cut at "or" and "Mumbai, Hong Kong" read as
    // a city and its country, so the header said "Relocating to Mumbai,
    // Hong Kong". Each place the posting offers is now read on its own;
    // one in the candidate's own country means no move at all, otherwise
    // the line names one real place: in the EU first, then the UK, then
    // the first the posting gives.
    const CITY_COUNTRY = { london: 'united kingdom', manchester: 'united kingdom', edinburgh: 'united kingdom',
      belfast: 'united kingdom', glasgow: 'united kingdom', cambridge: 'united kingdom', oxford: 'united kingdom',
      dublin: 'ireland', cork: 'ireland', galway: 'ireland', limerick: 'ireland',
      mumbai: 'india', bangalore: 'india', bengaluru: 'india', pune: 'india', hyderabad: 'india', chennai: 'india',
      delhi: 'india', 'new delhi': 'india', gurgaon: 'india', gurugram: 'india', noida: 'india',
      'hong kong': 'hong kong', singapore: 'singapore', tokyo: 'japan', shanghai: 'china', beijing: 'china', sydney: 'australia',
      melbourne: 'australia', toronto: 'canada', vancouver: 'canada', montreal: 'canada',
      'new york': 'united states', 'new york city': 'united states', chicago: 'united states', 'san francisco': 'united states',
      austin: 'united states', boston: 'united states', seattle: 'united states', 'los angeles': 'united states', miami: 'united states',
      amsterdam: 'netherlands', rotterdam: 'netherlands', berlin: 'germany', munich: 'germany', frankfurt: 'germany', hamburg: 'germany',
      paris: 'france', madrid: 'spain', barcelona: 'spain', lisbon: 'portugal', milan: 'italy', rome: 'italy',
      zurich: 'switzerland', geneva: 'switzerland', stockholm: 'sweden', copenhagen: 'denmark', oslo: 'norway', helsinki: 'finland',
      warsaw: 'poland', krakow: 'poland', prague: 'czechia', budapest: 'hungary', bucharest: 'romania', sofia: 'bulgaria',
      brussels: 'belgium', vienna: 'austria', athens: 'greece', 'tel aviv': 'israel', dubai: 'united arab emirates' };
    const CITY_STATES = new Set(['hong kong', 'singapore', 'luxembourg', 'monaco']);
    const countryForCity = (c) => {
      const k = String(c || '').toLowerCase().trim();
      if (CITY_COUNTRY[k]) return CITY_COUNTRY[k];
      try {
        const DB = typeof globalThis !== 'undefined' ? globalThis.ATSLocationDB : null;
        const hit = DB && DB.findCity && DB.findCity(c);
        if (hit && hit.countryCode) return ISO[String(hit.countryCode).toLowerCase()] || '';
      } catch (e) {}
      return '';
    };
    const optionsOf = (v) => {
      const raw = String(v || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const segs = raw.split(/\s*(?:;|\/|\bor\b)\s*/i).map((x) => x.trim()).filter(Boolean);
      const fill = (o) => ({ city: o.city, country: o.country || countryForCity(o.city) });
      // "Munich, Dublin", "Dublin, Ireland, Munich, Germany" (Personio, 26 Dec
      // 2026, live): two cities the commas list, not a city and its country.
      // The header of someone in Dublin said "Relocating to Munich, Dublin".
      if (segs.length < 2) {
        const bits = raw.split(/\s*[,|\u2022\u00b7&]\s*|\s+and\s+/i).map((x) => x.trim()).filter(Boolean);
        const known = bits.filter((b) => CITY_COUNTRY[b.toLowerCase()] && !CITY_STATES.has(b.toLowerCase()));
        if (new Set(known.map((b) => b.toLowerCase())).size < 2) return [placeOf(raw)];
        const out = [];
        for (const b of bits) {
          const k = b.toLowerCase().replace(/\./g, '');
          if (CITY_COUNTRY[k]) out.push({ city: b, country: '' });
          else if (out.length && (ISO[k] || COUNTRY_NAMES.has(k))) out[out.length - 1].country = norm(k);
        }
        return out.map(fill);
      }
      // "A, B or C": when the last option is one bare place, the commas
      // before it separate places too; a country after a city stays its
      // country ("London, UK or Dublin").
      if (!segs[segs.length - 1].includes(',')) {
        const out = [];
        for (const sg of segs) {
          for (const piece of sg.split(',').map((x) => x.trim()).filter(Boolean)) {
            const k = piece.toLowerCase().replace(/\./g, '');
            const isCountry = !!(ISO[k] || COUNTRY_NAMES.has(k)) && !CITY_STATES.has(norm(k));
            if (isCountry && out.length && !out[out.length - 1].country) { out[out.length - 1].country = norm(k); continue; }
            out.push(placeOf(piece));
          }
        }
        return out.map(fill);
      }
      return segs.map((sg) => fill(placeOf(sg)));
    };
    const offered = optionsOf(job);
    let jobPlace = offered[0] || { city: '', country: '' };
    let homeOffered = false;
    if (offered.length > 1) {
      const EU_PICK = new Set(['ireland', 'germany', 'france', 'netherlands', 'spain', 'italy', 'portugal', 'belgium',
        'austria', 'sweden', 'denmark', 'finland', 'poland', 'czechia', 'greece', 'hungary', 'romania', 'bulgaria',
        'croatia', 'slovakia', 'slovenia', 'estonia', 'latvia', 'lithuania', 'luxembourg', 'malta', 'cyprus']);
      homeOffered = !!realCountry && offered.some((o) => o.country === realCountry);
      jobPlace = offered.find((o) => EU_PICK.has(o.country)) || offered.find((o) => o.country === 'united kingdom')
        || offered.find((o) => o.country) || jobPlace;
    }
    const jobCountry = norm(jobPlace.country || '');
    // Abroad only when BOTH countries are known and they differ. An
    // unknown country is not evidence of anything, so it says nothing.
    const abroad = !!job && !REMOTE.test(job) && !homeOffered
      && !!jobCountry && !!realCountry && jobCountry !== realCountry;

    // A REGION IS A PLACE TOO.
    //
    // "Europe", "EMEA" and "EU" name no country, so the test above said
    // nothing and the header stayed silent -- on exactly the postings
    // where a recruiter is choosing between candidates in several
    // countries and wants to know who can start without a visa.
    const REGION = /\b(europe|european|emea|eu[- ]wide|benelux|nordics|dach)\b/i;
    const regional = !!job && !REMOTE.test(job) && !jobCountry && REGION.test(job);

    // THE ADVANTAGE IS ONLY CLAIMED WHEN THE PROFILE STATES IT.
    //
    // "EU citizen" answers the question a European posting actually has
    // -- can this person work here, and what does it cost us -- and it
    // is worth more than a willingness to move. It is also a legal
    // status, so it is never inferred from living in an EU country:
    // residence is not citizenship, and a wrong claim here is a false
    // statement on an application rather than an overreach.
    const EU_CITIZEN = /\b(eu|european union)\s+citizen(ship)?\b/i;
    const euCitizen = EU_CITIZEN.test(String(citizenship || ''));

    // ── SAY WHERE, NOT "OPEN TO" ──────────────────────────────────────
    //
    // "(open to relocation)" read as a hedge: open to it is not doing it,
    // and it sat inside the city, so the one line a recruiter reads first
    // said two things at once. The header now states where the candidate
    // lives, then, as its own segment, where they are going:
    //
    //   Dublin, Ireland  |  Relocating to London, United Kingdom  |  ...
    //
    // Only when the profile has not said no, and a date only when the
    // profile gives one -- a start date is a commitment, never invented.
    const willing = opts.willingToRelocate !== false
      && !/^(no|false|n)$/i.test(String(opts.willingToRelocate || '').trim());
    let reloc = '';
    if ((abroad || regional) && willing) {
      const REGION_NAME = { europe: 'Europe', european: 'Europe', 'eu-wide': 'Europe',
        'eu wide': 'Europe', emea: 'EMEA', benelux: 'the Benelux', nordics: 'the Nordics', dach: 'DACH' };
      let where;
      if (regional) {
        where = 'within ' + (REGION_NAME[(job.match(REGION) || [''])[0].toLowerCase()] || 'Europe');
      } else {
        // The first place the posting names, as city and country. "Hybrid
        // - London, England, United Kingdom; Manchester" and "UK - London"
        // both become "London, United Kingdom".
        const pl = jobPlace;
        // A city-state is named once: "Singapore", never "Singapore, Singapore".
        const plCountry = pl.country && pl.country !== String(pl.city || '').toLowerCase() ? titleCase(pl.country) : '';
        where = 'to ' + shortMove(pl.city, plCountry);
      }
      const date = String(opts.relocationDate || '').trim();
      reloc = 'Relocating ' + where + (date ? ' from ' + date : '');
    }

    const next = parts.slice();
    next[seg] = real;
    if (reloc) next.splice(seg + 1, 0, reloc);
    const want = reloc ? real + '  |  ' + reloc : real;
    const was = [shown, ...before.filter((p) => RELOC_SEG.test(p))].join('  |  ');
    if (next.join('  |  ') === before.join('  |  ')) return { text, changed: false };
    lines[at] = next.join('  |  ');
    return {
      text: lines.join('\n'), changed: true, was, now: want,
      // A header that named the wrong city is a correction; one that
      // named the right city and gained a relocation note is not, and
      // the report should not accuse the document of the first when it
      // did the second.
      corrected: city(shown) !== city(real),
    };
  }

  // ===================================================================
  // A COMPANY LINE IS THE COMPANY, ON ITS OWN
  // -------------------------------------------------------------------
  // A generated CV opened its experience section with:
  //
  //   Meta, Software Engineer
  //   January 2023 - Present
  //
  // One bold line carrying both. Measured on two real parsers, this is
  // the most expensive line in the document.
  //
  // OpenResume returned Company "Meta, Software Engineer" and Job Title
  // "Meta, Software Engineer" -- the SAME string in both fields. Its
  // company feature is "is bolded or doesn't match job title & date" and
  // its title feature is "contains a job title keyword". A line that is
  // bolded AND contains "Engineer" wins both, so one field is always
  // wrong and an employer search for "Meta" matches neither.
  //
  // Workday was worse, because Workday asks the human to fix it: the
  // live "Apply with Resume" form came back with Job Title "Meta,
  // Software Engineer" and Company EMPTY -- and Company is a REQUIRED
  // field. Every application meant retyping four employers by hand.
  //
  // The generator already renders company, then title, then date on
  // separate lines. This is the guarantee for text that arrives with
  // them already merged, which is what the tailoring model emits when
  // left to itself.
  //
  // Splitting only happens on real evidence: a single comma, a right
  // side that reads as a job title, and a left side short enough to be a
  // company. "Booz Allen Hamilton" has no comma and is untouched;
  // "Meta, Software Engineer" splits; "Johnson & Johnson, Senior
  // Engineer" splits at the last comma, keeping the employer whole.
  const _TITLE_WORD = new RegExp('\\b(?:engineer|developer|analyst|manager|director'
    + '|architect|scientist|consultant|specialist|administrator|designer|lead'
    + '|officer|associate|assistant|coordinator|supervisor|technician|advisor'
    + '|strategist|researcher|programmer|intern|president|head|chief|partner'
    + '|controller|accountant|nurse|teacher|editor|writer|recruiter|planner)\\b', 'i');

  function splitCompanyAndTitle(cvText) {
    const text = String(cvText || '');
    if (!text) return { text, split: 0 };
    const lines = text.split('\n');

    let inExp = false, split = 0;
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (_EXP_HEAD.test(raw)) { inExp = true; out.push(raw); continue; }
      if (_ANY_HEAD.test(raw)) { inExp = false; out.push(raw); continue; }
      const l = raw.trim();
      if (!inExp || !l || /^\s*[-•*]/.test(l)) { out.push(raw); continue; }

      // A role line already carrying its own date is a different shape
      // and is handled elsewhere. Only the bare "A, B" line is in scope.
      if (ROLE_DATE_RE.test(l) || /\b(?:19|20)\d{2}\b/.test(l)
        || l.indexOf('\t') !== -1) { out.push(raw); continue; }
      if ((l.match(/,/g) || []).length !== 1) { out.push(raw); continue; }

      const cut = l.lastIndexOf(',');
      const left = l.slice(0, cut).trim();
      const right = l.slice(cut + 1).trim();
      // The right side must read as a title, the left as an employer.
      // Without both, leave it alone -- a wrongly split line invents an
      // employer, which is worse than the merge it was fixing.
      const ok = left.length >= 2 && left.split(/\s+/).length <= 6
        && right.length >= 3 && right.split(/\s+/).length <= 6
        && _TITLE_WORD.test(right) && !_TITLE_WORD.test(left);
      if (!ok) { out.push(raw); continue; }

      out.push(left);
      out.push(right);
      split++;
    }
    return { text: out.join('\n'), split };
  }

  // ===================================================================
  // ONE PAGE
  // -------------------------------------------------------------------
  // A recruiter working through a stack decides whether to read a CV
  // before they decide what it says, and a second page is where a lot of
  // that decision gets made. The generator already squeezes spacing and
  // the type scale to fit, but typography has a floor: four roles at the
  // per-role caps is twenty bullets, and twenty bullets of real length do
  // not fit on a page at any size worth reading.
  //
  // So the last of the fitting is done here, where relevance to the
  // posting is known and the generator's is not. It runs AFTER
  // orderBulletsByRelevance, so the tail of each
  // role is already its least relevant material.
  //
  // What it will not do:
  //
  //   * touch a bullet holding the CV's only mention of a posting
  //     keyword -- the same guard the per-role cap uses, for the same
  //     reason. A missed keyword costs more than a second page.
  //   * take a role below two bullets. A role reduced to one line reads
  //     as filler and invites the question of why it is there at all.
  //   * touch anything outside the experience section. Education,
  //     skills and projects are not padding.
  //   * trim past the point of fitting. It stops the moment the budget
  //     is met, so a CV that is one line over loses one line.
  //
  // If it cannot fit within those rules, it stops and the CV runs to two
  // pages, which is the honest outcome for a CV with more on it than a
  // page holds.
  //
  // WHO DECIDES WHETHER IT FITS.
  //
  // The generator, and only the generator. It measures the XML it
  // actually emitted, after choosing a density, so it is the one place
  // that knows. This module carried its own line-count heuristic for a
  // first version and the two disagreed badly: on a CV the generator
  // would have fitted at full size, the heuristic cut 22 bullets down to
  // 8 and still reported that it did not fit. Two estimators for one
  // question is one too many.
  //
  // The fallback exists only for callers that load this module without
  // the generator, and is deliberately generous: given no way to
  // measure, doing nothing is the right answer.
  const _MIN_ROLE_BULLETS = 2;

  function _fits(cvText) {
    const G = (typeof window !== 'undefined' && window.DocxGenerator)
      || (typeof global !== 'undefined' && global.DocxGenerator);
    // TWO PAGES AT FULL SIZE. The text is no longer shrunk to make one page
    // (docx-generator.js), so a bullet is only spent when the CV would run
    // past a second page; a CV with real experience on it keeps it.
    if (G && typeof G.measureCv === 'function') {
      try { const m = G.measureCv(cvText); return !!m.fitsOnePage || !m.pageHeightTwips || m.heightTwips <= m.pageHeightTwips * 2; } catch (e) { return true; }
    }
    return true;
  }

  // ---- the cheaper levers, spent before a bullet is --------------------
  //
  // A bullet from a real job was the ONLY thing this could spend, so a CV
  // with more on it than a page holds paid for the page entirely out of
  // its employment history: four roles, every one cut to the floor of
  // two. The user's own words -- "why did you limit my professional
  // experience roles bullets to 2 each, I never asked for that".
  //
  // Two lines are worth less than a bullet at Meta. Group labels are a
  // reading aid, and a third personal project sits under four roles of
  // real work. Both go first.

  // Labelled skill groups back to one comma list. Saves two or three
  // lines and loses no term.
  function _flattenSkillGroups(lines) {
    const at = lines.findIndex((l) => _SKILL_HEAD.test(l.trim()));
    if (at === -1) return false;
    let end = at + 1;
    const body = [];
    for (; end < lines.length; end++) {
      const t = lines[end].trim();
      if (!t) { if (body.length) break; continue; }
      if (/^[A-Z][A-Z &/]{3,}\s*:?\s*$/.test(t)) break;
      body.push(t);
    }
    if (body.length < 2 || !body.every((l) => /^[A-Z][A-Za-z &/]{1,28}:\s*\S/.test(l))) return false;
    const flat = body.map((l) => l.replace(/^[A-Z][A-Za-z &/]{1,28}:\s*/, '')).join(', ');
    lines.splice(at + 1, end - (at + 1), flat);
    return true;
  }

  // The last project, whole. Never below two: a projects section with one
  // entry reads as an afterthought, and the section is there to show
  // range.
  const _MIN_PROJECTS = 2;
  function _dropLastProject(lines) {
    const at = lines.findIndex((l) => /^\s*(SELECTED PROJECTS|PROJECTS)\s*:?\s*$/i.test(l));
    if (at === -1) return false;
    let end = at + 1;
    for (; end < lines.length; end++) {
      if (_ANY_HEAD.test(lines[end]) && !/^\s*(SELECTED PROJECTS|PROJECTS)\s*:?\s*$/i.test(lines[end])) break;
    }
    // A project starts on a line that is neither a bullet nor a link.
    const starts = [];
    for (let i = at + 1; i < end; i++) {
      const t = lines[i].trim();
      if (!t || /^[-•*]/.test(t) || /https?:\/\/|\b\w+\.[a-z]{2,}\//i.test(t)) continue;
      if (starts.length && i === starts[starts.length - 1] + 1) continue;  // its tech-stack line
      starts.push(i);
    }
    if (starts.length <= _MIN_PROJECTS) return false;
    const from = starts[starts.length - 1];
    let to = end;
    while (to > from && !lines[to - 1].trim()) to--;     // keep the blank line
    lines.splice(from, to - from);
    return true;
  }

  function fitToOnePage(cvText, jobKeywords) {
    const text = String(cvText || '');
    if (!text || _fits(text)) return { text, trimmed: 0, fits: true };

    const kws = _flatKeywords(jobKeywords)
      .map((k) => String(k || '').trim().toLowerCase())
      .filter((k) => k.length > 2);
    const isBullet = (l) => /^\s*[-•*]\s*\S/.test(l);

    let lines = text.split('\n');
    const counts = Object.create(null);
    for (const l of lines) {
      if (!isBullet(l)) continue;
      const low = l.toLowerCase();
      for (const k of kws) if (low.includes(k)) counts[k] = (counts[k] || 0) + 1;
    }
    const isSoleCarrier = (b) => {
      const low = b.toLowerCase();
      for (const k of kws) if (counts[k] === 1 && low.includes(k)) return true;
      return false;
    };

    let trimmed = 0, flattened = false, projectsDropped = 0;

    // Cheapest first: the group labels, then projects down to two.
    if (!_fits(lines.join('\n')) && _flattenSkillGroups(lines)) flattened = true;
    for (let g = 0; g < 6; g++) {
      if (_fits(lines.join('\n'))) break;
      if (!_dropLastProject(lines)) break;
      projectsDropped++;
    }

    // Each pass removes at most one bullet, from the last bullet of the
    // LAST role that can still spare one -- oldest work, least relevant
    // bullet, which is the cheapest line on the page.
    for (let guard = 0; guard < 40; guard++) {
      if (_fits(lines.join('\n'))) break;

      // Map the experience section's bullet runs.
      const runs = [];
      let inExp = false;
      for (let i = 0; i < lines.length; i++) {
        if (_EXP_HEAD.test(lines[i])) { inExp = true; continue; }
        if (_ANY_HEAD.test(lines[i])) { inExp = false; continue; }
        if (!inExp || !isBullet(lines[i])) continue;
        let j = i;
        while (j < lines.length && isBullet(lines[j])) j++;
        runs.push({ start: i, end: j });
        i = j - 1;
      }

      // Take from the role with the MOST bullets, oldest first on a tie.
      //
      // Working strictly oldest-first instead left the newest role at six
      // bullets and stripped the second-newest to the floor of two, which
      // reads as though the second job barely happened. Taking from the
      // longest run levels the page: every role keeps enough to be a real
      // entry, and the last bullet of a six-bullet role is a cheaper loss
      // than the third of a three-bullet one. Ties go to the older role,
      // so attention still ends up front-loaded.
      let cut = -1, bestLen = _MIN_ROLE_BULLETS;
      for (let r = runs.length - 1; r >= 0; r--) {
        const { start, end } = runs[r];
        const len = end - start;
        if (len <= bestLen) continue;
        for (let k = end - 1; k >= start + _MIN_ROLE_BULLETS; k--) {
          if (!isSoleCarrier(lines[k])) { cut = k; bestLen = len; break; }
        }
      }
      if (cut === -1) break;      // nothing left that may honestly go
      lines.splice(cut, 1);
      trimmed++;
    }

    const out = lines.join('\n');
    const fits = _fits(out);

    // IF IT DID NOT WORK, PUT IT BACK.
    //
    // The CV that prompted this was 139% of a page. Every role was cut to
    // the floor, the projects and the labels went, and it was still 1.3
    // pages -- so the entire employment history was mutilated to buy
    // nothing at all. A two-page CV with whole roles is strictly better
    // than a 1.3-page CV with gutted ones, and the caller gets a warning
    // naming what would actually have to go.
    if (!fits) return { text, trimmed: 0, fits: false, reverted: true };

    return { text: out, trimmed, fits, flattened, projectsDropped };
  }

  // ===================================================================
  // A WORD USED TWICE IN ONE BULLET
  // -------------------------------------------------------------------
  // "surfacing fraud and risk exposure for the risk team" reads as a
  // draft nobody re-read. It is a small thing that a human notices
  // immediately and an ATS does not notice at all.
  //
  // This REPORTS and does not rewrite, deliberately. Fixing it means
  // knowing what the team was actually called, and that is a fact about
  // the candidate's employer that this code does not have. Guessing it
  // would put an invented team name on a CV that a reference check can
  // contradict -- a far worse outcome than a repeated word. So the
  // warning names the bullet and the word, and the human edits it.
  const _STOPWORDS = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this',
    'into', 'over', 'across', 'using', 'their', 'them', 'were', 'was', 'has',
    'had', 'have', 'via', 'per', 'out', 'not', 'all', 'new', 'end', 'its',
    'data', 'team', 'work', 'time', 'year', 'years', 'more', 'than', 'both']);

  // ===================================================================
  // A PIVOT IS ARGUED WITH REAL OVERLAP, NOT A BORROWED TITLE
  // -------------------------------------------------------------------
  // Applying to a role you have not held is normal and worth doing well.
  // What sinks it is opening the summary with the posting's title as
  // though it were yours:
  //
  //   "Experienced Manager of Clinical Services with a strong background
  //    in clinical pharmacy leadership and operational excellence."
  //
  // written over a history of software engineering. A recruiter in that
  // field discards it on the first line, because the claim is contradicted
  // three inches further down the same page. The candidate loses the
  // chance to be read at all -- including the parts that genuinely were
  // relevant.
  //
  // This rewrites rather than reports. Two moves, both checkable against
  // the document itself:
  //
  //   1. A title asserted in the opening that appears nowhere in the
  //      employment history is replaced by the candidate's actual most
  //      recent title.
  //   2. A trailing "with a background in X" clause whose distinctive
  //      words appear nowhere else in the CV is dropped, because nothing
  //      in the document supports it.
  //
  // What it deliberately does NOT do is invent a replacement. Building
  // the bridge sentence -- the evidenced overlap that makes a pivot
  // interesting -- needs judgement about which of the candidate's real
  // work is closest to this posting, and that belongs to the model, under
  // RULE 1b. This is the floor: whatever else happens, the CV does not
  // open by claiming to be something the rest of it contradicts.
  const _SUMMARY_HEAD = /^\s*(PROFESSIONAL\s+SUMMARY|SUMMARY|PROFILE)\s*:?\s*$/i;
  const _STOP = new Set(['with', 'and', 'a', 'an', 'the', 'in', 'of', 'for', 'strong',
    'background', 'experience', 'experienced', 'proven', 'across', 'to', 'on', 'by',
    'senior', 'lead', 'manager', 'management', 'services', 'team', 'teams']);

  function rewritePivotSummary(cvText, jdTitle) {
    const text = String(cvText || '');
    const title = String(jdTitle == null ? '' : jdTitle).replace(/\s+/g, ' ').trim();
    if (!text || !title) return { text, changed: false };

    const lines = text.split('\n');

    // The experience section, and the real titles inside it.
    let inExp = false;
    const roleLines = [];
    for (const l of lines) {
      if (_EXP_HEAD.test(l)) { inExp = true; continue; }
      if (_ANY_HEAD.test(l)) { inExp = false; continue; }
      if (!inExp) continue;
      if (/^\s*[-•*]/.test(l) || !l.trim()) continue;
      roleLines.push(l);
    }
    if (!roleLines.length) return { text, changed: false };
    const historyBlob = roleLines.join(' | ').toLowerCase();

    // Does the history contain this title at all? If it does, claiming it
    // is honest and nothing here applies.
    if (historyBlob.indexOf(title.toLowerCase()) !== -1) return { text, changed: false };

    // The candidate's real, most recent title. The role line is the one
    // carrying the DATE RANGE -- a company sits on its own line, and
    // taking the first non-bullet line instead yields "Experienced Meta",
    // which is worse than the claim it replaced. Roles are already in
    // newest-first order by the time this runs.
    const DATE_RE = /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{1,2}\/\d{4}|\d{4})\s*[-–—]/i;
    // Two layouts, and only one used to work.
    //
    //   "Software Engineer\tJanuary 2023 - Present"   title and date share
    //                                                 a line: split it
    //   "Software Engineer"                           title and date on
    //   "January 2023 - Present"                      SEPARATE lines
    //
    // The second is what the generator emits, and splitting its date line
    // yields an empty string before the date, so no real title was found
    // and this returned unchanged. A CV claiming "AFC Advisory Manager,
    // 5+ years anti-financial crime" over Meta and Citigroup software
    // bullets went through untouched, which is the entire case this
    // function exists for.
    // Without the employment-type parenthetical. The role line still
    // carries "(Contract, part-time)" when this runs -- a later pass
    // moves it into the first bullet -- and a summary opening "Senior
    // Software Engineer (Contract, part-time) with a foundation in..."
    // announces part-time in the first six words of the CV. The headline
    // pass strips it for exactly this reason; this one did not.
    const _cleanTitle = (t) => String(t || '')
      .replace(/\s{2,}.*$/, '').replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/[,|·-]\s*$/, '').trim();
    const _isTitle = (t) => !!t && /[a-z]/.test(t) && t.split(/\s+/).length <= 7;
    let realTitle = '';
    for (let i = 0; i < roleLines.length; i++) {
      const l = roleLines[i];
      if (!DATE_RE.test(l)) continue;
      const sameLine = _cleanTitle(l.split('\t')[0].split(DATE_RE)[0]);
      if (_isTitle(sameLine)) { realTitle = sameLine; break; }
      // Nothing before the date on this line, so the title is the line
      // above it. The line above THAT is the company, which is why this
      // takes the nearest one and not the first.
      const prev = _cleanTitle(roleLines[i - 1]);
      if (_isTitle(prev) && !DATE_RE.test(prev)) { realTitle = prev; break; }
    }
    if (!realTitle) return { text, changed: false };

    // The summary block.
    const start = lines.findIndex((l) => _SUMMARY_HEAD.test(l));
    if (start === -1) return { text, changed: false };
    let end = start + 1;
    while (end < lines.length && !_ANY_HEAD.test(lines[end])) end++;

    // Everything outside the summary, for checking whether a claim is
    // supported anywhere in the document.
    const rest = lines.slice(0, start).concat(lines.slice(end)).join(' ').toLowerCase();

    let changed = false;
    for (let i = start + 1; i < end; i++) {
      let line = lines[i];
      if (!line.trim()) continue;

      // 1. The borrowed title.
      //
      // ON A WORD BOUNDARY, or it cuts a word in half. A posting titled
      // "Manufacturing Engineer" matched inside "Manufacturing
      // engineering technician" and the summary went out reading
      // "Senior Software Engineering technician with a foundation in
      // process optimisation" -- the opening line of the CV, and not
      // English. The boundary is added only where the title itself ends
      // in a word character: a title like "Engineer (Remote)" ends in a
      // bracket, and \b after it would never match anything.
      const esc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp((/^\w/.test(title) ? '\\b' : '') + esc
        + (/\w$/.test(title) ? '\\b' : ''), 'i');
      if (re.test(line)) { line = line.replace(re, realTitle); changed = true; }

      // 2. An unsupported "background in X" clause.
      line = line.replace(/,?\s*with\s+(?:a\s+)?(?:strong\s+|solid\s+|deep\s+)?background\s+in\s+([^.]+)/i,
        (m, claim) => {
          const words = String(claim).toLowerCase().match(/[a-z][a-z-]{3,}/g) || [];
          const distinctive = words.filter((w) => !_STOP.has(w));
          if (!distinctive.length) return m;
          const supported = distinctive.filter((w) => rest.indexOf(w) !== -1).length;
          // Keep it if the CV backs most of it up; drop it otherwise.
          if (supported >= Math.ceil(distinctive.length * 0.5)) return m;
          changed = true;
          return '';
        });

      lines[i] = line.replace(/\s{2,}/g, ' ').replace(/\s+\./g, '.').replace(/\.\s*\./g, '.').trim();
    }

    return { text: lines.join('\n'), changed };
  }

  // ===================================================================
  // A YEARS-IN-A-FIELD CLAIM NEEDS A FIELD THE CV ACTUALLY SHOWS
  // -------------------------------------------------------------------
  // The title half of the problem above is only half. Replace the
  // borrowed title and the sentence still reads:
  //
  //   "Experienced Software Engineer with 5+ years in anti-financial
  //    crime compliance and AFC governance across EU markets."
  //
  // over bullets that are Kafka, Kubernetes and MLflow start to finish.
  // Every parser scores that at 100%. The first human or LLM screener
  // reads two lines, sees the contradiction, and stops. It is the most
  // expensive sentence in the document precisely because nothing
  // automated flags it.
  //
  // What makes it checkable is the choice of evidence base. A claim
  // about years spent in a field is answered by the record of what the
  // candidate did and earned -- experience bullets, education,
  // certifications, projects. It is NOT answered by the skills list or
  // Core Competencies, because those were written by the same pass that
  // wrote the summary. A competency line reading "Anti-Financial Crime"
  // is the claim restated, not evidence for it, and scoring the summary
  // against it would let any invented domain vouch for itself.
  //
  // Unsupported clauses come out. Nothing is invented to replace them,
  // same rule as the pivot rewrite above.
  //
  // The tolerance is deliberately generous, because wrongly deleting a
  // true claim makes the CV weaker and that is the opposite of
  // tailoring. A claim survives on a single word of support; it is cut
  // only when the record contains nothing of it at all, or when a long
  // domain phrase is carried by one incidental word.
  const _CLAIM_HEAD = new RegExp('^\\s*(?:PROFESSIONAL\\s+SUMMARY|SUMMARY|PROFILE|OBJECTIVE'
    + '|(?:CORE\\s+|KEY\\s+|TECHNICAL\\s+|RELEVANT\\s+)?(?:COMPETENC(?:Y|IES)|SKILLS'
    + '|EXPERTISE|STRENGTHS)|AREAS\\s+OF\\s+EXPERTISE)\\s*:?\\s*$', 'i');

  const _YEARS_CLAUSE = new RegExp(
    // Optional connective, which is where the cut lands when there is one.
    '(?:,?\\s*\\b(with|bringing|offering|combining)\\b\\s+)?'
    + '(?:\\b(?:over|more\\s+than|nearly|almost)\\b\\s+)?'
    + '\\d{1,2}\\s*\\+?\\s*years?(?:’s|\'s)?'
    + '(?:\\s+of)?'
    + '(?:\\s+(?:professional|hands-on|combined|progressive|direct|dedicated'
    + '|practical|international|cumulative))?'
    + '(?:\\s+experience)?'
    + '\\s+(?:in|within|across|spanning|supporting|of|with)\\s+'
    + '([^.;]+)', 'i');

  function stripUnsupportedDomainClaim(cvText) {
    const text = String(cvText || '');
    if (!text) return { text, changed: false };
    const lines = text.split('\n');

    const start = lines.findIndex((l) => _SUMMARY_HEAD.test(l));
    if (start === -1) return { text, changed: false };
    let end = start + 1;
    while (end < lines.length && !_ANY_HEAD.test(lines[end])) end++;

    // The record: sections that report what happened, not sections that
    // assert what the candidate is good at.
    let recording = false;
    const evidence = [];
    for (const l of lines) {
      if (_ANY_HEAD.test(l)) { recording = !_CLAIM_HEAD.test(l); continue; }
      if (recording && l.trim()) evidence.push(l);
    }
    const blob = evidence.join(' ').toLowerCase();
    // With no record to check against there is no basis to cut anything.
    if (blob.split(/\s+/).length < 8) return { text, changed: false };

    let changed = false;
    const rewritten = [];
    for (let i = start + 1; i < end; i++) {
      const line = lines[i];
      if (!line.trim()) { rewritten.push(line); continue; }

      const sentences = line.match(/[^.]+\.?/g) || [line];
      const kept = [];
      for (const s of sentences) {
        const m = s.match(_YEARS_CLAUSE);
        if (!m) { kept.push(s); continue; }

        const words = String(m[2]).toLowerCase().match(/[a-z][a-z-]{3,}/g) || [];
        const distinctive = words.filter((w) => !_STOP.has(w));
        if (!distinctive.length) { kept.push(s); continue; }
        const supported = distinctive.filter((w) => blob.indexOf(w) !== -1).length;
        const unsupported = supported === 0 || (distinctive.length >= 4 && supported <= 1);
        if (!unsupported) { kept.push(s); continue; }

        if (m[1]) {
          // There is a connective to cut at, so the rest of the sentence
          // survives and still says something the CV backs up.
          const trimmed = s.replace(_YEARS_CLAUSE, '')
            .replace(/\s{2,}/g, ' ').replace(/\s+([.,])/g, '$1')
            .replace(/,\s*\./g, '.').replace(/,\s*$/, '').trim();
          if (trimmed.split(/\s+/).filter(Boolean).length >= 3) {
            kept.push(/[.!?]$/.test(trimmed) ? trimmed : trimmed + '.');
            changed = true;
            continue;
          }
        }
        // Nothing to cut at, or nothing usable left over: the sentence
        // WAS the claim, so it goes.
        changed = true;
      }

      rewritten.push(kept.join(' ').replace(/\s{2,}/g, ' ').trim());
    }

    if (!changed) return { text, changed: false };
    // Never leave an empty summary behind. A CV opening on a blank
    // section reads worse than one opening on an overreach, so if the
    // whole block would go, it stays and the model's judgement decides.
    if (!rewritten.join('').trim()) return { text, changed: false };

    for (let i = start + 1; i < end; i++) lines[i] = rewritten[i - start - 1];
    return { text: lines.join('\n'), changed: true };
  }

  // ===================================================================
  // EDUCATION ENTRIES CARRY THEIR DATES
  // -------------------------------------------------------------------
  // A live Workday parse of a generated CV returned both education
  // entries with `date: ""`. Workday's education block has required
  // From/To year fields, and it is not alone -- the same required-year
  // shape appears across the enterprise ATS tier. Every one of those
  // applications was being hand-typed, on a field the profile already
  // knows the answer to.
  //
  // The cause is that the generator writes the education section from
  // the model's tailored text, and the model reliably emits degree and
  // institution and reliably drops the year. Asking it more firmly is
  // not a guarantee; reading the date out of the structured profile and
  // putting it back is.
  //
  // Nothing is invented. A date is restored only when the profile
  // carries one for an entry the CV already names, and an entry that
  // already shows a year is left exactly as it is.
  const _EDU_HEAD = new RegExp('^\\s*(?:EDUCATION|ACADEMIC\\s+BACKGROUND'
    + '|ACADEMIC\\s+QUALIFICATIONS|EDUCATIONAL\\s+QUALIFICATIONS'
    + '|ACADEMIC\\s+HISTORY|QUALIFICATIONS)\\s*:?\\s*$', 'i');
  const _HAS_YEAR = /\b(?:19|20)\d{2}\b/;
  const _EDU_STOP = new Set(['university', 'college', 'school', 'institute',
    'academy', 'bachelor', 'master', 'science', 'arts', 'degree', 'honours',
    'honors', 'with', 'and', 'the', 'of', 'in']);

  // The graduation date arrives under whichever name its source used, so
  // accept the usual aliases rather than one canonical field.
  function _eduDates(edu) {
    if (!edu || typeof edu !== 'object') return '';
    const one = edu.dates || edu.date || edu.year || edu.graduationDate
      || edu.graduation_date || edu.graduationYear || edu.graduation_year;
    if (one) return String(one).trim();
    const start = edu.startDate || edu.start_date || edu.startYear || edu.start_year;
    const end = edu.endDate || edu.end_date || edu.endYear || edu.end_year;
    if (start && end) return String(start).trim() + ' - ' + String(end).trim();
    return String(start || end || '').trim();
  }

  // En/em dashes to a hyphen, the separator every documented ATS date
  // parser splits on, and the same one the experience block already uses.
  const _prettyEduDate = (d) => String(d).trim()
    .replace(/\s*[–—]\s*/g, ' - ').replace(/\s*-\s*/g, ' - ')
    .replace(/\s{2,}/g, ' ').trim();

  // The last year in a date or range: "Aug 2020 - Jun 2021" -> "2021".
  // A course still running keeps what it says ("2024 - Present").
  const _gradYear = (d) => {
    const s = String(d || '');
    if (/present|current|now|ongoing/i.test(s)) return '';
    const ys = s.match(/\b(?:19|20)\d{2}\b/g);
    return ys ? (/expected/i.test(s) ? 'Expected ' : '') + ys[ys.length - 1] : '';
  };

  const _eduNorm = (s) => String(s || '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();

  function restoreEducationDates(cvText, education) {
    const text = String(cvText || '');
    if (!text || !Array.isArray(education) || !education.length) return { text, added: 0 };
    const lines = text.split('\n');

    const start = lines.findIndex((l) => _EDU_HEAD.test(l));
    if (start === -1) return { text, added: 0 };
    let end = start + 1;
    while (end < lines.length && !_ANY_HEAD.test(lines[end])) end++;

    const inserts = [];
    const claimed = new Set();
    for (const edu of education) {
      const dates = _eduDates(edu);
      if (!dates || !_HAS_YEAR.test(dates)) continue;

      // Anchor on the institution, falling back to the degree. The date
      // goes under whichever line the CV actually shows, so an entry the
      // tailoring dropped never gets a date bolted to a different school.
      let at = -1;
      const keys = [edu.institution || edu.school || edu.university || edu.name,
        edu.degree || edu.qualification || edu.course];
      for (const key of keys) {
        const k = _eduNorm(key);
        if (k.length < 4) continue;
        for (let i = start + 1; i < end; i++) {
          if (claimed.has(i)) continue;
          const l = _eduNorm(lines[i]);
          if (l.length < 4) continue;
          if (l.indexOf(k) !== -1 || k.indexOf(l) !== -1) { at = i; break; }
        }
        if (at !== -1) break;
      }
      if (at === -1) continue;
      claimed.add(at);

      // Already dated somewhere in the entry, so there is nothing to
      // restore and re-stating the year would read as a duplicate.
      if (_HAS_YEAR.test(lines[at])) continue;
      if (_HAS_YEAR.test(lines[at - 1] || '')) continue;
      const next = (lines[at + 1] || '').trim();
      if (next && _HAS_YEAR.test(next) && next.split(/\s+/).length <= 6) continue;

      // THE GRADUATION YEAR ONLY (12 Nov). "August 2016 - July 2020" beside
      // a job that started in 2017 reads as a timeline problem; "2020" is
      // what a parser reads as the graduation date and all a recruiter
      // needs. The application form's From/To fields are filled from the
      // profile, not from the CV, so nothing is lost there.
      inserts.push({ at, line: _gradYear(dates) || _prettyEduDate(dates) });
    }
    if (!inserts.length) return { text, added: 0 };

    // Back to front, so earlier indices stay valid as lines are inserted.
    inserts.sort((a, b) => b.at - a.at);
    for (const ins of inserts) lines.splice(ins.at + 1, 0, ins.line);
    return { text: lines.join('\n'), added: inserts.length };
  }

  // ===================================================================
  // PERCENTAGES COME OUT
  // -------------------------------------------------------------------
  // A percentage is the easiest figure to invent and the hardest for a
  // reader to check: "by 40%" invites 40% of what, measured how, against
  // what baseline. A reader who cannot answer discounts the bullet, and
  // often the document with it. The underlying facts are almost always
  // stronger anyway -- "cut the manual review queue with no loss of
  // precision across millions of daily users" says more than the 40% did.
  //
  // Removed even when the source CV supplied it, because that is what
  // was asked for and it is the candidate's own material to decide about.
  // Nothing else in the sentence is touched: no fact is added, no number
  // is converted into another number, and every non-percentage figure --
  // counts, durations, volumes, "50+", "two hours", "millions" -- is left
  // exactly as written, since those are the evidence worth keeping.
  const _PCT = /\d{1,3}(?:[.,]\d+)?\s*(?:%|per\s?cent|percent)/i;

  /**
   * A STANDARD BOLTED ONTO THE END OF A BULLET THAT IS NOT ABOUT IT.
   *
   * Read off the real generated CV by a parser:
   *
   *   "Implemented full-stack observability with the ELK Stack,
   *    Prometheus and Grafana, enabling early-warning alerting and
   *    cutting mean time to resolution substantially, with iso 9001."
   *
   *   "Built and maintained CI/CD pipelines with Azure DevOps and GitHub
   *    Actions, enabling automated deployments across staging,
   *    using as9100."
   *
   * ISO 9001 is a quality management standard and AS9100 is its
   * aerospace equivalent. Neither has anything to do with observability
   * or a deployment pipeline. They were appended to reach a keyword, and
   * the seam shows: a trailing clause with no verb, hanging off a
   * sentence that had already finished, in lower case.
   *
   * A recruiter in that industry reads this as someone who has never
   * worked to the standard, which is worse than not matching the keyword
   * at all. So the clause goes.
   *
   * Two rules, both narrow on purpose:
   *
   *   A standard is REMOVED only when it forms a trailing clause of the
   *   shape ", with X." or ", using X." at the very end of a bullet.
   *   That shape is the bolt-on. A standard named inside the sentence
   *   ("audited the line against ISO 9001 before release") is real work
   *   and is left exactly as it is.
   *
   *   A standard that stays is RECASED. "iso 9001" and "as9100" are
   *   proper names and are written ISO 9001 and AS9100. Lower case is
   *   itself a tell that the term was pasted rather than written.
   */
  // Two halves, because four of these prefixes are also ordinary English
  // words. "AS", "EN", "UL" and "API" may only be followed IMMEDIATELY by
  // the number (as9100, EN1090). Allowing a space would have matched
  // "...as 2023 revenue..." and rewritten it to "AS 2023", inventing a
  // standard out of a sentence. The unambiguous prefixes may be spaced,
  // which is how they are normally written, and two digits are enough
  // because NFPA 70 exists.
  const _STANDARD = '(?:\\b(?:ISO|IEC|DIN|ANSI|ASTM|ASME|IPC|NFPA|OSHA|SAE|MIL|BS)'
    + '(?:[\\s-]?[A-Z])?[\\s-]?\\d{2,5}(?:[:-]\\d{2,4})?)'
    + '|(?:\\b(?:AS|EN|UL|API)-?\\d{2,5}(?:[:-]\\d{2,4})?)';

  /**
   * EMPLOYMENT TYPE BELONGS IN THE DESCRIPTION, NOT IN THE JOB TITLE.
   *
   * Measured on a generated document: the Job Title a parser extracts is
   *
   *     "AI Product Manager (Contract, part-time)"
   *
   * That is a real field. Workday, Taleo and iCIMS store it, recruiters
   * search and filter on it, and several normalise it against a title
   * taxonomy. "AI Product Manager (Contract, part-time)" matches neither
   * a search for "AI Product Manager" nor any taxonomy entry, so the role
   * is harder to find than if the qualifier were not there.
   *
   * The information itself matters and is NOT dropped. It moves to the
   * one place that costs nothing: the description. Ranked by how much
   * damage a stray qualifier does,
   *
   *     Job Title   searched and matched directly    keep clean
   *     Company     matched against employer names   keep clean
   *     Dates       parsed for tenure arithmetic     keep clean
   *     Bullets     free text, matched by keyword    safe
   *
   * so it becomes the role's first bullet, where a recruiter reads it in
   * the same glance and no structured field carries it.
   *
   * Only genuine employment-type qualifiers move. A parenthetical that is
   * part of the title itself, "(EMEA)" or "(Data Platform)", is left
   * alone: it is the name of the job, not a note about the contract.
   */
  const _EMP_TYPE = new RegExp(
    '\\s*\\(\\s*((?:contract|contractor|part[\\s-]?time|full[\\s-]?time|freelance'
    + '|temporary|temp|fixed[\\s-]?term|interim|internship|intern|placement'
    + '|seasonal|maternity cover|parental cover|secondment|consultant|consultancy'
    + '|permanent|perm|remote|hybrid|on[\\s-]?site)'
    + '(?:\\s*,\\s*[a-z\\s-]+)*)\\s*\\)\\s*$', 'i');

  /**
   * THE COMPANY FIELD IS THE COMPANY'S NAME.
   *
   * "Meta (formerly Facebook Inc)" is one text item, and it lands in the
   * Company field a parser stores. Employers match that field against a
   * name: "Meta" matches, "Meta (formerly Facebook Inc)" does not. Same
   * fault as the employment type in the job title, one line up.
   *
   * EVERY parenthetical goes, and none of it is kept elsewhere.
   *
   * A rename is the employer's corporate history rather than the
   * candidate's work: nobody screening for Meta experience searches for
   * Facebook Inc. A descriptor like "(AI Startup)" is a slightly closer
   * call, but it is a label the candidate applied to the employer, not
   * something they did, and the bullets under the role already show what
   * kind of place it was. Neither is worth the risk of a company field
   * that fails to match the company.
   */
  const _COMPANY_PAREN = /\s*\(([^)]{2,60})\)\s*$/;

  function cleanCompanyLine(cvText) {
    if (!cvText || typeof cvText !== 'string') return { text: cvText || '', cleaned: 0 };
    const lines = cvText.split('\n');
    const out = [];
    let inExp = false, cleaned = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const bare = line.trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; out.push(line); continue; }
      if (inExp && _ANY_HEAD.test(bare) && !_EXP_HEAD.test(bare)) { inExp = false; out.push(line); continue; }

      // A COMPANY line: inside the experience section, not a bullet, not
      // itself carrying the dates, and followed by the line that does.
      // That last condition is what distinguishes it from a job title,
      // which is handled separately and must not be touched here.
      const next = (lines[i + 1] || '').trim();
      const nextNext = (lines[i + 2] || '').trim();

      // THE COMPANY LINE NOW CARRIES ITS LOCATION.
      //
      // This used to require the line to hold no tab at all, which was
      // true when it was written and stopped being true the day
      // per-role locations were added: the company line became
      // "Meta (formerly Facebook Inc)\tDublin, Ireland", the tab test
      // rejected it, and the rename went straight back into the Company
      // field -- the exact fault this function exists to prevent,
      // reintroduced by a feature that never touched it. It only showed
      // when the profile HAD a location for the role, which is now the
      // normal case.
      //
      // So the line is split at the tab and only the company half is
      // examined. The tab test earned its place by keeping the title out
      // of here -- "Software Engineer\tJanuary 2023 - Present" would
      // otherwise have lost its "(Contract, part-time)" to a rule about
      // company names -- and that job is done by checking the half after
      // the tab for a date instead.
      const lead = line.slice(0, line.length - line.trimStart().length);
      const tabAt = bare.indexOf('\t');
      const head = tabAt === -1 ? bare : bare.slice(0, tabAt);
      const tail = tabAt === -1 ? '' : bare.slice(tabAt);

      // company, then TITLE, then date. The title line is also followed
      // by a date, so without excluding that this claimed the title too
      // and took "(Contract, part-time)" off it as though it were a
      // company parenthetical -- undoing the employment-type rule one
      // line down and reporting the wrong fix.
      const isCompany = inExp && bare && !/^\s*[-*•]/.test(line)
        && !ROLE_DATE_RE.test(head) && !ROLE_DATE_RE.test(tail)
        && !ROLE_DATE_RE.test(next)
        && (ROLE_DATE_RE.test(nextNext) || /\t/.test(next));
      const m = isCompany ? head.match(_COMPANY_PAREN) : null;
      if (!m) { out.push(line); continue; }

      out.push(lead + head.replace(_COMPANY_PAREN, '') + tail);
      cleaned++;
    }
    return { text: out.join('\n'), cleaned };
  }

  // "(Contract)" STAYS AFTER THE JOB TITLE.
  //
  // It used to be moved off the title into a bullet of its own, "- Contract.",
  // so the title field held the title alone. On the page that bullet read
  // as a broken line, the first thing under a role, and the owner asked for
  // "AI Product Manager (Contract)" instead: a parser still reads the title
  // (the parenthetical is a common shape), and a short role reads as a
  // contract at a glance rather than as job hopping. So this now does the
  // reverse: a lone employment-type bullet goes back after the title.
  const _EMP_BULLET = /^\s*[-•*]\s*(contract|contractor|part[\s-]?time|freelance|temporary|temp|fixed[\s-]?term|interim|internship|seasonal|maternity cover|parental cover|secondment)(?:\s*,\s*[a-z\s-]+)*\.?\s*$/i;
  function withEmploymentType(titleLine, label) {
    const tag = ' (' + label.charAt(0).toUpperCase() + label.slice(1).replace(/\.*$/, '') + ')';
    if (/\((?:contract|contractor|part[\s-]?time|freelance|temporary|temp|fixed[\s-]?term|interim|internship|seasonal|secondment)[^)]*\)/i.test(titleLine)) return titleLine;
    const tab = titleLine.indexOf('\t');
    return tab === -1 ? titleLine.replace(/\s*$/, '') + tag : titleLine.slice(0, tab).replace(/\s*$/, '') + tag + titleLine.slice(tab);
  }
  function moveEmploymentType(cvText) {
    if (!cvText || typeof cvText !== 'string') return { text: cvText || '', moved: 0 };
    const lines = cvText.split('\n');
    let inExp = false, moved = 0;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; continue; }
      if (inExp && _ANY_HEAD.test(bare) && !_EXP_HEAD.test(bare)) { inExp = false; continue; }
      const m = inExp ? _EMP_BULLET.exec(lines[i]) : null;
      if (!m) continue;
      // The title is the nearest non-bullet, non-date line above.
      let t = i - 1;
      while (t >= 0 && (!lines[t].trim() || ROLE_DATE_RE.test(lines[t].trim()))) t--;
      if (t < 0 || /^\s*[-•*]/.test(lines[t])) continue;
      lines[t] = withEmploymentType(lines[t], m[1].replace(/\s+/g, ' '));
      lines.splice(i, 1);
      i--;
      moved++;
    }
    return { text: lines.join('\n'), moved };
  }


  /**
   * THE EMPLOYMENT TYPE NOW ARRIVES IN ITS OWN FIELD.
   *
   * moveEmploymentType above takes "(Contract, part-time)" off a job
   * title and writes it as the role's first bullet, because the title
   * field is searched and matched directly and a qualifier in it costs
   * the match. That pass reads the CV TEXT, which is where the qualifier
   * used to be.
   *
   * The profile now splits it out at source into employment_type, so the
   * title arrives clean and moveEmploymentType finds nothing to do --
   * and the information disappears. A contract or part-time role
   * presented as though it were permanent and full-time is a
   * misrepresentation by omission, and it surfaces at reference stage,
   * which is the worst possible moment for it.
   *
   * So it is put back where it was: the role's first bullet, read in the
   * same glance, in no structured field.
   *
   * FULL-TIME AND PERMANENT ARE NOT ANNOTATED. They are what a reader
   * assumes, so stating them says nothing and costs a line per role.
   */
  const _EMP_TYPE_VALUE = new RegExp(
    '^(?:contract|contractor|part[\\s-]?time|freelance|temporary|temp'
    + '|fixed[\\s-]?term|interim|internship|intern|placement|seasonal'
    + '|maternity cover|parental cover|secondment|consultant|consultancy)'
    + '(?:\\s*,\\s*[a-z\\s-]+)*$', 'i');

  /**
   * WORK THE PROFILE RECORDS AND THE CV DOES NOT.
   *
   * Reported: "I updated my profile section with new bullets but all
   * bullets aren't generating." Twenty-eight bullets across four roles
   * went in; thirteen came out. Nothing in the extension had dropped
   * them -- the tailoring model had, before the text ever arrived here,
   * under a prompt rule capping each role at four to six bullets.
   *
   * That may even be the right call for a given posting. What is not
   * defensible is that it happened silently. The user wrote those
   * bullets deliberately, and the only way to discover half were gone
   * was to count them by hand against the profile page.
   *
   * So this counts, per employer, and names what is missing. It does NOT
   * put the bullets back: the model rewrote the ones it kept to match
   * the posting, and splicing raw profile text in beside them would
   * produce a CV in two voices. Restoring is a decision, and it belongs
   * to whoever is applying for the job.
   */
  const _STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'into',
    'across', 'their', 'them', 'they', 'were', 'was', 'are', 'has', 'had', 'have', 'been',
    'which', 'while', 'after', 'before', 'over', 'under', 'through', 'every', 'each',
    'more', 'than', 'then', 'when', 'where', 'what', 'who', 'whom', 'its', 'it', 'a', 'an',
    'of', 'in', 'on', 'to', 'by', 'at', 'as', 'is', 'be', 'or', 'so', 'up', 'out', 'all']);

  // THE TITLE IS NOT ALWAYS THE VERY NEXT LINE.
  //
  // Both passes below identified a role by "company line, then title
  // line". On every CV that carries a per-role location -- which is
  // every one this ships, since the audit adds locations itself -- the
  // real shape is company, LOCATION, title, dates. So no role was ever
  // recognised on a real document, and the bullet accounting silently
  // measured nothing at all. It was written against the fixtures, and
  // the fixtures had no locations.
  //
  // Look ahead a couple of lines for the title instead of demanding it
  // immediately, and stop at anything that ends the block.
  //
  // And the line AFTER the company is a candidate too, which is the
  // second half of the same bug: "Dublin, Ireland" is followed by
  // "Software Engineer", so the location line opened a role of its own
  // and every bullet in the block was filed under a company called
  // Dublin. A role, once opened, owns the next few header lines --
  // location, title, dates -- and nothing in them may open another.
  const _HEADER_RUN = 3;
  const _titleNear = (lines, i) => {
    for (let k = i + 1; k <= i + 2 && k < lines.length; k++) {
      const t = (lines[k] || '').trim();
      if (!t) return false;
      if (/^[-•*]\s*\S/.test(t)) return false;
      if (_ANY_HEAD.test(t)) return false;
      if (ROLE_DATE_RE.test(t)) continue;          // a date line, keep looking
      if (_TITLE_WORD.test(t)) return true;
    }
    return false;
  };

  const _distinctive = (s) => {
    const words = String(s || '').toLowerCase().match(/[a-z][a-z0-9.+#-]{2,}/g) || [];
    return words.filter((w) => !_STOP_WORDS.has(w));
  };

  // IS THIS CV BULLET A REWRITE OF THAT PROFILE BULLET?
  //
  // The first version asked one question: how many of the profile
  // bullet's distinctive words survive into the CV's. That is the wrong
  // direction for what the tailoring actually does, which is COMPRESS.
  // "Hold primary on call responsibility for two critical services.
  // Authored the incident response documentation the team now uses, and
  // led the review that resolved a failure which had recurred monthly
  // for over a year" came back as "Authored incident response
  // documentation and led reviews that resolved recurring failures":
  // seven of the source's twenty-one words, which scores 0.33 and reads
  // as a different bullet. Restoring then printed BOTH.
  //
  // Ask it the other way round as well. Almost every word of a
  // compression comes from its source, so the short bullet's coverage
  // of the long one is high exactly when one is a rewrite of the other.
  // Whichever direction scores higher is the answer.
  //
  // Stems, not words, because the rewrite conjugates: review/reviews,
  // failure/failures, recurred/recurring. Five characters is enough to
  // keep "reporting" and "regulatory" apart and short enough to fold
  // those together.
  const _stems = (s) => new Set(_distinctive(s).map((w) => w.slice(0, 5)));
  const _cover = (a, b) => {
    if (!a.size) return 0;
    let n = 0;
    for (const w of a) if (b.has(w)) n++;
    return n / a.size;
  };
  // WHICHEVER FIELD THE PROFILE PUT THEM IN.
  //
  // This read src.bullets and src.description and nothing else. The
  // location field has already turned up missing once for exactly this
  // reason -- saved under a name the extension did not ask for -- and a
  // bullet list that arrives as `responsibilities` or `achievements`
  // fails the same way, silently, because an empty list is
  // indistinguishable from a role the model kept in full.
  const _BULLET_FIELDS = ['bullets', 'description', 'descriptions', 'responsibilities',
    'achievements', 'accomplishments', 'highlights', 'points', 'details', 'duties',
    'summary', 'text', 'content'];
  const _profileBullets = (src) => {
    if (!src || typeof src !== 'object') return [];
    const out = [];
    for (const f of _BULLET_FIELDS) {
      const v = src[f];
      if (!v) continue;
      if (Array.isArray(v)) out.push(...v.map((x) => (x && typeof x === 'object')
        ? String(x.text || x.bullet || x.value || '') : String(x || '')));
      else if (typeof v === 'string') out.push(...v.split(/\r?\n/));
      if (out.length) break;                  // the first field that has them wins
    }
    return out.map((b) => String(b || '').replace(/^[\s\-•*]+/, '').trim())
      .filter((b) => b.length > 20);
  };

  const _BULLET_MATCH = 0.45;
  const _bulletsMatch = (profileBullet, cvBullet) => {
    const A = _stems(profileBullet);
    if (A.size < 4) return 0;                  // too short to judge
    const B = _stems(cvBullet);
    return Math.max(_cover(A, B), _cover(B, A));
  };

  function reportDroppedBullets(cvText, experience) {
    const text = String(cvText || '');
    if (!text || !Array.isArray(experience) || !experience.length) return null;

    // The CV's bullets, grouped by the employer they sit under.
    const byCompany = new Map();
    const lines = text.split('\n');
    let inExp = false, current = '', held = 0;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; current = ''; held = 0; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; continue; }
      if (!inExp || !bare) continue;
      if (/^[-•*]\s*\S/.test(bare)) {
        held = 0;
        if (current) byCompany.get(current).push(bare.replace(/^[-•*]\s*/, ''));
        continue;
      }
      // A company line: not a date, and a title follows within a line or
      // two. Not while an open role still holds its own header lines.
      if (ROLE_DATE_RE.test(bare)) continue;
      if (held > 0) { held--; continue; }
      const head = bare.indexOf('\t') === -1 ? bare : bare.slice(0, bare.indexOf('\t'));
      if (_titleNear(lines, i)) {
        held = _HEADER_RUN;
        current = _eduNorm(head);
        if (!byCompany.has(current)) byCompany.set(current, []);
      }
    }
    if (!byCompany.size) return null;

    const missing = [];
    let profileTotal = 0, cvTotal = 0;
    for (const src of experience) {
      if (!src) continue;
      const key = _eduNorm(src.company || src.employer || src.organisation
        || src.organization || src.name);
      if (!key) continue;
      let cvBullets = null;
      for (const [k, v] of byCompany) {
        if (k === key || k.indexOf(key) !== -1 || key.indexOf(k) !== -1) { cvBullets = v; break; }
      }
      if (!cvBullets) continue;              // the role itself is not on the CV

      const profileBullets = _profileBullets(src);
      if (!profileBullets.length) continue;

      profileTotal += profileBullets.length;
      cvTotal += cvBullets.length;

      // The model REWRITES what it keeps, so an exact match finds
      // nothing. A bullet counts as present when most of the words that
      // make it distinctive turn up in one of the CV's bullets for that
      // same employer.
      const gone = profileBullets.filter((b) => _stems(b).size >= 4
        && !cvBullets.some((c) => _bulletsMatch(b, c) >= _BULLET_MATCH));
      if (gone.length) {
        missing.push({
          company: String(src.company || src.employer || src.name).trim(),
          profileBullets: profileBullets.length,
          cvBullets: cvBullets.length,
          dropped: gone.map((b) => b.slice(0, 90)),
        });
      }
    }

    if (!missing.length) return null;
    const total = missing.reduce((n, m) => n + m.dropped.length, 0);
    return {
      kind: 'profile-bullets-dropped',
      count: total,
      profileTotal,
      cvTotal,
      roles: missing,
      note: 'The tailoring never returned ' + total + ' bullet(s) your profile records: '
        + missing.map((m) => m.company + ' ' + m.cvBullets + ' of ' + m.profileBullets).join(', ')
        + '. This is counted before anything here trims, so it is the model choosing '
        + 'what fits the posting -- RULE 11b in the tailoring prompt caps each role at '
        + '4 to 6 bullets for the two most recent and 2 to 4 for the rest. Raising that '
        + 'cap is what brings them back. Nothing in the extension caps them any '
        + 'more: it prints every bullet the tailoring returns.',
    };
  }

  /**
   * AND THEN IT PUTS THEM BACK.
   *
   * Reporting the loss was the first half. It was written on the view
   * that restoring is a decision belonging to whoever is applying, and
   * that splicing raw profile text beside rewritten text gives a CV in
   * two voices. The decision has since been made, twice, in the same
   * words both times: the bullets are still capped, and they should be
   * coming from the profile.
   *
   * The two-voices worry did not survive contact with the output. A
   * real run turned
   *
   *   "cut response times by running downstream calls in parallel
   *    rather than in sequence"
   *
   * into
   *
   *   "which improved response times significantly"
   *
   * The rewrite is not a better voice. It is the same claim with the
   * mechanism and the specificity removed, which is exactly what a
   * reviewer discounts. So the profile's own wording is not a foreign
   * body on this CV; on the evidence it is the stronger half.
   *
   * WHAT THIS DOES, PER ROLE: walk the profile's bullets in the order
   * the profile has them. Where the tailoring returned a rewrite of one
   * -- same match test as the report, most of the distinctive words
   * present -- keep the rewrite, because that is the tailored, keyword
   * bearing version and it is why the model was called at all. Where it
   * returned nothing, print the profile's bullet verbatim. Anything the
   * model wrote that answers to no profile bullet is kept too, at the
   * end, since it is content the CV would otherwise lose.
   *
   * The result is every bullet the profile records, in the profile's
   * order, tailored where tailoring happened.
   *
   * THIS WILL OFTEN MAKE THE CV TWO PAGES, and that is the right
   * outcome rather than a side effect to apologise for: a nine year
   * history with twenty seven recorded bullets is a two page CV.
   * fitToOnePage still runs afterwards and still tries, and still puts
   * everything back when it cannot get there without gutting the
   * history.
   */
  function restoreDroppedBullets(cvText, experience, jobKeywords) {
    const text = String(cvText || '');
    if (!text || !Array.isArray(experience) || !experience.length) {
      return { text, restored: 0, reordered: 0, reclaimed: 0, reclaimedKeywords: [],
        matchedRoles: 0, profileBulletsSeen: 0, cvRoles: 0, cvCompanies: [] };
    }

    // THE REWRITE MUST NOT COST A KEYWORD THE ORIGINAL CARRIED.
    //
    // A rewrite that matches a profile bullet stands in for it -- but a
    // rewrite of "Automated the daily regulatory feed using Airflow"
    // that comes back without "Airflow" has quietly traded a posting
    // keyword for nicer prose, in the one place a keyword counts most:
    // inside the work that proves it. Where that happens, the
    // candidate's own original sentence is restored instead. That is
    // not injection -- it is their bullet, word for word.
    //
    // Scoped to keywords the role does not still show in ANOTHER of
    // its bullets, so a term merely moved between bullets is left as
    // the model arranged it.
    const _kwRes = _flatKeywords(jobKeywords)
      .map((k) => String(k || '').trim())
      .filter((k) => k.length > 2)
      .map((k) => ({
        name: k,
        re: new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'),
      }));

    const lines = text.split('\n');

    // Every role block on the CV: where its bullets start, where they
    // end, and the marker they are written with.
    const roles = [];
    let inExp = false, open = null, held = 0;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; open = null; held = 0; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; open = null; held = 0; continue; }
      if (!inExp) continue;
      if (/^[-•*]\s*\S/.test(bare)) {
        held = 0;
        if (open) { open.bullets.push(bare.replace(/^[-•*]\s*/, '')); open.end = i; }
        continue;
      }
      if (!bare) continue;
      if (ROLE_DATE_RE.test(bare)) continue;
      if (held > 0) { held--; continue; }
      const head = bare.indexOf('\t') === -1 ? bare : bare.slice(0, bare.indexOf('\t'));
      if (_titleNear(lines, i)) {
        held = _HEADER_RUN;
        open = { key: _eduNorm(head), raw: head, start: -1, end: -1, bullets: [] };
        roles.push(open);
      }
    }
    // The first bullet line of each block, now that its extent is known.
    for (const r of roles) {
      if (r.end === -1) continue;
      let s = r.end;
      while (s > 0 && /^\s*[-•*]\s*\S/.test(lines[s - 1])) s--;
      r.start = s;
      const m = lines[s].match(/^(\s*[-•*]\s*)/);
      r.marker = m ? m[1] : '- ';
    }

    let restored = 0, reordered = 0, matchedRoles = 0, profileBulletsSeen = 0;
    let reclaimed = 0;
    const reclaimedKeywords = [];
    const edits = [];
    for (const src of experience) {
      if (!src) continue;
      const key = _eduNorm(src.company || src.employer || src.organisation
        || src.organization || src.name);
      if (!key) continue;
      const role = roles.find((r) => r.start !== -1
        && (r.key === key || r.key.indexOf(key) !== -1 || key.indexOf(r.key) !== -1));
      if (!role) continue;

      matchedRoles++;
      const profileBullets = _profileBullets(src);
      if (!profileBullets.length) continue;
      profileBulletsSeen += profileBullets.length;

      // Greedy best match, one CV bullet to one profile bullet, so a
      // single rewrite covering two source bullets cannot stand in for
      // both of them.
      const taken = new Set();
      const rebuilt = [];
      let added = 0;
      let roleReclaimed = 0;
      for (const pb of profileBullets) {
        let best = -1, bestScore = _BULLET_MATCH;
        role.bullets.forEach((cb, idx) => {
          if (taken.has(idx)) return;
          const sc = _bulletsMatch(pb, cb);
          if (sc >= bestScore) { bestScore = sc; best = idx; }
        });
        if (best !== -1) {
          taken.add(best);
          const cb = role.bullets[best];
          const lost = _kwRes.filter((k) => k.re.test(pb) && !k.re.test(cb)
            && !role.bullets.some((other, oi) => oi !== best && k.re.test(other)));
          if (lost.length) {
            rebuilt.push(pb);            // the candidate's own sentence, keyword intact
            roleReclaimed++;
            for (const k of lost) {
              if (reclaimedKeywords.indexOf(k.name) === -1) reclaimedKeywords.push(k.name);
            }
          } else {
            rebuilt.push(cb);
          }
        }
        else { rebuilt.push(pb); added++; }
      }
      // Whatever the model wrote that answers to nothing in the profile.
      role.bullets.forEach((cb, idx) => { if (!taken.has(idx)) rebuilt.push(cb); });

      // ORDER IS PART OF THE JOB, NOT A SIDE EFFECT OF RESTORING.
      //
      // This used to skip a role that was missing nothing, which left
      // the relevance re-ordering above as the last word on it. The
      // report was "look at Citigroup, that was not my first bullet in
      // my layout": a role can come back complete and still be shuffled
      // out of the order its owner arranged it in. A profile that
      // records the work also records the order of it.
      const changed = added > 0
        || roleReclaimed > 0
        || rebuilt.length !== role.bullets.length
        || rebuilt.some((b, i) => b !== role.bullets[i]);
      if (!changed) continue;
      restored += added;
      reclaimed += roleReclaimed;
      if (!added && !roleReclaimed) reordered++;
      edits.push({ start: role.start, end: role.end,
        lines: rebuilt.map((b) => role.marker + b) });
    }

    const stats = { restored, reordered, reclaimed, reclaimedKeywords,
      matchedRoles, profileBulletsSeen,
      cvRoles: roles.length, cvCompanies: roles.map((r) => r.raw || r.key).filter(Boolean) };
    if (!edits.length) return Object.assign({ text }, stats);
    // Bottom up, so earlier line numbers stay valid.
    edits.sort((a, b) => b.start - a.start);
    for (const e of edits) lines.splice(e.start, e.end - e.start + 1, ...e.lines);
    return Object.assign({ text: lines.join('\n') }, stats);
  }

  // ===================================================================
  // A TOOL THE POSTING LISTS GOES INTO THE BULLET THAT LISTS ITS PEERS
  // -------------------------------------------------------------------
  // The posting asks for "Prometheus, Grafana, Loki, Tempo or
  // Pyroscope". The CV already says "Established monitoring and alerting
  // in Prometheus, Grafana and Datadog". Loki and Tempo went into the
  // skills section only, so the one bullet where a reader and a keyword
  // search both look for them did not carry them.
  //
  // The posting itself says which tools are peers: the ones it lists
  // together. A missing tool is added INTO an existing list in a bullet
  // that already names one of those peers, before its last item, so the
  // sentence is unchanged apart from the list: "Prometheus, Grafana,
  // Loki, Tempo and Datadog". Nothing is tacked onto the end of a bullet,
  // no bullet gains more than two, and a tool with no peer in any bullet
  // is left to the skills section, which the coverage pass guarantees.
  // ===================================================================
  const _TOOL_ITEM = /^(?:[A-Z][\w.+#-]*|[a-z]+[A-Z][\w.+#-]*|\d[\w.+#-]*)(?:\s+(?:[A-Z][\w.+#-]*|\d[\w.+#-]*)){0,2}$/;
  function _esc(x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function _strict(text, term) {
    return new RegExp('(?<![\\p{L}\\p{N}_+#])' + _esc(term).replace(/\s+/g, '[\\s-]+')
      + '(?![\\p{L}\\p{N}_+#])', 'iu').test(String(text || ''));
  }
  // The tools a posting lists alongside this one.
  function _jdPeers(term, jdText) {
    const out = [];
    for (const clause of String(jdText || '').split(/[.;:!?\n]|\s[-–]\s|\(|\)/)) {
      if (!_strict(clause, term)) continue;
      for (const raw of clause.split(/\s*(?:,|\/|\bor\b|\band\b|&)\s*/)) {
        const words = raw.trim().split(/\s+/);
        const run = [];
        for (let i = words.length - 1; i >= 0; i--) {         // the item ends the chunk
          if (/^(?:[A-Z][\w.+#-]*|[a-z]+[A-Z][\w.+#-]*)$/.test(words[i])) run.unshift(words[i]); else break;
        }
        const item = run.slice(-3).join(' ');
        if (item && item.toLowerCase() !== String(term).toLowerCase() && out.indexOf(item) === -1) out.push(item);
      }
    }
    return out;
  }
  // The list in this bullet that contains `peer`, as [start, end) offsets.
  function _listAround(bullet, peer) {
    const m = new RegExp('(?<![\\p{L}\\p{N}_+#])' + _esc(peer) + '(?![\\p{L}\\p{N}_+#])', 'u').exec(bullet);
    if (!m) return null;
    const ITEM = '(?:[A-Z][\\w.+#-]*|[a-z]+[A-Z][\\w.+#-]*)(?:\\s(?:[A-Z][\\w.+#-]*|\\d[\\w.+#-]*)){0,2}';
    const SEP = '(?:,\\s+|\\s+and\\s+|\\s+or\\s+|,\\s+and\\s+)';
    let start = m.index, end = m.index + m[0].length;
    for (;;) {
      const left = new RegExp('(' + ITEM + ')' + SEP + '$', 'u').exec(bullet.slice(0, start));
      if (!left) break;
      start = left.index;
    }
    for (;;) {
      const right = new RegExp('^' + SEP + '(' + ITEM + ')', 'u').exec(bullet.slice(end));
      if (!right) break;
      end += right[0].length;
    }
    const text = bullet.slice(start, end);
    const items = text.split(/,\s+and\s+|,\s+|\s+and\s+|\s+or\s+/).map((x) => x.trim()).filter(Boolean);
    // A lone tool ("Go based deployment tooling") is not a list to join.
    return items.length >= 2 ? { start, end, items } : null;
  }
  // ONLY A TOOL YOUR PROFILE SHOWS GOES INTO A BULLET. A bullet's tool
  // list is a claim about that piece of work: "(Python, Node.js, iOS and
  // C++)" on a back-end bullet and "React Native" on a web tool came from
  // the posting, not from you (4 Nov). opts.evidence is your saved profile
  // and uploaded CV; a posting tool they never name is not written into
  // your work. Without it nothing is woven, rather than guessing.
  function weaveToolsIntoBullets(cvText, jobKeywords, jdText, opts) {
    const text = String(cvText || '');
    if (!text || !jdText) return { text, woven: [] };
    const evidence = String((opts && opts.evidence) || '');
    if (!evidence.trim()) return { text, woven: [] };
    const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy)
      || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
    const has = (t, k) => (TX && TX.appearsIn ? TX.appearsIn(t, k) : _strict(t, k));
    const lines = text.split('\n');
    // The experience bullets, where a tool is a claim about named work.
    const bulletAt = [];
    let inExp = false;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; continue; }
      if (inExp && /^[-•*▪◦]\s*\S/.test(bare)) bulletAt.push(i);
    }
    if (!bulletAt.length) return { text, woven: [] };
    const expText = () => bulletAt.map((i) => lines[i]).join('\n');
    const added = new Map();       // line index -> count
    const woven = [];
    // REQUIRED FIRST. Workday's HiredScore grades on the posting's basic
    // (required) qualifications and shows the recruiter where in the work
    // history each one is evidenced; a bullet takes at most two additions,
    // so the required ones get those places before the preferred ones.
    const required = (jobKeywords && !Array.isArray(jobKeywords) && Array.isArray(jobKeywords.highPriority)) ? jobKeywords.highPriority : [];
    const order = [...new Set(required.concat(_flatKeywords(jobKeywords)).map((k) => String((k && (k.keyword || k.term)) || k || '').trim()).filter(Boolean))];
    for (const kw of order) {
      const term = String(kw || '').trim();
      if (!term || !_TOOL_ITEM.test(term) || term.length > 30) continue;
      // A word in capitals longer than an acronym ("MANAGE", from a
      // shouted heading) is never a tool to write into a sentence.
      if (/^[A-Z]{6,}$/.test(term)) continue;
      if (has(expText(), term)) continue;              // already in a bullet
      if (!has(evidence, term)) continue;              // you never named it
      const cat = TX && TX.categoryOf ? TX.categoryOf(term) : null;
      if (cat === 'Soft Skills' || cat === 'Domain Expertise') continue;
      const peers = _jdPeers(term, jdText);
      if (!peers.length) continue;
      let best = null;
      for (const i of bulletAt) {
        if ((added.get(i) || 0) >= 2 || lines[i].length > 320) continue;
        for (const peer of peers) {
          const list = _listAround(lines[i], peer);
          if (!list) continue;
          const score = list.items.filter((it) => peers.some((p) => p.toLowerCase() === it.toLowerCase())).length;
          if (!best || score > best.score) best = { i, list, score };
          break;
        }
      }
      if (!best) continue;
      const { i, list } = best;
      const items = list.items.slice();
      // Before the last item, so the sentence's own "and X" still closes it.
      items.splice(items.length - 1, 0, term);
      const joined = items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
      lines[i] = lines[i].slice(0, list.start) + joined + lines[i].slice(list.end);
      added.set(i, (added.get(i) || 0) + 1);
      woven.push({ keyword: term, line: lines[i].trim() });
    }
    return { text: woven.length ? lines.join('\n') : text, woven };
  }

  // ===================================================================
  // ON A MANAGEMENT APPLICATION, EACH ROLE OPENS WITH THE PEOPLE
  // -------------------------------------------------------------------
  // An Engineering Manager, Observability CV carried "Mentored two junior
  // engineers and an intern" as the fourth bullet at Meta and "Chaired
  // the architecture review board ... mentored four consultants" as the
  // last at Accenture. The reader of a management CV looks for the
  // people first, and stopped reading each role before reaching them.
  //
  // Narrow on purpose, because the order of a role's bullets is the
  // owner's own layout and is restored as such. Only on a people-
  // management title; only ONE bullet per role moves, the first people
  // bullet in the profile's order, to the top of that same role; never
  // across roles; a role already opening with one is left as it is.
  // ===================================================================
  const _PEOPLE_TITLE = /\b(engineering manager|manager,?\s+(?:software\s+)?engineering|(?:head|director|vp|vice president)\s+(?:of\s+)?(?:engineering|technology|data|platform|analytics|infrastructure|software)|team lead(?:er)?|tech(?:nical)? lead manager|people manager|development manager|delivery manager|(?:engineering|data|analytics|platform) lead|cto|chief technology officer|chief data officer)\b/i;
  const _PEOPLE_BULLET = /\b(mentor\w*|coach(?:ed|ing|es)?|line[- ]manag\w*|direct reports?|hired|hiring|trained \d+|trained (?:a |the )?(?:team|engineers|analysts|staff)|team of \w+|managed (?:a |the )?(?:team|engineers|analysts|staff|squad)|led (?:a |the )?(?:team|squad|group) of|chaired|performance reviews?|onboarded)\b/i;
  function leadWithLeadership(cvText, jdTitle) {
    const text = String(cvText || '');
    if (!text || !_PEOPLE_TITLE.test(String(jdTitle || ''))) return { text, moved: 0 };
    const lines = text.split('\n');
    const BUL = /^\s*[-•*]\s*\S/;
    let inExp = false, moved = 0;
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; continue; }
      if (!inExp || !BUL.test(lines[i])) continue;
      // One role's bullets: the unbroken run starting here.
      let j = i;
      while (j + 1 < lines.length && BUL.test(lines[j + 1])) j++;
      const run = lines.slice(i, j + 1);
      if (run.length >= 2 && !_PEOPLE_BULLET.test(run[0])) {
        const at = run.findIndex((l) => _PEOPLE_BULLET.test(l));
        if (at > 0) {
          const [b] = run.splice(at, 1);
          run.unshift(b);
          // The marker belongs to the position, not the sentence.
          const mk = (l) => (l.match(/^(\s*[-•*]\s*)/) || ['', ''])[1];
          const strip = (l) => l.replace(/^\s*[-•*]\s*/, '');
          const markers = lines.slice(i, j + 1).map(mk);
          run.forEach((l, k) => { lines[i + k] = markers[k] + strip(l); });
          moved++;
        }
      }
      i = j;
    }
    return { text: moved ? lines.join('\n') : text, moved };
  }

  function attachEmploymentTypes(cvText, experience) {
    const text = String(cvText || '');
    if (!text || !Array.isArray(experience) || !experience.length) {
      return { text, attached: 0 };
    }
    const lines = text.split('\n');
    let inExp = false, attached = 0;
    const claimed = new Set();

    for (let i = 0; i < lines.length; i++) {
      if (_EXP_HEAD.test(lines[i])) { inExp = true; continue; }
      if (_ANY_HEAD.test(lines[i])) { inExp = false; continue; }
      if (!inExp) continue;

      const bare = lines[i].trim();
      if (!bare || /^\s*[-•*]/.test(bare)) continue;
      // The company line, whether or not it carries its location.
      const head = bare.indexOf('\t') === -1 ? bare : bare.slice(0, bare.indexOf('\t'));
      if (ROLE_DATE_RE.test(head)) continue;
      const next = (lines[i + 1] || '').trim();
      if (!next || !_TITLE_WORD.test(next) || ROLE_DATE_RE.test(next)) continue;

      const key = _eduNorm(head);
      if (key.length < 2) continue;

      for (let e = 0; e < experience.length; e++) {
        if (claimed.has(e)) continue;
        const src = experience[e] || {};
        const co = _eduNorm(src.company || src.employer || src.organisation
          || src.organization || src.name);
        if (!co || (co.indexOf(key) === -1 && key.indexOf(co) === -1)) continue;
        claimed.add(e);

        // Named defensively, like the location field: the profile is
        // edited in a separate app and a near-miss key would otherwise
        // do nothing and say nothing.
        const raw = String(src.employment_type || src.employmentType
          || src.contract_type || src.contractType || src.work_type
          || src.workType || src.job_type || src.jobType || '')
          .replace(/[\t\r\n\v\f]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
        if (!raw || !_EMP_TYPE_VALUE.test(raw)) break;

        // Where the bullet goes: after the title, and after the date line
        // when there is one. That adjacency is how a parser binds a date
        // to a role and it must not be broken.
        let at = i + 2;
        if (ROLE_DATE_RE.test((lines[i + 2] || '').trim())) at = i + 3;

        // Already stated, by moveEmploymentType or by the writer.
        const already = [lines[i], lines[i + 1], lines[at], lines[at + 1]]
          .map((l) => String(l || '').toLowerCase()).join(' ');
        const first = raw.split(',')[0].trim().toLowerCase();
        if (first && already.indexOf(first) !== -1) break;

        // After the job title, as "(Contract)" (see moveEmploymentType).
        lines[i + 1] = withEmploymentType(lines[i + 1], raw.split(',')[0].trim());
        attached++;
        break;
      }
    }
    return { text: lines.join('\n'), attached };
  }

  function stripBoltedStandards(text) {
    if (!text || typeof text !== 'string') return { text: text || '', removed: 0, recased: 0 };
    let removed = 0, recased = 0;
    const lines = text.split('\n').map((line) => {
      let out = line;
      // Only a BULLET can carry a bolt-on: a heading or a skills list
      // legitimately ends in a bare term.
      if (/^\s*[-*•]/.test(out)) {
        const bolt = new RegExp('\\s*,\\s*(?:with|using|including|per|to|under|and)\\s+('
          + _STANDARD + ')\\s*\\.?\\s*$', 'i');
        const m = out.match(bolt);
        if (m) { out = out.replace(bolt, '.'); removed++; }
      }
      // Whatever survived is a real mention, so write it properly.
      out = out.replace(new RegExp(_STANDARD, 'gi'), (s) => {
        const fixed = s.toUpperCase();
        if (fixed !== s) recased++;
        return fixed;
      });
      return out;
    });
    return { text: lines.join('\n'), removed, recased };
  }

  function stripPercentages(cvText) {
    if (!cvText || !_PCT.test(cvText)) return { text: cvText || '', removed: 0 };
    const N = '\\d{1,3}(?:[.,]\\d+)?\\s*(?:%|per\\s?cent|percent)';
    let removed = 0;
    const out = String(cvText).split('\n').map((line) => {
      if (!/^\s*[-•*]\s*\S/.test(line) && !/^[A-Z]/.test(line)) return line;
      if (!_PCT.test(line)) return line;
      const before = line;
      let l = line;

      // "cut X by 40%" -> "cut X". The commonest shape by far.
      l = l.replace(new RegExp(',?\\s*by\\s+(?:about\\s+|around\\s+|roughly\\s+|nearly\\s+|over\\s+|up\\s+to\\s+)?' + N, 'gi'), '');
      // "a 40% reduction" -> "a reduction"; "the 40% uplift" -> "the uplift"
      l = l.replace(new RegExp('\\b(a|an|the)\\s+' + N + '\\s+', 'gi'), '$1 ');
      // "40% faster" -> "faster"
      l = l.replace(new RegExp('\\b' + N + '\\s+(?=[a-z])', 'gi'), '');
      // "(40%)" and any remaining bare token
      l = l.replace(new RegExp('\\s*\\(\\s*' + N + '\\s*\\)', 'gi'), '');
      l = l.replace(new RegExp('\\s*' + N, 'gi'), '');

      // Tidy what the removal left behind.
      l = l.replace(/\s{2,}/g, ' ')
        .replace(/\s+([,.;:])/g, '$1')
        .replace(/,\s*,/g, ',')
        .replace(/\bby\s*([,.;:])/gi, '$1')
        .replace(/\s+(and|with|to)\s*\./gi, '.')
        .replace(/,\s*\./g, '.')
        .replace(/\s+$/, '');
      if (l !== before) removed++;
      return l;
    }).join('\n');
    return { text: out, removed };
  }

  function detectRepeatedWords(cvText) {
    const found = [];
    if (!cvText) return found;
    for (const line of String(cvText).split('\n')) {
      if (!/^\s*[-•*]\s*\S/.test(line)) continue;
      const words = (line.toLowerCase().match(/[a-z][a-z-]{3,}/g) || [])
        .filter((w) => !_STOPWORDS.has(w));
      const seen = Object.create(null);
      for (const w of words) seen[w] = (seen[w] || 0) + 1;
      for (const w of Object.keys(seen)) {
        if (seen[w] >= 2) {
          found.push({ word: w, bullet: line.trim() });
          break;   // one flag per bullet is enough to prompt a re-read
        }
      }
    }
    return found;
  }

  // Splits WORK EXPERIENCE into role blocks and sorts them by start date,
  // newest first. Dates themselves are never touched.
  function sortExperienceByStartDate(cvText) {
    const text = String(cvText || '');
    const lines = text.split('\n');
    const HEAD_RE = /^(WORK EXPERIENCE|EXPERIENCE|EMPLOYMENT(?: HISTORY)?)\s*:?\s*$/i;
    const ANY_HEAD_RE = /^[A-Z][A-Z &/]{3,}\s*:?\s*$/;

    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      if (HEAD_RE.test(lines[i].trim())) { start = i + 1; break; }
    }
    if (start < 0) return { text, sorted: false, reason: 'no experience section' };

    let end = lines.length;
    for (let i = start; i < lines.length; i++) {
      const t = lines[i].trim();
      if (t && ANY_HEAD_RE.test(t) && !HEAD_RE.test(t)) { end = i; break; }
    }

    // A block starts at a non-empty line that follows a blank line, and
    // must contain a parseable date to be sortable at all.
    const blocks = [];
    let cur = null;
    for (let i = start; i < end; i++) {
      const raw = lines[i];
      const t = raw.trim();
      if (!t) { if (cur) cur.lines.push(raw); continue; }
      const isBullet = /^([\-*\u2022]|\d+\.)\s+/.test(t);
      if (!isBullet && (!cur || cur.closed)) { cur = { lines: [raw], startAt: null, closed: false }; blocks.push(cur); }
      else if (cur) { cur.lines.push(raw); }
      if (cur && cur.startAt === null) {
        const sm = _startMonths(t);
        if (sm !== null) cur.startAt = sm;
      }
      if (cur && isBullet) cur.sawBullet = true;
      if (cur && cur.sawBullet && !isBullet && !/^([\-*\u2022]|\d+\.)/.test(t) && _startMonths(t) === null && cur.startAt !== null) {
        // A new non-bullet line after bullets begins the next role.
        cur.closed = true;
        cur = { lines: [raw], startAt: null, closed: false };
        cur.lines = [raw];
        blocks[blocks.length - 1].lines.pop();
        blocks.push(cur);
      }
    }

    const datable = blocks.filter((b) => b.startAt !== null);
    if (datable.length < 2) return { text, sorted: false, reason: 'fewer than two dated roles' };

    const before = datable.map((b) => b.startAt);
    const isDescending = before.every((v, i) => i === 0 || before[i - 1] >= v);
    if (isDescending) return { text, sorted: false, reason: 'already in start-date order' };

    const order = blocks.slice().sort((a, b) => {
      if (a.startAt === null || b.startAt === null) return 0;
      return b.startAt - a.startAt;
    });
    const body = order.map((b) => b.lines.join('\n').replace(/\s+$/, '')).join('\n\n');
    // Reassembling dropped the blank line that separated the last role
    // from the next section heading, so bullets ran straight into
    // EDUCATION and the section boundary was lost to the parser.
    const tail = lines.slice(end);
    const sep = (tail.length && tail[0].trim()) ? [''] : [];
    const out = lines.slice(0, start).concat(body.split('\n'), sep, tail).join('\n');
    return { text: out.replace(/\n{3,}/g, '\n\n'), sorted: true, roles: datable.length };
  }

  // ===================================================================
  // 5. FIRST-SIX-SECONDS CHECK
  // -------------------------------------------------------------------
  // Read the first ~12 non-empty lines of the CV (top inch on screen)
  // and check that they contain: the candidate's name, a target title
  // string, and at least one quantified proof line.  We don't auto-fix
  // here -- we report what's missing so the popup can highlight it.
  // ===================================================================

  function firstSixSecondsCheck(cvText, candidateName, jdTitle) {
    if (!cvText) return { passes: false, missing: ['cv-empty'] };
    const lines = cvText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 14);
    const top = lines.join('\n');

    const missing = [];
    if (candidateName && !top.toLowerCase().includes(String(candidateName).toLowerCase().split(' ')[0])) {
      missing.push('name');
    }
    if (jdTitle && !top.toLowerCase().includes(String(jdTitle).toLowerCase())) {
      missing.push('target-title');
    }
    if (!SCALE_WORDS.test(top)) {
      missing.push('quantified-proof');
    }
    return { passes: missing.length === 0, missing, sample: top };
  }

  // ===================================================================
  // THE SEVEN FILTERS -- A SCORECARD, NOT A SCORE
  // -------------------------------------------------------------------
  // Everything below is already measured somewhere in this file: the
  // parse guarantees, the keyword coverage, the quantification audit,
  // the six-second check. What was missing is the READOUT -- which of
  // the seven gates a rejection actually came from. Thirty-four warning
  // kinds in a list tell you what is wrong; they do not tell you which
  // wall you hit.
  //
  //   1 ATS PARSING            can the software read it at all
  //   2 HARD QUALIFICATIONS    does it satisfy the stated requirements
  //   3 KEYWORD MATCH          coverage of the posting's own terms
  //   4 SEMANTIC EVIDENCE      is the claim PROVEN in the work history,
  //                            not just listed under skills
  //   5 DISCOVERABILITY        does it surface in a recruiter search
  //   6 RECRUITER SKIM         does it survive ten seconds of a human
  //   7 MANAGER EVIDENCE       ownership, results, measurable impact
  //
  // DELIBERATELY NO OVERALL NUMBER. Jobscan says 71 and Resume Worded
  // says 55 for the same CV against the same posting, and neither is
  // what Workday computes -- an aggregate invites optimising for the
  // aggregate. A named gate with the reason it failed is actionable; a
  // number is a target.
  //
  // AND NOTHING HERE IS COVERT. No white text, no hidden keyword
  // blocks, no font tricks. Every one of those is detected by the same
  // parsers they are meant to fool, and a candidate caught doing it is
  // not screened out, they are blacklisted. The whole point is to make
  // true things legible, which beats making false things invisible.
  // ===================================================================
  // ===================================================================
  // THE SUMMARY IS ABOUT THE ROLE BEING APPLIED FOR
  // -------------------------------------------------------------------
  // A Reinsurance Analyst CV opened "Accomplished Software Engineer
  // with over 10 years of experience" -- under a headline reading
  // Reinsurance Analyst, above an employment block full of analytics.
  // The first line a human reads announced a different profession.
  //
  // summaryPersonaDrift already catches this, but only when the
  // ORIGINAL CV text is available to compare against; when the profile
  // arrives as a structured object rather than text -- which has
  // happened before and degrades silently -- the check never runs.
  // This one needs nothing but the page: the posting's own title, and
  // the first dozen words of the summary.
  //
  // It only fires on a NAMED profession that the target title does not
  // share a word with, so "Analyst with five years..." against
  // "Reinsurance Analyst" is silent, and a summary opening with
  // anything other than a job title is left alone entirely.
  const _PROFESSIONS = /\b(software engineer|data (?:analyst|engineer|scientist)|product manager|project manager|business analyst|solutions? architect|accountant|nurse|teacher|lawyer|designer|marketer|recruiter|consultant|developer|actuary|underwriter|reinsurance analyst|financial analyst|sales manager|operations manager)\b/i;

  // THE SUMMARY LEADS WITH THE WRONG TRUE TITLE.
  //
  // The summary is deliberately held to titles the history contains --
  // a separate guarantee from the headline, which carries the target
  // role. So the fault is never "that title is false"; it is that the
  // summary led with the LEAST relevant of the candidate's real
  // titles. On a Reinsurance Analyst application the page opened
  // "Accomplished Software Engineer" while "Data Analyst" sat in the
  // same history, one word from the posting.
  //
  // So this warns only when BOTH hold: the opening profession shares
  // no word with the target role, AND another title the candidate
  // genuinely holds is closer to it. Nothing is rewritten -- choosing
  // how to position yourself is a judgement, and the suggestion names
  // the better title rather than guessing at the sentence.
  function summaryNamesAnotherProfession(cvText, jdTitle) {
    const title = normaliseJobTitle(jdTitle);
    if (!title || !cvText) return null;
    const lines = String(cvText).split('\n');
    const at = lines.findIndex((l) => SUMMARY_HEADER_RE.test(l.trim()));
    if (at === -1) return null;
    const opening = String(lines[at + 1] || '').split(/\s+/).slice(0, 14).join(' ');
    if (!opening) return null;
    // A SUMMARY THAT LEADS WITH THE TARGET IS NOT MIS-POSITIONED.
    //
    // This check is about what the first line ANNOUNCES. An opening of
    // "Reinsurance Analyst candidate with a background as a Software
    // Engineer" announces the right profession and then says, truthfully,
    // where the candidate is coming from. Matching the first profession
    // anywhere in fourteen words read that as a Software Engineer
    // opening and told the owner to fix a sentence that was already
    // doing the thing this exists to ask for.
    if (new RegExp('^\\s*' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(opening)) {
      return null;
    }
    const m = opening.match(_PROFESSIONS);
    if (!m) return null;
    const claimed = m[0];
    const words = (s) => String(s).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
    const titleWords = words(title);
    const overlap = (s) => words(s).filter((w) => titleWords.indexOf(w) !== -1).length;
    if (overlap(claimed) > 0) return null;      // already the right family

    // The titles the history actually contains: the line after each
    // company, inside the experience block.
    let inExp = false;
    const held = [];
    for (const raw of lines) {
      const l = raw.trim();
      if (_EXP_HEAD.test(l)) { inExp = true; continue; }
      if (_ANY_HEAD.test(l)) { inExp = false; continue; }
      if (!inExp || !l || /^[-•*]/.test(l)) continue;
      if (ROLE_DATE_RE.test(l) || /\b(?:19|20)\d{2}\b/.test(l)) continue;
      if (_TITLE_WORD.test(l) && l.split(/\s+/).length <= 7 && l.indexOf('\t') === -1) {
        const clean = l.replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (clean && held.indexOf(clean) === -1) held.push(clean);
      }
    }
    let better = null;
    for (const h of held) {
      if (overlap(h) > 0 && h.toLowerCase() !== claimed.toLowerCase()) { better = h; break; }
    }
    if (!better) return null;                   // nothing closer to suggest
    return { claimed, title, better };
  }


  // ===================================================================
  // A SUMMARY THAT IS TRUE, SPECIFIC, AND ABOUT THIS APPLICATION
  // -------------------------------------------------------------------
  // A generated CV opened:
  //
  //   "Manager of Payroll Operations with a strong background in team
  //    leadership and operational excellence, ensuring compliance and
  //    accuracy in payroll delivery across multi-country environments."
  //
  // Two separate faults in twenty-eight words.
  //
  // IT IS NOT TRUE. The employment block underneath reads Software
  // Engineer, AI Product Manager, Solutions Architect, Data Analyst.
  // The candidate has never managed payroll operations. Every resume
  // parser reads the first line of a summary as a claim about the
  // person, and a recruiter who reads both sees someone describing a
  // job they have not held.
  //
  // AND IT SAYS NOTHING. "Strong background", "operational excellence",
  // "ensuring compliance and accuracy" -- no employer, no number, no
  // year, nothing a screener can check or remember. It is the shape of
  // a summary with the content removed, and it reads as generated,
  // which is its own penalty.
  //
  // So the summary is judged on both, and rebuilt from FACTS when it
  // fails either: the titles the history contains, the years it spans,
  // the employers in it, the requirements of this posting the CV
  // genuinely satisfies, and the strongest quantified thing the
  // candidate has actually done. Nothing in the rebuilt sentence comes
  // from anywhere but the document it is summarising.
  // ===================================================================

  // A profession named in an opening clause, e.g. "Manager of Payroll
  // Operations with...", "Accomplished Software Engineer who...".
  function _openingProfession(sentence) {
    const opening = String(sentence || '').split(/\s+/).slice(0, 14).join(' ');
    const known = opening.match(_PROFESSIONS);
    if (known) return known[0];
    // A CLOSED LIST CANNOT CATCH THE TITLE THAT WAS ACTUALLY INVENTED.
    //
    // _PROFESSIONS names twenty-odd disciplines, and the fabrication
    // that prompted all of this -- "Manager of Payroll Operations" --
    // is in none of them. So the check that exists to catch an unheld
    // title did not fire on the clearest example of one, and it was
    // only the separate "says nothing checkable" test that caught the
    // sentence at all. Give the same summary one figure and it would
    // have shipped.
    //
    // The generic reading takes whatever sits before the first "with",
    // "working", "who" or comma, provided it contains a title noun --
    // the same detector used to read titles out of the employment
    // block, so both halves of the comparison are found the same way.
    const head = opening.split(/\s+(?:with|working|who|that|bringing|delivering|specialis|specializ)/i)[0]
      .replace(/[,.;:].*$/, '')
      .replace(/^(?:an?|the|accomplished|experienced|seasoned|senior|highly|proven|results[- ]driven|dynamic|motivated)\s+/i, '')
      .trim();
    if (!head || head.split(/\s+/).length > 6) return '';
    return _TITLE_WORD.test(head) ? head : '';
  }


  // ── A SUMMARY THAT IS TRUE, CHECKABLE, AND STILL NOT ENGLISH ────────
  //
  // The two tests in repairSummary judge CONTENT: does it claim a
  // profession the history does not hold, and does it say anything a
  // screener can check. A sentence can pass both and still be
  // unreadable, and one did, on a live application:
  //
  //   "AI Product Manager working across compliance and end-to-end.
  //    Impression reporting, cutting the overnight run from six hours
  //    to under one hour; replaced a 40-tab Excel reporting pack with
  //    a Power BI and Tableau suite."
  //
  // Every fact in it is true and it carries three figures, so neither
  // test fired. It is still the first thing a recruiter reads, and
  // "working across compliance and end-to-end" has no object while
  // "Impression reporting, cutting the overnight run" has no verb.
  //
  // The checks below are deliberately narrow, because the accepted CV
  // voice IS elliptical. "Software engineer with nine years across
  // three employers." has no finite verb and is correct. "Trained 24
  // analysts in SQL and Power BI." has no subject and is correct. Only
  // these three shapes are faults.

  // A modifier standing where a noun is required: "across compliance
  // and end-to-end", "with day-to-day". Closed and dull on purpose --
  // these are the words this generator actually reaches for.
  const _DANGLING_MODIFIER = /\b(?:and|across|with|in|on|for|through|of)\s+(?:the\s+)?(?:end[-\s]?to[-\s]?end|day[-\s]?to[-\s]?day|cross[-\s]?functional|best[-\s]?in[-\s]?class|hands[-\s]?on|fast[-\s]?paced|high[-\s]?level|full[-\s]?stack|end[-\s]?user)\s*(?=[.,;:]|$)/i;

  // Verbs a CV summary actually uses in a finite form. A clause with a
  // gerund and none of these has no verb at all.
  //
  // The present-tense entries are -s FORMS ONLY. "Run", "lead", "build",
  // "hold", "cover" and "drive" are all ordinary nouns, and accepting
  // the bare form meant "cutting the overnight run" contained a verb:
  // the verbless test then passed the exact sentence it was written
  // for. A bare present-tense verb needs a plural subject, which this
  // elliptical voice almost never has.
  const _FINITE_VERB = /\b(?:is|are|was|were|has|have|had|will|would|can|could|does|do|did|brings|holds|leads|runs|owns|builds|delivers|manages|supports|drives|spans|covers|combines|specialises|specializes|built|led|ran|delivered|rebuilt|replaced|trained|automated|reduced|raised|designed|developed|managed|owned|established|authored|chaired|mentored|integrated|defined|collected|redesigned|architected|acted|held|rewrote|shipped|launched|migrated|introduced|negotiated|resolved|improved|created|produced|maintained|coordinated|oversaw)\b/i;

  /**
   * A clause whose only verb is a participle: "Impression reporting,
   * cutting the overnight run from six hours to under one hour".
   *
   * Requires the noun-phrase-then-participle shape AND the absence of
   * any finite verb, so an ordinary sentence that merely contains a
   * gerund is untouched.
   */
  function _isVerbless(clause) {
    const s = String(clause || '').trim();
    if (!s) return false;
    if (_FINITE_VERB.test(s)) return false;
    return /^[A-Z][A-Za-z]*(?:\s+[A-Za-z]+){0,4},\s+\w+ing\b/.test(s);
  }

  /**
   * Is this summary ungrammatical in one of the ways that recur?
   *
   * Clauses are split on semicolons as well as sentence ends, because
   * the fault in the reported summary was the half BEFORE the
   * semicolon: "Impression reporting, cutting the overnight run ...;
   * replaced a 40-tab Excel pack". The second half is a fine CV clause
   * and carried a finite verb, which hid the fragment in front of it.
   *
   * A semicolon is NOT itself a fault. "Cut the month-end close from
   * nine working days to three; rebuilt the credit risk suite" is
   * parallel ellipsis, which is how a strong summary is written, and is
   * exactly what the rebuilder below composes on purpose.
   */
  function summaryReadsBroken(sentence) {
    const s = String(sentence || '').trim();
    if (!s) return '';
    if (_DANGLING_MODIFIER.test(s)) return 'dangling';
    for (const clause of s.split(/(?<=[.!?])\s+|;\s+/)) {
      if (_isVerbless(clause)) return 'verbless';
    }
    return '';
  }

  const _MONTHS_RE = '(?:January|February|March|April|May|June|July|August|September'
    + '|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)';
  const _STARTS_WITH_DATE = new RegExp('^\\s*(?:' + _MONTHS_RE + '\\b|\\d{1,2}[/-]|(?:19|20)\\d{2}\\b)', 'i');
  const _DATE_START = new RegExp('\\s+(?:' + _MONTHS_RE + '\\b|\\d{2}/|(?:19|20)\\d{2}\\b)', 'i');
  const _MONTH_ONLY = new RegExp('^\\s*' + _MONTHS_RE + '\\s*$', 'i');
  const _SPELLED_NUMBER = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion)\b/i;

  /** Titles, employers and the span the experience block actually states. */
  function _historyFacts(cvText) {
    const lines = String(cvText || '').split('\n');
    const titles = [], companies = [], years = [], achievements = [];
    // Which role each achievement sits under, 0 for the most recent, and
    // that role's title: the summary prefers recent work in a related role.
    const roleOf = new Map();
    let role = -1, roleTitle = '';
    let inExp = false, ongoing = false, pending = '', firstMonth = Infinity;
    for (const raw of lines) {
      const l = raw.trim();
      if (_EXP_HEAD.test(l)) { inExp = true; continue; }
      if (_ANY_HEAD.test(l)) { inExp = false; continue; }
      if (!inExp || !l) continue;
      if (/^[-•*]/.test(l)) {
        // A NUMBER SPELLED OUT IS STILL A NUMBER. "Cut the month-end
        // cycle from nine working days to three" is the strongest
        // sentence on some CVs and carries no digit at all, so a
        // digits-only test threw it away before it could be considered.
        if (/\d/.test(l) || _SPELLED_NUMBER.test(l)) {
          const a = l.replace(/^[-•*]\s*/, '').trim();
          achievements.push(a);
          if (!roleOf.has(a)) roleOf.set(a, { role: Math.max(0, role), title: roleTitle });
        }
        continue;
      }
      const found = l.match(/\b(19|20)\d{2}\b/g);
      if (found) {
        role++;
        roleTitle = _TITLE_WORD.test(l.split(_DATE_START)[0]) ? l.split(_DATE_START)[0].replace(/[\s|,]+$/, '').trim() : '';
        for (const y of found) years.push(parseInt(y, 10));
        const fd = /(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|(\d{1,2})\/)?\b((?:19|20)\d{2})\b/i.exec(l);
        if (fd) firstMonth = Math.min(firstMonth, +fd[3] * 12 + (fd[1] ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(fd[1].toLowerCase()) / 3 : fd[2] ? +fd[2] - 1 : 0));
        if (/present|current/i.test(l)) ongoing = true;
        // "Meta January 2023 - Present" -- the employer is whatever sits
        // in front of the first month or year. A line that STARTS with
        // one is a bare date line and names no employer: taking the
        // text before the date there produced companies called "August"
        // and "January", which then appeared in the summary as places
        // this person had worked.
        if (_STARTS_WITH_DATE.test(l)) {
          if (pending && !_MONTH_ONLY.test(pending) && companies.indexOf(pending) === -1) {
            companies.push(pending);
          }
          pending = '';
          continue;
        }
        const company = l.split(_DATE_START)[0].replace(/\s*[|,]\s*$/, '').trim();
        if (company && !_MONTH_ONLY.test(company)
          && company.split(/\s+/).length <= 5 && companies.indexOf(company) === -1) {
          companies.push(company);
        }
        pending = '';
        continue;
      }
      if (_TITLE_WORD.test(l) && l.split(/\s+/).length <= 7) {
        // "Software Engineer\tDublin, Ireland": the place after the tab is not the title.
        const clean = l.split('\t')[0].replace(/\s*\([^)]*\)\s*$/, '').trim();
        if (clean && titles.indexOf(clean) === -1) titles.push(clean);
        if (!roleTitle) roleTitle = clean.split('\t')[0].trim();
        continue;
      }
      // A plain line inside the experience block, before a date line:
      // the layout where the employer sits on its own row. Held until
      // the date line confirms it, so a stray sentence is not banked.
      if (l.split(/\s+/).length <= 5) pending = l.replace(/\s*[|,]\s*$/, '').trim();
    }
    let span = 0;
    if (years.length) {
      const from = Math.min.apply(null, years);
      const today = new Date();
      // Still working: in whole years since the first month, not calendar years.
      span = Math.max(0, ongoing ? Math.floor((today.getFullYear() * 12 + today.getMonth() - firstMonth) / 12) : Math.max.apply(null, years) - from);
    }
    return { titles, companies, years: span, achievements, roleOf };
  }

  function _spellNumber(n) {
    const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
      'eight', 'nine', 'ten', 'eleven', 'twelve'];
    return words[n] || String(n);
  }

  /**
   * Judge the summary, and rebuild it from the document's own facts
   * when it is untrue or empty. Returns the unchanged text otherwise.
   */
  function repairSummary(cvText, opts) {
    const o = opts || {};
    const text = String(cvText || '');
    const lines = text.split('\n');
    const at = lines.findIndex((l) => SUMMARY_HEADER_RE.test(l.trim()));
    if (at === -1) return { text, rebuilt: false };
    const current = String(lines[at + 1] || '').trim();
    if (!current || _ANY_HEAD.test(current)) return { text, rebuilt: false };

    const facts = _historyFacts(text);
    if (!facts.titles.length) return { text, rebuilt: false };

    const wordsOf = (s) => String(s).toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
    const held = facts.titles;
    const heldBlob = held.join(' | ').toLowerCase();

    // (a) Does the opening claim a profession the history does not contain?
    const claimed = _openingProfession(current);
    let untrue = '';
    if (claimed) {
      const cw = wordsOf(claimed);
      const contained = cw.length > 0 && cw.every((w) => heldBlob.indexOf(w) !== -1);
      if (!contained) untrue = claimed;
    }

    // (b) Does it say anything a screener can check? A figure. Adjectives
    // are not substance.
    //
    // TWO THINGS THIS TEST USED TO GET WRONG, BOTH OF WHICH WOULD NOW
    // DESTROY A GOOD SUMMARY RATHER THAN A BAD ONE.
    //
    // It counted an EMPLOYER NAME as substance. That was written before
    // employer names were understood as a prestige signal to keep OUT
    // of the summary, so the test was rewarding the very thing the
    // rebuild removes -- and a correctly written summary, carrying no
    // employer, looked hollow for exactly the reason it was right.
    //
    // And it demanded a DIGIT. "Cut the month-end close from nine
    // working days to three" is the strongest sentence on the page and
    // contains no numeral at all. With the tailoring service now
    // enforcing this same shape before it responds, a spelled-out
    // figure is what a conforming summary will often carry -- so a
    // digits-only test would have this pass tearing down good server
    // output and rebuilding it from scratch, every time.
    const hollow = !/\d/.test(current) && !_SPELLED_NUMBER.test(current);

    // (c) Is it English? True and checkable is not the same as readable,
    // and the summary that prompted this was both and neither.
    const broken = summaryReadsBroken(current);

    if (!untrue && !hollow && !broken) return { text, rebuilt: false };

    // ---- rebuild, from this document and nothing else ---------------
    // THE OVERLAP HAS TO BE ON A WORD THAT MEANS SOMETHING.
    //
    // A payroll posting is "Manager, Payroll Operations", and the only
    // held title sharing a word with it was "AI Product Manager" --
    // matched on "manager", which half the job titles in the world
    // contain. The summary then opened by calling an engineer an AI
    // product manager on a payroll application, and paired it with an
    // achievement from a different role entirely.
    //
    // A rank word is not evidence of a match. With none left to match
    // on, the lead stays the CURRENT role, which is the conventional
    // choice and the one a reader expects.
    const GENERIC_TITLE_WORD = new Set(['manager', 'senior', 'junior', 'lead', 'principal',
      'staff', 'head', 'chief', 'director', 'officer', 'specialist', 'associate',
      'assistant', 'executive', 'consultant', 'analyst', 'engineer', 'coordinator',
      'administrator', 'supervisor', 'team', 'global', 'group', 'deputy']);
    const target = normaliseJobTitle(o.jdTitle || '');
    const targetWords = wordsOf(target).filter((w) => !GENERIC_TITLE_WORD.has(w));
    const overlap = (s) => wordsOf(s).filter((w) => targetWords.indexOf(w) !== -1).length;
    let lead = held[0];
    let best = 0;
    for (const h of held) {
      const score = overlap(h);
      if (score > best) { best = score; lead = h; }
    }

    // ── WHAT THE SUMMARY DELIBERATELY LEAVES OUT ──────────────────────
    //
    // A first version of this built "Software Engineer with nine years
    // across Meta, SolimHealth and Accenture." Everything in it was
    // true and three of its four ingredients were bias levers.
    //
    //   EMPLOYER NAMES are a prestige signal. Meta triggers a halo,
    //   SolimHealth means nothing to anyone, and putting them in the
    //   first line invites a judgement about where someone has worked
    //   before any judgement about what they did. They are already in
    //   the employment block two inches below, so nothing is lost by
    //   leaving them out of the sentence that frames everything.
    //
    //   TOTAL YEARS is an age proxy, and age is among the most
    //   documented biases in hiring. It is also redundant: the dates
    //   are on the page.
    //
    //   PLACE NAMES carry nationality and relocation assumptions.
    //
    // The mechanism underneath all three is the same. Bias operates on
    // AMBIGUITY -- wherever a reader has to infer, they infer from what
    // they already believe. A summary that hands over verifiable work
    // leaves less room to fill in. So this one carries the discipline,
    // the scope of the work, and outcomes with numbers on them, and it
    // carries no adjective about the person at all: no "accomplished",
    // no "strong background", no "results-driven". Those are where a
    // reader's priors do the writing.
    const parts = [];
    let opener = lead;

    // THE SKILLS LINE IS NOT EVIDENCE OF DOING THE WORK.
    //
    // A first version tested the whole document, so "payroll" -- which
    // the coverage pass had just written into the skills section --
    // came back as something this candidate "covers", and the rebuilt
    // summary reintroduced exactly the claim it had been written to
    // remove. A term earns a place in the summary only if the
    // EXPERIENCE does it: the roles, the employers and the bullets. The
    // skills section is a list of words; the experience is the work.
    // Excluding everything except the experience block was not enough:
    // the HEADLINE under the name carries the posting's title, so
    // "payroll" was still found -- in the line whose whole purpose is
    // to name the job being applied for. Only the experience counts.
    const evidence = (() => {
      const src = text.split('\n');
      const out = [];
      let inExp = false;
      for (const raw of src) {
        const l = raw.trim();
        if (_EXP_HEAD.test(l)) { inExp = true; continue; }
        if (_ANY_HEAD.test(l)) { inExp = false; continue; }
        if (inExp) out.push(raw);
      }
      return out.join('\n');
    })();

    // The posting's own requirements that this CV genuinely satisfies,
    // in the posting's words. Never a requirement it does not.
    const asked = (o.jobKeywords && (o.jobKeywords.all || o.jobKeywords)) || [];
    const TX = (typeof global !== 'undefined' && global.KeywordTaxonomy)
      || (typeof window !== 'undefined' && window.KeywordTaxonomy) || null;
    const covered = [];
    for (const term of (Array.isArray(asked) ? asked : [])) {
      const label = TX && TX.canonical ? TX.canonical(term) : String(term);
      if (covered.length >= 3) break;
      if (!label || covered.indexOf(label) !== -1) continue;
      // "Working across Communication, Grafana and Prometheus" lists a
      // trait as if it were a system. The scope clause names what the
      // work was done ON; soft skills belong to the bullets that show
      // them, not to this list.
      if (_SOFT_VOCAB.test(String(label).trim())) continue;
      const present = TX && TX.appearsIn ? TX.appearsIn(evidence, term)
        : evidence.toLowerCase().indexOf(String(term).toLowerCase()) !== -1;
      // The label's own casing: "SQL" and "Power BI" are not "sql" and
      // "power bi", and a summary that lower-cases them looks careless
      // in the line that is supposed to look most deliberate.
      if (present) covered.push(label);
    }
    // The opener is assembled at the end, once the outcomes are known:
    // see below.

    // WHAT HAPPENED, WITH THE NUMBER ON IT.
    //
    // Two outcomes rather than one where the space allows, because a
    // single figure reads as the one good thing and a pair reads as a
    // pattern. Preferred by magnitude -- a bullet carrying a currency
    // amount, a percentage or a multi-digit count says more than one
    // that happens to contain a 3.
    // RELEVANCE OUTRANKS SIZE.
    //
    // Scoring on the figure alone put "Trained 24 analysts across the
    // London and Belfast offices in SQL and Power BI" on a Staff
    // Software Engineer application -- true, quantified, and about a
    // different job. A summary whose two halves are about different
    // disciplines reads as assembled, which is what it is. A bullet
    // that touches something the POSTING asked for is worth more than a
    // bigger number about something it did not.
    const relevance = (cut) => {
      // Scored on the whole bullet: trimming "...by rebuilding the PySpark
      // and Presto pipeline" off the sentence took "pipeline" out of the
      // count, and the result lost to one about another discipline.
      const stem = String(cut || '').replace(/[\s.;,]+$/, '');
      const a = (facts.achievements || []).find((x) => stem && x.indexOf(stem) === 0) || cut;
      let hits = 0;
      for (const term of (Array.isArray(asked) ? asked : [])) {
        const present = TX && TX.appearsIn ? TX.appearsIn(a, term)
          : a.toLowerCase().indexOf(String(term).toLowerCase()) !== -1;
        if (present) hits++;
      }
      return Math.min(hits, 2) * 4;
    };
    // A LONG BULLET STILL HAS A GOOD FIRST CLAUSE IN IT.
    //
    // Only two of this CV's seven quantified bullets were short enough
    // to use, so the choice was made from a pool of two and relevance
    // could not win. A bullet is written to be read whole on its own
    // line; its opening clause is the claim, and the rest is the
    // supporting detail the employment block already carries.
    // Clause boundaries, in the order a sentence actually breaks at. A
    // comma is the cleanest, but plenty of strong bullets carry their
    // supporting detail after "by", "which" or "replacing" with no
    // punctuation at all -- and a bullet that cannot be cut is a bullet
    // that loses its place to a shorter, weaker one.
    const _CUTS = [', ', '; ', ' by ', ' which ', ' that ', ' replacing ', ' while ', ' after '];
    const shorten = (a, limit) => {
      const max = limit || 170;
      if (a.length <= max) return a;
      const head = a.slice(0, max);
      let cut = -1;
      for (const mark of _CUTS) {
        const at = head.lastIndexOf(mark);
        if (at > cut) cut = at;
      }
      if (cut < 45) return '';
      // " by replacing a manual rebuild" cuts at " replacing ", which
      // leaves the sentence ending on "by". Any function word left
      // dangling at the cut goes with it.
      return head.slice(0, cut)
        .replace(/[\s,;:-]+$/, '')
        .replace(/\s+(?:by|which|that|while|after|and|with|for|to|in|on|of|from|a|an|the)$/i, '')
        .trim();
    };
    // A TIGHT VERSION OF EACH, FOR WHEN TWO HAVE TO FIT.
    //
    // Two outcomes read as a pattern and one reads as an anecdote, but
    // two full-length bullets do not fit two rendered lines. So each
    // outcome also has a first-clause form: the claim without the
    // supporting detail the employment block already carries. The pair
    // is preferred whenever the tight forms fit, because the second
    // figure is worth more than the first one's trailing clause.
    const tight = (a) => {
      // The FIRST clause boundary, searched across the whole sentence
      // rather than inside the first ninety characters. A bullet whose
      // opening claim runs to ninety-nine characters -- "...for a GBP
      // 2.6bn consumer lending portfolio" -- had no boundary in the
      // window, so it kept its full length, could not fit beside a
      // second outcome, and lost its place to a shorter sentence
      // carrying a far smaller number. The magnitude is the thing worth
      // keeping; the trailing clause is not.
      let at = -1;
      for (const mark of _CUTS) {
        const found = a.indexOf(mark);
        if (found >= 45 && found <= 110 && (at === -1 || found < at)) at = found;
      }
      if (at !== -1) {
        return a.slice(0, at).replace(/[\s,;:-]+$/, '')
          .replace(/\s+(?:by|which|that|while|after|and|with|for|to|in|on|of|from|a|an|the)$/i, '')
          .trim();
      }
      const cut = shorten(a, 92);
      return (cut && cut.length >= 45) ? cut : a;
    };
    // RECENT WORK IN A RELATED ROLE FIRST (5 Nov). A Full Stack Engineer
    // summary led with "moved four delivery teams to daily deployment" and
    // "replaced a 40-tab Excel pack with Power BI" (an architect's and an
    // analyst's results) over the current engineering role. The posting's
    // terms still count most; then the role's fit to the target title,
    // then how recent it is, then the figures.
    const FAMILY = [/engineer|developer|programmer|sre|devops/, /architect/, /analyst|scientist/, /product|program|project/, /design/, /sales|account|business development/, /consult/, /market/, /recruit|talent|people|hr\b/];
    const familyOf = (t) => FAMILY.findIndex((re) => re.test(String(t || '').toLowerCase()));
    const targetFamily = familyOf(o.jdTitle || '');
    const roleInfo = (a) => {
      const m = facts.roleOf && facts.roleOf.get ? facts.roleOf : null;
      if (!m) return null;
      for (const [full, info] of m) if (full === a || full.indexOf(a) === 0) return info;
      return null;
    };
    const placeWeight = (a) => {
      const info = roleInfo(a);
      if (!info) return 0;
      // Tie-breakers: never enough to outrank a requirement or a figure.
      const fit = targetFamily !== -1 && familyOf(info.title) === targetFamily ? 1 : 0;
      return (fit + Math.max(0, 2 - info.role) * 0.5) / 100;
    };
    const weigh = (a) => placeWeight(a) + (
        // SCALE IS THE DIFFERENTIATOR.
        //
        // Everyone applying has done things. What separates a shortlist
        // from a pile is the SIZE of what somebody operated on -- a
        // GBP 2.6bn portfolio, billions of requests a day, 47 services,
        // 24 analysts. A screener remembers a magnitude; they do not
        // remember "improved efficiency". So a bullet carrying scale
        // outranks one carrying a bare two-digit count, and a bullet
        // carrying a DELTA -- from nine days to three -- outranks both,
        // because it states the before as well as the after.
      relevance(a)
        + (/\bfrom\b[^.]{0,40}\bto\b/i.test(a)
          && (/\d/.test(a) || _SPELLED_NUMBER.test(a)) ? 4 : 0)
        + (/[£$€]\s?\d|\b\d+(?:\.\d+)?\s?(?:bn|billion|m\b|million|k\b)/i.test(a) ? 3 : 0)
        + (/\b(?:billions|millions|thousands)\b/i.test(a) ? 3 : 0)
        + (/\d+\s?%/.test(a) ? 2 : 0)
        + (/\b\d{2,}\b/.test(a) ? 1 : 0)
    );
    const scored = facts.achievements
      // NOT .map(shorten): map passes the INDEX as the second argument,
      // which arrived as the character limit and truncated every bullet
      // to nothing.
      .map((a) => shorten(a))
      .filter((a) => a && a.length >= 40 && a.length <= 170
        && (/\d/.test(a) || _SPELLED_NUMBER.test(a)))
      .map((a) => ({ text: a, weight: weigh(a) }))
      .sort((a, b) => (b.weight - a.weight) || (a.text.length - b.text.length));
    // A PAIR BEATS ONE LONG ONE.
    //
    // Greedily taking the highest-weighted bullet first filled the
    // budget with a single 168-character sentence and left no room for
    // a second. Two outcomes read as a pattern; one reads as the one
    // good thing that happened. So the best-scoring COMBINATION that
    // fits is chosen, rather than the best-scoring first item.
    // Reserve exactly what the opening line will take. Where the
    // posting's requirements supply the scope the sentence is already
    // known; only the fallback path below is unknown at this point, and
    // it is bounded by the same shape.
    const openerLen = covered.length >= 2
      ? (lead + ' working across ' + covered.slice(0, 3).join(', ')).length + 6
      : lead.length + 46;
    const budget = 215 - openerLen;
    const top = scored.slice(0, 8);
    const lower = (a) => a.charAt(0).toLowerCase() + a.slice(1);
    // TWO OUTCOMES, ONE SENTENCE.
    //
    // Written as two full stops the pair reads as bullets that escaped
    // into the summary. Joined with a semicolon it reads as one claim
    // with two pieces of evidence, which is how a strong summary is
    // actually written -- and it costs three characters instead of two
    // sentence openings.
    const join = (picks) => picks.length === 2
      ? tight(picks[0].text).replace(/\s*\.\s*$/, '') + '; '
        + lower(tight(picks[1].text).replace(/\s*\.\s*$/, '')) + '.'
      : picks[0].text.replace(/\s*\.\s*$/, '') + '.';
    // Different work, not the same story twice. Two bullets that share
    // most of their words are one outcome told twice, and the second
    // spends the budget for nothing.
    const distinct = (a, b) => {
      const wa = new Set(String(a).toLowerCase().match(/[a-z]{5,}/g) || []);
      const wb = String(b).toLowerCase().match(/[a-z]{5,}/g) || [];
      const shared = wb.filter((w) => wa.has(w)).length;
      return shared < Math.max(2, Math.min(wa.size, wb.length) * 0.5);
    };
    let bestPick = null, bestScore = -1;
    for (let i = 0; i < top.length; i++) {
      // Full first; the tight form when the full will not fit. Without
      // this a 168-character bullet carrying "GBP 2.6bn" lost outright
      // to a 65-character one about twelve dashboards, purely on length.
      const full = join([top[i]]);
      if (full.length + 1 <= budget && top[i].weight > bestScore) {
        bestPick = [top[i]]; bestScore = top[i].weight;
      } else {
        const cut = { text: tight(top[i].text), weight: weigh(tight(top[i].text)) };
        if (join([cut]).length + 1 <= budget && cut.weight > bestScore) {
          bestPick = [cut]; bestScore = cut.weight;
        }
      }
      for (let j = 0; j < top.length; j++) {
        if (j === i || !distinct(top[i].text, top[j].text)) continue;
        // A second outcome about nothing the posting asks for, beside one
        // that is, reads as assembled: "moved four delivery teams...;
        // replaced a 40-tab Excel pack" on a Full Stack Engineer CV (5 Nov).
        if (top.some((x) => relevance(x.text) > 0) && (relevance(top[i].text) === 0 || relevance(top[j].text) === 0)) continue;
        const pair = join([top[i], top[j]]);
        // SCORED ON WHAT IS ACTUALLY EMITTED. The pair is written in
        // its tight form, and tightening can cut the very figure the
        // bullet was chosen for -- so a pair was once picked on the
        // strength of a "£2.6bn" that the trimmed sentence no longer
        // contained. Both halves are weighed as they will appear.
        const score = weigh(tight(top[i].text)) + weigh(tight(top[j].text)) + 1;
        if (pair.length + 1 <= budget && score > bestScore) {
          bestPick = [top[i], top[j]]; bestScore = score;
        }
      }
    }
    // ── THE OPENING LINE IS THE ONE THAT DECIDES ─────────────────────
    //
    // A screener gives a summary a few seconds. "AI Product Manager."
    // on its own is a category label -- it says what to file this under
    // and gives no reason to read the next line, which is the
    // definition of a summary that gets skimmed past.
    //
    // Where the posting's own requirements are evidenced by the
    // experience, those are the scope: they are what this reader is
    // looking for, in their words, and they are true. Where NONE are --
    // which is what happens on a role outside the candidate's field --
    // the scope is taken from the outcomes themselves rather than left
    // blank, so the line still says what this person works on.
    // WHERE THE POSTING'S REQUIREMENTS ARE NOT EVIDENCED, SAY NOTHING.
    //
    // A version of this filled the gap by lifting noun phrases out of
    // the chosen bullets, and produced "AI Product Manager working
    // across Audit, PySpark and Presto pipeline and behind impression
    // reporting." Every fragment came from the CV and the sentence was
    // gibberish -- worse than the bare title it was written to improve,
    // and exactly the kind of line a reader stops at for the wrong
    // reason. A scope clause is only written when the posting's own
    // requirements supply it; otherwise the outcomes carry the sentence
    // on their own, which they do perfectly well.
    const scope = covered.slice(0, 3);
    if (scope.length >= 2) {
      opener += ' working across ' + scope.slice(0, -1).join(', ')
        + ' and ' + scope[scope.length - 1];
    }
    // One term reads worse than none -- "AI Product Manager working in
    // audit" names a scope narrower than the job and invites the
    // question of what else there is. Two or more reads as a remit.
    parts.push(opener.replace(/\s+/g, ' ').trim() + '.');
    if (bestPick) parts.push(join(bestPick));

    const rebuilt = parts.join(' ').replace(/\s+/g, ' ').trim();

    // NEVER REPLACE A SENTENCE WITH A WORSE ONE.
    //
    // A false claim has to go whatever replaces it. But "says nothing
    // checkable" is a quality judgement, and on a CV with one employer
    // and no quantified bullet the rebuild came out at forty-two
    // characters -- shorter and thinner than the sentence it was
    // deleting. So the hollow path has to earn the swap: the
    // replacement must be a real summary, and must actually carry the
    // substance the original was missing.
    // This holds for the untrue path too. A false opening has to go --
    // but swapping "Experienced Software Engineer..." for a
    // forty-two-character line naming one employer and no achievement
    // trades one bad summary for another, and the CV is no better off.
    // Where the document cannot supply a stronger sentence, the
    // separate summary-names-another-profession warning names the
    // closer true title and leaves the writing to its author.
    // "from six hours to under one" is a quantified outcome with no
    // digit in it. Requiring a numeral here threw away a perfectly good
    // rebuild and left the empty sentence standing.
    const substantial = rebuilt.length >= 100
      && (/\d/.test(rebuilt) || _SPELLED_NUMBER.test(rebuilt));
    if (!substantial) return { text, rebuilt: false, couldNotImprove: true };
    // And the replacement has to be English itself. A rebuild that
    // trips the same reading tests is not an improvement on a sentence
    // that trips them, however true its facts are.
    if (summaryReadsBroken(rebuilt)) {
      return { text, rebuilt: false, couldNotImprove: true };
    }

    lines[at + 1] = rebuilt;
    return {
      text: lines.join('\n'), rebuilt: true,
      reason: untrue ? 'untrue' : (broken || 'hollow'),
      claimed: untrue, was: current, now: rebuilt,
    };
  }

  function scoreSevenFilters({ cvText, jdText, jdTitle, jobKeywords, warnings }) {
    const cv = String(cvText || '');
    const warned = (kind) => (warnings || []).find((w) => w && w.kind === kind);
    const filters = [];
    const add = (id, name, issues, note) => {
      const fails = issues.filter((i) => i && i.fatal).length;
      const weaks = issues.filter((i) => i && !i.fatal).length;
      filters.push({
        id, name,
        status: fails ? 'fail' : (weaks ? 'weak' : 'pass'),
        reasons: issues.filter(Boolean).map((i) => i.why),
        note: note || '',
      });
    };
    const iss = (cond, why, fatal) => (cond ? { why, fatal: !!fatal } : null);

    // 1. ATS PARSING
    add('ats-parsing', 'ATS parsing', [
      iss(!_EXP_HEAD_MULTILINE.test(cv), 'no recognisable experience heading', true),
      iss(!!warned('missing-standard-headers'),
        'non-standard section headings: ' + ((warned('missing-standard-headers') || {}).missing || []).join(', ')),
      iss(!!warned('mixed-date-formats'), 'date formats are inconsistent between roles'),
      iss(/\t.*\t/.test(cv), 'a line carries more than one tab, which reads as extra columns'),
    ]);

    // 2. HARD QUALIFICATIONS
    const yearsW = warned('years-inflated');
    add('hard-qualifications', 'Hard qualifications', [
      iss(!!yearsW, 'the years figure is not supported by the dates on the page', true),
      iss(!/^EDUCATION$/im.test(cv), 'no education section for a requirement check to read'),
      // A degree named in the posting that the page never states.
      iss(/\b(bachelor|master|degree|bsc|msc|phd)\b/i.test(String(jdText || ''))
        && !/\b(bachelor|master|bsc|msc|phd|b\.?a\b|m\.?a\b|b\.?eng|m\.?eng)\b/i.test(cv),
        'the posting asks for a degree and the page never names one', true),
    ]);

    // 3. KEYWORD MATCH
    const kws = _flatKeywords(jobKeywords).map((k) => String(k || '').trim()).filter((k) => k.length > 2);
    const lower = cv.toLowerCase();
    const hit = kws.filter((k) => lower.indexOf(k.toLowerCase()) !== -1);
    const cover = kws.length ? Math.round((hit.length / kws.length) * 100) : null;
    add('keyword-match', 'Keyword match', [
      iss(cover !== null && cover < 60, 'only ' + cover + '% of the posting\'s terms appear', true),
      iss(cover !== null && cover >= 60 && cover < 80, cover + '% coverage; under 80 loses ranking'),
      iss(!!warned('potentially-fabricated-keywords'),
        'a term appears that your own history does not evidence', true),
    ], cover === null ? '' : hit.length + ' of ' + kws.length + ' posting terms present');

    // 4. SEMANTIC EVIDENCE -- the one most tools miss. A keyword listed
    //    under skills and never demonstrated in a bullet is a claim
    //    without proof, and a human reads it that way too.
    const expStart = cv.search(_EXP_HEAD_MULTILINE);
    const expBlock = expStart === -1 ? '' : cv.slice(expStart).split(/\n(?=[A-Z][A-Z &/]{3,}\s*$)/m)[0];
    const inBullets = hit.filter((k) => expBlock.toLowerCase().indexOf(k.toLowerCase()) !== -1);
    const proven = hit.length ? Math.round((inBullets.length / hit.length) * 100) : null;
    add('semantic-evidence', 'Semantic evidence', [
      iss(proven !== null && proven < 40,
        'most matched terms appear only in the skills list, never in the work', true),
      iss(proven !== null && proven >= 40 && proven < 65,
        'only ' + proven + '% of your matched terms are demonstrated in a bullet'),
    ], proven === null ? '' : inBullets.length + ' of ' + hit.length + ' matched terms proven in the experience');

    // 5. RECRUITER DISCOVERABILITY
    const firstLines = cv.split('\n').filter((l) => l.trim()).slice(0, 4).join(' ');
    add('discoverability', 'Recruiter discoverability', [
      iss(!!jdTitle && firstLines.toLowerCase().indexOf(normaliseJobTitle(jdTitle).toLowerCase()) === -1,
        'the target role is not in the header, where search indexes read it', true),
      iss(!/@/.test(firstLines), 'no email address in the header'),
      iss(!/\d{6,}|\d[\d\s().-]{7,}/.test(firstLines), 'no phone number in the header'),
      iss(!!warned('roles-without-location'), 'a role has no location, so location filters skip it'),
      iss(!/linkedin/i.test(cv), 'no LinkedIn URL for the recruiter to open'),
    ]);

    // 6. RECRUITER SKIM
    add('recruiter-skim', 'Recruiter skim (10 seconds)', [
      iss(!!warned('first-six-seconds'), 'the top of the page does not answer "who is this"', true),
      iss(!!warned('two-pages'), 'runs to a second page'),
      iss(!!warned('over-long-bullets'), 'bullets long enough to be skipped'),
      iss(!!warned('weak-bullet-openers') || !!warned('non-action-verb-openers'),
        'bullets that open on something other than a strong verb'),
      iss(!!warned('passive-or-duty-language'), 'duty language instead of achievement'),
    ]);

    // 7. HIRING MANAGER EVIDENCE
    const uq = warned('unquantified-bullets');
    add('manager-evidence', 'Hiring manager evidence', [
      iss(!!uq && uq.severity === 'critical', 'no bullet on the page carries a number', true),
      iss(!!uq && uq.severity !== 'critical',
        (uq ? uq.count : 0) + ' bullet(s) with no measurable outcome'),
      iss(!!warned('no-scope-signals'), 'no team size, budget or headcount anywhere'),
      iss(!!warned('pronouns-in-bullets'), 'first-person pronouns in the work history'),
    ]);

    return filters;
  }

  // ===================================================================
  // ORCHESTRATOR
  // ===================================================================

  // ===================================================================
  // PRE-PASS — defensive clean-up that runs BEFORE every other check.
  // -------------------------------------------------------------------
  // Catches three classes of corruption that would otherwise reach the
  // PDF renderer verbatim:
  //   (a) JSON-encoded escape sequences ("\n", "\t", \") that never got
  //       unescaped (happens when an LLM JSON response is fed in raw).
  //   (b) trailing JSON syntax leaked from the OTHER document field
  //       (e.g. CV ends with `","tailoredCoverLetter":"..."}`).
  //   (c) em-dashes (-- and --) that the user has explicitly asked us
  //       to never emit.  Replaced with comma + space, which preserves
  //       sentence cadence without the em-dash glyph.
  // ===================================================================

  function _cleanCorruption(text, type) {
    if (!text || typeof text !== 'string') return text || '';
    let out = text;

    // (a) Unescape literal JSON escape sequences.
    if (out.includes('\\n') || out.includes('\\t') || out.includes('\\"')) {
      out = out
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }

    // (b) Strip trailing other-document JSON fragments.
    const otherKey = type === 'cv' ? 'tailoredCoverLetter' : 'tailoredResume';
    const otherRe = new RegExp(`["\\s,]+\\\\?"?${otherKey}\\\\?"?\\s*:.*$`, 'is');
    if (otherRe.test(out)) {
      out = out.replace(otherRe, '').replace(/[",\s]+$/, '').trim();
    }
    // Strip a stray opening brace and "tailoredResume": prefix some LLMs leak.
    out = out.replace(/^\s*\{?\s*"tailoredResume"\s*:\s*"/, '');
    out = out.replace(/^\s*\{?\s*"tailoredCoverLetter"\s*:\s*"/, '');

    // (b2) Regex SOURCES leaked as keywords. The server's keyword list
    // carries pattern strings ("node\\.?js"), and one reached a
    // generated CV as the literal skill "Node.?js". Whatever upstream
    // does, ".?" between two word characters is never prose.
    out = out.replace(/(\w)\\?\.\?(\w)/g, '$1.$2');

    // (c) Em and en dashes to neutral punctuation.
    //
    // In PROSE a comma is right: it keeps the sentence whole without the
    // glyph. BETWEEN TWO DATES it is wrong twice over. A CV reads
    // "January 2023 - Present", and "January 2023, Present" is not just
    // odd to read: it stops the line matching ROLE_DATE_RE, which is how
    // every later pass finds where one role ends and the next begins. So
    // bullet ordering, the per-role cap and the pivot summary rewrite all
    // ran against a document whose roles they could no longer see, and
    // did nothing at all -- silently, on a CV that still looked fine.
    // This ran BEFORE all three of them, so nothing downstream could
    // recover. Models write date ranges with an en dash by default, so
    // this was the normal case rather than an edge one.
    const D = '(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?\\s+\\d{4}'
      + '|\\d{1,2}/\\d{4}|\\b\\d{4}\\b|\\b(?:Present|Current|Ongoing|Now|To Date)\\b)';
    out = out.replace(new RegExp('(' + D + ')\\s*[–—]\\s*(' + D + ')', 'gi'), '$1 - $2');

    // Everything still carrying one is prose.
    out = out
      .replace(/\s*[–—]\s*/g, ', ')
      .replace(/[–—]/g, ', ');

    return out;
  }

  // ===================================================================
  // v3 — HONESTY AUDIT
  // -------------------------------------------------------------------
  // For every JD keyword that appears in the TAILORED CV but does NOT
  // appear (in any form, including word stems) in the ORIGINAL CV, flag
  // it as potentially fabricated.  Recruiters trust authenticity more
  // than keyword density; this catches cases where the tailor engine has
  // injected a skill the candidate cannot actually back up in interview.
  //
  // Conservative: we only flag MULTI-CHARACTER terms (>=3 chars), allow
  // common transformations (plural/singular, hyphen variants, case), and
  // never flag the candidate's own name or proper nouns from the JD.
  // ===================================================================

  function _normalizeForCompare(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[‐-―]/g, '-')      // dashes to hyphen
      .replace(/[''']/g, "'")                // smart quotes
      .replace(/[\s\-_/]+/g, ' ')             // collapse separators
      .replace(/s\b/g, '')                    // drop trailing 's' (plural -> singular)
      .replace(/ing\b/g, '')                  // drop -ing
      .replace(/ed\b/g, '');                  // drop -ed
  }

  function honestyAudit({ tailoredCV, originalCV, jobKeywords }) {
    if (!tailoredCV || !originalCV) return { potentiallyFabricated: [] };
    const tailoredNorm = _normalizeForCompare(tailoredCV);
    const originalNorm = _normalizeForCompare(originalCV);
    const flat = _flatKeywords(jobKeywords)
      .map((k) => String(k || '').trim())
      .filter((k) => k.length >= 3);

    const seen = new Set();
    const flagged = [];
    for (const kw of flat) {
      const key = kw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const probe = _normalizeForCompare(kw);
      if (!probe) continue;
      const inTailored = tailoredNorm.includes(probe);
      const inOriginal = originalNorm.includes(probe);
      if (inTailored && !inOriginal) {
        flagged.push(kw);
        if (flagged.length >= 12) break;
      }
    }
    return { potentiallyFabricated: flagged };
  }

  function _flatKeywords(jobKeywords) {
    if (!jobKeywords) return [];
    if (Array.isArray(jobKeywords)) return jobKeywords;
    if (jobKeywords.all) return jobKeywords.all;
    const out = [];
    for (const k of ['highPriority', 'mediumPriority', 'lowPriority']) {
      if (Array.isArray(jobKeywords[k])) out.push(...jobKeywords[k]);
    }
    return out;
  }

  // ===================================================================
  // v3 — SUMMARY CLAMP
  // -------------------------------------------------------------------
  // Locates the Professional Summary block and enforces:
  //   * <= 220 characters -- TWO RENDERED LINES at body size. The
  //     summary earns its place as the keyword landing zone, but a
  //     recruiter gives the top of the page seconds: two lines get
  //     read on the way to the experience, five get skipped. Was 360
  //     (three-plus lines); tightened on the decision to keep the
  //     section rather than remove it.
  //     (truncated at sentence boundary, never mid-word)
  //   * No "looking for X" / "open to X" / "seeking X" sentence (techtalk
  //     skill: "do not include a line about what they're looking to do
  //     next — this adds no value and wastes character space").
  // Safe-mode: only touches text BETWEEN the summary header and the
  // next blank line or next ALL-CAPS section header.  If the boundary
  // can't be found cleanly, the clamp is skipped.
  // ===================================================================

  const SUMMARY_HEADER_RE = /^(SUMMARY|PROFESSIONAL SUMMARY|PROFILE|ABOUT(?: ME)?)\s*:?\s*$/im;
  // THE HEADING THAT WAS NOT ON THIS LIST DELETED THE REST OF THE CV.
  //
  // The list was a hand-written set of section names, and the one it
  // did not name was PROFESSIONAL EXPERIENCE -- which is the heading
  // the renderer canonicalises everything to, so it is on nearly every
  // document this ships. TECHNICAL SKILLS, SELECTED PROJECTS,
  // ACHIEVEMENTS, AWARDS, PUBLICATIONS and REFERENCES were missing too.
  //
  // On its own that is harmless, because the scan also stops at a blank
  // line. Together with a CV that has no blank line between the summary
  // paragraph and the next heading -- which is what the tailoring model
  // emits, and what comes back out of a rendered document -- the end of
  // the summary was never found, so the summary block became THE WHOLE
  // REST OF THE FILE. Clamping it to 360 characters then deleted the
  // experience, the skills, the projects and the education, and
  // reported itself as the fix "summary clamped to 360 chars".
  //
  // Any all-caps line is a heading. Matching the shape rather than a
  // list is what stops this returning the next time a section is named
  // something nobody wrote down here.
  const NEXT_SECTION_RE = _ANY_HEAD;
  const LOOKING_SENTENCE_RE = /[^.!?\n]*\b(looking (?:for|to)|seeking|open to (?:new )?(?:opportunit|role|position)|aspir(?:e|ing) to)\b[^.!?\n]*[.!?]?/gi;

  function clampSummary(text, { maxChars = 220 } = {}) {
    if (!text) return { text: text || '', clamped: false, removedSentences: 0 };
    const lines = text.split('\n');
    let headerIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (SUMMARY_HEADER_RE.test(lines[i].trim())) { headerIdx = i; break; }
    }
    if (headerIdx < 0) return { text, clamped: false, removedSentences: 0 };

    // Find end of summary block: next blank line OR next ALL-CAPS section header.
    let endIdx = lines.length;
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (t === '' || NEXT_SECTION_RE.test(t)) { endIdx = i; break; }
    }
    if (endIdx <= headerIdx + 1) return { text, clamped: false, removedSentences: 0 };

    // AND IF THE BOUNDARY IS STILL WRONG, DO NOTHING.
    //
    // The heading list above was wrong for years and the failure was
    // silent and total. A summary is a short paragraph: a few lines, no
    // bullets, no role dates. Anything else means the end of the block
    // was not found, and the right response to that is to leave the
    // document alone rather than clamp whatever got swept up. This
    // costs a clamp on a pathological summary and cannot cost the CV.
    const summaryLines = lines.slice(headerIdx + 1, endIdx);
    const looksLikeMore = summaryLines.length > 6
      || summaryLines.some((l) => /^\s*[-•*]\s*\S/.test(l))
      || summaryLines.some((l) => ROLE_DATE_RE.test(l.trim()));
    if (looksLikeMore) return { text, clamped: false, removedSentences: 0 };

    let summary = summaryLines.join(' ').trim();
    let removedSentences = 0;

    // THE CLOSING LINE IS KEPT WHATEVER ELSE IS CUT. "Interested in applying
    // this experience to the X role." is the one sentence carrying the
    // posting's title; when the model had already written it, nothing
    // re-added it, and the two-line cap cut it as the last sentence.
    // It is set aside, the rest is cut to what remains of the budget,
    // and it goes back on the end.
    let closing = '';
    const CLOSE_RE = /\s*(?:Interested in applying this experience|Bringing this experience) to the [^.]*?\brole\b[^.]*\.\s*$/;
    const cm = CLOSE_RE.exec(summary);
    if (cm) {
      closing = cm[0].trim();
      summary = summary.slice(0, cm.index).trim();
      maxChars = Math.max(120, maxChars - closing.length - 1);
    }

    // Strip "looking to / seeking / open to" sentences first.
    const before = summary;
    summary = summary.replace(LOOKING_SENTENCE_RE, '').replace(/\s{2,}/g, ' ').trim();
    if (summary !== before) removedSentences = 1;

    // Truncate at sentence boundary if still too long.
    //
    // A sentence ends at punctuation FOLLOWED BY WHITESPACE (or the
    // end of the text). The old split ([^.!?]+[.!?]+) ended one at any
    // full stop, so "a GBP 2.6bn portfolio" contained a "sentence"
    // ending "GBP 2." -- and since that fragment fit the cap, the
    // clamp published it as the whole summary. Invisible at 360 chars,
    // guaranteed at a cap the first sentence usually exceeds.
    let clamped = false;
    if (summary.length > maxChars) {
      const matched = summary.match(/[\s\S]*?[.!?]+(?=\s|$)\s*/g) || [];
      const consumed = matched.join('');
      if (consumed.length < summary.length) matched.push(summary.slice(consumed.length));
      const sentences = matched.length ? matched : [summary];
      let acc = '';
      for (const s of sentences) {
        if ((acc + s).length > maxChars) break;
        acc += s;
      }
      // A model-written summary is often ONE long sentence, so at a
      // two-line cap no whole sentence may fit. Cut at the last clause
      // boundary inside the cap before resorting to a mid-phrase
      // slice: ", delivering X" lost whole reads better than "and
      // proc." Only a clause long enough to stand alone (>= 100 chars)
      // is kept, otherwise the hard slice below still applies.
      //
      // AND A SHORT FIRST SENTENCE IS NOT AN ANSWER EITHER.
      //
      // This ran only when NOTHING accumulated, so a summary opening
      // "Experienced Software Engineer." followed by a long sentence
      // published those thirty characters and threw the rest away --
      // shipped on a Reinsurance Analyst CV, 14% of the budget, with
      // everything the candidate brings to the role deleted. The cap is
      // a LIMIT, not a target: when whole sentences leave the summary
      // far short of it, the clause cut runs too and the longer result
      // wins.
      let usedBoundary = !!acc;
      if (!acc || acc.trim().length < maxChars * 0.65) {
        const head = summary.slice(0, maxChars);
        let clauseAt = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '));
        // NOT INSIDE A LIST (4 Dec 2026, Virtu): "...client, covering access
        // control." read as cut off. A cut that lands in a list ends the
        // sentence before the list starts: "...for a regulated client."
        const sentStart = Math.max(head.lastIndexOf('. ', clauseAt), 0);
        const lead = /,\s+(?:covering|including|such as|spanning|across|from|with|like|incl\.)\s/i.exec(head.slice(sentStart, clauseAt + 1));
        if (lead && clauseAt > acc.trim().length) clauseAt = sentStart + lead.index;
        if (clauseAt >= 100 && clauseAt > acc.trim().length) {
          acc = head.slice(0, clauseAt);
          usedBoundary = true;
        }
      }
      summary = (acc || summary.slice(0, maxChars)).trim();
      // Don't end mid-word -- but ONLY when we hard-sliced. A boundary
      // cut already ends cleanly; stripping its last word produced
      // truncated phrases like "ensuring exceptional."
      if (!usedBoundary) {
        summary = summary.replace(/\s+\S*$/, m => m.length < 25 ? '' : m).trim();
      }
      summary = summary.replace(/[,;]$/, '');
      if (!/[.!?]$/.test(summary)) summary += '.';
      clamped = true;
    }

    if (closing) summary = (summary ? summary.replace(/([^.!?])$/, '$1.') + ' ' : '') + closing;
    const newLines = [...lines.slice(0, headerIdx + 1), summary, ...lines.slice(endIdx)];
    return { text: newLines.join('\n'), clamped, removedSentences };
  }

  // ===================================================================
  // v3 — BULLET LENGTH CAP
  // -------------------------------------------------------------------
  // Bullets longer than ~280 chars (≈2 lines at 11pt body width) get
  // skimmed past.  Warning only — automatic truncation would lose meaning.
  // ===================================================================

  function bulletLengthAudit(text, { maxChars = 280 } = {}) {
    if (!text) return { tooLong: [] };
    const lines = text.split('\n');
    const tooLong = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(line)) continue;
      const stripped = line.replace(/^([\-*•]|\d+\.)\s+/, '');
      if (stripped.length > maxChars) {
        tooLong.push({ length: stripped.length, sample: stripped.slice(0, 110) + '…' });
        if (tooLong.length >= 5) break;
      }
    }
    return { tooLong };
  }

  // ===================================================================
  // WHAT THE SCORING TOOLS CHECK AND THIS DID NOT
  // -------------------------------------------------------------------
  // Enhancv, Resume Worded, Jobscan and Rezi were read against the
  // thirty checks already here. Most of their rubric was covered, and
  // several things they do not check at all were covered better --
  // fabricated keywords, an inflated years figure, a headline claiming
  // an unheld title. Four real gaps remained, and all four are things a
  // HUMAN discounts rather than scoring conventions.
  //
  // Deliberately not copied: an overall 0-100 score. A number invites
  // optimising for the number, and the checks below name a specific
  // defect and where it is, which is more useful.
  // ===================================================================

  // ── 1. TENSE ────────────────────────────────────────────────────────
  // A finished job described in the present tense is the most common
  // thing a reader notices and the writer does not. "Build and own
  // backend services" under a role that ended in 2021 reads as
  // carelessness on the one document that is supposed to be careful.
  //
  // Only the unambiguous direction is flagged: a PAST role opening a
  // bullet with a base-form verb. The reverse -- past tense inside a
  // current role -- is legitimate for work that is finished, so it is
  // left alone. Irregular pasts are listed because "led", "built" and
  // "held" are not "-ed" and a naive rule calls them present tense.
  const _BASE_VERBS = new Set(['build', 'lead', 'manage', 'own', 'drive', 'deliver',
    'develop', 'design', 'create', 'maintain', 'support', 'run', 'oversee', 'handle',
    'coordinate', 'collaborate', 'partner', 'work', 'write', 'author', 'review',
    'analyse', 'analyze', 'report', 'monitor', 'track', 'test', 'deploy', 'automate',
    'optimise', 'optimize', 'improve', 'reduce', 'increase', 'ensure', 'provide',
    'produce', 'present', 'train', 'mentor', 'hold', 'serve', 'act', 'help',
    'contribute', 'participate', 'facilitate', 'administer', 'implement', 'integrate',
    'configure', 'troubleshoot', 'resolve', 'investigate', 'define', 'plan', 'set']);
  // Past forms that do not end in -ed, so they are not mistaken for base forms.
  const _IRREGULAR_PAST = new Set(['led', 'built', 'held', 'ran', 'wrote', 'drove',
    'grew', 'made', 'kept', 'set', 'cut', 'put', 'spent', 'taught', 'brought', 'won',
    'took', 'gave', 'began', 'chose', 'found', 'met', 'sent', 'sold', 'spoke',
    'rebuilt', 'oversaw', 'drew', 'rose', 'became', 'left', 'dealt', 'brought']);

  function tenseAudit(cvText) {
    const text = String(cvText || '');
    if (!text) return { violations: [] };
    const lines = text.split('\n');
    const violations = [];
    let inExp = false, roleIsCurrent = null, roleLabel = '';
    for (let i = 0; i < lines.length; i++) {
      const bare = lines[i].trim();
      if (_EXP_HEAD.test(bare)) { inExp = true; roleIsCurrent = null; continue; }
      if (_ANY_HEAD.test(bare)) { inExp = false; roleIsCurrent = null; continue; }
      if (!inExp || !bare) continue;

      // A date line decides the tense for the bullets beneath it.
      if (ROLE_DATE_RE.test(bare)) {
        roleIsCurrent = /\b(present|current|now|to date|ongoing)\b/i.test(bare);
        continue;
      }
      if (!/^[-•*]\s*\S/.test(bare)) {
        if (!ROLE_DATE_RE.test(bare) && bare.length < 80) roleLabel = bare.split('\t')[0].trim();
        continue;
      }
      if (roleIsCurrent !== false) continue;         // unknown or current: leave it

      const opener = bare.replace(/^[-•*]\s*/, '').split(/\s+/)[0] || '';
      const w = opener.toLowerCase().replace(/[^a-z]/g, '');
      if (!w || _IRREGULAR_PAST.has(w) || /ed$/.test(w)) continue;
      if (!_BASE_VERBS.has(w)) continue;
      violations.push({ role: roleLabel, verb: opener,
        sample: bare.replace(/^[-•*]\s*/, '').slice(0, 90) });
      if (violations.length >= 6) break;
    }
    return { violations };
  }

  // ── 2. PRONOUNS ─────────────────────────────────────────────────────
  // The cover letter was already checked for being "I"-heavy. The CV
  // was not checked at all, and a bullet reading "I managed a team of
  // six" is marked down by every scoring tool and reads as a first
  // draft. A CV is written in the implied first person; the pronoun is
  // the one word that never needs to be there.
  const _PRONOUN_RE = /(^|[^A-Za-z])(I|I'm|I've|my|me|mine|we|our|ours|us)([^A-Za-z]|$)/;
  function pronounAudit(cvText) {
    const text = String(cvText || '');
    if (!text) return { violations: [] };
    const violations = [];
    for (const raw of text.split('\n')) {
      const bare = raw.trim();
      if (!/^[-•*]\s*\S/.test(bare)) continue;
      const body = bare.replace(/^[-•*]\s*/, '');
      // Case matters for "I"; the rest are matched case-insensitively
      // but only as whole words, so "us" inside "customers" is safe.
      const hit = _PRONOUN_RE.exec(body) || /(^|[^A-Za-z])(my|me|mine|we|our|ours|us)([^A-Za-z]|$)/i.exec(body);
      if (!hit) continue;
      violations.push({ word: hit[2], sample: body.slice(0, 90) });
      if (violations.length >= 6) break;
    }
    return { violations };
  }

  // ── 3. PASSIVE AND DUTY LANGUAGE ────────────────────────────────────
  // "Was responsible for the migration" and "Migrated 47 services" can
  // describe the same work, and only one of them says the candidate did
  // it. This is the single most-flagged category across every tool
  // read, and it is flagged because it is right: passive voice hides
  // agency, which is the only thing a bullet exists to establish.
  const _PASSIVE_RES = [
    [/\b(?:was|were|been|being)\s+(?:[a-z]+ly\s+)?[a-z]+(?:ed|en)\b/i, 'passive voice'],
    [/\bresponsible\s+for\b/i, '"responsible for"'],
    [/\btasked\s+with\b/i, '"tasked with"'],
    [/\bduties\s+(?:included|involved)\b/i, '"duties included"'],
    [/\bin\s+charge\s+of\b/i, '"in charge of"'],
    [/\binvolved\s+in\b/i, '"involved in"'],
    [/\bhelped\s+(?:to\s+)?[a-z]+/i, '"helped"'],
    [/\bassisted\s+(?:with|in)\b/i, '"assisted with"'],
  ];
  function passiveVoiceAudit(cvText) {
    const text = String(cvText || '');
    if (!text) return { violations: [] };
    const violations = [];
    for (const raw of text.split('\n')) {
      const bare = raw.trim();
      if (!/^[-•*]\s*\S/.test(bare)) continue;
      const body = bare.replace(/^[-•*]\s*/, '');
      for (const [re, label] of _PASSIVE_RES) {
        if (!re.test(body)) continue;
        violations.push({ pattern: label, sample: body.slice(0, 90) });
        break;
      }
      if (violations.length >= 6) break;
    }
    return { violations };
  }

  // ── 4. SCOPE ────────────────────────────────────────────────────────
  // Resume Worded scores explicitly for evidence of scale: team size,
  // budget, headcount, the number of stakeholders or systems. It is the
  // difference between "led the migration" and "led the migration of 47
  // services for a GBP 2.6bn portfolio", and it is what separates a
  // senior CV from a competent one.
  //
  // This is the one check here that reports an ABSENCE. A CV with no
  // scope signal anywhere is not necessarily wrong, but on a senior
  // application it is nearly always a CV whose owner left the numbers
  // out of their profile rather than one who never had them.
  const _SCOPE_RES = [
    /\bteam of \d+|\b\d+\s+(?:engineers|analysts|developers|people|reports|consultants|staff)\b/i,
    /[£$€]\s?\d[\d,.]*\s?(?:k|m|bn|b|million|billion)?\b/i,
    /\b\d+\s+(?:stakeholder|client|customer|country|countries|office|market|team|service|system|application)s?\b/i,
    /\b(?:managed|led|mentored|trained|supervised)\s+\d+/i,
  ];
  function scopeAudit(cvText) {
    const text = String(cvText || '');
    if (!text) return { bullets: 0, withScope: 0 };
    let bullets = 0, withScope = 0;
    for (const raw of text.split('\n')) {
      const bare = raw.trim();
      if (!/^[-•*]\s*\S/.test(bare)) continue;
      bullets++;
      if (_SCOPE_RES.some((re) => re.test(bare))) withScope++;
    }
    return { bullets, withScope };
  }

  // ===================================================================
  // v4 — ATS PARSE-SAFETY CHECKS
  // -------------------------------------------------------------------
  // The two most common reasons an ATS parser garbles an otherwise-good
  // CV: (a) mixed date formats confuse experience-duration extraction,
  // (b) non-standard section headers stop the parser from finding the
  // experience/education/skills blocks at all.  Both are warnings only.
  // ===================================================================

  const DATE_FORMAT_PATTERNS = {
    'MM/YYYY': /\b(0[1-9]|1[0-2])\/\d{4}\b/g,
    'Month YYYY': /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b/g,
    'YYYY-MM': /\b\d{4}-(0[1-9]|1[0-2])\b/g,
    'MM-YYYY': /\b(0[1-9]|1[0-2])-\d{4}\b/g,
  };

  // THE SAME WORD, NOT FIVE TIMES. Measured on seven real tailored CVs:
  // "cutting" four times, "rather than" four, "authored" four, "daily"
  // five, "Led" opening three bullets. Enhancv's checker flags exactly
  // this, and a recruiter reading the page notices it before anything
  // else. From the third use on, a style word gets a plain synonym, in
  // rotation. Never a word the posting uses (that is a keyword), never a
  // number, never outside the bullets.
  const _VARY = {
    cutting: ['reducing', 'lowering'], cut: ['reduced', 'lowered'], cuts: ['reduces', 'lowers'],
    reduced: ['cut', 'lowered'], reducing: ['cutting', 'lowering'],
    'rather than': ['instead of'],
    authored: ['wrote', 'drafted'], authoring: ['writing', 'drafting'],
    every: ['each'], daily: ['each day'],
    led: ['headed', 'directed'], leading: ['heading', 'directing'],
    built: ['developed', 'created'], building: ['developing', 'creating'],
    managed: ['oversaw', 'ran'], managing: ['overseeing', 'running'],
    developed: ['built', 'created'], created: ['built', 'produced'],
    delivered: ['shipped', 'completed'], delivering: ['shipping', 'completing'],
    increased: ['raised', 'grew'], increasing: ['raising', 'growing'],
    implemented: ['introduced', 'rolled out'], ensured: ['made sure'],
    collaborated: ['worked', 'partnered'], partnered: ['worked', 'collaborated'],
  };
  function varyRepetition(cvText, jdText, jobKeywords) {
    const text = String(cvText || '');
    if (!text) return { text, varied: [] };
    const jd = String(jdText || '').toLowerCase() + ' ' + _flatKeywords(jobKeywords).join(' ').toLowerCase();
    const inJd = (w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(?:ing|ed|s)$/, '') + '(?:e|ing|ed|s|es)?\\b').test(jd);
    const lines = text.split('\n');
    const isBullet = (l) => /^\s*[-•*]\s*\S/.test(l);
    const varied = [];
    for (const word of Object.keys(_VARY).sort((a, b) => b.length - a.length)) {
      if (inJd(word)) continue;
      const re = new RegExp('\\b' + word.replace(/ /g, '\\s+') + '\\b', 'gi');
      let seen = 0, n = 0;
      for (let i = 0; i < lines.length; i++) {
        if (!isBullet(lines[i])) continue;
        lines[i] = lines[i].replace(re, (m, at, whole) => {
          const after = whole.slice(at + m.length);
          // "daily" before a noun is an adjective ("the daily feed"), and
          // "every" before a number is a rate ("every two weeks"): neither
          // has a synonym that fits, so both are left as written.
          if (word === 'daily' && !/^\s*(?:[,.;)]|$|by\b|across\b|for\b|in\b|at\b|and\b)/.test(after)) return m;
          if (word === 'every' && /^\s*(?:\d|one|two|three|four|five|six|seven|eight|nine|ten|twelve|other|few|single)\b/i.test(after)) return m;
          seen++;
          if (seen <= 2) return m;
          const alts = _VARY[word].filter((a) => !inJd(a));
          if (!alts.length) return m;
          const alt = alts[n++ % alts.length];
          varied.push(word + ' -> ' + alt);
          // Keep the case the word had: a bullet opener stays capitalised.
          return /^[A-Z]/.test(m) ? alt.charAt(0).toUpperCase() + alt.slice(1) : alt;
        });
      }
    }
    return { text: lines.join('\n'), varied };
  }

  // ONE DATE FORMAT, WRITTEN OUT. Greenhouse reads start and end dates out
  // of the employment history, and a CV that says "01/2023" on one role
  // and "March 2019" on the next is the kind of mix those parsers misread.
  // Where formats are mixed, every date on a role or education line (not
  // inside a bullet, where "2010-12" may be a range of years) becomes
  // "January 2023". The dates themselves never change, only how they are
  // written.
  const _MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function unifyDateFormats(text) {
    const src = String(text || '');
    if (!src || dateFormatAudit(src).consistent && !/\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{4}\b/.test(src)) return { text: src, changed: 0 };
    let changed = 0;
    const full = (m) => { const n = parseInt(m, 10); return n >= 1 && n <= 12 ? _MONTHS[n - 1] : null; };
    const out = src.split('\n').map((line) => {
      if (/^\s*[-•*]/.test(line) || line.trim().length > 120 || !/\b(?:19|20)\d{2}\b/.test(line)) return line;
      return line
        .replace(/\b(0?[1-9]|1[0-2])\/((?:19|20)\d{2})\b/g, (all, m, y) => { const f = full(m); if (!f) return all; changed++; return f + ' ' + y; })
        .replace(/\b((?:19|20)\d{2})-(0[1-9]|1[0-2])\b(?!-\d)/g, (all, y, m) => { changed++; return full(m) + ' ' + y; })
        .replace(/\b(0[1-9]|1[0-2])-((?:19|20)\d{2})\b/g, (all, m, y) => { changed++; return full(m) + ' ' + y; })
        .replace(/\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?(?=\s+(?:19|20)\d{2}\b)/g, (all, a) => {
          const f = _MONTHS.find((x) => x.toLowerCase().startsWith(a.toLowerCase().slice(0, 3)));
          if (!f || f === a) return all;
          changed++;
          return f;
        });
    });
    return { text: out.join('\n'), changed };
  }

  function dateFormatAudit(text) {
    if (!text) return { consistent: true, formats: [] };
    const found = [];
    for (const [name, re] of Object.entries(DATE_FORMAT_PATTERNS)) {
      re.lastIndex = 0;
      const matches = text.match(re);
      if (matches && matches.length > 0) {
        found.push({ format: name, count: matches.length, example: matches[0] });
      }
    }
    return { consistent: found.length <= 1, formats: found };
  }

  // THE CHECK DID NOT RECOGNISE THE HEADING THE RENDERER WRITES.
  //
  // The experience pattern was /^(WORK\s+)?EXPERIENCE$/, which does not
  // match PROFESSIONAL EXPERIENCE -- the heading every document this
  // extension produces uses, because the renderer canonicalises to it
  // on purpose. So every generated CV reported "Missing/non-standard:
  // Experience" about a section that was present, correctly named, and
  // parsing fine.
  //
  // The same fault as the summary clamp: a hand-written list of section
  // names that did not contain the one this code itself standardises
  // on. _EXP_HEAD is the shared pattern the rest of the file already
  // uses for exactly this question, and it covers PROFESSIONAL, WORK
  // and RELEVANT EXPERIENCE, EMPLOYMENT HISTORY and CAREER HISTORY.
  // _EXP_HEAD is tested line by line elsewhere, so it carries no `m`
  // flag; here the whole document is tested at once. Same pattern, one
  // flag added, rather than a second copy that can drift from it.
  const _EXP_HEAD_MULTILINE = new RegExp(_EXP_HEAD.source, 'im');
  const STANDARD_SECTION_HEADERS = [
    _EXP_HEAD_MULTILINE,
    /^(PROFESSIONAL\s+)?SUMMARY\s*:?\s*$|^PROFILE\s*:?\s*$/im,
    /^EDUCATION\s*:?\s*$/im,
    /^(TECHNICAL\s+)?SKILLS\s*:?\s*$|^TECHNICAL PROFICIENCIES\s*:?\s*$|^CORE COMPETENCIES\s*:?\s*$/im,
  ];
  const SECTION_NAMES = ['Experience', 'Summary/Profile', 'Education', 'Skills'];

  function sectionHeaderAudit(text) {
    if (!text) return { missing: [] };
    const missing = [];
    STANDARD_SECTION_HEADERS.forEach((re, i) => {
      if (!re.test(text)) missing.push(SECTION_NAMES[i]);
    });
    return { missing };
  }

  // ===================================================================
  // v6 — BELIEVABLE-METRICS DENSITY AUDIT
  // -------------------------------------------------------------------
  // Recruiter intuition: a CV with a precise jaw-dropping number in
  // every bullet ("99.2% accuracy across 2M+ users", "GBP1.6B+ daily")
  // reads as fabricated. The fix isn't fewer numbers; it's a MIX of
  // quantified outcomes and grounded qualitative ones. This audit flags
  // when the density of "big precise stats" exceeds the believability
  // threshold so the user can swap a few back to qualitative.
  //
  // Heuristic: a "big precise stat" is a bullet containing either
  //   - a percentage >= 30%      ("70%", "94%")
  //   - a multiplier with M/B/k  ("2M+", "GBP1.6B", "10TB")
  //   - 5+ contiguous digits     ("500,000", "120000")
  // If 70%+ of all bullets carry one, the CV likely overclaims.
  // ===================================================================

  const BIG_STAT_RE = /\b\d{2,3}%|\b(?:GBP|USD|EUR|\$|£|€)?\s*\d+(?:\.\d+)?\s*(?:M\+?|B\+?|K\+?|TB|GB|million|billion|thousand)\b|\b\d{5,}\b/i;

  function metricsDensityAudit(text, { threshold = 0.7 } = {}) {
    if (!text) return { density: 0, totalBullets: 0, statBullets: 0, overclaiming: false };
    // Scope to the EXPERIENCE section only -- cert/education bullets carry
    // no metrics and would dilute the density, masking a real stat-wall.
    const expMatch = text.match(/(?:WORK\s+)?EXPERIENCE\s*:?\s*\n([\s\S]*?)(?=\n(?:EDUCATION|SKILLS|CERTIFICATIONS|PROJECTS|AWARDS|REFERENCES)\b|$)/i);
    const scope = expMatch ? expMatch[1] : text;
    const lines = scope.split('\n');
    let totalBullets = 0;
    let statBullets = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(line)) continue;
      const stripped = line.replace(/^([\-*•]|\d+\.)\s+/, '');
      if (stripped.length < 25) continue; // ignore one-liner labels
      totalBullets++;
      if (BIG_STAT_RE.test(stripped)) statBullets++;
    }
    const density = totalBullets > 0 ? statBullets / totalBullets : 0;
    return {
      density,
      totalBullets,
      statBullets,
      overclaiming: totalBullets >= 4 && density >= threshold,
    };
  }

  // ===================================================================
  // v6 — UK/IE DEGREE + GPA MISMATCH
  // -------------------------------------------------------------------
  // UK/IE degrees use Honours classifications ("First Class Honours",
  // "Upper Second", "Distinction"). Bolting a US-style "GPA 3.90/4.00"
  // onto one looks wrong to a UK recruiter and signals AI-generated
  // output. Flag whenever both appear in the same education entry.
  // ===================================================================

  const UK_IE_CLASS_RE = /\b(First Class Honours|Second Class Honours|Upper Second|Lower Second|Third Class|Distinction|Merit|Pass)\b/i;
  const GPA_RE = /\b(\d{1,2}\.\d{1,2})\s*\/\s*(?:4\.0{0,2}|5\.0{0,2})\b|\bGPA[:\s]+\d{1,2}\.\d{1,2}\b/i;

  function gpaOnUkIeDegreeAudit(text) {
    if (!text) return { violations: [] };
    const lines = text.split('\n');
    const violations = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (UK_IE_CLASS_RE.test(line) && GPA_RE.test(line)) {
        const gpaMatch = line.match(GPA_RE);
        violations.push({
          line: line.trim().slice(0, 120),
          gpa: gpaMatch ? gpaMatch[0] : '',
        });
      } else if (UK_IE_CLASS_RE.test(line)) {
        // Two-line case: classification on one line, GPA on the next
        const next = lines[i + 1] || '';
        if (GPA_RE.test(next) && !UK_IE_CLASS_RE.test(next)) {
          const gpaMatch = next.match(GPA_RE);
          violations.push({
            line: (line.trim() + ' | ' + next.trim()).slice(0, 120),
            gpa: gpaMatch ? gpaMatch[0] : '',
          });
        }
      }
    }
    return { violations };
  }

  // Strip the US-style GPA suffix from any line that ALSO carries a UK/IE
  // Honours classification. "BSc Computer Science -- First Class Honours
  // (3.80/4.00)" becomes "BSc Computer Science -- First Class Honours".
  // Two-line shape ("First Class Honours\n3.80/4.00") -> drop the GPA
  // line. Lines that have ONLY a GPA (US degrees) are untouched.
  function stripGpaFromUkIeDegrees(text) {
    if (!text) return { text: text || '', stripped: 0 };
    const lines = text.split('\n');
    const out = [];
    let stripped = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Same-line case: remove "(3.90/4.00)" or "GPA: 3.9" + tidy trailing punctuation.
      if (UK_IE_CLASS_RE.test(line) && GPA_RE.test(line)) {
        const cleaned = line
          .replace(/\s*\(\s*\d{1,2}\.\d{1,2}\s*\/\s*(?:4\.0{0,2}|5\.0{0,2})\s*\)\s*/g, '')
          .replace(GPA_RE, '')
          .replace(/[\-–—\s,;|]+$/, '')
          .replace(/\s{2,}/g, ' ')
          .trimEnd();
        out.push(cleaned);
        stripped++;
        continue;
      }
      // Two-line case: drop the standalone GPA line beneath an Honours line.
      if (UK_IE_CLASS_RE.test(line) && i + 1 < lines.length) {
        const next = lines[i + 1];
        if (GPA_RE.test(next) && !UK_IE_CLASS_RE.test(next) && next.trim().length < 30) {
          out.push(line);
          i += 1; // skip the GPA line
          stripped++;
          continue;
        }
      }
      out.push(line);
    }
    return { text: out.join('\n'), stripped };
  }

  // ===================================================================
  // v6 — CERTIFICATION COHERENCE
  // -------------------------------------------------------------------
  // A scattered cert pile (CISSP + Salesforce Admin + AWS Data + PMI +
  // PRINCE2 + ITIL + ...) reads as padding -- the candidate looks
  // unfocused. Flag when certs span 3+ unrelated DOMAINS for one CV.
  // ===================================================================

  const CERT_DOMAINS = {
    security: [/CISSP/i, /Security\+|CompTIA Security/i, /CEH\b/i, /CISM/i, /CISA/i, /OSCP/i, /GIAC/i],
    cloud: [/AWS Certified/i, /Azure (Administrator|Solutions|Developer|AZ-\d)/i, /Google Cloud|GCP Certified|Professional Cloud/i, /Solutions Architect/i],
    data: [/Data Analyst|Data Engineer|Data Scientist|Databricks|Snowflake/i, /Microsoft Certified:\s*Data/i, /Google Data Analytics/i],
    ml: [/Machine Learning|Deep Learning|TensorFlow Developer|Azure AI Engineer/i, /AI Engineer Associate/i],
    project: [/PMP\b|PMI/i, /PRINCE2/i, /CAPM/i, /Agile|Scrum Master|CSM|PSM\b|Certified ScrumMaster/i, /ITIL/i],
    business: [/CBAP/i, /Business Analysis Professional/i, /Six Sigma|Lean Six Sigma/i],
    crm: [/Salesforce (Admin|Administrator|Developer|Architect)/i, /HubSpot Certified/i],
    finance: [/CFA/i, /FRM\b/i, /ACCA/i, /CIMA/i, /Series \d/i],
  };

  function certCoherenceAudit(text) {
    if (!text) return { domains: [], scattered: false };
    // Isolate CERTIFICATIONS section -- avoid matching against bullet
    // contents that happen to mention these systems in passing.
    const m = text.match(/CERTIFICATIONS\s*:?\s*\n([\s\S]*?)(?=\n[A-Z][A-Z ]{3,}\s*:?\s*\n|$)/i);
    if (!m) return { domains: [], scattered: false };
    const block = m[1];
    const found = new Set();
    for (const [domain, patterns] of Object.entries(CERT_DOMAINS)) {
      for (const re of patterns) {
        if (re.test(block)) { found.add(domain); break; }
      }
    }
    const arr = [...found];
    return {
      domains: arr,
      scattered: arr.length >= 3,
    };
  }

  // ===================================================================
  // v5 — HIRING-COMPANY-IN-WRONG-BULLET DETECTOR
  // -------------------------------------------------------------------
  // The single worst failure mode: the tailor model writes the hiring
  // company's name (e.g. "AMD", "IEQ Capital") into an experience bullet
  // for a DIFFERENT employer (Meta, Accenture). That is an obvious
  // fabrication. We scan every bullet, identify which role it belongs to
  // by tracking the most-recent role header above it, and flag any
  // bullet that mentions the hiring company while sitting under a
  // different employer.
  // ===================================================================

  function hiringCompanyAudit(cvText, hiringCompany) {
    if (!cvText || !hiringCompany || hiringCompany.length < 2) return { violations: [] };
    const target = String(hiringCompany).trim();
    if (!target) return { violations: [] };
    // Build a flexible regex that matches the company name and common
    // possessive / acronym forms.
    const esc = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${esc}(?:'s|\\.com)?\\b`, 'i');

    const lines = cvText.split('\n');
    const violations = [];
    // We track up to TWO recent non-bullet lines because the typical CV
    // shape is "Company\nTitle\nDates" -- the company name is two lines
    // above the dates, not one. After we see a bullet we reset, so the
    // next role's header is detected fresh.
    let employerLines = [];
    let inExperience = false;

    const stopWords = new Set(['SUMMARY','PROFESSIONAL SUMMARY','PROFILE','CORE COMPETENCIES','AREAS OF EXPERTISE','EDUCATION','SKILLS','CERTIFICATIONS','PROJECTS']);

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      const upper = line.toUpperCase();

      if (/^(WORK\s+)?EXPERIENCE\s*:?\s*$|^EMPLOYMENT\s*:?\s*$/i.test(line)) {
        inExperience = true;
        continue;
      }
      if (stopWords.has(upper)) { inExperience = false; employerLines = []; continue; }
      if (!inExperience) continue;

      const isBullet = /^([\-*•]|\d+\.)\s+/.test(line);
      if (!isBullet) {
        const isDateLine = /\b(19|20)\d{2}\b/.test(line) && !/[a-z]{4,}\s+[a-z]{4,}/i.test(line);
        if (!isDateLine && line.length < 80) {
          employerLines.push(line);
          if (employerLines.length > 3) employerLines.shift();
        }
        continue;
      }
      // First bullet of a role -- the employer is the FIRST header line
      // we saw above it (companies appear before titles).
      const currentEmployer = employerLines[0] || null;

      // If it mentions the hiring company AND the current employer is
      // something else (and the hiring company isn't ANY header line of
      // this role), that's a fabrication.
      if (re.test(line)) {
        const headerMatches = employerLines.some(h => re.test(h));
        if (currentEmployer && !headerMatches) {
          violations.push({
            employer: currentEmployer.slice(0, 60),
            hiringCompany: target,
            sample: line.replace(/^([\-*•]|\d+\.)\s+/, '').slice(0, 140),
          });
        }
      }
      if (violations.length >= 6) break;
    }

    return { violations };
  }

  // ===================================================================
  // v7 — PROJECT QUALITY AUDIT
  // -------------------------------------------------------------------
  // Mirrors how a real recruiter scoring engine grades the PROJECTS
  // section (rubric: resume_evaluation_criteria.jinja). Three checks,
  // all PURE WARNINGS -- no rewrite, no fabrication risk:
  //
  //   #1 LINKS. A project with no GitHub/live-demo link scores 30-50%
  //      lower; each linkless project is a -3 to -5 point deduction. We
  //      flag every project block that carries no URL or link hint.
  //   #2 COMPLEXITY. Generic/tutorial-grade titles (Todo App, Calculator,
  //      Weather App, basic CRUD, "sentiment analysis with NLTK",
  //      service clones) are penalised; one complex project beats five
  //      simple ones. We flag tutorial-grade titles so the user reframes
  //      or drops them.
  //   #3 OPEN-SOURCE HONESTY. "Open source" is scored as contributions to
  //      OTHERS' projects; a personal repo caps at ~10 pts and labelling
  //      your own repo "open-source contribution" can trigger a -3 to -5
  //      deduction. We flag any "open source" claim that is NOT backed by
  //      a link to a repo owned by someone other than the candidate (the
  //      candidate's own GitHub handle is derived from the CV itself).
  // ===================================================================

  const PROJECT_SECTION_RE = /^(SELECTED PROJECTS|TECHNICAL PROJECTS|KEY PROJECTS|PERSONAL PROJECTS|SIDE PROJECTS|NOTABLE PROJECTS|PROJECTS)\s*:?\s*$/i;

  // A project block ends where the next top-level CV section begins.
  const PROJECT_SECTION_END_RE = /^(WORK\s+EXPERIENCE|PROFESSIONAL EXPERIENCE|EXPERIENCE|EMPLOYMENT|EDUCATION|SKILLS|TECHNICAL SKILLS|CERTIFICATIONS|CORE COMPETENCIES|AREAS OF EXPERTISE|AWARDS|ACHIEVEMENTS|REFERENCES|PUBLICATIONS|SUMMARY|PROFESSIONAL SUMMARY|PROFILE)\s*:?\s*$/i;

  // Presence of any of these = the project is linked. We accept anchor-
  // text hints ("Live demo", "Code", "↗") as well as raw URLs because the
  // PDF renderer emits hyperlinks whose visible text often omits the URL.
  const PROJECT_LINK_HINT_RE = /\b(https?:\/\/|www\.|github\.com|gitlab\.com|bitbucket\.org|live\s*demo|source\s*code|repo(sitory)?)\b|\.(io|dev|app|vercel\.app|netlify\.app|github\.io)\/|(?:code|demo|repo|link)\s*↗|↗/i;

  // Generic / tutorial-grade titles the rubric hard-codes as deductions.
  // Kept deliberately specific to avoid false-flagging real project names.
  const GENERIC_PROJECT_PATTERNS = [
    /\bto-?do\s*(list|app|application)?\b/i,
    /\bcalculator\b/i,
    /\bweather\s*app(lication)?\b/i,
    /\bnotes?\s*app\b/i,
    /\btic[- ]tac[- ]toe\b/i,
    /\bnumber\s*guess(ing)?\b/i,
    /\bquiz\s*app\b/i,
    /\bportfolio\s*(website|site)\b/i,
    /\bblog\s*(website|site|app)\b/i,
    /\bbasic\s*crud\b/i,
    /\bcrud\s*(app|application)\b/i,
    /\bsentiment\s*analysis\s*(with|using)\s*nltk\b/i,
    /\bhello\s*world\b/i,
    /\b(netflix|twitter|instagram|amazon|spotify|youtube|airbnb|uber)\s*clone\b/i,
  ];

  // The candidate's own GitHub handle = the most frequently linked handle
  // anywhere in the CV (header + projects). Robustly identifies "self".
  function _dominantGithubHandle(text) {
    const re = /github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/gi;
    const counts = Object.create(null);
    const skip = new Set(['orgs', 'sponsors', 'features', 'about', 'pricing', 'topics']);
    let m;
    while ((m = re.exec(text))) {
      const h = m[1].toLowerCase();
      if (skip.has(h)) continue;
      counts[h] = (counts[h] || 0) + 1;
    }
    let best = null;
    let bestN = 0;
    for (const h in counts) {
      if (counts[h] > bestN) { best = h; bestN = counts[h]; }
    }
    return best;
  }

  // True if the block links a repo owned by someone OTHER than the
  // candidate (i.e. a genuine external contribution). When the handle
  // can't be identified we treat ANY repo link as external -- conservative,
  // so we never falsely accuse a real contribution of being a personal repo.
  function _hasExternalRepo(blockText, ownHandle) {
    const re = /github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/gi;
    let m;
    while ((m = re.exec(blockText))) {
      const h = m[1].toLowerCase();
      if (!ownHandle || h !== ownHandle) return true;
    }
    return false;
  }

  function projectQualityAudit(cvText) {
    const empty = { linkless: [], generic: [], openSourceOwnRepo: [], totalProjects: 0 };
    if (!cvText || typeof cvText !== 'string') return empty;

    const lines = cvText.split('\n');
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      if (PROJECT_SECTION_RE.test(lines[i].trim())) { start = i + 1; break; }
    }
    if (start < 0) return empty;
    let end = lines.length;
    for (let i = start; i < lines.length; i++) {
      if (PROJECT_SECTION_END_RE.test(lines[i].trim())) { end = i; break; }
    }
    const section = lines.slice(start, end);

    // Group the section into project blocks. A non-bullet line that
    // follows a blank line, a bullet, or the section start opens a new
    // project (its title); a non-bullet line that immediately follows
    // another text line is a continuation (role / tech-stack / blurb).
    const blocks = [];
    let current = null;
    let prevType = 'start';
    for (const raw of section) {
      const trimmed = raw.trim();
      if (!trimmed) { prevType = 'blank'; continue; }
      const isBullet = /^([\-*•▪]|\d+\.)\s+/.test(trimmed);
      if (isBullet) {
        if (current) current.lines.push(trimmed);
        prevType = 'bullet';
        continue;
      }
      // A new project starts only after a blank line (or at the section
      // start). A non-bullet line following text OR a bullet is a
      // continuation (tech-stack line, links line like "Live demo: ... |
      // Code: ...", etc.) and stays with the current project.
      if ((prevType === 'text' || prevType === 'bullet') && current) {
        current.lines.push(trimmed);
      } else {
        current = { title: trimmed, lines: [trimmed] };
        blocks.push(current);
      }
      prevType = 'text';
    }

    const ownHandle = _dominantGithubHandle(cvText);
    const linkless = [];
    const generic = [];
    const openSourceOwnRepo = [];

    for (const b of blocks) {
      const blockText = b.lines.join('\n');
      const titleSample = b.title.slice(0, 90);

      if (!PROJECT_LINK_HINT_RE.test(blockText)) {
        linkless.push({ title: titleSample });
      }
      for (const re of GENERIC_PROJECT_PATTERNS) {
        if (re.test(b.title)) { generic.push({ title: titleSample }); break; }
      }
      if (/\bopen[\s-]?source(d|s)?\b/i.test(blockText) && !_hasExternalRepo(blockText, ownHandle)) {
        openSourceOwnRepo.push({ title: titleSample });
      }
    }

    return { linkless, generic, openSourceOwnRepo, totalProjects: blocks.length };
  }

  // ===================================================================
  // v8 — SELECTED PROJECTS INJECTION (auto-fix)
  // -------------------------------------------------------------------
  // The CV generator (or the server) can omit the projects section
  // entirely. Because projects are a heavy ATS/recruiter scoring signal,
  // we rebuild the section deterministically from the structured profile
  // and force it into the CV text — as ATS-parseable plain text with the
  // standard "SELECTED PROJECTS" header, a tech-stack line, "• " bullets,
  // and a "Live demo: <url> | Code: <url>" line. URLs are copied VERBATIM
  // from the profile, never generated. Em/en dashes in names are
  // normalised to commas to match the rest of the pipeline.
  // ===================================================================

  function _looksLikeUrl(u) {
    if (!u) return false;
    return /^https?:\/\//i.test(u) || /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u);
  }

  /**
   * A PROJECT DESCRIPTION IS ONE LINE.
   *
   * Asked for twice -- "is there a way to make the project better look
   * better and more concist", then "make project more concist" -- and
   * the layout was what got fixed both times: title and tech stack on
   * one line, both links on another. The DESCRIPTION was never touched,
   * and it is the part that costs:
   *
   *   "Streams live financial news and filings through an LLM that
   *    extracts entities and sentiment with inline source citations and
   *    a hallucination-eval harness, surfacing ticker-level signals on a
   *    live dashboard updated within seconds of publication."
   *
   * 240 characters, three rendered lines, one of three projects. Nine
   * lines of a page spent on the descriptions alone, on a CV whose
   * employment history was being cut to two bullets a role to save two.
   *
   * A bullet paragraph is indented 360 twips inside a 10106 twip page
   * and set at 10.5pt, which is 98 characters to the line. So the limit
   * is what fits: one line, cut at a clause boundary so it still reads
   * as a sentence, and never left ending on a conjunction.
   */
  // (The PDF's line holds about 115: a whole sentence of 111 fits it.)
  const _PROJECT_LINE_CHARS = 114;
  // What a truncated clause must not end on. The function words are the
  // obvious half; the adverb is the one that bit -- cutting at a word
  // boundary produced "...watches a deployed model for data and concept
  // drift and automatically.", which reads as a typo rather than as a
  // decision. Stripping repeatedly walks back "and automatically" to
  // "concept drift", which is a whole thought.
  const _DANGLING = /\s+(?:and|or|with|through|that|which|for|to|of|in|on|by|using|from|while|plus|including|via|as|at|a|an|the|[a-z]+ly)$/i;

  function _tightenSentence(text, limit) {
    let s = String(text || '').trim();
    if (s.length <= limit) return s;

    // The first sentence, when there is more than one and it fits.
    const firstStop = s.search(/[.!?](?:\s|$)/);
    if (firstStop !== -1 && firstStop + 1 <= limit) return s.slice(0, firstStop + 1);

    // Otherwise the last clause boundary that fits. A comma is where the
    // writer already decided one thought ended.
    const head = s.slice(0, limit + 1);
    let cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '));
    if (cut < limit * 0.5) cut = head.lastIndexOf(' ');   // no clause: last whole word
    if (cut <= 0) return s.slice(0, limit).trim();

    let out = s.slice(0, cut).replace(/[\s,;:]+$/, '');
    // Cutting mid-clause can strand the word that was leading into the
    // next one, which reads as a typo rather than a decision.
    // "...(LLM) that extracts." lost what it extracts (25 Dec 2026).
    out = out.replace(/\s+(?:that|which|who)\s+[a-z]+$/i, '');
    for (let i = 0; i < 3 && _DANGLING.test(out); i++) out = out.replace(_DANGLING, '');
    out = out.replace(/[\s,;:]+$/, '');
    return out ? out + '.' : s.slice(0, limit).trim();
  }

  const _PROJECT_HEAD = /^\s*(SELECTED PROJECTS|PROJECTS)\s*:?\s*$/i;

  function tightenProjectBullets(cvText) {
    const text = String(cvText || '');
    if (!text) return { text, tightened: 0, dropped: 0 };
    const lines = text.split('\n');
    const at = lines.findIndex((l) => _PROJECT_HEAD.test(l));
    if (at === -1) return { text, tightened: 0, dropped: 0 };

    let end = at + 1;
    for (; end < lines.length; end++) {
      if (_ANY_HEAD.test(lines[end]) && !_PROJECT_HEAD.test(lines[end])) break;
    }

    const out = [];
    let tightened = 0, dropped = 0, seenInThisProject = 0;
    for (let i = at + 1; i < end; i++) {
      const raw = lines[i];
      const t = raw.trim();
      const isBullet = /^[-•*]\s*\S/.test(t);

      if (!isBullet) {
        // A title, a tech stack or a links line: the next bullet belongs
        // to a new project only when a non-bullet line separated them.
        if (t) seenInThisProject = 0;
        out.push(raw);
        continue;
      }

      // ONE BULLET PER PROJECT. A second is a paragraph about a side
      // project sitting under four roles of paid work.
      if (seenInThisProject >= 1) { dropped++; continue; }
      seenInThisProject++;

      const body = t.replace(/^[-•*]\s*/, '');
      const tight = _tightenSentence(body, _PROJECT_LINE_CHARS);
      if (tight !== body) tightened++;
      out.push('- ' + tight);
    }

    lines.splice(at + 1, end - (at + 1), ...out);
    return { text: lines.join('\n'), tightened, dropped };
  }

  function buildProjectsSectionText(projects, ownHandle) {
    if (!Array.isArray(projects) || projects.length === 0) return '';
    const blocks = [];
    for (const p of projects.slice(0, 8)) {
      if (!p) continue;
      let name = String(p.name || p.projectName || p.title || '').trim();
      if (!name) continue;
      name = name.replace(/\s*[—–]\s*/g, ', ');               // ATS-safe: no em/en dash
      const tech = String(p.techStack || p.tech || p.technologies || '').trim().replace(/\s*[—–]\s*/g, ', ');

      // bullets first, description as fallback -- and an EMPTY bullets
      // array falls through too, so whichever field the profile app
      // filled is the one that renders.
      let bullets = (Array.isArray(p.bullets) && p.bullets.length) ? p.bullets
        : (typeof p.description === 'string' ? p.description.split(/\r?\n/) : []);
      bullets = bullets
        .map((b) => String(b || '').replace(/^[\s\-•*]+/, '').trim())
        .filter(Boolean)
        .slice(0, 4);

      const liveRaw = String(p.liveUrl || p.live_url || p.demoUrl || (p.links && p.links.live) || '').trim();
      const codeRaw = String(p.codeUrl || p.code_url || p.repoUrl || p.repo || (p.links && p.links.code) || '').trim();
      const live = _looksLikeUrl(liveRaw) ? liveRaw : '';
      const code = _looksLikeUrl(codeRaw) ? codeRaw : '';

      // HONESTY: "open source" is scored as contributions to OTHERS'
      // projects; a personal repo described as "Open-source framework..."
      // caps the score and can trigger a deduction (v7 flags it). When the
      // code link is the candidate's OWN repo, silently drop the leading
      // "Open-source" qualifier -- the project stays truthfully described.
      if (ownHandle && code.toLowerCase().includes('github.com/' + ownHandle)) {
        const neutralise = (s) => s
          .replace(/^open[-\s]?sourced?\s+(\w)/i, (m, c) => c.toUpperCase())
          .replace(/\ban?\s+open[-\s]?sourced?\s+/gi, 'a ');
        name = neutralise(name);
        bullets = bullets.map(neutralise);
      }

      const lines = [name];
      if (tech) lines.push(tech);
      for (const b of bullets) lines.push(`• ${b}`);
      const lp = [];
      if (live) lp.push(`Live demo: ${live}`);
      if (code) lp.push(`Code: ${code}`);
      if (lp.length) lines.push(lp.join(' | '));

      blocks.push(lines.join('\n'));
    }
    if (blocks.length === 0) return '';
    // "PROJECTS" verbatim. ATS heading checks match against a fixed list
    // (Awards, Certifications, Education, Experience, Projects, Skills,
    // Summary...) and "SELECTED PROJECTS" is not on it, so the section was
    // flagged as a non-standard heading that scanners may ignore -- which
    // would discard the whole section. The word "Selected" bought nothing.
    return `PROJECTS\n\n${blocks.join('\n\n')}`;
  }

  // ===================================================================
  // CERTIFICATIONS COME OUT, UNLESS THE PROFILE SAYS OTHERWISE
  // -------------------------------------------------------------------
  // Removed on request, to buy the page back -- six certification lines
  // is most of an inch.
  //
  // IT WAS BRIEFLY CONDITIONAL AND THAT WAS WRONG. A first version kept
  // the section whenever the POSTING mentioned certification, on the
  // reasoning that it is a live matching criterion there. Nobody asked
  // for that, and from the outside it looked like the section appearing
  // and vanishing at random between runs -- because it did, on a
  // condition invisible to the person reading the output. A rule the
  // user cannot see is not a feature.
  //
  // ONE switch decides now, and it is theirs: the section is removed
  // unless the profile explicitly asks to keep it.
  // ===================================================================
  const _CERTS_HEAD_RE = /^\s*(CERTIFICATIONS?|PROFESSIONAL CERTIFICATIONS?|LICENSES?\s*(?:&|AND)\s*CERTIFICATIONS?|CERTIFICATIONS?\s*(?:&|AND)\s*LICENSES?|CERTIFICATES?)\s*:?\s*$/i;

  // ===================================================================
  // THE LANGUAGES & CITIZENSHIP LINE IS BUILT, NOT HOPED FOR
  // -------------------------------------------------------------------
  // A generated CV shipped "Languages & Citizenship: Python, SQL, Java,
  // TypeScript" -- the model borrowed the label for its programming
  // list, and the one claim the label exists to carry, EU CITIZEN, the
  // claim a screener is actively hunting for, appeared nowhere. The
  // renderer bolds "EU Citizen" wherever it occurs, but a rendering
  // rule cannot bold text that was never written.
  //
  // So the line is a GUARANTEE now, like the projects and the education
  // dates: a mislabelled line is relabelled to what it actually holds,
  // and the real line -- spoken languages plus the citizenship claim --
  // is built from the profile and placed FIRST in the skills section.
  // Citizenship falls back to the profile's own country: an EU country
  // means "EU Citizen" is a fact, not an embellishment.
  // ===================================================================
  const _SKILLS_HEAD_RE = /^\s*(TECHNICAL SKILLS|SKILLS|CORE COMPETENCIES|KEY SKILLS|TECHNICAL PROFICIENCIES)\s*:?\s*$/i;
  const _PROG_TERMS = new Set(['python', 'sql', 'java', 'typescript', 'javascript', 'c',
    'c++', 'c#', 'go', 'golang', 'scala', 'hadoop', 'react', 'react.js', 'reactjs',
    'node', 'node.js', 'nodejs', 'html', 'css', 'php', 'ruby', 'rust', 'kotlin',
    'swift', 'r', 'matlab', 'perl', 'bash', 'powershell', 'spark', 'kafka']);
  const _EU_COUNTRY_RE = /\b(austria|belgium|bulgaria|croatia|cyprus|czechia|czech republic|denmark|estonia|finland|france|germany|greece|hungary|ireland|italy|latvia|lithuania|luxembourg|malta|netherlands|poland|portugal|romania|slovakia|slovenia|spain|sweden)\s*$/i;

  // A GROUP LABEL IS TITLE CASE, WHATEVER THE MODEL SHOUTED.
  //
  // A generated CV carried "Soft SKILLS: Communication, Collaboration"
  // beside "Programming:" and "Cloud & DevOps:" -- the model half
  // shouted a label, and nothing normalised it, so one line on the page
  // read as a mistake. Only the LABEL is touched; the items after the
  // colon are the skills themselves and keep the casing the acronym
  // pass gives them.
  // Keyed by the UPPERCASE form, valued by the casing to print -- a Set
  // of mixed-case strings looked up with toUpperCase() never hits, so
  // "devops" came out "Devops".
  const _KEEP_UPPER = {
    IT: 'IT', AI: 'AI', ML: 'ML', BI: 'BI', QA: 'QA', UX: 'UX', UI: 'UI',
    API: 'API', APIS: 'APIs', ETL: 'ETL', ELT: 'ELT', CRM: 'CRM', ERP: 'ERP',
    SQL: 'SQL', AWS: 'AWS', GCP: 'GCP', NLP: 'NLP', HR: 'HR', SRE: 'SRE',
    'CI/CD': 'CI/CD', DEVOPS: 'DevOps', MLOPS: 'MLOps', DEVSECOPS: 'DevSecOps',
  };
  const _SMALL_WORDS = new Set(['and', 'or', 'of', 'the', 'in', 'for', 'to', 'with']);

  function normaliseSkillLabels(cvText) {
    const text = String(cvText || '');
    if (!text) return { text, fixed: 0 };
    const lines = text.split('\n');
    let fixed = 0, inSkills = false;
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i].trim();
      if (_SKILLS_HEAD_RE.test(s)) { inSkills = true; continue; }
      if (!s) { inSkills = false; continue; }
      if (s === s.toUpperCase() && /^[A-Z][A-Z &/]{2,}$/.test(s)) { inSkills = false; continue; }
      if (!inSkills) continue;
      const m = lines[i].match(/^(\s*)([A-Za-z][A-Za-z &/+.]{1,40}?)(\s*:\s*)(\S.*)$/);
      if (!m) continue;
      const label = m[2];
      const proper = label.split(/\s+/).map((w, idx) => {
        const bare = w.replace(/[^A-Za-z/+.]/g, '');
        const keep = _KEEP_UPPER[bare.toUpperCase()];
        if (keep) return w.replace(bare, keep);
        if (idx > 0 && _SMALL_WORDS.has(bare.toLowerCase())) return w.toLowerCase();
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      }).join(' ');
      if (proper !== label) {
        lines[i] = m[1] + proper + m[3] + m[4];
        fixed++;
      }
    }
    return { text: lines.join('\n'), fixed };
  }

  // ===================================================================
  // A SKILLS LINE IS A LIST OF SKILLS, NOT A KEYWORD DUMP
  // -------------------------------------------------------------------
  // A generated CV shipped:
  //
  //   Soft Skills: Communication, Problem-solving, Collaboration,
  //   Training, Communication Skills, oracle e-business suite (EBS),
  //   requirements gathering, solution design, functional testing,
  //   configuration, iprocurement, purchasing, contract lifecycle
  //   management, 10+ years experience, oracle certifications, oracle
  //   cloud, oracle apex, business analysis, process improvement,
  //   oracle cloud development, project costing, federal financials,
  //   myoraclesupport
  //
  // Twenty-three items under "Soft Skills", most of them not soft
  // skills, several not skills at all: a duration ("10+ years
  // experience"), a credential class ("oracle certifications"), a
  // support portal ("myoraclesupport"), and a duplicate of an item
  // three places to its left ("Communication Skills" after
  // "Communication"). Every one is a posting phrase that reached the
  // page unread. A recruiter reading that line learns one thing, and it
  // is not about the candidate.
  //
  // Four rules, applied to every group line in the section:
  //   NOT A SKILL      -- durations, credential classes, portals,
  //                       requirement phrasing: dropped.
  //   ALREADY SAID     -- a near-duplicate of an item already on the
  //                       page ("Communication Skills" vs
  //                       "Communication"): dropped.
  //   WRONG GROUP      -- a hard tool sitting under a soft-skills
  //                       label: dropped there if it appears in a
  //                       technical group, else the label is not the
  //                       place to fix it and it stays.
  //   TOO MANY         -- a group is capped; a list nobody finishes
  //                       reading is a list that says nothing.
  // ===================================================================
  const _NOT_A_SKILL = [
    /\b\d+\s*\+?\s*(?:years?|yrs?)\b/i,           // "10+ years experience"
    /\byears?\s+(?:of\s+)?experience\b/i,
    /^(?:oracle\s+|aws\s+|azure\s+|google\s+)?certifications?$/i,  // a class, not one held
    /^my[a-z]+support$/i,                          // myoraclesupport
    /\b(?:must[- ]have|nice[- ]to[- ]have|preferred|required|desirable|a plus|bonus)\b/i,
    /\b(?:degree|bachelor|master|bsc|msc|phd)\b/i,
    /\b(?:full[- ]?time|part[- ]?time|permanent|contract|hybrid|remote|on[- ]?site)\b/i,
    /\b(?:salary|benefits|equal opportunity|visa|sponsorship)\b/i,
    /^(?:strong|excellent|good|proven|demonstrated|solid|deep)\b/i,   // "strong communication"
    /^(?:ability|experience|knowledge|understanding|familiarity)\b/i,
    /^\W*$/,
  ];
  // "Core Competencies" is NOT policed here: it is a legitimate group
  // in this system, holding exactly the blend of process and people
  // skills the relocation below would tear apart.
  const _SOFT_LABEL_RE = /^(soft skills?|interpersonal|personal skills?)$/i;
  // The line that holds terms the taxonomy has no category for. "Additional
  // Skills" is the older name and still appears on CVs this has already
  // written, so both are recognised.
  const _BUCKET_LABEL_RE = /^(additional skills?|core competenc(?:y|ies)|other skills?)$/i;
  const _MAX_PER_GROUP = 10;
  // What a soft skill actually is. Anything else under a soft-skills
  // label is a tool, a process or a domain -- real keywords that belong
  // on the page, just not there. They are RELOCATED rather than
  // dropped: losing "requirements gathering" from a business-analyst CV
  // to fix a label would trade one fault for a worse one.
  const _SOFT_VOCAB = /^(communication|collaboration|teamwork|leadership|mentoring|mentorship|coaching|training|problem[- ]?solving|critical thinking|analytical thinking|adaptability|flexibility|resilience|empathy|initiative|ownership|accountability|attention to detail|time management|prioriti[sz]ation|organisation|organization|negotiation|influencing|facilitation|presentation|public speaking|stakeholder management|relationship building|cross[- ]functional collaboration|conflict resolution|decision[- ]?making|creativity|curiosity|work ethic|self[- ]?starter|team player|interpersonal)/i;
  const _RELOCATED_LABEL = 'Domain Expertise';

  // "oracle e-business suite (EBS)" beside "Python, Java" is the other
  // half of the same tell. An item that arrives entirely lower case is
  // title-cased; anything already carrying capitals is left exactly as
  // written, because that is where the real acronyms live.
  // Products whose own casing is not title case.
  const _PRODUCT_CASE = {
    IPROCUREMENT: 'iProcurement', IEXPENSES: 'iExpenses', ISUPPLIER: 'iSupplier',
    ISTORE: 'iStore', IRECRUITMENT: 'iRecruitment', EBUSINESS: 'eBusiness',
    ECOMMERCE: 'eCommerce', IOS: 'iOS', NPM: 'npm', JQUERY: 'jQuery',
    PGVECTOR: 'pgvector', GRPC: 'gRPC', VLLM: 'vLLM',
  };
  function _titleCaseItem(s) {
    const item = String(s || '');
    if (!/[a-z]/.test(item)) return item;
    // Only an item whose FIRST word is lower case was written by the
    // keyword extractor. "Problem-solving" is a person's own casing and
    // must not become "Problem-Solving"; "oracle e-business suite
    // (EBS)" starts lower and is fair game despite the acronym in it.
    const firstWord = (item.match(/[A-Za-z][A-Za-z'’]*/) || [''])[0];
    if (!firstWord || /^[A-Z]/.test(firstWord)) return item;
    // Word by word, so "oracle e-business suite (EBS)" keeps its
    // acronym and still gets its words capitalised.
    let seenWord = false;
    return item.replace(/[A-Za-z][A-Za-z'’]*/g, (w) => {
      const first = !seenWord; seenWord = true;
      const prod = _PRODUCT_CASE[w.toUpperCase()];
      if (prod) return prod;
      const keep = _KEEP_UPPER[w.toUpperCase()];
      if (keep) return keep;
      if (/[A-Z]/.test(w)) return w;             // already cased by a human
      if (!first && _SMALL_WORDS.has(w.toLowerCase())) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    });
  }

  // "Communication Skills" is "Communication"; "Problem-solving" is
  // "problem solving". Compare on the bare stem.
  function _skillKey(s) {
    return String(s || '').toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\bskills?\b|\bexperience\b|\babilities\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // A REQUIREMENT THE POSTING ASKED FOR IS NEVER TRIMMED FOR LENGTH.
  //
  // This runs AFTER the coverage pass has written the posting's terms
  // onto the skills lines, and it replaces the CV. So the ten-per-group
  // readability cap was deleting keywords that had just been added for
  // this application, from the document that actually gets sent, after
  // the gauge had already measured the version that still had them.
  // Same shape as every other silent-loss bug here: the number described
  // a file that no longer existed.
  //
  // The cap still governs everything else, which is what keeps a skills
  // line readable. It simply cannot cost this application a keyword.
  function sanitiseSkillsSection(cvText, jobKeywords) {
    const _protected = (() => {
      const set = new Set();
      try {
        const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy)
          || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
        for (const k of _flatKeywords(jobKeywords)) {
          if (!k) continue;
          set.add(_skillKey(k));
          if (TX && typeof TX.keyOf === 'function') set.add('k:' + TX.keyOf(k));
        }
      } catch (e) {}
      return set;
    })();
    const _isAsked = (item) => {
      if (_protected.has(_skillKey(item))) return true;
      try {
        const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy)
          || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
        return !!(TX && typeof TX.keyOf === 'function' && _protected.has('k:' + TX.keyOf(item)));
      } catch (e) { return false; }
    };
    const text = String(cvText || '');
    if (!text) return { text, dropped: 0, moved: 0, samples: [] };
    const lines = text.split('\n');
    let head = -1;
    for (let i = 0; i < lines.length; i++) {
      if (_SKILLS_HEAD_RE.test(lines[i].trim())) { head = i; break; }
    }
    if (head === -1) return { text, dropped: 0, moved: 0, samples: [] };
    let end = lines.length;
    for (let i = head + 1; i < lines.length; i++) {
      const s = lines[i].trim();
      if (!s) { end = i; break; }
      if (s === s.toUpperCase() && /^[A-Z][A-Z &/]{2,}$/.test(s)) { end = i; break; }
    }

    // Every item on every OTHER group line, so a hard tool under a soft
    // label can be recognised as already stated where it belongs.
    const groups = [];
    for (let i = head + 1; i < end; i++) {
      const m = lines[i].match(/^(\s*)([A-Za-z][A-Za-z &/+.]{1,40}?)(\s*:\s*)(\S.*)$/);
      if (m) groups.push({ at: i, indent: m[1], label: m[2], sep: m[3], items: m[4] });
    }
    if (!groups.length) return { text, dropped: 0, moved: 0, samples: [] };

    const seen = new Set();
    let dropped = 0, moved = 0, lastAt = -1;
    const relocated = [];
    const samples = [];
    for (const g of groups) {
      // The citizenship line is a sentence, not a skill list.
      if (/^Languages\s*(?:&|and)\s*Citizenship$/i.test(g.label)
        || /^Citizenship$/i.test(g.label)) {
        for (const it of g.items.split(/,\s*/)) seen.add(_skillKey(it));
        continue;
      }
      const isSoft = _SOFT_LABEL_RE.test(g.label.trim());
      const elsewhere = new Set();
      if (isSoft) {
        for (const other of groups) {
          if (other === g || _SOFT_LABEL_RE.test(other.label.trim())) continue;
          for (const it of other.items.split(/,\s*/)) elsewhere.add(_skillKey(it));
        }
      }
      const kept = [];
      for (const raw of g.items.split(/,\s*/)) {
        const item0 = raw.trim().replace(/[.;]+$/, '');
        if (!item0) continue;
        const item = _titleCaseItem(item0);
        const key = _skillKey(item);
        if (!key) { dropped++; samples.push(item0); continue; }
        if (_NOT_A_SKILL.some((re) => re.test(item))) { dropped++; samples.push(item0); continue; }
        if (seen.has(key)) { dropped++; samples.push(item0); continue; }
        if (isSoft && elsewhere.has(key)) { dropped++; samples.push(item0); continue; }
        if (isSoft && !_SOFT_VOCAB.test(item.trim())) {
          // A real skill under the wrong label. Keep the keyword, move
          // the item.
          if (!relocated.some((r) => _skillKey(r) === key)) relocated.push(item);
          seen.add(key);
          moved++;
          continue;
        }
        if (kept.length >= _MAX_PER_GROUP && !_isAsked(item)) {
          dropped++; samples.push(item0); continue;
        }
        seen.add(key);
        kept.push(item);
      }
      if (!kept.length) {
        lines[g.at] = null;                       // an empty group is not a line
        lastAt = Math.max(lastAt, g.at);
        continue;
      }
      lines[g.at] = g.indent + g.label + g.sep + kept.join(', ');
      lastAt = Math.max(lastAt, g.at);
    }

    // The relocated items get one line of their own, under the group
    // lines they were pulled out of.
    if (relocated.length) {
      const indent = groups[0].indent || '';
      const own = groups.find((g) => _RELOCATED_LABEL.toLowerCase() === g.label.trim().toLowerCase());
      if (own && lines[own.at]) {
        lines[own.at] = lines[own.at].replace(/\s*$/, '') + ', '
          + relocated.slice(0, Math.max(_MAX_PER_GROUP,
            relocated.filter(_isAsked).length)).join(', ');
      } else {
        lines[lastAt] = (lines[lastAt] === null ? '' : lines[lastAt] + '\n')
          + indent + _RELOCATED_LABEL + ': ' + relocated.slice(0, Math.max(_MAX_PER_GROUP,
            relocated.filter(_isAsked).length)).join(', ');
      }
    }
    // ── A LABEL OVER ONE WORD IS NOT A GROUP ────────────────────────
    //
    // A real CV shipped:
    //
    //   Soft Skills: Empathy
    //
    // One word under a heading of its own. Every line above it carried
    // four to ten members, so the eye stops there, and what it finds is
    // a box somebody ticked. On a coaching posting, where the whole
    // question is judgement about people, that line argues against the
    // candidate more effectively than its absence would.
    //
    // Narrow on purpose. "Programming: Python" is an ordinary line and
    // is left alone. This merges a BEHAVIOURAL singleton only, and only
    // into another line of the same kind, because the alternative --
    // folding it into whichever line comes next -- files Empathy under
    // Cloud & DevOps.
    {
      const current = [];
      for (let i = head + 1; i < end; i++) {
        if (lines[i] === null) continue;
        for (const part of String(lines[i]).split('\n')) {
          const m = part.match(/^(\s*)([A-Za-z][A-Za-z &/+.]{1,40}?)(\s*:\s*)(\S.*)$/);
          if (m) current.push({ at: i, raw: part, indent: m[1], label: m[2], sep: m[3], items: m[4] });
        }
      }
      const kindOf = (label) => (_SOFT_LABEL_RE.test(label.trim()) ? 'soft'
        : (_BUCKET_LABEL_RE.test(label.trim()) ? 'bucket' : ''));
      const countOf = (items) => items.split(/,\s*/).map((s) => s.trim()).filter(Boolean).length;
      for (const g of current) {
        if (countOf(g.items) !== 1) continue;
        if (!kindOf(g.label)) continue;
        // The bucket first: a behavioural term the table had no category
        // for is already sitting there, so that is where its peer goes.
        const target = current.find((o) => o !== g && lines[o.at] !== null
          && kindOf(o.label) === 'bucket')
          || current.find((o) => o !== g && lines[o.at] !== null
            && kindOf(o.label) === 'soft');
        if (!target) continue;
        const item = g.items.trim().replace(/[.;,]+$/, '');
        const merged = target.indent + target.label + target.sep
          + target.items.replace(/\s*,\s*$/, '').trimEnd() + ', ' + item;
        lines[target.at] = String(lines[target.at]).split('\n')
          .map((p) => (p === target.raw ? merged : p)).join('\n');
        target.items = target.items.replace(/\s*,\s*$/, '').trimEnd() + ', ' + item;
        target.raw = merged;
        const rest = String(lines[g.at]).split('\n').filter((p) => p !== g.raw);
        lines[g.at] = rest.length ? rest.join('\n') : null;
        moved++;
      }
    }

    return {
      text: lines.filter((l) => l !== null).join('\n'),
      dropped, moved, samples: samples.slice(0, 6),
    };
  }

  // ===================================================================
  // EVERY ITEM UNDER A HEADING IT BELONGS TO, AND NO HEADING OF ONE
  // -------------------------------------------------------------------
  // Two CVs from the same day shipped:
  //
  //   Communication: Excel
  //   Specialised Technology: Digital Twins
  //   Frontend: Accessibility
  //   Tools & Platforms: Salesforce
  //   Project Management: Technical Leadership, ..., Frontend, Innovation
  //   Core Competencies: ..., Mimir, Loki, Tempo, Pyroscope, ...
  //
  // A spreadsheet filed as a way of talking, four lines of one word
  // each, and four observability tools filed as competencies. Every
  // keyword is real and wanted; only where it sits is wrong. So nothing
  // here is removed. Items are MOVED, and only to a line that already
  // exists, and a one-item heading is folded into the nearest line of
  // its kind. "Programming: Python" is left alone: it is a normal line
  // and there is nowhere better for it.
  // ===================================================================
  // Tools the taxonomy has no category for, by what they are.
  const _TOOL_EXTRA = /^(excel|microsoft excel|powerpoint|microsoft powerpoint|word|microsoft word|outlook|microsoft office|office 365|microsoft 365|google (drive|workspace|sheets|docs|slides)|gdrive|g suite|mimir|loki|tempo|pyroscope|jaeger|zipkin|thanos|cortex|victoriametrics|kibana|logstash|elasticsearch|splunk|datadog|new relic|dynatrace|pagerduty|opsgenie|sentry|honeycomb|grafana|prometheus|opentelemetry|tableau|power bi|looker|looker studio|qlik|metabase|zendesk|intercom|gainsight|hubspot|freshdesk|jira|confluence|notion|slack|asana|trello|monday\.com|miro|figma|canva)$/i;
  // Not Analytics & Reporting: it holds KPI and Cohort Analysis beside
  // Tableau, and a KPI is not a tool. Its tools are named above instead.
  const _TOOLISH_CATS = new Set(['Tools & Platforms', 'Developer Tooling']);
  const _SOFTISH_HEAD = /^(communication|soft skills?|interpersonal|personal skills?)$/i;
  function regroupSkills(cvText) {
    const text = String(cvText || '');
    if (!text) return { text, moved: 0 };
    const TX = (typeof window !== 'undefined' && window.KeywordTaxonomy)
      || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
    const catOf = (item) => {
      try { return (TX && typeof TX.categoryOf === 'function' && TX.categoryOf(item)) || null; }
      catch (e) { return null; }
    };
    const isTool = (item) => _TOOL_EXTRA.test(item.trim()) || _TOOLISH_CATS.has(catOf(item));
    const isSoft = (item) => _SOFT_VOCAB.test(item.trim()) || catOf(item) === 'Soft Skills';

    const lines = text.split('\n');
    let head = -1;
    for (let i = 0; i < lines.length; i++) {
      if (_SKILLS_HEAD_RE.test(lines[i].trim())) { head = i; break; }
    }
    if (head === -1) return { text, moved: 0 };
    let end = lines.length;
    for (let i = head + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) { end = i; break; }
      if (t === t.toUpperCase() && /^[A-Z][A-Z &/]{2,}$/.test(t)) { end = i; break; }
    }
    const groups = [];
    for (let i = head + 1; i < end; i++) {
      const m = lines[i].match(/^(\s*)([A-Za-z][A-Za-z &/+.]{1,40}?)(\s*:\s*)(\S.*)$/);
      if (!m) continue;
      const label = m[2].trim();
      if (/^Languages\s*(?:&|and)\s*Citizenship$|^Citizenship$|^Languages$/i.test(label)) continue;
      groups.push({ at: i, indent: m[1], label, sep: m[3],
        items: m[4].split(/,\s*/).map((x) => x.trim().replace(/[.;]+$/, '')).filter(Boolean) });
    }
    if (groups.length < 2) return { text, moved: 0 };

    const live = () => groups.filter((g) => g.items.length);
    const byLabel = (re, not) => live().find((g) => g !== not && re.test(g.label));
    const toolsLine = (not) => byLabel(/\btools?\b/i, not);
    const softLine = (not) => byLabel(_SOFTISH_HEAD, not) || byLabel(/^soft skills?$/i, not);
    const bucketLine = (not) => byLabel(_BUCKET_LABEL_RE, not) || byLabel(/^domain expertise$/i, not);
    const catLine = (cat, not) => cat && live().find((g) => g !== not
      && g.label.toLowerCase() === cat.toLowerCase());
    const CATS = new Set(TX && TX.CATEGORIES ? Object.keys(TX.CATEGORIES).map((c) => c.toLowerCase()) : []);
    let moved = 0;
    const move = (from, item, to) => {
      from.items = from.items.filter((x) => x !== item);
      if (!to.items.some((x) => _skillKey(x) === _skillKey(item))) to.items.push(item);
      moved++;
    };

    // 1. An item under the wrong heading, where its own heading exists.
    for (const g of groups) {
      const softHead = _SOFTISH_HEAD.test(g.label);
      const catHead = CATS.has(g.label.toLowerCase());
      if (!softHead && !catHead && !_BUCKET_LABEL_RE.test(g.label)
        && !/^project management$/i.test(g.label)) continue;
      for (const item of g.items.slice()) {
        if (softHead && isSoft(item)) continue;
        const cat = catOf(item);
        let to = null;
        if (cat && cat.toLowerCase() !== g.label.toLowerCase()) to = catLine(cat, g);
        // "OpenTelemetry" under Cloud & DevOps is fine where it is; only a
        // tool under a people or catch-all heading is sent to the tools.
        if (!to && isTool(item) && !catHead) to = toolsLine(g);
        // A spreadsheet under "Communication" has to go somewhere even
        // with no tools line to take it.
        if (!to && softHead && !isSoft(item)) to = bucketLine(g);
        if (to) move(g, item, to);
      }
    }

    // 2. A heading over one item joins the nearest line of its kind.
    for (const g of groups) {
      if (g.items.length !== 1) continue;
      if (/^programming$/i.test(g.label)) continue;
      const item = g.items[0];
      const to = catLine(catOf(item), g)
        || (isTool(item) && toolsLine(g))
        || (isSoft(item) && softLine(g))
        || bucketLine(g)
        || (isSoft(item) ? null : live().find((o) => o !== g && o.items.length > 1
          && !_SOFTISH_HEAD.test(o.label) && !/^programming$/i.test(o.label)));
      if (to) move(g, item, to);
    }

    if (!moved) return { text, moved: 0 };
    for (const g of groups) {
      lines[g.at] = g.items.length ? g.indent + g.label + g.sep + g.items.join(', ') : null;
    }
    return { text: lines.filter((l) => l !== null).join('\n'), moved };
  }

  function _normaliseLanguages(languages) {
    let list = [];
    if (Array.isArray(languages)) list = languages;
    else if (typeof languages === 'string' && languages.trim()) list = languages.split(/[,;]+/);
    // "NATIVE" IS A STATEMENT ABOUT WHERE SOMEONE IS FROM.
    //
    // A real CV shipped "English (native), French (native), Spanish
    // (advanced), German (advanced)". Two claims of native fluency name
    // the candidate's origin before a reader reaches the first bullet,
    // in a skills section, where it buys nothing: what an employer needs
    // to know is whether the person can work in the language, and
    // "fluent" says that without saying anything else.
    //
    // The level is kept. Only this one word is replaced, and only where
    // it is the whole level, so "near-native" is left as written.
    const _NATIVE = /^(native|native speaker|mother tongue|first language|c2)$/i;
    const level = (v) => (_NATIVE.test(v.trim()) ? 'fluent' : v.toLowerCase());
    return list.map((l) => {
      if (l && typeof l === 'object') {
        const name = String(l.language || l.name || '').trim();
        const lvl = String(l.proficiency || l.level || '').trim();
        return name ? (lvl ? name + ' (' + level(lvl) + ')' : name) : '';
      }
      // A plain string arrives already formatted, "French (native)".
      return String(l || '').trim()
        .replace(/\(\s*([^)]+)\s*\)\s*$/, (m, inner) => (_NATIVE.test(inner.trim())
          ? '(fluent)' : m));
    }).filter(Boolean).slice(0, 6);
  }

  function ensureCitizenshipLine(cvText, { languages, citizenship, profileLocation } = {}) {
    const text = String(cvText || '');
    if (!text) return { text, added: false, relabelled: false };
    let claim = String(citizenship || '').trim();
    const homeLoc = String(profileLocation || '').trim();
    // "Dublin, Ireland" or "Dublin, IE" -- the name or the ISO code,
    // case-sensitive for the code so prose cannot false-match.
    if (!claim && (_EU_COUNTRY_RE.test(homeLoc)
      || /\b(IE|FR|DE|ES|IT|NL|BE|LU|AT|PT|FI|SE|DK|PL|CZ|SK|SI|HR|HU|RO|BG|EE|LV|LT|MT|CY|GR)$/.test(homeLoc))) {
      claim = 'EU Citizen';
    }
    const langs = _normaliseLanguages(languages);
    const lines = text.split('\n');

    // Whatever branch below runs, and whether or not the line is
    // rewritten at all, no language on this page is declared native.
    // _normaliseLanguages handles the copy this pass composes; a line
    // already on the CV, from an earlier run or from the writing model,
    // never reaches it.
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*Languages\s*(?:&|and)?\s*(?:Citizenship)?\s*:/i.test(lines[i])) continue;
      lines[i] = lines[i].replace(/\(\s*(native speakers?|native|mother tongue|first language)\s*\)/gi,
        '(fluent)');
    }

    // The skills section's extent, line-based (see the injector: a
    // regex lookahead under /i cannot find the end of a section).
    let head = -1;
    for (let i = 0; i < lines.length; i++) {
      if (_SKILLS_HEAD_RE.test(lines[i].trim())) { head = i; break; }
    }
    if (head === -1) return { text, added: false, relabelled: false };
    let end = lines.length;
    for (let i = head + 1; i < lines.length; i++) {
      const s = lines[i].trim();
      if (!s) { end = i; break; }
      if (s === s.toUpperCase() && /^[A-Z][A-Z &/]{2,}$/.test(s)) { end = i; break; }
    }

    let relabelled = false, added = false;
    const isProg = (item) => _PROG_TERMS.has(
      String(item || '').toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').trim());

    // 1. THE MISLABEL. "Languages & Citizenship: Python, SQL..." is a
    //    programming list wearing the wrong label; relabel it to what
    //    it holds. Merged into an existing Programming line when there
    //    is one, so the label never appears twice.
    for (let i = head + 1; i < end; i++) {
      const m = lines[i].match(/^\s*(Languages(?:\s*(?:&|and)\s*Citizenship)?)\s*:\s*(.+)$/i);
      if (!m) continue;
      const items = m[2].split(/,\s*/).map((s) => s.trim()).filter(Boolean);
      const progCount = items.filter(isProg).length;
      if (items.length && progCount >= Math.ceil(items.length / 2)) {
        let progAt = -1;
        for (let j = head + 1; j < end; j++) {
          if (j !== i && /^\s*Programming\s*:/i.test(lines[j])) { progAt = j; break; }
        }
        if (progAt !== -1) {
          const have = lines[progAt].toLowerCase();
          const fresh = items.filter((it) => have.indexOf(it.toLowerCase()) === -1);
          if (fresh.length) lines[progAt] = lines[progAt].replace(/\s*$/, '') + ', ' + fresh.join(', ');
          lines.splice(i, 1);
          end--;
        } else {
          lines[i] = 'Programming: ' + items.join(', ');
        }
        relabelled = true;
        break;
      }
    }

    // 1b. A GENUINE LINE WITH FEWER LANGUAGES THAN THE PROFILE RECORDS
    //     IS UPGRADED TO THE FULL SET. A generated CV shipped
    //     "Languages & Citizenship: English (native) - EU Citizen" while
    //     the profile lists four languages; the model wrote one and the
    //     old pass, seeing a genuine line with the claim, left it.
    if (langs.length >= 2) {
      for (let i = head + 1; i < end; i++) {
        if (!/^\s*Languages\s*(?:&|and)\s*Citizenship\s*:/i.test(lines[i])) continue;
        const lower = lines[i].toLowerCase();
        const missing = langs.filter((l) => lower.indexOf(l.split(' ')[0].toLowerCase()) === -1);
        if (missing.length) {
          lines[i] = 'Languages & Citizenship: ' + langs.join(', ') + (claim ? ' - ' + claim : '');
          return { text: lines.join('\n'), added: true, relabelled, claim };
        }
        break;
      }
    }

    // 2. THE REAL LINE, FIRST IN THE SECTION. Only from what the
    //    profile supports: the languages it records, the citizenship it
    //    states or its country makes a fact. Neither -> nothing.
    const already = lines.slice(head + 1, end).some((l) =>
      /^\s*(Languages\s*(?:&|and)\s*Citizenship|Citizenship)\s*:/i.test(l)
      && (!claim || l.toLowerCase().indexOf(claim.toLowerCase()) !== -1));
    if (!already && (langs.length || claim)) {
      // An existing genuine line missing only the claim gains it.
      let patched = false;
      for (let i = head + 1; i < end; i++) {
        if (/^\s*Languages\s*(?:&|and)\s*Citizenship\s*:/i.test(lines[i]) && claim
          && lines[i].toLowerCase().indexOf(claim.toLowerCase()) === -1) {
          lines[i] = lines[i].replace(/\s*$/, '') + ' - ' + claim;
          patched = true; added = true;
          break;
        }
      }
      if (!patched) {
        const line = langs.length
          ? 'Languages & Citizenship: ' + langs.join(', ') + (claim ? ' - ' + claim : '')
          : 'Citizenship: ' + claim;
        lines.splice(head + 1, 0, line);
        added = true;
      }
    }
    return { text: lines.join('\n'), added, relabelled, claim };
  }

  function stripCertificationsSection(cvText, show) {
    const text = String(cvText || '');
    if (!text) return { text, removed: false, kept: false };
    const lines = text.split('\n');
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      if (_CERTS_HEAD_RE.test(lines[i].trim())) { start = i; break; }
    }
    if (start === -1) return { text, removed: false, kept: false };
    if (show) return { text, removed: false, kept: true };
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      const s2 = lines[i].trim();
      if (s2 && _ANY_HEAD.test(s2) && !_CERTS_HEAD_RE.test(s2)) { end = i; break; }
    }
    // Take the blank run above the heading with it, so the neighbours
    // meet with ONE gap rather than the section's old two.
    while (start > 0 && !lines[start - 1].trim()) start--;
    const kept = lines.slice(0, start).concat([''], lines.slice(end));
    return {
      text: kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, ''),
      removed: true, kept: false,
    };
  }

  function ensureProjectsSection(cvText, projects) {
    const section = buildProjectsSectionText(projects, _dominantGithubHandle(cvText || ''));
    if (!section || !cvText) return { text: cvText || '', injected: false };

    // Strip EVERY projects section already present (from the server, the
    // LLM, or a prior run) so we can place ONE canonical section at the
    // preferred position. The server LLM and the server's own injector can
    // BOTH emit a copy — duplicated sections were observed in production —
    // so loop until no section remains.
    // Preferred order: ... Work Experience -> SELECTED PROJECTS -> Education ...
    let base = cvText;
    // Normalise mixed-case projects headers ("Selected Projects") to CAPS so
    // the strip below catches LLM-emitted variants. The strip regex itself
    // stays case-SENSITIVE because its end-of-section detection relies on
    // the next ALL-CAPS header; an /i flag would let a line like
    // "Tech Stack:" falsely terminate the section.
    base = base.replace(/^[ \t]*(selected projects|relevant projects|technical projects|key projects|personal projects|notable projects|projects)[ \t]*:?[ \t]*$/gim,
      (s) => s.toUpperCase());
    const existingRe = /\n[ \t]*(SELECTED PROJECTS|RELEVANT PROJECTS|TECHNICAL PROJECTS|KEY PROJECTS|PERSONAL PROJECTS|NOTABLE PROJECTS|PROJECTS)[ \t]*:?[ \t]*\n[\s\S]*?(?=\n[ \t]*[A-Z][A-Z &/]{3,}[ \t]*:?[ \t]*\n|$)/;
    let replaced = false;
    for (let guard = 0; guard < 6; guard++) {
      const m = existingRe.exec(base);
      if (!m) break;
      base = (base.slice(0, m.index) + '\n' + base.slice(m.index + m[0].length)).replace(/\n{4,}/g, '\n\n\n');
      replaced = true;
    }

    // Scrub HEADERLESS leftover copies: the LLM sometimes re-emits a project
    // block (name line + "Tech Stack:" / "Live URL:" labels + bullets)
    // outside any section header, which header-based stripping cannot see.
    // We know the canonical project names from the profile, so remove any
    // remaining paragraph that STARTS with one of them.
    const normLine = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const nameKeys = (Array.isArray(projects) ? projects : [])
      .map((p) => normLine(p && (p.name || p.projectName || p.title)))
      .filter((k) => k.length >= 4)
      .map((k) => k.split(' ').slice(0, 3).join(' '));
    if (nameKeys.length) {
      const paras = base.split(/\n[ \t]*\n/);
      const kept = paras.filter((para) => {
        const first = normLine(para.split('\n')[0]);
        return !nameKeys.some((k) => k && first.startsWith(k));
      });
      if (kept.length !== paras.length) {
        base = kept.join('\n\n');
        replaced = true;
      }
    }

    // Insert before Education (i.e. right after Work Experience). Fallbacks
    // keep it ahead of the skills/certifications tail; else append.
    const anchors = [
      /\n[ \t]*EDUCATION[ \t]*:?[ \t]*\n/,
      /\n[ \t]*TECHNICAL PROFICIENCIES[ \t]*:?[ \t]*\n/,
      /\n[ \t]*TECHNICAL SKILLS[ \t]*:?[ \t]*\n/,
      /\n[ \t]*SKILLS[ \t]*:?[ \t]*\n/,
      /\n[ \t]*CERTIFICATIONS[ \t]*:?[ \t]*\n/,
    ];
    for (const a of anchors) {
      const am = a.exec(base);
      if (am) {
        const out = base.slice(0, am.index) + '\n\n' + section + '\n' + base.slice(am.index);
        return { text: out.replace(/\n{4,}/g, '\n\n\n'), injected: true, replaced };
      }
    }
    return { text: base.replace(/\s*$/, '') + '\n\n' + section + '\n', injected: true, replaced };
  }

  // ===================================================================
  // v9 — ACRONYM / PROPER-NOUN CASING (auto-fix)
  // -------------------------------------------------------------------
  // Injected JD keywords arrive lowercase ("...focus on Python, ml and
  // data pipelines"), which reads as auto-generated to a recruiter. Fix
  // standalone lowercase tokens to their canonical casing. Conservative:
  // only unambiguous tech terms (never words like "rest", "go", "spark",
  // "react" that double as English), word-boundary matched, and lines
  // containing URLs/emails are left untouched.
  // ===================================================================

  const CANONICAL_CASING = {
    ml: 'ML', ai: 'AI', nlp: 'NLP', llm: 'LLM', llms: 'LLMs', genai: 'GenAI',
    sql: 'SQL', nosql: 'NoSQL', aws: 'AWS', gcp: 'GCP', api: 'API', apis: 'APIs',
    etl: 'ETL', elt: 'ELT', sre: 'SRE', k8s: 'K8s', gpu: 'GPU', cpu: 'CPU',
    saas: 'SaaS', rag: 'RAG', mlops: 'MLOps', devops: 'DevOps', dataops: 'DataOps',
    ui: 'UI', ux: 'UX', qa: 'QA', kpi: 'KPI', kpis: 'KPIs', sla: 'SLA', slas: 'SLAs',
    json: 'JSON', xml: 'XML', html: 'HTML', css: 'CSS', php: 'PHP', grpc: 'gRPC',
    graphql: 'GraphQL', cicd: 'CI/CD',
    // Newer AI tooling. These arrive lowercase from the JD keyword
    // extractor and were printed that way -- "langgraph, crewai" beside
    // "Python, TypeScript" is the clearest tell on the page that the
    // list was assembled rather than written.
    langgraph: 'LangGraph', langchain: 'LangChain', crewai: 'CrewAI',
    llamaindex: 'LlamaIndex', huggingface: 'Hugging Face', openai: 'OpenAI',
    pinecone: 'Pinecone', weaviate: 'Weaviate', chromadb: 'ChromaDB',
    pgvector: 'pgvector', vllm: 'vLLM', ollama: 'Ollama', bedrock: 'Bedrock',
    sagemaker: 'SageMaker', vertexai: 'Vertex AI', mlflow: 'MLflow',
    kubeflow: 'Kubeflow', dbt: 'dbt', evidently: 'Evidently',
    python: 'Python', javascript: 'JavaScript', typescript: 'TypeScript',
    java: 'Java', kotlin: 'Kotlin', scala: 'Scala', kubernetes: 'Kubernetes',
    docker: 'Docker', terraform: 'Terraform', ansible: 'Ansible',
    pytorch: 'PyTorch', tensorflow: 'TensorFlow', pandas: 'pandas',
    numpy: 'NumPy', scikit: 'scikit', postgresql: 'PostgreSQL',
    postgres: 'Postgres', mysql: 'MySQL', mongodb: 'MongoDB', redis: 'Redis',
    kafka: 'Kafka', airflow: 'Airflow', databricks: 'Databricks',
    snowflake: 'Snowflake', tableau: 'Tableau', jira: 'Jira', github: 'GitHub',
    gitlab: 'GitLab', jenkins: 'Jenkins', fastapi: 'FastAPI', django: 'Django',
    flask: 'Flask', mlflow: 'MLflow', linux: 'Linux', hadoop: 'Hadoop',
  };

  const _CASING_RE = new RegExp(
    '\\b(' + Object.keys(CANONICAL_CASING).join('|') + ')\\b', 'gi'
  );

  function fixAcronymCasing(text) {
    if (!text || typeof text !== 'string') return { text: text || '', fixed: 0 };
    let fixed = 0;
    const lines = text.split('\n');
    const out = lines.map((line) => {
      // Never touch URLs / emails ("github.com/x" must stay lowercase).
      if (line.includes('://') || line.includes('@') || /\bwww\./i.test(line) || /\.(com|io|dev|net|org)\b/i.test(line)) return line;
      let l = line.replace(_CASING_RE, (m) => {
        const canon = CANONICAL_CASING[m.toLowerCase()];
        if (!canon || m === canon) return m;
        // ALL-CAPS tokens are usually intentional header styling -- skip.
        if (m.length > 1 && m === m.toUpperCase()) return m;
        // Never DE-capitalise: a sentence-start "Pandas" must not become
        // "pandas"; only canonicalise upward/mixed ("aws"/"Aws" -> "AWS",
        // "ml"/"Ml" -> "ML", "mlflow" -> "MLflow").
        if (canon === canon.toLowerCase() && m !== m.toLowerCase()) return m;
        fixed++;
        return canon;
      });
      // Slash form the word-boundary map can't reach.
      l = l.replace(/\bci\/cd\b/g, () => { fixed++; return 'CI/CD'; });
      return l;
    });
    return { text: out.join('\n'), fixed };
  }

  // ===================================================================
  // v10 — WEAK-OPENER AUTO-FIX (safe subset)
  // -------------------------------------------------------------------
  // "Responsible for developing X" says the same thing as "Developed X"
  // with less impact. The gerund form makes this transform mechanically
  // safe: strip the weak prefix and conjugate the gerund to past tense
  // via an explicit verb map — never guessed, so grammar can't break.
  // Anything not matching the exact <weak prefix> + <known gerund> shape
  // is left for the warning (human rewrite).
  // ===================================================================

  const GERUND_TO_PAST = {
    developing: 'Developed', managing: 'Managed', building: 'Built',
    creating: 'Created', leading: 'Led', designing: 'Designed',
    implementing: 'Implemented', maintaining: 'Maintained',
    delivering: 'Delivered', improving: 'Improved', supporting: 'Supported',
    coordinating: 'Coordinated', overseeing: 'Oversaw', driving: 'Drove',
    running: 'Ran', writing: 'Wrote', testing: 'Tested',
    deploying: 'Deployed', migrating: 'Migrated', optimising: 'Optimised',
    optimizing: 'Optimized', automating: 'Automated', analysing: 'Analysed',
    analyzing: 'Analyzed', ensuring: 'Ensured', establishing: 'Established',
    mentoring: 'Mentored', collaborating: 'Collaborated', executing: 'Executed',
    defining: 'Defined', launching: 'Launched', architecting: 'Architected',
    reviewing: 'Reviewed', monitoring: 'Monitored', documenting: 'Documented',
  };

  const WEAK_PREFIX_RE = /^([\-*•]\s*|\d+\.\s+)?(responsible for|tasked with|in charge of|duties included|worked on|helped with|assisted with|assisted in)\s+([a-z]+ing)\b/i;

  function fixWeakOpeners(text) {
    if (!text) return { text: text || '', fixed: 0 };
    let fixed = 0;
    const lines = text.split('\n');
    const out = lines.map((raw) => {
      const trimmed = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(trimmed)) return raw;
      const m = trimmed.match(WEAK_PREFIX_RE);
      if (!m) return raw;
      const past = GERUND_TO_PAST[(m[3] || '').toLowerCase()];
      if (!past) return raw;
      fixed++;
      const bulletMark = m[1] || '';
      const rest = trimmed.slice(m[0].length);
      const indent = raw.slice(0, raw.indexOf(trimmed));
      return `${indent}${bulletMark}${past}${rest}`;
    });
    return { text: out.join('\n'), fixed };
  }

  // ===================================================================
  // v11 — YEARS-OF-EXPERIENCE INFLATION GUARD (auto-fix)
  // -------------------------------------------------------------------
  // Observed in production: a summary claiming "over 15 years of
  // experience" for a candidate whose history evidences ~9. Inflated
  // tenure is the easiest claim on a CV to disprove -- a recruiter just
  // subtracts the earliest date -- and it reads as dishonest rather than
  // ambitious. Nothing in the pipeline checked it.
  //
  // We cap any claim to what the ORIGINAL CV actually evidences. The
  // correction is only ever DOWNWARD (we never inflate), and only fires
  // when the original supplies real evidence, so a sparse profile can't
  // cause a bogus rewrite.
  // ===================================================================

  const YEARS_CLAIM_RE = /\b(?:over|more than|nearly|almost|approximately|about|\+?)\s*(\d{1,2})\s*\+?\s*years?\b(?=[^.]{0,40}\b(?:experience|expertise|background)\b)/gi;

  function extractClaimedYears(text) {
    if (!text) return null;
    const re = new RegExp(YEARS_CLAIM_RE.source, 'gi');
    let m;
    let max = null;
    while ((m = re.exec(String(text))) !== null) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > 0 && n <= 60) max = max === null ? n : Math.max(max, n);
    }
    return max;
  }

  // What the genuine CV can actually support: an explicit claim if present,
  // otherwise the span from the earliest 4-digit year to today.
  function evidencedYears(originalCV) {
    if (!originalCV) return null;
    const text = String(originalCV);
    const explicit = extractClaimedYears(text);
    if (explicit !== null) return explicit;
    const years = (text.match(/\b(19[89]\d|20[0-4]\d)\b/g) || []).map(Number);
    if (!years.length) return null;
    const earliest = Math.min.apply(null, years);
    const span = new Date().getFullYear() - earliest;
    return (span > 0 && span <= 60) ? span : null;
  }

  function capYearsClaim(cvText, originalCV, { tolerance = 2 } = {}) {
    const out = { text: cvText || '', capped: 0, claimed: null, evidenced: null };
    if (!cvText || !originalCV) return out;
    const evidence = evidencedYears(originalCV);
    const claimed = extractClaimedYears(cvText);
    out.claimed = claimed;
    out.evidenced = evidence;
    if (evidence === null || claimed === null) return out;
    if (claimed <= evidence + tolerance) return out;   // within honest rounding

    // Rewrite the NUMBER only, preserving surrounding wording.
    const re = new RegExp(YEARS_CLAIM_RE.source, 'gi');
    let capped = 0;
    out.text = cvText.replace(re, (match, num) => {
      const n = parseInt(num, 10);
      if (isNaN(n) || n <= evidence + tolerance) return match;
      capped++;
      return match.replace(/\d{1,2}/, String(evidence));
    });
    out.capped = capped;
    return out;
  }

  // ---- Persona drift: is the summary describing a different job? ------
  // "Client Value Partner" on a CV whose every role is engineering is the
  // model inventing a persona, not tailoring. Warning only -- legitimate
  // reframing (Software Engineer -> Senior Software Engineer) must pass.
  const STOP_TITLE_WORDS = new Set(['senior', 'sr', 'junior', 'jr', 'lead', 'staff', 'principal',
    'the', 'and', 'of', 'for', 'a', 'an', 'experienced', 'accomplished', 'seasoned', 'with', 'over']);

  function summaryPersonaDrift(cvText, originalCV) {
    if (!cvText || !originalCV) return null;
    const m = cvText.match(/(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)\s*\n+([^\n]{10,200})/i);
    if (!m) return null;
    // Leading noun phrase of the summary, e.g. "Accomplished Client Value
    // Partner with over 15 years..." -> "Client Value Partner".
    const lead = m[1].replace(/^(experienced|accomplished|seasoned|results[- ]driven|strategic|innovative|senior)\s+/i, '');
    const titleGuess = (lead.split(/\s+with\s+|,|\.|\bwho\b/i)[0] || '').trim();
    if (!titleGuess || titleGuess.split(/\s+/).length > 6) return null;
    const words = titleGuess.toLowerCase().split(/\s+/)
      .map((w) => w.replace(/[^a-z]/g, ''))
      .filter((w) => w.length > 2 && !STOP_TITLE_WORDS.has(w));
    if (!words.length) return null;
    const origLower = String(originalCV).toLowerCase();
    const overlap = words.filter((w) => origLower.includes(w));
    // No meaningful word from the claimed title appears anywhere in the
    // genuine CV -> the summary is describing someone else.
    if (overlap.length === 0) return { claimedTitle: titleGuess.slice(0, 60) };
    return null;
  }

  // ===================================================================
  // v12 — RED-FLAG SCRUBBER (auto-fix)
  // -------------------------------------------------------------------
  // Defence-in-depth: these artefacts are produced by the SERVER-side
  // generator, so the extension must be able to remove them no matter
  // what arrives. All observed on a real generated CV:
  //
  //   a) nonsense keyword tails  "...mentored junior engineers, with SaaS."
  //                              "...aligning delivery, using team player."
  //   b) contentless filler bullets
  //      "Demonstrated Communication Skills, Thought Leadership across
  //       cross-functional projects, contributing to continuous process
  //       improvement."
  //   c) non-technical junk inside TECHNICAL PROFICIENCIES
  //      ("Self-motivated", "Proactive", "Teams", "ts")
  //   d) fluff inside CORE COMPETENCIES ("entrepreneurial mindset")
  //
  // Every operation here REMOVES noise or corrects casing; none add or
  // alter a factual claim, so scrubbing can never make the CV less true.
  // ===================================================================

  // Phrases that are never a sane object of "using X" / "with X" at the
  // end of an achievement bullet.
  const NONSENSE_TAIL_PHRASE = new RegExp(
    '(' + [
      'team player', 'teamwork', 'mentoring', 'mentorship', 'communication skills?',
      'thought leadership', 'customer advocacy', 'stakeholder engagement',
      'c-level executives?', 'executives?', 'organisation design', 'organization design',
      'solution design', 'ai-based transformation', 'entrepreneurial mindset',
      'self-motivated', 'proactive', 'accessibility', 'end-to-end', 'teams',
      'saas', 'supervision(?: of aides)?', 'licensure', 'activity programme',
      'senior living', 'injections', 'charts', 'service plans', 'compassion',
      'good judgment', 'resourcefulness', 'influence', 'leadership',
      'problem solving', 'collaboration', 'adaptability', 'work ethic',
    ].join('|') + ')', 'i'
  );

  // ", using X." / " with X." / ", through X and Y." appended to a bullet.
  // The stuffed tail is always bolted on as a separate clause, so it is
  // preceded by a COMMA. That comma is what distinguishes it from the
  // candidate's own prose: in
  //   "Mentored junior engineers through code reviews and design
  //    discussions, with time-management."
  // the "through ..." clause is real content and the ", with ..." is the
  // graft. Matching without requiring the comma swallowed both and left
  // "Mentored junior engineers." -- deleting the substance and keeping
  // only the husk.
  const CONNECTOR = '(?:using|with|through|via|applying|incorporating|employing|built with|integrating|demonstrating|showing|highlighting|reflecting|showcasing)';
  const TAIL_RE = new RegExp('\\s*,\\s*' + CONNECTOR + '\\s+([^.;,]{2,70})\\s*\\.?\\s*$', 'i');
  // Without a comma, only strip phrases already known to be filler.
  const TAIL_RE_LOOSE = new RegExp('\\s*,?\\s*' + CONNECTOR + '\\s+([^.;]{2,70})\\s*\\.?\\s*$', 'i');

  // Deciding by a LIST OF BAD PHRASES leaks: every soft-skill noun anyone
  // ever appends has to be enumerated first. A real CV showed
  // "using stakeholder management", "with time-management",
  // "using client management", "with digital transformation" and
  // "showing strong problem-solving abilities" all surviving, because the
  // list happened to contain "stakeholder engagement" and "problem
  // solving" but not those.
  //
  // Inverted: KEEP a trailing clause only when it names something
  // concrete -- a real technology, a product name, or a number. Anything
  // else bolted onto the end of a bullet by a connector verb is keyword
  // stuffing, and reads that way to a recruiter.
  const TECH_TOKEN = new RegExp('\\b(' + [
    'aws','azure','gcp','kubernetes','k8s','docker','terraform','ansible','jenkins',
    'python','java','javascript','typescript','golang','rust','scala','c\\+\\+','sql','nosql',
    'react','angular','vue','node(?:\\.js)?','django','flask','spring','rails','\\.net',
    'spark','kafka','airflow','hadoop','snowflake','databricks','dbt','redshift','bigquery',
    'tensorflow','pytorch','scikit-?learn','keras','mlflow','sagemaker','hugging ?face',
    'postgres(?:ql)?','mysql','mongodb','redis','elasticsearch','cassandra','dynamodb',
    'git(?:hub|lab)?','ci/?cd','devops','graphql','rest','grpc','api','microservices',
    'linux','bash','kafka','rabbitmq','tableau','power ?bi','looker','salesforce',
    'sap','dynamics ?365','servicenow','workday','jira','confluence','figma',
    'terraform','pulumi','prometheus','grafana','datadog','splunk','openai','llm','rag',
  ].join('|') + ')\\b', 'i');

  function _tailIsConcrete(phrase) {
    const p = String(phrase || '').trim();
    if (!p) return false;
    if (/\d/.test(p)) return true;                 // a metric or version
    if (TECH_TOKEN.test(p)) return true;           // a named technology
    // A product-style proper noun the generator would not have invented,
    // e.g. "Azure DevOps", "GitHub Actions". Requires internal capitals or
    // two capitalised words, not just a sentence-initial capital.
    if (/[a-z][A-Z]/.test(p)) return true;
    if (/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/.test(p)) return true;
    return false;
  }

  function stripNonsenseTails(text) {
    if (!text) return { text: text || '', stripped: 0 };
    let stripped = 0;
    const out = text.split('\n').map((raw) => {
      const line = raw.trimEnd();
      if (!/^\s*([\-*•]|\d+\.)\s+/.test(line)) return raw;
      // Comma-anchored graft: strip unless it names something concrete.
      let m = line.match(TAIL_RE);
      let phrase = m ? m[1].trim() : '';
      if (m && _tailIsConcrete(phrase) && !NONSENSE_TAIL_PHRASE.test(phrase)) return raw;
      if (!m) {
        // No comma: this is probably the candidate's own prose, so only
        // remove it when the phrase is a known filler noun.
        m = line.match(TAIL_RE_LOOSE);
        if (!m) return raw;
        phrase = m[1].trim();
        if (!NONSENSE_TAIL_PHRASE.test(phrase)) return raw;
      }
      stripped++;
      let cleaned = line.slice(0, line.length - m[0].length).trimEnd();
      cleaned = cleaned.replace(/[,;:]+$/, '');
      if (!/[.!?]$/.test(cleaned)) cleaned += '.';
      return cleaned;
    }).join('\n');
    return { text: out, stripped };
  }

  // Bullets that assert nothing: a chain of competency nouns with no
  // subject, system, or outcome.
  const FILLER_BULLET_RE = /^(demonstrated|applied|utilised|utilized|leveraged)\s+[^.]{0,120}\b(across (cross-functional|multiple) projects|contributing to continuous process improvement|driving (measurable )?(results|success)|ensuring (timely )?(project )?(completion|success))\b/i;

  function stripFillerBullets(text) {
    if (!text) return { text: text || '', removed: 0 };
    let removed = 0;
    const lines = text.split('\n');
    const kept = lines.filter((raw) => {
      const line = raw.trim();
      if (!/^([\-*•]|\d+\.)\s+/.test(line)) return true;
      const body = line.replace(/^([\-*•]|\d+\.)\s+/, '');
      // Only drop when it has NO number and NO concrete system/tool -- a
      // bullet with a metric is real content even if it reads generically.
      if (FILLER_BULLET_RE.test(body) && !/\d/.test(body)) {
        removed++;
        return false;
      }
      return true;
    });
    return { text: kept.join('\n'), removed };
  }

  // Non-technical entries that must not sit in a technical skills list.
  //
  // The second group is JD vocabulary rather than soft skills: market
  // and segment words the keyword extractor pulls out of a posting
  // because they are frequent, and the injector then writes into the
  // skills list because they are "missing keywords". A real CV came out
  // listing "langgraph, crewai, b2b, enterprise" as proficiencies. "B2B"
  // is not a skill anyone can be proficient in, and a recruiter reading
  // it knows immediately that a machine assembled the line -- which is
  // the opposite of what the section is for.
  // Deliberately NOT in this list: saas, fintech, healthtech, edtech,
  // martech, e-commerce, mid-market, smb. Those read oddly as
  // "proficiencies", but recruiters genuinely search them as domain
  // terms and the posting asked for them, so stripping them would cost
  // real keyword score to buy a small amount of tidiness. The ones below
  // are words nobody can be proficient in at all.
  // Narrowed deliberately. An earlier draft also stripped delivery,
  // quality, strategy, business, transformation, stakeholders, customers,
  // clients and users. Those read oddly in a proficiencies list, but a
  // posting can genuinely require "Delivery" or "Quality" as a named
  // competency -- and removing a word the JD asked for costs an exact
  // keyword match to buy a little tidiness, which is the wrong trade for
  // a candidate competing against someone who listed it. What is left is
  // only what nobody can be proficient in: market segments, work
  // arrangements and contract types.
  const NON_TECHNICAL_SKILL = new RegExp('^(' + [
    'b2b', 'b2c', 'enterprise', 'startup', 'scale-up', 'scaleup',
    'fast-paced', 'remote', 'hybrid', 'onsite', 'on-site', 'full-time',
    'part-time', 'contract', 'permanent', 'domain',
    'self-motivated', 'proactive', 'motivated', 'dedicated', 'teams', 'team',
    'accessibility', 'end-to-end', 'communication', 'collaboration', 'teamwork',
    'leadership', 'mentoring', 'mentorship', 'problem solving', 'adaptability',
    'entrepreneurial mindset', 'good judgment', 'good judgement', 'resourcefulness',
    'influence', 'work ethic', 'growth mindset', 'ownership', 'curiosity',
    'thought leadership', 'stakeholder engagement', 'customer advocacy',
    'engineering excellence', 'attention to detail', 'time management',
  ].join('|') + ')$', 'i');

  // A SHAPE, NOT A LIST.
  //
  // The list above is exact-match, so it catches "entrepreneurial
  // mindset" and misses "collaborative mindset". A real CV went out
  // reading "... Windows and macOS Support, collaborative mindset,
  // discipline, customer-centric mentality, Python ..." -- three
  // unfalsifiable claims, in lower case, in the middle of a list of
  // tools. Anything of that shape is the same thing under a different
  // noun, so the shape is what gets matched.
  const _FLUFF_SHAPE = new RegExp('^(?:'
    + '.*\\b(?:mindset|mentality|attitude|ethos|demeanou?r|disposition)$'
    + '|discipline|professionalism|positivity|enthusiasm|passion|drive'
    + '|integrity|reliability|flexibility|patience|empathy|initiative'
    + ')$', 'i');

  // Short lowercase abbreviations that look unprofessional spelled out.
  const SKILL_EXPANSIONS = { ts: 'TypeScript', js: 'JavaScript', py: 'Python', k8s: 'Kubernetes' };

  function cleanSkillsSection(text) {
    if (!text) return { text: text || '', removed: 0 };
    let removed = 0;
    const re = /^([ \t]*(?:TECHNICAL PROFICIENCIES|TECHNICAL SKILLS|SKILLS|CORE COMPETENCIES)[ \t]*:?[ \t]*)$/im;
    const lines = text.split('\n');
    const out = lines.slice();
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i].trim())) continue;
      // Clean the comma-separated content lines under this header.
      for (let j = i + 1; j < lines.length; j++) {
        const t = lines[j].trim();
        if (!t) continue;
        if (/^[A-Z][A-Z &/]{3,}\s*:?\s*$/.test(t)) break;      // next section
        if (!t.includes(',')) {
          if (/^[•\-*]/.test(t)) continue;                      // bulleted grid item
          break;
        }
        const items = t.split(/,\s*/).map((s) => s.trim()).filter(Boolean);
        const kept = [];
        for (let item of items) {
          const bare = item.replace(/^[•\-*]\s*/, '').trim();
          if (NON_TECHNICAL_SKILL.test(bare) || _FLUFF_SHAPE.test(bare)) { removed++; continue; }
          const exp = SKILL_EXPANSIONS[bare.toLowerCase()];
          if (exp) item = item.replace(bare, exp);
          kept.push(item);
        }
        if (kept.length !== items.length || kept.join(', ') !== t) {
          out[j] = lines[j].replace(t, kept.join(', '));
        }
        break;
      }
    }
    return { text: out.join('\n'), removed };
  }

  /**
   * THE SKILLS SECTION IS SCANNED, NOT READ.
   *
   * The two skills sections became one, which fixed the parsing, and
   * left a thirty-eight term comma list under a single heading:
   *
   *   Customer Support, Cybersecurity Solutions, Technical
   *   Problem-Solving, Team Collaboration, Training and Mentoring,
   *   Windows and macOS Support, Python, Java, TypeScript, C++, SQL,
   *   Node.js, React, AWS, Azure, Google Cloud Platform, Kubernetes...
   *
   * A recruiter filling a support role has to read all thirty-eight to
   * find out whether the two that matter are there. Labelled groups are
   * read by jumping to the label -- and an ATS is indifferent, because
   * "Programming Languages: Python, Java" carries the same terms with
   * the same comma delimiter it already parses.
   *
   * WHAT THIS WILL NOT DO IS INVENT A TAXONOMY IT DOES NOT HAVE. The
   * groups below are recognised by name. A CV for a nurse, a solicitor
   * or an accountant matches almost none of them, and rather than
   * inventing labels for terms it does not understand, this leaves the
   * list exactly as it found it. Categorising is an improvement only
   * when the categories are right.
   */
  const _SKILL_GROUPS = [
    ['Programming Languages', /^(?:python|java|javascript|typescript|c\+\+|c#|c|go|golang|rust|ruby|php|swift|kotlin|scala|r|sql|t-sql|pl\/sql|bash|shell scripting|shell|powershell|matlab|perl|dart|vba|objective-c|solidity|assembly)$/i],
    ['Frameworks & Libraries', /^(?:react(?:\.js)?|angular|vue(?:\.js)?|next\.js|node(?:\.js)?|express(?:\.js)?|django|flask|fastapi|spring(?: boot)?|\.net|asp\.net|rails|laravel|jquery|graphql|rest apis?|restful apis?|html|html5|css|css3|tailwind|bootstrap|hugging face transformers|streamlit)$/i],
    ['Cloud & DevOps', /^(?:aws|amazon web services|azure|microsoft azure|gcp|google cloud(?: platform)?|kubernetes|k8s|docker|terraform|ansible|helm|jenkins|github actions|gitlab ci|ci\/cd|cloudformation|openshift|linux|unix|prometheus|grafana|datadog|elk stack|observability|monitoring|serverless|aws lambda|git|github|gitlab|cloud security|cloud migration)$/i],
    ['Data & AI', /^(?:machine learning|deep learning|pytorch|tensorflow|keras|scikit-learn|xgboost|nlp|natural language processing|computer vision|llms?|rag|mlops|mlflow|(?:apache )?spark|(?:apache )?airflow|(?:apache )?kafka|snowflake|databricks|dbt|etl|elt|hadoop|pandas|numpy|power bi|tableau|looker|data modell?ing|data warehousing|data engineering|data analysis|data analytics|data pipelines|analytics|statistics|a\/b testing|generative ai|prompt engineering|excel|microsoft excel|google sheets|pivot tables?|vlookup|forecasting|financial modell?ing|budgeting|variance analysis|kpis?|kpi reporting|business intelligence|bi|dashboards?|data visuali[sz]ation|reporting automation)$/i],
    ['Databases', /^(?:postgresql|postgres|mysql|mongodb|redis|oracle|sql server|dynamodb|elasticsearch|bigquery|cassandra|neo4j|sqlite|nosql)$/i],
    ['Security', /^(?:cyber ?security(?: solutions)?|information security|infosec|siem|soc|penetration testing|pen testing|owasp|incident response|vulnerability management|identity and access management|iam|zero trust|encryption|gdpr|iso 27001|soc 2|hipaa compliance|threat detection|security operations)$/i],
    ['Support & Platforms', /^(?:customer support|technical support|it support|end[- ]user support|help ?desk|service desk|troubleshooting|itil|zendesk|jira|confluence|servicenow|salesforce|freshdesk|intercom|sla management|escalation management|windows(?: and macos support| support)?|macos(?: support)?|ios|android|active directory|office 365|microsoft 365|remote desktop|ticketing systems)$/i],
    ['Architecture & Systems', /^(?:distributed systems|microservices|system design|systems design|cloud architecture|solution architecture|software architecture|event[- ]driven architecture|scalability|high availability|disaster recovery|site reliability|sre|api design|networking|infrastructure as code)$/i],
    // Last, and deliberately a shape rather than a list: these are the
    // tailored phrases, and they are the half of the section a recruiter
    // reads first.
    ['Core Competencies', /(?:management|collaboration|mentoring|mentorship|coaching|training|communication|leadership|problem[- ]solving|stakeholder|documentation|process improvement|onboarding|delivery|governance|reporting|facilitation|quality assurance|^agile$|^scrum$|^kanban$|^waterfall$|cost optimisation|cost optimization)/i],
  ];

  const _SKILL_HEAD = /^(?:TECHNICAL SKILLS|TECHNICAL PROFICIENCIES|SKILLS|CORE COMPETENCIES|AREAS OF EXPERTISE)\s*:?\s*$/i;
  const _MAX_SKILL_GROUPS = 6;

  function categoriseSkills(cvText, jobKeywords) {
    const text = String(cvText || '');
    if (!text) return { text, grouped: 0 };
    const lines = text.split('\n');

    const at = lines.findIndex((l) => _SKILL_HEAD.test(l.trim()));
    if (at === -1) return { text, grouped: 0 };

    let end = at + 1;
    const body = [];
    for (; end < lines.length; end++) {
      const t = lines[end].trim();
      if (!t) { if (body.length) break; continue; }
      if (/^[A-Z][A-Z &/]{3,}\s*:?\s*$/.test(t)) break;
      body.push(t);
    }
    if (!body.length) return { text, grouped: 0 };

    // ALREADY DONE. The generator runs this pass again on its way to the
    // file, and a second pass must find nothing to do or the two
    // documents drift apart.
    if (body.some((l) => /^[A-Z][A-Za-z &/]{1,28}:\s*\S/.test(l))) {
      return { text, grouped: 0 };
    }

    let items = body.join(', ').split(/\s*,\s*/)
      .map((s) => s.replace(/^[•\-*]\s*/, '').trim())
      .filter(Boolean);
    if (items.length < 8) return { text, grouped: 0 };   // short list reads fine as it is

    // A TERM ALREADY SPELLED OUT INSIDE ANOTHER IS NOT A SECOND TERM.
    //
    // The live CV listed "Cybersecurity Solutions" and "Cybersecurity",
    // "Windows and macOS Support" and "macOS". Dropping the shorter one
    // loses no keyword at all, because its text is still there, inside
    // the longer one, for any parser matching on substrings.
    const kept = [];
    for (const it of items) {
      const lc = it.toLowerCase();
      const swallowed = items.some((other) => {
        if (other === it) return false;
        const ol = other.toLowerCase();
        return ol.length > lc.length
          && new RegExp('\\b' + lc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(ol);
      });
      if (!swallowed && !kept.some((k) => k.toLowerCase() === lc)) kept.push(it);
    }
    items = kept;

    // A QUALIFIED TERM IS STILL THE SAME TERM.
    //
    // Every pattern in the taxonomy is anchored, which is what stops
    // "Customer Support" being read as a programming language. It also
    // means one adjective is enough to lose a term: "Advanced SQL",
    // "Power BI Dashboards" and "Python (pandas)" match nothing at all
    // and drop into "Additional:", so the two skills a business
    // operations posting actually named ended up on the unlabelled
    // line while the recognised deep learning frameworks kept theirs.
    //
    // The qualifier is stripped for the LOOKUP only. What prints is
    // what the CV said, because "Advanced SQL" is a stronger claim than
    // "SQL" and it is not this function's business to weaken it.
    const _QUAL = new RegExp('^(?:advanced|basic|intermediate|expert|proficient|strong'
      + '|working knowledge of|hands[- ]on|solid)\\s+'
      + '|\\s+(?:dashboards?|reporting|development|programming|scripting|queries'
      + '|querying|administration|fundamentals|essentials)$', 'gi');
    const _bare = (s) => String(s || '').replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(_QUAL, '').replace(/\s{2,}/g, ' ').trim();
    const _labelOf = (it) => {
      for (const [name, re] of _SKILL_GROUPS) if (re.test(it)) return name;
      const bare = _bare(it);
      if (bare && bare !== it) {
        for (const [name, re] of _SKILL_GROUPS) if (re.test(bare)) return name;
      }
      return '';
    };

    const buckets = new Map();
    let classified = 0;
    for (const it of items) {
      const label = _labelOf(it);
      if (!label) continue;
      classified++;
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push(it);
    }

    // Not enough of it is understood to label honestly.
    if (buckets.size < 3 || classified < items.length * 0.6) return { text, grouped: 0 };

    // Terms the taxonomy does not recognise go on their own line, which
    // claims nothing about them, rather than under a label that would be
    // wrong.
    const unknown = items.filter((it) => !_labelOf(it));
    if (unknown.length) buckets.set('Additional', unknown);

    // TOO MANY LABELS IS ITS OWN PROBLEM, AND THE FIX IS NOT TO PUT A
    // TERM UNDER THE WRONG ONE.
    //
    // Spilling the overflow into whichever group came last put React and
    // Node.js under "Programming Languages", which is wrong in a way any
    // engineer reading the CV would notice.
    //
    // Two moves instead, in this order, until the section is back inside
    // its line budget: merge two groups that share a real combined name,
    // then move the smallest group's terms down to "Additional". A group
    // holding one term is the first to go -- a whole line to say
    // "Databases: PostgreSQL" is not what the labels are for.
    // WHAT THE POSTING ASKED FOR, MATCHED ON WORDS AND NOT ON LETTERS.
    //
    // The old test was a bare two-way indexOf, which makes a one or two
    // letter skill match almost anything: "R" is inside "reporting",
    // "C" is inside "customer support", "Go" is inside "Django". A CV
    // listing R and C scored a hit against every keyword on the page,
    // so relevance was noise and the ordering fell through to taxonomy
    // order every time. Word boundaries, and only where the term
    // actually starts and ends on a word character, so "C++" and
    // ".NET" still match.
    const _esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const _has = (hay, needle) => {
      if (!hay || !needle) return false;
      if (hay === needle) return true;
      const b = /^[a-z0-9]/i.test(needle) ? '\\b' : '';
      const e = /[a-z0-9]$/i.test(needle) ? '\\b' : '';
      try { return new RegExp(b + _esc(needle) + e, 'i').test(hay); } catch (e2) { return false; }
    };
    const kw = (Array.isArray(jobKeywords) ? jobKeywords : [])
      .map((k) => String(k || '').toLowerCase().trim()).filter((k) => k.length > 1);
    const asked = (s) => {
      const t = String(s || '').toLowerCase();
      return kw.some((k) => _has(t, k) || _has(k, t));
    };
    const relevance = (list) => list.filter(asked).length;

    const rankOfGroup = new Map();
    _SKILL_GROUPS.forEach(([name], i) => rankOfGroup.set(name, i));
    rankOfGroup.set('Additional', _SKILL_GROUPS.length + 1);   // always last

    const PAIRS = [
      ['Frameworks & Libraries', 'Programming Languages', 'Languages & Frameworks'],
      ['Databases', 'Data & AI', 'Data & Databases'],
      ['Security', 'Support & Platforms', 'Support & Security'],
      ['Architecture & Systems', 'Cloud & DevOps', 'Cloud & Architecture'],
    ];
    let guard = 20;
    while (buckets.size > _MAX_SKILL_GROUPS && guard-- > 0) {
      const pair = PAIRS.find(([from, into]) => buckets.has(from) && buckets.has(into));
      if (pair) {
        const [from, into, combined] = pair;
        const merged = buckets.get(into).concat(buckets.get(from));
        rankOfGroup.set(combined, Math.min(rankOfGroup.get(into), rankOfGroup.get(from)));
        buckets.delete(from);
        buckets.delete(into);
        buckets.set(combined, merged);
        continue;
      }
      // THE GROUP THAT LOSES ITS LABEL IS THE ONE THE POSTING DID NOT
      // ASK FOR.
      //
      // This used to demote the smallest group. On a business
      // operations posting that read as: SQL and Power BI, the two
      // things the job actually named, dropped into "Additional:"
      // because their groups were short, while a long list of deep
      // learning frameworks kept a labelled line at the top. The
      // section then opened with PyTorch and Kubernetes on an
      // application for an analyst role, which is the reading the
      // grouping exists to prevent.
      //
      // Least relevant first, smallest as the tie-break. A group
      // carrying something the posting named keeps its label until
      // every group that carries nothing has already gone.
      const demote = [...buckets.keys()]
        .filter((k) => k !== 'Additional' && k !== 'Core Competencies')
        .sort((a, b) => {
          const d = relevance(buckets.get(a)) - relevance(buckets.get(b));
          if (d) return d;
          return buckets.get(a).length - buckets.get(b).length;
        })[0];
      if (!demote) break;
      const spilled = buckets.get(demote);
      buckets.delete(demote);
      buckets.set('Additional', (buckets.get('Additional') || []).concat(spilled));
    }

    // AND INSIDE A LINE, THE ASKED-FOR TERMS COME FIRST.
    //
    // A labelled line is read left to right and abandoned early. Eight
    // terms in, the one the posting named is past the point a scan
    // reaches. Stable, so everything else holds the order it had.
    for (const [label, list] of buckets) {
      if (label === 'Additional' && !kw.length) continue;
      buckets.set(label, list.slice().sort((a, b) => (asked(b) ? 1 : 0) - (asked(a) ? 1 : 0)));
    }

    // Taxonomy order breaks the ties. Size is not a tie-break worth
    // having: it would rank a long list of frameworks above the
    // languages they are written in.
    const taxonomyAt = (label) => {
      const i = rankOfGroup.has(label) ? rankOfGroup.get(label) : -1;
      return i === -1 ? _SKILL_GROUPS.length : i;
    };

    // Core Competencies leads: it is the tailored half and the half a
    // recruiter reads first. The rest follow by how much of each group
    // the posting actually asked for, so a support role does not open
    // its skills section with deep-learning frameworks.
    const order = [...buckets.keys()].sort((a, b) => {
      if (a === 'Core Competencies') return -1;
      if (b === 'Core Competencies') return 1;
      if (a === 'Additional') return 1;
      if (b === 'Additional') return -1;
      const d = relevance(buckets.get(b)) - relevance(buckets.get(a));
      if (d) return d;
      return taxonomyAt(a) - taxonomyAt(b);
    });

    const out = order.map((label) => label + ': ' + buckets.get(label).join(', '));
    lines.splice(at + 1, end - (at + 1), ...out);
    return { text: lines.join('\n'), grouped: out.length };
  }

  function scrubRedFlags(text) {
    const a = stripNonsenseTails(text);
    const b = stripFillerBullets(a.text);
    const c = cleanSkillsSection(b.text);
    return {
      text: c.text,
      tails: a.stripped,
      fillers: b.removed,
      skills: c.removed,
      total: a.stripped + b.removed + c.removed,
    };
  }

  function runRecruiterAudit({
    cvText = '',
    coverLetterText = '',
    jdText = '',
    jdTitle = '',
    jdCompany = '',
    candidateName = '',
    originalCV = '',
    // Anything else the candidate wrote that a figure may come from:
    // their stories, their profile as a whole.
    numberSources = null,
    jobKeywords = null,
    relevantProjects = null,
    education = null,
    experience = null,
    // Spoken languages and the citizenship/right-to-work claim, for
    // the Languages & Citizenship guarantee.
    languages = null,
    citizenship = '',
    // The profile's own certifications switch. OFF by default: the
    // section comes out unless the profile explicitly asks for it.
    certificationsVisible = false,
    // The candidate's ACTUAL location, from their profile. Not the
    // posting's. See ensureTruthfulLocation.
    profileLocation = '',
    // The posting's location, used only to decide whether the relocation
    // note is worth adding. Never printed as the candidate's own.
    jdLocation = '',
    // The profile's own relocation answers. Explicitly "no" keeps the
    // relocation segment off the header; a date is printed only if set.
    willingToRelocate = undefined,
    relocationDate = '',
    flags = {},
  } = {}) {
    const t0 = Date.now();
    cvText = _cleanCorruption(cvText, 'cv');
    coverLetterText = _cleanCorruption(coverLetterText, 'cover');
    const f = {
      truthfulLocation: flags.truthfulLocation !== false,
      buzzwords: flags.buzzwords !== false,
      quantification: flags.quantification !== false,
      vocabulary: flags.vocabulary !== false,
      titleEcho: flags.titleEcho !== false,
      firstSixSeconds: flags.firstSixSeconds !== false,
      // v2
      fillerWords: flags.fillerWords !== false,
      weakVerbs: flags.weakVerbs !== false,
      leadershipFirst: flags.leadershipFirst !== false,
      actionVerbs: flags.actionVerbs !== false,
      coverHealth: flags.coverHealth !== false,
      // v3
      honesty: flags.honesty !== false,
      summaryClamp: flags.summaryClamp !== false,
      bulletLength: flags.bulletLength !== false,
      // v4
      dateFormats: flags.dateFormats !== false,
      sectionHeaders: flags.sectionHeaders !== false,
      // v5
      hiringCompanyLies: flags.hiringCompanyLies !== false,
      // v6
      metricsDensity: flags.metricsDensity !== false,
      gpaOnUkIe: flags.gpaOnUkIe !== false,
      certCoherence: flags.certCoherence !== false,
      // v7
      projectQuality: flags.projectQuality !== false,
      // v8
      projectsInject: flags.projectsInject !== false,
      // v9
      acronymCasing: flags.acronymCasing !== false,
      // v10
      weakOpenerFix: flags.weakOpenerFix !== false,
      // v11
      yearsGuard: flags.yearsGuard !== false,
      // v12
      redFlagScrub: flags.redFlagScrub !== false,
      // v14: where the posting prints "Long Form (ACRO)", a CV claiming
      // either form carries both.
      acronymPairing: flags.acronymPairing !== false,
      // v15: the model's raw JSON envelope must never render as a CV,
      // and a role header must arrive in the one shape the renderer
      // reads (company, title, date -- not shouted, not inverted).
      envelope: flags.envelope !== false,
      roleShape: flags.roleShape !== false,
      // v16: certifications render only when the profile asks for them.
      certsOnlyWhenAsked: flags.certsOnlyWhenAsked !== false,
      // v16: the Languages & Citizenship line is a guarantee -- built
      // from the profile, mislabels repaired, EU Citizen on the page.
      citizenshipLine: flags.citizenshipLine !== false,
      // v13 -- ON by default. This was briefly opt-in on the belief that
      // sorting could demote a current role beneath a concurrent
      // part-time contract. It can, but only when concurrency exists, and
      // the pass is a no-op whenever the order is already correct: it
      // returns the text byte-identical rather than rewriting it. So the
      // switch only ever mattered for CVs that were genuinely out of
      // order, which is exactly the case it should fix. Pass
      // { strictDateOrder: false } to suppress it.
      strictDateOrder: flags.strictDateOrder !== false,
    };

    let outCV = cvText;
    let outCL = coverLetterText;
    const report = { fixes: [], warnings: [], timingMs: 0 };

    // v15: FIRST, because until these run nothing else here is looking
    // at a CV. The envelope strip undoes a failed upstream JSON parse;
    // the heading and header repairs give the renderer the one role
    // shape it reads.
    if (f.envelope && outCV) {
      try {
        const env = stripJsonEnvelope(outCV);
        if (env.stripped) {
          outCV = env.text;
          report.fixes.push('Stripped the model\'s JSON envelope from the CV -- the raw '
            + '{"tailoredResume": ...} wrapper was about to render as the document itself');
        }
        if (outCL) {
          const ecl = stripJsonEnvelope(outCL,
            ['tailoredCoverLetter', 'tailored_cover_letter', 'coverLetter', 'cover_letter']);
          if (ecl.stripped) {
            outCL = ecl.text;
            report.fixes.push('Stripped the model\'s JSON envelope from the cover letter');
          }
        }
      } catch (e) {}
    }
    // Before anything reads the title: the model was handed the raw
    // scraped string and pastes it into its own lines.
    if (jdTitle) {
      try {
        const sc = scrubRawTitle(outCV, jdTitle);
        const sl = scrubRawTitle(outCL, jdTitle);
        outCV = sc.text; outCL = sl.text;
        if (sc.scrubbed + sl.scrubbed > 0) {
          report.fixes.push('Cleaned the job title in ' + (sc.scrubbed + sl.scrubbed)
            + ' place(s): the posting was scraped as "' + String(jdTitle).trim()
            + '", and the site furniture after it is not part of the role');
        }
      } catch (e) {}
    }
    if (f.roleShape && outCV) {
      try {
        const eh = ensureExperienceHeading(outCV);
        if (eh.added) {
          outCV = eh.text;
          report.fixes.push('Inserted the missing PROFESSIONAL EXPERIENCE heading '
            + '(without it, not one role was recognised anywhere downstream)');
        }
        const rh = repairRoleHeaders(outCV, Array.isArray(experience) ? experience : []);
        if (rh.swapped || rh.deshouted) {
          outCV = rh.text;
          const parts = [];
          if (rh.swapped) parts.push('put the company above the title in ' + rh.swapped + ' role(s)');
          if (rh.deshouted) parts.push('title-cased ' + rh.deshouted + ' shouted job title(s)');
          report.fixes.push('Role headers: ' + parts.join(' and '));
        }
      } catch (e) {}
    }

    // v13: strict reverse-chronological order. Runs before every other
    // pass so the rest of the audit sees the final role order. Changes
    // ORDER only -- never a date value -- and does nothing at all when the
    // roles are already newest-first.
    if (f.strictDateOrder) {
      const sorted = sortExperienceByStartDate(outCV);
      if (sorted.sorted) {
        outCV = sorted.text;
        report.fixes.push('Sorted ' + sorted.roles + ' roles into strict start-date order (no dates changed)');
      }
    }

    // Within each role, lead with the bullets that answer THIS posting.
    // Order only -- no rewriting, no movement between roles.
    //
    // ONLY WHEN THERE IS NO PROFILE TO DEFER TO. The restore below
    // rebuilds each covered role in the order the profile records, so
    // running both means this one shuffles the lines and that one puts
    // them back -- wasted work, and a fix log that contradicts itself.
    // A profile that records the work records the order of it; without
    // one, relevance is the best available answer.
    const _exp = Array.isArray(experience) ? experience : [];
    if (jobKeywords && !_exp.length) {
      const ordered = orderBulletsByRelevance(outCV, jobKeywords);
      if (ordered.moved) {
        outCV = ordered.text;
        report.fixes.push('Re-ordered bullets in ' + ordered.moved
          + ' role(s) so the most relevant lead (no wording changed)');
      }
    }

    // WHAT THE MODEL LEFT OUT, COUNTED BEFORE ANYTHING HERE TRIMS.
    //
    // NO PER-ROLE CAP. The bullets a role gets are the bullets the
    // profile records.
    //
    // There used to be one here, at six for the recent roles and four
    // for the rest, on the reasoning that attention is finite. It is,
    // but that is a judgement about someone else's CV made by code that
    // has never seen the posting they are answering, and it removed work
    // its owner had deliberately written down. Twice now that has been
    // the complaint, in their words: "why did you limit my professional
    // experience roles bullets to 2 each? I never asked for that", and
    // then "remove that limit as it might also be preventing the actual
    // tailor of bullet points".
    //
    // What remains is the ORDERING above -- the bullets that answer this
    // posting lead -- and fitToOnePage, which trims only when trimming
    // actually achieves a page and puts everything back when it does
    // not. A page is a real constraint. Six was an opinion.
    // TWO try BLOCKS, NOT ONE.
    //
    // They shared one, so a throw anywhere in the counting skipped the
    // restore as well -- and the catch was empty, so the whole thing
    // became a silent no-op that looks exactly like the model having
    // returned everything. The restore is the half that changes the
    // document and it does not depend on the count.
    let _dropped = null;
    if (outCV) {
      try { _dropped = reportDroppedBullets(outCV, _exp); } catch (e) {}
    }
    if (outCV) {
      try {
        // Counted first, restored second, so the report says what the
        // tailoring actually did rather than what the page ended up
        // holding. Then the CV carries the whole history regardless,
        // which is the point: the prompt lives in an edge function
        // deployed separately, so a fix made only there does not reach
        // a single generated document until that deploy happens.
        const back = restoreDroppedBullets(outCV, _exp, jobKeywords);
        if (back.restored || back.reordered || back.reclaimed) {
          outCV = back.text;
          const parts = [];
          if (back.restored) parts.push('restored ' + back.restored + ' bullet(s) the tailoring dropped');
          if (back.reclaimed) parts.push('put back ' + back.reclaimed
            + ' original bullet(s) whose rewrite had lost a posting keyword ('
            + back.reclaimedKeywords.slice(0, 4).join(', ') + ')');
          if (back.reordered) parts.push('put ' + back.reordered + ' role(s) back into your profile\'s order');
          report.fixes.push('Work experience: ' + parts.join(' and ')
            + ', keeping the tailored rewrite wherever one came back.');
        }
        if (_dropped) {
          _dropped.restored = back.restored;
          if (back.restored >= _dropped.count) _dropped.kind = 'profile-bullets-restored';
          report.warnings.push(_dropped);
        }
        // A SILENT NO-OP IS THE ONE OUTCOME NOBODY CAN DEBUG.
        //
        // If the profile carried roles and not one of them could be
        // matched to a role on the page, the pass did nothing and the
        // document looks untouched -- indistinguishable from the model
        // having returned everything. Say so, with what it was looking
        // for and what it found, because every version of this bug so
        // far has been a field arriving under a name nobody expected.
        if (_exp.length && !back.matchedRoles) {
          report.warnings.push({
            kind: 'profile-experience-unmatched',
            profileRoles: _exp.length,
            cvRoles: back.cvRoles,
            note: 'Your profile records ' + _exp.length + ' role(s) and none of them could be '
              + 'matched to a role on the generated CV, so no bullet was restored and the '
              + 'order is the tailoring\'s rather than yours. Either the company names '
              + 'disagree, or the profile is not sending its bullets. Companies on the CV: '
              + (back.cvCompanies || []).join(', ') + '. Companies in the profile: '
              + _exp.map((e) => String((e && (e.company || e.employer || e.name)) || '?'))
                .join(', ') + '.',
          });
        } else if (_exp.length && back.matchedRoles && !back.profileBulletsSeen) {
          report.warnings.push({
            kind: 'profile-experience-has-no-bullets',
            profileRoles: _exp.length,
            note: 'The roles matched, but not one of them carried any bullet text, so there '
              + 'was nothing to restore. The profile is sending companies and titles '
              + 'without the work underneath them -- check which field the bullets save '
              + 'under and whether it is in the payload the extension reads.',
          });
        }
      } catch (e) {
        report.warnings.push({ kind: 'profile-bullets-restore-failed', note: String(e && e.message || e) });
      }
    }

    // Company and title on separate lines. Runs early: the role-shape
    // passes below all assume company, then title, then date, and a
    // merged line silently defeats every one of them.
    if (outCV) {
      try {
        const sp = splitCompanyAndTitle(outCV);
        if (sp.split) {
          outCV = sp.text;
          report.fixes.push('Split ' + sp.split + ' merged company/title line(s) '
            + '(a combined "Meta, Software Engineer" line fills Workday\'s required '
            + 'Company field with nothing and puts the same string in both fields)');
        }
      } catch (e) {}
    }

    // Where each role happened, onto the company line. After the split
    // above, so a company line is a company line.
    // Runs whenever there is a CV, not only when the profile carries
    // locations: half its job is re-delimiting a company line that
    // already swallowed its location, and that damage exists with or
    // without profile data.
    if (outCV) {
      try {
        const roles = Array.isArray(experience) ? experience : [];
        const rl = attachRoleLocations(outCV, roles);
        if (rl.attached) {
          outCV = rl.text;
          report.fixes.push('Added the location to ' + rl.attached + ' role(s), '
            + 'right-aligned on the company line (Workday and others map a '
            + 'per-role Location field, and this costs no extra lines)');
        }
        // A LOCATION THAT NEVER ARRIVES LOOKS EXACTLY LIKE ONE THAT WAS
        // NEVER ASKED FOR.
        //
        // Nothing here can invent a city, so a profile with no location
        // on a role simply produces a CV without one -- and the only
        // symptom is an absence, which is invisible until an employer's
        // form asks for it and it has to be typed by hand again. Say
        // which roles, by name.
        //
        // BUT THE VERDICT IS READ OFF THE PAGE, NOT OFF THE PROFILE.
        // This fired "4 role(s) have no location" on a profile whose
        // roles all HAD one -- the tailored text already carried each
        // city, the attach above had nothing to do, and the profile
        // object reaching this code was shaped differently from the
        // table row it came from. The claim in the note is that the CV
        // GOES OUT without a location; the CV is right here, so check
        // the CV. Only a role whose block on the finished page carries
        // no location is worth a warning.
        const _cvLines = outCV.split('\n');
        const _pageCarriesLocation = (companyName) => {
          const key = _eduNorm(companyName);
          if (key.length < 2) return false;
          let inExp = false;
          for (let i = 0; i < _cvLines.length; i++) {
            if (_EXP_HEAD.test(_cvLines[i])) { inExp = true; continue; }
            if (_ANY_HEAD.test(_cvLines[i])) { inExp = false; continue; }
            if (!inExp) continue;
            const l = _cvLines[i].trim();
            if (!l || /^\s*[-•*]/.test(l)) continue;
            const norm = _eduNorm(l.split('\t')[0]);
            if (!norm || (norm.indexOf(key) === -1 && key.indexOf(norm) === -1)) continue;
            // Company \t City, Country -- the attach above, or the
            // generator, already put it on the company line.
            if (l.indexOf('\t') !== -1) return true;
            // Company / City, Country / Title -- the tailored text's own
            // layout, a location line between company and title. A date
            // line is not a location, and neither is a bullet. The
            // re-delimiting pass above may already have turned the comma
            // into a tab; fold it back before judging the shape.
            const next = (_cvLines[i + 1] || '').trim().replace(/\t+/g, ', ');
            return /^[A-Za-z][^,\t]*,\s*[A-Za-z][^\t]*$/.test(next)
              && !ROLE_DATE_RE.test(next) && !/\b(?:19|20)\d{2}\b/.test(next)
              && !/^\s*[-•*]/.test(next);
          }
          return false;
        };
        const placeless = roles
          .filter((r) => r && (r.company || r.employer || r.name))
          .filter((r) => !_roleLocationOf(r))
          .map((r) => String(r.company || r.employer || r.name).trim())
          .filter((name) => name && !_pageCarriesLocation(name));
        if (placeless.length) {
          report.warnings.push({
            kind: 'roles-without-location',
            count: placeless.length,
            samples: placeless.slice(0, 4),
            note: placeless.length + ' role(s) in your profile have no location, so the CV '
              + 'goes out without one: ' + placeless.slice(0, 4).join(', ')
              + '. Workday and Greenhouse both map a Location field on every '
              + 'work-experience block, and an empty one gets typed by hand on '
              + 'every application. Add it as "City, Country" in your profile.',
          });
        }
      } catch (e) {}
    }

    // The headline under the name. Runs AFTER the company/title split, so
    // the real most-recent title is readable as its own line.
    if (outCV) {
      try {
        const hl = ensureHeadline(outCV, jdTitle, jdCompany);
        // The header as a whole, after every pass that writes into it.
        const tidied = tidyHeader(hl && hl.text ? hl.text : outCV, jdCompany);
        if (tidied.removed.length) {
          hl.text = tidied.text;
          report.fixes.push('Header: removed ' + tidied.removed.length
            + ' repeated line(s) (' + tidied.removed.join(', ') + ')');
        }
        // THE TEXT COMES BACK WHETHER OR NOT A HEADLINE WAS ADDED.
        //
        // This used to take hl.text only inside the `added` and
        // `replaced` branches, so any other repair the pass made was
        // computed and then thrown away -- which is how a CV kept
        // BOTH "Manager, Payroll Operations - Sub Saharan" and
        // "Manager, Payroll Operations" after the duplicate had
        // already been removed. Every early return carries the
        // original text unchanged, so this is safe on all of them.
        outCV = hl.text || outCV;
        if (hl.added) {
          // Same correction as the replace path below: this line is the
          // role being APPLIED for, so a message promising "only ever a
          // title your history contains" describes the old rule.
          report.fixes.push('Added the headline under your name to the role you are '
            + 'applying for ("' + hl.headline + '") -- the first line a screener '
            + 'reads, and the one a search indexes. Every real title stays stated '
            + 'with its dates in the employment block below.');
        } else if (hl.replaced) {
          // THE MESSAGE HAS TO MATCH WHAT THE CODE DOES.
          //
          // This said the opposite: "X is a title your history does not
          // contain, so it now reads Y", plus a warning telling the
          // reader to go and change the prompt rule. Both described the
          // OLD behaviour, where an unheld posting title was swapped
          // for a held one. That was deliberately reversed -- the line
          // under the name is the role being applied for -- so the
          // warning fired on almost every application, telling the user
          // to undo the thing they had asked for. A note that
          // contradicts the shipped behaviour is worse than no note.
          report.fixes.push('Set the headline under your name to the role you are '
            + 'applying for ("' + hl.headline + '", replacing "' + hl.was
            + '") -- the first line a screener reads, and the one a search '
            + 'indexes. Every real title stays stated with its dates in the '
            + 'employment block below.');
        }
      } catch (e) {}
    }

    // The header states where the candidate lives, not where the job is.
    // Runs beside the headline fix because it is the same fault on the
    // next line down: a field a parser reads as fact, filled with the
    // posting's value instead of the candidate's.
    // ONE FLAG TURNS IT OFF: flags.truthfulLocation === false.
    //
    // Asked to leave the header alone "if it is not causing serious
    // issue". My reading is that it is, and the reason is not taste: a
    // residence is a FACT a form asks about separately, so the page
    // asserting Sao Paulo while the phone number says +353 is not
    // aggressive targeting, it is an application that contradicts
    // itself in one line. It also makes every work-authorisation answer
    // on the same form refer to the wrong country. So this defaults on,
    // and it is one flag to disable rather than a code change.
    if (outCV && profileLocation && f.truthfulLocation) {
      try {
        const loc = ensureTruthfulLocation(outCV, profileLocation, jdLocation, citizenship,
          { willingToRelocate, relocationDate });
        if (loc.changed) {
          outCV = loc.text;
          // A wrong city corrected and a relocation note added are two
          // different events. Reporting the second as the first accuses
          // the document of a fault it did not have.
          report.fixes.push(loc.corrected
            ? 'Header location corrected from "' + loc.was + '" to "' + loc.now
              + '" -- it is read as where you live, and it sat beside your own '
              + 'phone number saying otherwise.'
            : 'Header now reads "' + loc.now + '". The posting is in another '
              + 'country, where a recruiter\'s first question about a foreign '
              + 'address is whether you would actually move, and saying nothing '
              + 'invites the assumption that you would not.');
          report.warnings.push({
            kind: loc.corrected ? 'header-claimed-the-jobs-location'
              : 'header-states-relocation',
            was: loc.was,
            now: loc.now,
            note: 'The CV header said "' + loc.was + '", which is the posting\'s '
              + 'location rather than yours. It matches what a recruiter filters '
              + 'on by asserting something untrue, on the same line as a phone '
              + 'number from another country, and it makes every work '
              + 'authorisation answer on the form refer to the wrong place.',
          });
        }
      } catch (e) {}
    }

    // A pivot must not open by borrowing the posting's title. Runs before
    // the audits below so everything downstream sees the corrected text.
    if (outCV && jdTitle) {
      const pivot = rewritePivotSummary(outCV, jdTitle);
      if (pivot.changed) {
        outCV = pivot.text;
        report.fixes.push('Summary no longer claims a title the employment history '
          + 'does not contain (a pivot is argued with real overlap, not a borrowed title)');
      }
    }

    // The other half of the same sentence. Runs whether or not a title
    // was borrowed, because "5+ years in X" is just as unsupported under
    // an honest title, and is checked against the record of what the
    // candidate did rather than against the skills list, which restates
    // the claim instead of evidencing it.
    if (outCV) {
      const domain = stripUnsupportedDomainClaim(outCV);
      if (domain.changed) {
        outCV = domain.text;
        report.fixes.push('Summary no longer claims years in a field the CV never shows '
          + '(a parser scores that at 100%; the first human screener stops reading)');
      }
    }

    // Percentages out. Runs before the wording audits so they see the
    // final sentence rather than one with a figure about to be removed.
    if (outCV) {
      const pct = stripPercentages(outCV);
      if (pct.removed) {
        outCV = pct.text;
        report.fixes.push('Removed percentage claims from ' + pct.removed
          + ' line(s); counts, durations and volumes were left untouched');
      }
    }
    if (outCL) {
      const pctCL = stripPercentages(outCL);
      if (pctCL.removed) outCL = pctCL.text;
    }

    // The company field is the company's name.
    if (outCV) {
      const co = cleanCompanyLine(outCV);
      outCV = co.text;
      if (co.cleaned) {
        report.fixes.push('Took the parenthetical off ' + co.cleaned + ' company name(s) so the '
          + 'employer field matches the company a recruiter searches for');
      }
    }

    // On a people-management application, each role's first people
    // bullet leads it. After the restore, which puts the profile's own
    // order back, and before the employment type is written into the
    // first bullet.
    if (outCV && f.leadershipFirst) {
      try {
        const lw = leadWithLeadership(outCV, jdTitle);
        if (lw.moved) {
          outCV = lw.text;
          report.fixes.push('Opened ' + lw.moved + ' role(s) with the bullet about the people you '
            + 'led, mentored or trained, since this is a management application');
        }
      } catch (e) {}
    }

    // Employment type out of the job title and into the description.
    if (outCV) {
      const emp = moveEmploymentType(outCV);
      outCV = emp.text;
      if (emp.moved) {
        report.fixes.push('Put the employment type back after ' + emp.moved
          + ' job title(s), as "(Contract)", instead of a bullet of its own');
      }
    }

    // And the same information when the profile carries it in its own
    // field rather than welded to the title. Runs second, so a role that
    // still arrives with "(Contract)" in the title is handled by the
    // pass above and not stated twice.
    if (outCV) {
      const et = attachEmploymentTypes(outCV, Array.isArray(experience) ? experience : []);
      if (et.attached) {
        outCV = et.text;
        report.fixes.push('Stated the employment type after ' + et.attached
          + ' job title(s) from your profile, so a contract or part-time role is not read as permanent');
      }
    }

    // A standard bolted onto the end of an unrelated bullet.
    if (outCV) {
      const bolt = stripBoltedStandards(outCV);
      outCV = bolt.text;
      if (bolt.removed) {
        report.fixes.push('Removed ' + bolt.removed + ' standard(s) bolted onto the end of '
          + 'a bullet that was not about them');
      }
      if (bolt.recased) {
        report.fixes.push('Corrected the casing of ' + bolt.recased + ' standard(s)');
      }
    }
    if (outCL) outCL = stripBoltedStandards(outCL).text;

    // A word used twice in one bullet. Reported, never rewritten -- the
    // correct fix needs a fact about the employer that this code does not
    // have, and inventing one is worse than the repetition.
    if (outCV) {
      const repeats = detectRepeatedWords(outCV);
      if (repeats.length) {
        report.warnings.push({
          kind: 'repeated-word-in-bullet',
          count: repeats.length,
          samples: repeats.slice(0, 3),
          message: 'A word appears twice in the same bullet (e.g. "'
            + repeats[0].word + '"). Reads as an unedited draft to a human; '
            + 'invisible to an ATS. Left as-is because rewording it needs '
            + 'facts about the role that only you have.',
        });
      }
    }

    // v8: guarantee the SELECTED PROJECTS section from structured profile
    // data (auto-fix). Runs first so every later audit sees the projects
    // text (e.g. the v7 link check then passes instead of false-flagging).
    // A missing PROJECTS section has exactly two causes, and only one
    // is fixable here: either the profile sent projects and the
    // injection below restores them, or the profile sent NONE and
    // silence would read as a bug. Say which it is.
    if (f.projectsInject && outCV && (!relevantProjects || !relevantProjects.length)
        && !/^\s*(SELECTED PROJECTS|PROJECTS)\b/im.test(outCV)) {
      report.warnings.push({
        kind: 'no-projects-anywhere',
        note: 'No PROJECTS section: the tailored text has none and your profile sent no '
          + 'projects to restore. If your profile does have projects, check they are saved '
          + 'under relevant_projects and reach the extension\'s payload.',
      });
    }
    if (f.projectsInject && relevantProjects && relevantProjects.length && outCV) {
      try {
        const r = ensureProjectsSection(outCV, relevantProjects);
        if (r.injected) {
          outCV = r.text;
          report.fixes.push(`projects: SELECTED PROJECTS ${r.replaced ? 'normalised' : 'injected'} (${relevantProjects.length} project(s))`);
        }
      } catch (e) {}
    }

    // One line per project, whichever route the section arrived by --
    // injected from the profile above, or written by the model.
    if (outCV) {
      try {
        const tp = tightenProjectBullets(outCV);
        if (tp.tightened || tp.dropped) {
          outCV = tp.text;
          const parts = [];
          if (tp.tightened) parts.push('shortened ' + tp.tightened + ' description(s) to one line');
          if (tp.dropped) parts.push('kept one bullet each, dropping ' + tp.dropped);
          report.fixes.push('Projects made concise: ' + parts.join('; ')
            + ' -- three descriptions at three lines each is nine lines of a page '
            + 'spent on side projects');
        }
      } catch (e) {}
    }

    // v16: certifications only when the posting asks for them.
    if (f.certsOnlyWhenAsked && outCV) {
      try {
        const cs = stripCertificationsSection(outCV, certificationsVisible);
        if (cs.removed) {
          outCV = cs.text;
          report.fixes.push('Removed the CERTIFICATIONS section -- the lines buy back '
            + 'space for the work. Switch certifications on in your profile to keep it.');
        }
      } catch (e) {}
    }

    // v16: the Languages & Citizenship line -- mislabels repaired, the
    // real line built from the profile, EU Citizen on the page where a
    // screener actually looks for it.
    if (f.citizenshipLine && outCV) {
      try {
        const cz = ensureCitizenshipLine(outCV, { languages, citizenship, profileLocation });
        if (cz.relabelled || cz.added) {
          outCV = cz.text;
          const parts = [];
          if (cz.relabelled) parts.push('relabelled a programming list that was wearing the '
            + '"Languages & Citizenship" label');
          if (cz.added) parts.push('put the real line on the page'
            + (cz.claim ? ' with "' + cz.claim + '"' : ''));
          report.fixes.push('Languages & Citizenship: ' + parts.join(' and '));
        }
      } catch (e) {}
      // After the citizenship line is in place, so its own label is
      // normalised alongside the model's.
      try {
        const nl = normaliseSkillLabels(outCV);
        if (nl.fixed) {
          outCV = nl.text;
          report.fixes.push('Title-cased ' + nl.fixed + ' skills group label(s) '
            + '(a shouted "Soft SKILLS:" beside "Programming:" reads as a mistake)');
        }
      } catch (e) {}
      // Last in the section: the labels are settled, so a group can be
      // judged by the label it will actually print with.
      try {
        const ss = sanitiseSkillsSection(outCV, jobKeywords);
        if (ss.dropped || ss.moved) {
          outCV = ss.text;
          const parts = [];
          if (ss.dropped) parts.push('removed ' + ss.dropped + ' item(s) that were posting '
            + 'phrases rather than skills, duplicates, or past the point anyone reads ('
            + ss.samples.slice(0, 4).join(', ') + ')');
          if (ss.moved) parts.push('moved ' + ss.moved + ' real skill(s) out of "Soft Skills", '
            + 'where a tool or a process is not a soft skill, into their own group');
          report.fixes.push('Skills section: ' + parts.join('; '));
        }
      } catch (e) {}
    }

    // Education dates back from the structured profile. Workday and the
    // rest of the enterprise tier have required From/To year fields on
    // the education block, and the tailored text reliably drops them.
    if (outCV && Array.isArray(education) && education.length) {
      try {
        const r = restoreEducationDates(outCV, education);
        if (r.added) {
          outCV = r.text;
          report.fixes.push('education: graduation year restored on ' + r.added
            + ' entr' + (r.added === 1 ? 'y' : 'ies')
            + ' (enterprise ATS education blocks require From/To years)');
        }
      } catch (e) {}
    }

    if (f.buzzwords) {
      const cv = purgeBuzzwords(outCV);
      const cl = purgeBuzzwords(outCL);
      outCV = cv.text;
      outCL = cl.text;
      if (cv.removed + cl.removed > 0) {
        report.fixes.push(`buzzwords: ${cv.removed} CV / ${cl.removed} cover-letter phrases removed`);
      }
      const allFlagged = Array.from(new Set([...(cv.flagged || []), ...(cl.flagged || [])]));
      if (allFlagged.length > 0) {
        report.warnings.push({ kind: 'buzzword-words-flagged', words: allFlagged });
      }
    }

    if (f.vocabulary && jdText) {
      const cv = mirrorJdVocabulary(outCV, jdText);
      const cl = mirrorJdVocabulary(outCL, jdText);
      outCV = cv.text;
      outCL = cl.text;
      if (cv.swaps + cl.swaps > 0) {
        report.fixes.push(`jd-vocabulary: ${cv.swaps + cl.swaps} synonyms swapped to exact JD terms`);
      }
    }

    // After the mirror, which deliberately leaves one form standing:
    // where the posting itself prints both forms ("Anti-Money
    // Laundering (AML)"), a CV that claims either carries both, so a
    // search for either finds it.
    if (f.acronymPairing && jdText && outCV) {
      try {
        const p = pairJdAcronyms(outCV, jdText);
        if (p.paired.length) {
          outCV = p.text;
          report.fixes.push('Paired ' + p.paired.length + ' acronym(s) with the full term the '
            + 'posting itself uses (' + p.paired.slice(0, 3).join(', ')
            + ') so both the ATS dictionary and a human search match');
        }
      } catch (e) {}
    }
    if (f.acronymPairing && jdText && outCV) {
      try {
        const d = degreeInAdWords(outCV, jdText);
        if (d.expanded.length) {
          outCV = d.text;
          report.fixes.push('Wrote ' + d.expanded.join(', ') + ' out in full, as the posting asks for that degree level, so a degree filter and a search for it both find it');
        }
      } catch (e) {}
    }

    if (f.titleEcho && jdTitle) {
      const cv = echoJobTitle(outCV, jdTitle, { kind: 'cv' });
      const cl = echoJobTitle(outCL, jdTitle, { kind: 'coverLetter' });
      outCV = cv.text;
      outCL = cl.text;
      if (cv.injected || cl.injected) {
        report.fixes.push(`title-echo: target role injected (cv:${cv.injected} cl:${cl.injected})`);
      }
    }

    if (f.quantification) {
      const q = quantificationAudit(outCV);
      if (q.unquantified.length > 0) {
        const warning = {
          kind: 'unquantified-bullets',
          count: q.unquantified.length,
          totalBullets: q.total,
          samples: q.unquantified.slice(0, 3),
        };
        // METRIC-LOSS DETECTION: when the tailored CV lost ALL numbers but
        // the ORIGINAL profile carried quantified bullets, that is a
        // rewrite regression, not missing source data. Surface the original
        // metric-bearing bullets so the user restores them -- we never
        // invent numbers ourselves.
        if (q.total > 0 && q.unquantified.length === q.total && originalCV) {
          const originalQuantified = String(originalCV).split('\n')
            .map((l) => l.trim().replace(/^([\-*•]|\d+\.)\s+/, ''))
            .filter((l) => l.length > 25 && /\d/.test(l) && SCALE_WORDS.test(l) && !/^\d{2}\/\d{4}|\b(19|20)\d{2}\b.*\|/.test(l))
            .slice(0, 3);
          if (originalQuantified.length > 0) {
            warning.severity = 'critical';
            warning.restoreHints = originalQuantified;
            warning.note = 'The tailored CV lost ALL metrics your original bullets carried. Restore numbers like: "' +
              originalQuantified[0].slice(0, 90) + '"';
          }
        }
        report.warnings.push(warning);
      }
    }

    if (f.firstSixSeconds) {
      const six = firstSixSecondsCheck(outCV, candidateName, jdTitle);
      if (!six.passes) {
        report.warnings.push({ kind: 'first-six-seconds', missing: six.missing });
      }
    }

    // v2: filler-word strip (auto-fix)
    if (f.fillerWords) {
      const cv = stripFillers(outCV);
      const cl = stripFillers(outCL);
      outCV = cv.text;
      outCL = cl.text;
      if (cv.removed + cl.removed > 0) {
        report.fixes.push(`fillers: ${cv.removed + cl.removed} adverbs removed`);
      }
    }

    // Padding tails on CV bullets: ", ensuring end-to-end efficiency".
    if (f.fillerWords && outCV) {
      try {
        const pad = stripPaddingTails(outCV, jobKeywords);
        if (pad.cut) {
          outCV = pad.text;
          report.fixes.push('Cut ' + pad.cut + ' padding tail(s) from bullets ('
            + pad.samples.slice(0, 3).map((x) => '"' + x + '"').join(', ') + ')');
        }
      } catch (e) {}
    }

    // v10: safe weak-opener auto-fix BEFORE the warning pass, so only the
    // genuinely ambiguous cases (no known gerund) still warn.
    if (f.weakOpenerFix && outCV) {
      const w = fixWeakOpeners(outCV);
      if (w.fixed > 0) {
        outCV = w.text;
        report.fixes.push(`weak-openers: ${w.fixed} bullet(s) rewritten to action verbs`);
      }
    }

    // v2: weak-verb opener flag. Your own verb comes back where the
    // tailoring weakened it and the sentence still reads; the rest are
    // flagged, those the tailoring added apart from those in your CV.
    if (f.weakVerbs) {
      const originals = _originalBullets(originalCV, experience);
      const r = restoreStrongOpeners(outCV, originals);
      if (r.restored.length) {
        outCV = r.text;
        report.fixes.push('weak verbs: ' + r.restored.length + ' bullet(s) given back your own verb ('
          + r.restored.map((x) => '"' + x.to.split(' ')[0] + '"').join(', ') + ')');
      }
      const w = weakVerbAudit(outCV, originals);
      const added = w.weak.filter((x) => x.added);
      const yours = w.weak.filter((x) => !x.added);
      if (added.length) report.warnings.push({ kind: 'weak-verbs-added', count: added.length, samples: added.slice(0, 3) });
      if (yours.length) report.warnings.push({ kind: 'weak-bullet-openers', count: yours.length, samples: yours.slice(0, 3), inProfile: originals.length > 0 });
    }

    // A tool named on a role that ended before the tool existed.
    if (outCV) {
      const early = toolsBeforeTheyExisted(outCV);
      if (early.length) report.warnings.push({ kind: 'tool-before-it-existed', count: early.length, samples: early.slice(0, 3) });
    }

    // Your own wording back where the reword added nothing (above).
    if (outCV && experience) {
      const mine = _originalBullets('', experience);
      const cut = repairCutAndStitchedBullets(outCV, mine, jdText);
      if (cut.repaired.length) {
        outCV = cut.text;
        report.fixes.push('your bullets: ' + cut.repaired.length + ' given back as you wrote them ('
          + [...new Set(cut.repaired.map((x) => x.why))].join('; ') + ')');
      }
      const r = restoreYourWording(outCV, mine, jobKeywords);
      if (r.restored.length) {
        outCV = r.text;
        report.fixes.push('your wording: ' + r.restored.length + ' bullet(s) the tailoring reworded without adding anything, given back as you wrote them');
      }
    }

    // The four gaps found by reading what Enhancv, Resume Worded,
    // Jobscan and Rezi score. Warnings only: every one of them needs a
    // judgement about the work that this code does not have, and a
    // rewrite it guessed at would be worse than the sentence it
    // replaced.
    if (outCV) {
      try {
        const tn = tenseAudit(outCV);
        if (tn.violations.length) {
          report.warnings.push({
            kind: 'tense-mismatch',
            count: tn.violations.length,
            samples: tn.violations.slice(0, 3),
            note: 'A role that has ended is described in the present tense. '
              + tn.violations.map((v) => '"' + v.verb + '"').slice(0, 3).join(', ')
              + ' should be past tense. It is the most common thing a reader '
              + 'notices and the writer does not.',
          });
        }
      } catch (e) {}

      try {
        const pr = pronounAudit(outCV);
        if (pr.violations.length) {
          report.warnings.push({
            kind: 'pronouns-in-bullets',
            count: pr.violations.length,
            samples: pr.violations.slice(0, 3),
            note: 'A CV is written in the implied first person, so "I", "we" and '
              + '"my" never need to be there. Every scoring tool marks them down '
              + 'and they read as a first draft.',
          });
        }
      } catch (e) {}

      try {
        const pv = passiveVoiceAudit(outCV);
        if (pv.violations.length) {
          report.warnings.push({
            kind: 'passive-or-duty-language',
            count: pv.violations.length,
            samples: pv.violations.slice(0, 3),
            note: '"Was responsible for the migration" and "Migrated 47 services" '
              + 'describe the same work, and only one says you did it. Passive '
              + 'voice hides agency, which is the only thing a bullet exists to '
              + 'establish.',
          });
        }
      } catch (e) {}

      try {
        const sc = scopeAudit(outCV);
        // Only worth saying on a CV with enough bullets for the absence
        // to mean something.
        if (sc.bullets >= 6 && sc.withScope === 0) {
          report.warnings.push({
            kind: 'no-scope-signals',
            count: sc.bullets,
            note: 'Not one bullet carries a number for scale: team size, budget, '
              + 'headcount, how many systems or stakeholders. That is the '
              + 'difference between "led the migration" and "led the migration of '
              + '47 services in 11 months", and on a senior '
              + 'application it is usually a profile with the numbers left out '
              + 'rather than a career without them.',
          });
        }
      } catch (e) {}
    }

    // v2: action-verb opener check (warning)
    if (f.actionVerbs) {
      const a = actionVerbAudit(outCV);
      if (a.weakOpeners.length > 0) {
        report.warnings.push({
          kind: 'non-action-verb-openers',
          count: a.weakOpeners.length,
          samples: a.weakOpeners.slice(0, 3).map((x) => x.sample),
        });
      }
    }

    // Every letter checked after it is written: stock sentences out,
    // figures only on the achievement they belong to, and a short body
    // made whole with the CV's own work. Before the health check, so
    // that reports on the letter that is sent.
    if (f.coverHealth && outCL) {
      try {
        const fixed = repairCoverLetter(outCV || cvText || '', outCL, { jdTitle, jobKeywords });
        if (fixed.fixes.length) {
          outCL = fixed.text;
          const by = (k) => fixed.fixes.filter((x) => x.kind === k);
          const parts = [];
          if (by('stock-sentence').length) parts.push('removed ' + by('stock-sentence').length + ' stock sentence(s)');
          if (by('figure-on-wrong-achievement').length) parts.push('cut ' + by('figure-on-wrong-achievement').length
            + ' figure(s) attached to the wrong achievement ('
            + by('figure-on-wrong-achievement').map((x) => '"' + x.figure + '"').join(', ') + ')');
          if (by('figure-not-on-cv').length) parts.push('cut ' + by('figure-not-on-cv').length
            + ' figure(s) that are not on your CV');
          if (by('body-made-whole').length) parts.push('added ' + by('body-made-whole')[0].added
            + ' achievement(s) from your CV to bring the body to length');
          report.fixes.push('Cover letter: ' + parts.join('; '));
        }
      } catch (e) {}
    }

    // v2: cover letter length + pronoun balance
    if (f.coverHealth && outCL) {
      const h = coverLetterHealth(outCL);
      if (h.tooLong) {
        report.warnings.push({ kind: 'cover-letter-too-long', wordCount: h.wordCount, target: 350 });
      }
      if (h.selfHeavy) {
        report.warnings.push({ kind: 'cover-letter-self-heavy', iCount: h.iCount, youCount: h.youCount });
      }
      // The two that mean the letter is incomplete rather than imperfect.
      // Raised as critical because a missing opening paragraph is not
      // something a reader forgives, and it is invisible to every other
      // pass: each one tidied the remains without noticing the hole.
      if (h.opensOnConnective) {
        report.warnings.push({
          kind: 'cover-letter-opening-lost', severity: 'critical', opening: h.opening,
          note: 'The body starts with a connective, so it refers back to an opening '
            + 'paragraph that is not there. Regenerate the letter before sending it.',
        });
      }
      if (h.tooShort) {
        report.warnings.push({
          kind: 'cover-letter-too-short', severity: 'critical',
          bodyWords: h.bodyWords, target: 150,
          note: h.bodyWords + ' words of body. There is no room in that for an opening, '
            + 'a proof point and a close, so one of the three is missing.',
        });
      }
    }

    // v3: honesty audit (warning only -- never rewrites the CV)
    if (f.honesty && originalCV && jobKeywords) {
      try {
        const h = honestyAudit({ tailoredCV: outCV, originalCV, jobKeywords });
        if (h.potentiallyFabricated.length > 0) {
          report.warnings.push({
            kind: 'potentially-fabricated-keywords',
            count: h.potentiallyFabricated.length,
            samples: h.potentiallyFabricated.slice(0, 6),
            note: 'Keywords present in tailored CV but absent from your original CV. Review before submitting.',
          });
        }
      } catch (e) {
        // Defensive: never let an audit failure break the pipeline.
      }
    }

    // v3: summary clamp (auto-fix: two rendered lines max + strip
    // "looking to..." sentences)
    if (f.summaryClamp && outCV) {
      try {
        // BEFORE the clamp, so a rebuilt summary is cut to two lines
        // like any other -- and after the role headers are repaired, so
        // the held titles and employers are readable as their own lines.
        const sr = repairSummary(outCV, { jdTitle, jobKeywords });
        if (sr.rebuilt) {
          outCV = sr.text;
          report.fixes.push(sr.reason === 'untrue'
            ? 'Rewrote the professional summary: it opened "' + sr.claimed
              + '", which is not a role your employment block contains. It now '
              + 'leads with the closest title you have actually held and states '
              + 'the years, the employers and one thing you did with a number on it.'
            : 'Rewrote the professional summary: it carried nothing a screener can '
              + 'check -- no scope, no number, only adjectives. It now states the '
              + 'discipline, the remit and what actually happened with the figures '
              + 'attached, all taken from the CV itself. Employer names, total years '
              + 'and place names are left out on purpose: they are the levers a '
              + 'reader judges on before reading the work, and they are already in '
              + 'the employment block below.');
          report.warnings.push({
            kind: 'summary-rebuilt-from-facts', severity: 'info',
            was: sr.was, now: sr.now, reason: sr.reason,
            note: 'Read it before you send: it is assembled from your own history, '
              + 'and a sentence you write yourself will always beat one assembled.',
          });
        }
        // THE TARGET ROLE, NAMED IN THE SUMMARY.
        //
        // Here and not with the headline, which is where this was first
        // wired. repairSummary runs below that point, read the sentence
        // this adds as the summary claiming a title the employment block
        // does not contain, and rebuilt the whole paragraph around a
        // company name: "Meta candidate with a background as a Software
        // Engineer". Correct behaviour from a check that had no way to
        // tell a claim from a candidacy, and the wrong place to have
        // written.
        //
        // THE TARGET ROLE, NAMED AT THE END OF THE SUMMARY.
        //
        // After repairSummary, so it is not read as a claim and rebuilt.
        // Before the clamp, so the paragraph is still cut to the two
        // lines a recruiter reads -- and the clamp's budget is reduced
        // by what the closing line costs, so the sentence carrying the
        // title is not the one the clamp throws away.
        // The owner wants it: an ATS reads the job title from the summary
        // below the header, so the closing line names the role.
        const st = ensureTitleInSummary(outCV, jdTitle, jdCompany, jdText);
        if (!st.added) outCV = st.text;
        const c = clampSummary(st.added ? st.text : outCV, {
          maxChars: 220 + (st.added ? st.sentence.length + 1 : 0),
        });
        // THE TEXT COMES BACK WHETHER OR NOT THE CLAMP DID ANYTHING.
        // Taking c.text only inside this branch threw away the closing
        // line on every summary short enough not to need clamping,
        // which is most of them.
        if (st.added) {
          outCV = c.text;
          report.fixes.push('Summary: named the target role at the end ("'
            + st.sentence + '"), which claims no title and no number of years');
        }
        if (c.clamped || c.removedSentences > 0) {
          outCV = c.text;
          const parts = [];
          if (c.removedSentences > 0) parts.push(`${c.removedSentences} "looking-to" sentence(s) stripped`);
          if (c.clamped) parts.push('summary tightened to two lines (recruiters read two on the way to the experience; they skip five)');
          report.fixes.push(`summary: ${parts.join(', ')}`);
        }
      } catch (e) {}
    }

    // v3: bullet length cap (warning only -- truncation would lose meaning)
    if (f.bulletLength && outCV) {
      const b = bulletLengthAudit(outCV, { maxChars: 280 });
      if (b.tooLong.length > 0) {
        report.warnings.push({
          kind: 'over-long-bullets',
          count: b.tooLong.length,
          samples: b.tooLong.slice(0, 3),
          note: 'Bullets longer than ~2 lines get skimmed past by recruiters. Consider tightening.',
        });
      }
    }

    // The same style word used again and again across the bullets.
    if (outCV) {
      try {
        const v = varyRepetition(outCV, jdText, jobKeywords);
        if (v.varied.length) {
          outCV = v.text;
          report.fixes.push('repetition: ' + v.varied.length + ' repeated word(s) varied (' + v.varied.slice(0, 3).join(', ') + ')');
        }
      } catch (e) {}
    }

    // v4: mixed date formats confuse ATS experience-duration extraction
    if (f.dateFormats && outCV) {
      try {
        const u = unifyDateFormats(outCV);
        if (u.changed) {
          outCV = u.text;
          report.fixes.push('dates: ' + u.changed + ' written as "January 2023" so every role uses one format');
        }
      } catch (e) {}
      const d = dateFormatAudit(outCV);
      if (!d.consistent) {
        report.warnings.push({
          kind: 'mixed-date-formats',
          formats: d.formats,
          note: 'CV mixes date formats (' + d.formats.map((x) => x.format).join(' + ') +
            '). ATS parsers extract experience duration most reliably from ONE consistent format.',
        });
      }
    }

    // v4: missing standard section headers stop ATS parsers finding blocks
    if (f.sectionHeaders && outCV) {
      const s = sectionHeaderAudit(outCV);
      if (s.missing.length > 0) {
        report.warnings.push({
          kind: 'missing-standard-headers',
          missing: s.missing,
          note: 'ATS parsers look for standard section headers. Missing/non-standard: ' + s.missing.join(', '),
        });
      }
    }

    // v5: hiring-company-in-wrong-bullet (the AMD-into-Meta fabrication).
    // This is a CRITICAL warning -- it represents an interview-killing
    // lie. Surfaced with a distinct kind so the popup can highlight it.
    if (f.hiringCompanyLies && outCV && jdCompany) {
      const hc = hiringCompanyAudit(outCV, jdCompany);
      if (hc.violations.length > 0) {
        report.warnings.push({
          kind: 'hiring-company-in-wrong-bullet',
          severity: 'critical',
          count: hc.violations.length,
          samples: hc.violations.slice(0, 3),
          note: 'CRITICAL: bullet(s) describe the hiring company (' + jdCompany +
            ') as part of work at a different employer. This is a fabrication a recruiter will flag. Edit before submitting.',
        });
      }
    }

    // v6: believable-metrics density
    if (f.metricsDensity && outCV) {
      const m = metricsDensityAudit(outCV);
      if (m.overclaiming) {
        report.warnings.push({
          kind: 'metrics-density-too-high',
          density: m.density,
          statBullets: m.statBullets,
          totalBullets: m.totalBullets,
          note: 'Most bullets carry a big precise stat (' + m.statBullets + '/' + m.totalBullets +
            '). A wall of jaw-dropping numbers reads as fabricated to senior recruiters. Keep the strongest 2-3 quantified wins per role and ground the rest qualitatively.',
        });
      }
    }

    // v6: certification coherence (CV only)
    if (f.certCoherence && outCV) {
      const c = certCoherenceAudit(outCV);
      if (c.scattered) {
        report.warnings.push({
          kind: 'certs-scattered',
          domains: c.domains,
          note: 'Certs span ' + c.domains.length + ' unrelated domains (' + c.domains.join(', ') +
            '). A scattered pile reads as padding; a focused 3-7 on-target set reads as a specialist. Trim certs that don\'t support the target role.',
        });
      }
    }

    // v6: UK/IE classification with US-style GPA suffix.
    // AUTO-FIX: strip the GPA off any Honours-classification line. Then
    // run the audit and only warn for residual cases (e.g. structured
    // edge cases the strip regex couldn't safely touch).
    if (f.gpaOnUkIe && outCV) {
      const stripped = stripGpaFromUkIeDegrees(outCV);
      if (stripped.stripped > 0) {
        outCV = stripped.text;
        report.fixes.push(`gpa-on-uk-ie: stripped US-style GPA from ${stripped.stripped} degree line(s)`);
      }
      const g = gpaOnUkIeDegreeAudit(outCV);
      if (g.violations.length > 0) {
        report.warnings.push({
          kind: 'gpa-on-uk-ie-degree',
          count: g.violations.length,
          samples: g.violations.slice(0, 2),
          note: 'UK/IE degrees use Honours classifications. Drop the US-style GPA suffix.',
        });
      }
    }

    // v7: project quality -- links (#1), tutorial-grade titles (#2),
    // open-source-on-personal-repo honesty (#3). All warnings only; this
    // maps 1:1 to how a real recruiter scoring engine grades PROJECTS.
    if (f.projectQuality && outCV) {
      const pq = projectQualityAudit(outCV);
      if (pq.linkless.length > 0) {
        report.warnings.push({
          kind: 'projects-missing-links',
          count: pq.linkless.length,
          totalProjects: pq.totalProjects,
          samples: pq.linkless.slice(0, 4).map((p) => p.title),
          note: pq.linkless.length + ' of ' + pq.totalProjects + ' project(s) have no GitHub or live-demo link. ' +
            'Recruiter scoring engines dock 30-50% for a linkless project (-3 to -5 points each). ' +
            'Add a working repo or live-demo URL to each.',
        });
      }
      if (pq.generic.length > 0) {
        report.warnings.push({
          kind: 'generic-project-titles',
          count: pq.generic.length,
          samples: pq.generic.slice(0, 4).map((p) => p.title),
          note: 'Tutorial-grade project titles (Todo App, Calculator, Weather App, basic CRUD, service clones) ' +
            'are penalised. One complex project beats five simple ones. Reframe around the hard problem you ' +
            'solved, or drop it.',
        });
      }
      if (pq.openSourceOwnRepo.length > 0) {
        report.warnings.push({
          kind: 'open-source-personal-repo',
          count: pq.openSourceOwnRepo.length,
          samples: pq.openSourceOwnRepo.slice(0, 4).map((p) => p.title),
          note: '"Open source" is scored as contributions to OTHERS\' projects. Labelling your own personal ' +
            'repo "open-source" caps at ~10 pts and can trigger a -3 to -5 deduction. Call it a "personal ' +
            'project", or cite a real external contribution (a merged PR / issue / repo you don\'t own).',
        });
      }
    }

    // v9: canonical acronym/proper-noun casing (auto-fix). Runs LAST so it
    // also fixes lowercase tokens introduced by earlier injection steps
    // ("...focus on Python, ml and data pipelines" -> "ML").
    if (f.acronymCasing) {
      const cv = fixAcronymCasing(outCV);
      const cl = fixAcronymCasing(outCL);
      outCV = cv.text;
      outCL = cl.text;
      if (cv.fixed + cl.fixed > 0) {
        report.fixes.push(`casing: ${cv.fixed + cl.fixed} tech term(s) canonicalised`);
      }
    }

    // v12: scrub server-generated red flags (nonsense keyword tails,
    // contentless filler bullets, non-technical junk in the skills list).
    if (f.redFlagScrub && outCV) {
      try {
        const r = scrubRedFlags(outCV);
        if (r.total > 0) {
          outCV = r.text;
          const bits = [];
          if (r.tails) bits.push(`${r.tails} nonsense keyword tail(s)`);
          if (r.fillers) bits.push(`${r.fillers} contentless bullet(s)`);
          if (r.skills) bits.push(`${r.skills} non-technical skill entr(y/ies)`);
          report.fixes.push('red-flags: removed ' + bits.join(', '));
        }
      } catch (e) {}
    }

    // v11: cap inflated years-of-experience claims to what the genuine CV
    // evidences, and flag a summary that describes a different profession.
    if (f.yearsGuard && outCV && originalCV) {
      try {
        const y = capYearsClaim(outCV, originalCV);
        if (y.capped > 0) {
          outCV = y.text;
          report.fixes.push(`years-claim: capped ${y.claimed} -> ${y.evidenced} years (matches your actual history)`);
          report.warnings.push({
            kind: 'years-inflated',
            severity: 'critical',
            claimed: y.claimed,
            evidenced: y.evidenced,
            note: `The summary claimed ${y.claimed} years of experience but your history evidences about ` +
              `${y.evidenced}. Corrected to ${y.evidenced}. A recruiter checks this by subtracting your earliest date.`,
          });
        }
        const drift = summaryPersonaDrift(outCV, originalCV);
        if (drift) {
          report.warnings.push({
            kind: 'summary-persona-drift',
            severity: 'critical',
            claimedTitle: drift.claimedTitle,
            note: `The summary presents you as "${drift.claimedTitle}", which appears nowhere in your genuine CV. ` +
              `Tailoring should reframe your real background, not invent a different profession. Review before submitting.`,
          });
        }
      } catch (e) {}
    }

    // WHAT IS PREVIEWED IS WHAT IS SENT.
    //
    // Section order, the canonical headings and the merge of the two
    // skills sections are all decided inside the DOCX generator, on the
    // way to the file. So the panel showed the model's raw output --
    // EDUCATION wherever it happened to land, CORE COMPETENCIES and
    // TECHNICAL SKILLS as two separate blocks -- while the attachment
    // went out reordered, renamed and merged. Two documents, one of them
    // invisible until it reached an employer.
    //
    // Calling the generator's own pass here, rather than reimplementing
    // it, is the same decision as measuring the page with measureCv:
    // there is one definition of the finished shape and both paths use
    // it. It is idempotent, so the generator running it again on the way
    // to the file changes nothing.
    if (outCV) {
      try {
        const DG = (typeof window !== 'undefined' && window.DocxGenerator)
          || (typeof global !== 'undefined' && global.DocxGenerator);
        if (DG && typeof DG.normalizeSections === 'function') {
          const before = outCV;
          const normalised = DG.normalizeSections(outCV);
          if (normalised && normalised !== before) {
            outCV = normalised;
            report.fixes.push('Sections normalised for the preview: standard headings, '
              + 'education last, one skills section');
          }
        }
      } catch (e) {}
    }

    // Labelled groups, once the two skills sections are one section.
    // Runs after the merge above and before the page is measured, since
    // it changes how many lines the section takes.
    if (outCV) {
      try {
        const grp = categoriseSkills(outCV, jobKeywords);
        if (grp.grouped) {
          outCV = grp.text;
          report.fixes.push('Grouped the skills section under ' + grp.grouped
            + ' labels (Programming Languages, Core Competencies and so on) so a '
            + 'recruiter scanning it can jump to the group the posting asked for');
        }
      } catch (e) {}
      // After the grouping, which can itself leave a heading of one.
      try {
        const rg = regroupSkills(outCV);
        if (rg.moved) {
          outCV = rg.text;
          report.fixes.push('Skills section: moved ' + rg.moved + ' item(s) under the heading '
            + 'they belong to and folded one-item headings into their nearest line');
        }
      } catch (e) {}
    }

    // ONE PAGE, LAST.
    //
    // Runs after every other pass, because every one of them changes the
    // length: projects are injected, education gains a date line, a
    // summary sentence comes out. Measuring before all that would fit the
    // wrong document.
    //
    // The generator squeezes spacing and the type scale first; this only
    // bites when four roles of real bullets will not fit at any readable
    // size, and it never takes a role below two bullets, never touches
    // the sole mention of a posting keyword, and stops the moment it
    // fits.
    if (outCV) {
      try {
        const fitted = fitToOnePage(outCV, jobKeywords);
        if (fitted.fits && (fitted.trimmed || fitted.projectsDropped || fitted.flattened)) {
          outCV = fitted.text;
          const spent = [];
          if (fitted.flattened) spent.push('grouped the skills back into one line');
          if (fitted.projectsDropped) spent.push('dropped ' + fitted.projectsDropped + ' project(s)');
          if (fitted.trimmed) {
            spent.push('dropped ' + fitted.trimmed + ' least-relevant bullet(s), levelled '
              + 'across the longest roles (never below two per role, never the sole '
              + 'mention of a keyword)');
          }
          report.fixes.push('Fitted to two pages: ' + spent.join('; '));
        }
        report.onePage = fitted.fits;
        // NOTHING WAS CUT, BECAUSE CUTTING WOULD NOT HAVE WORKED.
        //
        // Say so, and say what would. A CV 40% over a page cannot be
        // rescued by trimming bullets, and silently gutting the
        // employment history to arrive at 1.3 pages is the worst of both.
        if (fitted.reverted) {
          report.warnings.push({
            kind: 'two-pages',
            note: 'This CV runs to two pages and trimming bullets would not have '
              + 'changed that, so nothing was cut -- the roles are intact. To reach '
              + 'one page the content itself has to come down: shorten the project '
              + 'descriptions to a single line each, keep your four strongest '
              + 'certifications, and cut the summary to two sentences. Two pages '
              + 'with whole roles beats one and a bit with hollow ones.',
          });
        }
      } catch (e) {}
    }

    // The AI-tell reading, on the FINAL text, so the caller can drive a
    // rewrite from it rather than guessing. Reported, never acted on
    // here: the fix for a machine rhythm is a model writing differently,
    // not a regex operating on someone's CV.
    try {
      const CQ = (typeof window !== 'undefined' && window.ContentQualityEngine)
        || (typeof global !== 'undefined' && global.ContentQualityEngine);
      if (CQ && typeof CQ.scoreAiTells === 'function') {
        const prose = [outCV, outCL].filter(Boolean).join('\n');
        const r = CQ.scoreAiTells(prose);
        report.aiTells = {
          score: r.score,
          tells: r.tells,
          instruction: (typeof CQ.aiTellsInstruction === 'function')
            ? CQ.aiTellsInstruction(prose) : '',
          note: r.note,
        };
      }
    } catch (e) {}

    // The summary's opening profession, against the role applied for.
    // Needs only the finished page, so it still runs when the original
    // CV arrived as a structured object and the drift check above
    // could not.
    if (outCV && jdTitle) {
      try {
        const drift = summaryNamesAnotherProfession(outCV, jdTitle);
        if (drift) {
          report.warnings.push({
            kind: 'summary-names-another-profession',
            severity: 'critical',
            claimed: drift.claimed,
            target: drift.title,
            better: drift.better,
            note: 'Your summary opens by calling you a "' + drift.claimed
              + '" on an application for "' + drift.title + '" -- the first line a '
              + 'screener reads, announcing a different profession than the one '
              + 'they are hiring for. You also held "' + drift.better + '", which is '
              + 'the same family as this role. Lead with that instead; the work '
              + 'underneath does not change and nothing here is untrue either way.',
          });
        }
      } catch (e) {}
    }

    // The seven-gate readout, computed LAST so it scores the document
    // that actually ships rather than the one that arrived.
    try {
      report.filters = scoreSevenFilters({
        cvText: outCV, jdText, jdTitle, jobKeywords, warnings: report.warnings,
      });
      const blocked = report.filters.filter((f) => f.status === 'fail');
      if (blocked.length) {
        report.warnings.push({
          kind: 'filters-blocking',
          count: blocked.length,
          samples: blocked.map((f) => f.name),
          note: blocked.length + ' of the 7 screening gates would stop this application: '
            + blocked.map((f) => f.name + ' (' + f.reasons[0] + ')').join('; '),
        });
      }
    } catch (e) {}

    // THE LETTER IS THE ONE DOCUMENT THAT CAN SAY SOMETHING NEW.
    try {
      const echoes = coverLetterRestatesCv(outCV, outCL);
      if (echoes.length) {
        report.warnings.push({
          kind: 'cover-letter-restates-cv',
          count: echoes.length,
          samples: echoes.map((e) => e.overlap + '% "' + e.paragraph.slice(0, 60) + '"'),
          note: echoes.length + ' paragraph(s) of the cover letter restate a CV bullet ('
            + echoes.map((e) => e.overlap + '%').join(', ') + '). The recruiter reads both, '
            + 'so this spends the one document that can say what you would do HERE on '
            + 'repeating what the CV already says.',
        });
      }
    } catch (e) {}

    // The letter answers what the ad asks.
    try {
      const ans = letterAnswersTheAd(outCV, outCL, { jdText });
      outCL = ans.text;
      if (ans.added.length) report.fixes.push('cover letter: ' + ans.added.join(', ') + ' added, as the ad asks');
      if (ans.asks.length) report.warnings.push({ kind: 'ad-asks', samples: ans.asks });
    } catch (e) {}

    // Your job titles, as you held them.
    try {
      const lock = lockRoleTitles(outCV, experience);
      if (lock.restored.length) {
        outCV = lock.text;
        report.fixes.push('job titles: ' + lock.restored.map((r) => '"' + r.from + '" back to your "' + r.to + '"').join('; '));
      }
    } catch (e) {}

    // The posting's required qualifications, as Workday grades them.
    try {
      const rq = requiredQualifications(outCV, jobKeywords);
      if (rq) {
        report.required = rq;
        if (rq.listedOnly.length || rq.absent.length) report.warnings.push(Object.assign({ kind: 'required-qualifications' }, rq));
      }
    } catch (e) {}

    // Every figure is one you gave.
    try {
      const nums = inventedNumberAudit(outCV, outCL, { originalCV, sources: numberSources || [], jdText: [jdText, jdTitle].join('\n'), experience });
      outCV = nums.cvText; outCL = nums.coverText;
      if (nums.reverted.length) report.fixes.push('numbers: ' + nums.reverted.length + ' bullet(s) with a figure your CV never gave went back to your own wording ('
        + nums.reverted.map((r) => r.figures.join(', ')).join('; ') + ')');
      if (nums.removed.length) report.fixes.push('numbers: ' + nums.removed.length + ' sentence(s) with a figure from nowhere came out ('
        + nums.removed.map((r) => r.where + ': ' + r.figures.join(', ')).join('; ') + ')');
      if (nums.flagged.length) report.warnings.push({ kind: 'invented-numbers', count: nums.flagged.length, samples: nums.flagged });
    } catch (e) {}

    // Writing that reads as generated and has no safe automatic fix.
    try {
      const shapes = aiPatternAudit(outCV, outCL, jobKeywords);
      if (shapes.length) report.warnings.push({ kind: 'ai-patterns', count: shapes.length, samples: shapes });
    } catch (e) {}

    report.timingMs = Date.now() - t0;
    return { cvText: outCV, coverLetterText: outCL, report };
  }

  const RecruiterAudit = {
    runRecruiterAudit,
    // Exported so the boundary between a bolted-on standard and a real
    // mention can be asserted directly.
    stripBoltedStandards, cleanCompanyLine,
    purgeBuzzwords,
    quantificationAudit,
    mirrorJdVocabulary,
    pairJdAcronyms,
    degreeInAdWords,
    unifyDateFormats,
    varyRepetition,
    stripJsonEnvelope,
    ensureExperienceHeading,
    repairRoleHeaders,
    stripCertificationsSection,
    ensureCitizenshipLine, ensureTruthfulLocation, ensureHeadline,
    normaliseSkillLabels,
    sanitiseSkillsSection, regroupSkills, stripPaddingTails, leadWithLeadership, repairCoverLetter,
    weaveToolsIntoBullets,
    ensureTitleInSummary, restoreStrongOpeners, restoreYourWording, repairCutAndStitchedBullets, toolsBeforeTheyExisted, weakVerbAudit, _originalBullets,
    moveEmploymentType,
    restoreEducationDates, echoJobTitle, normaliseJobTitle, tidyHeader, coverLetterRestatesCv, aiPatternAudit, inventedNumberAudit, workOnlyMoney, lockRoleTitles, letterAnswersTheAd, requiredQualifications, scrubRawTitle, repairSummary, _historyFacts, scoreSevenFilters, summaryNamesAnotherProfession, summaryReadsBroken, sortExperienceByStartDate,
    firstSixSecondsCheck,
    // v2
    stripFillers,
    weakVerbAudit,
    actionVerbAudit,
    coverLetterHealth, coverLetterBody,
    // v3
    honestyAudit,
    clampSummary,
    bulletLengthAudit,
    // v4
    dateFormatAudit,
    sectionHeaderAudit,
    // v5
    hiringCompanyAudit,
    // v6
    metricsDensityAudit,
    gpaOnUkIeDegreeAudit,
    stripGpaFromUkIeDegrees,
    certCoherenceAudit,
    // v7
    projectQualityAudit,
    // v8
    buildProjectsSectionText,
    ensureProjectsSection,
    // v9
    fixAcronymCasing,
    // v10
    fixWeakOpeners,
    // v12
    scrubRedFlags,
    stripNonsenseTails,
    stripFillerBullets,
    cleanSkillsSection,
    // v11
    capYearsClaim,
    extractClaimedYears,
    evidencedYears,
    summaryPersonaDrift,
  };

  global.RecruiterAudit = RecruiterAudit;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = RecruiterAudit;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this)));
