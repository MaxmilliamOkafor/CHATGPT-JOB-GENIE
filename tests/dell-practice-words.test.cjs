// A PRACTICE IS NOT A SKILL (Dell, 6 Dec 2026): "Azure, Audit, Roadmap"
// led the Skills of a cloud security CV, the letter claimed "hands-on
// experience in Azure, roadmap and Python", and the summary named AWS twice.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const fs=require('fs'), path=require('path'); const R=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
global.window=global; global.KeywordTaxonomy=require('../keyword-taxonomy.js');
const E=require('../aiapply-engine.js'); const F=require('../aiapply-format.js');
const jd=R('tests/fixtures/dell-jd.txt'); const profile=JSON.parse(R('tests/fixtures-profile-experience.json'));
const title='Senior Consultant, Enterprise Engineer, Cloud & Vulnerability Technologies';
const cvIn=R('tests/fixtures/mckesson-cv.txt').replace(/^(SKILLS|TECHNICAL SKILLS)[^\n]*\n[^\n]*/m,(m)=>m+', Roadmap, Audit, Governance');
const r=E.tailor(cvIn, jd, { title, company:'Dell', profile }); const L=r.text.split('\n');
const sk=(L[L.findIndex((l)=>/^SKILLS/.test(l))+1]||'').split(/\s*,\s*/);
const firstPractice=sk.findIndex((x)=>/^(roadmap|audit|governance)$/i.test(x));
t('named tools lead the Skills', sk.slice(0,4).every((x)=>!/^(roadmap|audit|governance)$/i.test(x)), sk.slice(0,6).join(', '));
t('practices come after the tools the job names', firstPractice<0 || ['AWS','Kubernetes','Terraform'].filter((k)=>sk.includes(k)).every((k)=>sk.indexOf(k)<firstPractice), sk.slice(0,12).join(', '));
const sum=L[L.findIndex((l)=>/^PROFESSIONAL SUMMARY/.test(l))+1]||'';
t('the summary never names a practice as experience', !/experience in [^.]*\b(roadmap|audit|governance)\b/i.test(sum), sum.slice(0,160));
const named=(sum.match(/\b(AWS|Azure|Python|Kubernetes|Terraform)\b/g)||[]);
t('the summary names each tool once', named.length===new Set(named).size, sum);
const letter=F.letter('',{cv:r.text,jobTitle:title,company:'Dell',jobDescription:jd,needs:['Azure','Roadmap','Python','AWS','Audit']}).text;
const hands=(letter.match(/With hands-on experience in [^.]+/)||[''])[0];
t('the letter never claims hands-on roadmap or audit', !/roadmap|audit|governance/i.test(hands), hands);
// The CV exactly as the server sent it on the live run.
const live=E.tailor(R('tests/fixtures/dell-live-cv.txt'), jd, { title, company:'Dell', profile }).text.split('\n');
const sk2=(live[live.findIndex((l)=>/^SKILLS/.test(l))+1]||'').split(/\s*,\s*/);
const fp2=sk2.findIndex((x)=>/^(roadmap|audit)$/i.test(x));
t('live CV: AWS, Kubernetes and Terraform come before Audit and Roadmap', fp2<0 || ['AWS','Kubernetes','Terraform'].every((k)=>sk2.indexOf(k)>=0 && sk2.indexOf(k)<fp2), sk2.slice(0,12).join(', '));
console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
