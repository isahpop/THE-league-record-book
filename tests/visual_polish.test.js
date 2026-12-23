const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const polish = fs.readFileSync(path.join(__dirname, '../assets/polish.css'), 'utf8');

test('single responsive navigation has only the four primary destinations', () => {
  const nav = html.match(/<nav class="desktop-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav, 'Primary navigation must exist');
  const items = [...nav.matchAll(/<button[^>]*data-view="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.deepEqual(items.map(item => item[1]), ['home','records','managers','seasons']);
  assert.doesNotMatch(html,/class="mobile-nav"/);
  assert.match(nav,/History &amp; Records/);
});
test('responsive polish loads last and preserves reduced-motion and keyboard styles', () => {
  const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"\s*\/>/g)].map(match => match[1]);
  assert.deepEqual(sheets.slice(-2), ['assets/polish.css?v=1','assets/classic.css?v=classic-2']);
  assert.match(polish, /@media \(max-width: 390px\)/);
  assert.match(polish, /prefers-reduced-motion: reduce/);
  assert.match(polish, /\.mobile-nav button:focus-visible/);
  let depth = 0;
  for (const char of polish) {
    if (char === '{') depth++;
    else if (char === '}') depth--;
    assert.ok(depth >= 0, 'Unexpected closing CSS brace');
  }
  assert.equal(depth, 0, 'Unbalanced CSS rules');
});
test('page context and stat keys are collapsed next to their headings', () => {
  const sections = ['home','records','managers','seasons','matchups','huddle'];
  for (const id of sections) {
    const start = html.indexOf('id="'+id+'"');
    const end = html.indexOf('<section class="view',start);
    const view=html.slice(start,end<0?undefined:end);
    assert.match(view, /class="info-title"/);
    assert.match(view, /<details class="info-disclosure"><summary aria-label="About /);
  }
  assert.match(html, /<details class="info-disclosure">[^]*?id="standingsNote"[^]*?id="mediaFreshness"[^]*?<\/details>/);
  assert.doesNotMatch(html, /<details[^>]*class="info-disclosure"[^>]*\bopen(?:\s|>)/);
  assert.doesNotMatch(html, /class="classic-notice"/);
});
