// Checked on the real extension: each way a follow-up does not go says
// why in its own words. "the spam guard is holding off" for someone
// already emailed, and "found no hiring manager" when Apollo could not
// even look, were both wrong.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs');
const path = require('path');
const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const ap = fs.readFileSync(path.join(__dirname, '..', 'apollo-browser.js'), 'utf8');
t('a skip gives the rule that said no', /const why = \(this\._followupLastPolicy && this\._followupLastPolicy\.reasons && this\._followupLastPolicy\.reasons\[0\]\)/.test(pop));
t('the hiring-manager search says when Apollo could not look', /Hiring manager not looked up: ' \+ this\.apolloLookupMessage\(this\._apolloReason\)/.test(pop) && /this\._apolloReason = '';\s*const held = await this\.followupApolloNow\(ctx, \{ noWarm: true \}\);/.test(pop));
t('a page that did not load is "offline", not a sign-in problem', /showing error page\|ERR_\|net::/.test(ap) && /'apollo-offline': 'Apollo\\'s website did not load/.test(pop));
t('offline is never remembered as "nobody found"', !/apollo-offline/.test((ap.match(/\/\^\(\?:no-match\|apollo-email-unavailable\|apollo-other-firm\)\$\//) || [''])[0]));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
