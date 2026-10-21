const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json')));
const errors = [];
for (const file of ['apollo-browser.js', 'contact-enrichment.js']) {
  if (!fs.existsSync(path.join(root, file))) errors.push(`Missing background lookup module: ${file}`);
  else if (spawnSync(process.execPath, ['--check', path.join(root, file)]).status) errors.push(`Invalid background lookup module: ${file}`);
}
if (manifest.description.length > 132) errors.push('Manifest description exceeds 132 characters');
const files = ['autofill-core.js', 'autofill-runner.js', 'autofill-controller.js', 'followup-email.js', manifest.background.service_worker, manifest.action.default_popup, ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(c => [...(c.js || []), ...(c.css || [])])];
for (const group of manifest.web_accessible_resources || []) {
  for (const file of group.resources) if (!file.includes('*')) files.push(file);
}
// Scripts injected at run time (chrome.scripting files: [...] and the
// *_FILES lists). They need no web_accessible_resources entry, which
// would only let every website see that Job Genie is installed, but
// they must exist and parse.
for (const f of fs.readdirSync(root)) {
  if (!f.endsWith('.js')) continue;
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of src.matchAll(/(?:\bfiles:\s*|_FILES\s*=\s*)\[([^\]]*)\]/g)) {
    for (const q of m[1].matchAll(/['"]([\w./-]+\.js)['"]/g)) files.push(q[1]);
  }
}
// EVERY PAGE THE EXTENSION SHIPS, NOT JUST THE POPUP.
//
// manifest.json and popup.html are different loaders, and so is every
// other page: a module referenced by one is not loaded by the others.
// Checking only the popup left daily-job-search.html free to reference a
// script that was never packaged, which is a blank page at run time and
// nothing at all at build time.
const pages = new Set([manifest.action.default_popup]);
for (const f of fs.readdirSync(root)) if (f.endsWith('.html')) pages.add(f);
for (const page of pages) {
  if (!fs.existsSync(path.join(root, page))) continue;
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const match of html.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)) files.push(match[1]);
}
for (const file of new Set(files)) {
  if (!fs.existsSync(path.join(root, file))) errors.push(`Missing packaged resource: ${file}`);
  else if (file.endsWith('.js')) {
    const result = spawnSync(process.execPath, ['--check', path.join(root, file)], {encoding: 'utf8'});
    if (result.status) errors.push(result.stderr);
  }
}
// EVERY SITE THE EXTENSION RUNS ON, IT IS ALSO PERMITTED ON.
//
// A content_scripts match makes the scripts inject. It does not grant
// the extension privileged access to that origin: a fetch from the
// background or the popup to a host with no host_permissions entry is
// an ordinary cross-origin request and fails on most ATS.
//
// Twenty of them were in that state, adp.com among them, which is how a
// platform can look supported -- its scripts loading, its entry present
// in ats-platforms.js -- while anything the extension tries to read back
// from the site is refused. Silent, per-platform, and invisible until
// someone applies there.
{
  const hostOf = (v) => String(v).replace(/^https?:\/\//, '').split('/')[0];
  const covers = (perm, match) => {
    // <all_urls> is not a host pattern and does not survive hostOf, but
    // it grants every origin there is. Without this the check reported
    // real permissions as missing, which is the same noise as missing a
    // real gap: both teach you to ignore it.
    if (String(perm).trim() === '<all_urls>') return true;
    const p = hostOf(perm); const m = hostOf(match);
    if (p === '*' || p === m) return true;
    return p.startsWith('*.') && (m === p.slice(2) || m.endsWith('.' + p.slice(2)));
  };
  const granted = manifest.host_permissions || [];
  // LinkedIn is deliberately absent. Its content scripts run, but a host
  // permission there carries cookie access to a signed-in session, and
  // the owner of this extension drew a line around that account. Adding
  // it is a decision, not a tidy-up.
  const EXEMPT = [/linkedin\.com/];
  for (const group of manifest.content_scripts || []) {
    for (const match of group.matches || []) {
      if (!/^https?:/.test(match)) continue;
      if (EXEMPT.some((re) => re.test(match))) continue;
      if (!granted.some((perm) => covers(perm, match))) {
        errors.push(`content_scripts matches ${match} with no host_permissions entry covering it`);
      }
    }
  }
}

if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`Manifest and ${new Set(files).size} entry-point resources passed.`);
if (/YOUR_/.test(manifest.oauth2?.client_id || '')) {
  console.warn('Release blocker: configure Gmail OAuth client ID or remove OAuth-dependent features before store submission.');
  if (process.argv.includes('--strict')) process.exitCode = 1;
}
