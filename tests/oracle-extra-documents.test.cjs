// Oracle, Dell (6 Dec 2026): with the CV in its Resume slot, the only upload
// left was "Miscellaneous Documents / Upload attachment", and every pass
// added another copy of the CV there. "I agree to receive updates about new
// job opportunities" was ticked: an opt-in, never a term of applying.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const fs=require('fs'), path=require('path'); const R=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const C=R('content.js');
const src=C.slice(C.indexOf('const EXTRA_DOCS'), C.indexOf('function soleCandidate'));
const { JSDOM } = require('jsdom');
const dom=new JSDOM(`<div><h3>Miscellaneous Documents</h3><p>Add any additional documents.</p><button>UPLOAD ATTACHMENT</button><input type="file" name="attachment-upload" id="a"></div>
<div><label>Resume/CV</label><input type="file" id="cv"></div>`);
const f=new Function('document', src+'; return isExtraDocumentsBox;')(dom.window.document);
t('"Miscellaneous Documents / Upload attachment" is an extra-documents box', f(dom.window.document.getElementById('a')) === true);
t('a Resume/CV box is not', f(dom.window.document.getElementById('cv')) === false);
t('a lone extra-documents box is never taken for the CV', /if \(isExtraDocumentsBox\(inputs\[0\]\)\) return null;/.test(C));
const E=R('apply-engine.js'), A=R('autofill-core.js');
const optIn='I agree to receive updates about new job opportunities.';
const eRe=/marketing\|newsletter\|subscribe\|job alerts\?\|offers\|promotions\|updates about[^/]*\//.exec(E);
t('the consent ticker leaves the job-updates opt-in alone', !!eRe && new RegExp(eRe[0].slice(0,-1),'i').test(optIn), eRe&&eRe[0]);
t('so does the form filler', /promotional\|job alerts\?\|updates about/.test(A));
console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
