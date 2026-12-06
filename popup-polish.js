// JOB GENIE, LAUNCH POLISH (Dec 2026): small honesty fixes in the panel.
// A switch's label says its real state ("On" / "Off"), never a fixed word,
// and the Gmail button says Reconnect once Gmail is connected.
(function () {
  'use strict';
  function syncSwitchLabels() {
    document.querySelectorAll('.fu-field').forEach((f) => {
      const box = f.querySelector('.toggle-switch input[type="checkbox"]');
      const lab = f.querySelector('.fu-label');
      if (!box || !lab || !/^(on|off)$/i.test(lab.textContent.trim())) return;
      f.classList.add('jg-switch-row');
      const sw = f.querySelector('.toggle-switch');
      const what = ((sw && sw.getAttribute('aria-label')) || '').replace(/^toggle\s+/i, '');
      if (what) lab.setAttribute('data-what', 'Use ' + what);
      const paint = () => { lab.textContent = box.checked ? 'On' : 'Off'; f.classList.toggle('is-on', box.checked); };
      if (!box.dataset.jgLabel) { box.dataset.jgLabel = '1'; box.addEventListener('change', paint); }
      paint();
    });
  }
  function syncGmailButton() {
    const st = document.getElementById('followupGmailStatus');
    const btn = document.getElementById('followupConnectBtn');
    if (!st || !btn) return;
    const ok = st.classList.contains('is-ok');
    // A saved sign-in Google wants renewed is a reconnect, not a first connect.
    const stale = /sign in again|signed out/i.test(st.textContent);
    const label = ok || stale ? 'Reconnect Gmail' : 'Connect Gmail';
    if (btn.textContent !== label) btn.textContent = label;
    btn.classList.toggle('fu-btn-primary', !ok);
  }
  function run() {
    syncSwitchLabels(); syncGmailButton();
    // Stored settings load after the page: repaint as they arrive.
    try {
      const mo = new MutationObserver(() => { syncGmailButton(); });
      const st = document.getElementById('followupGmailStatus');
      if (st) mo.observe(st, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, characterData: true });
    } catch (e) {}
    [400, 1200, 2500].forEach((ms) => setTimeout(syncSwitchLabels, ms));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  if (typeof module !== 'undefined' && module.exports) module.exports = { syncSwitchLabels, syncGmailButton };
})();
