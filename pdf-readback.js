/**
 * THE TAILORED PDF, READ BACK THE WAY AN APPLICANT TRACKING SYSTEM READS IT
 * (15 Dec 2026, from ResumeLens: "check what the ATS actually sees").
 *
 * An ATS never looks at the page: it pulls the text out of the file. This
 * reads the text layer of the PDF Job Genie just built (its own two
 * builders, Type1 fonts with WinAnsi encoding, no compression), puts each
 * page's pieces back into lines, and checks before the file is uploaded or
 * sent that:
 *   - the CV fits on two pages, the letter on one;
 *   - no text lies outside the page (it is cut off for a reader and an ATS
 *     may drop it);
 *   - your name, email and phone come out whole, the phone without a
 *     trunk 0 after the country code ("+353 087");
 *   - every role's dates come out, and the words of the CV come out
 *     (characters the font has no glyph for are dropped silently).
 */
(function (root) {
  'use strict';

  // WinAnsi 0x80-0x9F, as a reader decodes them.
  const WIN = { 0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ', 0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›', 0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ' };

  function unescapePdf(s) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch !== '\\') { out += ch; continue; }
      const n = s[++i];
      if (n === undefined) break;
      if (/[0-7]/.test(n)) { let oct = n; while (oct.length < 3 && /[0-7]/.test(s[i + 1] || '')) oct += s[++i]; out += String.fromCharCode(parseInt(oct, 8) & 0xff); continue; }
      out += ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' })[n] || (n === '\r' || n === '\n' ? '' : n);
    }
    return Array.from(out).map((c) => { const k = c.charCodeAt(0); return WIN[k] || c; }).join('');
  }

  // The strings of a content stream: (text) Tj and [(te) -20 (xt)] TJ.
  const STRING = /\((?:\\.|[^\\)])*\)/g;
  function piecesOf(stream) {
    const out = [];
    let x = 0, y = 0;
    const re = /(-?[\d.]+)\s+(-?[\d.]+)\s+Td|[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+[-\d.]+\s+(-?[\d.]+)\s+(-?[\d.]+)\s+Tm|(\((?:\\.|[^\\)])*\))\s*Tj|(\[(?:\\.|[^\]\\])*\])\s*TJ|\bBT\b/g;
    let m;
    while ((m = re.exec(stream))) {
      if (m[0] === 'BT') { x = 0; y = 0; continue; }
      if (m[1] !== undefined) { x += Number(m[1]); y += Number(m[2]); continue; }
      if (m[3] !== undefined) { x = Number(m[3]); y = Number(m[4]); continue; }
      const raw = m[5] !== undefined ? [m[5]] : (m[6].match(STRING) || []);
      const text = raw.map((r) => unescapePdf(r.slice(1, -1))).join('');
      if (text.trim()) out.push({ x, y, text });
    }
    return out;
  }

  function num(s, key) { const m = s.match(new RegExp('/' + key + '\\s*\\[([^\\]]*)\\]')); return m ? m[1].trim().split(/\s+/).map(Number) : null; }

  /** The pages of the PDF, each as its lines of text, top to bottom. */
  function read(pdf) {
    const s = String(pdf || '');
    const objs = {};
    const objRe = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
    let m;
    while ((m = objRe.exec(s))) objs[m[1]] = m[2];
    const streamOf = (id) => { const o = objs[id] || ''; const k = o.match(/stream\r?\n([\s\S]*?)\r?\nendstream/); return k ? k[1] : ''; };
    const pages = [];
    // Pages in the order of the page tree's Kids.
    const tree = Object.values(objs).find((o) => /\/Type\s*\/Pages\b/.test(o)) || '';
    const kids = ((tree.match(/\/Kids\s*\[([^\]]*)\]/) || [])[1] || '').match(/\d+(?=\s+0\s+R)/g) || [];
    for (const id of kids) {
      const p = objs[id] || '';
      const box = num(p, 'MediaBox') || [0, 0, 595.28, 841.89];
      const contents = (((p.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+0\s+R)/) || [])[1]) || '').match(/\d+(?=\s+0\s+R)/g) || [];
      const pieces = contents.flatMap((c) => piecesOf(streamOf(c)));
      const byY = new Map();
      for (const pc of pieces) {
        const key = Math.round(pc.y);
        if (!byY.has(key)) byY.set(key, []);
        byY.get(key).push(pc);
      }
      const lines = Array.from(byY.keys()).sort((a, b) => b - a)
        .map((k) => byY.get(k).sort((a, b) => a.x - b.x).map((p, n, row) => {
          // A name in small capitals is drawn as "M" then "AXMILLIAM": one word.
          const q = row[n + 1];
          const cap = q && /^[A-ZÀ-Þ]$/.test(p.text) && /^[A-ZÀ-Þ'-]+$/.test(q.text) && q.x - p.x < 27;
          return p.text.trim() + (cap ? '' : '  ');
        }).join('').trimEnd().replace(/\s{3,}/g, '  '));
      const W = box[2], H = box[3];
      const outside = pieces.filter((pc) => pc.x < 0 || pc.x > W - 5 || pc.y < 0 || pc.y > H).map((pc) => pc.text.trim());
      pages.push({ lines, outside });
    }
    return { pages, text: pages.map((p) => p.lines.join('\n')).join('\n') };
  }

  const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const words = (s) => fold(s).match(/[a-z0-9][a-z0-9+#.]*[a-z0-9+#]|[a-z0-9]/g) || [];
  const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
  const RANGE = new RegExp('(?:' + MONTH + '\\s+|\\d{1,2}\\/)?((?:19|20)\\d{2})\\s*(?:[-–—]|to)\\s*(?:' + MONTH + '\\s+|\\d{1,2}\\/)?((?:19|20)\\d{2}|present|current|now)', 'gi');
  const ranges = (s) => Array.from(fold(s).matchAll(RANGE)).map((m) => m[1] + '-' + m[2].replace(/current|now/, 'present'));

  /**
   * What an ATS would get wrong in this PDF: [] when it reads clean.
   * opts: { kind: 'cv'|'cover', source (the text it was built from),
   *         name, email, phone }
   */
  function check(pdf, opts) {
    const o = opts || {};
    const isCv = o.kind !== 'cover';
    const r = read(pdf);
    const out = [];
    const add = (code, message) => out.push({ code, message });
    if (!r.pages.length || !r.text.trim()) { add('no-text', 'The PDF has no text an ATS can read.'); return { ok: false, problems: out, read: r }; }
    const max = isCv ? 2 : 1;
    if (r.pages.length > max) add('pages', 'The ' + (isCv ? 'CV' : 'cover letter') + ' runs to ' + r.pages.length + ' pages (at most ' + max + ').');
    const outside = r.pages.flatMap((p) => p.outside);
    if (outside.length) add('off-page', 'Text outside the page: ' + outside.slice(0, 3).map((t) => '"' + t.slice(0, 40) + '"').join(', '));
    const text = fold(r.text), flat = text.replace(/\s+/g, ' ');
    const top = fold(r.pages[0].lines.slice(0, 4).join(' '));
    if (o.name && isCv && !fold(o.name).split(/\s+/).every((w) => top.includes(w))) add('name', 'Your name is not at the top of the read-back text.');
    if (o.email && !text.includes(fold(o.email))) add('email', 'Your email ' + o.email + ' does not come out whole.');
    if (/\+\d{1,3}[\s().-]*0\d/.test(r.text)) add('phone-trunk', 'The phone keeps the 0 after the country code: "' + r.text.match(/\+\d{1,3}[\s().-]*0[\d ]{0,6}/)[0].trim() + '".');
    if (o.phone) {
      const d = String(o.phone).replace(/\D/g, '').replace(/^(353|44)0/, '$1');
      const tail = d.slice(-7);
      if (tail.length === 7 && !r.text.replace(/\D/g, '').includes(tail)) add('phone', 'Your phone ' + o.phone + ' does not come out whole.');
    }
    if (o.source) {
      if (isCv) {
        const want = ranges(o.source), got = new Set(ranges(r.text));
        const lost = want.filter((x) => !got.has(x));
        if (lost.length) add('dates', 'Role dates missing from the read-back: ' + lost.join(', ') + '.');
      }
      const have = new Set(words(flat));
      // The sentences only (summary, bullets, letter paragraphs): headings,
      // role locations and month names are laid out differently on purpose.
      // A letter from its greeting on: its header is laid out on purpose.
      const dear = isCv ? -1 : String(o.source).search(/^[ \t]*dear\b/im);
      const prose = String(o.source).slice(Math.max(0, dear)).split(/\r?\n/).filter((l) => l.trim().split(/\s+/).length >= 7).join(' ');
      const src = words(prose).filter((w) => w.length > 3);
      const lost = Array.from(new Set(src.filter((w) => !have.has(w) && !have.has(w.replace(/[.]+$/, '')))));
      if (src.length && lost.length / new Set(src).size > 0.03) add('words', lost.length + ' words of the text do not come out of the PDF: ' + lost.slice(0, 8).join(', ') + '.');
    }
    return { ok: !out.length, problems: out, read: r };
  }

  /** "+353 087 ..." becomes "+353 87 ...": the trunk 0 is never dialled after a country code. */
  function fixPhoneTrunk(text) {
    return String(text || '').replace(/(\+(?:353|44|49|33|31|39|32|41|43|46|47|45|358|48|34|351|30|36|420|40|380|61|64|27|234|254|91|92|63|62|60|66|84|81|82|86|90|20|212|971|966))([\s.-]*)\(?0\)?(?=[\s.-]?\d)/g, '$1$2');
  }

  // Problems that make the file worse to an ATS than the other layout.
  const SEVERE = { 'no-text': 9, pages: 4, 'off-page': 4, dates: 3, words: 3, name: 2, email: 2, phone: 2, 'phone-trunk': 1 };
  const weight = (r) => r.problems.reduce((n, p) => n + (SEVERE[p.code] || 1), 0);

  /**
   * The PDF to upload or send: the first layout (AI Apply's) when it reads
   * clean, else whichever of the layouts an ATS reads best.
   * builders: [fn(text) -> pdf string, ...] in order of preference.
   * Returns { pdf, problems, layout } (layout: index of the builder used).
   */
  function best(text, kind, who, builders) {
    const fixed = fixPhoneTrunk(text);
    let pick = null;
    (builders || []).forEach((build, i) => {
      if (pick && pick.ok) return;
      // One CV layout (Max, 30 Dec 2026: "I keep seeing a new format"): the
      // other one only when the first cannot be read at all (nothing built,
      // text off the page or missing), never for a contact detail.
      if (pick && kind === 'cv' && !pick.problems.some((p) => /^(?:no-text|off-page|words|dates)$/.test(p.code))) return;
      let pdf = '';
      try { pdf = build(fixed) || ''; } catch (e) { pdf = ''; }
      if (!pdf) return;
      const r = check(pdf, Object.assign({ kind, source: fixed }, who || {}));
      const cand = { pdf, problems: r.problems, ok: r.ok, layout: i, w: weight(r) };
      if (!pick || cand.w < pick.w) pick = cand;
    });
    if (!pick) return { pdf: '', problems: [{ code: 'no-pdf', message: 'No PDF could be built.' }], layout: -1 };
    try {
      if (pick.problems.length) {
        const msg = 'ATS read-back of the ' + (kind === 'cover' ? 'cover letter' : 'CV') + ': ' + pick.problems.map((p) => p.message).join(' ');
        console.warn('[ATS Tailor] ' + msg);
        if (root.JGAudit && root.JGAudit.event) root.JGAudit.event('documents', msg, { kind, layout: pick.layout }, 'warning');
      }
    } catch (e) {}
    return { pdf: pick.pdf, problems: pick.problems, layout: pick.layout };
  }

  const api = { read, check, fixPhoneTrunk, best };
  root.PdfReadback = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
