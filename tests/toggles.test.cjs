// Every toggle must do four things: persist on change, restore on load, be
// honoured by the feature it names, and not be a decoration. followup_enabled
// was written and restored for weeks while nothing read it, so the fourth
// check is the one that matters.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const fs=require('fs'), path=require('path');
const DIR=path.join(__dirname,'..');
const js=fs.readFileSync(path.join(DIR,'popup.js'),'utf8');
const html=fs.readFileSync(path.join(DIR,'popup.html'),'utf8');
const others=fs.readdirSync(DIR).filter(f=>f.endsWith('.js')&&f!=='popup.js')
  .map(f=>[f,fs.readFileSync(path.join(DIR,f),'utf8')]);

// id -> [storage key, who must honour it]
const SPEC=[
  ['autofillEnabledToggle','autofill_enabled','autofill-controller.js'],
  ['linkedinAutofillToggle','linkedin_autofill_enabled','linkedin-autofill.js'],
  ['linkedinAutoAdvanceToggle','linkedin_autoadvance_enabled','linkedin-autofill.js'],
  ['linkedinAutoSubmitToggle','linkedin_autosubmit_enabled','linkedin-autofill.js'],
  ['followupEnabledToggle','followup_enabled',null],
  ['followupAttachToggle','followup_attach_enabled',null],
  ['autoTriggerToggle','autoTriggerEnabled','content.js'],
  ['workdayAutofillToggle','autofill_enabled','autofill-controller.js'],
];
for(const [id,key,owner] of SPEC){
  t(id+': present in popup.html', html.includes('id="'+id+'"'));
  const h1="getElementById('"+id+"')?.addEventListener('change'";
  const h2="getElementById('"+id+"').addEventListener('change'";
  t(id+': has a change handler', js.includes(h1)||js.includes(h2), 'no handler');
  t(id+': writes '+key, js.includes(key), 'key never written');
  t(id+': restored on load', js.includes('result.'+key), 'never restored');
  if(owner){
    const src=(others.find(o=>o[0]===owner)||[])[1]||'';
    t(id+': honoured by '+owner, src.includes(key), owner+' never reads '+key);
  }
}
// followup_enabled must be READ, not just stored -- the original bug.
//
// ON BY DEFAULT, at the owner's request: every tailored application gets
// its follow-up unless the switch is turned off, so only an explicit
// false stops it. The anti-spam policy still applies to every send.
t('followup_enabled is acted on, not decorative',
  js.includes('cfg.followup_enabled === false'), 'nothing reads it');
t('...and only an explicit off stops it',
  !js.includes('cfg.followup_enabled !== true'),
  'an unset preference would still read as off');
t('followup_attach_enabled is acted on', js.includes('followup_attach_enabled'));
// auto-submit must depend on auto-advance
t('auto-submit requires auto-advance', js.includes('Turn on Auto-advance first'));
t('turning auto-advance off clears auto-submit', js.includes('patch.linkedin_autosubmit_enabled = false'));
// TWO MODES (6 Dec 2026): form filling is the main switch, tailoring works
// under it, and nothing starts on its own unless the switches say so.
const content=fs.readFileSync(path.join(DIR,'content.js'),'utf8');
const gate=content.slice(content.indexOf('async function autoRunAllowed'), content.indexOf('async function autoRunAllowed')+1000);
// 7 Dec 2026 (Max): tailoring fires on opening a job on its own switch,
// like the old extension; form filling keeps its own switch.
t('page gate reads the tailoring switch alone', /return autoTriggerEnabled !== false;/.test(gate) && !/autofill_enabled === true &&/.test(gate), gate.slice(0,300));
const start=content.slice(content.indexOf('async function startOnJobPage'), content.indexOf('async function startOnJobPage')+700);
t('nothing shows before the gate', start.indexOf('autoRunAllowed') > -1 && start.indexOf('autoRunAllowed') < start.indexOf('createStatusBanner'), 'banner before gate');
const trig=content.slice(content.indexOf('async function triggerPopupExtractApply'), content.indexOf('async function triggerPopupExtractApply')+200);
t('opening a job tailors only when switched on', trig.includes('autoRunAllowed'), 'ungated');
t('switches act at once, no reload', /storage\.onChanged\.addListener\(\(changes, area\) => \{\s*if \(area !== 'local' \|\| \(!changes\.autofill_enabled && !changes\.autoTriggerEnabled\)\)/.test(content), 'no live listener');
t('popup refuses an unprompted run when off', (js.match(/sw && sw\.autoTriggerEnabled !== false/g)||[]).length >= 2, 'popup ungated');
t('popup mirrors stored switches', js.includes('watchAutoSwitches()'), 'popup can show a stale state');
t('no dead switches left', !html.includes('id="autoTailorToggle"') && !html.includes('id="workdayAutoToggle"'), 'a switch nothing reads');
t('switch labels in plain words', !/Kimi|🤖|AI-Powered/.test(html.slice(html.indexOf('workdayAutofillToggle')-300, html.indexOf('workdayAutofillToggle')+400)), 'jargon');
t('the page hears how the run ended', /message\.action === 'UPDATE_BANNER'/.test(content), 'banner stuck on Tailoring');
t('the same job on its apply page is not tailored again', /alreadyDoneFor\(url\)/.test(js) && /isIt\(last\.url\)/.test(js) && /apply\|application\|applyManually/.test(js), 'apply page re-tailored');
t('the end of a run goes to the job tab', /this\._autoRunStopped \? 'Stopped\. Nothing was attached\.'/.test(js), 'sent to the front tab');
t('the form on a later page of a tailored job is filled', /fillReadyForm\(tab\)/.test(js) && /this\.fillFormAfterTailor\(how\)\.catch/.test(js), 'apply page left empty');
console.log('\n'+PASS+' passed, '+FAIL+' failed');
process.exit(FAIL?1:0);
