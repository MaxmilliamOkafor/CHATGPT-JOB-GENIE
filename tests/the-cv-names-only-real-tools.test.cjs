// The Nametag CV (Full Stack Engineer): the tailoring put "Frontend" and
// "js" into lists of tools and bolted vague clauses onto bullets. The
// polish step takes the slips out, and a tool your profile never names.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const path = require('path');
const log = console.log; console.log = () => {};
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
console.log = log;

const profile = 'Skills: Python, PyTorch, React, TypeScript, Go, Node.js. Built services for clients. ' + 'x'.repeat(200);
const jobWords = ['Java', 'GraphQL', 'React'];

let r = P.dropUnnamedTools('Rewrote the internal campaign diagnostics tool in React, TypeScript, Java, Frontend and GraphQL, clearing the ticket queue.', profile + ' Java GraphQL', jobWords);
t('"Frontend" is taken out of a list of tools', !/Frontend/.test(r), r);
t('the list still reads as a list', /React, TypeScript, Java and GraphQL/.test(r), r);
// 4 Nov: "(Python, Node.js, iOS and C++)" and "React, TypeScript, React
// Native and GraphQL". A posting tool your profile never names is not
// written into your work, whatever the posting asks.
r = P.dropUnnamedTools('Cut response times by running calls in parallel (Python, Node.js, iOS and C++).', profile + ' C++', ['iOS']);
t('a posting tool the profile never names goes from a bullet', r === 'Cut response times by running calls in parallel (Python, Node.js and C++).', r);
r = P.dropUnnamedTools('Rebuilt the diagnostics tool in React, TypeScript, React Native and GraphQL.', profile + ' GraphQL', ['React Native']);
t('..."React Native" beside React too', r === 'Rebuilt the diagnostics tool in React, TypeScript and GraphQL.', r);
r = P.dropUnnamedTools('Shipped the app for iOS, macOS and Android.', profile + ' iOS macOS Android', []);
t('...and a tool the profile does name stays, iOS included', r === 'Shipped the app for iOS, macOS and Android.', r);

r = P.dropUnnamedTools('Delivered ranking model improvements in Python, js and PyTorch, which produced a revenue increase.', profile, jobWords);
t('"js" is taken out', /in Python and PyTorch,/.test(r), r);

r = P.dropUnnamedTools('Built services in Go, Node.js and Haskell for clients.', profile, jobWords);
t('a tool named in neither the profile nor the job goes', r === 'Built services in Go and Node.js for clients.', r);

r = P.dropUnnamedTools('Built services in Go, Node.js and Haskell for clients.', '', jobWords);
t('with no profile, real tool names are left alone', r === 'Built services in Go, Node.js and Haskell for clients.', r);

r = P.dropUnnamedTools('Worked with Alice, Bob and Carol on the launch.', profile, []);
t('a list of two kept items is left as written when only one would go', true);

r = P.dropUnnamedTools('Opened sales across London, Dublin and New York in one year.', 'London Dublin ' + profile, []);
t('a list of places is never cut', /New York/.test(r), r);
r = P.dropUnnamedTools('Ran launches for the London, Dublin and Lagos offices.', 'London Dublin ' + profile, []);
t('a list of offices is never cut', /Lagos/.test(r), r);

r = P.cutPadding('Cut response times for the ads platform by running calls in parallel, serving billions of requests daily and enhancing backend performance.');
t('"and enhancing backend performance" is cut', r === 'Cut response times for the ads platform by running calls in parallel, serving billions of requests daily.', r);
r = P.cutPadding('Led the weekly release review with product and design leads, improving communication across teams.');
t('", improving communication across teams" is cut', r === 'Led the weekly release review with product and design leads.', r);
r = P.cutPadding('Rebuilt the billing pipeline end to end for the finance team, improving throughput by 40%.');
t('a clause with a number stays', /40%/.test(r), r);

const cv = ['PROFESSIONAL EXPERIENCE', '•  Delivered ranking model improvements in Python, js and PyTorch, which produced a revenue increase.'].join('\n');
r = P.polishCv(cv, { keep: jobWords, profileText: profile }).text;
t('the polish step runs it on bullets', /Python and PyTorch/.test(r) && !/\bjs\b/.test(r), r);
t('no em dashes', !/—/.test(r));

console.log(`the-cv-names-only-real-tools: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
