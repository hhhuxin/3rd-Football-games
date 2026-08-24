const test = require('node:test');
const assert = require('node:assert/strict');

const {
  formatMatchClock,
  validateSectionRanges,
  estimateClipBytes,
  planPartsForSection,
  deriveEventTime,
  createMatchEvent,
} = require('../renderer/match-timeline');

test('formats section-local minutes as a readable match clock', () => {
  assert.equal(formatMatchClock(0, 35 * 60), '1-35');
  assert.equal(formatMatchClock(1, 12 * 60 + 7), '2-12');
  assert.equal(formatMatchClock(2, 8 * 60), '3-08');
});
test('rejects overlapping or invalid section ranges', () => {
  const result = validateSectionRanges([
    { startSeconds: 0, endSeconds: 1200 },
    { startSeconds: 1100, endSeconds: 2000 },
    { startSeconds: 2000, endSeconds: 3000 },
  ], 3600);

  assert.equal(result.valid, false);
  assert.match(result.errors[0], /重叠/);
});

test('accepts ordered section ranges inside the master duration', () => {
  const result = validateSectionRanges([
    { startSeconds: 80, endSeconds: 2325 },
    { startSeconds: 2410, endSeconds: 4650 },
    { startSeconds: 4740, endSeconds: 7050 },
  ], 7200);

  assert.deepEqual(result, { valid: true, errors: [] });
});

test('accepts four ordered sections for a four-quarter match', () => {
  const result = validateSectionRanges([
    { startSeconds: 0, endSeconds: 900 },
    { startSeconds: 920, endSeconds: 1820 },
    { startSeconds: 1840, endSeconds: 2740 },
    { startSeconds: 2760, endSeconds: 3660 },
  ], 4000);

  assert.equal(result.valid, true);
});

test('maps an absolute source time to section-local match time', () => {
  const event = deriveEventTime([
    { startSeconds: 80, endSeconds: 2325 },
    { startSeconds: 2410, endSeconds: 4650 },
    { startSeconds: 4740, endSeconds: 7050 },
    { startSeconds: 7140, endSeconds: 8050 },
  ], 3130);

  assert.deepEqual(event, {
    sectionIndex: 1,
    sectionLocalSeconds: 720,
    displayClock: '2-12',
  });
});

test('creates an event record with both source and match timeline data', () => {
  assert.deepEqual(createMatchEvent({
    type: '进球',
    player: '8号',
    note: '反击',
    absoluteSourceTime: 3130,
  }, [
    { startSeconds: 80, endSeconds: 2325 },
    { startSeconds: 2410, endSeconds: 4650 },
  ]), {
    type: '进球',
    player: '8号',
    note: '反击',
    absoluteSourceTime: 3130,
    sectionIndex: 1,
    sectionLocalSeconds: 720,
    displayClock: '2-12',
  });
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
    outputDirectory: 'C:/exports',
  });

  assert.ok(plan.outputs.length >= 3);
  assert.ok(plan.outputs.every((item) => item.estimatedBytes <= 400));
  assert.equal(plan.outputs[0].outputName, 'Q1_Part1.mp4');
  assert.equal(plan.outputs.at(-1).endSeconds, 100);
});

test('names a fourth section Q4 instead of clamping to Q3', () => {
  const plan = planPartsForSection({
    sectionName: '第四节',
    sectionIndex: 3,
    sourceSizeBytes: 1000,
    sourceDurationSeconds: 100,
    startSeconds: 0,
    endSeconds: 50,
    limitBytes: 900,
  });

  assert.equal(plan.outputs[0].outputName, 'Q4.mp4');
});
