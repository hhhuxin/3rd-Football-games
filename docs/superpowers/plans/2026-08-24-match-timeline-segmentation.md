# Match Timeline Segmentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a match-timeline driven section editor and export workflow on top of the existing Electron football app, while leaving the V1.0 merge flow intact.

**Architecture:** Keep merge/playback code working as-is, then add a second match workspace that shares a small set of pure timeline helpers and a main-process ffmpeg bridge. The renderer owns UI state and match timeline labels; the main process owns probe/export/validation. The original merged master is preserved and used as the source for all section exports.

**Tech Stack:** Electron, vanilla JavaScript, `ffmpeg-static`, Node.js built-in `node:test`

---

### Task 0: Lock in a clean repo baseline

**Files:**
- Create: `.gitignore`

- [ ] **Step 1: Add the ignore rules**

```gitignore
node_modules/
.electron-cache/
.npm-cache/
dist/
out/
*.log
*.tmp
```

- [ ] **Step 2: Initialize git and capture the V1.0 checkpoint**

Run:

```bash
git init -b main
git add main.js preload.js package.json package-lock.json renderer/index.html renderer/*.js renderer/*.css 队徽.jpg 界面图.jpg 需求文档v1.0.txt .gitignore
git commit -m "chore: V1.0 stable checkpoint"
```

Expected: a clean first commit that preserves the current merge behavior.

### Task 1: Extract match-timeline math into a pure helper

**Files:**
- Create: `renderer/match-timeline.js`
- Create: `tests/match-timeline.test.js`

- [ ] **Step 1: Write the failing test**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatMatchClock,
  validateSectionRanges,
  estimateClipBytes,
  planPartsForSection,
} = require('../renderer/match-timeline');

test('formats section-local minutes as 1-35', () => {
  assert.equal(formatMatchClock(0, 35 * 60), '1-35');
  assert.equal(formatMatchClock(1, 12 * 60), '2-12');
});

test('rejects overlapping sections', () => {
  const result = validateSectionRanges([
    { startSeconds: 0, endSeconds: 1200 },
    { startSeconds: 1100, endSeconds: 2000 },
    { startSeconds: 2000, endSeconds: 3000 },
  ]);
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /重叠/);
});

test('estimates clip bytes from the source ratio', () => {
  assert.equal(
    estimateClipBytes({
      sourceSizeBytes: 1000,
      sourceDurationSeconds: 100,
      startSeconds: 20,
      endSeconds: 70,
    }),
    500
  );
});

test('plans conservative parts when a section exceeds the limit', () => {
  const plan = planPartsForSection({
    sectionName: '第一节',
    sourceSizeBytes: 1000,
    sourceDurationSeconds: 100,
    startSeconds: 0,
    endSeconds: 100,
    limitBytes: 400,
  });

  assert.ok(plan.outputs.length >= 3);
  assert.ok(plan.outputs.every((item) => item.estimatedBytes <= 400));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
node --test tests/match-timeline.test.js
```

Expected: fail because `renderer/match-timeline.js` does not exist yet.

- [ ] **Step 3: Write the minimal helper**

```js
function formatMatchClock(sectionIndex, sectionLocalSeconds) {
  return `${sectionIndex + 1}-${String(Math.floor(sectionLocalSeconds / 60)).padStart(2, '0')}`;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run:

```bash
node --test tests/match-timeline.test.js
```

Expected: PASS.

### Task 2: Add ffmpeg probe and trim helpers in the main process

**Files:**
- Create: `main/video-ffmpeg.js`
- Modify: `main.js`
- Modify: `preload.js`
- Create: `tests/video-ffmpeg.test.js`

- [ ] **Step 1: Write the failing test**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildTrimArgs, parseProbeText } = require('../main/video-ffmpeg');

test('parses duration and bitrate from ffmpeg stderr', () => {
  const probe = parseProbeText('Duration: 00:38:20.00, start: 0.000000, bitrate: 14500 kb/s');
  assert.equal(probe.durationSeconds, 2300);
  assert.equal(probe.bitrateKbps, 14500);
});

test('builds a stream-copy trim command', () => {
  const args = buildTrimArgs('C:/video/full.mp4', 80, 2325, 'C:/video/Q1.mp4');
  assert.ok(args.includes('-c'));
  assert.ok(args.includes('copy'));
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
node --test tests/video-ffmpeg.test.js
```

Expected: fail because the helper module is not present yet.

- [ ] **Step 3: Implement the helper and IPC bridge**

```js
ipcMain.handle('probe-video', async (_event, filePath) => probeVideo(filePath));
ipcMain.handle('export-section', async (_event, payload) => exportTrimmedClip(payload));
ipcMain.handle('validate-export', async (_event, filePath) => validateExport(filePath));
```

- [ ] **Step 4: Run the test to verify it passes**

Run:

```bash
node --test tests/video-ffmpeg.test.js
```

Expected: PASS.

### Task 3: Add the match workspace shell without disturbing Merge

**Files:**
- Modify: `renderer/index.html`
- Modify: `renderer/styles.css`
- Modify: `renderer/renderer.js`
- Create: `renderer/match-workbench.js`
- Create: `tests/ui-markup.test.js`

- [ ] **Step 1: Write the failing markup check**

```js
const fs = require('node:fs');
const assert = require('node:assert/strict');
const html = fs.readFileSync('renderer/index.html', 'utf8');

assert.match(html, /id="modeTabs"/);
assert.match(html, /id="mergeWorkspace"/);
assert.match(html, /id="matchWorkspace"/);
```

- [ ] **Step 2: Run the check to verify it fails**

Run:

```bash
node --test tests/ui-markup.test.js
```

Expected: fail until the shell markup exists.

- [ ] **Step 3: Add the mode tabs and section containers**

```html
<div class="mode-tabs" id="modeTabs">
  <button class="active" data-mode="merge">视频 Merge</button>
  <button data-mode="match">比赛时间轴</button>
</div>
```

- [ ] **Step 4: Run `npm start` and verify both workspaces render**

Run:

```bash
npm start
```

Expected: the existing Merge UI still works, and the new match workspace can be shown with the new tab.

### Task 4: Wire the match workspace to the shared timeline helper

**Files:**
- Modify: `renderer/match-workbench.js`
- Modify: `renderer/renderer.js`
- Modify: `renderer/styles.css`

- [ ] **Step 1: Implement the state shape**

```js
const state = {
  sourcePath: null,
  sourceDurationSeconds: 0,
  sourceSizeBytes: 0,
  safetyLimitGb: 15.5,
  sections: [
    { id: 'q1', startSeconds: 0, endSeconds: 0 },
    { id: 'q2', startSeconds: 0, endSeconds: 0 },
    { id: 'q3', startSeconds: 0, endSeconds: 0 },
  ],
};
```

- [ ] **Step 2: Render editable section cards**

```js
renderSectionCard('第一节', state.sections[0]);
renderSectionCard('第二节', state.sections[1]);
renderSectionCard('第三节', state.sections[2]);
```

- [ ] **Step 3: Recompute size and timeline labels after every input change**

```js
const estimatedBytes = estimateClipBytes({
  sourceSizeBytes: state.sourceSizeBytes,
  sourceDurationSeconds: state.sourceDurationSeconds,
  startSeconds: section.startSeconds,
  endSeconds: section.endSeconds,
});
```

- [ ] **Step 4: Run the app and verify the labels update live**

Run:

```bash
npm start
```

Expected: changing a boundary updates the `1-35` style label and the size estimate without touching the master file.

### Task 5: Add export preview, split planning, and validation

**Files:**
- Modify: `renderer/match-workbench.js`
- Modify: `main/video-ffmpeg.js`
- Modify: `main.js`

- [ ] **Step 1: Implement the preview state**

```js
const preview = planPartsForSection({
  sectionName: '第一节',
  startSeconds: 80,
  endSeconds: 2325,
  limitBytes: 15.5 * 1024 * 1024 * 1024,
});
```

- [ ] **Step 2: Export each planned output through stream copy**

```js
for (const item of preview.outputs) {
  await window.footballApp.exportSection({
    sourcePath: state.sourcePath,
    startSeconds: item.startSeconds,
    endSeconds: item.endSeconds,
    outputPath: item.outputPath,
  });
  await window.footballApp.validateExport(item.outputPath);
}
```

- [ ] **Step 3: Run a manual smoke test with a real video**

Run:

```bash
npm start
```

Expected: select a merged master video, export `Q1/Q2/Q3`, and confirm the output files are readable and below the configured limit.

### Task 6: Bump the version and record the final checkpoint

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Set the version to V1.1**

```json
{
  "version": "1.1.0"
}
```

- [ ] **Step 2: Commit the finished work**

Run:

```bash
git add .
git commit -m "feat: match timeline section export"
```

Expected: a clean V1.1 checkpoint that preserves the original merge path.
