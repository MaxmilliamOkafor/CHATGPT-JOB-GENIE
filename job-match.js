/**
 * Job Genie - How well a posting fits your profile, before tailoring
 *
 * Daily Job Search can return hundreds of postings. This puts the ones
 * your background already covers at the top, so the best ones get
 * applied to first.
 *
 * The posting's requirements come from the same reader the tailoring
 * uses (JDRequirements), so a benefits line or a company pitch is not
 * counted. Each requirement is looked for in your profile: skills,
 * job titles, experience, projects and certifications. A required skill
 * counts three times, a responsibility or soft skill twice, a
 * nice-to-have once.
 *
 * This is a sorting aid. It is not the keyword match of the finished
 * CV: tailoring still writes every posting keyword into the CV.
 *
 * window.JobMatch / module.exports
 */
(function (root) {
  'use strict';
  const JR = () => root.JDRequirements || (typeof JDRequirements !== 'undefined' ? JDRequirements : null);
  const TX = () => root.KeywordTaxonomy || (typeof KeywordTaxonomy !== 'undefined' ? KeywordTaxonomy : null);
  const WEIGHT = { required: 3, responsibility: 2, soft: 2, preferred: 1 };

  function _strings(v, depth) {
    const d = depth || 0;
    if (v == null || d > 4) return [];
    if (typeof v === 'string') return [v];
    if (typeof v === 'number') return [];
    if (Array.isArray(v)) return v.flatMap((x) => _strings(x, d + 1));
    if (typeof v === 'object') return Object.values(v).flatMap((x) => _strings(x, d + 1));
    return [];
  }

  /** Everything in the profile that can show a skill, as one text. */
  function profileText(profile) {
    const p = profile || {};
    const parts = []
      .concat(_strings(p.skills))
      .concat(_strings(p.professional_experience))
      .concat(_strings(p.relevant_projects))
      .concat(_strings(p.certifications))
      .concat(_strings(p.achievements))
      .concat(_strings(p.education))
      .concat(_strings(p.languages));
    return parts.map((s) => String(s).trim()).filter(Boolean).join('\n');
  }

  /** Past job titles, newest first, as search keywords. */
  function profileTitles(profile, limit) {
    const out = [];
    const seen = new Set();
    for (const e of Array.isArray(profile && profile.professional_experience) ? profile.professional_experience : []) {
      const raw = e && (e.title || e.job_title || e.position || e.role);
      if (!raw) continue;
      const t = String(raw).replace(/\s*[(\[{][^)\]}]*[)\]}]/g, ' ').replace(/[|:;].*$/, '').replace(/\s+/g, ' ').trim();
      const k = t.toLowerCase();
      if (t.length < 3 || t.length > 60 || seen.has(k)) continue;
      seen.add(k);
      out.push(t);
      if (out.length >= (limit || 12)) break;
    }
    return out;
  }

  function _found(text, label) {
    const tx = TX();
    if (tx && typeof tx.appearsIn === 'function') {
      try {
        if (tx.appearsIn(text, label)) return true;
        if (typeof tx.impliedIn === 'function' && tx.impliedIn(text, label)) return true;
        return false;
      } catch (e) { /* fall through to the plain test */ }
    }
    const esc = String(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^\\w])' + esc + '(?![\\w])', 'i').test(text);
  }

  /**
   * { score 0-100, matched[], missing[] (required first) } or null when
   * the posting states no requirements that can be read.
   */
  function score(jobText, profileCorpus) {
    const jr = JR();
    const text = String(jobText || '');
    const corpus = String(profileCorpus || '');
    if (!jr || !text.trim() || !corpus.trim()) return null;
    let reqs;
    try { reqs = (jr.extract(text).requirements || []).filter((r) => r && r.coverage !== false); } catch (e) { return null; }
    if (!reqs.length) return null;
    let have = 0, total = 0;
    const matched = [], missing = [];
    const order = { required: 0, responsibility: 1, soft: 2, preferred: 3 };
    reqs.sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4));
    for (const r of reqs) {
      const w = WEIGHT[r.status] || 1;
      total += w;
      if (_found(corpus, r.label)) { have += w; matched.push(r.label); } else missing.push(r.label);
    }
    return { score: Math.round((have / total) * 100), matched, missing };
  }

  const api = { profileText, profileTitles, score };
  root.JobMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
