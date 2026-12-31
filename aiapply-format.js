// AI Apply's CV and cover letter, as Job Genie sends them (Max, 3 Dec 2026).
//
// Measured from the PDFs AI Apply generated for Max (the ones that got him
// interviews):
//   CV: Times, one dark slate-navy (#2E3D50) for every word, the name
//   centred and large, the contact items on one centred line, section
//   headings in bold capitals with a navy rule under them and a light grey
//   line between sections, "Role | Company" in bold with the dates bold and
//   right-aligned as "MM/YYYY to Present", round bullets with a hanging
//   indent, Education as "Degree | School", Languages as a bold grid.
//   Letter: the name large in navy blue, "P:" and "E:" in grey, a light
//   rule, the date, then "Dear <Company> team,", justified dark grey text,
//   "I would welcome the opportunity to discuss how I can contribute.",
//   "Sincerely," and the name.
// Kept from Job Genie: every word is real text in the standard fonts, one
// line at a time in reading order (no icons, no columns an ATS could scramble,
// the contact separators are drawn, not typed), skills keep their groups so
// the CV stays short, the phone is written once and correctly, and the letter
// is rebuilt only from bullets the CV itself states.
(function (global) {
  'use strict';

  const TR = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541,0,500,444,333,500,444,1000,500,500,333,1000,556,333,889,444,611,444,444,333,333,444,444,350,500,1000,333,980,389,333,722,444,444,722,250,333,500,500,500,500,200,500,333,760,276,500,564,333,760,333,400,564,300,300,333,500,453,250,333,300,310,500,750,750,750,444,722,722,722,722,722,722,889,667,611,611,611,611,333,333,333,333,722,722,722,722,722,722,722,564,722,722,722,722,722,722,556,500,444,444,444,444,444,444,667,444,444,444,444,444,278,278,278,278,500,500,500,500,500,500,500,564,500,500,500,500,500,500,500,500];
  const TB = [250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,556,556,444,389,333,556,500,722,500,500,444,394,220,394,520,0,500,500,333,500,500,1000,500,500,333,1000,556,333,1000,500,667,500,500,333,333,500,500,350,500,1000,333,1000,389,333,722,500,444,722,250,333,500,500,500,500,220,500,333,747,300,500,570,333,747,333,400,570,300,300,333,556,540,250,333,300,330,500,750,750,750,500,722,722,722,722,722,722,1000,722,667,667,667,667,389,389,389,389,722,722,778,778,778,778,778,570,778,722,722,722,722,722,611,556,500,500,500,500,500,500,722,444,444,444,444,444,278,278,278,278,500,556,500,500,500,500,500,570,500,556,556,556,556,500,556,500];

  const W = 595.92, H = 841.92;
  const NAVY = '0.180 0.239 0.314';        // #2E3D50
  const BLUE = '0.102 0.239 0.400';        // #1A3D66, the letter's name
  const GREY = '0.333 0.333 0.333';        // #555555
  const DARK = '0.200 0.200 0.200';        // #333333
  const LIGHT = '0.914 0.918 0.929';       // #E9EAED

  const FOLD = { '‘': "'", '’': "'", '“': '"', '”': '"', '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-', '−': '-', '…': '...', ' ': ' ', '→': '->', 'ﬁ': 'fi', 'ﬂ': 'fl', '™': '(TM)' };
  function ansi(text) {
    let out = '';
    for (const ch of String(text == null ? '' : text)) {
      if (FOLD[ch] !== undefined) { out += FOLD[ch]; continue; }
      const c = ch.codePointAt(0);
      if (c === 9) { out += ' '; continue; }
      if (c < 32) continue;
      if (c <= 126 || (c >= 160 && c <= 255)) { out += ch; continue; }
      if (c === 0x2022) { out += '\x95'; continue; }
      if (c === 0x20AC) { out += '\x80'; continue; }
      const plain = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      out += plain && plain.codePointAt(0) <= 255 ? plain : '';
    }
    return out;
  }
  function width(text, size, bold) {
    const t = bold ? TB : TR;
    let w = 0;
    for (const ch of String(text)) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 255 ? t[c - 32] : 500; }
    return w / 1000 * size;
  }
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  function wrapWords(text, maxW, size, bold) {
    const words = ansi(text).trim().split(/\s+/).filter(Boolean);
    const out = []; let cur = '';
    for (const w of words) {
      const cand = cur ? cur + ' ' + w : w;
      if (!cur || width(cand, size, bold) <= maxW) { cur = cand; continue; }
      out.push(cur); cur = w;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  // ---- phone: written once, the way it is dialled -------------------------
  function phone(raw) {
    const s = String(raw || '').trim();
    let d = s.replace(/[^\d+]/g, '');
    if (!/^\+?\d{7,15}$/.test(d)) return s;
    if (d.startsWith('00')) d = '+' + d.slice(2);
    if (/^\+?353/.test(d)) {
      let rest = d.replace(/^\+?353/, '').replace(/^0+/, '');
      if (rest.length === 9) return '+353 ' + rest.slice(0, 2) + ' ' + rest.slice(2, 5) + ' ' + rest.slice(5);
      return '+353 ' + rest;
    }
    if (/^\+?44/.test(d)) {
      const rest = d.replace(/^\+?44/, '').replace(/^0+/, '');
      if (rest.length === 10) return '+44 ' + rest.slice(0, 4) + ' ' + rest.slice(4);
      return '+44 ' + rest;
    }
    return s;
  }
  const PHONE_RE = /\+?\d[\d\s().-]{6,}\d/;

  // ---- parse the plain-text CV Job Genie writes ---------------------------
  const HEAD = /^[A-Z][A-Z &/-]{3,}$/;
  const BULLET = /^\s*(?:[•●▪◦‣∙·]|-|\*)\s+(.*)$/;
  const MON = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', sept: '09', oct: '10', nov: '11', dec: '12' };
  const DATE_RANGE = /^(?:(?:[A-Za-z]{3,9}\.?\s+)?(?:19|20)\d{2}|\d{1,2}\/(?:19|20)\d{2})(?:\s*(?:-|–|—|to)\s*(?:(?:[A-Za-z]{3,9}\.?\s+)?(?:19|20)\d{2}|\d{1,2}\/(?:19|20)\d{2}|present|current|now))?$/i;
  function mmyyyy(part) {
    const p = part.trim();
    if (/^(present|current|now)$/i.test(p)) return 'Present';
    const m = /^([A-Za-z]{3,9})\.?\s+((?:19|20)\d{2})$/.exec(p);
    if (m && MON[m[1].slice(0, 4).toLowerCase()] ) return MON[m[1].slice(0, 4).toLowerCase()] + '/' + m[2];
    if (m && MON[m[1].slice(0, 3).toLowerCase()]) return MON[m[1].slice(0, 3).toLowerCase()] + '/' + m[2];
    return p;
  }
  function dates(line) {
    const parts = String(line).split(/\s*(?:\s-\s|–|—|\sto\s)\s*/i);
    return parts.map(mmyyyy).join(' to ');
  }

  // THE NAME LINE IS THE NAME (ABBYY, 6 Dec 2026): it read "MAXMILLIAM
  // OKAFOR, Master of Science". A degree or credential after the name goes;
  // the Education section already states it.
  const DEGREE_AFTER_NAME = /\s*[,|\u00b7]\s*(?:(?:Master|Bachelor|Doctor)\s+of\s+[A-Za-z ]+|M\.?Sc\.?|B\.?Sc\.?|MBA|MEng|BEng|Ph\.?D\.?|BA|MA|CPA|ACA|ACCA|CFA|PMP|CISSP)(?:\s*[,|\u00b7]\s*.*)?$/;
  function nameOnly(n) {
    const v = String(n || '').replace(DEGREE_AFTER_NAME, '').trim();
    return v || String(n || '').trim();
  }
  // A two-letter country after a city, in full: "Budapest, Hu" read as a
  // typo on the ABBYY CV. Only the codes a header is likely to carry.
  const COUNTRY = { hu: 'Hungary', ie: 'Ireland', uk: 'United Kingdom', gb: 'United Kingdom', de: 'Germany', fr: 'France', nl: 'Netherlands', es: 'Spain', it: 'Italy', pl: 'Poland', pt: 'Portugal', se: 'Sweden', dk: 'Denmark', fi: 'Finland', no: 'Norway', at: 'Austria', be: 'Belgium', ch: 'Switzerland', cz: 'Czechia', ro: 'Romania', gr: 'Greece', lu: 'Luxembourg', ee: 'Estonia', lt: 'Lithuania', lv: 'Latvia', bg: 'Bulgaria', hr: 'Croatia', sk: 'Slovakia', si: 'Slovenia', mt: 'Malta', cy: 'Cyprus', us: 'United States', ca: 'Canada', au: 'Australia', nz: 'New Zealand', sg: 'Singapore', ae: 'United Arab Emirates', jp: 'Japan', il: 'Israel' };
  // One clean header item: no unmatched bracket ("(+353 87 ..."), the
  // country written out on a relocation note.
  function contactItem(raw) {
    let v = String(raw || '').trim();
    const opens = (v.match(/\(/g) || []).length, closes = (v.match(/\)/g) || []).length;
    if (opens > closes) v = v.replace(/\((?![^(]*\))/g, '');
    else if (closes > opens) v = v.replace(/(^|[^(]*?)\)/, '$1');
    v = v.replace(/^\(([^()]*)\)$/, '$1').replace(/^[\s,;|\u00b7]+|[\s,;|\u00b7]+$/g, '').replace(/\s{2,}/g, ' ');
    v = v.replace(/^(relocating to .+?,\s*)([A-Za-z]{2})$/i, (m, a, cc) => a + (/^(?:UK|US)$/.test(cc) ? cc : COUNTRY[cc.toLowerCase()] || cc.toUpperCase()));
    return v;
  }

  function parseCv(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const cv = { name: '', headline: '', contact: [], contactLines: [], sections: [] };
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    cv.name = nameOnly((lines[i++] || '').trim());
    const head = [];
    while (i < lines.length && lines[i].trim() && !HEAD.test(lines[i].trim())) head.push(lines[i++].trim());
    // Sentences under the contact line with no SUMMARY heading over them are
    // the summary, not contact items (Max's own CV, 16 Dec 2026: the AI Apply
    // layout printed them on the contact row, past the right edge of the page).
    const prose = (l) => !/@|\+?\d[\d\s()-]{6,}|linkedin|github|https?:/i.test(l) && (l.split(/\s+/).length >= 9 || l.length > 70);
    const lead = [];
    while (head.length > 1 && prose(head[head.length - 1])) lead.unshift(head.pop());
    head.forEach((l, n) => {
      // Items joined by " | ", " · " or a run of spaces are separate items:
      // the ABBYY CV (6 Dec 2026) printed "Dublin, Ireland · Relocating to
      // Budapest, Hu · (+353 87 426 1508  maxokafordev@gmail.com  ..." as
      // one item, then "EU work authorised" alone on a line under it.
      const segs = l.split(/\s*[\u2502\u2503\u00a6]\s*|\s+[|\u00b7\u2022]\s+|\s{2,}/).map(contactItem).filter(Boolean);
      const looksContact = segs.length > 1 || /@|\+?\d{6,}|linkedin|github|https?:|\.\w{2,}\//i.test(l);
      if (n === 0 && !looksContact) { cv.headline = l; return; }
      segs.forEach((s) => cv.contact.push(s));
      cv.contactLines.push(segs);
    });
    // The job title is the headline, printed once (Wrike 'Localisation
    // Program Manager', 14 Dec 2026, came on its own line AND first on the
    // contact line, so the PDF header showed it twice). Same for any item
    // repeated on the contact lines; -ise/-ize spellings count as the same.
    const key = (v) => String(v || '').toLowerCase().replace(/is(e|ed|es|ing|ation)\b/g, 'iz$1').replace(/[^a-z0-9@+]/g, '');
    const seen = new Set(cv.headline ? [key(cv.headline)] : []);
    cv.contact = cv.contact.filter((s) => { const k = key(s); if (!k || seen.has(k)) return false; seen.add(k); return true; });
    const kept = new Set(cv.contact);
    cv.contactLines = cv.contactLines.map((r) => r.filter((s) => kept.has(s) && (kept.delete(s), true))).filter((r) => r.length);
    let cur = lead.length ? { title: 'SUMMARY', lines: lead.slice() } : null;
    if (cur) cv.sections.push(cur);
    for (; i < lines.length; i++) {
      const t = lines[i].trim();
      if (HEAD.test(t)) { cur = { title: t, lines: [] }; cv.sections.push(cur); continue; }
      if (cur) cur.lines.push(lines[i].replace(/\s+$/, ''));
    }
    return cv;
  }

  // Blocks of a section: runs of lines separated by blank lines.
  function blocks(lines) {
    const out = []; let b = [];
    for (const l of lines) { if (!l.trim()) { if (b.length) out.push(b); b = []; } else b.push(l); }
    if (b.length) out.push(b);
    return out;
  }

  // An experience block -> { role, company, location, when, bullets }
  function roleOf(block) {
    const head = [], bullets = [];
    for (const l of block) {
      const m = BULLET.exec(l);
      if (m) bullets.push(m[1].trim());
      else if (bullets.length) bullets[bullets.length - 1] += ' ' + l.trim();
      else head.push(l.trim());
    }
    let when = '', company = '', role = '', location = '';
    const rest = [];
    head.forEach((h) => {
      const [a, b] = h.split('\t');
      const dm = /(?:\s+\|\s+|\t|\s{2,})((?:[A-Za-z]{3,9}\.?\s+)?(?:19|20)\d{2}.*)$/.exec(h);
      if (DATE_RANGE.test(h)) { when = h; return; }
      if (dm && DATE_RANGE.test(dm[1].trim())) { when = dm[1].trim(); h = h.slice(0, dm.index).trim(); }
      if (b !== undefined && !DATE_RANGE.test(b.trim())) { rest.push(a.trim()); location = b.trim(); return; }
      rest.push(h);
    });
    if (rest.length === 1 && / \| /.test(rest[0])) [role, company] = rest[0].split(/\s+\|\s+/);
    else if (rest.length === 1 && / at /.test(rest[0])) [role, company] = rest[0].split(/\s+at\s+/);
    else if (rest.length >= 2) { company = rest[0]; role = rest[1]; }
    else role = rest[0] || '';
    return { role: (role || '').trim(), company: (company || '').trim(), location, when: when ? dates(when) : '', bullets };
  }

  // ---- PDF writer ----------------------------------------------------------
  function pdfDoc(pages, fonts, annots, title, image) {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    const catalog = add(''); const pagesObj = add('');
    const fontIds = fonts.map((f) => add('<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'));
    // The signature on a letter, a JPEG as the form takes it.
    const imageId = image ? add('<< /Type /XObject /Subtype /Image /Width ' + image.w + ' /Height ' + image.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + image.data.length + ' >>\nstream\n' + image.data + '\nendstream') : 0;
    const res = '<< /Font << ' + fonts.map((f, n) => '/F' + (n + 1) + ' ' + fontIds[n] + ' 0 R').join(' ') + ' >>' + (imageId ? ' /XObject << /Sig ' + imageId + ' 0 R >>' : '') + ' >>';
    const kids = [];
    pages.forEach((ops) => {
      const stream = ops.join('\n');
      const c = add('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
      const links = ((annots || [])[kids.length] || []).map((a) => add('<< /Type /Annot /Subtype /Link /Rect [' + a.slice(0, 4).map((v) => v.toFixed(2)).join(' ') + '] /Border [0 0 0] /A << /S /URI /URI (' + esc(a[4]) + ') >> >>'));
      kids.push(add('<< /Type /Page /Parent ' + pagesObj + ' 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources ' + res + ' /Contents ' + c + ' 0 R' + (links.length ? ' /Annots [' + links.map((k) => k + ' 0 R').join(' ') + ']' : '') + ' >>'));
    });
    objs[catalog - 1] = '<< /Type /Catalog /Pages ' + pagesObj + ' 0 R >>';
    objs[pagesObj - 1] = '<< /Type /Pages /Kids [' + kids.map((k) => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>';
    // A document title, as AI Apply's CVs carry ("Resume"): some ATS show it
    // as the file's name in the recruiter's view (11 Dec 2026).
    const info = title ? add('<< /Title (' + esc(title) + ') /Author (' + esc(title.replace(/\s+CV$/, '')) + ') >>') : 0;
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offs = [];
    objs.forEach((o, n) => { offs.push(out.length); out += (n + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    const xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + catalog + ' 0 R' + (info ? ' /Info ' + info + ' 0 R' : '') + ' >>\nstartxref\n' + xref + '\n%%EOF';
    return out;
  }

  // A page cursor working from the top, in points.
  function canvas(top, bottom) {
    const pages = [[]];
    const annots = [[]];
    const c = { y: top, pages, annots };
    const ops = () => pages[pages.length - 1];
    c.need = (h) => { if (c.y + h > H - bottom) { pages.push([]); annots.push([]); c.y = top; return true; } return false; };
    // A clickable area over text drawn at the current line (links, 8 Dec 2026).
    c.link = (x, w, size, url) => { if (url) annots[annots.length - 1].push([x, H - c.y - size * 0.25, x + w, H - c.y + size * 0.85, url]); };
    c.text = (x, s, size, font, colour, wordSpace, charSpace) => {
      if (!s) return;
      ops().push('BT ' + colour + ' rg /F' + font + ' ' + size + ' Tf ' + (wordSpace || 0).toFixed(3) + ' Tw ' + (charSpace || 0).toFixed(2) + ' Tc ' + x.toFixed(2) + ' ' + (H - c.y).toFixed(2) + ' Td (' + esc(s) + ') Tj ET');
    };
    c.rect = (x, yTop, w, h, colour) => ops().push(colour + ' rg ' + x.toFixed(2) + ' ' + (H - yTop - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f');
    c.dot = (x, yTop, r, colour) => {
      const k = 0.5523 * r, cy = H - yTop;
      ops().push(colour + ' rg ' + (x + r).toFixed(2) + ' ' + cy.toFixed(2) + ' m ' +
        [[x + r, cy + k, x + k, cy + r, x, cy + r], [x - k, cy + r, x - r, cy + k, x - r, cy], [x - r, cy - k, x - k, cy - r, x, cy - r], [x + k, cy - r, x + r, cy - k, x + r, cy]]
          .map((a) => a.map((v) => v.toFixed(2)).join(' ') + ' c').join(' ') + ' f');
    };
    c.image = (x, w, h) => ops().push('q ' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' ' + x.toFixed(2) + ' ' + (H - c.y - h).toFixed(2) + ' cm /Sig Do Q');
    return c;
  }

  // ---- the CV, AI Apply's newer blue template (Max, 5 Dec 2026) -----------
  // Measured from the n8n CV AI Apply wrote for Max: Helvetica/Arial, the
  // name large and left-aligned in near-black, the headline in bold navy
  // (#2B4C7E), contact items in grey joined by middle dots, section headings
  // in navy capitals with a navy rule under them, "Role · Company" with the
  // company in italics and the dates grey and right-aligned ("Jan 2023 –
  // Present"), small round bullets with a hanging indent. A little more
  // leading than AI Apply's (its page reads as a wall of text), still 2 pages.
  const HR = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const HB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const B_NAVY = '0.169 0.298 0.494';      // #2B4C7E
  const B_INK = '0.114 0.114 0.122';       // #1D1D1F
  const B_GREY = '0.290 0.290 0.302';      // #4A4A4D
  const B_SOFT = '0.200 0.200 0.200';      // #333333, the company in italics
  function hw(text, size, bold) {
    const t = bold ? HB : HR;
    let w = 0;
    for (const ch of String(text)) {
      const c = ch.charCodeAt(0);
      w += c === 0x95 ? 350 : c === 0x96 ? 556 : c === 0xB7 ? 278 : c >= 32 && c <= 126 ? t[c - 32] : 556;
    }
    return w / 1000 * size;
  }
  function hwrap(text, maxW, size, bold) {
    const words = ansi(text).trim().split(/\s+/).filter(Boolean);
    const out = []; let cur = '';
    for (const w of words) {
      const cand = cur ? cur + ' ' + w : w;
      if (!cur || hw(cand, size, bold) <= maxW) { cur = cand; continue; }
      out.push(cur); cur = w;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // "01/2023 to Present" -> "Jan 2023 \x96 Present" (an en dash in WinAnsi)
  // "01/2023 to Present" -> "01/2023 \x96 Present": one date format throughout.
  // The employer on a role line by its full company name (Max, 17 Dec 2026:
  // "what you recommend"): ATS checkers such as Atom's "Employers are
  // identifiable" fail a bare "Meta", "Accenture" or "Citi" and pass the
  // registered name. Only the role line changes; the summary, bullets and
  // letter keep the short name a person uses.
  // No comma, full stop or bracket (27 Dec 2026): a careers site read "Meta
  // Platforms, Inc." as no company at all and "Citigroup (Citi)" as
  // "Citigroup Citi". The same names go in form boxes (autofill-core.js).
  const FULL_CO = { 'meta': 'Meta Platforms Inc', 'accenture': 'Accenture plc', 'citi': 'Citigroup Inc', 'citibank': 'Citigroup Inc' };
  function fullCo(c) {
    const k = String(c || '').trim();
    return FULL_CO[k.toLowerCase()] || k;
  }
  function numDates(s) {
    if (!s) return '';
    return dates(s).split(' to ').map((p) => p.trim()).join(' \x96 ');
  }
  function wordDates(s) {
    if (!s) return '';
    return dates(s).split(' to ').map((p) => {
      const m = /^(\d{2})\/(\d{4})$/.exec(p.trim());
      return m ? MONTHS[+m[1] - 1] + ' ' + m[2] : p.trim();
    }).join(' \x96 ');
  }


  // ONE SKILLS LIST, READ AS ONE (Appian CV, 8 Dec 2026): the server split
  // a 21-item list into "Tools & technologies:", "Tools & technologies
  // continued:" twice, the last holding only "Power BI". Continued lines
  // join their list; one long list under a generic label is grouped by
  // kind; a tool the experience names but Skills left out (Tableau) joins.
  const SKILL_KINDS = [
    ['Programming languages', /^(?:python|sql|typescript|javascript|java|c\+\+|c#|go|golang|rust|ruby|scala|kotlin|swift|r|bash|php|html|css)$/i],
    ['Frameworks & APIs', /^(?:node\.?js|react|angular|vue|graphql|fastapi|django|flask|spring(?: boot)?|rest(?: apis?)?|\.net|express)$/i],
    ['Cloud & DevOps', /^(?:aws|azure|google cloud(?: platform)?|gcp|kubernetes|docker|terraform|ci\/cd|jenkins|github actions|helm|argocd|linux|prometheus|grafana|datadog|ansible)$/i],
    ['Data & AI', /^(?:apache spark|spark|pyspark|airflow|kafka|presto|snowflake|dbt|machine learning|deep learning|nlp|pytorch|tensorflow|scikit-learn|llms?|mlflow|power bi|tableau|excel|pandas|hadoop|databricks)$/i],
  ];
  const EXTRA_TOOLS = ['Tableau', 'PyTorch', 'GraphQL', 'Prometheus', 'Grafana', 'Datadog', 'PySpark', 'Presto'];
  function regroupSkills(groups, cvText) {
    for (let n = groups.length - 1; n > 0; n--) {
      const m = /^(.*?)\s+continued$/i.exec(groups[n][0] || '');
      if (!m) continue;
      const base = groups.findIndex((g, k) => k < n && String(g[0]).trim().toLowerCase() === m[1].trim().toLowerCase());
      if (base >= 0) { groups[base][1] = groups[base][1].replace(/[,\s]+$/, '') + ', ' + groups[n][1]; groups.splice(n, 1); }
      else groups[n][0] = m[1];
    }
    const split = (l) => String(l).split(/\s*,\s*/).map((v) => v.trim()).filter(Boolean);
    const all = [].concat(...groups.map((g) => split(g[1])));
    const lower = new Set(all.map((v) => v.toLowerCase()));
    const exp = (() => { const t = String(cvText || ''); const a = t.search(/^\s*(?:PROFESSIONAL\s+)?(?:EXPERIENCE|EMPLOYMENT)/im); const b = t.search(/^\s*(?:TECHNICAL\s+)?SKILLS/im); return a >= 0 ? t.slice(a, b > a ? b : undefined) : ''; })();
    const extra = EXTRA_TOOLS.filter((k) => !lower.has(k.toLowerCase()) && new RegExp('(^|[^A-Za-z])' + k.replace(/[.+]/g, '\\$&') + '([^A-Za-z]|$)').test(exp));
    const generic = groups.length === 1 && /^(?:|tools?(?: &| and) technologies|technical skills|skills|technologies|tools)$/i.test(String(groups[0][0]).trim());
    if (generic && all.length + extra.length > 10) {
      const out = SKILL_KINDS.map(([k]) => [k, []]); const other = [];
      all.concat(extra).forEach((v) => { const i = SKILL_KINDS.findIndex(([, re]) => re.test(v)); (i >= 0 ? out[i][1] : other).push(v); });
      if (other.length) out.push(['Other', other]);
      groups.splice(0, groups.length, ...out.filter((g) => g[1].length).map((g) => [g[0], g[1].join(', ')]));
    } else if (extra.length) {
      extra.forEach((v) => { const i = SKILL_KINDS.findIndex(([, re]) => re.test(v)); const g = groups.find((q) => i >= 0 && new RegExp(SKILL_KINDS[i][0].split(' ')[0], 'i').test(q[0])) || groups[groups.length - 1]; g[1] = g[1].replace(/[,\s]+$/, '') + ', ' + v; });
    }
    return groups;
  }
  // Where a contact item or project link goes when clicked.
  function urlOf(item) {
    const v = String(item || '').trim().replace(/^(?:live demo|demo|code|repo|link|site|portfolio)\s*:\s*/i, '');
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(v)) return 'mailto:' + v;
    if (PHONE_RE.test(v) && !/[a-z]/i.test(v)) return 'tel:' + v.replace(/[^\d+]/g, '');
    if (/^(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(v)) return /^https?:/i.test(v) ? v : 'https://' + v;
    return '';
  }
  function buildCvBlue(text, fit) {
    const F = fit || { body: 9.4, lead: 12.6, gap: 3.4, role: 14 };
    const cv = parseCv(text);
    const L = 42.75, R = W - 42.75, TW = R - L;
    const c = canvas(40, 36);
    const BODY = F.body, LEAD = F.lead, SMALL = 8.8;
    const F_R = 1, F_B = 2, F_I = 3;
    // Name, headline, contact line: all left-aligned
    c.y = 52;
    c.text(L, ansi(cv.name), 19.5, F_B, B_INK);
    c.y += 18;
    if (cv.headline) { hwrap(cv.headline, TW, 9.6, true).forEach((ln) => { c.text(L, ln, 9.6, F_B, B_NAVY); c.y += 12; }); }
    const SEP = ' \xB7 ';
    const clean = (s) => {
      let v = s.replace(/^(?:e-?mail|phone|tel|mobile)\s*:\s*/i, '').replace(/^https?:\/\//i, '').replace(/^www\.(?=[\w-]+\.[a-z])/i, '').replace(/\/$/, '');
      if (PHONE_RE.test(v) && !/@|\//.test(v)) v = phone(v);
      return v ? ansi(v) : '';
    };
    // ONE LAYOUT, CHOSEN (ABBYY, 6 Dec 2026): "EU work authorised" fell
    // onto a line of its own under a full-width contact line. All items go
    // on one line when they fit; otherwise where you are, the move and the
    // right to work on the first line, phone, email and links on the
    // second, each line wrapping only between items.
    const items = [];
    (cv.contactLines && cv.contactLines.length ? cv.contactLines : [cv.contact]).forEach((g) => g.map(clean).filter(Boolean).forEach((s) => { if (!items.includes(s)) items.push(s); }));
    const reach = (s) => /@/.test(s) || (PHONE_RE.test(s) && !/[a-z]{4,}/i.test(s.replace(/^(?:phone|tel|mobile)/i, ''))) || /^[\w-]+(?:\.[\w-]+)+\/\S*$|^(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|io|dev|app|me|net|org|ai|co|site|page|tech|xyz)(?:\/\S*)?$/i.test(s);
    // Phone, email, LinkedIn, GitHub, then any other site (Appian CV, 8 Dec
    // 2026: the portfolio site led the line, ahead of the phone).
    const rank = (s) => /@/.test(s) ? 1 : PHONE_RE.test(s) && !/[a-z]{4,}/i.test(s) ? 0 : /linkedin/i.test(s) ? 2 : /github/i.test(s) ? 3 : 4;
    const where = items.filter((s) => !reach(s)), how = items.filter(reach).map((s, n) => [s, n]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((z) => z[0]);
    items.splice(0, items.length, ...where, ...how);
    const packed = (list) => { const out = []; let line = ''; list.forEach((s) => { const cand = line ? line + SEP + s : s; if (line && hw(cand, SMALL, false) > TW) { out.push(line); line = s; } else line = cand; }); if (line) out.push(line); return out; };
    // Two lines of contact read as a choice, not an overflow (Appian CV,
    // 8 Dec 2026: the website fell alone onto a second line): when they
    // need two, the split that makes both lines closest in width.
    const balanced = (list) => {
      if (hw(list.join(SEP), SMALL, false) <= TW || list.length < 2) return packed(list);
      let best = null;
      for (let k = 1; k < list.length; k++) {
        const a = list.slice(0, k).join(SEP), b = list.slice(k).join(SEP);
        const wa = hw(a, SMALL, false), wb = hw(b, SMALL, false);
        if (wa > TW || wb > TW) continue;
        if (!best || Math.max(wa, wb) < best[0]) best = [Math.max(wa, wb), [a, b]];
      }
      return best ? best[1] : packed(list);
    };
    // One line when it fits at a touch smaller size, rather than two
    // uneven ones (Appian review, 8 Dec 2026).
    let CS = SMALL;
    if (hw(items.join(SEP), SMALL, false) > TW && hw(items.join(SEP), SMALL - 0.7, false) <= TW) CS = SMALL - 0.7;
    const rows = hw(items.join(SEP), CS, false) <= TW ? [items.join(SEP)] : packed(where).concat(balanced(how));
    rows.forEach((r) => {
      c.text(L, r, CS, F_R, B_GREY);
      let lx = L;
      r.split(SEP).forEach((it, n) => { if (n) lx += hw(SEP, CS, false); c.link(lx, hw(it, CS, false), CS, urlOf(it)); lx += hw(it, CS, false); });
      c.y += 11;
    });
    c.y += 4;

    const heading = (title) => {
      c.need(60);
      c.y += 15;
      c.text(L, ansi(title).toUpperCase(), 9.6, F_B, B_NAVY, 0, 0.9);
      c.rect(L, c.y + 5, TW, 0.8, B_NAVY);
      c.y += 19;
    };
    const para = (s, x, bold, colour) => {
      hwrap(s, R - x, BODY, bold).forEach((ln) => { c.need(LEAD); c.text(x, ln, BODY, bold ? F_B : F_R, colour || B_INK); c.y += LEAD; });
    };
    // A role split over two pages names itself again at the top of the
    // next one, so its bullets do not open page 2 without a header (Appian
    // review, 8 Dec 2026).
    let curRole = '';
    const carry = () => { if (!curRole) return; c.text(L, ansi(curRole) + ' (continued)', SMALL + 0.4, F_I, B_GREY); c.y += LEAD + 1; };
    const bullet = (s) => {
      const lines = hwrap(s, R - (L + 11), BODY, false);
      if (c.need(LEAD * Math.min(lines.length, 2))) carry();
      c.dot(L + 3, c.y - 3.1, 1.5, B_INK);
      lines.forEach((ln, n) => { if (n && c.need(LEAD)) carry(); c.text(L + 11, ln, BODY, F_R, B_INK); c.y += LEAD; });
      c.y += F.gap;
    };
    // "Role · Company" left (company in italics), dates right in grey
    const roleLine = (role, company, right) => {
      c.need(LEAD + 26);
      const rw = right ? hw(right, SMALL + 0.4, false) : 0;
      const room = TW - rw - 14;
      const roleW = hw(ansi(role), BODY, true);
      const sep = company && role ? ' \xB7 ' : '';
      if (roleW + hw(sep + ansi(company), BODY, false) <= room) {
        let x = L;
        if (role) { c.text(x, ansi(role), BODY, F_B, B_INK); x += roleW; }
        if (company) c.text(x, sep + ansi(company), BODY, F_I, B_SOFT);
      } else {
        hwrap(role, room, BODY, true).forEach((ln, n) => { if (n) c.y += LEAD; c.text(L, ln, BODY, F_B, B_INK); });
        if (company) { c.y += LEAD; c.text(L, ansi(company), BODY, F_I, B_SOFT); }
      }
      if (right) c.text(R - rw, right, SMALL + 0.4, F_R, B_GREY);
      c.y += LEAD + 3;
    };

    let languages = [];
    cv.sections.forEach((sec) => {
      const t = sec.title.toUpperCase();
      const body = sec.lines;
      if (/SUMMARY|PROFILE|OBJECTIVE/.test(t)) {
        heading('Professional Summary');
        blocks(body).forEach((b) => { para(b.join(' '), L); c.y += 2; });
      } else if (/EXPERIENCE|EMPLOYMENT|WORK HISTORY/.test(t)) {
        heading('Professional Experience');
        blocks(body).forEach((b, n) => {
          const r = roleOf(b);
          if (n) c.y += F.role;
          roleLine(r.role, fullCo(r.company), r.when ? wordDates(r.when) : '');
          curRole = [r.role, r.company].filter(Boolean).join(' \xB7 ');
          r.bullets.forEach(bullet);
          curRole = '';
        });
      } else if (/SKILL|COMPETENC|TECHNOLOG/.test(t)) {
        const groups = [];
        body.filter((l) => l.trim()).forEach((l) => {
          const m = /^\s*([A-Z][\w &/+().-]{1,40}):\s*(.+)$/.exec(l);
          if (m && /^(spoken\s+)?languages?\b|^languages\s*&|citizenship/i.test(m[1])) {
            languages = m[2].split(/\s*,\s*/).map((x) => x.replace(/\s+-\s+.*$/, '').trim()).filter(Boolean);
            return;
          }
          groups.push(m ? [m[1], m[2]] : ['', l.trim()]);
        });
        if (!groups.length) return;
        regroupSkills(groups, text);
        heading('Skills');
        // One column for every list, so the skills start level (Appian
        // review, 8 Dec 2026: each line began where its label ended).
        const labW = Math.max(0, ...groups.map(([lb]) => lb ? hw(ansi(lb) + ': ', BODY, true) : 0));
        const col = labW && labW <= TW * 0.3 ? labW + 8 : 0;
        groups.forEach(([label, list]) => {
          const lab = label ? ansi(label) + ': ' : '';
          const lw = col || hw(lab, BODY, true);
          hwrap(list, TW - lw, BODY, false).forEach((ln, n) => {
            c.need(LEAD);
            if (!n && lab) c.text(L, lab, BODY, F_B, B_INK);
            c.text(L + lw, ln, BODY, F_R, B_INK); c.y += LEAD;
          });
          c.y += 3;
        });
        if (languages.length) { heading('Languages'); para(languages.join(SEP), L); languages = []; }
      } else if (/LANGUAGE/.test(t)) {
        const list = body.join(',').split(/\s*[,|]\s*/).map((x) => x.trim()).filter(Boolean);
        if (list.length) { heading('Languages'); para(list.join(SEP), L); }
      } else if (/EDUCATION/.test(t)) {
        heading('Education');
        blocks(body).forEach((b, n) => {
          const ls = b.map((x) => x.trim());
          const year = ls.find((x) => DATE_RANGE.test(x)) || '';
          const rest = ls.filter((x) => x !== year);
          // Each "Degree | School 2021" line is its own entry, the year on the
          // right like the job dates (Appian CV, 8 Dec 2026: "Imperial
          // College London 2021" ran the year into the school).
          const piped = rest.filter((x) => / \| /.test(x));
          if (n) c.y += 5;
          if (piped.length > 1 || (piped.length && !year)) {
            piped.forEach((x, k) => {
              let [deg, school] = x.split(/\s+\|\s+/); school = school || '';
              let yr = year;
              const m = /^(.*?)[\s,·-]+((?:19|20)\d{2})\s*$/.exec(school) || /^(.*?)[\s,·-]+((?:19|20)\d{2})\s*$/.exec(deg);
              if (m) { if (m.input === school) school = m[1]; else deg = m[1]; yr = m[2]; }
              if (k) c.y += 5;
              roleLine(deg, school, yr ? wordDates(yr) : '');
            });
            rest.filter((x) => !piped.includes(x)).forEach((x) => para(x, L, false, B_SOFT));
            return;
          }
          let deg = rest[0] || '', school = '';
          if (/ \| /.test(deg)) [deg, school] = deg.split(/\s+\|\s+/);
          else if (rest.length >= 2) school = rest[1];
          roleLine(deg, school, year ? wordDates(year) : '');
          rest.slice(rest.length >= 2 && !/ \| /.test(rest[0]) ? 2 : 1).forEach((x) => para(x, L, false, B_SOFT));
        });
      } else if (/CERTIF/.test(t)) {
        const list = body.map((l) => l.replace(BULLET, '$1').trim()).filter(Boolean);
        if (!list.length) return;
        heading('Certificates');
        list.forEach(bullet);
      } else if (/PROJECT/.test(t)) {
        heading('Projects');
        blocks(body).forEach((b, n) => {
          if (n) c.y += 5;
          b.forEach((l, k) => {
            const m = BULLET.exec(l);
            if (m) { bullet(m[1]); return; }
            const v = l.trim().replace(/https?:\/\/(?:www\.)?/gi, '').replace(/\/(\s|$)/g, '$1');
            if (k === 0) { c.need(LEAD + 20); c.text(L, ansi(v), BODY, F_B, B_INK); c.y += LEAD + 1; return; }
            const parts = v.split(/\s+\|\s+/);
            if (parts.length > 1 && parts.every((q) => urlOf(q))) {
              const row = parts.map((q) => ansi(q)).join(SEP);
              if (hw(row, SMALL + 0.2, false) <= TW) {
                c.need(LEAD);
                c.text(L, row, SMALL + 0.2, F_R, B_GREY);
                let lx = L;
                parts.forEach((q, n) => { const a = ansi(q); if (n) lx += hw(SEP, SMALL + 0.2, false); const lab = (/^([^:]+:\s*)/.exec(a) || ['', ''])[1]; c.link(lx + hw(lab, SMALL + 0.2, false), hw(a.slice(lab.length), SMALL + 0.2, false), SMALL + 0.2, urlOf(q)); lx += hw(a, SMALL + 0.2, false); });
                c.y += LEAD;
                return;
              }
            }
            para(v, L, false, B_GREY);
          });
        });
      } else {
        heading(t);
        body.filter((l) => l.trim()).forEach((l) => { const m = BULLET.exec(l); if (m) bullet(m[1]); else para(l.trim(), L); });
      }
    });
    if (fit && fit.count) return c.pages.length - 1 + Math.min(1, (c.y - 40) / (H - 76));
    return pdfDoc(c.pages, ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique'], c.annots);
  }

  // ---- the CV, the older Times template (kept as 'classic') ---------------
  function buildCvClassic(text) {
    const cv = parseCv(text);
    const L = 15, R = W - 15, TW = R - L;
    const c = canvas(28, 18);
    const BODY = 10.5, LEAD = 15;
    // Name
    const name = ansi(cv.name);
    c.y = 36;
    c.text((W - width(name, 22.5, true)) / 2, name, 22.5, 2, NAVY);
    // Contact items, centred, separated by small drawn dots (no typed glyphs)
    const items = [];
    cv.contact.forEach((s) => {
      let v = s.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');
      if (PHONE_RE.test(v) && !/@|\//.test(v)) v = phone(v);
      if (v) items.push(ansi(v));
    });
    if (cv.headline && !items.some((s) => s.toLowerCase() === ansi(cv.headline).toLowerCase())) items.splice(Math.min(3, items.length), 0, ansi(cv.headline));
    const GAP = 18;
    const rowW = (r) => r.reduce((a, s) => a + width(s, 9, false), 0) + GAP * (r.length - 1);
    let rows = [items];
    for (let n = 2; n <= 4 && rowW(items) > TW; n++) {
      const per = Math.ceil(items.length / n);
      rows = [];
      for (let k = 0; k < items.length; k += per) rows.push(items.slice(k, k + per));
      if (rows.every((r) => rowW(r) <= TW)) break;
    }
    c.y = 54;
    rows.forEach((r) => {
      const w = r.reduce((a, s) => a + width(s, 9, false), 0) + GAP * (r.length - 1);
      let x = (W - w) / 2;
      r.forEach((s, n) => {
        c.text(x, s, 9, 1, NAVY);
        if (/@/.test(s)) c.rect(x, c.y + 1.2, width(s, 9, false), 0.5, NAVY);
        x += width(s, 9, false);
        if (n < r.length - 1) { c.dot(x + GAP / 2, c.y - 3, 1.1, NAVY); x += GAP; }
      });
      c.y += 12;
    });
    let firstSection = true;
    const heading = (title) => {
      c.need(70);
      const lineY = firstSection ? Math.max(72, c.y + 6) : c.y + 2;
      if (lineY !== c.y + 2 || c.y > 40) c.rect(L, lineY, TW, 0.75, LIGHT);
      c.y = lineY + 23;
      c.text(L, ansi(title), 13.5, 2, NAVY);
      c.rect(L, c.y + 5, TW, 0.75, NAVY);
      c.y += 23;
      firstSection = false;
    };
    const para = (s, x, bold, size) => {
      const lines = wrapWords(s, R - x, size || BODY, bold);
      lines.forEach((ln) => { c.need(LEAD); c.text(x, ln, size || BODY, bold ? 2 : 1, NAVY); c.y += LEAD; });
    };
    const bullet = (s) => {
      const lines = wrapWords(s, R - 45, BODY, false);
      c.need(LEAD * Math.min(lines.length, 2));
      c.dot(36, c.y - 3.4, 1.6, NAVY);
      lines.forEach((ln, n) => { if (n) c.need(LEAD); c.text(45, ln, BODY, 1, NAVY); c.y += LEAD; });
      c.y += 3.5;
    };
    const roleLine = (left, right) => {
      c.need(LEAD + 22);
      const rw = right ? width(right, BODY, true) : 0;
      const lines = wrapWords(left, TW - rw - 14, BODY, true);
      lines.forEach((ln, n) => { c.text(L, ln, BODY, 2, NAVY); if (!n && right) c.text(R - rw, right, BODY, 2, NAVY); c.y += LEAD; });
    };
    const grid = (list) => {
      const cols = list.length === 4 ? 4 : 3;
      const colW = TW / cols;
      for (let n = 0; n < list.length; n += cols) {
        c.need(LEAD);
        list.slice(n, n + cols).forEach((s, k) => c.text(L + k * colW, ansi(s).slice(0, 60), BODY, 2, NAVY));
        c.y += LEAD + 5;
      }
    };

    let languages = [];
    const order = [];
    cv.sections.forEach((s) => order.push(s));
    order.forEach((sec) => {
      const t = sec.title.toUpperCase();
      const body = sec.lines;
      if (/SUMMARY|PROFILE|OBJECTIVE/.test(t)) {
        heading('PROFESSIONAL SUMMARY');
        blocks(body).forEach((b) => { para(b.join(' '), L); c.y += 3; });
        c.y += 4;
      } else if (/EXPERIENCE|EMPLOYMENT|WORK HISTORY/.test(t)) {
        heading('PROFESSIONAL EXPERIENCE');
        blocks(body).forEach((b, n) => {
          const r = roleOf(b);
          const left = [r.role, fullCo(r.company)].filter(Boolean).join(' | ');
          if (n) c.y += 8;
          roleLine(left, r.when);
          c.y += 9;
          r.bullets.forEach(bullet);
        });
        c.y += 4;
      } else if (/SKILL|COMPETENC|TECHNOLOG/.test(t)) {
        const groups = [];
        body.filter((l) => l.trim()).forEach((l) => {
          const m = /^\s*([A-Z][\w &/+().-]{1,40}):\s*(.+)$/.exec(l);
          if (m && /^(spoken\s+)?languages?\b|^languages\s*&|citizenship/i.test(m[1])) {
            languages = m[2].split(/\s*,\s*/).map((x) => x.replace(/\s+-\s+.*$/, '').trim()).filter(Boolean);
            const cit = /-\s*(EU Citizen|[A-Z][\w ]+Citizen)\s*$/.exec(m[2]);
            if (cit) languages.push(cit[1]);
            return;
          }
          groups.push(m ? [m[1], m[2]] : ['', l.trim()]);
        });
        if (!groups.length) return;
        regroupSkills(groups, text);
        heading('SKILLS');
        groups.forEach(([label, list]) => {
          const lab = label ? ansi(label) + ': ' : '';
          const lw = width(lab, BODY, true);
          const words = wrapWords(list, TW - lw, BODY, false);
          // first line after the label, the rest under the items
          words.forEach((ln, n) => { c.need(LEAD); if (!n && lab) c.text(L, lab, BODY, 2, NAVY); c.text(L + lw, ln, BODY, 1, NAVY); c.y += LEAD; });
          c.y += 3;
        });
        c.y += 4;
        if (languages.length) { heading('LANGUAGES'); grid(languages); c.y += 2; languages = []; }
      } else if (/LANGUAGE/.test(t)) {
        const list = body.join(',').split(/\s*[,|]\s*/).map((x) => x.trim()).filter(Boolean);
        if (list.length) { heading('LANGUAGES'); grid(list); c.y += 2; }
      } else if (/EDUCATION/.test(t)) {
        heading('EDUCATION');
        blocks(body).forEach((b, n) => {
          const ls = b.map((x) => x.trim());
          const year = ls.find((x) => DATE_RANGE.test(x)) || '';
          const rest = ls.filter((x) => x !== year);
          const left = rest.length >= 2 && !/ \| /.test(rest[0]) ? rest[0] + ' | ' + rest[1] : rest[0] || '';
          if (n) c.y += 7;
          roleLine(left, year ? dates(year) : '');
          rest.slice(rest.length >= 2 && !/ \| /.test(rest[0]) ? 2 : 1).forEach((x) => { c.y += 4; para(x, L); });
        });
        c.y += 6;
      } else if (/CERTIF/.test(t)) {
        const list = body.map((l) => l.replace(BULLET, '$1').trim()).filter(Boolean);
        if (!list.length) return;
        heading('CERTIFICATES');
        list.forEach((x) => { para(x, L, true); c.y += 5; });
        c.y += 2;
      } else if (/PROJECT/.test(t)) {
        heading('TECHNICAL PROJECTS');
        blocks(body).forEach((b, n) => {
          if (n) c.y += 6;
          b.forEach((l, k) => {
            const m = BULLET.exec(l);
            if (m) { bullet(m[1]); c.y -= 3.5; return; }
            const v = l.trim().replace(/https?:\/\/(?:www\.)?/gi, '').replace(/\/(\s|$)/g, '$1');
            para(v, /^(live|demo|code|repo|link)/i.test(v) ? 45 : L, k === 0);
          });
        });
        c.y += 6;
      } else {
        heading(t);
        body.filter((l) => l.trim()).forEach((l) => { const m = BULLET.exec(l); if (m) bullet(m[1]); else para(l.trim(), L); });
        c.y += 4;
      }
    });
    return pdfDoc(c.pages, ['Times-Roman', 'Times-Bold']);
  }

  // ---- the CV, AI Apply's interview template (Max, 11 Dec 2026) -----------
  // The CVs that won Max interviews through AI Apply (Anaplan, HappyRobot,
  // Sun Chemical, Nov 2026) were all this layout, measured from their PDFs:
  // Times throughout in one slate colour (#2E3D50), 15pt margins, the name
  // centred, one centred contact row with the job title in it, section
  // headings in capitals with a black rule and a light rule between
  // sections, "Role | Company" in bold with the dates bold on the right
  // ("01/2023 to Present"), small square bullets, then Summary,
  // Experience, Education, Skills (one skill a cell, three a row, no
  // labels), Languages (the same grid), Certificates ("Name | Issuer") and
  // Technical Projects, always in that order. AI Apply set it at 10.5pt and
  // ran to four pages; Max's CV stays two A4 pages, so FITS_AA steps the
  // same layout down until it does.
  const AA_ORDER = [
    [/SUMMARY|PROFILE|OBJECTIVE|ABOUT/, 'SUMMARY'],
    [/EXPERIENCE|EMPLOYMENT|WORK HISTORY|CAREER/, 'EXPERIENCE'],
    [/EDUCATION|ACADEMIC|QUALIFICATION/, 'EDUCATION'],
    [/^CORE COMPETENCIES \+$/, 'CORE COMPETENCIES'],
    [/SKILL|COMPETENC|TECHNOLOG|PROFICIENC|EXPERTISE/, 'SKILLS'],
    [/LANGUAGE/, 'LANGUAGES'],
    [/CERTIF|LICEN[CS]E|ACCREDIT/, 'CERTIFICATES'],
    [/PROJECT/, 'TECHNICAL PROJECTS'],
  ];
  const SPOKEN = /^(?:english|irish|gaelic|french|spanish|german|italian|portuguese|dutch|polish|romanian|russian|ukrainian|arabic|hindi|urdu|bengali|punjabi|mandarin|chinese|cantonese|japanese|korean|turkish|greek|swedish|norwegian|danish|finnish|hungarian|czech|slovak|bulgarian|croatian|serbian|hebrew|persian|farsi|swahili|yoruba|igbo|hausa|tagalog|vietnamese|thai|malay|indonesian|catalan|welsh)\b/i;
  const AA_ISSUER = [[/\baws\b|amazon/i, 'AWS'], [/azure|microsoft/i, 'Microsoft'], [/kubernetes|\bcka\b|\bckad\b/i, 'CNCF'], [/cissp|\(isc\)/i, '(ISC)\xB2'], [/comptia/i, 'CompTIA'], [/google|\bgcp\b/i, 'Google Cloud'], [/terraform|hashicorp/i, 'HashiCorp'], [/\bpmp\b|\bpmi\b/i, 'PMI'], [/scrum/i, 'Scrum Alliance'], [/salesforce/i, 'Salesforce'], [/cisco|ccna|ccnp/i, 'Cisco'], [/oracle/i, 'Oracle'], [/itil/i, 'AXELOS']];
  function aaSections(cv) {
    const known = [], other = [];
    // Core Competencies beside a Skills section is a section of its own; alone,
    // it is the CV's Skills list, as before.
    const both = cv.sections.some((s) => /SKILL|PROFICIENC/i.test(s.title));
    cv.sections.forEach((s) => {
      const name = s.title.toUpperCase() + (both && /^CORE COMPETENCIES$/i.test(s.title) ? ' +' : '');
      const k = AA_ORDER.findIndex(([re]) => re.test(name));
      if (k < 0) { other.push({ key: s.title.toUpperCase(), lines: s.lines.slice() }); return; }
      const key = AA_ORDER[k][1];
      const have = known.find((x) => x.key === key);
      if (have) have.lines.push('', ...s.lines); else known.push({ key, k, lines: s.lines.slice() });
    });
    known.sort((a, b) => a.k - b.k);
    // A section the template does not name goes before the projects.
    const p = known.findIndex((x) => x.key === 'TECHNICAL PROJECTS');
    if (p >= 0) known.splice(p, 0, ...other); else known.push(...other);
    return known;
  }
  // Every skill once, in the order the tailored CV ranks them; group labels
  // go ("Data and ML:"), a "Languages:" line goes to Languages only when it
  // names spoken languages (cv-main's "Languages: Python, SQL..." is code).
  // THE AD THE CV IS FOR (3.13.54). The PDF dropped every soft word not on
  // the "Methods & professional skills" row and folded "Google Cloud
  // Platform" into "GCP": GoCardless asks for leadership, mentoring,
  // accountability and Google Cloud Platform, the CV text had them, the
  // uploaded PDF did not (Jobscan 79). A word the ad names now stays as the
  // ad spells it.
  let AD_TEXT = '';
  const adSays = (v) => {
    if (!AD_TEXT || !v) return false;
    const w = String(v).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]+/g, '[- ]?');
    return new RegExp('(?:^|[^a-z0-9])' + w + '(?:$|[^a-z0-9])').test(AD_TEXT);
  };
  function aaSkills(lines) {
    const skills = [], spoken = [];
    const seen = new Set();
    let adRow = false;
    // One name per skill: "Google Cloud" and "Google Cloud Platform", "LLMs"
    // and "Large language models" are the same line twice to a recruiter.
    const key = (v) => v.toLowerCase().replace(/\bgcp\b/, 'google cloud').replace(/\bllms?\b|large language models?/, 'llm').replace(/\s+platform$/, '').replace(/\bapis\b/, 'api').trim();
    const add = (list, v) => {
      v = v.replace(/^[\s•●▪◦‣∙·*-]+/, '').replace(/[.;]+$/, '').trim();
      if (!v || v.length > 48) return;
      // Both spellings stay when the ad uses this one ("GCP" and "Google
      // Cloud Platform"); otherwise one name per skill.
      const said = list === skills && adSays(v);
      if (seen.has(key(v)) && !(said && !list.some((x) => x.toLowerCase() === v.toLowerCase()))) return;
      // Soft words copied from a job ad ("Prioritising", "Communication",
      // "Operational Efficiency") read as filler beside real tools, unless
      // the ad itself asks for them.
      if (list === skills && !adRow && !said && (SOFT.test(v) || /^(?:team building|strategic planning|frontend|front[- ]end|backend|back[- ]end|api)$/i.test(v))) return;
      seen.add(key(v)); list.push(/^[a-z]/.test(v) && !/^[a-z]+[A-Z.]|^e[A-Z]|^i[A-Z]/.test(v) ? v[0].toUpperCase() + v.slice(1) : v);
    };
    const split = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d = Math.max(0, d - 1); if ((ch === ',' || ch === ';' || ch === '\xB7' || ch === '|') && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
    lines.filter((l) => l.trim()).forEach((l) => {
      const m = /^\s*([A-Za-z][\w &/+().-]{1,40}):\s*(.+)$/.exec(l);
      const items = split(m ? m[2] : l);
      const spokenLine = m && /^(spoken\s+)?languages?\b|citizenship/i.test(m[1]) && items.filter((x) => x.trim()).every((x) => SPOKEN.test(x.trim()) || /citizen/i.test(x));
      // The ad's own soft skills (Methods & professional skills, put there by
      // adPhrases) stay: Jobscan counts them word for word (Max, 17 Dec 2026).
      adRow = !!(m && /methods|professional skills|soft skills|^job skills$/i.test(m[1]));
      items.forEach((v) => add(spokenLine ? spoken : skills, spokenLine ? v.replace(/\s+-\s+.*$/, '') : v));
      adRow = false;
    });
    return { skills, spoken };
  }
  function aaCert(line) {
    const v = line.replace(BULLET, '$1').trim();
    const dash = /^(.*?)\s+(?:–|-)\s+(.+)$/.exec(v);
    const m = /^(.*?)\s+\|\s+(.+)$/.exec(v) || (dash && AA_ISSUER.some(([re]) => re.test(dash[2])) && !/professional|associate|expert|practitioner|specialty|foundation/i.test(dash[2]) ? dash : null) || /^(.*?),\s*((?:\(ISC\)\xB2?|\(ISC\)2|AWS|Microsoft|CompTIA|Google(?: Cloud)?|CNCF|Linux Foundation|PMI|Cisco|Oracle|HashiCorp|Salesforce))$/i.exec(v);
    if (m) return [m[1].trim(), m[2].trim()];
    const iss = AA_ISSUER.find(([re]) => re.test(v));
    return [v, iss ? iss[1] : ''];
  }
  // ---- ONE HEADER, ALWAYS THE SAME ----------------------------------------
  // Max, 30 Dec 2026: "permanently fix the CV header for every possible
  // scenario, I keep seeing a new format every time". The lines used to be
  // laid out from whatever the text held, so a short title, a long one, a
  // move or a missing link each gave another header. Now every CV has the same
  // three lines in the same places, whatever the text looks like:
  //   the name, centred
  //   the job title at the left margin, where you live (and the move) at the right
  //   phone, email, LinkedIn, GitHub, website, from margin to margin
  let WHO = null;
  /** The profile, for a detail the CV text lost on the way. */
  function setWho(p) { WHO = p && typeof p === 'object' ? p : null; }
  const LINK_RE = /^(?:https?:\/\/)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|io|dev|app|me|net|org|ai|co|to|ie|uk|eu|site|page|tech|xyz)(?:\/\S*)?$/i;
  const bareLink = (v) => String(v || '').trim().replace(/^[a-z ]{2,12}:\s+/i, '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const ROLE_WORD = /\b(?:engineer|developer|analyst|manager|director|architect|scientist|consultant|specialist|administrator|designer|lead|officer|associate|assistant|coordinator|supervisor|technician|advis[eo]r|strategist|researcher|programmer|intern|president|head|chief|partner|controller|accountant|recruiter|planner|owner|executive|representative|expert|master|stage|sales|support|operations)\b/i;
  const LAND = new Set(Object.values(COUNTRY).map((v) => v.toLowerCase()).concat(['uk', 'us', 'usa', 'uae', 'england', 'scotland', 'wales', 'northern ireland', 'india', 'morocco', 'monaco', 'brazil', 'mexico', 'turkey', 'south africa']));
  // Where you live, one way: "Dublin, IE" and the postal town "Lucan, Co.
  // Dublin, Ireland" are both "Dublin, Ireland".
  function homePlace(v) {
    let p = String(v || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().replace(/[,;.]+$/, '');
    p = p.replace(/^[^,]+,\s*(?:Co\.?|County)\s+([^,]+),/i, '$1,');
    return p.replace(/,\s*([A-Za-z]{2})$/, (m, cc) => (COUNTRY[cc.toLowerCase()] ? ', ' + COUNTRY[cc.toLowerCase()] : m));
  }
  const isPlace = (v) => {
    const bits = homePlace(v).split(/\s*,\s*/);
    return bits.length <= 4 && LAND.has(bits[bits.length - 1].toLowerCase()) && !ROLE_WORD.test(v);
  };
  // The move: city and country while short, then the country alone.
  function moveNote(v) {
    const m = /^relocating\s+(to|within)\s+(.+)$/i.exec(String(v || '').replace(/\s*\([^)]*\)/g, '').trim());
    if (!m) return '';
    let where = contactItem('Relocating to ' + m[2]).replace(/^Relocating to\s+/i, '');
    if (where.length > 23 && where.includes(',')) {
      const bits = where.split(/\s*,\s*/), land = bits[bits.length - 1];
      const short = { 'united kingdom': 'UK', 'united states': 'US', 'united arab emirates': 'UAE' }[land.toLowerCase()] || land;
      where = short !== land && (bits[0] + ', ' + short).length <= 23 ? bits[0] + ', ' + short : (/^(?:UK|US|UAE)$|^netherlands/i.test(short) ? 'the ' : '') + short;
    }
    return 'Relocating ' + m[1].toLowerCase() + ' ' + where;
  }
  /** { name, title, place, move, reach: [phone, email, LinkedIn, GitHub, website] } of any CV text. */
  function headerOf(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.trim());
    const top = [];
    for (const l of lines) {
      if (!l) continue;
      if (top.length && HEAD.test(l.replace(/:$/, '').toUpperCase()) && /^(?:professional |career |executive |personal )?(?:summary|profile|statement|objective|experience|employment|education|skills|core competencies|work (?:experience|history))\b/i.test(l) && l.split(/\s+/).length <= 4) break;
      if (top.length && !/@|\+?\d[\d\s()-]{6,}|linkedin|github|https?:|\|/i.test(l) && (l.split(/\s+/).length > 16 || l.length > 130 || BULLET.test(l))) break;
      top.push(l);
      if (top.length === 12) break;
    }
    const h = { name: '', title: '', place: '', move: '', reach: ['', '', '', '', ''] };
    const take = (k, v) => { if (!h.reach[k]) h.reach[k] = v; };
    const split = (l) => l.split(/\s*[│┃¦|]\s*|\s+[·•]\s+|\t+|\s{2,}/).map(contactItem).filter(Boolean);
    top.forEach((l, row) => {
      let segs = split(l);
      // Contact details run together with single spaces come apart.
      segs = segs.flatMap((x) => {
        if (!/\s/.test(x)) return [x];
        const out = [];
        let rest = x.replace(/\S+/g, (w) => { const v = w.replace(/^[(,;]+|[),;]+$/g, ''); if (/\S@\S+\.\S/.test(v) || (LINK_RE.test(bareLink(v)) && !/^[A-Z][a-z]+\.\w+$/.test(v))) { out.push(v); return ' '; } return w; });
        const tel = PHONE_RE.exec(rest);
        if (tel && /[a-z]{4,}/i.test(rest)) { out.push(tel[0]); rest = rest.replace(tel[0], ' '); }
        rest = rest.replace(/(?:^|\s)(?:e-?mail|phone|tel|mobile|linkedin|github|website|portfolio)\s*:(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
        return (rest ? [rest] : []).concat(out);
      });
      const contactRow = segs.some((x) => /@|linkedin|github/i.test(x) || LINK_RE.test(bareLink(x)) || PHONE_RE.test(x));
      const free = [];
      segs.forEach((seg) => {
        const v = seg.replace(/^(?:e-?mail|phone|tel(?:ephone)?|mobile|cell|linkedin|github|portfolio|website|web|location|address)\s*:\s*/i, '').trim();
        if (!v) return;
        const mail = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(v);
        if (mail) return take(1, mail[0]);
        const link = bareLink(v);
        if (LINK_RE.test(link)) return take(/linkedin\.com/i.test(link) ? 2 : /github\.com/i.test(link) ? 3 : 4, link);
        const tel = PHONE_RE.exec(v);
        if (tel && !/[a-z]{4,}/i.test(v)) return take(0, phone(tel[0]));
        if (/^(?:relocating|open to relocat|willing to relocat)/i.test(v)) { if (!h.move) h.move = moveNote(v); return; }
        if (isPlace(v)) { if (!h.place) h.place = homePlace(v); return; }
        free.push(v);
      });
      // What is left of the first line is the name; then comes the job title.
      if (!h.name && free.length) { h.name = nameOnly(free.shift()); }
      if (!h.title && free.length) {
        const own = contactRow ? free.find((x) => ROLE_WORD.test(x)) || (row === 1 && !isPlace(free[0]) && !RIGHTS.test(free[0]) ? free[0] : '') : split(l).length > 1 ? free.join(' | ') : free[0];
        if (own && !RIGHTS.test(own)) h.title = own;
      }
    });
    const p = WHO || {};
    const pick = (...k) => { for (const n of k) if (typeof p[n] === 'string' && p[n].trim()) return p[n].trim(); return ''; };
    const full = [pick('first_name', 'firstName'), pick('last_name', 'lastName')].filter(Boolean).join(' ');
    if (full) h.name = full;
    if (h.name && h.name === h.name.toUpperCase()) h.name = h.name.toLowerCase().replace(/(^|[\s'-])(\S)/g, (m, a, b) => a + b.toUpperCase());
    const home = [pick('city'), pick('country')].filter(Boolean);
    if (!h.place && home.length === 2) h.place = homePlace(home.join(', '));
    if (!h.reach[0] && pick('phone')) h.reach[0] = phone(pick('phone'));
    if (!h.reach[1]) h.reach[1] = pick('email');
    [[2, 'linkedin_url', 'linkedin'], [3, 'github_url', 'github'], [4, 'portfolio_url', 'website', 'portfolio']].forEach(([k, ...n]) => { const v = bareLink(pick(...n)); if (!h.reach[k] && LINK_RE.test(v)) h.reach[k] = v; });
    // No job title over the contact line: the role held now.
    if (!h.title) {
      const cv = parseCv(text), ex = cv.sections.find((x) => /EXPERIENCE|EMPLOYMENT/.test(x.title));
      const b = ex && blocks(ex.lines)[0];
      if (b) h.title = roleOf(b).role;
    }
    return h;
  }
  const RIGHTS = /\b(?:citizen|sponsorship|right to work|work permit|visa|work authori[sz]ed|work rights|authori[sz]ed to work)\b/i;
  // A title longer than its room gives up its last parts, whole, never a
  // second line: "Senior Staff ML Engineer, Ranking and Discovery Platform".
  function titleFor(title, room) {
    const fits = (v) => width(v, 11, true) <= room;
    // "(m/f/d)", "F/M", "H/F" say nothing about the role.
    let t = ansi(title).replace(/\s*[([]?\s*\b[mfwdhx]\s*\/\s*[mfwdhx](?:\s*\/\s*[mfwdhx*])*\b\*?\s*[)\]]?/gi, ' ').replace(/\s{2,}/g, ' ').replace(/[\s,;:/-]+$/, '').trim() || ansi(title).trim();
    if (fits(t)) return t;
    const bare = t.replace(/\s*\([^)]*\)/g, '').trim();
    if (bare && fits(bare)) return bare;
    t = bare || t;
    const cuts = [];
    t.replace(/\s+[-|]\s+|\s*[,;:]\s+|\s*\/\s*/g, (m, at) => { cuts.push(at); return m; });
    for (const at of cuts.reverse()) { const v = t.slice(0, at).trim(); if (v.length > 5 && fits(v)) return v; }
    const w = t.split(/\s+/);
    while (w.length > 1 && !fits(w.join(' '))) w.pop();
    while (w.length > 1 && /^(?:and|or|of|for|the|in|with|to|at|on|&|-|,)$/i.test(w[w.length - 1])) w.pop();
    let v = w.join(' ').replace(/[\s,;:&/-]+$/, '');
    while (v.length > 3 && !fits(v)) v = v.slice(0, -1);
    return v;
  }
  // THE HEADER MAX CHOSE (31 Dec 2026, from his LaTeX template): the name in
  // small capitals, the job title under it, then two centred contact lines.
  // Same lines in the same places on every CV.
  function smallCaps(c, name, mid, y, big, room, ink) {
    const t = ansi(name).toUpperCase(), runs = [];
    let B = big, S = Math.round(big * 8) / 10;
    const measure = () => { runs.length = 0; t.split(/(\s+)/).forEach((w) => { if (!w) return; if (/^\s+$/.test(w)) { runs.push([' ', B]); return; } runs.push([w[0], B]); if (w.length > 1) runs.push([w.slice(1), S]); }); return runs.reduce((a, r) => a + width(r[0], r[1], false), 0); };
    let w = measure();
    if (w > room) { B *= room / w; S *= room / w; w = measure(); }
    let x = mid - w / 2;
    c.y = y;
    runs.forEach(([v, z]) => { if (v !== ' ') c.text(x, v, z, 1, ink); x += width(v, z, false); });
  }
  function drawHeader(c, h, o) {
    const { L, TW, nameY, ink } = o, MID = L + TW / 2;
    smallCaps(c, h.name, MID, nameY - 2, 24, TW, ink);
    c.y = nameY + 13;
    const title = titleFor(h.title, TW);
    c.text(MID - width(title, 11, true) / 2, title, 11, 2, ink);
    const row = (list, y) => {
      const items = list.map(ansi).filter(Boolean);
      if (!items.length) return;
      const sum = (z) => items.reduce((a, v) => a + width(v, z, false), 0) + width(' | ', z, false) * (items.length - 1);
      let S = 9.5;
      while (S > 6.5 && sum(S) > TW) S -= 0.1;
      let x = MID - sum(S) / 2;
      c.y = y;
      items.forEach((v, n) => {
        const w = width(v, S, false), url = urlOf(v);
        c.text(x, v, S, 1, ink);
        if (/@/.test(v) || LINK_RE.test(bareLink(v))) { c.rect(x, c.y + 1.8, w, 0.4, ink); c.link(x, w, S, url); }
        x += w;
        if (n < items.length - 1) { c.text(x, ' | ', S, 1, ink); x += width(' | ', S, false); }
      });
    };
    row([h.place, h.move, h.reach[0], h.reach[1]], nameY + 25.5);
    row(h.reach.slice(2), nameY + 37.5);
    c.y = nameY + 43.5;
  }

  /** Skills set out three to a row, [skill, column]. A wide one takes two
      columns and goes last, so no row above has a gap. */
  function gridRows(list, wide) {
    const rows = []; let row = [], k = 0;
    const put = (v, w) => { if (k + w > 3) { rows.push(row); row = []; k = 0; } row.push([v, k]); k += w; };
    list.filter((v) => !wide(v)).forEach((v) => put(v, 1));
    list.filter(wide).forEach((v) => put(v, 2));
    if (row.length) rows.push(row);
    return rows;
  }
  function buildCvAA(text, fit) {
    const F = Object.assign({ body: 10.5, lead: 15, gap: 3.75, role: 10.5, head: 23, sk: 30, top: 28 }, fit || {});
    const cv = parseCv(aaGrammar(text));
    // Half-inch margins on every side (Atom's ATS check, 17 Dec 2026: "Margins
    // down to 0.21in"; Jobscan also asks for 0.5-1in). AI Apply's 15pt
    // margins read as cramped to both.
    const MG = 36;
    const L = MG, R = W - MG, TW = R - L;
    const c = canvas(MG + 8, MG + 4);
    const BODY = F.body, LEAD = F.lead, INK = NAVY;
    const nameY = Math.max(F.top, MG) + 20;
    drawHeader(c, headerOf(text), { L, TW, nameY, ink: INK });
    let first = true;
    const heading = (title) => {
      // The heading and its first entry stay together: what the heading itself
      // takes (rule, title, rule) plus the room that entry asks for. Counted
      // short, 28 of 128 CVs left EDUCATION alone at the foot of page 1
      // (24 Dec 2026).
      c.need(2 + F.head * 1.42 + 9.7 + LEAD * (/EXPERIENCE/.test(title) ? 3.8 : /EDUCATION/.test(title) ? 2.6 : 3) - (/EDUCATION/.test(title) ? F.head * 0.4 - 0.4 : 0));
      const lineY = first ? nameY + 47.5 : c.y + 2;
      c.rect(L, lineY, TW, 0.75, LIGHT);
      c.y = lineY + F.head * 0.42 + 9.7;
      c.text(L, ansi(title), 13.5, 2, INK);
      c.rect(L, c.y + 5, TW, 0.75, '0 0 0');
      c.y += F.head;
      first = false;
    };
    const para = (s, x, bold) => {
      wrapWords(s, R - x, BODY, bold).forEach((ln) => { c.need(LEAD); c.text(x, ln, BODY, bold ? 2 : 1, INK); c.y += LEAD; });
    };
    // No "Role | Company (continued)" line at the top of the next page: an ATS
    // reads it as a second job with no dates, and AI Apply's CVs never repeat
    // a role (ATS check, 11 Dec 2026). The bullets simply flow on.
    let curRole = '';
    const carry = () => {};
    const bullet = (s, x0) => {
      const tx = x0 == null ? L + 30 : x0;
      // The strongest words of a one-line bullet stand out (role-cv.js names
      // them); the text itself carries no mark.
      const st = global.RoleCv && global.RoleCv.strong ? global.RoleCv.strong(s) : null;
      if (st && st.reduce((a, p, n) => a + width(ansi(p), BODY, n === 1), 0) <= R - tx) {
        c.need(LEAD);
        c.rect(tx - 11.2, c.y - BODY * 0.36 - 1.5, 3, 3, INK);
        let q = tx;
        st.forEach((p, n) => { const v = ansi(p); if (v) c.text(q, v, BODY, n === 1 ? 2 : 1, INK); q += width(v, BODY, n === 1); });
        c.y += LEAD + F.gap;
        return;
      }
      const lines = wrapWords(s, R - tx, BODY, false);
      if (c.need(LEAD * Math.min(lines.length, 2))) carry();
      c.rect(tx - 11.2, c.y - BODY * 0.36 - 1.5, 3, 3, INK);
      lines.forEach((ln, n) => { if (n && c.need(LEAD)) carry(); c.text(tx, ln, BODY, 1, INK); c.y += LEAD; });
      c.y += F.gap;
    };
    // Bold left part, optional regular tail after " | ", bold right part.
    const twoSided = (bold, tail, right, room4) => {
      c.need(LEAD * (room4 || 3));
      const rw = right ? width(right, BODY, true) : 0;
      const room = TW - rw - 14;
      const bw = width(ansi(bold), BODY, true), tw = tail ? width(' | ' + ansi(tail), BODY, false) : 0;
      if (bw + tw <= room) {
        c.text(L, ansi(bold), BODY, 2, INK);
        if (tail) c.text(L + bw, ' | ' + ansi(tail), BODY, 1, INK);
        if (right) c.text(R - rw, right, BODY, 2, INK);
        c.y += LEAD;
        return;
      }
      wrapWords(bold + (tail ? ' | ' + tail : ''), room, BODY, true).forEach((ln, n) => { c.text(L, ln, BODY, 2, INK); if (!n && right) c.text(R - rw, right, BODY, 2, INK); c.y += LEAD; });
    };
    const grid = (list, pitch) => {
      // Clear of the heading, so no parser reads "SKILLS SQL Java" as one line.
      c.y += LEAD * 0.35;
      // ALWAYS THREE COLUMNS (Max, 31 Dec 2026): one skill too wide for its
      // column turned the whole list into a comma paragraph. It now takes two
      // columns, whole, on the last row.
      const colW = TW / 3;
      gridRows(list, (v) => width(ansi(v), BODY, true) > colW - 6).forEach((row) => {
        c.need(LEAD);
        row.forEach(([s, k]) => {
          let v = ansi(s);
          while (v.length > 3 && width(v, BODY, true) > TW - k * colW) v = v.slice(0, -1);
          c.text(L + k * colW, v, BODY, 2, INK);
        });
        c.y += pitch;
      });
      c.y -= pitch - LEAD;
    };

    const secs = aaSections(cv);
    // Spoken languages written inside Skills join the Languages section.
    let spokenFromSkills = [];
    secs.forEach((s) => {
      if (s.key !== 'SKILLS') return;
      const r = aaSkills(s.lines); s.skills = r.skills; spokenFromSkills = r.spoken;
      // A tool the experience names but Skills left out joins it, last
      // (Appian review, 8 Dec 2026: Tableau).
      const have = new Set(r.skills.map((v) => v.toLowerCase()));
      const exp = secs.filter((q) => q.key === 'EXPERIENCE').map((q) => q.lines.join('\n')).join('\n');
      EXTRA_TOOLS.filter((k) => !have.has(k.toLowerCase()) && new RegExp('(^|[^A-Za-z])' + k.replace(/[.+]/g, '\\$&') + '([^A-Za-z]|$)').test(exp)).forEach((k) => s.skills.push(k));
      for (let n = s.skills.length - 1, cut = F.fewer || 0; n >= 12 && cut > 0; n--) if (!adSays(s.skills[n])) { s.skills.splice(n, 1); cut--; }
    });
    if (spokenFromSkills.length && !secs.some((s) => s.key === 'LANGUAGES')) {
      const at = secs.findIndex((s) => s.key === 'SKILLS');
      secs.splice(at + 1, 0, { key: 'LANGUAGES', lines: [spokenFromSkills.join(', ')] });
    }
    secs.forEach((sec) => {
      const body = sec.lines;
      if (sec.key === 'SUMMARY') {
        heading('PROFESSIONAL SUMMARY');
        blocks(body).forEach((b) => { para(b.join(' '), L); c.y += 3; });
        c.y += 3;
      } else if (sec.key === 'EXPERIENCE') {
        heading('PROFESSIONAL EXPERIENCE');
        blocks(body).forEach((b, n) => {
          const r = roleOf(b);
          if (n) c.y += F.role;
          // A title belongs to the bullets under it, not the job above it: half
          // of the space that sat below it goes above. The page is no longer
          // (24 Dec 2026; tight under the heading, a parser that keeps the
          // layout put the first dates on the "PROFESSIONAL EXPERIENCE" line).
          c.y += LEAD * 0.35;
          // The months LinkedIn shows (Max, 8 Dec 2026), written "01/2023 –
          // Present": with "May 2019" beside "Jan 2023" ATS checkers read two
          // date formats ("May" is a full month name), Atom's check, 17 Dec 2026.
          twoSided([r.role, fullCo(r.company)].filter(Boolean).join(' | '), '', r.when ? numDates(r.when) : '', 3.8);
          c.y += LEAD * 0.35;
          curRole = [r.role, r.company].filter(Boolean).join(' | ');
          r.bullets.forEach((x) => bullet(x));
          curRole = '';
        });
        c.y += 3;
      } else if (sec.key === 'SKILLS') {
        if (!sec.skills || !sec.skills.length) return;
        heading('SKILLS');
        grid(sec.skills, F.sk);
        c.y += 6;
      } else if (sec.key === 'LANGUAGES') {
        const list = body.join(',').split(/\s*[,|·]\s*/).map((x) => x.trim()).filter(Boolean);
        if (!list.length) return;
        heading('LANGUAGES');
        // One line, as Max chose; more languages than a line holds keep the grid.
        const said = list.join(', ');
        if (width(ansi(said), BODY, false) <= TW) { c.y += LEAD * 0.35; para(said, L); } else grid(list, F.sk);
        c.y += 6;
      } else if (sec.key === 'CORE COMPETENCIES') {
        const list = body.map((l) => l.replace(BULLET, '$1').trim()).filter(Boolean);
        if (!list.length) return;
        // Down each of the three columns, as in Max's own template.
        const rows = Math.ceil(list.length / 3);
        heading('CORE COMPETENCIES');
        c.need(LEAD * (rows + 0.4));
        const y0 = c.y + LEAD * 0.2;
        list.forEach((v, n) => { const x = L + 18 + Math.floor(n / rows) * (TW / 3); c.y = y0 + (n % rows) * LEAD; c.rect(x - 9, c.y - BODY * 0.36 - 1.5, 3, 3, INK); c.text(x, ansi(v), BODY, 1, INK); });
        c.y = y0 + rows * LEAD + 6;
      } else if (sec.key === 'EDUCATION') {
        heading('EDUCATION');
        blocks(body).forEach((b, n) => {
          const ls = b.map((x) => x.trim());
          const year = ls.find((x) => DATE_RANGE.test(x)) || '';
          let rest = ls.filter((x) => x !== year);
          if (n) c.y += LEAD * 0.5;
          const piped = rest.filter((x) => /\s(?:\||·)\s/.test(x));
          const entries = piped.length > 1 ? piped.map((x) => [x]) : [rest];
          entries.forEach((e, k) => {
            let deg = e[0] || '', school = '', yr = k ? '' : year;
            const parts = deg.split(/\s+(?:\||·)\s+/);
            if (parts.length > 1) { deg = parts[0]; school = parts.slice(1).join(' | '); }
            else if (e.length >= 2) school = e[1];
            const m = /^(.*?)[\s,]+((?:19|20)\d{2})\s*$/.exec(school);
            if (m) { school = m[1]; yr = m[2]; }
            if (k) c.y += LEAD * 0.5;
            twoSided(deg, school, yr ? wordDates(yr) : '', 1.1);
            const extra = piped.length > 1 ? [] : e.slice(parts.length > 1 ? 1 : 2);
            extra.forEach((x) => { c.y += LEAD * 0.5; para(x, L); });
          });
          if (piped.length > 1) rest.filter((x) => !piped.includes(x)).forEach((x) => { c.y += LEAD * 0.5; para(x, L); });
        });
        c.y += 6;
      } else if (sec.key === 'CERTIFICATES') {
        const list = [];
        body.map((l) => l.replace(BULLET, '$1').trim()).filter(Boolean).forEach((l) => l.split(/\s{2,}·\s{2,}|\s+·\s+/).forEach((x) => x.trim() && list.push(x.trim())));
        if (!list.length) return;
        heading('CERTIFICATES');
        list.forEach((x, n) => { const [nm, iss] = aaCert(x); if (n) c.y += LEAD * 0.5; twoSided(nm, iss, ''); });
        c.y += 6;
      } else if (sec.key === 'TECHNICAL PROJECTS') {
        heading('TECHNICAL PROJECTS');
        blocks(body).forEach((b, n) => {
          if (n) c.y += LEAD * 0.5;
          b.forEach((l, k) => {
            const m = BULLET.exec(l);
            if (m) { bullet(m[1], L + 12); return; }
            let v = l.trim().replace(/https?:\/\/(?:www\.)?/gi, '').replace(/\/(\s|$)/g, '$1');
            if (k === 0) {
              const nm = v.split(/\s+(?:·|\|)\s+/);
              para(nm[0], L, true);
              if (nm.length > 1) para(nm.slice(1).join(', '), L);
              return;
            }
            const parts = v.split(/\s+\|\s+/);
            if (parts.length > 1 && parts.every((q) => urlOf(q))) {
              c.need(LEAD);
              let lx = L;
              const row = parts.map(ansi).join(' | ');
              c.text(L, row, BODY, 1, INK);
              parts.forEach((q, i) => { const a = ansi(q); if (i) lx += width(' | ', BODY, false); const lab = (/^([^:]+:\s*)/.exec(a) || ['', ''])[1]; c.link(lx + width(lab, BODY, false), width(a.slice(lab.length), BODY, false), BODY, urlOf(q)); lx += width(a, BODY, false); });
              c.y += LEAD;
              return;
            }
            para(v, L);
          });
        });
      } else {
        heading(sec.key);
        body.filter((l) => l.trim()).forEach((l) => { const m = BULLET.exec(l); if (m) bullet(m[1]); else para(l.trim(), L); });
        c.y += 4;
      }
    });
    if (fit && fit.count) return c.pages.length - 1 + Math.min(1, (c.y - MG - 8) / (H - MG - 8 - MG - 4));
    return pdfDoc(c.pages, ['Times-Roman', 'Times-Bold'], c.annots, (cv.name ? ansi(cv.name) + ' CV' : 'CV'));
  }
  // Two A4 pages: AI Apply's own sizes first, then the same layout a step
  // tighter at a time (Times reads larger than Helvetica, so 9.6pt Times
  // still reads as AI Apply's page).
  const FITS_AA = [
    // Skills rows as close as in the CV Max approved (31 Dec 2026), never 30pt.
    { body: 10.5, lead: 15, gap: 3.75, role: 10.5, head: 23, sk: 19 },
    { body: 10.5, lead: 14.4, gap: 3, role: 9, head: 22, sk: 19 },
    { body: 10.2, lead: 13.8, gap: 2.6, role: 8, head: 21, sk: 17 },
    { body: 10, lead: 13.3, gap: 2.2, role: 7, head: 20, sk: 15.5 },
    { body: 9.8, lead: 12.9, gap: 2, role: 6, head: 19.5, sk: 14.5 },
    { body: 9.6, lead: 12.5, gap: 1.8, role: 6, head: 19, sk: 13.8 },
    { body: 9.4, lead: 12.1, gap: 1.6, role: 5, head: 18.5, sk: 13.2, top: 24 },
    { body: 9.2, lead: 11.7, gap: 1.4, role: 5, head: 18, sk: 12.6, top: 22 },
    // Same 9.2pt text, tighter spacing only (both Citi roles kept, 11 Dec 2026).
    { body: 9.2, lead: 11.3, gap: 1.2, role: 4, head: 17, sk: 12, top: 20 },
    { body: 9.2, lead: 11, gap: 1, role: 3, head: 16, sk: 11.6, top: 18 },
    // Then the rows of the Skills grid close up. It stays three columns.
    { body: 9.2, lead: 11, gap: 0.8, role: 2.5, head: 15.5, sk: 11, top: 18 },
  ];
  function fitAA(text) {
    for (const f of FITS_AA) if (buildCvAA(text, Object.assign({ count: true }, f)) <= 2) return buildCvAA(text, f);
    // Still a third page: the last skills the ad does not ask for are left
    // off, two at a time. The layout never changes.
    const f = FITS_AA[FITS_AA.length - 1];
    for (let fewer = 2; fewer <= 30; fewer += 2) if (buildCvAA(text, Object.assign({ count: true }, f, { fewer })) <= 2) return buildCvAA(text, Object.assign({}, f, { fewer }));
    return buildCvAA(text, f);
  }

  // ---- the letter ----------------------------------------------------------
  const SIGNOFF = /^\s*(?:sincerely|kind regards|best regards|warm regards|regards|best wishes|yours\s+(?:sincerely|faithfully|truly))\s*,?\s*$/i;
  function longDate(d) {
    const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear();
  }
  function buildLetter(text, opts) {
    const o = opts || {};
    const raw = ukSpell(text).replace(/\r/g, '').split('\n');
    const dear = raw.findIndex((l) => /^\s*dear\b/i.test(l));
    const head = dear > 0 ? raw.slice(0, dear) : [];
    const body = dear >= 0 ? raw.slice(dear) : raw;
    const lines0 = head.map((l) => l.trim()).filter(Boolean);
    const name = ansi(o.name || lines0[0] || '');
    // A QUIET HEADER (Max, 25 Dec 2026: "at first glance this looks so messy,
    // you don't have to copy the CV header"): the name, one grey contact line
    // and a hairline. The CV beside it carries the title and the other links.
    const DATE = /^(?:\d{1,2}\s+)?(?:january|february|march|april|may|june|july|august|september|october|november|december)\b[\s\d,]*$/i;
    const items = [];
    const push = (v) => { v = ansi(String(v || '').trim()); if (v && !items.some((x) => x.toLowerCase() === v.toLowerCase())) items.push(v); };
    const isTel = (v) => PHONE_RE.test(v) && !/@|\//.test(v);
    const isWeb = (v) => /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(v);
    const clean = (v) => {
      v = String(v || '').trim().replace(/^(?:p|e|e-?mail|phone|tel|mobile|linkedin|github|portfolio|website)\s*:\s*/i, '').replace(/^https?:\/\/(?:www\.)?/i, '').replace(/^www\./i, '').replace(/\/$/, '');
      return isTel(v) ? phone(v) : v;
    };
    const found = [];
    lines0.slice(1).forEach((l) => {
      if (DATE.test(l)) return;
      const segs = l.split(/\s*[|\u00b7\u2022]\s*|\s{2,}/).map(clean).filter(Boolean);
      // A line with no contact detail is the job title: the letter names it.
      if (segs.length === 1 && !/@|,/.test(segs[0]) && !isTel(segs[0]) && !isWeb(segs[0])) return;
      segs.forEach((v) => found.push(v));
    });
    if (!found.some((v) => /@/.test(v))) found.push(clean(o.email));
    if (!found.some(isTel)) found.push(clean(o.phone));
    if (!found.some((v) => /linkedin/i.test(v))) found.push(clean(o.linkedin));
    const rank = (v) => (isTel(v) ? 1 : /@/.test(v) ? 2 : /linkedin/i.test(v) ? 3 : /github\.com/i.test(v) ? 4 : isWeb(v) ? 5 : 0);
    found.filter((v) => v && rank(v) <= 3).map((v, n) => [v, n]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).forEach(([v]) => push(v));
    // Left-aligned, not justified: no wide gaps, and a little more air so
    // a short letter does not sit in the top half of the page (Appian
    // review, 8 Dec 2026).
    const L = 68, R = W - 68, TW = R - L, SIZE = 11, LEAD = 16.5;
    const c = canvas(56, 48);
    // The same name line as the CV (31 Dec 2026), then one centred contact line.
    smallCaps(c, name, W / 2, 76, 22, TW, DARK);
    c.y = 95;
    const GAP = 16;
    const rowW = (r, z) => r.reduce((a, v) => a + width(v, z, false), 0) + GAP * (r.length - 1);
    const CS = rowW(items, 9.5) <= TW ? 9.5 : 9;
    // One line; a very long one goes on a second, never past the margin.
    const rows = [[]];
    items.forEach((v) => { const r = rows[rows.length - 1]; if (r.length && rowW(r.concat(v), CS) > TW) rows.push([v]); else r.push(v); });
    rows.forEach((r) => {
      let x = L + (TW - rowW(r, CS)) / 2;
      r.forEach((v, n) => {
        const w = width(v, CS, false);
        c.text(x, v, CS, 1, GREY);
        c.link(x, w, CS, urlOf(v));
        x += w;
        if (n < r.length - 1) { c.dot(x + GAP / 2, c.y - 2.8, 0.9, GREY); x += GAP; }
      });
      c.y += 13;
    });
    c.rect(L, c.y - 1, TW, 0.5, '0.800 0.800 0.800');
    c.y += 32;
    c.text(L, longDate(o.date || new Date()), SIZE, 1, DARK);
    c.y += 28;
    // Your own signature, drawn or uploaded (Settings > Cover letter). A name
    // in a script font over the same name typed again only looked busy.
    let sig = o.signature;
    if (sig === undefined) { try { const st = global.DocxGenerator && global.DocxGenerator.getLetterStyle ? global.DocxGenerator.getLetterStyle() : null; sig = st && st.signature; } catch (e) {} }
    let image = null;
    if (sig && sig.jpg && sig.source !== 'type') { try { image = { data: atob(String(sig.jpg).replace(/^data:[^,]+,/, '')), w: Math.round(Number(sig.w) || 600), h: Math.round(Number(sig.h) || 200) }; } catch (e) {} }
    // Paragraphs: runs of lines.
    const paras = []; let p = [];
    body.forEach((l) => { if (!l.trim()) { if (p.length) paras.push(p); p = []; } else p.push(l.trim()); });
    if (p.length) paras.push(p);
    const line = (v) => { c.need(LEAD); c.text(L, ansi(v), SIZE, 1, DARK); c.y += LEAD; };
    let signed = false;
    paras.forEach((pp, n) => {
      if (SIGNOFF.test(pp[0])) {
        // The sign-off, the signature and the name stand together.
        const rest = pp.slice(1).concat(...paras.slice(n + 1));
        line(pp[0]);
        if (image) {
          let h = { S: 24, M: 32, L: 42 }[sig.size] || 32, w = h * image.w / image.h;
          if (w > 150) { h = h * 150 / w; w = 150; }
          c.y -= LEAD * 0.55;
          if (c.y + h + LEAD * (rest.length + 1) <= H - 40) { c.image(sig.align === 'right' ? R - w : sig.align === 'center' ? (W - w) / 2 : L, w, h); c.y += h + LEAD * 0.9; } else { image = null; c.y += LEAD * 0.55; }
        }
        if (!image) c.y += 6;
        rest.forEach(line);
        signed = true;
        return;
      }
      if (signed) return;
      if (pp.length > 1 || /^dear\b/i.test(pp[0])) pp.forEach(line);
      else wrapWords(pp[0], TW, SIZE, false).forEach(line);
      c.y += 10;
    });
    return pdfDoc(c.pages, ['Times-Roman', 'Times-Bold'], c.annots, '', signed ? image : null);
  }

  // ---- the letter's words, in AI Apply's structure --------------------------
  const STOP = new Set('a an and are as at be by for from has have in into is it its of on or our the their this to was we will with you your who what which that than then they them these those role team work across about over within using more most can all any each per not only also such well very must should would could may might able including include strong experience years year help join build skills'.split(' '));
  // "bid" only as sales work ("won bids", "bids worth"): "advertiser bid
  // history" in a ranking-model bullet is data, not selling (Fin ML, 4 Dec).
  const SALES = /\b(pre-?sales|(?:won|win|winning|wrote|writing|led|leading|submitted|supported) (?:\w+ ){0,2}bids?|bids? (?:for|to win|worth|team|process)|tenders?|sales quota|quota|account executive|business development|selling)\b/i;
  function words(s) { return String(s || '').toLowerCase().match(/[a-z][a-z0-9+#.-]{2,}/g) || []; }
  function sentence(bullet) {
    // The CV's woven bullets ("Drove CI/CD by replacing...") read as plain
    // first person in the letter ("I replaced..."), never "I drove CI/CD".
    const UW = (typeof global !== 'undefined' && global.AiApplyEngine && global.AiApplyEngine.unweave) || null;
    if (UW) bullet = UW(bullet);
    let b = String(bullet).trim().replace(/\.+$/, '');
    if (!/^[A-Z]{2}/.test(b)) b = b.charAt(0).toLowerCase() + b.slice(1);
    return b;
  }
  // WHAT THE JOB CENTRES ON, READ FROM THE POSTING ITSELF. The posting's
  // own requirements, most named first, that the CV also shows; never a
  // soft skill, never the benefits or the company pitch. Any posting, not
  // only the one the old letter happened to be written for (4 Dec 2026).
  const SOFT = /^(communication|leadership|collaboration|teamwork|problem solving|decision making|innovation|delivery|delivering|ownership|accountability|attention to detail|execution|prioriti[sz](?:ation|ing)|trade-offs|accuracy|international|recruit(?:ing|ment)|hiring|mentoring|stakeholder management|cross functional|time management|adaptability|creativity|critical thinking|presentation|english|documentation|policy|strategic planning|performance management|continuous improvement|operational efficiency)$/i;
  function hardSkill(term) {
    const t = String(term || '').trim();
    if (!t || SOFT.test(t)) return false;
    const TX = global.KeywordTaxonomy;
    if (TX && typeof TX.categoryOf === 'function') { try { if (TX.categoryOf(t) === 'Soft Skills') return false; } catch (e) {} }
    return true;
  }
  function lowerLabel(l) {
    return String(l).split(' ').map((w) => /^[A-Z0-9]{2,}|[a-z][A-Z]|\d|^[A-Z][a-z]*[A-Z]/.test(w) ? w : (/^(AWS|Azure|Python|Java|Go|Kubernetes|Terraform|Docker|Linux|Spark|Kafka|SQL|React)$/.test(w) ? w : w.toLowerCase())).join(' ');
  }
  // Words a posting repeats that are not what the work is: "Policy",
  // "Delivery", "Roadmap", "Hiring" (Fin PM and ML postings, 4 Dec 2026).
  const GENERIC = /^(?:availability|policy|policies|delivery|delivering|roadmap|hiring|innovation|prototypes?|documentation|leadership|strategic planning|performance management|controls?|scalability|operational excellence|trade-?offs|software development|software engineering|customer success|customer support|help desk|collaboration|communication|architecture|ip|dri|bias for action|empathy|storytelling|cross[- ]functional|payments|full stack|salesforce|crm|b2b|saas|excel|microsoft excel|powerpoint|microsoft office|word|jira|confluence)$/i;
  // A CAPITALISED TERM IS A NAME THE ROLE WRITES, NOT A SHOUTED CLIENT
  // (ABBYY, 6 Dec 2026): "H&R BLOCK" in the client list became "it centres
  // on BLOCK", and "SZÉP Card" in the benefits became the skill "SZ". An
  // all-caps label counts only as a whole word outside client lists.
  function capsWritten(label, jd) {
    const l = String(label || '').trim();
    if (!/^[A-Z]{2,}$/.test(l)) return true;
    const clean = String(jd || '').split(/(?<=[.!?])\s*|\n+/)
      .filter((q) => !/\b(?:clients?|customers?|brands?|partners?)\b[^.]{0,60}\b(?:such as|including|include|like)\b|\bnames such as\b|\bfortune 500\b/i.test(q)).join(' ');
    return new RegExp('(?<![\\p{L}\\p{N}&])' + l + 's?(?![\\p{L}\\p{N}])', 'u').test(clean);
  }
  function jdNeeds(jd, cvText, title, company) {
    const co = String(company || '').trim().toLowerCase().split(/\s+/)[0] || '';
    const J = global.JDRequirements, TX = global.KeywordTaxonomy;
    if (!J || typeof J.extract !== 'function' || !jd) return '';
    let reqs = [];
    // The role's own part of the posting, not the employer's pitch: "AI"
    // led a treasury letter from ABBYY's company blurb (6 Dec 2026).
    let roleOnly = '';
    try { const E = global.AiApplyEngine; const rt = E && typeof E.roleText === 'function' ? E.roleText(jd) : ''; if (rt && rt.length > 200) roleOnly = rt; } catch (e) {}
    try { reqs = J.extract(String(jd)).requirements || []; } catch (e) { return ''; }
    const order = { responsibility: 0, required: 1, unknown: 2, preferred: 3 };
    const backed = (l) => { try { return TX && typeof TX.appearsIn === 'function' ? TX.appearsIn(cvText, l) : String(cvText).toLowerCase().includes(String(l).toLowerCase()); } catch (e) { return false; } };
    // The employer is never what its job centres on ("AI, workday and availability", Workday 6 Dec 2026).
    const base = (r) => r && r.label && r.section in order && r.label.length > 1 && !GENERIC.test(r.label) && !(co.length >= 3 && String(r.label).toLowerCase().split(/\s+/)[0] === co) && hardSkill(r.label) && backed(r.label)
      && !/\b(?:engineer|developer|architect|manager|analyst|consultant|scientist|designer|specialist)s?$/i.test(String(r.label).trim())
      && capsWritten(r.label, jd)
      // The posting has to write it: "the last control before cash leaves"
      // came back as Audit (ABBYY, 6 Dec 2026).
      && (String(r.label).toLowerCase().split(/[\s/]+/).filter((w) => w.length > 1).every((w) => new RegExp('(^|[^a-z0-9])' + w.slice(0, 4).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'i').test(String(jd)))
        // ...or its initials as a word: "ML" for Machine Learning.
        || (/\s/.test(String(r.label).trim()) && new RegExp('\\b' + String(r.label).trim().split(/\s+/).map((w) => w[0]).join('').toUpperCase() + '\\b').test(String(jd))));
    // "AI", "security", "reliability" from a company blurb only lead when the
    // title is about them, or when nothing else the posting asks for is shown.
    const blurb = (r) => (/^(?:reliability|security)$/i.test(r.label) && !new RegExp(r.label, 'i').test(String(title || '')))
      || (/^(?:ai|artificial intelligence|llms?)$/i.test(r.label) && !/\b(?:ai|ml|machine learning|llm|nlp|data scien|applied scien)/i.test(String(title || '')));
    let cands = reqs.filter((r) => base(r) && !blurb(r));
    // The fallback still has to be in the role's own text, never only in
    // the employer's pitch (ABBYY treasury: "AI" from the company blurb).
    if (!cands.length) cands = reqs.filter(base).filter((r) => !roleOnly || new RegExp('(^|[^a-z0-9])' + String(r.label).toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z0-9]|$)', 'i').test(roleOnly));
    const pick = cands
      .sort((a, b) => (order[a.section] - order[b.section]) || ((b.mentions || 0) - (a.mentions || 0)))
      .slice(0, 3).map((r) => lowerLabel(r.label)).map((l) => (l === 'LLM' ? 'LLMs' : l));
    if (!pick.length) return '';
    return pick.length > 1 ? pick.slice(0, -1).join(', ') + ' and ' + pick[pick.length - 1] : pick[0];
  }
  // "Incident Management Engineer (Spanish/English bilingual)" and
  // "Co-Founder / CEO (100 % remote) (m/f/d)": the asides are not the role.
  // A title as the posting's header writes it, minus what is not the role:
  // "Engineer , European Sovereign Cloud" (stray space), "| Dublin",
  // "- IRELAND", "(m/f/d)", "(12 Month Fixed Term Contract)".
  const TITLE_PLACE = new RegExp('\\s*[|–—-]\\s*(?:' + ['dublin', 'cork', 'galway', 'limerick', 'waterford', 'belfast', 'london',
    'ireland', 'uk', 'united kingdom', 'eu', 'remote', 'hybrid', 'on-?site', 'germany', 'berlin', 'munich',
    'france', 'paris', 'spain', 'madrid', 'barcelona', 'netherlands', 'amsterdam', 'poland', 'portugal', 'lisbon', 'usa', 'us',
    'new york', 'san francisco', 'canada', 'toronto', 'india', 'singapore', 'dubai', 'worldwide', 'global'].join('|') +
    ')(?:\\s*,\\s*[a-z ]+)?\\s*$', 'i');
  function cleanTitle(t) {
    let x = String(t || '').replace(/\s+,/g, ',').replace(/\s*\((?:[^()]*)\)/g, '');
    for (let i = 0; i < 3 && TITLE_PLACE.test(x); i += 1) x = x.replace(TITLE_PLACE, '');
    return x.replace(/\s*[-–|]\s*(?:remote|hybrid|on-?site|m\/f\/d|m\/w\/d|f\/m\/x)\b.*$/i, '').replace(/\s{2,}/g, ' ').replace(/[\s,;:-]+$/, '').trim();
  }
  function needsOf(letter, jd, title) {
    const m = /\basks for ([^.]+?),? and I have done (?:it|both)\./i.exec(letter || '');
    if (m) return m[1].trim();
    return '';
  }
  const LEAD_ROLE = /\b(?:lead|leader|manager|head|director|principal|staff|chief|vp|mentor)\b/i;
  const PEOPLE = /^(?:mentor|mentored|coach|coached|managed a team|hired|line[- ]managed|trained)\b|\bmentor(?:ed|ing)? (?:two|three|four|\d+) (?:junior|engineers)/i;
  // "Monitoring", "Automation": practices, not the names a letter lists.
  const PRACTICE = /^(?:scalability|reliability|performance|maintainability|software engineering|monitoring|automation|scripting|security|delivery|execution|communication|leadership|collaboration|testing|documentation|analytics|reporting|operations|management|ci\/cd practices|incident management|agile|scrum|kanban|lean|waterfall|agile\/scrum|agile methodology|agile software development|roadmaps?|audits?|governance|compliance|strategy|strategic planning|planning|technical debt|technical leadership|people management|team building|mentoring|stakeholder management)$/i;
  // PRE-SALES IS THE JOB, NOT A SIDE LINE (Appian Associate Solutions
  // Consultant, 8 Dec 2026): the letter penalised the pre-sales bids as
  // "sales" and led with ranking models and on-call, because the company
  // pitch said "AI". A solutions consultant, solutions or sales engineer
  // is proved by client-facing work: bids, presentations, requirements.
  const PRESALES_ROLE = /\b(?:solutions? (?:consultant|engineer|specialist)|sales engineer|pre-?sales|technical (?:consultant|account manager)|customer engineer|value engineer|forward deployed (?:engineer|solutions?))\b/i;
  const DOMAIN = [
    // Customer success, account management and onboarding are proved by work
    // with clients and stakeholders, not a ranking model (Intercom Customer
    // Success Manager, 17 Dec 2026: the letter led with Meta's PyTorch work).
    { label: 'client-facing', role: /\b(?:customer success|client success|account manag(?:er|ement)|customer experience|customer onboarding|onboarding (?:manager|specialist)|implementation (?:manager|consultant|specialist)|customer support|relationship manag(?:er|ement)|engagement manager)\b/i,
      proof: /\bclients?\b|\bcustomers?\b|stakeholder|onboard|adoption|pre-?sales|workshop|present(?:ed|ing)? (?:\w+ ){0,3}to\b/i },
    { label: 'pre-sales and client-facing solution', role: PRESALES_ROLE,
      proof: /pre-?sales|(?:led|won|wrote|on|five|\d+) (?:\w+ ){0,2}bids\b|\bclients?\b|\bcustomers?\b|present(?:ed|ing|s)?\s+(?:\w+\s+){0,3}(?:to\s+(?:clients?|customers?|executives?|ctos?|prospects?|buyers?)|solutions?|demos?|proposals?)|\bdemos?\b|workshop|stakeholder|requirements|prototyp|proof of concept|sales engineers|acceptance testing/i },
    // Treasury, finance and risk roles are proved by the finance work the
    // CV states (credit risk, exposure figures, regulatory submissions,
    // IFRS 9), not by an ads pipeline (ABBYY Sr. Manager, Treasury, 6 Dec).
    { label: 'credit risk and regulatory reporting', role: /\btreasur|\bfinanc|\baccount(?:ant|ing)\b|\bcontroller\b|\bfp&a\b|\bcredit\b|\brisk (?:analyst|manager|management)\b|\bpayments?\b|\bliquidity\b/i,
      proof: /credit risk|exposure|lending|loan|\bfinance\b|financial (?:risk|reporting|close|statements?|controls?)|regulatory|ifrs|anti-money|\baml\b|reconcil|ledger|\bcash\b|liquidity|payment|treasury|risk committee|submissions?/i },
    { role: /\bsecurity|infosec|soc\b|threat|vulnerab/i, proof: /on-?call|incident|security|vulnerab|access control|encryption|iso 27001|audit|threat|siem|segmentation|credential/i },
    { role: /\b(?:sre|reliability|platform|devops|infrastructure)\b/i, proof: /on-?call|incident|reliab|monitor|alert|kubernetes|terraform|deploy|ci\/cd/i },
    { role: /\bdata (?:engineer|platform)|analytics engineer/i, proof: /pipeline|spark|airflow|warehouse|sql|dbt|etl/i },
    { role: /\b(?:machine learning|ml|ai|nlp)\b|data scien|applied scien/i, proof: /model|pytorch|tensorflow|ranking|training|inference|llm|natural language|speech|nltk/i },
    { role: /product (?:manager|owner|lead)/i, proof: /roadmap|requirements|acceptance criteria|shipped|launch|clinician|customer|stakeholder/i },
    { role: /architect/i, proof: /architect|migration|microservices|eks|aws|client|ci\/cd|deployment/i },
    // A software or backend engineer proves it with services, APIs and the
    // code path, not on-call duty or an audit (McKesson, 6 Dec 2026).
    { role: /\b(?:software|backend|back[- ]end|full[- ]?stack|java|python|application) (?:engineer|developer)|\bdeveloper\b/i, // "Testing it across four years of loan data" is analysis, not code
    // (PTC, 6 Dec 2026): only tests of software count.
    proof: /backend|back-end|\bapis?\b|\brest\b|\bjava\b|python|c\+\+|microservices?|requests|latency|response times|github actions|ci\/cd|build pipeline|code review|(?:automated|unit|integration|end-to-end) test|test coverage|pytest|deploy|terraform|infrastructure as code|helm/i },
  ];
  /** Rebuilds the letter in AI Apply's format from the CV's own bullets. */
  function letter(oldLetter, ctx) {
    const x = ctx || {};
    const cv = parseCv(x.cv || '');
    const exp = cv.sections.find((s) => /EXPERIENCE|EMPLOYMENT/.test(s.title));
    const roles = exp ? blocks(exp.lines).map(roleOf).filter((r) => r.company && r.bullets.length) : [];
    // The CV's woven bullets ("Drove CI/CD by replacing...") read as plain
    // first person in the letter ("I replaced..."), never "I drove CI/CD".
    const UW = (typeof global !== 'undefined' && global.AiApplyEngine && global.AiApplyEngine.unweave) || null;
    if (!roles.length) return { text: oldLetter, rebuilt: false };
    const title = cleanTitle(x.jobTitle || cv.headline || '');
    // "Dear Appian Corporation team" reads "Dear Appian team" (8 Dec 2026).
    const company = (x.company || '').trim().replace(/[\s,]+(?:corporation|corp\.?|incorporated|inc\.?|limited|ltd\.?|llc|l\.l\.c\.|plc|gmbh|s\.a\.|ag|b\.v\.|co\.)$/i, '').trim();
    const jdWords = words(x.jobDescription);
    const freq = {}; jdWords.forEach((w) => { if (!STOP.has(w)) freq[w] = (freq[w] || 0) + 1; });
    const titleWords = new Set(words(title).filter((w) => !STOP.has(w)));
    // A solutions architect who sells beside a sales team is proved by bids
    // and client work, not a ranking model (Stripe, 25 Dec 2026).
    const preRole = PRESALES_ROLE.test(title) || (/solutions? architect/i.test(title) && (String(x.jobDescription || '').match(/pre-?sales|\bsales\b|customer-facing|\bpartners?\b|\bprospects?\b/gi) || []).length >= 4);
    const domTitle = title + (preRole ? ' pre-sales' : '');
    const salesRole = SALES.test(title) || preRole;
    // Two-word phrases of the posting ("incident response", "access control")
    // count most: one shared word ("detection") can be a different job.
    const bi = new Set();
    for (let n = 0; n < jdWords.length - 1; n++) if (!STOP.has(jdWords[n]) && !STOP.has(jdWords[n + 1])) bi.add(jdWords[n] + ' ' + jdWords[n + 1]);
    const NEED_ALIAS = { 'technical presentations': 'present', 'requirements analysis': 'requirements', 'customer workshops': 'workshop', prototypes: 'prototyp|proof of concept', 'software demos': 'demos?\\b', api: 'apis?|rest|endpoints?', apis: 'apis?|rest|endpoints?', 'ci/cd': 'ci\\/cd|github actions|argocd|jenkins|pipelines?', 'back end': 'back[- ]?end', backend: 'back[- ]?end' };
    // What the job centres on: the opener's needs, else the posting's most
    // frequent terms the CV also shows.
    const cvText = String(x.cv || '').toLowerCase();
    // The role's own keywords the CV proves, from AI Apply's engine, written
    // as the posting writes them ("platform engineering, CI/CD and developer
    // productivity", never "CI, automation and GitHub actions").
    const SOFTN = /^(?:mentoring|mentorship|leadership|technical leadership|technical direction|stakeholder management|communication|design reviews|collaboration)$/i;
    // A job title is not a skill: "it centres on software engineer, Java
    // and API" (McKesson, 6 Dec 2026).
    const ROLEN = /\b(?:engineer|developer|architect|manager|analyst|consultant|scientist|designer|specialist|lead|director)s?$/i;
    const MF = (typeof global !== 'undefined' && global.AiApplyEngine && global.AiApplyEngine.mustFirst) || ((t) => t);
    // The opener says "the work I have been doing in my recent roles", so a
    // need it names has to be in his jobs' bullets: Azure on the Skills row
    // and Kafka in a side project are not (Terzo, 19 Dec 2026).
    const jobText = roles.map((r) => r.bullets.join('\n')).join('\n').toLowerCase();
    // A need his bullets show in their own words: "AI ranking model ... PyTorch"
    // is machine learning work, "microservices on EKS" is Kubernetes.
    const WORK_ALIAS = { 'machine learning': 'machine learning|ml|ai|pytorch|tensorflow|models?|nlp', ai: 'ai|ml|machine learning|llms?|nlp|models?', 'ai and llms': 'ai|llms?', llms: 'llms?|language models?|nlp', llm: 'llms?|language models?|nlp', 'data pipelines': 'data pipelines?|pipelines?|etl|airflow|spark', kubernetes: 'kubernetes|eks|gke|aks|k8s|helm', 'ci/cd': 'ci/cd|github actions|jenkins|build pipelines?|pipeline checks|release pipelines?|deployment pipelines?', api: 'apis?|rest|graphql|endpoints?', apis: 'apis?|rest|graphql|endpoints?', security: 'security|secure|cisa|soc 2|iam' };
    const atWork = (k) => { const lk = String(k || '').trim().toLowerCase().replace(/^(back[- ]?end) (?:systems|services|platforms?)$/, '$1'); const a = WORK_ALIAS[lk] || NEED_ALIAS[lk]; return !!lk && new RegExp('(^|[^a-z0-9])(?:' + (a || lk.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')) + ')([^a-z0-9]|$)').test(jobText); };
    const engineNeeds = Array.isArray(x.needs) ? MF(x.needs, x.jobDescription || '').filter((k) => capsWritten(k, x.jobDescription || '') && !SOFTN.test(k) && !ROLEN.test(String(k).trim()) && !GENERIC.test(String(k).trim()) && !PRACTICE.test(String(k).trim()) && atWork(k)).slice(0, 3)
      // "API Design" mid-sentence is "API design" (AVEVA, 6 Dec 2026).
      .map((k) => (/^[A-Z]{2,}(?:\s+[A-Z][a-z]+)+$/.test(k) ? k.split(' ')[0] + ' ' + k.split(' ').slice(1).join(' ').toLowerCase() : k))
      .map((k) => /^[A-Z0-9]{2,}s?$/.test(k) || /^[A-Z]{2,}\s+[a-z]/.test(k) ? k : /[A-Z].*[A-Z]|[\/&.]|^[A-Z]{2,}/.test(k.replace(/^[A-Z]/, '')) || /^(?:GitHub|JavaScript|TypeScript|Node\.js|AWS|Kubernetes|Python|Java|Go|Rust|Ruby|Scala|Kotlin|Swift|React|Angular|Vue|Spring|Docker|Terraform|Azure|Linux|Kafka|Spark|Snowflake|PostgreSQL|MongoDB|Redis|Salesforce|Workday|SAP|Oracle|Excel|Tableau|Power BI)\b/.test(k) ? k : k.toLowerCase()) : [];
    const joinN = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    // "backend and API" reads "backend and APIs" (AVEVA, 6 Dec 2026).
    engineNeeds.forEach((k, n) => { if (k === 'API') engineNeeds[n] = 'APIs'; });
    // A bare "backend" reads as the ad's noun: "backend systems" (Terzo, 19 Dec 2026).
    engineNeeds.forEach((k, n) => { const m = /^(?:backend|back-end)$/i.test(k) && /\b(?:backend|back-end) (systems|services|platforms?)\b/i.exec(x.jobDescription || ''); if (m) engineNeeds[n] = k + ' ' + m[1].toLowerCase(); });
    let need = (engineNeeds.length >= 2 ? joinN(engineNeeds) : '') || jdNeeds(x.jobDescription, x.cv || '', x.jobTitle, company) || needsOf(oldLetter);
    // Whatever named them, the opener keeps only needs his jobs show ("AI
    // agents" came from the Skills row, Terzo 19 Dec 2026).
    {
      const parts = String(need || '').split(/\s*,\s*|\s+and\s+/).map((k) => k.trim()).filter(Boolean);
      const kept = parts.filter(atWork);
      if (kept.length !== parts.length) need = kept.length ? joinN(kept.map((k) => (k === 'API' ? 'APIs' : k))) : '';
      // "APIs and backend" too, not only a first or comma-led backend.
      const m = /(^|, | and )(backend|back-end)(?=,| and |$)/i.exec(need) && /\b(?:backend|back-end) (systems|services|platforms?)\b/i.exec(x.jobDescription || '');
      if (m) need = need.replace(/(^|, | and )(backend|back-end)(?=,| and |$)/i, (a, b, c) => b + c + ' ' + m[1].toLowerCase());
    }
    // A pre-sales role centres on pre-sales work the CV shows, named as the
    // posting names it; never the product's own pitch ("AI").
    if (preRole) {
      const jdL = String(x.jobDescription || '').toLowerCase();
      const ps = [['pre-sales', /pre-?sales/, /pre-?sales/], ['technical presentations', /presentation/, /present/], ['requirements analysis', /requirements/, /requirements/],
        ['customer workshops', /workshop/, /workshop/], ['prototypes', /prototyp|proof of concept|\bpocs?\b/, /prototyp|proof of concept/], ['software demos', /\bdemo/, /\bdemo/]]
        .filter(([, j, c]) => j.test(jdL) && c.test(cvText)).map((z) => z[0]).slice(0, 3);
      if (ps.length >= 2) need = joinN(ps);
    }
    // The needs the letter names in its opener are the ones its proof
    // must show (McKesson, 6 Dec 2026).
    const givenNeeds = String(need || '').split(/\s*,\s*|\s+and\s+/);
    const needTerms = givenNeeds.slice(0, 4).map((k) => String(k || '').trim().toLowerCase()).filter((k) => k.length > 1)
      .map((k) => { try { return new RegExp('\\b(?:' + (NEED_ALIAS[k] || k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')) + ')', 'i'); } catch (e) { return null; } }).filter(Boolean);
    let roleAd = String(x.jobDescription || '');
    try { const E = global.AiApplyEngine; const rt = E && typeof E.roleText === 'function' ? E.roleText(roleAd) : ''; if (rt && rt.length > 400) roleAd = rt; } catch (e) {}
    const testAd = (roleAd.match(/\bTDD\b|test[- ]driven|test automation|automated test\w*|unit test\w*|integration test\w*|testing/gi) || []).length >= 2 || /\bTDD\b|test[- ]driven/i.test(roleAd);
    const modelAd = /\b(?:AI|ML|LLMs?|NLP)\b|machine learning|deep learning|pytorch|tensorflow|ranking|recommend/i.test(title + ' ' + roleAd);
    // An ad for React work is answered with React work, and an ads company
    // with ads work (MongoDB Atlas Growth and The Trade Desk, 25 Dec 2026).
    const fraudAd = (String(x.jobDescription || '').match(/\bfraud|financial crime|fincrime|money.launder|\bAML\b/gi) || []).length >= 3;
    const sparkAd = (String(x.jobDescription || '').match(/\b(?:Py)?Spark\b/g) || []).length >= 2;
    const webAd = /\bReact\b|front-?end/i.test(roleAd);
    const adsAd = (String(x.jobDescription || '').match(/\badvertis\w*|\bad[- ]?tech\b|\bbidding\b|\bprogrammatic\b|\bimpressions?\b/gi) || []).length >= 2;
    const score = (b) => {
      let s = 0; const seen = new Set();
      const bw = words(b);
      bw.forEach((w) => { if (seen.has(w) || STOP.has(w)) return; seen.add(w); s += Math.min(freq[w] || 0, 3) + (titleWords.has(w) ? 6 : 0); });
      for (let n = 0; n < bw.length - 1; n++) if (bi.has(bw[n] + ' ' + bw[n + 1])) s += 6;
      // "sales engineers raised tickets" is who used the tool, not selling.
      if (!salesRole && SALES.test(String(b).replace(/\bsales engineers?\b/gi, 'users'))) s -= 25;
      // PROOF OF THE JOB, NOT OF MANAGING PEOPLE (4 Dec 2026, Virtu): the
      // letter led with "I mentor two junior engineers" for a security role
      // while the on-call and incident-response bullet sat unused.
      if (!LEAD_ROLE.test(title) && PEOPLE.test(b)) s -= 12;
      // The title says what the job is; the posting's company blurb ("AI",
      // "security") only decides when the title names no domain (Fin, 4 Dec).
      const mine = DOMAIN.filter((d) => d.role.test(domTitle)).concat(DOMAIN.some((d) => d.role.test(domTitle)) ? [] : DOMAIN.filter((d) => d.role.test(String(x.jobDescription || '').slice(0, 3000))));
      mine.forEach((d) => { if (d.proof.test(b)) s += 8; });
      // Proof of ANOTHER job (an ISO audit for a Java role, McKesson 6 Dec
      // 2026) goes behind, unless it also proves this one.
      if (mine.length && !mine.some((d) => d.proof.test(b)) && DOMAIN.some((d) => !mine.includes(d) && d.proof.test(b))) s -= 8;
      if (/\d/.test(b)) s += 2;
      // A hiring manager who asks for tests reads for tests; one who never
      // mentions models skips a ranking-model story (Experian and Octopus,
      // 25 Dec 2026).
      if (testAd && /test coverage|pytest|automated tests?|unit tests?|integration tests?/i.test(b)) s += 12;
      if (webAd && /\bReact\b/.test(b)) s += /\bReact\b/.test(roleAd) ? 24 : 14;
      if (fraudAd && /money.launder|\bfraud/i.test(b)) s += 24;
      if (sparkAd && /Spark/.test(b)) s += 22;
      if (adsAd && /\badvertiser|\bads (?:delivery|platform)|\bcampaign/i.test(b)) s += 14;
      if (!modelAd && !adsAd && /ranking model|PyTorch|TensorFlow|\bAI model/i.test(b)) s -= 14;
      // THE PROOF OF WHAT THE LETTER SAYS THE JOB CENTRES ON (McKesson,
      // 6 Dec 2026): "Java, API and CI/CD" was followed by on-call and an
      // ISO audit. A bullet that shows one of the named needs comes first.
      needTerms.forEach((t) => { if (t.test(b)) s += 10; });
      return s;
    };
    const mineAll = DOMAIN.filter((d) => d.role.test(domTitle)).concat(DOMAIN.some((d) => d.role.test(domTitle)) ? [] : DOMAIN.filter((d) => d.role.test(String(x.jobDescription || '').slice(0, 3000))));
    // A second earlier proof must prove THIS job (its domain or a need the
    // opener names), never just share words with the posting: PTC's letter
    // added Citi's IFRS 9 review to a software engineering job (6 Dec 2026).
    const proves = (b) => !mineAll.length || mineAll.some((d) => d.proof.test(b)) || needTerms.some((t) => t.test(b));
    const ranked = roles.map((r, idx) => ({ r, idx, bs: r.bullets.map((b) => ({ b, s: score(b) })).sort((a, b) => b.s - a.s) }));
    // THE ROLE CLOSEST TO THE JOB LEADS (Hiresume study, 17 Dec 2026): for
    // 2K's Sr. Data Analyst, Hiresume's letter opened with the Citi data
    // analyst work and its numbers, where Job Genie's always opened with the
    // current job. A past role leads when its title names the same job
    // ("Analyst") and its two best bullets fit the posting clearly better.
    const roleWords = (t) => words(t).filter((w) => !STOP.has(w) && !/^(?:senior|junior|lead|principal|staff|associate|head|chief|manager|engineer|engineering|developer|specialist|consultant|officer|director|data|team|scale|core)$/.test(w));
    const fitOf = (z) => z.bs.slice(0, 2).reduce((a, q) => a + Math.max(0, q.s), 0) + (roleWords(z.r.role).some((w) => titleWords.has(w)) ? 10 : 0);
    let leadAt = 0;
    const sameJob = (z) => roleWords(z.r.role).some((w) => titleWords.has(w));
    // Or a past role whose best work proves what the job is about, when the
    // current role's best work does not (client work for a CSM job).
    const provesTop = (z) => !!(z.bs[0] && mineAll.length && mineAll.some((d) => d.proof.test(z.bs[0].b)));
    const closer = (z) => sameJob(z) || (provesTop(z) && !provesTop(ranked[0]));
    if (!sameJob(ranked[0])) ranked.forEach((z, i) => { if (i && closer(z) && fitOf(z) > fitOf(ranked[leadAt]) * 1.2) leadAt = i; });
    const current = ranked[leadAt];
    const restRoles = ranked.filter((z, i) => i !== leadAt);
    const latest = ranked[0];
    const others = restRoles.slice().sort((a, b) => (b.bs[0] ? b.bs[0].s : 0) - (a.bs[0] ? a.bs[0].s : 0)).slice(0, 2);
    const at = company ? ' at ' + company : '';
    const greet = x.contactName ? 'Dear ' + String(x.contactName).trim().split(/\s+/)[0] + ',' : 'Dear ' + (company ? company + ' team' : 'Hiring Manager') + ',';
    const p1 = 'I am applying for the ' + (title || 'advertised') + ' role' + at + ' because ' +
      (need ? 'it centres on ' + need + ', the work I have been doing in my recent roles.' : 'it matches the work I do best.');
    const cb = current.bs.filter((z, n) => n === 0 || z.s >= 5).slice(0, 2).map((z) => sentence(z.b));
    const presentRole = /present|current/i.test(current.r.when || '');
    let p2 = (presentRole ? 'In my current role at ' : leadAt > 0 && current.r.role ? 'As ' + (/^[aeiou]/i.test(current.r.role) ? 'an ' : 'a ') + current.r.role + ' at ' : 'At ') + current.r.company + ', I ' + cb[0] + '.';
    if (cb[1]) p2 += ' I also ' + cb[1] + '.';
    // Earlier roles: the strongest bullet, then the next one that still
    // matches the posting (same employer reads "I also", another one "At X").
    const pool = [];
    restRoles.forEach((z) => z.bs.forEach((q) => pool.push({ company: z.r.company, b: q.b, s: q.s, now: leadAt > 0 && z === latest && /present|current/i.test(z.r.when || '') })));
    pool.sort((a, b) => b.s - a.s);
    let picks = pool.filter((q, n) => n === 0 || (q.s >= 6 && proves(q.b))).slice(0, 2);
    // When a past role leads, the job held today is still named: a letter
    // that never mentions it reads as if the candidate left (Intercom PM).
    const nowQ = pool.find((q) => q.now);
    if (nowQ && !picks.some((q) => q.now)) picks = [nowQ].concat(picks.filter((q) => q !== nowQ)).slice(0, 2);
    if (nowQ && picks.length < 2) { const more = pool.find((q) => q.now && q !== nowQ && q.s >= 5); if (more) picks.push(more); }
    const p3 = picks.map((q, n) => n === 0 ? (q.now ? 'In my current role at ' : 'Previously, at ') + q.company + ', I ' + sentence(q.b) + '.'
      : q.company === picks[0].company ? 'I also ' + sentence(q.b) + '.' : 'At ' + q.company + ', I ' + sentence(q.b) + '.').join(' ');
    // NO NEED THE CV SHOWS, BUT A PROOF THAT FITS (ABBYY treasury, 6 Dec
    // 2026): the opener names that work and where it was done, instead of
    // "it matches the work I do best", which a career change cannot claim.
    let opener = p1;
    // The proof named is the one the letter leads with when a past role
    // leads (Citi's credit risk work for ABBYY's treasury job).
    const proofQ = leadAt > 0 && current.bs[0] ? { b: current.bs[0].b, company: current.r.company } : picks[0];
    if (!need && proofQ) {
      const d = mineAll.find((z) => z.label && z.proof.test(proofQ.b));
      if (d) opener = 'I am applying for the ' + (title || 'advertised') + ' role' + at + ' because it builds on the ' + d.label + ' work I did at ' + proofQ.company + '.';
    }
    const skillSec = cv.sections.find((s) => /SKILL/.test(s.title));
    const skillList = skillSec ? skillSec.lines.filter((l) => !/^\s*(spoken\s+)?languages?\b|citizenship/i.test(l)).map((l) => l.replace(/^\s*[^:]{1,40}:\s*/, '')).join(',').split(/\s*,\s*/).map((s) => s.trim()).filter((s) => s && s.length < 30 && !/language|citizen/i.test(s)) : [];
    // The whole term has to be in the posting: "access control" was offered
    // to a treasury job because the posting said "control" (ABBYY, 6 Dec).
    let jdLow = String(x.jobDescription || '').toLowerCase();
    try { const E = global.AiApplyEngine; const rt = E && typeof E.roleText === 'function' ? E.roleText(x.jobDescription || '') : ''; if (rt && rt.length > 200) jdLow = rt.toLowerCase(); } catch (e) {}
    // "Go" is a language only where the ad writes it as one: "go above and
    // beyond" made the letter claim "hands-on experience in Go" (Fin, 24 Dec 2026).
    const inJd = (t) => {
      const w = String(t);
      if (w.length <= 3 && /^[A-Z]/.test(w)) {
        const raw = String(x.jobDescription || '');
        const re = new RegExp('(^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '(?![A-Za-z0-9+#])', 'g');
        let m; let ok = false;
        while ((m = re.exec(raw))) { const after = raw.slice(m.index + m[0].length, m.index + m[0].length + 12); if (!(w === 'Go' && /^[\s-]+(?:to|above|beyond|through|live|the extra|out)\b/i.test(after))) { ok = true; break; } }
        if (!ok) return false;
      }
      return new RegExp('(^|[^a-z0-9])' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z0-9]|$)').test(jdLow);
    };
    const topSkills = skillList.filter(hardSkill).filter((t) => !PRACTICE.test(t)).filter((s) => inJd(s)).slice(0, 3);
    // "Vulnerability Management" mid-sentence is a practice, not a name.
    // "Microservices" mid-sentence is a word, not a name; Java, Kubernetes stay.
    const NAMED = /^(?:Java|JavaScript|TypeScript|Python|Go|Rust|Ruby|Scala|Kotlin|Swift|React|Angular|Vue|Spring|Docker|Kubernetes|Terraform|Azure|Linux|Kafka|Spark|Snowflake|PostgreSQL|MongoDB|Redis|GraphQL|FastAPI|Jenkins|Helm|ArgoCD|PyTorch|TensorFlow|Airflow|Tableau|Excel|Salesforce|Node\.js)$/;
    // "backend and API" reads "backend and APIs" (AVEVA, 6 Dec 2026).
    const said0 = topSkills.map((t) => ((/\s/.test(t) && !/[A-Z]{2}/.test(t)) || (/^[A-Z][a-z]+$/.test(t) && !NAMED.test(t)) ? t.toLowerCase() : t))
      .map((t) => (t === 'API' ? 'APIs' : t)).filter((t, n, a) => a.indexOf(t) === n);
    // THE TOOLS THE POSTING NAMES, SHOWN AT WORK (Appian, 8 Dec 2026):
    // "With hands-on experience in Python and SQL, I can take on this work
    // from the start" claimed without showing. The line now names the
    // tools with a bullet not yet told that uses them; with none, it goes.
    const told = new Set(current.bs.filter((z, n) => n === 0 || z.s >= 5).slice(0, 2).map((z) => z.b).concat(picks.map((q) => q.b)));
    const usesTool = (b, t) => new RegExp('(^|[^a-z0-9])' + String(t).toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z0-9]|$)').test(String(b).toLowerCase());
    let p4 = '';
    {
      // A tool the letter already showed at work is nothing the role "also"
      // calls for ("The role also calls for Python" after the Meta paragraph's
      // Python backend services, Terzo 19 Dec 2026).
      const shown = Array.from(told).join('\n');
      const said = said0.filter((t) => !usesTool(shown, t));
      const spare = [];
      ranked.forEach((z) => z.bs.forEach((q) => { if (!told.has(q.b)) { const ts = said.filter((t) => usesTool(q.b, t)); if (ts.length) spare.push({ company: z.r.company, b: q.b, ts, s: q.s + ts.length * 4 }); } }));
      spare.sort((a, b) => b.s - a.s);
      const join = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
      // The bullet has to prove THIS job too: ranking models are no proof
      // for a pre-sales role, whatever language they were written in.
      const sp = spare.find((q) => proves(q.b));
      // Otherwise the strongest place the tools were used, its first clause,
      // so the employer comes with what was done there ("at Citi, I rebuilt
      // the credit risk reporting suite in SQL and Python for a £2.6bn
      // portfolio"), not a bare list of employers (Appian review, 8 Dec).
      // Model research is no example for a job that never asks for it.
      const mlJob = /machine learning|\bml\b|pytorch|tensorflow|deep learning|ranking|recommend/.test(jdLow);
      const sp2 = !sp && spare.find((q) => { const cl = q.b.split(/,\s+(?=[a-z])/)[0]; return cl.split(' ').length >= 7 && q.ts.every((t) => usesTool(cl, t)) && (mlJob || !/\b(?:ranking|recommend\w*|pytorch|tensorflow|neural|model training)\b/i.test(cl)); });
      if (sp) p4 = 'The role also calls for ' + join(sp.ts) + ': at ' + sp.company + ', I ' + sentence(sp.b) + '.';
      else if (sp2) p4 = 'The role also calls for ' + join(sp2.ts) + ': at ' + sp2.company + ', I ' + sentence(sp2.b.split(/,\s+(?=[a-z])/)[0]) + '.';
      else if (said.length) {
        // No such bullet: where the CV shows those tools used, said plainly.
        const where = []; ranked.forEach((z) => { if (z.r.bullets.some((b) => said.some((t) => usesTool(b, t))) && !where.includes(z.r.company)) where.push(z.r.company); });
        const used = said.filter((t) => ranked.some((z) => z.r.bullets.some((b) => usesTool(b, t))));
        if (used.length && where.length) p4 = 'The role also calls for ' + join(used) + (used.length > 1 ? (used.length > 2 ? ', all of which' : ', both of which') : ', which') + ' I have used at ' + join(where.slice(0, 3)) + '.';
      }
    }
    // AN AI JOB HEARS ABOUT HIS AI WORK (Terzo Agent Platform, 19 Dec 2026:
    // a letter for an AI agent platform never said AI). When the ad is about
    // AI and nothing told so far shows it, his strongest AI bullet is named.
    {
      const AI_RE = /\b(?:AI|ML|NLP|LLMs?|machine learning|natural language|generative|agents?|models?)\b/;
      const aiAd = (String(x.jobDescription || '').match(/\b(?:AI|LLMs?|machine learning|agents?|agentic)\b/g) || []).length >= 4;
      if (aiAd && !AI_RE.test([p2, p3, p4].join(' '))) {
        const ai = [];
        ranked.forEach((z) => z.bs.forEach((q) => { if (!told.has(q.b) && /\b(?:AI|ML|NLP|LLMs?|machine learning|natural language)\b/.test(q.b)) ai.push({ company: z.r.company, b: q.b, s: q.s }); }));
        ai.sort((a, b) => b.s - a.s);
        if (ai[0]) { told.add(ai[0].b); p4 = 'The role is built around AI: at ' + ai[0].company + ', I ' + sentence(ai[0].b) + '.' + (p4 ? ' ' + p4.replace(/^The role also calls for /, 'It also calls for ') : ''); }
      }
    }
    const right = /([^.]*\b(?:right to work|work authori[sz]|visa sponsorship|EU citizen)[^.]*\.)/i.exec(oldLetter || '');
    // AT LEAST 180 WORDS (17 Dec 2026: 15 letters ran 132-199 words). One
    // more piece of his own work that proves this job, from a role the
    // letter has not named yet when there is one, until it is long enough.
    let p5 = '';
    {
      const wc = (t) => String(t).split(/\s+/).filter(Boolean).length;
      const said0 = new Set(Array.from(told).concat(p4 ? [] : []));
      const usedAll = () => [opener, p2, p3, p4, p5].join(' ');
      const named = (c) => new RegExp('\\b' + String(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(usedAll());
      for (let k = 0; k < 2 && wc([greet, opener, p2, p3, p4, p5].join(" ")) < 168; k++) {
        const left = [];
        ranked.forEach((z) => z.bs.forEach((q) => { if (!said0.has(q.b) && !usedAll().includes(sentence(q.b).slice(0, 40))) left.push({ company: z.r.company, b: q.b, s: q.s + (named(z.r.company) ? 0 : 3) }); }));
        left.sort((a, b) => b.s - a.s);
        const q = left.find((z) => proves(z.b) && (salesRole || !SALES.test(z.b)) && (LEAD_ROLE.test(title) || !PEOPLE.test(z.b))) || left.find((z) => (salesRole || !SALES.test(z.b)));
        if (!q) break;
        said0.add(q.b);
        // "I also" only follows the same employer; otherwise the employer is named.
        const lastCo = (() => { const t = usedAll(); let best = -1, co = ''; ranked.forEach((z) => { const i = t.lastIndexOf(z.r.company); if (i > best) { best = i; co = z.r.company; } }); return co; })();
        p5 += (p5 ? ' ' : '') + (lastCo === q.company ? 'I also ' : 'At ' + q.company + ', I ') + sentence(q.b) + '.';
      }
    }
    const paras = [greet, opener, p2, p3, p4, p5].filter(Boolean);
    // The right to work and the close share one paragraph: two one-line
    // paragraphs in a row read choppy (Appian review, 8 Dec 2026).
    paras.push((right ? right[1].trim() + ' ' : '') + 'I would welcome the opportunity to discuss how I can contribute.');
    paras.push('Sincerely,\n' + (x.name || cv.name || 'Maxmilliam Okafor'));
    // The header the letter came with (name, contact, date) stays on top:
    // the PDF reads its name, phone and email from it.
    const lines0 = String(oldLetter || '').replace(/\r/g, '').split('\n');
    const d0 = lines0.findIndex((l) => /^\s*dear\b/i.test(l));
    // The date as the PDF prints it: "8 December 2026", not "December 8, 2026".
    const MONTHS_L = 'January|February|March|April|May|June|July|August|September|October|November|December';
    const head = d0 > 0 ? lines0.slice(0, d0).join('\n').replace(new RegExp('^(\\s*)(' + MONTHS_L + ')\\s+(\\d{1,2}),\\s*((?:19|20)\\d{2})\\s*$', 'm'), '$1$3 $2 $4').replace(/\s+$/, '') + '\n\n' : '';
    return { text: head + paras.filter(Boolean).join('\n\n'), rebuilt: true };
  }

  // ---- the CV text, tidied before the summary reads it (Appian, 8 Dec 2026) --
  // Each step keeps to what Max's own CV says: no fact, number or tool is
  // added that his base CV does not hold.
  const PAST_IRREG = { build: 'built', hold: 'held', lead: 'led', write: 'wrote', run: 'ran', drive: 'drove', set: 'set', cut: 'cut', grow: 'grew', make: 'made', take: 'took', give: 'gave', teach: 'taught', bring: 'brought', keep: 'kept', win: 'won', spend: 'spent', send: 'sent', speak: 'spoke', begin: 'began', meet: 'met', oversee: 'oversaw', ship: 'shipped', plan: 'planned', put: 'put', sit: 'sat', lend: 'lent', find: 'found', stand: 'stood', understand: 'understood', sell: 'sold', tell: 'told', think: 'thought', buy: 'bought', fight: 'fought', seek: 'sought', show: 'showed' };
  const BULLET_VERBS = new Set(('author build own deliver hold lead write run design develop manage maintain drive partner support create mentor coordinate collaborate work implement define architect analyse analyze automate operate oversee review ship plan test deploy monitor migrate optimise optimize improve reduce increase present prepare produce provide train teach research prototype translate contribute engineer establish facilitate guide handle launch model scale serve set use advise assess audit coach configure consult conduct curate debug document evaluate execute extend forecast gather integrate investigate lead liaise negotiate onboard organise organize own pilot prioritise prioritize publish recruit refactor report resolve run scope secure simplify spearhead standardise standardize streamline supervise sustain tune upgrade validate win oversee champion craft cut grow make keep bring').split(' '));
  function pastOf(v) {
    const lw = v.toLowerCase();
    let p = PAST_IRREG[lw];
    if (!p) p = /e$/.test(lw) ? lw + 'd' : /[^aeiou]y$/.test(lw) ? lw.slice(0, -1) + 'ied' : lw + 'ed';
    return /^[A-Z]/.test(v) ? p.charAt(0).toUpperCase() + p.slice(1) : p;
  }
  // "Builds" and "Build" are a present verb the bullet starts with; "Built",
  // "Rewrote", "Led" a past one.
  const presentVerb = (w) => { const lw = String(w || '').toLowerCase(); return BULLET_VERBS.has(lw) ? lw : (/s$/.test(lw) && BULLET_VERBS.has(lw.replace(/e?s$/, ''))) ? lw.replace(/e?s$/, '') : (/s$/.test(lw) && BULLET_VERBS.has(lw.slice(0, -1))) ? lw.slice(0, -1) : ''; };
  const PAST_WORDS = new Set(Object.values(PAST_IRREG).concat(['led', 'wrote', 'built', 'ran', 'drove', 'held', 'grew', 'won', 'took', 'made', 'gave', 'taught', 'brought', 'kept', 'oversaw', 'sold', 'found']));
  const pastVerb = (w) => { const lw = String(w || '').toLowerCase(); return PAST_WORDS.has(lw) || (/ed$/.test(lw) && lw.length > 4) || Array.from(PAST_WORDS).some((p) => p.length > 2 && lw.length > p.length && lw.endsWith(p) && /^(?:re|co|over|under|out|up|mis|pre)-?$/.test(lw.slice(0, lw.length - p.length))); };
  function toPast(b) {
    // "Build and own X" -> "Built and owned X".
    const cap = (p, like) => /^[A-Z]/.test(like) ? p.charAt(0).toUpperCase() + p.slice(1) : p;
    const two = /^([A-Za-z]+)(\s+(?:and|&)\s+)([A-Za-z]+)\b/.exec(b);
    if (two && presentVerb(two[1]) && presentVerb(two[3])) return cap(pastOf(presentVerb(two[1])), two[1]) + two[2] + pastOf(presentVerb(two[3])) + b.slice(two[0].length);
    const one = /^([A-Za-z]+)\b/.exec(b);
    if (one && presentVerb(one[1])) return laterPast(cap(pastOf(presentVerb(one[1])), one[1]) + b.slice(one[0].length));
    return b;
  }
  // "Mentored two engineers ..., and author the design documents" -> "and
  // authored": one tense per bullet (11 Dec 2026).
  function laterPast(b) {
    return b.replace(/(,\s*and\s+)([a-z]+)(?=\s+(?:the|a|an|all|its|their|our|every|two|three|four|five|six|\d))/g, (m, pre, w) => (BULLET_VERBS.has(w) ? pre + pastOf(w) : m));
  }
  // "Built and owned X" -> "Build and own X": the duties Max still does.
  const PRESENT_IRREG = Object.keys(PAST_IRREG).reduce((m, k) => { m[PAST_IRREG[k]] = k; return m; }, {});
  const ONGOING = new Set(['own', 'hold', 'maintain', 'manage', 'oversee', 'run', 'serve']);
  function presentOf(w) {
    const lw = String(w).toLowerCase();
    let p = PRESENT_IRREG[lw] || (BULLET_VERBS.has(lw) ? lw : '');
    if (!p && /ied$/.test(lw)) p = lw.slice(0, -3) + 'y';
    if (!p && /ed$/.test(lw)) { const a = lw.slice(0, -2), b = lw.slice(0, -1); p = BULLET_VERBS.has(b) ? b : BULLET_VERBS.has(a) ? a : BULLET_VERBS.has(a.slice(0, -1)) && /(.)\1$/.test(a) ? a.slice(0, -1) : ''; }
    return p ? (/^[A-Z]/.test(w) ? p.charAt(0).toUpperCase() + p.slice(1) : p) : '';
  }
  function ongoingPresent(b) {
    const two = /^([A-Za-z]+)(\s+(?:and|&)\s+)([A-Za-z]+)\b/.exec(b);
    const one = /^([A-Za-z]+)\b/.exec(b);
    const firsts = two && presentOf(two[1]) && presentOf(two[3]) ? [two[1], two[3]] : one ? [one[1]] : [];
    if (!firsts.length || !firsts.some((w) => ONGOING.has(presentOf(w).toLowerCase()))) return b;
    // A later finished act in the same sentence ("..., wrote the runbook,
    // and led the review") keeps the whole bullet in the past.
    const rest = b.slice((two && firsts.length === 2 ? two[0] : one[0]).length);
    const later = (rest.match(/,\s*(?:and\s+)?([a-z]+)\b/g) || []).map((z) => z.replace(/^,\s*(?:and\s+)?/, ''));
    if (later.some((w) => pastVerb(w) && presentOf(w) && presentOf(w) !== w)) return b;
    if (firsts.length === 2) return presentOf(two[1]) + two[2] + presentOf(two[3]).toLowerCase() + rest;
    return presentOf(one[1]) + rest;
  }
  // A generic tail adds nothing a reader can check ("Trained analysts in SQL
  // and Power BI, enhancing team capabilities and efficiency").
  const FILLER_TAIL = /,\s*(?:thereby\s+|while\s+)?(?:enhancing|improving|boosting|increasing|ensuring|driving|fostering|streamlining|strengthening|supporting|promoting)\s+(?:the\s+)?(?:overall\s+|team(?:'s)?\s+|operational\s+|organi[sz]ational\s+|business\s+)?(?:capabilit\w*|efficien\w*|productivity|collaboration|performance|effectiveness|quality|skills|knowledge|growth|success|outcomes)(?:\s+(?:and|&)\s+(?:capabilit\w*|efficien\w*|productivity|collaboration|performance|effectiveness|quality|skills|knowledge|growth|success|outcomes))*\s*\.?\s*$/i;
  const JUNIOR_TITLE = /^\s*(?:associate|junior|jr\.?|graduate|grad|entry[- ]level|trainee|intern|apprentice)\s+/i;

  // Bullets of a CV as plain units, wrapped lines joined (a base CV read
  // from a PDF carries one bullet over two or three lines).
  function cvUnits(text) {
    const out = []; let cur = '';
    String(text || '').replace(/\r/g, '').split('\n').forEach((raw) => {
      const l = raw.trim();
      const m = BULLET.exec(raw);
      if (!l || HEAD.test(l)) { if (cur) out.push(cur); cur = ''; return; }
      if (m) { if (cur) out.push(cur); cur = m[1].trim(); return; }
      if (cur && !/[.!?]$/.test(cur) && /^[a-z0-9(]/.test(l)) { cur += ' ' + l; return; }
      if (cur) out.push(cur);
      cur = l;
    });
    if (cur) out.push(cur);
    return out.map((u) => u.replace(/\s+/g, ' ').trim()).filter((u) => u.split(' ').length >= 6);
  }
  const TIDY_STOP = new Set(['with', 'from', 'that', 'this', 'into', 'across', 'their', 'which', 'were', 'have', 'over', 'than', 'they', 'them', 'more', 'most', 'each', 'every', 'team', 'teams']);
  const stems = (t) => new Set((String(t).toLowerCase().match(/[a-z][a-z0-9+#]{3,}/g) || []).filter((w) => !TIDY_STOP.has(w)).map((w) => w.slice(0, 5)));

  // WHAT AI APPLY ALWAYS CARRIES OVER (Max, 11 Dec 2026): every CV that won
  // him an interview kept his Certificates, Languages and Technical Projects
  // word for word from his base CV, whatever the job. A tailored text that
  // dropped one gets it back from the base CV; nothing is made up.
  // Every role of the base CV stays, with its own title and dates (11 Dec
  // 2026): the server's Ketch CV dropped "Junior Analyst · Citi 08/2017 –
  // 04/2019" and relabelled the Data Analyst job "(Internship)". Two Citi
  // entries with their own titles and dates are what parsers read as a
  // promotion; one merged entry would claim the later title for both.
  const RMON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const RMONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function startKey(t) {
    const m = /\b(\d{1,2})\/((?:19|20)\d{2})\b|\b([A-Za-z]{3,9})\.?\s+((?:19|20)\d{2})\b/.exec(String(t || ''));
    if (!m) return '';
    if (m[1]) return (+m[1]) + '/' + m[2];
    const k = RMON.indexOf(m[3].slice(0, 3).toLowerCase());
    return k < 0 ? '' : (k + 1) + '/' + m[4];
  }
  function wordRange(t) {
    return String(t).replace(/\b(\d{1,2})\/((?:19|20)\d{2})\b/g, (x, mo, y) => (RMONF[+mo - 1] || mo) + ' ' + y).replace(/\s*[–—-]\s*/, ' - ');
  }
  function keepRoles(cvText, baseCv) {
    const bl = String(baseCv || '').replace(/\r/g, '').split('\n');
    let ol = String(cvText || '').replace(/\r/g, '').split('\n');
    const isDate = (t) => /(?:19|20)\d{2}/.test(t) && t.length < 60 && !BULLET.test(t) && /^(?:\d{1,2}\/|[A-Za-z]{3,9}\.?\s+(?:19|20))/.test(t);
    // Base roles: "Title · Company" then a date line, then bullets.
    const roles = []; let sec = '', cur = null;
    for (let i = 0; i < bl.length; i++) {
      const t = bl[i].trim();
      if (HEAD.test(t)) { sec = t; cur = null; continue; }
      if (!/EXPERIENCE|EMPLOYMENT/.test(sec) || !t) continue;
      const m = /^(.+?)\s+[·|]\s+(.+)$/.exec(t);
      if (m && i + 1 < bl.length && isDate(bl[i + 1].trim())) { cur = { title: m[1].trim(), company: m[2].trim(), dates: bl[i + 1].trim(), key: startKey(bl[i + 1]), bullets: [] }; roles.push(cur); i++; continue; }
      if (!cur) continue;
      const b = BULLET.exec(bl[i]);
      if (b) cur.bullets.push(b[1].trim()); else if (cur.bullets.length) cur.bullets[cur.bullets.length - 1] += ' ' + t;
    }
    if (roles.length < 2) return String(cvText || '');
    // Roles already in the tailored CV, by start month.
    const seen = []; sec = '';
    for (let i = 0; i < ol.length; i++) {
      const t = ol[i].trim();
      if (HEAD.test(t)) { sec = t; continue; }
      if (/EXPERIENCE|EMPLOYMENT/.test(sec) && isDate(t)) seen.push({ i, key: startKey(t) });
    }
    if (!seen.length) return String(cvText || '');
    // A title the server changed in a way the CV never says (Internship).
    seen.forEach((r) => {
      const b = roles.find((x) => x.key === r.key);
      const ti = r.i - 1;
      if (!b || ti < 0) return;
      const t = ol[ti].trim();
      if (/\bintern(?:ship)?\b/i.test(t) && !/\bintern/i.test(b.title)) ol[ti] = ol[ti].replace(t, b.title);
    });
    const keys = new Set(seen.map((r) => r.key));
    const missing = roles.filter((r) => r.key && !keys.has(r.key));
    if (!missing.length) return ol.join('\n');
    const tabbed = ol.some((l) => /\t/.test(l));
    missing.forEach((r) => {
      // Insert before the first listed role that started earlier, else at
      // the end of the experience section.
      let at = -1, s2 = '', end = -1;
      const [rm, ry] = r.key.split('/').map(Number);
      for (let i = 0; i < ol.length; i++) {
        const t = ol[i].trim();
        if (HEAD.test(t)) { if (/EXPERIENCE|EMPLOYMENT/.test(s2) && end < 0) end = i; s2 = t; continue; }
        if (!/EXPERIENCE|EMPLOYMENT/.test(s2) || !isDate(t) || at >= 0) continue;
        const k = startKey(t).split('/').map(Number);
        if (k[1] * 12 + k[0] < ry * 12 + rm) { at = i - 1; if (tabbed && at > 0 && /\t/.test(ol[at - 1])) at--; }
      }
      if (at < 0) { at = end < 0 ? ol.length : end; while (at > 0 && !ol[at - 1].trim()) at--; }
      const loc = tabbed ? (ol.find((l) => new RegExp('^' + r.company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\t').test(l.trim() ? l : '')) || '') : '';
      const block = (tabbed ? [loc || r.company] : []).concat(tabbed ? [r.title] : [r.title + ' · ' + r.company], [tabbed ? wordRange(r.dates) : r.dates], r.bullets.map((b) => '- ' + b));
      const pre = at > 0 && ol[at - 1].trim() ? [''] : [];
      ol.splice(at, 0, ...pre, ...block, '');
    });
    return ol.join('\n').replace(/\n{3,}/g, '\n\n');
  }
  // Wording the server's keyword pass breaks (11 Dec 2026 final read): "an
  // LLM" expanded to "an large language models".
  function aaGrammar(t) {
    return String(t || '')
      .replace(/\b([Aa])n (large language models?)\b(?=\s+that\s+\w+s\b)/g, (m, a, w) => a + ' ' + w.replace(/s$/, ''))
      .replace(/\b([Aa])n (large language models?)\b/g, '$1 $2')
      .replace(/\b([Aa]) (LLM|AI|API|SQL|AWS)\b/g, '$1n $2');
  }
  // UK English (Max, 11 Dec 2026): a recruiter in Ireland or the UK reads
  // "Prioritizing" or "optimize" as a red flag. Words only, never a URL, an
  // email, or a product name such as Optimizely.
  const UK_KEEP = /^(?:size[sd]?|sizing|resize[sd]?|resizing|downsize[sd]?|downsizing|prize[sd]?|seize[sd]?|seizing|capsize[sd]?)$/i;
  const UK_WORDS = { color: 'colour', colors: 'colours', behavior: 'behaviour', behaviors: 'behaviours', behavioral: 'behavioural', favor: 'favour', favorite: 'favourite', honor: 'honour', labor: 'labour', neighbor: 'neighbour', flavor: 'flavour', humor: 'humour', center: 'centre', centers: 'centres', centered: 'centred', centric: 'centric', fiber: 'fibre', theater: 'theatre', modeling: 'modelling', modeled: 'modelled', labeled: 'labelled', labeling: 'labelling', traveled: 'travelled', traveling: 'travelling', canceled: 'cancelled', canceling: 'cancelling', leveled: 'levelled', signaled: 'signalled', fueled: 'fuelled', channeled: 'channelled', totaled: 'totalled', enrollment: 'enrolment', fulfill: 'fulfil', fulfillment: 'fulfilment', defense: 'defence', offense: 'offence', gray: 'grey', judgement: 'judgement', aging: 'ageing', artifact: 'artefact', artifacts: 'artefacts', cozy: 'cosy', mold: 'mould', plow: 'plough', skeptical: 'sceptical' };
  function ukSpell(t) {
    const fix = (w) => {
      if (/^[A-Z][a-z]+[A-Z]/.test(w) || /^[A-Z]{2,}$/.test(w) || UK_KEEP.test(w)) return w;
      const lw = w.toLowerCase();
      let u = UK_WORDS[lw];
      if (!u) {
        const m = /^(\w{2,}?)(i)z(e|es|ed|ing|ation|ations|ational|er|ers)$/.exec(lw) || /^(\w{2,}?)(y)z(e|es|ed|ing|er|ers)$/.exec(lw);
        if (m) u = m[1] + m[2] + 's' + m[3];
      }
      if (!u || u === lw) return w;
      return w === w.toUpperCase() && w.length > 1 ? u.toUpperCase() : /^[A-Z]/.test(w) ? u[0].toUpperCase() + u.slice(1) : u;
    };
    // The ad's own skill words (Max's Jobscan exception, 17 Dec 2026) keep the
    // ad's spelling: "Organizational skills", "Statistical modeling".
    if (/\n\s*(?:methods|professional skills|soft skills)[^:\n]{0,40}:/i.test('\n' + String(t || ''))) {
      return String(t || '').split('\n').map((l) => (/^\s*(?:methods|professional skills|soft skills)[^:]{0,40}:/i.test(l) ? l : ukSpell(l))).join('\n');
    }
    return String(t || '').split(/(\s+)/).map((tok) => (/[@\/\\]|\.(?:com|io|co|org|net|ie|uk)\b|https?:/i.test(tok) ? tok : tok.replace(/[A-Za-z]+/g, fix))).join('');
  }
  // "9+ years of experience in Kubernetes and APIs, at Meta, ..." claims nine
  // years of Kubernetes; the years are at the employers, the tools are what
  // the work used (11 Dec 2026).
  function aaYears(t) {
    return String(t || '').replace(/(\d+\+? years of experience) (?:in|with) ([^.,]+?),? at ([^.]+?)\./, (m, yrs, tools, cos) => (/\b(?:and|,)\b|^\S+$/.test(tools) && !/\b(?:years?|roles?)\b/i.test(tools) ? yrs + ' at ' + cos + ', working with ' + tools + '.' : m));
  }
  function keepSections(cvText, baseCv) {
    const base = String(baseCv || '');
    let out = ukSpell(aaYears(aaGrammar(cvText)));
    if (base.length < 200 || !out) return out;
    out = keepRoles(out, base);
    const bl = base.replace(/\r/g, '').split('\n');
    const has = (re) => out.split('\n').some((l) => HEAD.test(l.trim()) && re.test(l.trim()));
    const spokenInSkills = /^\s*(?:spoken\s+)?languages?\s*:\s*(.+)$/im.exec(out);
    const want = [[/CERTIF|LICEN[CS]E/, true], [/^(?:SPOKEN\s+)?LANGUAGES?$/, !(spokenInSkills && spokenInSkills[1].split(/\s*,\s*/).every((x) => SPOKEN.test(x.trim())))], [/PROJECT/, true]];
    want.forEach(([re, ok]) => {
      if (!ok || has(re)) return;
      const i = bl.findIndex((l) => HEAD.test(l.trim()) && re.test(l.trim()));
      if (i < 0) return;
      let j = i + 1; while (j < bl.length && !HEAD.test(bl[j].trim())) j++;
      const body = bl.slice(i + 1, j);
      if (!body.some((l) => l.trim())) return;
      out = out.replace(/\s+$/, '') + '\n\n' + bl[i].trim() + '\n' + body.join('\n').replace(/\s+$/, '') + '\n';
    });
    return out;
  }
  function tidyCv(cvText, ctx) {
    const x = ctx || {};
    const base = String(x.baseCv || '');
    const lines = String(cvText || '').replace(/\r/g, '').split('\n');
    const baseUnits = base.length > 200 ? cvUnits(base) : [];
    const baseLow = base.toLowerCase();
    let sec = '';
    // Roles: each date line opens one; bullets after it belong to it.
    const roleBullets = []; let role = null;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (HEAD.test(t)) { sec = t; role = null; continue; }
      const m = BULLET.exec(lines[i]);
      if (/EXPERIENCE|EMPLOYMENT/.test(sec)) {
        if (!m && /(?:19|20)\d{2}/.test(t) && /(?:19|20)\d{2}|present|current/i.test(t) && t.length < 80) { role = { current: /present|current/i.test(t), idx: [], title: (i > 0 && lines[i - 1].trim() && !BULLET.test(lines[i - 1]) && !/\t/.test(lines[i - 1]) && !HEAD.test(lines[i - 1].trim())) ? i - 1 : -1, months: spanMonths(t, x.now) }; roleBullets.push(role); continue; }
        if (m && role) role.idx.push(i);
      }
      if (!m) continue;
      let b = m[1].trim();
      const lead = lines[i].slice(0, lines[i].indexOf(m[1]));
      if (FILLER_TAIL.test(b)) b = b.replace(FILLER_TAIL, '.');
      // 1. Max's own numbers back, when the posting's rewrite lost them:
      // "Trained analysts in SQL and Power BI, enhancing team capabilities"
      // was "Trained 24 analysts across the London and Belfast offices in
      // SQL and Power BI, reducing turnaround on routine data requests to
      // same day" in his CV.
      if (baseUnits.length && !/\d/.test(b) && /EXPERIENCE|EMPLOYMENT|PROJECT/.test(sec)) {
        const mine = stems(b);
        let best = null, bestScore = 0;
        baseUnits.forEach((u) => {
          if (!/\d/.test(u)) return;
          const theirs = stems(u); let shared = 0; mine.forEach((w) => { if (theirs.has(w)) shared++; });
          const sc = mine.size ? shared / mine.size : 0;
          if (sc > bestScore) { bestScore = sc; best = u; }
        });
        if (best && bestScore >= 0.6 && b.split(' ')[0].toLowerCase().slice(0, 4) === best.split(' ')[0].toLowerCase().slice(0, 4)) b = best.replace(/\s*\.?$/, '.');
      }
      // 2. No filler tail.
      if (FILLER_TAIL.test(b)) b = b.replace(FILLER_TAIL, '.');
      lines[i] = lead + b;
    }
    // 3. One tense per role. A past role reads in the past; a current role
    // whose bullets mix "Build" and "Rebuilt" reads in the past throughout.
    roleBullets.forEach((r) => {
      const firsts = r.idx.map((i) => (BULLET.exec(lines[i])[1].match(/^[A-Za-z]+/) || [''])[0]);
      const anyPast = firsts.some(pastVerb), anyPresent = firsts.some((w) => presentVerb(w));
      if (anyPresent && !(r.current && !anyPast)) r.idx.forEach((i) => { const m = BULLET.exec(lines[i]); const lead = lines[i].slice(0, lines[i].indexOf(m[1])); lines[i] = lead + toPast(m[1].trim()); });
      // The current role: what Max still does reads in the present ("Build
      // and own the ads backend", "Hold primary on-call"), what he finished
      // in the past (Appian review, 8 Dec 2026).
      if (r.current) r.idx.forEach((i) => { const m = BULLET.exec(lines[i]); const lead = lines[i].slice(0, lines[i].indexOf(m[1])); lines[i] = lead + ongoingPresent(m[1].trim()); });
      // A short role his own bullet calls a contract says so on the title,
      // so five months reads as planned, not as a short stay.
      if (!r.current && r.title >= 0 && r.idx.some((i) => /\bcontract\b/i.test(lines[i])) && !/contract/i.test(lines[r.title]) && r.months > 0 && r.months <= 9) lines[r.title] = lines[r.title].replace(/\s*$/, ' (Contract)');
    });
    // 4. Projects: the tools Max listed for each one. A tool his CV names
    // nowhere ("REST API documentation (OpenAPI/Swagger)" on LedgerLens)
    // brings back his own line for that project.
    if (base.length > 200) {
      const baseLines = base.replace(/\r/g, '').split('\n').map((l) => l.trim());
      let inProj = false, title = '';
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        if (HEAD.test(t) && !/PROJECT/.test(t)) { inProj = false; continue; }
        if (/^PROJECTS?$/.test(t)) { inProj = true; title = ''; continue; }
        if (!inProj) continue;
        if (!t) { title = ''; continue; }
        if (BULLET.test(lines[i]) || /^(?:live demo|demo|code|link|repo)\b/i.test(t)) continue;
        if (!title) { title = t; continue; }
        if (!/,/.test(t)) continue;
        const bi = baseLines.findIndex((l) => l.toLowerCase() === title.toLowerCase());
        const own = bi >= 0 ? baseLines[bi + 1] : '';
        if (!own || !/,/.test(own) || BULLET.test(own)) continue;
        const items = t.split(/\s*,\s*/);
        const unknown = items.filter((it) => { const k = it.replace(/\s*\(.*$/, '').trim().toLowerCase(); return k && baseLow.indexOf(k) < 0; });
        if (unknown.length) lines[i] = own;
      }
    }
    // 5. The headline: "Associate Solutions Consultant" sits oddly over 9+
    // years; the level word goes, the role stays.
    {
      const cv = parseCv(lines.join('\n'));
      const exp = cv.sections.find((q) => /EXPERIENCE|EMPLOYMENT/.test(q.title));
      const yrs = exp ? careerYears(exp.lines.join(' '), x.now) : 0;
      if (cv.headline && yrs >= 5 && JUNIOR_TITLE.test(cv.headline)) {
        const hi = lines.findIndex((l) => l.trim() === cv.headline.trim());
        if (hi >= 0) lines[hi] = lines[hi].replace(JUNIOR_TITLE, (m0) => m0.replace(/\S+\s+$/, '')).replace(/^(\s*)([a-z])/, (m0, s, c) => s + c.toUpperCase());
      }
    }
    // 6. Skills as the PDF draws them: no "Tools & technologies continued"
    // lines in the text either.
    {
      const si = lines.findIndex((l) => /^(?:TECHNICAL\s+)?SKILLS(?:\s+&\s+\w+)?$/.test(l.trim()));
      if (si >= 0) {
        let end = si + 1; while (end < lines.length && !HEAD.test(lines[end].trim())) end++;
        const body = lines.slice(si + 1, end);
        const groups = []; const rest = [];
        body.forEach((l) => { const m = /^\s*([A-Z][\w &/+().-]{1,40}):\s*(.+)$/.exec(l); if (m) groups.push([m[1].trim(), m[2].trim()]); else if (l.trim()) rest.push(l); });
        if (groups.some((g) => /\bcontinued$/i.test(g[0]))) {
          regroupSkills(groups, lines.join('\n'));
          const keepLang = groups.filter((g) => /^languages?$/i.test(g[0]));
          const out = groups.filter((g) => !keepLang.includes(g)).concat(keepLang).map((g) => g[0] + ': ' + g[1]);
          lines.splice(si + 1, end - si - 1, ...out.concat(rest), '');
        }
      }
    }
    return keepSections(lines.join('\n'), base).replace(/\n{3,}/g, '\n\n');
  }
  // Months a date line covers ("August 2022 - December 2022" is 5).
  function spanMonths(t, now) {
    const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    const ds = []; const re = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+((?:19|20)\d{2})\b/gi; let m;
    while ((m = re.exec(t))) ds.push(+m[2] * 12 + MON.indexOf(m[1].toLowerCase()));
    if (/present|current/i.test(t)) { const d = now ? new Date(now) : new Date(); ds.push(d.getFullYear() * 12 + d.getMonth()); }
    return ds.length >= 2 ? ds[ds.length - 1] - ds[0] + 1 : 0;
  }
  // Years since the first start date the experience shows.
  function careerYears(text, now) {
    const all = String(text).match(/\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}\b/gi) || [];
    const MO = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    let first = null;
    all.forEach((d) => { const y = +(/(?:19|20)\d{2}/.exec(d)[0]); const mm = /^(\d{1,2})\//.exec(d); const mn = /^([a-z]{3})/i.exec(d); const mo = mm ? +mm[1] : mn ? (MO[mn[1].toLowerCase()] || 1) : 1; const v = y + (mo - 1) / 12; if (first === null || v < first) first = v; });
    const dd = now || new Date();
    return first === null ? 0 : Math.max(0, Math.floor(dd.getFullYear() + dd.getMonth() / 12 - first));
  }

  // ---- the summary, AI Apply's way: who, how long, where, then the proof ----
  function yearsOf(roles, now) {
    let first = null;
    roles.forEach((r) => { const m = /(\d{2})\/((?:19|20)\d{2})/.exec(r.when || '') || /((?:19|20)\d{2})/.exec(r.when || ''); if (!m) return; const y = m[2] ? +m[2] + (+m[1] - 1) / 12 : +m[1]; if (first === null || y < first) first = y; });
    if (first === null) return 0;
    const d = now || new Date();
    return Math.floor(d.getFullYear() + d.getMonth() / 12 - first);
  }
  function summary(cvText, ctx) {
    const x = ctx || {};
    const raw0 = cvText;
    try { cvText = tidyCv(cvText, x); } catch (e) { cvText = raw0; }
    const tidied = cvText !== raw0;
    const cv = parseCv(cvText);
    const sec = cv.sections.find((q) => /SUMMARY|PROFILE/.test(q.title));
    const exp = cv.sections.find((q) => /EXPERIENCE|EMPLOYMENT/.test(q.title));
    if (!sec || !exp) return { text: cvText, changed: tidied };
    const roles = blocks(exp.lines).map(roleOf).filter((r) => r.company);
    const old = sec.lines.join(' ').replace(/\s+/g, ' ').trim();
    const sentences = old.match(/[^.!?]+(?:\.(?=\s|$)|[!?])+/g) || [old];
    const lead = /^(.+?)\s+working across\s+(.+?)\.?$/i.exec((sentences[0] || '').trim());
    let years = yearsOf(roles, x.now);
    // Every start date the experience shows counts, whatever block it sits
    // in (Appian CV, 8 Dec 2026: "7+ years" over dates from August 2017).
    {
      const all = exp.lines.join(' ').match(/\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|\d{1,2}\/)?(?:19|20)\d{2}\b/gi) || [];
      const MO = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
      let first = null;
      all.forEach((d) => { const y = +(/(?:19|20)\d{2}/.exec(d)[0]); const mm = /^(\d{1,2})\//.exec(d); const mn = /^([a-z]{3})/i.exec(d); const mo = mm ? +mm[1] : mn ? (MO[mn[1].toLowerCase()] || 1) : 1; const v = y + (mo - 1) / 12; if (first === null || v < first) first = v; });
      const dd = x.now || new Date();
      if (first !== null) { const yy = Math.floor(dd.getFullYear() + dd.getMonth() / 12 - first); if (yy > years && yy < 50) years = yy; }
    }
    const companies = Array.from(new Set(roles.map((r) => r.company))).slice(0, 4);
    const list = (a) => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0];
    let out = sentences.slice();
    // Any other short or label-like opener ("Background in IT security.")
    // becomes AI Apply's: who, how long, across what, where. "What" is the
    // CV's own skills the posting asks for, then the old opener's areas.
    const weak = !lead && (/^\s*(background|experience|expertise|focus|specialis[ez]d?|career)\b/i.test(sentences[0] || '') || (sentences[0] || '').split(/\s+/).length < 7);
    if (weak && roles.length) {
      let jd = String(x.jobDescription || '').toLowerCase();
      // The role's text, not the employer's pitch ("Machine Learning" in
      // ABBYY's company blurb is no ask of a treasury role).
      try { const E = global.AiApplyEngine; const rt = E && typeof E.roleText === 'function' ? E.roleText(x.jobDescription || '') : ''; if (rt && rt.length > 200) jd = rt.toLowerCase(); } catch (e) {}
      const skillSec = cv.sections.find((q) => /SKILL/.test(q.title));
      const skills = skillSec ? skillSec.lines.filter((l) => !/^\s*languages?\b/i.test(l)).map((l) => l.replace(/^[^:]*:\s*/, '')).join(',').split(',').map((a) => a.trim()).filter((a) => a && a.length < 30 && !/\(|fluent|native|advanced/i.test(a)) : [];
      const hit = [];
      // EXPERIENCE IS CLAIMED ONLY WHERE THE CV SHOWS IT (ABBYY, 6 Dec 2026):
      // "Cash Management" had been put in Skills to match the posting and
      // the summary then said "7+ years of experience across ... Cash
      // Management". An area counts only when the experience, projects or
      // education say it, never because the Skills line does.
      const shown = cv.sections.filter((q) => !/SKILL|SUMMARY|PROFILE/.test(q.title)).map((q) => q.lines.join(' ')).join(' ').toLowerCase();
      skills.forEach((k) => { const kl = k.toLowerCase(); const re = new RegExp('(^|[^a-z])' + kl.replace(/[.+*?^$()[\]{}|\\]/g, '\\$&') + '([^a-z]|$)'); if (jd && kl.length > 1 && re.test(jd) && re.test(shown) && !hit.some((h) => h.toLowerCase() === kl)) hit.push(k); });
      const fromOld = ((/\b(?:background|experience|expertise) in\s+(.+?)\.?$/i.exec(sentences[0] || '') || [])[1] || '').trim();
      const t0 = String(roles[0].role || 'Software Engineer');
      const who = t0.charAt(0) + t0.slice(1).toLowerCase().replace(/\b(ai|ml|aws|it|qa|ui|ux)\b/g, (m) => m.toUpperCase());
      // "Software engineer ... across software engineering" says it twice.
      const areas = (fromOld ? [fromOld] : []).concat(hit).filter((a) => !who.toLowerCase().includes(String(a).toLowerCase().replace(/ing$/, ''))).slice(0, 3);
      out[0] = who + (years >= 2 ? ' with ' + years + '+ years of experience' : '') + (areas.length ? ' across ' + list(areas) : '') + (companies.length ? (areas.length ? ', at ' : ' at ') + list(companies) : '') + '.';
    }
    if (lead) {
      const who = lead[1].charAt(0) + lead[1].slice(1).toLowerCase().replace(/\b(ai|ml|aws|it|qa|ui|ux)\b/g, (m) => m.toUpperCase());
      // A name stays a name: "across python" was "Python" (Appian, 8 Dec 2026).
      const named = (w) => /^[A-Z0-9]{2,}$|[a-z][A-Z]|\d/.test(w) || (/^[A-Z]/.test(w) && new RegExp('[a-z,] ' + w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\b').test(String(cvText)));
      // A one-word tool keeps its capitals (Python); a phrase keeps them only
      // when it is a product (Power BI, Google Cloud), never a skill area
      // written in title case (Incident Response -> incident response).
      const product = (a) => /[A-Z]{2,}|[a-z][A-Z]|\d/.test(a) || (typeof EXTRA_TOOLS !== 'undefined' && EXTRA_TOOLS.some((k) => k.toLowerCase() === a.toLowerCase())) || /^(?:Google|Microsoft|Amazon|Apache|Azure|Adobe|Salesforce|Oracle|SAP|Power)\b/.test(a);
      const areas = lead[2].split(/\s*,\s*|\s+and\s+/).map((a) => a.trim()).map((a) => a.includes(' ') ? (product(a) ? a : a.split(' ').map((w) => /^[A-Z0-9]{2,}$|[a-z][A-Z]/.test(w) ? w : w.toLowerCase()).join(' ')) : (named(a) ? a : a.toLowerCase())).filter(Boolean);
      out[0] = who + (years >= 2 ? ' with ' + years + '+ years of experience' : '') + ' across ' + list(areas) + (companies.length ? ', at ' + list(companies) : '') + '.';
    }
    // "Bringing this experience to the X role." talks about the CV, not the work.
    out = out.filter((q) => !/^\s*(?:now\s+)?bringing (?:this|that|my) experience\b/i.test(q) && !/\b(?:this|the) (?:cv|resume)\b/i.test(q));
    // EXPERIENCE IN WHAT THE EXPERIENCE SHOWS, WHOEVER WROTE IT (Ketch CX
    // Engineer, 7 Dec 2026): the website's summary said "9+ years of
    // experience in Kubernetes, JavaScript and APIs" while JavaScript and
    // APIs were only in Skills. Every opener ("in", "across", "with") keeps
    // only areas the experience, projects or education show; Kubernetes
    // counts through EKS. With none left, the clause goes.
    if (out[0]) {
      const shown = cv.sections.filter((q) => !/SKILL|SUMMARY|PROFILE/.test(q.title)).map((q) => q.lines.join(' ')).join(' ').toLowerCase();
      const ALIAS = { kubernetes: 'kubernetes|\\beks\\b|\\baks\\b|\\bgke\\b', apis: '\\bapis?\\b|\\brest\\b|graphql', api: '\\bapis?\\b|\\brest\\b|graphql', 'machine learning': 'machine learning|\\bml\\b|pytorch|tensorflow|model', nlp: '\\bnlp\\b|natural language', ai: '\\bai\\b|artificial intelligence|machine learning|\\bnlp\\b|\\bllm' };
      const isShown = (a) => {
        const k = String(a).trim().toLowerCase();
        if (!k) return false;
        const re = ALIAS[k] || ('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z0-9]|$)');
        try { if (new RegExp(re, 'i').test(shown)) return true; } catch (e) { return true; }
        // An area of several words is shown when each of its words is:
        // "regulatory reporting" from "regulatory data feed" and "credit
        // risk reporting"; "IT security" from the security work.
        const ws = k.split(/\s+/).filter((w) => w.length > 2);
        return k.indexOf(' ') > 0 && ws.length > 0 && ws.every((w) => new RegExp('(^|[^a-z0-9])' + w.slice(0, 5).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'i').test(shown));
      };
      out[0] = out[0].replace(/(\d+\+? years of experience) (in|across|with) ([^.]+?)(, at |\s+at\s+|\.)/, (m0, yrs, prep, items, tail) => {
        const parts = items.split(/\s*,\s*|\s+and\s+/).map((q) => q.trim()).filter(Boolean);
        const keep = parts.filter(isShown);
        if (keep.length === parts.length) return m0;
        if (!keep.length) return yrs + (tail === '.' ? '.' : ' at ');
        return yrs + ' ' + prep + ' ' + list(keep) + tail;
      });
    }
    // ...and the same for "Combines hands-on X, Y and Z delivery with W"
    // and "Hands-on experience in X and Y" ("with stakeholder management",
    // in no line of the Ketch CV).
    {
      const shownAll = cv.sections.filter((q) => !/SKILL|SUMMARY|PROFILE/.test(q.title)).map((q) => q.lines.join(' ')).join(' ').toLowerCase();
      const ok = (a) => { const k = String(a).trim().toLowerCase(); if (!k) return false; try { return new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '([^a-z0-9]|$)', 'i').test(shownAll) || (k === 'kubernetes' && /\beks\b/.test(shownAll)); } catch (e) { return true; } };
      const split = (t) => t.split(/\s*,\s*|\s+and\s+/).map((q) => q.trim()).filter(Boolean);
      out = out.map((q, n) => {
        if (!n) return q;
        let m = /^(\s*Combines hands-on )(.+?)( delivery)(?: with (.+?))?\.\s*$/i.exec(q);
        if (m) {
          const a = split(m[2]).filter(ok); const b = m[4] ? split(m[4]).filter(ok) : [];
          if (!a.length) return '';
          return m[1] + list(a) + m[3] + (b.length ? ' with ' + list(b) : '') + '.';
        }
        m = /^(\s*Hands-on experience (?:in|with) )(.+?)\.\s*$/i.exec(q);
        if (m) { const a = split(m[2]).filter(ok); return a.length >= 2 ? m[1] + list(a) + '.' : ''; }
        return q;
      }).filter(Boolean);
    }
    // A SUMMARY WORTH READING, AI APPLY'S LENGTH (Max, 6 Dec 2026): AI
    // Apply's n8n summary ran four sentences, the ABBYY one two. A summary
    // under 50 words gains the CV's own strongest proof for THIS posting:
    // the bullets that share most with the role's text, as written in the
    // CV (no new fact), cut to their first clause, up to about 90 words.
    {
      const wc = (a) => a.join(' ').split(/\s+/).filter(Boolean).length;
      let roleJd = String(x.jobDescription || '');
      try { const E = global.AiApplyEngine; const rt = E && typeof E.roleText === 'function' ? E.roleText(roleJd) : ''; if (rt && rt.length > 200) roleJd = rt; } catch (e) {}
      const STOPW = new Set(['about', 'after', 'their', 'there', 'which', 'while', 'would', 'where', 'other', 'these', 'those', 'being', 'every', 'using', 'across', 'within', 'before', 'rather', 'should', 'could', 'company', 'team', 'teams', 'work', 'role', 'years']);
      const jw = new Map();
      roleJd.toLowerCase().replace(/[a-z][a-z0-9+#.-]{3,}/g, (w) => { w = w.replace(/[.-]+$/, ''); if (!STOPW.has(w)) jw.set(w, (jw.get(w) || 0) + 1); return w; });
      const stem = (w) => w.slice(0, 6);
      const js = new Map(); jw.forEach((n, w) => js.set(stem(w), (js.get(stem(w)) || 0) + n));
      const have = out.join(' ').toLowerCase();
      const cands = [];
      roles.forEach((r, ri) => (r.bullets || []).forEach((b) => {
        const bw = Array.from(new Set(String(b).toLowerCase().match(/[a-z][a-z0-9+#]{3,}/g) || [])).filter((w) => !STOPW.has(w));
        let sc = 0; bw.forEach((w) => { sc += Math.min(js.get(stem(w)) || 0, 3); });
        if (/\d/.test(b)) sc += 1;
        // The job's own kind of proof first: credit risk for a treasury
        // role, services and APIs for a backend one (same table as the letter).
        const ttl = String(x.jobTitle || '');
        const kinds = DOMAIN.filter((d) => d.role.test(ttl));
        // Another labelled kind of work (IFRS 9 for a pre-sales job, Appian
        // 8 Dec 2026) is not this job's proof, whatever words it shares.
        const elsewhere = kinds.length && DOMAIN.some((d) => d.label && !kinds.includes(d) && d.proof.test(b));
        if (kinds.some((d) => d.proof.test(b)) && !elsewhere) sc += 8;
        else if (elsewhere) sc -= 6;
        else if (kinds.length && DOMAIN.some((d) => !kinds.includes(d) && d.proof.test(b))) sc -= 4;
        sc -= ri * 0.5;
        cands.push({ b: String(b).trim(), sc });
      }));
      cands.sort((a, b) => b.sc - a.sc);
      const clause = (b) => {
        // ONE SENTENCE OF THE BULLET (Fenergo, 13 Dec 2026): "Rewrote the
        // diagnostics tool in React, TypeScript and GraphQL. It had been
        // slow enough that sales engineers raised tickets..." was cut at
        // 18 words into "...GraphQL. It had been slow enough that sales."
        let t = b.replace(/^[-•*]\s*/, '').replace(/\s+/g, ' ').trim();
        t = (t.split(/(?<=[A-Za-z0-9)%][.!?])\s+(?=[A-Z])/)[0] || t).replace(/\.$/, '');
        // A highlight, not the bullet again (Appian CV, 8 Dec 2026: two
        // whole bullets were repeated word for word under Experience).
        const cut = t.search(/,\s+(?:and\s+)?(?:which|so that|so|enabling|ending|taking|making|reducing|cutting|[a-z]+ing)\b|\s+(?:so that|so the|so it|which)\b/i);
        if (cut > 30) t = t.slice(0, cut);
        const w = t.split(/\s+/);
        // Too long for a highlight: this bullet is left out. A cut at a
        // word count, or at a comma inside a list ("React, TypeScript"),
        // leaves half a thought.
        if (w.length > 22) return '';
        return t.replace(/[,;:\s]+$/, '') + '.';
      };
      for (const c of cands) {
        if (wc(out) >= 50 || c.sc < 4) break;
        const sentence = clause(c.b);
        if (!sentence) continue;
        const key = sentence.toLowerCase().split(/\s+/).slice(0, 5).join(' ');
        if (have.includes(key) || out.some((q) => q.toLowerCase().includes(key))) continue;
        // The same achievement in other words is still the same one: the
        // server's "Rebuilt credit risk reporting suite" and the bullet's
        // "Rebuilt the credit risk reporting suite" (ABBYY live, 7 Dec 2026).
        {
          const cw = (t) => new Set((String(t).toLowerCase().match(/[a-z][a-z0-9+#]{3,}/g) || []).filter((w) => !STOPW.has(w)).map(stem));
          const mine = cw(sentence); const said = cw(out.join(' '));
          let shared = 0; mine.forEach((w) => { if (said.has(w)) shared++; });
          if (mine.size && (shared / mine.size >= 0.5 || shared >= 5)) continue;
        }
        if (wc(out) + sentence.split(/\s+/).length > 95) continue;
        out.push(sentence);
      }
    }
    const text = out.map((q) => q.trim()).join(' ');
    if (text === old) return { text: cvText, changed: tidied };
    const lines = String(cvText).split('\n');
    const start = lines.findIndex((l) => l.trim() === sec.title);
    let end = start + 1;
    while (end < lines.length && !/^[A-Z][A-Z &/-]{3,}$/.test(lines[end].trim())) end++;
    const rebuilt = lines.slice(0, start + 1).concat([text, ''], lines.slice(end));
    return { text: rebuilt.join('\n'), changed: true };
  }

  // The blue template is the default; { style: 'classic' } keeps the Times one.
  // TWO PAGES, AS AI APPLY'S (5 Dec 2026). Every bullet stays, so a long CV
  // is set a little tighter, step by step, never below AI Apply's own 9pt.
  const FITS = [
    { body: 9.4, lead: 12.6, gap: 3.4, role: 14 },
    { body: 9.4, lead: 12.2, gap: 2.6, role: 11 },
    { body: 9.2, lead: 11.8, gap: 2.2, role: 10 },
    { body: 9.0, lead: 11.5, gap: 2.0, role: 9 },
  ];
  // ...and a short one a little roomier, so page 2 is not a third empty
  // (Appian CV, 8 Dec 2026: text stopped 63% down page 2).
  const ROOMY = [
    { body: 10.0, lead: 14.2, gap: 5.0, role: 19 },
    { body: 9.8, lead: 13.8, gap: 4.6, role: 17.5 },
    { body: 9.6, lead: 13.2, gap: 4.0, role: 16 },
  ];
  function fitBlue(text) {
    const pages = (f) => buildCvBlue(text, Object.assign({ count: true }, f));
    const first = pages(FITS[0]);
    if (first > 1 && first <= 1.8) {
      for (const f of ROOMY) { const n = pages(f); if (n > 1 && n <= 1.95) return buildCvBlue(text, f); }
    }
    for (const f of FITS) if (pages(f) <= 2) return buildCvBlue(text, f);
    return buildCvBlue(text, FITS[FITS.length - 1]);
  }
  // AI Apply's interview template is the default (Max, 11 Dec 2026);
  // { style: 'blue' } keeps the Helvetica one, { style: 'classic' } the old Times one.
  function buildCv(text, opts) {
    const st = opts && opts.style;
    text = ukSpell(aaYears(text));
    const before = AD_TEXT;
    if (opts && typeof opts.posting === 'string') AD_TEXT = opts.posting.toLowerCase();
    try {
      return st === 'classic' ? buildCvClassic(text) : st === 'blue' ? fitBlue(text) : fitAA(text);
    } finally { AD_TEXT = before; }
  }
  /** The ad the next PDFs are for, when the caller cannot pass it (content.js). */
  function setPosting(text) { AD_TEXT = String(text || '').toLowerCase(); }

  const api = { setPosting, setWho, headerOf, capsWritten, summary, keepSections, ukSpell, buildCv, buildCvAA, buildCvBlue, buildCvClassic, buildLetter, letter, parseCv, roleOf, phone, dates, width };
  // The text the popup shows and pastes into forms is UK English too.
  ['summary', 'letter'].forEach((k) => { const f = api[k]; api[k] = function () { const r = f.apply(this, arguments); if (r && typeof r.text === 'string') r.text = ukSpell(k === 'summary' ? aaYears(r.text) : r.text); return r; }; });
  global.AiApplyFormat = api;
  // The profile kept in the browser, so every page that builds a CV can fill a
  // contact detail its text lost.
  try {
    const st = typeof chrome !== 'undefined' && chrome.storage;
    if (st && st.local && st.local.get) st.local.get(['ats_profile'], (r) => { try { void chrome.runtime.lastError; } catch (e) {} if (r && r.ats_profile) setWho(r.ats_profile); });
    if (st && st.onChanged && st.onChanged.addListener) st.onChanged.addListener((ch, area) => { if (area === 'local' && ch && ch.ats_profile && ch.ats_profile.newValue) setWho(ch.ats_profile.newValue); });
  } catch (e) {}
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
