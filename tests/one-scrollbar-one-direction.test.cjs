// ONE SCROLLBAR, ONE DIRECTION.
//
// Four faults, reported together after a print-to-PDF of this page came
// back as panels drawn on top of one another.
//
// The settings column was sticky, with max-height: calc(100vh - 32px)
// and overflow-y: auto. On screen that is a scroll region inside a
// scroll region: "Advanced" sat below a fold that was not the page's
// fold, and scrolling the page moved everything except whatever was
// under the pointer. On paper it is meaningless -- a viewport height and
// a sticky offset have nothing to attach to -- so Chrome laid the panels
// over each other. Same two properties, both symptoms.
//
// There was no button to press. The list rebuilds on every keystroke,
// which is right, but a page where nothing is ever pressed gives no
// signal that the typing landed.
//
// The two result views were two full-height panels stacked, so the
// second one lived below the fold and the page read as a wall.
//
// And the palette is built for a dark background, so printing turned
// every grey invisible: the row numbers came out blank on white.
//
// These are CSS and markup faults, which no unit test would have caught.
// What CAN be asserted is that the specific properties do not come back,
// which is the part that regressed silently the first time.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
// Comments stripped first: the comment that explains why these
// properties are gone names them, and a scan that reads it concludes
// they are still here.
const css = fs.readFileSync(path.join(DIR, 'daily-job-search.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const html = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');

/** A rule's body, by selector, ignoring anything inside @media print. */
function ruleFor(selector) {
  const onScreen = css.split('@media print')[0];
  const re = new RegExp('(^|\\})\\s*' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    + '\\s*\\{([^}]*)\\}', 'm');
  const m = onScreen.match(re);
  return m ? m[2] : null;
}

console.log('THE SETTINGS COLUMN IS NOT A SCROLL REGION OF ITS OWN');
{
  const rule = ruleFor('.settings');
  t('  it has no rule carrying its own scroll', rule === null || !/overflow/.test(rule),
    JSON.stringify(rule));
  const screenCss = css.split('@media print')[0];
  // A sticky `th` inside .table-wrap is fine and stays: it sticks to a
  // box that exists. A sticky COLUMN sticks to the viewport, which is
  // what has no meaning on paper.
  const stickyRules = (screenCss.match(/(^|\})\s*([^{}]+)\{[^}]*position:\s*sticky[^}]*\}/gm) || [])
    .map((r) => r.replace(/^\}?\s*/, '').split('{')[0].trim());
  t('  no column or panel is stuck to the viewport',
    stickyRules.every((sel) => sel === 'th'), JSON.stringify(stickyRules));
  t('  no panel is capped at a fraction of the viewport',
    !/max-height:\s*calc\(100vh/.test(screenCss),
    'content below that cap is unreachable without a second scrollbar');
}

console.log('\nAND THERE IS SOMETHING TO PRESS');
{
  t('  the button exists', /id="runSearch"/.test(html), 'the page has no button to finish on');
  t('  ...as the primary action, full width',
    /class="btn btn-primary btn-wide" id="runSearch"/.test(html),
    'it would sit among the ghost buttons and read as one of them');
  t('  ...and it is wired', /\$\('runSearch'\)\.addEventListener/.test(js), 'it does nothing');
  t('  ...and it says what it did',
    /Built '? ?\+? ?current\.searches\.length/.test(js) || /'Built '/.test(js),
    'pressing it would give no feedback at all');
  // The list must still rebuild as you type. The button is a signal, not
  // a gate, and turning it into a gate is the obvious wrong fix.
  t('  the list still rebuilds as you type',
    /addEventListener\('input', regenerate\)/.test(js),
    'the button became a gate; typing should still update the count');
}

console.log('\nAND THE TWO OUTPUTS SHARE ONE PANEL');
{
  t('  there are two tabs', /id="tabSearches"/.test(html) && /id="tabJobs"/.test(html),
    'the second output is a second full panel, below the fold');
  t('  ...in one panel', (html.match(/<section class="panel/g) || []).length === 2,
    'three panels means the old stacked layout is back');
  t('  ...one of which starts hidden', /id="paneJobs"[^>]*hidden/.test(html), 'both render at once');
  t('  ...and the tab bar carries the counts',
    /id="tabSearchCount"/.test(html) && /id="tabJobCount"/.test(html),
    'a hidden tab gives no sign it has anything in it');
  t('  switching is wired', /showTab\(/.test(js) && /\.hidden = !on/.test(js), 'the tabs do nothing');
}

console.log('\nAND IT PRINTS AS A LIST, NOT AS THE PAGE');
{
  const print = css.split('@media print')[1] || '';
  t('  there are print rules at all', print.length > 100, 'printing falls back to the screen layout');
  t('  the grid is unwound', /\.layout\s*\{[^}]*display:\s*block/.test(print),
    'a two-column grid on paper is what produced the pile');
  t('  the form is dropped', /\.settings[^{]*\{[^}]*display:\s*none/.test(print),
    'printing the controls wastes the first page');
  t('  both tabs print', /\.pane\[hidden\]\s*\{\s*display:\s*block/.test(print),
    'only whichever tab was open would print');
  // The greys are defined for a dark background. On white they vanished
  // entirely: the row-number column printed blank.
  t('  the palette is redefined for paper', /:root\s*\{[^}]*--muted:/.test(print),
    'every grey prints as near-white on white');
  t('  ...and the sticky header is unstuck',
    /th\s*\{[^}]*position:\s*static/.test(print), 'a sticky th repeats over the rows');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
