// THE POPUP'S OWN TOOLS OPEN INSIDE THE POPUP.
//
// Bulk Apply, Daily Job Search, the debug console and the audit each
// opened a browser tab of their own (11 Nov: "my extension is opening
// random tabs, it is meant to stay as a popup"). They are pages of this
// extension, so they are shown here instead: a sheet over the popup with
// a Back button, and the popup made wider while one is open so a page
// built for a full tab has room.
//
// Nothing about the pages changes: the same file, the same scripts, the
// same storage. What they do in the background carries on when the popup
// closes, and is there when the sheet is opened again.
//
// window.JGSheet = { open, close, debug, page, isOpen }
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;

  const PAGES = {
    bulk: { title: 'Bulk Apply', file: 'bulk-apply.html' },
    daily: { title: 'Daily Job Search', file: 'daily-job-search.html' },
    audit: { title: 'Audit', file: 'audit.html' },
    console: { title: 'Debug console', file: 'debug-settings.html' },
  };
  const urlOf = (file) => {
    try { return root.chrome.runtime.getURL(file); } catch (e) { return file; }
  };
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  let sheet = null, restore = [], lastFocus = null;

  function close() {
    if (!sheet) return;
    for (const back of restore) { try { back(); } catch (e) {} }
    restore = [];
    sheet.remove();
    sheet = null;
    doc.documentElement.classList.remove('jg-sheet-open');
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  /**
   * open({ title, views: [{ label, file } | { label, node, onShow }] })
   * One view: just the page. Several: a row of buttons to switch.
   */
  function open(opts) {
    close();
    const views = (opts && opts.views) || [];
    if (!views.length) return;
    lastFocus = doc.activeElement;
    sheet = el('div', 'jg-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', opts.title || 'Job Genie');
    const head = el('div', 'jg-sheet-head');
    const back = el('button', 'jg-sheet-back', '‹ Back');
    back.type = 'button';
    back.addEventListener('click', close);
    head.append(back, el('span', 'jg-sheet-title', opts.title || ''));
    const body = el('div', 'jg-sheet-body');
    const panes = views.map((v) => {
      const pane = el('div', 'jg-sheet-pane');
      if (v.node) {
        // An element of the popup itself: lent to the sheet, and put back
        // exactly where it was when the sheet closes.
        const mark = doc.createComment('jg-sheet');
        const wasHidden = v.node.classList.contains('hidden');
        v.node.parentNode.insertBefore(mark, v.node);
        pane.appendChild(v.node);
        v.node.classList.remove('hidden');
        restore.push(() => { if (wasHidden) v.node.classList.add('hidden'); mark.parentNode.insertBefore(v.node, mark); mark.remove(); });
      }
      body.appendChild(pane);
      return pane;
    });
    const show = (i) => {
      panes.forEach((p, n) => { p.hidden = n !== i; });
      const v = views[i];
      // A page is loaded the first time it is shown, not before.
      if (v.file && !panes[i].firstChild) {
        const frame = el('iframe', 'jg-sheet-frame');
        frame.title = v.label || opts.title || '';
        // "Back to main" inside the page means this popup: close the sheet
        // instead of loading a second popup inside the frame.
        frame.addEventListener('load', () => {
          try {
            const inner = frame.contentDocument;
            if (/(?:^|\/)popup\.html$/.test(frame.contentWindow.location.pathname)) { close(); return; }
            inner.querySelectorAll('a[href="popup.html"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); close(); }));
          } catch (e) { /* a page that cannot be read is left alone */ }
        });
        frame.src = urlOf(v.file);
        panes[i].appendChild(frame);
      }
      if (typeof v.onShow === 'function') { try { v.onShow(); } catch (e) {} }
      seg && [...seg.children].forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    };
    let seg = null;
    if (views.length > 1) {
      seg = el('div', 'jg-seg jg-sheet-seg');
      seg.setAttribute('role', 'group');
      views.forEach((v, i) => {
        const b = el('button', '', v.label);
        b.type = 'button';
        b.addEventListener('click', () => show(i));
        seg.appendChild(b);
      });
      head.appendChild(seg);
    }
    sheet.append(head, body);
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    doc.body.appendChild(sheet);
    doc.documentElement.classList.add('jg-sheet-open');
    show(Math.max(0, Math.min(views.length - 1, opts.start || 0)));
    try { back.focus(); } catch (e) {}
  }

  /** One of the extension's own pages, by name. */
  function page(name) {
    const p = PAGES[name];
    if (!p) return;
    open({ title: p.title, views: [{ label: p.title, file: p.file }] });
  }

  /** Debug: the report for this run and the console, in one place. */
  function debug(start) {
    const report = doc.getElementById('debugReportPanel');
    const views = [];
    if (report) {
      views.push({ label: 'Report', node: report, onShow: () => {
        const app = root.atsTailor;
        if (app && typeof app.showDebugReport === 'function') { try { app.showDebugReport(); } catch (e) {} }
      } });
    }
    views.push({ label: 'Console', file: PAGES.console.file });
    open({ title: 'Debug', views, start: start === 'console' ? views.length - 1 : 0 });
  }

  root.JGSheet = { open, close, debug, page, isOpen: () => !!sheet, PAGES };
})(typeof window !== 'undefined' ? window : globalThis);
