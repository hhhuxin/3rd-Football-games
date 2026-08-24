const test = require('node:test');
const assert = require('node:assert/strict');

const {
  formatMatchClock,
  validateSectionRanges,
  estimateClipBytes,
  planPartsForSection,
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
