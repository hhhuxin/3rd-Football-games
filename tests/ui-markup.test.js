const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('renderer/index.html', 'utf8');

test('exposes a visible switch between merge and match timeline workspaces', () => {
  assert.match(html, /id="modeTabs"/);
  assert.match(html, /data-mode="merge"/);
  assert.match(html, /data-mode="match"/);
  assert.match(html, /id="mergeWorkspace"/);
  assert.match(html, /id="matchWorkspace"/);
});
