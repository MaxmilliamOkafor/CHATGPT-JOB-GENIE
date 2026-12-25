import { describe, test, expect } from 'bun:test';
import { buildJobSummary, findViolations, type SummaryContext } from '../supabase/functions/_shared/summaryShape';
import { summaryFaults, summaryToolsCheck, keywordCoverage } from '../supabase/functions/_shared/december18';
import { fitToJobscan } from '../supabase/functions/_shared/jobscanFit';
const roles = [
 {title:'Software Engineer',company:'Meta',startDate:'01-2023',endDate:'Present',bullets:['Built Python backend services and REST APIs with PostgreSQL for 50 teams.','Replaced manual deployment with CI/CD and Terraform, reducing releases from 2 days to 1 hour.']},
 {title:'AI Product Manager',company:'Solim Health',startDate:'08-2022',endDate:'12-2022',bullets:['Built machine learning models in PyTorch and Python for 40 clinicians using natural language processing.','Developed a React dashboard for 25 clinicians.']},
 {title:'Solutions Architect',company:'Accenture',startDate:'04-2021',endDate:'07-2022',bullets:['Built AWS microservices on Kubernetes, delivering 47 services in 11 months.']},
 {title:'Data Analyst',company:'Citi',startDate:'05-2019',endDate:'03-2021',bullets:['Rebuilt SQL and Python reporting dashboards in Power BI, reducing reporting errors by 30%.']},
 {title:'Junior Analyst',company:'Citi',startDate:'08-2017',endDate:'04-2019',bullets:['Automated credit risk data analysis with SQL, replacing 4 daily reports.']},
];
const context = (title:string,ad:string):SummaryContext => ({jobAppliedFor:true,heldTitles:roles.map(r=>r.title),targetTitle:title,targetCompany:'Example Co',posting:ad,requirements:[],experienceBullets:roles.flatMap(r=>r.bullets),outcomeRoles:roles,roleDates:roles,asOf:'12-2026',educationText:['MSc in AI and Machine Learning | Imperial College London'],languageText:['French (Fluent)']});
const cases = [
 ['AI Engineer','AI Engineer. Machine learning and natural language processing with Python, PyTorch and AWS.','AI, data and cloud','At Solim Health, built machine learning models'],
 ['Data Analyst','Data Analyst. Data analysis and reporting dashboards with SQL, Python and Power BI.','data, cloud and AI','At Citi,'],
 ['Backend Engineer','Backend Engineer. Backend services and REST APIs with Python, PostgreSQL, AWS and CI/CD.','cloud, data and AI','At Meta, built Python backend services'],
];
describe('25 Dec recruiter Summary',()=>{
 for(const [title,ad,field,proof] of cases) test(title,()=>{
  const ctx=context(title,ad),s=buildJobSummary(ctx);
  expect(s).toStartWith(`Developer with a strong background in ${field}, and 7+ years at Meta, Accenture and Citi.`);
  expect(s).toContain('Skilled in ');expect(s).toContain(proof);
  expect(s).toContain('MSc in AI and Machine Learning, Imperial College London.');
  expect(s).toEndWith(`Aiming to apply this expertise to the ${title} role at Example Co.`);
  expect(s.split(/\s+/).length).toBeLessThanOrEqual(95);
  expect(findViolations(s,ctx)).toEqual([]);expect(s).not.toContain('French');
 });
 test('higher years only when asked and supported by dates',()=>{
  expect(buildJobSummary(context('Backend Engineer','Backend Engineer. 8+ years of experience. Python and REST APIs.'))).toContain('8+ years');
  expect(buildJobSummary(context('Backend Engineer','Backend Engineer. 12+ years of experience. Python and REST APIs.'))).toContain('9+ years');
 });
 test('non-coder uses a held title, not Developer',()=>{
  const ctx=context('Data Analyst','Data Analyst. SQL and data analysis.');ctx.outcomeRoles=roles.slice(3);ctx.heldTitles=ctx.outcomeRoles.map(r=>r.title);ctx.roleDates=roles.slice(3);
  expect(buildJobSummary(ctx)).toStartWith('Data Analyst with');
 });
 test('requested spoken language appears, unrequested language stays out',()=>expect(buildJobSummary(context('AI Engineer','AI Engineer. French required. Python, PyTorch and machine learning.'))).toContain('Speaks French (fluent).'));
 test('skills rows alone never provide evidence and exclusions remain blocked',()=>{
  const ctx=context('AI Engineer','AI Engineer. PyTorch, Python, Rust and machine learning.');ctx.excludedTerms=[{term:'PyTorch',covers:['TensorFlow']}];
  expect(buildJobSummary(ctx)).not.toMatch(/with [^.]*PyTorch|with [^.]*Rust/);
 });
 test('figure preservation and final rechecks never alter a bullet or summary',()=>{
  const ctx=context('Backend Engineer',cases[2][1]),s=buildJobSummary(ctx);
  const cv=`Candidate\nBackend Engineer\nPROFESSIONAL SUMMARY\n${s}\nPROFESSIONAL EXPERIENCE\nSoftware Engineer | Meta\nJan 2023 - Present\n- ${roles[0].bullets[0]}\nSKILLS\nTools: Python, PostgreSQL`;
  expect(s).toContain('50 teams');expect(summaryFaults(cv)).toEqual([]);
  expect(summaryToolsCheck(cv,ctx.posting!)).toEqual({cv,changed:false});
  const fit=fitToJobscan(cv,{posting:ctx.posting!,jobTitle:ctx.targetTitle});expect(fit.text).toContain(s);expect(fit.text).toContain(roles[0].bullets[0]);
  expect(keywordCoverage(ctx.posting!,cv).summary_tools).toContain('PostgreSQL');
 });
});
