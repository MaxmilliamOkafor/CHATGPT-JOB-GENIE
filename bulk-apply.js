/* Bulk Apply - dashboard.
 *
 * A view of the queue the background worker runs. It never runs a job
 * itself: it sends requests to the worker and redraws whenever the queue
 * in storage changes, so closing this page loses nothing. */
(function () {
  'use strict';
  const Q = window.BulkQueue;
  const $ = (id) => document.getElementById(id);
  let state = Q.empty();
  let filter = 'all';
  let liveStep = null;          // what the runner is doing on the running job

  const FILTERS = [
    ['all', 'All'], ['queued', 'Waiting'], ['submitted', 'Submitted'], ['ready', 'Ready to submit'], ['needs-you', 'Needs you'],
    ['failed', 'Failed'], ['skipped', 'Skipped'],
  ];

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; resolve(r || {}); });
      } catch (e) { resolve({ error: e.message }); }
    });
  }

  async function load() {
    try { state = Q.normalise((await chrome.storage.local.get([Q.STORAGE_KEY]))[Q.STORAGE_KEY]); } catch (e) { state = Q.empty(); }
    render();
  }

  function say(msg, cls) {
    const el = $('addStatus');
    el.textContent = msg || '';
    el.className = 'hint' + (cls ? ' ' + cls : '');
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
  }

  // ---- add
  async function addText(text, source) {
    const jobs = Q.jobsFromText(text);
    if (!jobs.length) { say('No job links found. Each job link starts with http:// or https://.', 'error'); return; }
    const r = await send({ action: 'JG_BULK_ADD', items: jobs.map((j) => ({ url: j.url, title: j.title || '', company: j.company || '', source })) });
    if (r.error) { say('Could not add: ' + r.error, 'error'); return; }
    const bits = [r.added + ' job' + (r.added === 1 ? '' : 's') + ' added'];
    if (r.already) bits.push(r.already + ' already applied to (marked Skipped)');
    if (r.duplicates) bits.push(r.duplicates + ' already in the queue');
    say(bits.join(', ') + '.', r.added ? 'ok' : '');
    $('urls').value = '';
  }

  // ---- settings the run depends on, shown where the run is started
  async function renderSettings() {
    const box = $('settingsStrip');
    let cfg = {};
    try { cfg = await chrome.storage.local.get(['autofill_enabled', 'followup_enabled', 'ats_session', 'jg_auto_submit']); } catch (e) {}
    box.textContent = '';
    const line = (label, on, onText, offText) => {
      const d = el('div', '', label + ': ');
      d.appendChild(el('span', on ? 'on' : 'off', on ? onText : offText));
      box.appendChild(d);
    };
    line('Logged in', !!(cfg.ats_session && cfg.ats_session.access_token), 'Yes', 'No, log in from the popup first');
    line('Follow-up email', cfg.followup_enabled !== false, 'On', 'Off');
  }

  // ---- render
  function render() {
    const c = Q.counts(state);
    const run = state.run || {};
    const running = run.state === 'running';
    const paused = run.state === 'paused';

    $('startBtn').textContent = paused ? 'Resume' : 'Start';
    $('startBtn').disabled = running || !c.queued;
    $('pauseBtn').disabled = !running;
    $('skipBtn').disabled = !run.currentId;
    $('stopBtn').disabled = !(running || paused);

    const done = c.submitted + c.ready + c['needs-you'] + c.failed + c.skipped;
    const total = c.total;
    $('progressFill').style.width = total ? Math.round((done / total) * 100) + '%' : '0';
    const current = run.currentId ? Q.find(state, run.currentId) : null;
    let line;
    if (current) line = 'Working on ' + (current.title || hostOf(current.url)) + (current.company ? ' at ' + current.company : '') + '. ' + c.queued + ' waiting.';
    else if (running) line = 'Starting the next job...';
    else if (paused) line = 'Paused. ' + c.queued + ' waiting. The job in progress was allowed to finish.';
    else if (total) line = done + ' of ' + total + ' done. ' + c.submitted + ' submitted, ' + c.ready + ' ready to submit, ' + c['needs-you'] + ' need you.';
    else line = 'Nothing running.';
    if (running && c.queued) {
      const avg = averageMinutes();
      if (avg) line += ' About ' + Math.max(1, Math.round(avg * (c.queued + (current ? 0.5 : 0)))) + ' min left.';
    }
    $('runLine').textContent = line;

    renderFilters(c);
    renderTable();
  }

  function averageMinutes() {
    const times = state.jobs.filter((j) => j.startedAt && j.finishedAt && j.status !== 'skipped')
      .map((j) => (j.finishedAt - j.startedAt) / 60000).filter((m) => m > 0 && m < 30);
    if (!times.length) return 0;
    return times.reduce((a, b) => a + b, 0) / times.length;
  }

  function renderFilters(c) {
    const box = $('filters');
    box.textContent = '';
    for (const [key, label] of FILTERS) {
      const n = key === 'all' ? c.total : (c[key] || 0) + (key === 'queued' ? c.running : 0);
      if (key !== 'all' && !n) continue;
      const b = el('button', 'filter', label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', filter === key ? 'true' : 'false');
      b.appendChild(el('span', 'n', String(n)));
      b.addEventListener('click', () => { filter = key; render(); });
      box.appendChild(b);
    }
  }

  function scoreClass(n) { return n >= 85 ? 'high' : n >= 65 ? 'mid' : 'low'; }

  function renderTable() {
    const body = $('jobsBody');
    body.textContent = '';
    const rows = state.jobs.filter((j) => filter === 'all' || j.status === filter || (filter === 'queued' && j.status === 'running'));
    for (const j of rows) {
      const tr = document.createElement('tr');

      const tdS = el('td');
      tdS.appendChild(el('span', 'badge b-' + j.status, Q.STATUS[j.status] || j.status));
      tr.appendChild(tdS);

      const tdJ = el('td');
      tdJ.appendChild(el('div', 'job-title', j.title || hostOf(j.url)));
      const sub = el('div', 'job-sub');
      if (j.company) sub.append(j.company + ' · ');
      const a = el('a', '', hostOf(j.url));
      a.href = j.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      sub.appendChild(a);
      tdJ.appendChild(sub);
      if (j.status === 'running' && liveStep && liveStep.jobId === j.id && Date.now() - liveStep.at < 10 * 60 * 1000) {
        tdJ.appendChild(el('div', 'step', liveStep.text));
      } else if (j.reason) tdJ.appendChild(el('div', 'reason', j.reason));
      tr.appendChild(tdJ);

      const tdM = el('td', 'num');
      if (typeof j.matchScore === 'number') tdM.appendChild(el('span', 'score ' + scoreClass(j.matchScore), j.matchScore + '%'));
      else tdM.textContent = '-';
      tr.appendChild(tdM);

      const miss = j.missing || [];
      const tdK = el('td', 'missing', miss.length ? miss.slice(0, 6).join(', ') + (miss.length > 6 ? ' +' + (miss.length - 6) : '') : (typeof j.matchScore === 'number' ? 'None' : '-'));
      if (miss.length > 6) tdK.title = miss.join(', ');
      tr.appendChild(tdK);

      tr.appendChild(el('td', 'fu', j.followup && j.followup.message ? j.followup.message : '-'));

      const tdA = el('td', 'actions');
      const act = (label, fn) => { const b = el('button', 'btn btn-link', label); b.type = 'button'; b.addEventListener('click', fn); tdA.appendChild(b); };
      if ((j.status === 'ready' || j.status === 'needs-you' || (j.status === 'submitted' && j.ownTab)) && j.tabId) {
        act('Open tab', async () => {
          const r = await send({ action: 'JG_BULK_FOCUS', id: j.id });
          if (r.error) window.open(j.url, '_blank', 'noopener');
        });
      }
      if (j.status === 'failed' || j.status === 'needs-you') act('Retry', () => send({ action: 'JG_BULK_REQUEUE', id: j.id }));
      if (j.status === 'skipped') act(j.alreadyApplied ? 'Run anyway' : 'Run', () => send({ action: 'JG_BULK_REQUEUE', id: j.id }));
      if (j.status !== 'running') act('Remove', () => send({ action: 'JG_BULK_REMOVE', id: j.id }));
      tr.appendChild(tdA);

      body.appendChild(tr);
    }
    $('emptyState').hidden = rows.length > 0;
    $('emptyState').textContent = state.jobs.length ? 'No jobs with this status.' : 'No jobs yet. Paste some links on the left.';
    $('exportCsv').disabled = !state.jobs.length;
    $('clearFinished').disabled = !state.jobs.some((j) => Q.FINISHED.has(j.status));
    $('clearAll').disabled = !state.jobs.length || !!state.run.currentId;
  }

  // ---- Find jobs for me: each step, then the result
  function showMatches(p) {
    const box = $('matchesBox');
    const list = $('matchesList');
    const rows = (p.top || []).map((m) => Object.assign({ sending: true }, m)).concat(p.more || [])
      .concat((p.left || []).map((m) => Object.assign({ out: true }, m)));
    list.textContent = '';
    box.hidden = !rows.length;
    for (const m of rows) {
      const li = el('li');
      const left = el('div');
      const a = el('a', '', m.title || 'Job');
      if (m.url) { a.href = m.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      left.appendChild(a);
      left.appendChild(el('span', 'where', [m.company, m.location].filter(Boolean).join(' · ')));
      const right = el('div');
      // Left out: why, in the posting's own words.
      if (m.out) {
        left.appendChild(el('span', 'leftout', 'Left out: this job ' + m.why + (m.said ? '. The posting says "' + m.said + '"' : '') + '.'));
        li.className = 'out';
        li.append(left, right);
        list.appendChild(li);
        continue;
      }
      right.appendChild(el('span', 'score ' + (m.fit >= 60 ? 'high' : m.fit >= 45 ? 'mid' : 'low'), m.fit + '% fit'));
      if (m.sending) { right.appendChild(document.createElement('br')); right.appendChild(el('span', 'sending', 'Applying')); }
      li.append(left, right);
      list.appendChild(li);
    }
    $('matchesMore').textContent = p.checked ? 'Checked ' + p.checked + ' employers and ' + (p.openJobs || 0) + ' open jobs.' : '';
  }

  function showAutopilot(p) {
    if (!p) return;
    if (!p.running) showMatches(p);
    const box = $('autopilotBox');
    box.hidden = false;
    box.className = 'autopilot' + (p.running ? '' : (p.ok && p.queued ? ' done' : ' none'));
    $('autopilotText').textContent = p.running ? p.message : (p.message || 'Finished.') + (p.ok && p.queued ? ' The jobs are in the list below.' : '');
    $('findJobs').disabled = !!p.running;
    const stop = $('autopilotStop');
    if (stop) { stop.style.display = p.running ? '' : 'none'; stop.disabled = false; }
  }

  // ---- wire up
  function init() {
    $('addUrls').addEventListener('click', () => addText($('urls').value, 'Pasted'));
    $('importCsv').addEventListener('click', () => $('csvInput').click());
    $('csvInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => addText(String(reader.result || ''), 'CSV');
      reader.readAsText(f);
      e.target.value = '';
    });
    $('findJobs').addEventListener('click', () => {
      showAutopilot({ running: true, message: 'Starting...' });
      send({ action: 'JG_AUTOPILOT_RUN' });
    });
    $('startBtn').addEventListener('click', () => send({ action: state.run.state === 'paused' ? 'JG_BULK_RESUME' : 'JG_BULK_START' }));
    $('pauseBtn').addEventListener('click', () => send({ action: 'JG_BULK_PAUSE' }));
    $('autopilotStop').addEventListener('click', () => {
      $('autopilotStop').disabled = true;
      $('autopilotText').textContent = 'Stopping...';
      Promise.resolve(send({ action: 'JG_AUTOPILOT_STOP' })).then((r) => {
        // Nothing was searching (the browser ended it earlier): clear the line.
        if (r && r.searching === false) chrome.storage.local.set({ jg_autopilot_progress: { running: false, message: 'Stopped.', at: Date.now() } });
      });
    });
    $('skipBtn').addEventListener('click', () => send({ action: 'JG_BULK_SKIP' }));
    $('stopBtn').addEventListener('click', () => {
      if (confirm('Stop the run? The job in progress goes back into the queue.')) { send({ action: 'JG_AUTOPILOT_STOP' }); send({ action: 'JG_BULK_STOP' }); }
    });
    $('exportCsv').addEventListener('click', () => {
      const blob = new Blob([Q.toCsv(state)], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'bulk-apply-results-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
    $('clearFinished').addEventListener('click', () => send({ action: 'JG_BULK_CLEAR_FINISHED' }));
    $('clearAll').addEventListener('click', () => {
      if (confirm('Remove every job from the list?')) send({ action: 'JG_BULK_CLEAR_ALL' });
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[Q.STORAGE_KEY]) {
        state = Q.normalise(changes[Q.STORAGE_KEY].newValue);
        render();
      }
      if (changes.jg_autopilot_progress) showAutopilot(changes.jg_autopilot_progress.newValue);
      if (changes.jg_bulk_step) { liveStep = changes.jg_bulk_step.newValue || null; renderTable(); }
      if (changes.autofill_enabled || changes.followup_enabled || changes.ats_session || changes.jg_auto_submit) renderSettings();
    });
    renderSettings();
    load();
    chrome.storage.local.get(['jg_bulk_step'], (r) => { liveStep = (r && r.jg_bulk_step) || null; renderTable(); });
    // A run started from the popup is already going when this page opens.
    chrome.storage.local.get(['jg_autopilot_progress'], (r) => {
      const p = r && r.jg_autopilot_progress;
      if (p && (p.running || Date.now() - (p.at || 0) < 10 * 60 * 1000)) showAutopilot(p);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
