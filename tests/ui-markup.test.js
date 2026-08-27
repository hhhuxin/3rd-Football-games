const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('renderer/index.html', 'utf8');

test('exposes the three-step workflow tabs', () => {
  assert.match(html, /id="modeTabs"/);
  assert.match(html, /data-mode="merge"/);
  assert.match(html, /data-mode="match"/);
  assert.match(html, /data-mode="export"/);
  assert.match(html, /id="mergeWorkspace"/);
  assert.match(html, /id="matchWorkspace"/);
  assert.match(html, /id="exportWorkspace"/);
});

test('keeps section marking on the Merge page and events on the Match Timeline page', () => {
  assert.match(html, /id="mergeSectionEditor"/);
  assert.match(html, /id="matchEventPanel"/);
  assert.match(html, /id="exportPlan"/);
});

test('keeps event and final export controls out of the Merge page', () => {
  const mergeMarkup = html.slice(html.indexOf('<main class="workflow-page merge-workspace"'), html.indexOf('<main class="workflow-page match-workspace"'));

  assert.doesNotMatch(mergeMarkup, /data-event-type/);
  assert.doesNotMatch(mergeMarkup, /id="reportButton"/);
  assert.doesNotMatch(mergeMarkup, /生成并导出最终视频/);
});

test('uses a non-blocking status while probing the source video', () => {
  const workspace = fs.readFileSync('renderer/merge-workspace.js', 'utf8');

  assert.match(workspace, /正在读取 FULL\.mp4 信息/);
  assert.match(workspace, /正在准备预览/);
  assert.match(workspace, /mergeStatus\.textContent = error\.message/);
});
