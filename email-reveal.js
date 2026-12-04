/**
 * Job Genie - Published addresses the page hides from scrapers
 *
 * Employers publish a recruiting address and then disguise it from spam
 * bots, and every disguise was a miss here:
 *
 *   jobs [at] acme [dot] com      jobs(at)acme(dot)com     jobs AT acme DOT com
 *   jobs&#64;acme.com             jobs%40acme.com
 *   <a data-cfemail="8ae0e5...">[email&#160;protected]</a>   (Cloudflare)
 *   <a href="/cdn-cgi/l/email-protection#8ae0e5...">            (Cloudflare)
 *
 * Cloudflare's is the big one: it is switched on by default for sites on
 * Cloudflare, so the careers page of a large share of employers shows the
 * address to a person and "[email protected]" to anything reading the HTML.
 *
 * These are still addresses the employer PUBLISHED, deliberately, for
 * people to use. Nothing here guesses one: it only reverses the disguise.
 *
 * window.EmailReveal
 */
(function (global) {
  'use strict';

  // Cloudflare's scheme: the first byte is a key, every following byte is a
  // character XOR that key.
  function decodeCf(hex) {
    const h = String(hex || '').replace(/[^0-9a-f]/gi, '');
    if (h.length < 4 || h.length % 2) return '';
    const key = parseInt(h.slice(0, 2), 16);
    let out = '';
    for (let i = 2; i < h.length; i += 2) out += String.fromCharCode(parseInt(h.slice(i, i + 2), 16) ^ key);
    return /^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(out) ? out : '';
  }

  const OPEN = '(?:\\[|\\(|\\{|<)';
  const CLOSE = '(?:\\]|\\)|\\}|>)';
  const LOCAL = '[A-Za-z0-9._%+-]+';
  // " [at] ", "(at)", "{at}", "<at>", with or without spaces.
  const BRACKET_AT = new RegExp('(' + LOCAL + ')\\s*' + OPEN + '\\s*at\\s*' + CLOSE + '\\s*'
    + '([A-Za-z0-9-]+(?:\\s*(?:' + OPEN + '\\s*dot\\s*' + CLOSE + '|\\.)\\s*[A-Za-z0-9-]+)+)', 'gi');
  // Bare words: only with an explicit DOT as well, so "meet us at acme"
  // is never read as an address.
  const WORD_AT = /\b([A-Za-z0-9._%+-]+)\s+(?:at|AT)\s+([A-Za-z0-9-]+(?:\s+(?:dot|DOT)\s+[A-Za-z0-9-]+)+)\b/g;

  const _dots = (d) => d.replace(new RegExp('\\s*(?:' + OPEN + '\\s*dot\\s*' + CLOSE + '|\\s+dot\\s+)\\s*', 'gi'), '.')
    .replace(/\s*\.\s*/g, '.');
  const _valid = (e) => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/.test(e);

  /** Plain text with every disguised address written out. */
  function revealText(text) {
    let t = String(text == null ? '' : text);
    if (!t) return t;
    t = t.replace(/&#0*64;|&#x0*40;|&commat;/gi, '@').replace(/&#0*46;|&#x0*2e;|&period;/gi, '.');
    t = t.replace(/([A-Za-z0-9._+-])%40([A-Za-z0-9-])/g, '$1@$2');
    t = t.replace(BRACKET_AT, (m, local, dom) => {
      const e = local + '@' + _dots(dom);
      return _valid(e) ? e : m;
    });
    t = t.replace(WORD_AT, (m, local, dom) => {
      const e = local + '@' + _dots(' ' + dom + ' ').trim();
      return _valid(e) ? e : m;
    });
    return t;
  }

  /** HTML with Cloudflare-protected addresses decoded, then the text disguises. */
  function revealHtml(html) {
    let h = String(html == null ? '' : html);
    if (!h) return h;
    // The protected link: its href carries the encoded address.
    h = h.replace(/(href\s*=\s*["'])[^"']*\/cdn-cgi\/l\/email-protection#([0-9a-f]+)(["'])/gi,
      (m, a, hex, b) => { const e = decodeCf(hex); return e ? a + 'mailto:' + e + b : m; });
    // The protected text: an element carrying data-cfemail.
    h = h.replace(/<([a-z]+)\b[^>]*\bdata-cfemail\s*=\s*["']([0-9a-f]+)["'][^>]*>[\s\S]*?<\/\1>/gi,
      (m, tag, hex) => decodeCf(hex) || m);
    return revealText(h);
  }

  /** Addresses a live page hides: Cloudflare elements and links. */
  function fromDocument(doc) {
    const out = [];
    try {
      const ctx = (el) => String(((el.parentElement && el.parentElement.textContent) || '')).replace(/\s+/g, ' ').trim().slice(0, 200);
      for (const el of doc.querySelectorAll('[data-cfemail]')) {
        const e = decodeCf(el.getAttribute('data-cfemail'));
        if (e) out.push({ email: e, context: ctx(el), source: 'mailto' });
      }
      for (const a of doc.querySelectorAll('a[href*="/cdn-cgi/l/email-protection#"]')) {
        const e = decodeCf((a.getAttribute('href') || '').split('#')[1]);
        if (e) out.push({ email: e, context: ctx(a), source: 'mailto' });
      }
    } catch (e) {}
    return out;
  }

  const api = { decodeCf, revealText, revealHtml, fromDocument };
  global.EmailReveal = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
