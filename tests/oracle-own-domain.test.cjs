// Oracle's candidate site on an employer's own domain (Dell, 6 Dec 2026):
// enterpriseplatform.dell.com matched no content script, so Job Genie never
// loaded: no job read, no tailoring, no autofill.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const fs=require('fs'), path=require('path'); const R=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
global.window=global; require('../ats-platforms.js'); const AP=global.ATSPlatforms;
const ad='https://enterpriseplatform.dell.com/hcmUI/CandidateExperience/en/sites/careers/job/297469';
const key=AP.detect('enterpriseplatform.dell.com', ad);
t('Oracle known by its path on any domain', key==='oracle', key);
const r=AP.apiRequestFor(key, ad+'/apply/email');
t('feed on the same domain', r && r.url==='https://enterpriseplatform.dell.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22297469%22,siteNumber=careers', r&&r.url);
t('a plain company page is not Oracle', AP.detect('www.dell.com','https://www.dell.com/en-ie/careers')!=='oracle');
const bg=R('background.js');
const allow=[...bg.matchAll(/^\s*(\/\^https:.*recruitingCEJobRequisitionDetails.*\/i),$/gm)].map(m=>eval(m[1]));
t('background lets that feed through', allow.some(re=>re.test(r.url)));
t('but not any address on that domain', !allow.some(re=>re.test('https://enterpriseplatform.dell.com/hcmRestApi/resources/latest/emps?q=1')) && !allow.some(re=>re.test('https://evil.example/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%221%22,siteNumber=x&steal=1')));
t('page scripts loaded on own-domain Oracle sites', /ensureJobGenieOnOwnDomainOracle\(tabId, tab\.url\)/.test(bg) && /__jgOwnDomainLoaded/.test(bg) && /files: main\.js/.test(bg));
t('autofill sees it as an ATS', /hcmUI\\\/CandidateExperience/.test(R('autofill-controller.js')));
t('popup reads the feed there', /\/\^\\\/hcmUI\\\/CandidateExperience\\\/\/i\.test\(url\.pathname\)/.test(R('popup.js')));
console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
