// A profile-photo upload is never given the CV or the cover letter (Max,
// 7 Dec 2026: "an alert that the file size is too big" when attaching).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const pend = fs.readFileSync(path.join(__dirname, '..', 'pending-attach.js'), 'utf8');
let pass = 0;
const ok = (name, c) => { assert.ok(c, name); pass++; };

// Pull isPictureBox and its helpers out of content.js and run them on stand-in inputs.
const grab = (name) => { const i = src.indexOf('function ' + name + '('); assert.ok(i > 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } return src.slice(i, j + 1); };
const consts = ['const PICTURE_WORDS', 'const CV_WORDS', 'const LETTER_WORDS'].map((k) => { const i = src.indexOf(k); return src.slice(i, src.indexOf('\n', i)); }).join('\n');
const make = new Function('_withoutAttachmentNoise', consts + '\n' + grab('_fieldOwnText') + '\n' + grab('isPictureBox') + '\nreturn isPictureBox;');
const isPictureBox = make((t) => String(t || '').toLowerCase());
const input = (accept, label, name) => ({ labels: [{ textContent: label || '' }], name: name || '', id: '', getAttribute: (k) => (k === 'accept' ? accept : null), closest: () => null });

ok('image-only accept is a picture box', isPictureBox(input('image/*', 'Upload')));
ok('png/jpg list is a picture box', isPictureBox(input('.png,.jpg,.jpeg', 'Attach')));
ok('"Profile photo" label is a picture box', isPictureBox(input('', 'Profile photo')));
ok('"Headshot" label is a picture box', isPictureBox(input('', 'Headshot (optional)')));
ok('a resume box is not', !isPictureBox(input('.pdf,.doc,.docx', 'Resume/CV')));
ok('an unlabelled box is not', !isPictureBox(input('', '')));
ok('images and PDF accepted: not a picture box', !isPictureBox(input('image/*,application/pdf', 'Attachments')));
ok('"Resume or photo of your CV" is not', !isPictureBox(input('', 'Resume (or a photo of your CV)')));
ok('a cover letter box is not', !isPictureBox(input('', 'Cover letter')));
ok('fileFieldKind checks it first', /function fileFieldKind\(input\) \{\n    if \(isPictureBox\(input\)\) return 'picture';/.test(src));
ok('the sole-candidate rule skips picture boxes', /data-ats-tailor-disabled'\) !== '1' && !isPictureBox\(i\)\)/.test(src));
ok('pending attach skips picture boxes, twice', (pend.match(/if \(picture\(el\)\) return '';/g) || []).length === 2 && (pend.match(/&& !picture\(el\)\)/g) || []).length === 2);
console.log('picture-upload-is-never-the-cv: ' + pass + ' passed');
