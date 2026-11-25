// A PDF THE EMPLOYER WILL ACCEPT, BUILT FROM THE SAME TEXT AS THE DOCX.
//
// DOCX is the format this extension attaches, and it is the right
// default: it parses cleanly in every major ATS and it is the file a
// recruiter can open and edit. But a meaningful number of employers
// publish `accept=".pdf"` on the resume field, and until now that ended
// the run -- "This upload field does not accept DOCX. Download and use
// a format allowed by the employer." The applicant then had to leave
// the page, find the file, convert it, and come back.
//
// So: the same reviewed text, rendered as a real PDF with real text
// objects. Not an image, not a screenshot -- Helvetica, one of the
// fourteen fonts every PDF reader carries without embedding, and one
// text-showing operator per line. Any parser that can read a PDF at all
// reads every word of it.
//
// It is deliberately plain. This is the fallback for a form that will
// not take the properly formatted document, and a plain, correctly
// parsed CV beats a beautiful one the employer's field rejects.
(function (global) {
  'use strict';

  const PAGE_W = 595.28;          // A4, points
  const PAGE_H = 841.89;
  const MARGIN = 56;              // ~20mm
  const SIZE = 10;
  const LEADING = 13.2;
  const MAX_WIDTH = PAGE_W - MARGIN * 2;

  // Helvetica advance widths, in 1/1000 em, for the printable ASCII
  // range. Wrapping by real widths rather than by character count keeps
  // a long skills line from running off the page.
  const W = (() => {
    const w = {};
    const set = (chars, width) => { for (const c of chars) w[c] = width; };
    set(' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~', 556);
    set(' !,.:;|\'`[]{}()', 278);
    set('"', 355); set('*', 389); set('/', 278); set('\\', 278);
    set('ijlt', 222); set('fr', 278); set('I', 278);
    set('MW', 889); set('m', 833); set('w', 722);
    set('ABDEHKNORSUVXY', 667); set('CG', 722); set('Q', 778);
    set('FPLTZJ', 611); set('J', 500);
    set('abcdeghknopqsuvxyz', 556); set('cs', 500); set('y', 500);
    return w;
  })();

  function widthOf(text) {
    let total = 0;
    for (const ch of String(text)) total += (W[ch] || 556);
    return total / 1000 * SIZE;
  }

  // WinAnsi is the encoding declared below, so anything outside it is
  // folded to the nearest plain equivalent rather than emitted as a
  // byte the reader will render as a box. An unreadable character in a
  // parsed CV is worse than a plain one.
  const FOLD = {
    '‘': "'", '’': "'", '‚': "'", '“': '"', '”': '"',
    // Every dash a word processor produces, including the non-breaking
    // hyphen a pasted CV carries invisibly through "end-to-end".
    '‐': '-', '‑': '-', '‒': '-', '–': '-', '—': '-', '―': '-',
    '−': '-', '•': '-', '·': '-', '‧': '-',
    '′': "'", '″': '"', '™': '(TM)', '℠': '(SM)',
    '…': '...', ' ': ' ', '→': '->', '«': '"', '»': '"',
    '‹': "'", '›': "'", 'ʼ': "'", 'ﬁ': 'fi', 'ﬂ': 'fl',
  };

  function toWinAnsi(text) {
    let out = '';
    for (const ch of String(text == null ? '' : text)) {
      if (FOLD[ch] !== undefined) { out += FOLD[ch]; continue; }
      const code = ch.codePointAt(0);
      if (code === 9) { out += '    '; continue; }
      if (code < 32) continue;
      if (code <= 255) { out += ch; continue; }
      // Strip a combining accent rather than drop the letter it sits on.
      const plain = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      out += (plain && plain.codePointAt(0) <= 255) ? plain : '?';
    }
    return out;
  }

  function escapePdf(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  }

  /** One source line becomes one or more rendered lines, wrapped on words. */
  function wrap(line) {
    const text = toWinAnsi(line).replace(/\s+$/, '');
    if (!text) return [''];
    if (widthOf(text) <= MAX_WIDTH) return [text];
    const words = text.split(/ +/);
    const out = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? current + ' ' + word : word;
      if (widthOf(candidate) <= MAX_WIDTH) { current = candidate; continue; }
      if (current) out.push(current);
      // A single word longer than the line (a URL) is cut on width.
      let rest = word;
      while (widthOf(rest) > MAX_WIDTH) {
        let cut = rest.length;
        while (cut > 1 && widthOf(rest.slice(0, cut)) > MAX_WIDTH) cut--;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      current = rest;
    }
    if (current) out.push(current);
    return out;
  }

  function paginate(text) {
    const perPage = Math.floor((PAGE_H - MARGIN * 2) / LEADING);
    const lines = [];
    for (const raw of String(text == null ? '' : text).split(/\r?\n/)) {
      if (raw === SIG_LINE) { lines.push(raw); continue; }
      for (const piece of wrap(raw)) lines.push(piece);
    }
    const pages = [];
    for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
    return pages.length ? pages : [['']];
  }

  // The lines a signature takes, marked so the page draws the picture there.
  const SIG_LINE = '\u0001signature';
  const SIG_HEIGHT = { S: 27, M: 37, L: 49 };      // points, as the DOCX
  const SIGNOFF = /^\s*(?:sincerely|kind regards|best regards|warm regards|regards|best wishes|yours\s+(?:sincerely|faithfully|truly))\s*,?\s*$/i;
  function signatureBox(sig) {
    let h = SIG_HEIGHT[sig.size] || SIG_HEIGHT.M;
    let w = h * (Number(sig.w) || 600) / (Number(sig.h) || 200);
    if (w > 202) { h = h * 202 / w; w = 202; }
    return { w, h, lines: Math.ceil((h + 4) / LEADING) };
  }
  // A cover letter's signature goes under the typed name, as in the DOCX:
  // the sign-off, a blank line, the name, then the signature.
  function withSignatureLines(text, sig) {
    const lines = String(text).split(/\r?\n/);
    const at = lines.findIndex((l) => SIGNOFF.test(l));
    if (at === -1) return text;
    let name = at + 1;
    while (name < lines.length && !lines[name].trim()) name++;
    const box = signatureBox(sig);
    const head = name < lines.length
      ? lines.slice(0, at + 1).concat([''], [lines[name]])
      : lines.slice(0, at + 1);
    return head.concat(new Array(box.lines).fill(SIG_LINE), lines.slice(name + 1)).join('\n');
  }

  function contentStream(lines, sig, boldFirst) {
    const parts = ['BT', '/F1 ' + SIZE + ' Tf', LEADING.toFixed(2) + ' TL',
      '1 0 0 1 ' + MARGIN.toFixed(2) + ' ' + (PAGE_H - MARGIN).toFixed(2) + ' Tm'];
    let first = -1, count = 0;
    lines.forEach((line, k) => {
      if (line === SIG_LINE) { if (first === -1) first = k; count++; parts.push('T*'); return; }
      // A letter opens with your name in bold, as its DOCX does.
      if (boldFirst && k === 0 && line) parts.push('/F2 ' + SIZE + ' Tf', '(' + escapePdf(line) + ') Tj', '/F1 ' + SIZE + ' Tf');
      else parts.push(line ? '(' + escapePdf(line) + ') Tj' : '');
      parts.push('T*');
    });
    parts.push('ET');
    if (sig && first !== -1) {
      const box = signatureBox(sig);
      // The baseline of the last reserved line is the picture's floor.
      const floor = PAGE_H - MARGIN - (first + count - 1) * LEADING - 3;
      const x = sig.align === 'right' ? PAGE_W - MARGIN - box.w : sig.align === 'center' ? (PAGE_W - box.w) / 2 : MARGIN;
      parts.push('q ' + box.w.toFixed(2) + ' 0 0 ' + box.h.toFixed(2) + ' ' + x.toFixed(2) + ' ' + floor.toFixed(2) + ' cm /Sig Do Q');
    }
    return parts.filter((p) => p !== '').join('\n');
  }

  function base64Binary(b64) {
    const clean = String(b64 || '').replace(/^data:[^,]*,/, '');
    try { return typeof atob === 'function' ? atob(clean) : Buffer.from(clean, 'base64').toString('binary'); } catch (e) { return ''; }
  }

  /**
   * A complete PDF as a binary string (one char per byte), or '' if the
   * text is empty. Callers turn it into a File. opts.signature
   * ({ jpg: base64 JPEG, w, h, size, align }) signs a cover letter.
   */
  function build(text, opts) {
    let source = String(text == null ? '' : text);
    if (!source.trim()) return '';
    const sig = opts && opts.signature && opts.signature.jpg ? opts.signature : null;
    const jpeg = sig ? base64Binary(sig.jpg) : '';
    const signing = !!(jpeg && /^\xff\xd8/.test(jpeg));
    // A letter (it has a "Dear ..." line): the phone on its contact line
    // is written as the CV writes it, and the name is set in bold.
    const srcLines = source.split(/\r?\n/);
    const dearAt = srcLines.findIndex((l) => /^\s*dear\b/i.test(l));
    const letter = dearAt > 0;
    if (letter) source = srcLines.map((l, i) => (i < dearAt && / \| /.test(l) ? contactLine(l) : l)).join('\n');
    if (signing) source = withSignatureLines(source, sig);
    const pages = paginate(source);

    // Object 1 catalog, 2 pages, 3 font, then per page: page + content.
    const objects = [];
    const pageIds = pages.map((_, i) => 4 + i * 2);
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push('<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ')
      + '] /Count ' + pages.length + ' >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const sigId = 4 + pages.length * 2;
    const boldId = sigId + (signing ? 1 : 0);
    pages.forEach((lines, i) => {
      const contentId = pageIds[i] + 1;
      const here = signing && lines.indexOf(SIG_LINE) !== -1;
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H
        + '] /Resources << /Font << /F1 3 0 R' + (letter ? ' /F2 ' + boldId + ' 0 R' : '') + ' >>' + (here ? ' /XObject << /Sig ' + sigId + ' 0 R >>' : '')
        + ' >> /Contents ' + contentId + ' 0 R >>');
      const stream = contentStream(lines, here ? sig : null, letter && i === 0 && !!String(lines[0] || '').trim());
      objects.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
    });
    if (signing) {
      // A JPEG is a PDF image as it stands (DCTDecode): no re-encoding.
      objects.push('<< /Type /XObject /Subtype /Image /Width ' + Math.round(Number(sig.w) || 600)
        + ' /Height ' + Math.round(Number(sig.h) || 200) + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '
        + jpeg.length + ' >>\nstream\n' + jpeg + '\nendstream');
    }
    if (letter) objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objects.forEach((body, i) => {
      offsets.push(pdf.length);
      pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n';
    });
    const xrefAt = pdf.length;
    pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    for (const off of offsets) pdf += String(off).padStart(10, '0') + ' 00000 n \n';
    pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n'
      + xrefAt + '\n%%EOF\n';
    return pdf;
  }

  // ── THE CV AS A FORMATTED PDF (25 Nov) ────────────────────────────────
  // PDF is now the file a form gets first: almost every upload field takes
  // it, and some take nothing else. So the CV is laid out as its DOCX is,
  // not as plain lines: the name large and bold, contact details small
  // under it, section headings bold with a rule, employer and dates on one
  // line with the dates right-aligned, the title in italics, bullets with
  // a hanging indent, and a skills label in bold. Still real text in the
  // fourteen standard fonts, one line at a time in reading order, so every
  // ATS reads every word, in order.
  // Helvetica and Helvetica-Bold advance widths (Adobe AFM, 1/1000 em) for
  // ASCII 32-126, so a right-aligned date ends on the margin exactly.
  const AFM_R = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  const AFM_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  const wOf = (text, size, bold) => {
    const table = bold ? AFM_B : AFM_R;
    let total = 0;
    for (const ch of String(text)) {
      const c = ch.charCodeAt(0);
      total += c >= 32 && c <= 126 ? table[c - 32] : c === 0x95 ? 350 : 556;
    }
    return total / 1000 * size;
  };
  const HEAD = /^[A-Z][A-Z &/-]{3,}$/;
  const BULLET_LINE = /^\s*(?:[•●▪◦‣∙·]|-|\*)\s+(.*)$/;
  const DATEISH = /\b(?:19|20)\d{2}\b|\bpresent\b|\bcurrent\b/i;
  // A line that is only a date, or a range of dates.
  const DATE_ONLY = /^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}(?:\s*[-\u2013\u2014]+\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}|present|current|now))?$/i;
  // The number on the contact line, written as the DOCX writes it
  // ("+353 087 426 1508"), so both files carry one readable phone.
  function contactLine(s) {
    const D = global.DocxGenerator;
    if (!D || typeof D.normalizePhone !== 'function') return s;
    return String(s).split(/(\s+\|\s+)/).map((seg) => (/^\+?[\d\s().-]{7,}$/.test(seg.trim()) ? D.normalizePhone(seg) : seg)).join('');
  }

  // A line of items that breaks only between items ("Power BI" stays
  // whole). An item wider than the line on its own is wrapped by words.
  function wrapItems(text, maxW, size) {
    const items = toWinAnsi(text).split(/\s*,\s*/).filter(Boolean);
    const out = [];
    let cur = '';
    items.forEach((item, n) => {
      const piece = item + (n < items.length - 1 ? ',' : '');
      const cand = cur ? cur + ' ' + piece : piece;
      if (wOf(cand, size, false) <= maxW) { cur = cand; return; }
      if (cur) out.push(cur);
      if (wOf(piece, size, false) <= maxW) { cur = piece; return; }
      const words = wrapTo(piece, maxW, size, false);
      out.push(...words.slice(0, -1));
      cur = words[words.length - 1];
    });
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  // Where the items start on every skills line: after the widest label,
  // unless that label would leave too little room, when longer labels
  // keep their own width.
  function skillColumn(lines, from) {
    let w = 0;
    for (let i = from; i < lines.length; i++) {
      const t = lines[i].trim();
      if (i > from && HEAD.test(t)) break;
      const m = /^([A-Z][\w &/+-]{1,30}):\s+/.exec(t);
      if (m) w = Math.max(w, wOf(toWinAnsi(m[1] + ': '), SIZE, true));
    }
    return Math.min(w, 135);
  }

  // The contact lines, packed into as few lines as fit: two at most where
  // a slightly smaller size allows it.
  function contactLayout(raws) {
    const segs = [];
    raws.forEach((raw) => {
      for (const seg of contactLine(raw).split(/\s+\|\s+/)) {
        const s = seg.trim().replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');
        if (s) segs.push(toWinAnsi(s));
      }
    });
    if (!segs.length) return [];
    const pack = (size) => {
      const out = [];
      let cur = '';
      for (const s of segs) {
        const cand = cur ? cur + ' | ' + s : s;
        if (!cur || wOf(cand, size, false) <= MAX_WIDTH) cur = cand;
        else { out.push(cur); cur = s; }
      }
      if (cur) out.push(cur);
      return out;
    };
    const want = Math.max(1, Math.min(2, raws.length));
    for (const size of [9, 8.5, 8]) {
      const got = pack(size);
      if (got.length <= Math.max(want, 2) || size === 8) return got.map((text) => ({ text, size }));
    }
    return [];
  }

  function wrapTo(text, maxW, size, bold) {
    const words = toWinAnsi(text).replace(/\s+$/, '').split(/ +/);
    const out = [];
    let cur = '';
    for (const word of words) {
      const cand = cur ? cur + ' ' + word : word;
      if (wOf(cand, size, bold) <= maxW || !cur) { cur = cand; continue; }
      out.push(cur); cur = word;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }

  /** The CV's lines as positioned runs: { page, items: [{x, y, size, font, text} | {rule}] }. */
  function layoutCv(text) {
    const lines = String(text == null ? '' : text).split(/\r?\n/);
    const pages = [[]];
    const bottom = MARGIN;
    let y = PAGE_H - MARGIN;
    const room = (h) => { if (y - h < bottom) { pages.push([]); y = PAGE_H - MARGIN; } };
    const put = (item) => pages[pages.length - 1].push(item);
    const textAt = (x, size, font, s) => put({ x, y, size, font, text: s });
    const centred = (s, size, font) => textAt((PAGE_W - wOf(s, size, font === 'F2')) / 2, size, font, s);

    let k = 0;
    while (k < lines.length && !lines[k].trim()) k++;
    // The header: name, headline, contact lines, up to the first heading.
    let headerLine = 0;
    const contacts = [];
    for (; k < lines.length; k++) {
      const raw = lines[k].trim();
      if (HEAD.test(raw)) break;
      if (!raw) continue;
      if (headerLine === 0) { room(24); y -= 18; centred(toWinAnsi(raw), 18, 'F2'); y -= 6; }
      else if (headerLine === 1) { room(16); y -= 12; centred(toWinAnsi(raw), 11, 'F1'); y -= 3; }
      else contacts.push(raw);
      headerLine++;
    }
    // THE CONTACT DETAILS IN TWO LINES (Terzo CV, 25 Nov): "...| US work"
    // then "authorised" alone on a line. A line breaks only between two
    // details, never inside one; details move up to fill a line; links
    // drop "https://www." (an ATS still reads them as links); and the
    // size steps down a little before a third line is used.
    for (const line of contactLayout(contacts)) { room(12); y -= 11; centred(line.text, line.size, 'F1'); }

    let section = '';
    let skillCol = 0;
    for (; k < lines.length; k++) {
      const raw = lines[k].replace(/\s+$/, '');
      const t = raw.trim();
      if (!t) { y -= 3; continue; }
      if (HEAD.test(t)) {
        section = t;
        room(34); y -= 12;
        y -= 11; textAt(MARGIN, 11, 'F2', toWinAnsi(t));
        y -= 4; put({ rule: true, y, x1: MARGIN, x2: PAGE_W - MARGIN });
        y -= 3;
        continue;
      }
      const b = BULLET_LINE.exec(raw);
      if (b) {
        const indent = 12, hang = MARGIN + indent + 10;
        const pieces = wrapTo(b[1], PAGE_W - MARGIN - hang, SIZE, false);
        pieces.forEach((piece, n) => {
          room(LEADING); y -= LEADING;
          if (n === 0) textAt(MARGIN + indent, SIZE, 'F1', '\x95 ');
          textAt(hang, SIZE, 'F1', piece);
        });
        y -= 1;
        continue;
      }
      // A ROLE READS AS TWO LINES (25 Nov): the employer in bold with its
      // place on the right, then the title in italics with its dates on
      // the right. The CV text carries the dates on a line of their own;
      // they join the title's line, as they do on a recruiter's own CV.
      const inExp = /EXPERIENCE|EMPLOYMENT/.test(section);
      const next = (lines[k + 1] || '').trim();
      if (raw.indexOf('\t') === -1 && (inExp || /EDUCATION/.test(section)) && DATE_ONLY.test(next) && !DATE_ONLY.test(t)) {
        const right = toWinAnsi(next);
        const font = inExp ? 'F3' : 'F2';
        room(LEADING + 3); y -= LEADING + (inExp ? 0 : 3);
        const rw = wOf(right, SIZE, false);
        const leftPieces = wrapTo(t, MAX_WIDTH - rw - 12, SIZE, font === 'F2');
        textAt(MARGIN, SIZE, font, leftPieces[0] + '  ');
        textAt(PAGE_W - MARGIN - rw, SIZE, 'F1', right);
        for (const piece of leftPieces.slice(1)) { room(LEADING); y -= LEADING; textAt(MARGIN, SIZE, font, piece); }
        k++;
        continue;
      }
      if (/EDUCATION/.test(section) && raw.indexOf('\t') === -1) {
        // The degree in bold with its year (above); the school beneath it
        // plain. A year-only line already used is skipped.
        const lead = !lines[k - 1] || !lines[k - 1].trim() || HEAD.test(lines[k - 1].trim()) || DATE_ONLY.test(lines[k - 1].trim());
        const yearBelow = DATE_ONLY.test(next) || DATE_ONLY.test((lines[k + 2] || '').trim());
        if (lead && yearBelow && DATE_ONLY.test((lines[k + 2] || '').trim()) && !DATE_ONLY.test(next)) {
          // "MSc ..." / "Imperial College London" / "2021": the year moves up.
          const year = toWinAnsi(lines[k + 2].trim());
          room(LEADING + 3); y -= LEADING + 3;
          const rw = wOf(year, SIZE, false);
          const pieces = wrapTo(t, MAX_WIDTH - rw - 12, SIZE, true);
          textAt(MARGIN, SIZE, 'F2', pieces[0] + '  ');
          textAt(PAGE_W - MARGIN - rw, SIZE, 'F1', year);
          for (const piece of pieces.slice(1)) { room(LEADING); y -= LEADING; textAt(MARGIN, SIZE, 'F2', piece); }
          room(LEADING); y -= LEADING;
          textAt(MARGIN, SIZE, 'F3', toWinAnsi(next));
          k += 2;
          continue;
        }
      }
      if (/PROJECT/.test(section) && raw.indexOf('\t') === -1 && !/https?:\/\//.test(t)) {
        // A project's name in bold, its stack beneath it in italics.
        const prev = (lines[k - 1] || '').trim();
        const isName = !prev || HEAD.test(prev) || BULLET_LINE.test(lines[k - 1] || '') || /https?:\/\//.test(prev);
        const prevWasName = k > 0 && prev && !BULLET_LINE.test(lines[k - 1]) && !/https?:\/\//.test(prev) && !HEAD.test(prev)
          && (() => { const pp = (lines[k - 2] || '').trim(); return !pp || HEAD.test(pp) || BULLET_LINE.test(lines[k - 2] || '') || /https?:\/\//.test(pp); })();
        if (isName || prevWasName) {
          const font = isName ? 'F2' : 'F3';
          room(LEADING + (isName ? 3 : 0)); y -= LEADING + (isName ? 3 : 0);
          for (const [n, piece] of wrapTo(t, MAX_WIDTH, SIZE, isName).entries()) {
            if (n) { room(LEADING); y -= LEADING; }
            textAt(MARGIN, SIZE, font, piece);
          }
          continue;
        }
      }
      if (/https?:\/\//.test(t) && / \| /.test(t) && wOf(toWinAnsi(t), SIZE, false) > MAX_WIDTH) {
        // Links break between links, never inside one.
        for (const part of t.split(/\s+\|\s+/)) {
          for (const piece of wrapTo(part, MAX_WIDTH, SIZE, false)) { room(LEADING); y -= LEADING; textAt(MARGIN, SIZE, 'F1', piece); }
        }
        continue;
      }
      const tab = raw.indexOf('\t');
      if (tab !== -1) {
        // "Employer<TAB>dates" or "Employer<TAB>place" in bold; a title
        // with its dates in italics.
        const left = toWinAnsi(raw.slice(0, tab).trim());
        const right = toWinAnsi(raw.slice(tab + 1).trim());
        const prevT = (lines[k - 1] || '').trim();
        const afterRole = BULLET_LINE.test(lines[k - 1] || '') || !prevT || HEAD.test(prevT);
        const isEmployer = DATEISH.test(right) ? afterRole || !inExp : (inExp ? afterRole : true) || /PROJECT/.test(section);
        const font = isEmployer ? 'F2' : 'F3';
        room(LEADING + 3); y -= LEADING + (isEmployer ? 3 : 0);
        const rw = wOf(right, SIZE, false);
        const leftPieces = wrapTo(left, MAX_WIDTH - rw - 12, SIZE, isEmployer);
        // A space ends the left half, so a reader that joins runs reads
        // "Meta  January 2023", never "MetaJanuary 2023".
        textAt(MARGIN, SIZE, font, leftPieces[0] + (right ? '  ' : ''));
        if (right) textAt(PAGE_W - MARGIN - rw, SIZE, 'F1', right);
        for (const piece of leftPieces.slice(1)) { room(LEADING); y -= LEADING; textAt(MARGIN, SIZE, font, piece); }
        continue;
      }
      const label = /^([A-Z][\w &/+-]{1,30}):\s+(.+)$/.exec(t);
      if (label && /SKILL|COMPETENC/.test(section)) {
        // ONE COLUMN FOR EVERY SKILLS LINE (Terzo CV, 25 Nov): each line's
        // items started where its own label ended, so wrapped lines sat at
        // five different indents, and "Power BI" broke across two lines.
        // The items start at one column for the whole section, and a line
        // breaks only between two items.
        const head = toWinAnsi(label[1] + ': ');
        if (!skillCol) skillCol = skillColumn(lines, k);
        const hw = Math.max(wOf(head, SIZE, true), skillCol);
        const pieces = wrapItems(label[2], MAX_WIDTH - hw, SIZE);
        pieces.forEach((piece, n) => {
          room(LEADING); y -= LEADING;
          if (n === 0) textAt(MARGIN, SIZE, 'F2', head);
          textAt(MARGIN + hw, SIZE, 'F1', piece);
        });
        continue;
      }
      // A degree, a school, a plain line: the first line of an education
      // entry in bold, the rest plain.
      const strong = /EDUCATION/.test(section) && !DATEISH.test(t) && !/^[a-z]/.test(t);
      for (const piece of wrapTo(t, MAX_WIDTH, SIZE, strong)) {
        room(LEADING); y -= LEADING;
        textAt(MARGIN, SIZE, strong ? 'F2' : 'F1', piece);
      }
    }
    return pages.filter((p, i) => p.length || i === 0);
  }

  function cvStream(items) {
    const parts = [];
    for (const it of items) {
      if (it.rule) { parts.push('0.6 w 0.25 0.25 0.25 RG ' + it.x1.toFixed(2) + ' ' + it.y.toFixed(2) + ' m ' + it.x2.toFixed(2) + ' ' + it.y.toFixed(2) + ' l S'); continue; }
      parts.push('BT /' + it.font + ' ' + it.size + ' Tf 1 0 0 1 ' + it.x.toFixed(2) + ' ' + it.y.toFixed(2) + ' Tm (' + escapePdf(it.text) + ') Tj ET');
    }
    return parts.join('\n');
  }

  /** The CV as a formatted, text-based PDF (binary string), or '' for no text. */
  function buildCv(text) {
    if (!String(text == null ? '' : text).trim()) return '';
    const pages = layoutCv(text);
    const objects = [];
    const pageIds = pages.map((_, i) => 6 + i * 2);
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push('<< /Type /Pages /Kids [' + pageIds.map((id) => id + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
    pages.forEach((items, i) => {
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H
        + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ' + (pageIds[i] + 1) + ' 0 R >>');
      const stream = cvStream(items);
      objects.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
    });
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objects.forEach((body, i) => { offsets.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'; });
    const xrefAt = pdf.length;
    pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    for (const off of offsets) pdf += String(off).padStart(10, '0') + ' 00000 n \n';
    pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n';
    return pdf;
  }

  global.TextPdf = { build, buildCv, layoutCv, paginate, wrap, toWinAnsi, widthOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.TextPdf;
})(typeof window !== 'undefined' ? window : globalThis);
