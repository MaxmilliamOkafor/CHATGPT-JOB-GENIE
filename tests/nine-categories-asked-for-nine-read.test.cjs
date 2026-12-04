// NINE CATEGORIES ARE ASKED FOR. FIVE WERE READ.
//
// Reported as an "AI provider error", HTTP 422, ai_upstream:
//
//   "No keywords could be extracted from this posting. It may hold no
//    stated requirements, or the text may not have loaded fully."
//
// The posting was fine and the model did its job. extract-keywords-ai
// asks for nine categories, cleans all nine, and then summed five of
// them into allKeywords: priority, required, preferred, tools, soft.
// A posting whose requirements the model filed under
// experience_requirements, education_requirements, key_responsibilities
// or industry_keywords produced an empty total, which the function
// treats as a hard failure -- and then blamed the posting for a bucket
// it had chosen not to look in.
//
// Reading the source rather than running it: this is a Deno edge
// function with remote imports, so it cannot be required here. What can
// be checked is that every category the prompt asks for is a category
// the code adds up.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const FN = path.join(DIR, 'website', 'supabase', 'functions', 'extract-keywords-ai', 'index.ts');
const src = fs.readFileSync(FN, 'utf8');

console.log('EVERY CATEGORY THE PROMPT ASKS FOR IS A CATEGORY THE CODE COUNTS');
{
  // Lifted from the JSON shape the prompt shows the model.
  const asked = [...src.matchAll(/^\s*"([a-z_]+)":\s*\[/gm)].map((m) => m[1]);
  const unique = [...new Set(asked)];
  t('  the prompt asks for nine', unique.length === 9, JSON.stringify(unique));

  const primary = (src.match(/const PRIMARY = \[([\s\S]*?)\];/) || [])[1] || '';
  const secondary = (src.match(/const SECONDARY = \[([\s\S]*?)\];/) || [])[1] || '';
  const counted = [...(primary + secondary).matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);

  t('  and all nine are counted', unique.every((k) => counted.includes(k)),
    'never counted: ' + JSON.stringify(unique.filter((k) => !counted.includes(k))));
  t('  ...across both groups', counted.length === 9, JSON.stringify(counted));
  t('  the four that used to be dropped are the secondary group',
    ['experience_requirements', 'education_requirements', 'key_responsibilities',
      'industry_keywords'].every((k) => secondary.includes(k)),
    secondary);
}

console.log('\nAND THE SECONDARY GROUP IS A FALLBACK, NOT A MERGE');
{
  // Merging them into every answer would change what the extension
  // measures coverage against: "Design systems" is a responsibility, not
  // a skill, and a chip for it can only ever read as a miss. They are
  // read only when the real skill buckets came back empty, which is the
  // case that used to 422.
  // Since 4 Dec 2026 the rule lives in _shared/keywordChecks.ts
  // (combinedExtractedKeywords), with industry standards counted as skills.
  const shared = fs.readFileSync(path.join(DIR, 'website', 'supabase', 'functions', '_shared', 'keywordChecks.ts'), 'utf8');
  const fn = (shared.match(/export function combinedExtractedKeywords[\s\S]*?\n\}/) || [''])[0];
  t('  primary is tried first', /combinedExtractedKeywords\(keywords\)/.test(src) && /const combined = primary\.flatMap/.test(fn),
    'the buckets are being merged unconditionally');
  t('  ...and secondary only when it is empty',
    /if \(combined\.length\) return combined;[\s\S]{0,40}return \[[^\]]*key_responsibilities/.test(fn) && !/'key_responsibilities'[^\n]*\];\s*\n\s*const combined/.test(fn),
    'responsibilities would become skills on every posting');
  t('  ...and the recovery is logged',
    /Primary buckets empty; recovered/.test(src), 'a silent change of source');
}

console.log('\nAND THE FAILURE MESSAGE NAMES THE REAL CAUSE');
{
  // Two different failures wore the same sentence. "The model returned
  // nothing" and "the model returned plenty and our filters removed all
  // of it" need different answers: reload the posting, versus the
  // posting genuinely is all benefits and logistics.
  t('  what the model returned is counted before filtering',
    /rawTotal \+= raw\.length/.test(src), 'the two cases cannot be told apart');
  t('  ...and the message branches on it',
    /rawTotal > 0[\s\S]{0,200}filtered out as boilerplate/.test(src),
    'the posting is blamed for a filtering decision');
  t('  the original message survives for the genuine case',
    /It may hold no stated requirements, or the text may not have loaded fully/.test(src),
    'the real empty case lost its explanation');
}

console.log('\nAND A REPLY THAT IS NOT AN OBJECT CANNOT READ AS NINE EMPTY BUCKETS');
{
  // keywords[key] on an array or a string yields undefined every time,
  // so a malformed reply looked exactly like a posting with no
  // requirements.
  t('  the shape is checked', /typeof keywords !== "object" \|\| Array\.isArray\(keywords\)/.test(src),
    'a bare array would 422 as "no requirements"');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
