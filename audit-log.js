// THE AUDIT LOG: ONE RECORD OF WHAT EVERY PART OF JOB GENIE DID.
//
// The popup, the side panel, the background worker, the page scripts and
// the apply engines each wrote to their own console, and a console is
// gone the moment its page or worker closes. So "it did not attach" or
// "it stopped" could not be traced afterwards. This file is loaded first
// in every one of them and keeps, in one list in extension storage:
//
//   - every console warning and error Job Genie writes (the code already
//     says "...failed" wherever something goes wrong),
//   - every uncaught error and rejected promise, with its stack,
//   - the steps code records on purpose with JGAudit.event(...).
//
// Each entry has the time, which part wrote it (popup, panel, background,
// page), the site, the tab where known, and the version. Passwords,
// tokens and API keys never reach it. The newest 3000 entries are kept.
// Settings > Audit shows them and exports everything in one file.
(function (root) {
  'use strict';
  if (root.JGAudit) return;

  const KEY = 'jg_audit';
  const MAX = 3000;
  const MAX_STR = 600;
  const SECRET_KEY = /(pass(word)?|token|api_?key|secret|authorization|credential|bearer|refresh|cookie|sealed)/i;
  const SECRET_VAL = /^(Bearer\s+|ya29\.|sk-[A-Za-z0-9_-]{10,}|eyJ[A-Za-z0-9_-]{10,})/;

  const where = (() => {
    try {
      if (typeof window === 'undefined') return 'background';
      const href = String(location.href || '');
      if (/^chrome-extension:/.test(href)) {
        if (/[?&]view=panel\b/.test(href)) return 'panel';
        if (/popup\.html/.test(href)) return /followupTab=/.test(href) ? 'follow-up runner' : (/bulk/.test(href) ? 'bulk runner' : 'popup');
        return href.split('/').pop().split('?')[0].replace(/\.html$/, '');
      }
      return 'page';
    } catch (e) { return 'unknown'; }
  })();
  const version = (() => { try { return chrome.runtime.getManifest().version; } catch (e) { return ''; } })();
  const site = () => { try { return where === 'page' ? location.hostname + location.pathname.slice(0, 80) : ''; } catch (e) { return ''; } };

  function redact(v, depth) {
    const d = depth || 0;
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') {
      if (SECRET_VAL.test(v)) return '[hidden]';
      return v.length > MAX_STR ? v.slice(0, MAX_STR) + '... (' + v.length + ' chars)' : v;
    }
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    if (v instanceof Error) return { error: v.message, stack: String(v.stack || '').split('\n').slice(0, 6).join('\n') };
    if (d > 3) return '[...]';
    if (Array.isArray(v)) return v.slice(0, 20).map((x) => redact(x, d + 1));
    if (typeof v === 'object') {
      const out = {};
      for (const k of Object.keys(v).slice(0, 40)) out[k] = SECRET_KEY.test(k) ? '[hidden]' : redact(v[k], d + 1);
      return out;
    }
    return String(v);
  }
  const text = (args) => args.map((a) => (typeof a === 'string' ? a : (() => { try { return JSON.stringify(redact(a)); } catch (e) { return String(a); } })())).join(' ');

  // Written in batches, so a burst of warnings is one storage write.
  let queue = [];
  let timer = null;
  function flush() {
    timer = null;
    const batch = queue; queue = [];
    if (!batch.length) return;
    write(batch, 0);
  }
  // TWO PARTS WRITING AT ONCE LOST EACH OTHER'S LINES (24 Dec 2026): the
  // popup and the background both read the list, both added to it, and the
  // second save dropped the first one's entry. The extension's own pages take
  // turns; a job page cannot share that turn, so every writer also looks
  // again and puts back what is missing.
  const locks = (() => { try { return where !== 'page' && typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request ? navigator.locks : null; } catch (e) { return null; } })();
  function append(batch) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY], (r) => {
          const had = (r && r[KEY]) || [];
          const ids = new Set(had.map((x) => x && x.id));
          const list = had.concat(batch.filter((x) => !ids.has(x.id)));
          list.sort((a, b) => a.at - b.at);
          chrome.storage.local.set({ [KEY]: list.length > MAX ? list.slice(list.length - MAX) : list }, () => resolve());
        });
      } catch (e) { resolve(); }
    });
  }
  function write(batch, tries) {
    const done = locks ? locks.request('jg_audit', () => append(batch)).catch(() => append(batch)) : append(batch);
    done.then(() => {
      if (tries >= 4) return;
      setTimeout(() => {
        try {
          chrome.storage.local.get([KEY], (r) => {
            const list = (r && r[KEY]) || [];
            if (!list.length) return;                       // cleared by the owner since
            const ids = new Set(list.map((x) => x && x.id));
            const oldest = list.length >= MAX ? list[0].at : 0;
            const lost = batch.filter((x) => !ids.has(x.id) && x.at >= oldest);
            if (lost.length) write(lost, tries + 1);
          });
        } catch (e) {}
      }, 150 + Math.random() * 350);
    });
  }
  function push(level, area, what, details) {
    try {
      const msg = String(what == null ? '' : what);
      // Never record a write about this log itself.
      if (/\bjg_audit\b/.test(msg)) return;
      queue.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: Date.now(), level, where, area: String(area || ''), what: msg.slice(0, MAX_STR), details: details === undefined ? undefined : redact(details), site: site(), v: version });
      if (!timer) timer = setTimeout(flush, 700);
      if (queue.length > 200) { clearTimeout(timer); flush(); }
    } catch (e) {}
  }

  /** A step worth keeping: JGAudit.event('attach', 'CV attached', { file }). */
  function event(area, what, details, level) { push(level || 'info', area, what, details); }

  // Every warning and error Job Genie writes to a console.
  try {
    const c = root.console;
    for (const lvl of ['warn', 'error']) {
      const orig = c[lvl] && c[lvl].bind(c);
      if (!orig || orig.__jgAudit) continue;
      const wrapped = function (...args) {
        try {
          const first = String(args[0] == null ? '' : args[0]);
          const m = /^\s*\[([^\]]{2,40})\]\s*(.*)$/.exec(first);
          push(lvl === 'warn' ? 'warning' : 'error', m ? m[1] : 'console', text([m ? m[2] : first].concat(args.slice(1))));
        } catch (e) {}
        return orig(...args);
      };
      wrapped.__jgAudit = true;
      c[lvl] = wrapped;
    }
  } catch (e) {}

  // Uncaught errors and rejected promises, with where they came from.
  try {
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('error', (e) => {
        // On a job site, only errors from Job Genie's own files.
        if (where === 'page' && !(e && /chrome-extension:/.test(String(e.filename || '')))) return;
        push('error', 'crash', (e && e.message) || 'Uncaught error', { file: String((e && e.filename) || '').split('/').pop(), line: e && e.lineno, stack: e && e.error && String(e.error.stack || '').split('\n').slice(0, 6).join('\n') });
      });
      root.addEventListener('unhandledrejection', (e) => {
        const r = e && e.reason;
        const stack = String((r && r.stack) || '');
        if (where === 'page' && !/chrome-extension:/.test(stack)) return;
        push('error', 'crash', 'Unhandled promise: ' + ((r && r.message) || String(r)), { stack: stack.split('\n').slice(0, 6).join('\n') });
      });
    }
  } catch (e) {}

  function read() {
    return new Promise((resolve) => {
      try { chrome.storage.local.get([KEY], (r) => resolve((r && r[KEY]) || [])); } catch (e) { resolve([]); }
    });
  }
  function clear() { return new Promise((resolve) => { try { chrome.storage.local.set({ [KEY]: [] }, () => resolve(true)); } catch (e) { resolve(false); } }); }

  root.JGAudit = { event, read, clear, flush, redact, KEY, MAX, where };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.JGAudit;
  // A page script starts in every frame of every job page: only its
  // warnings, errors and steps are kept, not each start.
  if (where !== 'page' && where !== 'audit') push('info', 'start', where + ' started');
})(typeof globalThis !== 'undefined' ? globalThis : this);
