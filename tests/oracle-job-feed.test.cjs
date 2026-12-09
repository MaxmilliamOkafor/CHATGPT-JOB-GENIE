// Oracle Cloud candidate sites (JPMorgan Chase, 6 Dec 2026): the page is
// drawn by script, so read early its title was "." and its description the
// privacy notice. The site's own job feed carries the whole posting.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const fs=require('fs'), path=require('path');
global.window=global; require('../ats-platforms.js'); const AP=global.ATSPlatforms;
const ad='https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/210766085';
const key=AP.detect('jpmc.fa.oraclecloud.com', ad);
t('Oracle detected', key==='oracle', key);
const r=AP.apiRequestFor(key, ad);
t('feed address for the ad', r && r.url==='https://jpmc.fa.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22210766085%22,siteNumber=CX_1001', r&&r.url);
const r2=AP.apiRequestFor(key, ad+'/apply/section/1?lastSelectedFacet=AttributeChar13');
t('same feed from the application form', r2 && r2.url===r.url, r2&&r2.url);
t('no feed for a search page', AP.apiRequestFor(key,'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/jobs?keyword=java')===null);
const json=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','oracle-jpmc-210766085.json'),'utf8'));
const m=AP.fromApiResponse(json, r.map);
t('found', m.found);
t('title', m.title==='Lead Software Engineer - Python/PySpark/Databricks/AWS', m.title);
t('employer from the company blurb', m.company==='JPMorganChase', m.company);
t('location', m.location==='Wilmington, DE, United States', m.location);
t('whole description', m.description.length>3000 && /PySpark/.test(m.description) && /Databricks/.test(m.description), m.description.length);
t('not the privacy notice', !/Privacy Notice|Manage Preferences/i.test(m.description));
t('job id', m.jobId==='210766085', m.jobId);
const bg=fs.readFileSync(path.join(__dirname,'..','background.js'),'utf8');
t('background allows the Oracle feed', bg.includes('recruitingCEJobRequisitionDetails'));
console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
