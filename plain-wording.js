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
    // "parallelising downstream calls" is jargon for "running downstream
    // calls in parallel", which every reader follows. Only with a plain
    // object (calls, requests, jobs...), so the sentence stays whole.
    [/\bparalleli[sz](ed|ing|es|e)\s+((?:the |its |their |all |every )?(?:[\w-]+ ){0,3}?(?:calls|requests|jobs|tasks|queries|tests|workloads|steps|builds|reads|writes|lookups|fetches|processes|stages))\b/gi,
      (m, e, obj) => ({ ed: 'ran', ing: 'running', es: 'runs', e: 'run' })[e.toLowerCase()] + ' ' + obj + ' in parallel'],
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
    [/([.!?]\s+)In conclusion,\s*/g, '$1'],
    [/\bnavigat(ed|ing|e) the complexities of\b/gi, (m, e) => ({ ed: 'worked through', ing: 'working through', e: 'work through' })[e.toLowerCase()]],
    // More of the words a model reaches for and a person rarely writes
    // (Wikipedia's "Signs of AI writing"). Only the forms that cannot be a
    // technical term: a test harness and a customer journey stay.
    [/(?<!\b(?:test|wiring|cable|safety) )\bharness(ed|ing)\b/gi, (m, e) => ({ ed: 'used', ing: 'using' })[e.toLowerCase()]],
    [/\bgarner(ed|ing|s)?\b/gi, (m, e) => ({ ed: 'gained', ing: 'gaining', s: 'gains' })[String(e || '').toLowerCase()] || 'gain'],
    [/\bbolster(ed|ing|s)?\b/gi, (m, e) => ({ ed: 'strengthened', ing: 'strengthening', s: 'strengthens' })[String(e || '').toLowerCase()] || 'strengthen'],
    [/\b(?:stands|is|serves) as a testament to\b|\bis a testament to\b/gi, 'shows'],
    [/\b(?:stood|was|served) as a testament to\b|\bwas a testament to\b/gi, 'showed'],
    [/\bunderscor(es|ed|ing|e)\b(?= (?:my|the|our|your|his|her|their|this|that|how|a|an)\b)/gi, (m, e) => ({ es: 'shows', ed: 'showed', ing: 'showing', e: 'show' })[e.toLowerCase()]],
    [/\bmultifaceted\b/gi, 'varied'],
    [/\bholistic\b/gi, 'complete'],
    [/\bnuanced understanding\b/gi, 'detailed understanding'],
    [/\bin the realm of\b/gi, 'in'],
    [/\bembark(ed|ing|s)? on\b/gi, (m, e) => ({ ed: 'started', ing: 'starting', s: 'starts' })[String(e || '').toLowerCase()] || 'start'],
    [/\b(is|was|are|were|became|become|remains|remained) (?:the|a) cornerstone of\b/gi, '$1 central to'],
    [/\ba (?:rich )?tapestry of\b/gi, 'a mix of'],
    [/\bsubsequently\b/gi, 'later'],
    [/,?\s+thereby(?=\s)/gi, ','],
    [/\bwell[- ]versed in\b/gi, 'experienced in'],
    [/\bI am uniquely positioned to\b/gi, 'I can'],
    [/\buniquely positioned to\b/gi, 'well placed to'],
    [/^(\s*)(?:It is|It's) worth noting that\s+/gim, '$1'],
    [/([.!?]\s+)(?:It is|It's) worth noting that\s+/g, '$1'],
    [/^(\s*)Notably,\s*/gim, '$1'],
    [/([.!?]\s+)Notably,\s*/g, '$1'],
    // A line written to sound like insight before the point: the point
    // stands without it.
    [/^(\s*)(?:Here's the thing|Here is the thing|The thing is|At its core|To be clear|Let's be honest|Simply put|Make no mistake|Without further ado|In reality|Fundamentally|Honestly)[,:]\s*/gim, '$1'],
    [/([.!?]\s+)(?:Here's the thing|Here is the thing|The thing is|At its core|To be clear|Let's be honest|Simply put|Make no mistake|Without further ado|In reality|Fundamentally|Honestly)[,:]\s*/g, '$1'],
    // A tail that praises the writer instead of saying what the work did:
    // "..., highlighting my ability to deliver value." The result before
    // it stays; a tail with a number in it is a result too, and stays.
    [/,\s*(?:highlighting|showcasing|showing|demonstrating|underscoring|reflecting|emphasi[sz]ing|proving|illustrating) (?:my|our|his|her|their) (?:ability|capacity|skills?|expertise|commitment|strengths?|proficiency|dedication|passion|talent|aptitude|capabilit(?:y|ies)|readiness|knack)\b[^.!?\n\d]*(?=[.!?]|$)/gim, ''],
    [/,\s*(?:and\s+)?ensuring (?:(?:close|strong|full|clear|tight) )?alignment with (?:the |our |their )?(?:wider |overall |broader )?(?:business|company|organi[sz]ational|strategic|team|stakeholder|client)? ?(?:goals|objectives|priorities|strategy|needs|vision)\b[^.!?\n\d]*(?=[.!?]|$)/gim, ''],
  ];

  // In a letter or an email only. A CV bullet is written without a
  // subject, so "Serves as the main contact" there is a role, not a tell.
  const PROSE = [
    [/\bserves as (?=(?:a|an|the|our|my)\b)/gi, 'is '],
    [/\bserved as (?=(?:a|an|the|our|my)\b)(?!the (?:point|main|primary|first) (?:of )?contact)/gi, 'was '],
    [/\bboasts\b/gi, 'has'],
    // What a chat reply leaves behind, never part of a letter.
    [/(?:^|(?<=[.!?]\s))I hope this (?:helps|email finds you well|message finds you well|note finds you well|letter finds you well)[.!]?\s*/gim, ''],
    [/(?:^|(?<=[.!?]\s))(?:Certainly|Of course|Great question|Absolutely)!\s*/gim, ''],
    [/(?:^|(?<=[.!?]\s))Let me know if you(?:'d| would) like (?:me to [^.!?\n]*|any (?:changes|edits|adjustments)[^.!?\n]*|(?:a |another )?(?:different|shorter|longer|revised) (?:version|draft)[^.!?\n]*)[.!?]\s*/gim, ''],
    [/^\s*Here is (?:my|the|a|your) (?:tailored |revised |updated |final )?(?:cover letter|CV|resume|email|letter)[^.\n]*[:.]\s*$\n?/gim, ''],
    [/(?:^|(?<=[.!?]\s))As an AI(?: language model)?[^.!?\n]*[.!?]\s*/gim, ''],
    // The joining words a model opens sentences with. A person mostly
    // just says the next thing.
    [/^(\s*)In addition,\s*/gim, '$1Also, '],
    [/([.!?]\s+)In addition,\s*/g, '$1Also, '],
    [/^(\s*)(?:Consequently|Thus|Hence|Therefore|In summary|To summari[sz]e|To sum up|Overall|Ultimately|In essence|Essentially),\s*/gim, '$1'],
    [/([.!?]\s+)(?:Consequently|Thus|Hence|Therefore|In summary|To summari[sz]e|To sum up|Overall|Ultimately|In essence|Essentially),\s*/g, '$1'],
    [/\b(?:Nonetheless|Nevertheless),\s*/g, 'Still, '],
    [/\bFirstly,/g, 'First,'],
    [/\bSecondly,/g, 'Second,'],
  ];

  // One "Also," per letter. Three "Furthermore"s made into three "Also"s
  // are a pattern of their own: the first stays, the rest go (the
  // sentence stands without it).
  function oneAlso(text) {
    let seen = false;
    return text.replace(/(^|[.!?]\s+|\n[ \t]*)Also,\s+/g, (m, pre) => {
      if (!seen) { seen = true; return m; }
      return pre;
    });
  }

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
    for (const [re, to] of (kind === 'cv' ? WORDS : WORDS.concat(PROSE))) {
      out = out.replace(re, function (match) {
        // A job keyword inside the match: leave it exactly as written.
        const low = match.toLowerCase();
        if (kept.some((k) => low.indexOf(k) !== -1 || k.indexOf(low.trim()) !== -1)) return match;
        // "$1" from this match's own groups. Matching the found text again
        // on its own lost what a rule looks at around it ("serves as"
        // before "a", a full stop before "I hope this helps").
        const args = arguments;
        const rep = typeof to === 'function' ? to.apply(null, args) : to.replace(/\$(\d)/g, (x, n) => (typeof args[Number(n)] === 'string' ? args[Number(n)] : ''));
        return capitalLike(match, rep);
      });
    }
    if (kind !== 'cv') out = oneAlso(out);
    out = dashes(out);
    // A swap that removed a word can leave "  " or " ," behind.
    out = out.replace(/[ \t]{2,}/g, ' ').replace(/ ([,.;:])/g, '$1').replace(/,([.!?])/g, '$1').replace(/,,/g, ',');
    // A line or sentence that started with a capital still does, after an
    // opener like "Results-driven" or "In today's fast-paced world" went.
    const before = text.split('\n'), after = out.split('\n');
    if (before.length === after.length) {
      out = after.map((line, i) => {
        const a = (before[i].match(/[A-Za-z]/) || [''])[0], b = line.match(/[A-Za-z]/);
        return a && a === a.toUpperCase() && b && b[0] === b[0].toLowerCase() ? line.replace(/[a-z]/, (c) => c.toUpperCase()) : line;
      }).join('\n');
    }
    // After "AWS." as well as "today.", but not after an initial ("J. smith").
    out = out.replace(/([A-Za-z0-9)%][.!?]\s+)([a-z])/g, (m, p, c, at) => (/(?:\b(?:e\.g|i\.e|etc|approx|vs|inc|ltd|no)|(?:^|[\s(.])[A-Z])\.\s+$/i.test(out.slice(Math.max(0, at - 8), at + p.length)) ? m : p + c.toUpperCase()));
    return out.replace(/\u0000(\d+)\u0000/g, (m, i) => stash[Number(i)]);
  }

  const api = { clean, WORDS, PROSE };
  root.PlainWording = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
