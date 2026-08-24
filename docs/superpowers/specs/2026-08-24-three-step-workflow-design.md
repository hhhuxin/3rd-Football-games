# Three-Step Football Video Workflow Design

## Goal

Reorganize the Electron app into three explicit workspaces: create the untouched `FULL.mp4` and mark arbitrary section boundaries, build the match timeline with event markers, then generate and export final section files.

## Page Responsibilities

### 1. 视频 Merge

- Select multiple DJI clips and fast-concatenate them into `FULL.mp4`.
- Keep the merged file as the complete source timeline, including waiting and blank time.
- Preview `FULL.mp4` in a large player with a scrubber and a canvas thumbnail of the current frame.
- Mark Start and End for every section.
- Default to three sections; allow 1-8 sections and editable section names so a fourth quarter or custom period is possible.
- Do not show event buttons, report generation, final section export, file-size planning, or Part output here.

### 2. 比赛时间轴

- Read the sections saved on page 1.
- Treat each section as a retained source range and display its local match clock from `N-00`.
- Show the source preview and a compact section list for jumping between ranges.
- Record goals, substitutions, shots, cards, and custom events here. Events store exact source time, section index, local section time, and display clock.
- Build the in-memory match timeline plan. Actual final files are generated on page 3.

### 3. 生成与导出

- Read the validated section plan from page 2.
- Estimate every section size against the editable default limit of 15.5 GB.
- Generate a whole section when it fits; split only the over-limit section into continuous Parts.
- Preserve section-local clocks across Parts and leave the original `FULL.mp4` untouched.
- Show output names, sizes, and export status. No source boundary editing or event capture here.

## Shared State

The renderer owns one `matchProject` object:

```js
{
  sourcePath,
  sourceDurationSeconds,
  sourceSizeBytes,
  sectionCount,
  sections: [{ id, name, startSeconds, endSeconds }],
  events: [{ type, player, note, absoluteSourceTime, sectionIndex, sectionLocalSeconds, displayClock }]
}
```

Page changes never discard this object. Page 1 updates source and section boundaries; page 2 derives match clocks and events; page 3 consumes the same validated plan for export.

## Boundary Rules

- Section ranges must be ordered, non-overlapping, positive length, and inside the source duration.
- Section count is not fixed to three. The default is three, with a numeric control allowing 1-8 sections.
- New sections use `第N节` names and can be renamed in the boundary editor.
- `formatMatchClock(index, localSeconds)` displays `1-35`, `2-12`, and `4-08` without losing exact seconds internally.

## Non-Goals

- no automated event detection
- no automatic Bilibili upload
- no generalized video editor
- no modification of the original `FULL.mp4`

