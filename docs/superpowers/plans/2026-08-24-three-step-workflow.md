# Three-Step Football Video Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the renderer into Merge, Match Timeline, and Generate/Export tabs while supporting arbitrary section counts and moving event marking to the Match Timeline tab.

**Architecture:** Keep the existing Electron main process and FFmpeg bridge. Replace the two-mode renderer shell with three workspaces and one shared `matchProject` state module. Reuse the existing pure timeline math and export planner, while moving source-boundary editing to the Merge workspace and event capture to the Match Timeline workspace.

**Tech Stack:** Electron, vanilla JavaScript, HTML/CSS, Node.js built-in `node:test`, existing `ffmpeg-static` bridge.

---

### Task 1: Extend shared timeline math for variable section counts

**Files:**
- Modify: `renderer/match-timeline.js`
- Modify: `tests/match-timeline.test.js`

- [ ] Add failing tests for validating a four-section timeline and for deriving a section-local event clock.
- [ ] Run `npm test` and confirm the new tests fail because validation is hard-coded to three sections.
- [ ] Change validation to accept 1-8 sections and keep overlap/range checks.
- [ ] Add helpers to derive a section-local event record from absolute source time.
- [ ] Run `npm test` and confirm the timeline tests pass.

### Task 2: Add shared renderer project state

**Files:**
- Create: `renderer/match-project.js`
- Create: `tests/project-state.test.js`

- [ ] Add failing tests for default three sections, growing to four, and preserving existing boundaries while adding a section.
- [ ] Run the focused test and confirm the module is missing.
- [ ] Implement the browser/CommonJS-compatible state factory and section-count update function.
- [ ] Run the focused test and confirm it passes.

### Task 3: Rebuild the three-workspace markup

**Files:**
- Modify: `renderer/index.html`
- Modify: `renderer/styles.css`
- Modify: `tests/ui-markup.test.js`

- [ ] Add failing markup checks for three tabs, Merge-only controls, Match Timeline event controls, and Generate/Export controls.
- [ ] Run the markup test and confirm it fails against the current two-tab markup.
- [ ] Add three tab buttons and three workspace containers.
- [ ] Move source selection, FULL preview, section editor, count control, and thumbnail canvas into page 1.
- [ ] Add Match Timeline preview, section plan, and event buttons to page 2.
- [ ] Add export plan and output status to page 3.
- [ ] Run the markup test and confirm it passes.

### Task 4: Simplify Merge page and implement boundary marking

**Files:**
- Modify: `renderer/renderer.js`
- Create: `renderer/merge-workspace.js`
- Modify: `renderer/index.html`

- [ ] Add failing tests for setting a section start/end from the player time and for drawing a current-frame thumbnail.
- [ ] Implement Merge-only file selection and existing fast merge behavior through the shared project state.
- [ ] Add dynamic 1-8 section cards with editable names and Start/End controls.
- [ ] Draw the current video frame to the small canvas thumbnail on `timeupdate`.
- [ ] Remove event buttons, report generation, and final export controls from page 1.
- [ ] Run focused tests and manually verify section count 3 -> 4.

### Task 5: Implement Match Timeline page and event marking

**Files:**
- Create: `renderer/match-timeline-workspace.js`
- Modify: `renderer/index.html`
- Modify: `renderer/styles.css`
- Create: `tests/match-events.test.js`

- [ ] Add failing tests for mapping an absolute source timestamp to section index, local seconds, and `N-MM` display clock.
- [ ] Implement section plan rendering from shared project state.
- [ ] Add section jump controls and event dialog/buttons on this page only.
- [ ] Store event records with absolute source time and derived local match time.
- [ ] Run the focused event tests and verify events remain grouped by variable section count.

### Task 6: Move export planning to page 3

**Files:**
- Create: `renderer/export-workspace.js`
- Modify: `renderer/index.html`
- Modify: `preload.js`
- Modify: `main.js`

- [ ] Render the validated sections from shared state as an export plan without editable source boundaries.
- [ ] Reuse `planPartsForSection` for every section and show direct outputs or continuous Part outputs.
- [ ] Keep export IPC on the existing stream-copy-first path and validate every result.
- [ ] Run the full suite and manually verify a four-section plan produces `Q1` through `Q4` names.

### Task 7: Final verification and checkpoint

**Files:**
- Modify: `package.json` only if the test list changes.

- [ ] Run `npm test` and confirm all tests pass.
- [ ] Run `node --check` on all renderer and main-process JavaScript files.
- [ ] Run `git diff --check` and inspect the rendered app manually.
- [ ] Commit as `feat: organize three-step video workflow`.

