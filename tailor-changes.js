/**
 * Job Genie - What the tailoring changed, in a few lines you can check
 *
 * A tailored CV used to arrive with nothing but a coverage gauge. To know
 * whether it was safe to send you had to read the whole page against your
 * own and spot the differences yourself. This says it in at most five
 * plain lines:
 *
 *   - which of the job's keywords the CV now says that your own CV did not
 *   - the keyword coverage before and after
 *   - what the last pass took out or tidied, and why
 *   - which keywords are still missing, and that they were left out on
 *     purpose (nothing you cannot back up is ever added)
 *
 * "Before" is your own CV text (the profile the tailoring started from).
 * Matching uses KeywordTaxonomy.appearsIn when it is loaded, so the lines
 * agree with the gauge; otherwise a whole-word, case-insensitive match.
 *
 * globalThis.TailorChanges / module.exports
 */
(function (root) {
  'use strict';

  const MAX_NAMED = 6;

  // The last pass (cv-polish.js) records a tag for each kind of change.
  // The ones a recruiter would notice get a sentence; the purely cosmetic
  // ones (bullet length, tool spelling, skills laid out in lines) are left
  // out so the list stays short.
  const POLISH_LINES = [
    ['unbacked skill', 'Removed skills your CV does not show you using, so nothing listed can be questioned at interview.'],
    ['headline claim', 'Cut the headline back to the role your experience supports.'],
    ['tools from bullets', 'Added tools named in your bullets to the Skills section, so an ATS finds them there too.'],
    ['employer not a skill', 'Took an employer name out of the Skills list.'],
  ];

  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function makeMatcher() {
    const KT = root.KeywordTaxonomy;
    if (KT && typeof KT.appearsIn === 'function') {
      return (text, term) => { try { return KT.appearsIn(text, term); } catch (e) { return plainHas(text, term); } };
    }
    return plainHas;
  }

  function plainHas(text, term) {
    const t = String(term || '').trim();
    if (!t) return false;
    return new RegExp('(^|[^\\w+#])' + escapeRe(t) + '(?=$|[^\\w+#])', 'i').test(String(text || ''));
  }

  function cleanKeywords(list) {
    const seen = new Set();
    const out = [];
    for (const k of [].concat(list || [])) {
      const label = String(k && typeof k === 'object' ? k.keyword || k.term || k.name || '' : k || '').trim();
      const key = label.toLowerCase();
      if (!label || seen.has(key)) continue;
      seen.add(key);
      out.push(label);
    }
    return out;
  }

  function nameList(items) {
    const shown = items.slice(0, MAX_NAMED);
    const more = items.length - shown.length;
    return shown.join(', ') + (more > 0 ? ` and ${more} more` : '');
  }

  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

  /**
   * summarise({ before, after, keywords, polishChanges })
   *   before        your own CV / profile text
   *   after         the tailored CV text
   *   keywords      the job's keywords (strings or {keyword})
   *   polishChanges tags recorded by CvPolish.polishCv
   * Returns { lines: [string], added, missing, before: %, after: % }.
   */
  function summarise(o) {
    const opts = o || {};
    const before = String(opts.before || '');
    const after = String(opts.after || '');
    const keywords = cleanKeywords(opts.keywords);
    const has = makeMatcher();
    const lines = [];
    if (!after.trim()) return { lines, added: [], missing: [], before: 0, after: 0 };

    const inBefore = before.trim() ? keywords.filter((k) => has(before, k)) : [];
    const inAfter = keywords.filter((k) => has(after, k));
    const beforeSet = new Set(inBefore.map((k) => k.toLowerCase()));
    const added = before.trim() ? inAfter.filter((k) => !beforeSet.has(k.toLowerCase())) : [];
    const missing = keywords.filter((k) => !has(after, k));
    const beforePct = pct(inBefore.length, keywords.length);
    const afterPct = pct(inAfter.length, keywords.length);

    if (keywords.length && before.trim()) {
      lines.push(afterPct > beforePct
        ? `Keyword coverage: ${beforePct}% in your own CV, ${afterPct}% now (${inAfter.length} of ${keywords.length}).`
        : `Keyword coverage: ${afterPct}% (${inAfter.length} of ${keywords.length}), the same as your own CV.`);
    } else if (keywords.length) {
      lines.push(`Keyword coverage: ${afterPct}% (${inAfter.length} of ${keywords.length}).`);
    }
    if (added.length) {
      lines.push(`Now says, in the job's own words: ${nameList(added)}.`);
    }

    const tags = new Set([].concat(opts.polishChanges || []));
    // Five lines at most, and the "not added" line always keeps its place:
    // it is the one that tells you nothing was invented.
    const room = 5 - lines.length - (missing.length ? 1 : 0);
    lines.push(...POLISH_LINES.filter(([tag]) => tags.has(tag)).map(([, s]) => s).slice(0, Math.max(0, room)));

    if (missing.length) {
      lines.push(`Not added, because your CV does not show them: ${nameList(missing)}. Add them yourself only if they are true.`);
    }

    return { lines, added, missing, before: beforePct, after: afterPct };
  }

  const api = { summarise, POLISH_LINES };
  root.TailorChanges = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
