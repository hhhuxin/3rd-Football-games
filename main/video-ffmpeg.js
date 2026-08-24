const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

function parseTimestamp(value) {
  const match = String(value).match(/^(\d+):(\d{2}):(\d{2})(?:\.(\d+))?$/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(`0.${match[4] || 0}`);
}

function parseProbeText(text) {
  const durationMatch = String(text).match(/Duration:\s*(\d+:\d{2}:\d{2}(?:\.\d+)?)/i);
  const bitrateMatch = String(text).match(/bitrate:\s*([\d.]+)\s*kb\/s/i);
  const videoMatch = String(text).match(/Video:\s*([^,\s]+)/i);
  const sizeMatch = String(text).match(/(\d{2,5})x(\d{2,5})/);
  return {
    durationSeconds: durationMatch ? parseTimestamp(durationMatch[1]) : 0,
    bitrateKbps: bitrateMatch ? Number(bitrateMatch[1]) : 0,
    codec: videoMatch ? videoMatch[1].toLowerCase() : '',
    width: sizeMatch ? Number(sizeMatch[1]) : 0,
    height: sizeMatch ? Number(sizeMatch[2]) : 0,
  };
}

function isCompletedConversion({ outputExists, outputSize, processExited, exitCode }) {
  return Boolean(outputExists && Number(outputSize) > 0 && processExited && exitCode === 0);
}

function buildTrimArgs(sourcePath, startSeconds, endSeconds, outputPath) {
  const duration = Math.max(0, Number(endSeconds) - Number(startSeconds));
  return [
    '-hide_banner', '-y', '-ss', String(Number(startSeconds)), '-i', sourcePath, '-t', String(duration),
    '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-avoid_negative_ts', 'make_zero',
    '-movflags', '+faststart', outputPath,
  ];
}

function buildReencodeArgs(sourcePath, startSeconds, endSeconds, outputPath) {
  const duration = Math.max(0, Number(endSeconds) - Number(startSeconds));
  return [
    '-hide_banner', '-y', '-ss', String(Number(startSeconds)), '-i', sourcePath, '-t', String(duration),
    '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outputPath,
  ];
}

function runFfmpeg(ffmpegPath, args) {
  return new Promise((resolve, reject) => {
    let output = '';
    const child = spawn(ffmpegPath, args, { windowsHide: true });
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(output) : reject(new Error(output.slice(-2400))));
  });
}

async function probeVideo(ffmpegPath, filePath) {
  const text = await runFfmpeg(ffmpegPath, ['-hide_banner', '-i', filePath, '-f', 'null', '-']);
  const probe = parseProbeText(text);
  const stat = fs.statSync(filePath);
  if (!probe.bitrateKbps && probe.durationSeconds > 0) {
    probe.bitrateKbps = (stat.size * 8) / probe.durationSeconds / 1000;
  }
  return { ...probe, sizeBytes: stat.size, path: filePath };
}

async function exportTrimmedClip(ffmpegPath, { sourcePath, startSeconds, endSeconds, outputPath }) {
  if (!sourcePath || !fs.existsSync(sourcePath)) throw new Error('找不到完整比赛视频。');
  if (!outputPath) throw new Error('没有指定输出文件。');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  try {
    await runFfmpeg(ffmpegPath, buildTrimArgs(sourcePath, startSeconds, endSeconds, outputPath));
  } catch (copyError) {
    await runFfmpeg(ffmpegPath, buildReencodeArgs(sourcePath, startSeconds, endSeconds, outputPath)).catch((encodeError) => {
      throw new Error(`视频导出失败：${encodeError.message || copyError.message}`);
    });
  }
  return validateExport(outputPath);
}

function validateExport(filePath) {
  if (!filePath || !fs.existsSync(filePath)) throw new Error('导出文件不存在。');
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size <= 0) throw new Error('导出文件为空。');
  return { valid: true, path: filePath, sizeBytes: stat.size };
}

module.exports = {
  parseProbeText,
  isCompletedConversion,
  buildTrimArgs,
  buildReencodeArgs,
  probeVideo,
  exportTrimmedClip,
  validateExport,
};
