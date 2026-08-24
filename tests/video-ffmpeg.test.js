const test = require('node:test');
const assert = require('node:assert/strict');

const { buildTrimArgs, parseProbeText, isCompletedConversion } = require('../main/video-ffmpeg');

test('parses duration and bitrate from ffmpeg stderr', () => {
  const probe = parseProbeText('Duration: 00:38:20.00, start: 0.000000, bitrate: 14500 kb/s');

  assert.equal(probe.durationSeconds, 2300);
  assert.equal(probe.bitrateKbps, 14500);
});
test('builds a stream-copy trim command with an isolated section timeline', () => {
  const args = buildTrimArgs('C:/video/full.mp4', 80, 2325, 'C:/video/Q1.mp4');

  assert.deepEqual(args.slice(0, 7), [
    '-hide_banner', '-y', '-ss', '80', '-i', 'C:/video/full.mp4', '-t',
  ]);
  assert.ok(args.includes('2245'));
  assert.ok(args.includes('-c'));
  assert.ok(args.includes('copy'));
});

test('does not mark a partially written playback conversion as ready', () => {
  assert.equal(isCompletedConversion({
    outputExists: true,
    outputSize: 64 * 1024,
    processExited: false,
    exitCode: null,
  }), false);

  assert.equal(isCompletedConversion({
    outputExists: true,
    outputSize: 64 * 1024,
    processExited: true,
    exitCode: 0,
  }), true);
});
