// THE LETTER IS SIGNED, AND IT NAMES THE JOB.
//
// 23 letters auto-apply sent, read side by side, were one letter with the
// nouns swapped: "the role on your team" to named employers, "my
// engineering background" to sales and product jobs, AWS and Kubernetes
// certifications in a letter for sanitary products, "I'm" and "I am" in
// alternate sentences, a closing that asked for nothing, and once "Your
// employer's name and role details did not come through" sent to
// Checkout.com. They also went out unsigned. This pins the fixes: the
// Block template and your signature (typed, drawn or uploaded, Settings >
// Cover letter) in the DOCX and the PDF, and a letter that names the job.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const DG = require(path.join(DIR, 'docx-generator.js'));
const TP = require(path.join(DIR, 'text-pdf.js'));
require(path.join(DIR, 'plain-wording.js'));
const CP = require(path.join(DIR, 'cv-polish.js'));
// The DOCX is a stored (uncompressed) zip, so its parts read straight out
// of the local file headers, with nothing to install.
function readZip(buf) {
  const out = {};
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const size = buf.readUInt32LE(i + 18), nameLen = buf.readUInt16LE(i + 26), extra = buf.readUInt16LE(i + 28);
    const name = buf.slice(i + 30, i + 30 + nameLen).toString('utf8');
    const start = i + 30 + nameLen + extra;
    out[name] = buf.slice(start, start + size);
    i = start + size;
  }
  return out;
}

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const sig = (size) => ({ png: PNG, jpg: JPG, w: 600, h: 120, size, align: 'left' });

const LETTER = ['Maxmilliam Okafor', 'Senior Data Analyst', 'Dublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com', '',
  '24 October 2026', '', 'Dear Hiring Manager,', '', 'I am applying for the Senior Data Analyst role at Checkout.com.', '',
  'At Citi, I cut month end reporting from nine working days to three.', '', 'Kind regards,', '', 'Maxmilliam Okafor'].join('\n');

(async () => {
  const unzip = async (b64) => { const z = readZip(Buffer.from(b64, 'base64')); const files = Object.keys(z);
    return { files, xml: z['word/document.xml'].toString('utf8'), rels: z['word/_rels/document.xml.rels'].toString('utf8'), types: z['[Content_Types].xml'].toString('utf8') }; };

  // ---- the Block template, signed
  const signed = DG.fromCoverLetterText(LETTER, { name: 'x', style: { template: 'block', signature: sig('M') } });
  const d = await unzip(signed.base64);
  // Kind regards, / a blank line / your typed name / a small gap / the signature.
  const paras = d.xml.replace(/<w:p>/g, '\n<w:p>').split('\n').filter((p) => p.startsWith('<w:p>'));
  const at = paras.findIndex((p) => /Kind regards,/.test(p));
  const tail = paras.slice(at, at + 4);
  t('the sign-off, a blank line, your typed name, then the signature under it', tail.length === 4 && !/<w:t/.test(tail[1]) && /Maxmilliam Okafor<\/w:t>/.test(tail[2]) && /<w:drawing>/.test(tail[3]) && !/<w:drawing>/.test(paras.slice(0, at + 3).join('')), tail.map((p) => (/<w:drawing>/.test(p) ? '[signature]' : (p.match(/<w:t[^>]*>([^<]*)/) || ['', ''])[1] || '[blank]')).join(' / '));
  t('a small gap between the name and the signature', /w:after="180"/.test(tail[2]), tail[2].slice(0, 200));
  t('...as a picture part the letter links to', d.files.includes('word/media/signature.png') && /relationships\/image" Target="media\/signature.png"/.test(d.rels) && /image\/png/.test(d.types), d.files.join());
  t('the signature sits in the line of text (inline), never floating where a viewer could move it', /<wp:inline /.test(d.xml) && !/<wp:anchor|<w:pict|<v:shape/.test(d.xml), 'floating picture');
  t('a page break never parts the sign-off, the name and the signature', tail.slice(0, 3).every((p) => /<w:keepNext\/>/.test(p)) && /<w:keepLines\/>/.test(tail[3]), 'not kept together');
  const unsignedText = DG.fromCoverLetterText(LETTER, { style: { template: 'block' } }).text;
  t('the text a parser reads is the same with or without the signature', signed.text === unsignedText, signed.text.slice(-40) + ' vs ' + unsignedText.slice(-40));
  t('the name is printed in capitals, and still reads as the name', /<w:caps\/>[\s\S]*?Maxmilliam Okafor/.test(d.xml) && signed.text.startsWith('Maxmilliam Okafor'), signed.text.slice(0, 40));
  t('the job title sits under the name', signed.text.split('\n')[1] === 'Senior Data Analyst', signed.text.split('\n')[1]);
  t('one contact item per line, as a business letter', /\nDublin, Ireland\n\+353 87 426 1508\nmaxokafordev@gmail.com\n/.test(signed.text), signed.text.split('\n').slice(2, 5).join(' / '));
  t('the block letter has no hairline under the header', !/<w:pBdr>/.test(d.xml), 'border found');

  // sizes and the unsigned letter
  const cy = async (size) => { const x = (await unzip(DG.fromCoverLetterText(LETTER, { style: { template: 'block', signature: sig(size) } }).base64)).xml; return +(/<wp:extent cx="\d+" cy="(\d+)"/.exec(x) || [])[1]; };
  const [S, M, L] = [await cy('S'), await cy('M'), await cy('L')];
  t('size S, M and L are three heights', S < M && M < L, [S, M, L].join(' < '));
  const plain = await unzip(DG.fromCoverLetterText(LETTER, { style: { template: 'classic' } }).base64);
  t('no signature saved, no picture and no picture type', !/<w:drawing|image\/png/.test(plain.xml + plain.types) && !plain.files.some((f) => /media\//.test(f)), plain.files.join());
  const cv = await unzip(DG.fromCvText('Max Okafor\nDublin | a@b.com\n\nPROFESSIONAL SUMMARY\nAnalyst.\n').base64);
  t('the CV never carries a picture', !/<w:drawing|image\/png/.test(cv.xml + cv.types), 'picture in CV');
  t('Block is the template until you choose another', (await unzip(DG.fromCoverLetterText(LETTER, {}).base64)).xml.includes('<w:caps/>'), 'classic by default');

  // ---- the PDF a form gets when it refuses DOCX
  const pdf = TP.build(LETTER, { signature: sig('M') });
  t('the PDF letter is signed too', /\/Subtype \/Image[^>]*\/Filter \/DCTDecode/.test(pdf) && /\/Sig Do/.test(pdf) && /\/XObject << \/Sig/.test(pdf), 'no image in the PDF');
  t('...and every word is still text', /\(Kind regards,\) Tj/.test(pdf) && /\(Maxmilliam Okafor\) Tj/.test(pdf), 'text missing');
  t('without a signature the PDF is as before', !/\/Image/.test(TP.build(LETTER)), 'image without a signature');

  // ---- the letter names the job
  const SENT = ['MAXMILLIAM OKAFOR', 'Senior Data Analyst', '+353: 0874261508', 'Maxokafordev@gmail.com', '', 'October 24, 2026', 'Dear Hiring Manager,', '',
    "I'm applying for the open role on your team because I want to put my engineering background to work there. Your employer's name and role details did not come through, so I'm writing from my own record.", '',
    'At Citi, I replaced a 40 tab Excel pack with a Power BI and Tableau suite, and month end reporting fell from nine working days to three.', '',
    "For your team, I'd bring the same habit of finding what slows people down and fixing it properly. I hold an AWS Solutions Architect Professional certification and the CKA, which backs the cloud and reliability side of that work.", '',
    "Thank you for your consideration. I'd be glad to bring this experience to your team.", '', 'Best regards,', 'Maxmilliam Okafor'].join('\n');
  const out = CP.polishLetter(SENT, { name: 'Maxmilliam Okafor', location: 'Dublin, IE', company: 'Checkout.com', jobTitle: 'Senior Data Analyst, People Analytics',
    jobDescription: 'People analytics team. SQL, dashboards, HR data, stakeholder reporting.' });
  t('nothing about details that "did not come through"', !/come through|own record/.test(out), out);
  t('the opening names the job and the employer', /I am applying for the Senior Data Analyst role at Checkout\.com\./.test(out), out.split('\n').find((l) => /applying/.test(l)));
  t('...and drops a reason that says nothing about the job', !/put my .*background to work/.test(out), out.split('\n').find((l) => /applying/.test(l)));
  t('"For your team" becomes the employer', /At Checkout\.com, I would bring the same habit/.test(out), out);
  t('certifications the job never asks for are left out', !/AWS|CKA|certif/i.test(out.split('Dear')[1]), out);
  t('one register: no contractions', !/\b(?:I['’]m|I['’]d|I['’]ve|I['’]ll)\b/.test(out.split('Dear')[1]), out);
  t('the closing asks for a call about the job', /Thank you for considering my application\. I would welcome a short call about the Senior Data Analyst role and how I could help Checkout\.com\./.test(out), out);
  t('the header: your location written in full, the email in lower case', /\nDublin, Ireland\n/.test(out) && /\nmaxokafordev@gmail\.com\n/.test(out), out.split('\n').slice(0, 6).join(' / '));

  // the job decides what stays
  const mk = (body, o) => CP.polishLetter(['Max Okafor', 'a@b.com', '', 'Dear Hiring Manager,', '', body, '', 'Best regards,', 'Max Okafor'].join('\n'), Object.assign({ name: 'Max Okafor' }, o));
  const cert = "For your team, I would build reliable systems. I hold the AWS Solutions Architect Professional and CKA certifications, and I've led architecture across cloud and data work.";
  t('a sales job: the certification goes, the rest of the sentence stays', (() => { const r = mk(cert, { company: 'ROCKEN', jobTitle: 'Sales Consultant', jobDescription: 'Sell sanitary products to customers and installers.' }); return !/AWS|CKA/.test(r) && /I have led architecture across cloud and data work\./.test(r); })(), mk(cert, { company: 'ROCKEN', jobTitle: 'Sales Consultant', jobDescription: 'Sell sanitary products.' }));
  t('a cloud job: the certification stays', /AWS Solutions Architect Professional/.test(mk(cert, { company: 'Volter', jobTitle: 'Full-stack Engineer', jobDescription: 'Python services on AWS.' })), 'dropped');
  t('"engineering role" is not said to a product job', !/engineering/.test(mk('I am applying for the engineering role on your team. I bring my engineering experience.', { company: 'SumUp', jobTitle: 'Senior Product Manager - Consumer Lifecycle', jobDescription: 'product lifecycle' })), 'still engineering');
  t('...and the title is the short one a person says', /the Senior Product Manager role at SumUp\./.test(mk('I am applying for the engineering role on your team.', { company: 'SumUp', jobTitle: 'Senior Product Manager - Consumer Lifecycle' })), 'long title');
  t('a recruiter\'s stand-in is never written as the employer', !/at An innovative/.test(mk('I am applying for the role on your team.', { company: 'An innovative consumer intelligence business', jobTitle: 'Data Engineer' })), 'stand-in used');
  t('a closing that already asks for a call is not asked twice', (mk('Thank you for your consideration. I am available for a call whenever suits you.', { company: 'Acme', jobTitle: 'Analyst' }).match(/call/g) || []).length === 1, 'two asks');

  // ---- Settings > Cover letter
  const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
  t('Settings has the template and signature panel', /id="letterStyleSetting"/.test(html) && /<script src="letter-style.js"><\/script>/.test(html), 'missing');
  const ls = fs.readFileSync(path.join(DIR, 'letter-style.js'), 'utf8');
  t('type, draw and upload, with size, alignment and accent', /\['type', 'Type'\], \['draw', 'Draw'\], \['upload', 'Upload'\]/.test(ls) && /\['S', 'Small'\], \['M', 'Medium'\], \['L', 'Large'\]/.test(ls) && /type: 'color'/.test(ls), 'missing');
  t('the script fonts ship with the extension, with their licence', ['GreatVibes-Regular.woff2', 'Allura-Regular.woff2', 'AlexBrush-Regular.woff2', 'OFL.txt'].every((f) => fs.existsSync(path.join(DIR, 'fonts', f))), 'missing font');
  t('every letter builder reads the saved style', /jg_letter_style/.test(fs.readFileSync(path.join(DIR, 'docx-generator.js'), 'utf8')) && /getLetterStyle/.test(fs.readFileSync(path.join(DIR, 'content.js'), 'utf8')), 'not wired');

  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
