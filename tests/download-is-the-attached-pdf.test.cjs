// The Download button hands out the PDF that was attached, never the Word copy (PDF only, Max 3 Dec 2026).
const fs = require('fs'); const assert = require('assert');
const src = fs.readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
const a = src.indexOf('  async downloadDocument(type) {'); const body = src.slice(a, a + 9000);
assert(!/generatedDocuments\.(cv|cover)Docx\b(?!FileName)/.test(body) && !/wordprocessingml/.test(body), 'no Word copy is ever downloaded (PDF only, 14 Dec 2026)');
const cached = body.indexOf('THE DOWNLOAD IS THE ATTACHED PDF'); const server = body.indexOf('functions/v1/generate-pdf');
assert(cached > 0 && cached < server, 'cached attached PDF served before any server rebuild');
assert(!/Stored CV\+cover DOCX/.test(src), 'log no longer says DOCX-only attach');
console.log('download-is-the-attached-pdf: 3 passed');
