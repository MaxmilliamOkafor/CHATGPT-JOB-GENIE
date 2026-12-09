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

  // ===================================================================
  // THE MUST-HAVES, COUNTED THE WAY AN AI SCREENER COUNTS THEM
  // -------------------------------------------------------------------
  // Workday HiredScore gives an A or B only when every basic
  // qualification is met, a C when most are, a D when most are not. A
  // basic qualification is a line in the posting's requirements list, not
  // a word in the company pitch ("we own the ledger and reliability...").
  // "At least one of Java, Ruby, Go or Scala" is ONE requirement that any
  // of the four meets. Soft traits and spoken languages are not counted
  // here: a trait is not a qualification a CV can prove or lack, and a
  // language is checked by the posting gates against your profile.
  // ===================================================================
  const _LANGUAGE = /^(?:english|german|french|spanish|italian|portuguese|dutch|polish|arabic|mandarin|chinese|japanese|korean|hindi|russian|turkish|swedish|danish|norwegian|finnish|irish|czech|greek|hebrew|romanian|hungarian|ukrainian)$/i;
  const _EITHER = /\b(?:one of|any of|either|one or more of|or)\b|\//i;
  function mustHaves(reqs) {
    const tx = TX();
    const groups = [];
    const bySentence = new Map();
    for (const r of reqs || []) {
      if (!r || r.status !== 'required' || r.section !== 'required') continue;
      const label = String(r.label || '').trim();
      if (!label || _LANGUAGE.test(label)) continue;
      const cat = r.category || (tx && typeof tx.categoryOf === 'function' ? tx.categoryOf(label) : null);
      if (cat === 'Soft Skills') continue;
      const sentence = String(r.evidence || '').trim();
      // Alternatives: labels named together in one "one of / or" sentence.
      const key = sentence && _EITHER.test(sentence) ? sentence.toLowerCase() : null;
      if (key && bySentence.has(key)) { bySentence.get(key).any.push(label); continue; }
      const g = { any: [label], evidence: sentence };
      if (key) bySentence.set(key, g);
      groups.push(g);
    }
    return groups;
  }

  /** A to D, as Workday HiredScore grades; null when the posting lists no basic qualifications. */
  function gradeOf(mustTotal, mustMet, prefTotal, prefMet) {
    if (!mustTotal) return null;
    if (mustMet === mustTotal) return (!prefTotal || prefMet / prefTotal >= 0.5) ? 'A' : 'B';
    return mustMet / mustTotal >= 0.5 ? 'C' : 'D';
  }

  /**
   * { score 0-100, matched[], missing[] (required first), grade, must }
   * or null when the posting states no requirements that can be read.
   * must = { total, met, missing: ["Java or Ruby or Go or Scala", ...] }.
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
    const groups = mustHaves(reqs);
    const mustMissing = groups.filter((g) => !g.any.some((l) => _found(corpus, l))).map((g) => g.any.join(' or '));
    const pref = reqs.filter((r) => r.status === 'preferred');
    const prefMet = pref.filter((r) => _found(corpus, r.label)).length;
    const met = groups.length - mustMissing.length;
    return {
      score: Math.round((have / total) * 100), matched, missing,
      grade: gradeOf(groups.length, met, pref.length, prefMet),
      must: { total: groups.length, met, missing: mustMissing },
    };
  }

  // ===================================================================
  // YOUR TAILORED CV, GRADED AS THE AI SCREENER WILL GRADE IT
  // -------------------------------------------------------------------
  // HiredScore's Fit & Gap view, Civisoft and Ashby each quote the line
  // of your CV that proves a requirement, and they look for it in your
  // work history: Civisoft labels every citation "(Professional
  // Experience)". So a requirement is Met only where a bullet of a role
  // shows it, Partial where it sits only in a skills list or a project,
  // Missing where the CV never says it. The grade is the one the screener
  // gives: A or B only with every must-have Met.
  // ===================================================================
  const _EXP_HEAD = /^\s*(?:PROFESSIONAL\s+|WORK\s+|RELEVANT\s+)?(?:EXPERIENCE|EMPLOYMENT(?:\s+HISTORY)?|CAREER\s+HISTORY)\s*:?\s*$/i;
  const _NEXT_HEAD = /^\s*(?:(?:TECHNICAL|CORE|KEY|PROFESSIONAL)\s+)?(?:SKILLS?|COMPETENCIES|PROFICIENCIES|PROJECTS|CERTIFICATIONS?|LICEN[CS]ES|EDUCATION|LANGUAGES|AWARDS|ACHIEVEMENTS|PUBLICATIONS|VOLUNTEER(?:ING)?|INTERESTS|REFERENCES|TRAINING|COURSES|SUMMARY|PROFILE)(?:\s+(?:&|AND)\s+[A-Z ]+)?\s*:?\s*$/i;
  function workLines(cvText) {
    const out = [];
    let inExp = false;
    for (const l of String(cvText || '').split('\n')) {
      const t = l.trim();
      if (_EXP_HEAD.test(t)) { inExp = true; continue; }
      if (_NEXT_HEAD.test(t)) { inExp = false; continue; }
      if (inExp && t) out.push(t.replace(/^[-•*]\s*/, ''));
    }
    return out;
  }
  function screenCv(jobText, cvText) {
    const jr = JR();
    const cv = String(cvText || '');
    if (!jr || !String(jobText || '').trim() || !cv.trim()) return null;
    let reqs;
    try { reqs = (jr.extract(String(jobText)).requirements || []).filter((r) => r && r.coverage !== false); } catch (e) { return null; }
    const work = workLines(cv);
    const judge = (labels) => {
      for (const l of labels) {
        const line = work.find((w) => _found(w, l));
        if (line) return { status: 'met', line };
      }
      return labels.some((l) => _found(cv, l)) ? { status: 'partial', line: '' } : { status: 'missing', line: '' };
    };
    const rows = [];
    for (const g of mustHaves(reqs)) rows.push(Object.assign({ requirement: g.any.join(' or '), kind: 'must' }, judge(g.any)));
    const seen = new Set(rows.map((r) => r.requirement.toLowerCase()));
    for (const r of reqs) {
      if (r.status !== 'preferred' || seen.has(String(r.label).toLowerCase())) continue;
      seen.add(String(r.label).toLowerCase());
      rows.push(Object.assign({ requirement: r.label, kind: 'preferred' }, judge([r.label])));
    }
    const must = rows.filter((r) => r.kind === 'must'), pref = rows.filter((r) => r.kind === 'preferred');
    const mustMet = must.filter((r) => r.status === 'met').length;
    const prefMet = pref.filter((r) => r.status === 'met').length;
    return {
      grade: gradeOf(must.length, mustMet, pref.length, prefMet),
      must: { total: must.length, met: mustMet },
      preferred: { total: pref.length, met: prefMet },
      rows,
    };
  }

  const api = { profileText, profileTitles, score, mustHaves, gradeOf, screenCv, workLines };
  root.JobMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
