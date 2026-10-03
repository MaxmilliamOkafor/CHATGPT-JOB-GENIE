/**
 * Job Genie - plain wording for the CV, cover letter and follow-up email
 *
 * Recruiters now bin applications that read as machine-written, and the
 * giveaways are a short, well-known list: "spearheaded", "leveraged",
 * "in today's fast-paced world", "I am excited to apply", dashes used as
 * pauses. This swaps each for what a person would write. It only ever
 * replaces wording, never removes a fact, a skill or a number.
 *
 * Three things are never touched:
 *   - email addresses and links (a swap inside one would break it);
 *   - any keyword from the job posting, passed in as `keep`, so an ATS
 *     check that looks for it still finds it;
 *   - the case of the first letter, so a swap at the start of a sentence
 *     or a bullet still starts with a capital.
 *
 * globalThis.PlainWording / module.exports
 */
(function (root) {
  'use strict';

  // [pattern, replacement]. Replacements keep the sentence grammatical:
  // a past-tense bullet verb becomes a past-tense verb.
  const WORDS = [
    [/\bspearhead(ed|ing|s)?\b/gi, (m, e) => ({ ed: 'led', ing: 'leading', s: 'leads' })[String(e || '').toLowerCase()] || 'lead'],
    [/\bleverag(ed|ing|es|e)\b/gi, (m, e) => ({ ed: 'used', ing: 'using', es: 'uses', e: 'use' })[e.toLowerCase()]],
    [/\butili[sz](ed|ing|es|e|ation)\b/gi, (m, e) => ({ ed: 'used', ing: 'using', es: 'uses', e: 'use', ation: 'use' })[e.toLowerCase()]],
    [/\borchestrat(ed|ing|es|e)\b/gi, (m, e) => ({ ed: 'coordinated', ing: 'coordinating', es: 'coordinates', e: 'coordinate' })[e.toLowerCase()]],
    [/\bchampion(ed|ing)\b/gi, (m, e) => ({ ed: 'led', ing: 'leading' })[e.toLowerCase()]],
    [/\bfoster(ed|ing)\b/gi, (m, e) => ({ ed: 'built', ing: 'building' })[e.toLowerCase()]],
    [/\bshowcas(ed|ing)\b/gi, (m, e) => ({ ed: 'showed', ing: 'showing' })[e.toLowerCase()]],
    [/\bdelv(ed|ing|e) into\b/gi, (m, e) => ({ ed: 'looked into', ing: 'looking into', e: 'look into' })[e.toLowerCase()]],
    [/\bseamless(ly)?\b/gi, (m, e) => (e ? 'smoothly' : 'smooth')],
    [/\bmeticulous(ly)?\b/gi, (m, e) => (e ? 'carefully' : 'careful')],
    [/\bcutting[- ]edge\b/gi, 'modern'],
    [/\bstate[- ]of[- ]the[- ]art\b/gi, 'modern'],
    [/\bplayed a pivotal role in\b/gi, 'helped'],
    [/\bpivotal\b/gi, 'key'],
    [/\b(?:was|were) instrumental in\b/gi, 'helped with'],
    [/\bseasoned\b/gi, 'experienced'],
    [/\badept at\b/gi, 'skilled at'],
    [/\b(?:a )?proven track record in\b/gi, 'experience in'],
    [/\b(?:a )?proven track record of\b/gi, 'a record of'],
    [/\bresults[- ](?:driven|oriented),?\s+/gi, ''],
    [/\bhighly motivated,?\s+/gi, ''],
    [/\bdynamic\s+(?=(?:professional|team|environment|individual|leader)\b)/gi, ''],
    [/\b(?:in )?today'?s fast[- ]paced (?:world|environment|landscape|market)\b,?\s*/gi, ''],
    [/\bin the ever[- ]evolving (?:world|landscape|field) of\b/gi, 'in'],
    [/\bever[- ]evolving\b/gi, 'changing'],
    [/\bpassionate about\b/gi, 'interested in'],
    [/\b(?:a )?deep passion for\b/gi, 'a real interest in'],
    [/\bsynergies\b/gi, 'shared work'],
    [/\brobust understanding\b/gi, 'good understanding'],
    [/\bI am (?:very |really |truly )?(?:excited|thrilled|eager|delighted) to\b/gi, 'I would like to'],
    [/\bI am confident (?:that )?I would be a (?:great|perfect|strong|excellent) (?:fit|addition)\b/gi, 'I think I would fit the team well'],
    [/\b(?:aligns|align) perfectly with\b/gi, 'matches'],
    [/^(\s*)(?:Furthermore|Moreover|Additionally),\s*/gim, '$1Also, '],
    [/([.!?]\s+)(?:Furthermore|Moreover|Additionally),\s*/g, '$1Also, '],
    [/^(\s*)In conclusion,\s*/gim, '$1'],
    [/\bnavigat(ed|ing|e) the complexities of\b/gi, (m, e) => ({ ed: 'worked through', ing: 'working through', e: 'work through' })[e.toLowerCase()]],
  ];

  // Dashes used as pauses read as generated. A dash between two numbers is
  // a range and stays a range.
  function dashes(text) {
    return text
      .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1-$2')
      .replace(/(\w)\s*\u2014\s*(\w)/g, '$1, $2')
      .replace(/\s+\u2013\s+/g, ', ')
      .replace(/\u2014/g, ', ');
  }

  function capitalLike(original, replacement) {
    if (!replacement) return replacement;
    const first = original.replace(/^[^A-Za-z]+/, '')[0] || '';
    if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
      return replacement.replace(/^(\s*)([a-z])/, (m, sp, c) => sp + c.toUpperCase());
    }
    return replacement;
  }

  const PROTECT = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\bhttps?:\/\/\S+|\bwww\.\S+/gi;

  /**
   * text: the document; kind: 'cv' | 'letter' | 'email' (all use the same
   * list today); keep: job keywords that must survive word for word.
   */
  function clean(text, kind, keep) {
    if (!text || typeof text !== 'string') return text;
    const kept = (Array.isArray(keep) ? keep : []).map((k) => String(k || '').toLowerCase().trim()).filter((k) => k.length >= 3);
    const stash = [];
    let out = text.replace(PROTECT, (m) => { stash.push(m); return '\u0000' + (stash.length - 1) + '\u0000'; });
    for (const [re, to] of WORDS) {
      out = out.replace(re, function (match) {
        // A job keyword inside the match: leave it exactly as written.
        const low = match.toLowerCase();
        if (kept.some((k) => low.indexOf(k) !== -1 || k.indexOf(low.trim()) !== -1)) return match;
        const rep = typeof to === 'function' ? to.apply(null, arguments) : match.replace(new RegExp(re.source, re.flags.replace('g', '')), to);
        return capitalLike(match, rep);
      });
    }
    out = dashes(out);
    // A swap that removed a word can leave "  " or " ," behind.
    out = out.replace(/[ \t]{2,}/g, ' ').replace(/ ([,.;:])/g, '$1');
    // A line or sentence that started with a capital still does, after an
    // opener like "Results-driven" or "In today's fast-paced world" went.
    const before = text.split('\n'), after = out.split('\n');
    if (before.length === after.length) {
      out = after.map((line, i) => {
        const a = (before[i].match(/[A-Za-z]/) || [''])[0], b = line.match(/[A-Za-z]/);
        return a && a === a.toUpperCase() && b && b[0] === b[0].toLowerCase() ? line.replace(/[a-z]/, (c) => c.toUpperCase()) : line;
      }).join('\n');
    }
    out = out.replace(/([a-z0-9)][.!?]\s+)([a-z])/g, (m, p, c, at) => (/\b(?:e\.g|i\.e|etc|approx|vs|inc|ltd|no)\.\s+$/i.test(out.slice(Math.max(0, at - 8), at + p.length)) ? m : p + c.toUpperCase()));
    return out.replace(/\u0000(\d+)\u0000/g, (m, i) => stash[Number(i)]);
  }

  const api = { clean, WORDS };
  root.PlainWording = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
