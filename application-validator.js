/**
 * Job Genie - Application Completeness Validator
 *
 * Original implementation (no third-party code). Inspired by the
 * "mandatory field" concept common to job auto-appliers: an incomplete
 * application is the #1 silent killer of a submission -- ATS forms reject
 * or fail to submit when a required field is empty, and the candidate
 * never finds out why.
 *
 * This module is READ-ONLY with respect to form data: it inspects the
 * current page's form, finds REQUIRED fields that are still empty, and
 * reports them. It never fills, never submits, never clicks. That keeps
 * it completely decoupled from the tailoring + autofill pipelines, so it
 * cannot cause a regression there.
 *
 * Public API (window.ApplicationValidator):
 *   checkRequiredFields()  -> { complete, missing: [{label, type}], total, filled }
 *   summarise(report)      -> short human string for a banner/toast
 */
(function (global) {
  'use strict';

  const TAG = '[JG-Validator]';

  // ---- visibility: a field the user can't see shouldn't be flagged ----
  function _isVisible(el) {
    if (!el) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.type === 'hidden') return false;
    // A DRAWN RADIO OR TICK BOX (Workable, 26 Dec 2026, live): the input is
    // see-through under its picture, so three required Yes/No questions left
    // for you were never listed. Its label on screen is what you click.
    if (/^(?:radio|checkbox)$/i.test(el.type || '')) {
      const core = global.AutofillCore;
      if (core && core.isVisible && core.isVisible(el)) return true;
    }
    // offsetParent is null for display:none (except position:fixed, handled below)
    const style = el.ownerDocument.defaultView.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return true;
  }

  // The document or shadow root a field lives in (fields inside page
  // components have their labels there too).
  function _rootOf(el) {
    try { const r = el.getRootNode && el.getRootNode(); if (r && r.querySelector) return r; } catch (e) {}
    return el.ownerDocument;
  }
  // Fields inside page components (open shadow roots) as well as the page.
  function _deepAll(scope, sel) {
    const core = global.AutofillCore;
    if (core && core.deepQueryAll) return core.deepQueryAll(scope, sel);
    const out = [];
    const walk = (root) => {
      try { out.push(...root.querySelectorAll(sel)); } catch (e) {}
      try { for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); } catch (e) {}
    };
    walk(scope);
    return out;
  }

  // ---- is this field required? Check the many ways ATS platforms mark it ----
  function _isRequired(el) {
    if (el.required) return true;
    if (el.getAttribute('aria-required') === 'true') return true;
    if (el.getAttribute('data-required') === 'true') return true;
    // Asterisk in the associated label is the most common visual convention.
    const label = _findLabel(el);
    if (label && /[*＊]/.test(label)) return true;
    // Greenhouse / Workday / Lever class conventions.
    const cls = (el.className || '') + ' ' + ((el.closest('[class]') || {}).className || '');
    if (/\brequired\b/i.test(cls)) return true;
    return false;
  }

  // An upload widget's icon fallback ("SVGs not supported by this browser.")
  // is not a question (Workable, 22 Dec 2026: listed as one to answer).
  function _noSvgText(t) {
    return String(t || '').replace(/SVGs? (?:are )?not supported by this browser\.?/gi, ' ').replace(/\s+/g, ' ').trim();
  }

  // ---- resolve a human-readable label for a field ----
  function _findLabel(el) {
    // 0. A choice in a group: the group's question, never its first option
    // ("Yes" twice in the list on Pinpoint, 26 Dec 2026).
    if (el.type === 'radio' && el.name) {
      try {
        const core = (typeof AutofillCore !== 'undefined' && AutofillCore) || (typeof window !== 'undefined' && window.AutofillCore);
        const q = core && core.questionFor ? _noSvgText(core.questionFor(el)) : '';
        const own = core && core.optionTextFor ? _noSvgText(core.optionTextFor(el)) : '';
        if (q && q !== own && q !== el.name && q !== el.id && !/^(?:yes|no)$/i.test(q)) return q.slice(0, 300);
      } catch (e) {}
    }
    // 1. <label for="id">
    if (el.id) {
      const lbl = _rootOf(el).querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl && _noSvgText(lbl.textContent)) return _noSvgText(lbl.textContent);
    }
    // 2. wrapping <label>
    const wrap = el.closest('label');
    if (wrap && _noSvgText(wrap.textContent) && !(el.type === 'radio' && el.name && global.AutofillCore)) return _noSvgText(wrap.textContent);
    // 3. aria-label / aria-labelledby
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
    // aria-labelledby can list several ids (Workable: "<label id> <description id>").
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const txt = labelledBy.split(/\s+/).filter(Boolean)
        .map((id) => (_rootOf(el).getElementById && _rootOf(el).getElementById(id)) || el.ownerDocument.getElementById(id))
        .filter(Boolean).map((n) => _noSvgText(n.textContent)).filter(Boolean).join(' ');
      if (txt) return txt;
    }
    // Workable's upload box carries its field name as data-ui="resume".
    const ui = el.getAttribute('data-ui');
    if (el.type === 'file' && ui && /^(resume|cv|cover[_ -]?letter)$/i.test(ui)) return ui.replace(/[_-]/g, ' ').replace(/^./, (c) => c.toUpperCase());
    // 4. preceding label-ish element
    const prev = el.previousElementSibling;
    if (prev && /label|span|div|p/i.test(prev.tagName) && _noSvgText(prev.textContent)) {
      return _noSvgText(prev.textContent).slice(0, 300);
    }
    // 5. The question of the field's group, as the filler reads it: Lever
    // puts it in .application-label beside the field, and the list of
    // questions showed "cards[7a3724c7…][field1]" (JumpCloud, 24 Dec 2026).
    try {
      const lq = el.closest && el.closest('.application-question, [class*="application-question"]');
      const lt = lq && lq.querySelector('.application-label, [class*="application-label"]');
      const t0 = lt && _noSvgText(lt.textContent).replace(/\s*[✱*]\s*$/, '').trim();
      if (t0) return t0.slice(0, 300);
      const core = (typeof AutofillCore !== 'undefined' && AutofillCore) || (typeof window !== 'undefined' && window.AutofillCore);
      if (core) {
        const t = /^(?:radio|checkbox)$/i.test(el.type || '') ? core.questionFor(el) : core.labelFor(el);
        if (t && t !== el.name && t !== el.id && !/^[\w-]+\[[^\]]*\](?:\[[^\]]*\])*$/.test(t)) return _noSvgText(t).slice(0, 300);
      }
    } catch (e) {}
    // 6. placeholder / name as last resort; never a raw field code.
    const ph = (el.getAttribute('placeholder') || '').trim();
    if (ph) return ph;
    const nm = String(el.name || el.id || '').trim();
    if (!nm || /^[\w-]+\[[^\]]*\](?:\[[^\]]*\])*$/.test(nm) || /^[0-9a-f-]{16,}$/i.test(nm)) return 'Unnamed question';
    return nm;
  }

  // ---- React/custom-widget awareness -------------------------------
  // Modern ATS forms (Ashby, Greenhouse React, Lever) render the chosen
  // value OUTSIDE the underlying input: a combobox keeps value="" while a
  // sibling div shows "Ireland"; a file input stays empty while the
  // uploaded filename renders as a chip. Flagging those as "empty" makes
  // the banner cry wolf on correctly-filled forms.
  function _fieldContainer(el) {
    return (
      el.closest('[class*="field" i], [class*="question" i], [class*="form-group" i], [data-qa], fieldset, li') ||
      el.parentElement
    );
  }

  function _comboboxHasRenderedValue(el) {
    if (el.getAttribute('role') !== 'combobox' && !el.getAttribute('aria-autocomplete') &&
        !/combobox|select/i.test(el.className || '')) return false;
    const box = _fieldContainer(el);
    if (!box) return false;
    // react-select style: an element whose class mentions singleValue /
    // selected shows the chosen option's text.
    const valueEl = box.querySelector(
      '[class*="singleValue" i], [class*="single-value" i], [class*="selectedValue" i], [class*="selected-option" i], [class*="multi-value__label" i], [class*="multiValue" i]'
    );
    if (valueEl && valueEl.textContent.trim()) return true;
    // Generic: aria-activedescendant or a non-placeholder rendered value.
    if (el.getAttribute('aria-activedescendant')) return true;
    return false;
  }

  function _fileHasUploadedChip(el) {
    const box = _fieldContainer(el);
    if (!box) return false;
    // An uploaded-file chip renders the filename ("Maxmilliam_CV.docx").
    return /\.(pdf|docx?|txt|rtf)\b/i.test(box.textContent || '');
  }

  // ---- is this field empty / unfilled? ----
  function _isEmpty(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'select') {
      // empty when no option selected or the selected option has no value
      const opt = el.options[el.selectedIndex];
      return !opt || opt.value === '' || /select|choose|--/i.test(opt.textContent || '');
    }
    if (el.type === 'checkbox' || el.type === 'radio') {
      // for a required radio/checkbox GROUP, check if any in the group is checked
      const name = el.name;
      if (name) {
        const group = _rootOf(el).querySelectorAll(
          `input[name="${CSS.escape(name)}"]`
        );
        return ![...group].some((g) => g.checked || !!g.closest('[role="radio"][aria-checked="true"], [role="checkbox"][aria-checked="true"]'));
      }
      return !el.checked;
    }
    if (el.type === 'file') {
      if (el.files && el.files.length > 0) return false;
      // React upload widgets clear the input after processing the file --
      // trust the rendered filename chip.
      return !_fileHasUploadedChip(el);
    }
    if (String(el.value || '').trim()) return false;
    // Custom dropdown/autocomplete whose value lives in React state.
    if (_comboboxHasRenderedValue(el)) return false;
    return true;
  }

  // The required fields still empty, as the elements themselves. Kept
  // apart from checkRequiredFields so its report stays plain data (it is
  // passed between pages); the page guide outlines these.
  function missingElements(root) {
    const doc = root || document;
    const fields = _deepAll(doc, 'input, select, textarea');
    const seenRadioGroups = new Set();
    const out = [];
    let total = 0;
    const core = global.AutofillCore;
    for (const el of fields) {
      // de-dupe radio/checkbox groups by name
      if ((el.type === 'radio' || el.type === 'checkbox') && el.name) {
        if (seenRadioGroups.has(el.name)) continue;
        seenRadioGroups.add(el.name);
      }
      if (!_isVisible(el)) continue;
      if (!_isRequired(el)) continue;
      // A bot trap is not a question: never flagged.
      if (core && core.isTrapField && core.isTrapField(el, _findLabel(el))) continue;
      total++;
      if (_isEmpty(el)) out.push({ el, label: _findLabel(el).replace(/\s+/g, ' ').replace(/\s*[*＊]\s*$/, '').slice(0, 300), type: el.type || el.tagName.toLowerCase() });
    }
    out.total = total;
    return out;
  }

  function checkRequiredFields(root) {
    const found = missingElements(root);
    const total = found.total;
    const missing = found.map((m) => ({ label: m.label, type: m.type }));
    const filled = total - missing.length;

    return {
      complete: missing.length === 0 && total > 0,
      hasForm: total > 0,
      total,
      filled,
      missing,
    };
  }

  function summarise(report) {
    if (!report || !report.hasForm) return '';
    if (report.complete) {
      return `All ${report.total} required fields are filled. Check the form, then submit.`;
    }
    const names = report.missing.slice(0, 5).map((m) => m.label).join(', ');
    const more = report.missing.length > 5 ? ` and ${report.missing.length - 5} more` : '';
    return `${report.missing.length === 1 ? '1 required field is' : report.missing.length + ' required fields are'} still empty: ${names}${more}.`;
  }

  global.ApplicationValidator = { checkRequiredFields, missingElements, summarise, labelOf: _findLabel };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.ApplicationValidator;
  }
  console.log(TAG, 'loaded');
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
