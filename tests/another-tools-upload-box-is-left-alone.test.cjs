// Jobright keeps its own "add a CV" box in the page. Job Genie put each job's
// tailored CV in it; Jobright kept 38 of them as Max's CVs and used the last
// one (another job's) for the next forms (found 27 Dec 2026).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP: jsdom not installed'); process.exit(0); }
const ROOT = process.env.JG_DIR || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8');
function extract(name) {
  const i = src.indexOf('function ' + name + '(');
  if (i === -1) return '';
  let depth = 0, started = false;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') { depth++; started = true; } else if (src[j] === '}') { depth--; if (started && depth === 0) return src.slice(i, j + 1); }
  }
}
const line = (n) => new RegExp('const ' + n + ' = .*;').exec(src)[0];
const body = [extract('_attachedFileNames'), extract('_withoutAttachmentNoise'), extract('_spacedText'), extract('_fieldOwnText'), line('CV_WORDS'), line('LETTER_WORDS'), line('PARSER_BOX'),
  extract('isParserBox'), line('MATCH_BOX'), extract('isMatchBox'), line('PICTURE_WORDS'), extract('isPictureBox'), extract('fileFieldKind'), line('EXTRA_DOCS'),
  extract('isExtraDocumentsBox'), extract('soleCandidate'), extract('othersBox'), extract('isCVField'), extract('isCoverField')].join('\n');
const DRAWER = '<div id="ua-drawer"><div class="ua-sec"><div class="ua-sec-t">Resumes</div><button id="ua-resume-add">Upload Resume</button>'
  + '<input type="file" id="ua-resume-file" accept=".pdf,.doc,.docx,.txt,.rtf" style="display:none"></div></div>';
function page(html) {
  const w = new JSDOM('<!doctype html><html><body>' + html + '</body></html>', { runScripts: 'outside-only' }).window;
  w.eval(fs.readFileSync(path.join(ROOT, 'document-attachments.js'), 'utf8'));
  assert.ok(w.JobGenieAttachments && w.JobGenieAttachments.isForeignUi, 'attachments not loaded');
  const api = w.eval('(function (cvFile, coverFile) {' + body + '\nreturn { isCVField, isCoverField }; })')(null, null);
  return { $: (s) => w.document.querySelector(s), api };
}
test('Jobright\'s own CV box never gets a job\'s CV or letter', () => {
  const { $, api } = page(DRAWER);
  assert.strictEqual(api.isCVField($('#ua-resume-file')), false);
  assert.strictEqual(api.isCoverField($('#ua-resume-file')), false);
});
test('the employer\'s boxes beside it still do', () => {
  const { $, api } = page('<form><div><label for="r">Resume/CV</label><input type="file" id="r"></div><div><label for="c">Cover Letter</label><input type="file" id="c"></div></form>' + DRAWER);
  assert.strictEqual(api.isCVField($('#r')), true);
  assert.strictEqual(api.isCoverField($('#c')), true);
  assert.strictEqual(api.isCVField($('#ua-resume-file')), false);
});
test('a lone unnamed employer box is still taken as the CV with Jobright on the page', () => {
  const { $, api } = page('<form><input type="text" name="n"><input type="file" id="f1"></form>' + DRAWER);
  assert.strictEqual(api.isCVField($('#f1')), true);
});
test('their hidden boxes are not made visible', () => {
  assert.strictEqual((src.match(/input\.offsetParent === null\) \{/g) || []).length, 0);
});
