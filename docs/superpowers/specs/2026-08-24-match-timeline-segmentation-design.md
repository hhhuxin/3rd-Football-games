# Match Timeline and Section Export Design

## Goal
Add a second workflow for an already merged master video: define three manual match sections, show a match timeline using `1-35` style labels, estimate section sizes against a configurable Bilibili safety limit, and export `Q1/Q2/Q3` files with automatic `Part` splitting when a section still exceeds the limit.

## Recommended Shape
Keep the current V1.0 merge workflow intact. Add a separate match workspace that reuses the same Electron shell but introduces a new section editor, size preview, and export pipeline. The merge tab continues to behave exactly as it does today.

## Data Model
- Source video: `sourcePath`, `sourceSizeBytes`, `sourceDurationSeconds`, `sourceBitrateKbps`
- Section range: `sectionIndex`, `startSeconds`, `endSeconds`, `displayStart`, `displayEnd`
- Export plan: `sectionName`, `clipStartSeconds`, `clipEndSeconds`, `estimatedBytes`, `parts[]`
- Part plan: `partIndex`, `startSeconds`, `endSeconds`, `estimatedBytes`, `outputName`
- Match timeline event: `absoluteSourceTime`, `sectionIndex`, `sectionLocalSeconds`, `displayClock`

## Timeline Rules
- The full merged master keeps absolute time.
- Each generated section resets to `00:00` for playback and export.
- The UI displays match time as `1-35`, `2-12`, `3-08` style labels.
- Internally the app keeps the exact source timestamp plus the derived section-local time so events and jumps remain precise.

## UI Flow
1. User opens or drops a merged master video.
2. User edits the three section boundaries.
3. The app recalculates each section's estimated size.
4. If a section fits, it exports directly as `Q1.mp4`, `Q2.mp4`, or `Q3.mp4`.
5. If a section still exceeds the safety limit, the app proposes `Part` splitting for that section only.
6. The original master file is never deleted or modified.

## Export Rules
- Default target limit: `15.5 GB`
- Limit must be user editable.
- Stream copy is the default export path.
- Re-encoding is a fallback only if stream-copy export cannot produce a valid file.
- `Part` boundaries are chosen conservatively so the first part stays under the safety limit.
- If a section still exceeds the limit after one split, the planner continues splitting until every output is safe.

## Main Process Contract
Expose small IPC methods for:
- probing duration, bitrate, codec, and dimensions
- exporting a trimmed clip by source time range
- validating an output file after export

## Non-Goals
- no AI section detection
- no automated upload to Bilibili
- no generalized video editor
- no rewrite of the current merge pipeline
