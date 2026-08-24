const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  probeVideo,
  exportTrimmedClip,
  composeMatchTimeline,
  validateExport,
  isCompletedConversion,
} = require('./main/video-ffmpeg');

let mainWindow;
const activeConversions = new Map();

function getFfmpegPath() {
  let ffmpegPath;
  try {
    ffmpegPath = require('ffmpeg-static');
  } catch (_error) {
    throw new Error('播放器兼容转换需要安装 FFmpeg 依赖。');
  }
  // electron-builder unpacks the executable, but the module path still points
  // into app.asar. Executables cannot be spawned from inside an asar archive.
  ffmpegPath = ffmpegPath.replace(/app\.asar([\\/])/i, 'app.asar.unpacked$1');
  if (!fs.existsSync(ffmpegPath)) {
    throw new Error(`找不到 FFmpeg 可执行文件：${ffmpegPath}`);
  }
  return ffmpegPath;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#121415',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  // Remove incomplete files left by an interrupted previous conversion.
  fs.rmSync(path.join(os.tmpdir(), 'sdbl-playback-cache'), { recursive: true, force: true });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('pick-video', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择 MP4 视频',
    properties: ['openFile'],
    filters: [{ name: 'MP4 视频', extensions: ['mp4', 'm4v', 'mov'] }]
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('save-report-image', async (_event, dataUrl, defaultName = '赛事赛况.png') => {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('无效的赛况图片数据。');
  }
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存发布赛况图片',
    defaultPath: path.join(app.getPath('pictures'), defaultName),
    filters: [{ name: 'PNG 图片', extensions: ['png'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const outputPath = result.filePath.toLowerCase().endsWith('.png') ? result.filePath : `${result.filePath}.png`;
  fs.writeFileSync(outputPath, Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64'));
  return { outputPath };
});

function runFfmpeg(args) {
  const ffmpegPath = getFfmpegPath();
  return new Promise((resolve, reject) => {
    const process = spawn(ffmpegPath, args, { windowsHide: true });
    let output = '';
    process.stderr.on('data', (chunk) => { output += chunk.toString(); });
    process.on('error', (error) => reject(error));
    process.on('close', (code) => code === 0 ? resolve(output) : reject(new Error(output.slice(-1200))));
  });
}

function startProgressiveConversion(inputPath, outputPath) {
  const ffmpegPath = getFfmpegPath();
  fs.rmSync(outputPath, { force: true });
  const process = spawn(ffmpegPath, [
    '-y', '-i', inputPath,
    '-map', '0:v:0', '-map', '0:a:0?',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k',
    '-movflags', '+empty_moov+default_base_moof+frag_keyframe', '-flush_packets', '1',
    outputPath
  ], { windowsHide: true });
  let output = '';
  let settled = false;
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  process.stderr.on('data', (chunk) => { output += chunk.toString(); });
  process.on('error', (error) => {
    if (!settled) rejectReady(error);
    fs.rmSync(outputPath, { force: true });
  });
  process.on('close', (code) => {
    if (!settled) {
      let outputSize = 0;
      try {
        outputSize = fs.statSync(outputPath).size;
      } catch (_error) {
        outputSize = 0;
      }
      if (isCompletedConversion({
        outputExists: fs.existsSync(outputPath),
        outputSize,
        processExited: true,
        exitCode: code,
      })) {
        settled = true;
        resolveReady();
      } else {
        rejectReady(new Error(output.slice(-1200)));
      }
    }
    activeConversions.delete(outputPath);
    if (code !== 0) fs.rmSync(outputPath, { force: true });
  });
  return { ready, process };
}

async function inspectVideoCodec(filePath) {
  try {
    // Read only the first packet so codec detection does not scan a two-hour recording.
    const output = await runFfmpeg(['-hide_banner', '-i', filePath, '-map', '0:v:0', '-c', 'copy', '-frames:v', '1', '-f', 'null', '-']);
    return output;
  } catch (error) {
    return error.message || '';
  }
}

async function inspectVideoInfo(filePath) {
  const text = await inspectVideoCodec(filePath);
  const match = text.match(/Video:\s*[^,\n]+,[^\n]*?(\d{2,5})x(\d{2,5})/i);
  return {
    width: match ? Number(match[1]) : 0,
    height: match ? Number(match[2]) : 0
  };
}

ipcMain.handle('prepare-video', async (_event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) throw new Error('找不到视频文件。');
  const probeText = await inspectVideoCodec(filePath);
  const videoLine = probeText.match(/Video:\s*([^,\s]+)/i);
  const codec = videoLine ? videoLine[1].toLowerCase() : '';
  const needsConversion = codec === 'mpeg4' || codec === 'msmpeg4v2' || codec === 'msmpeg4v3' || codec === 'wmv3' || codec === 'hevc' || codec === 'h265';
  if (!needsConversion) return { path: filePath, converted: false, codec };

  const stat = fs.statSync(filePath);
  const key = crypto.createHash('sha1').update(`${filePath}|${stat.size}|${stat.mtimeMs}`).digest('hex');
  const cacheDir = path.join(os.tmpdir(), 'sdbl-playback-cache');
  const outputPath = path.join(cacheDir, `${key}.stream.mp4`);
  fs.mkdirSync(cacheDir, { recursive: true });
  if (!fs.existsSync(outputPath)) {
    if (!activeConversions.has(outputPath)) activeConversions.set(outputPath, startProgressiveConversion(filePath, outputPath));
    await activeConversions.get(outputPath).ready;
  }
  return { path: outputPath, converted: true, codec, progressive: true };
});

ipcMain.handle('pick-video-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择要拼接的视频片段（可多选）',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: '视频文件', extensions: ['mp4', 'm4v', 'mov'] }]
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle('pick-video-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择包含视频片段的文件夹',
    properties: ['openDirectory']
  });
  return result.canceled ? null : result.filePaths[0];
});

function naturalSort(left, right) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

ipcMain.handle('list-video-folder', async (_event, folderPath) => {
  if (!folderPath || !fs.existsSync(folderPath)) return [];
  return fs.readdirSync(folderPath)
    .filter((name) => /\.(mp4|m4v|mov)$/i.test(name))
    .map((name) => path.join(folderPath, name))
    .sort(naturalSort);
});

ipcMain.handle('probe-video', async (_event, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) throw new Error('找不到完整比赛视频。');
  return probeVideo(getFfmpegPath(), filePath);
});

ipcMain.handle('pick-output-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择三节视频导出文件夹',
    properties: ['openDirectory', 'createDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('export-section', async (_event, payload) => {
  if (!payload || typeof payload !== 'object') throw new Error('无效的分节导出参数。');
  const result = await exportTrimmedClip(getFfmpegPath(), payload);
  mainWindow.webContents.send('section-export-progress', result);
  return result;
});

ipcMain.handle('compose-match-timeline', async (_event, payload) => {
  if (!payload || typeof payload !== 'object') throw new Error('无效的比赛时间轴参数。');
  if (!payload.sourcePath || !fs.existsSync(payload.sourcePath)) throw new Error('找不到完整比赛视频。');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存比赛时间轴预览',
    defaultPath: path.join(path.dirname(payload.sourcePath), 'MATCH_TIMELINE.mp4'),
    filters: [{ name: 'MP4 视频', extensions: ['mp4'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const outputPath = result.filePath.toLowerCase().endsWith('.mp4') ? result.filePath : `${result.filePath}.mp4`;
  return composeMatchTimeline(getFfmpegPath(), { ...payload, outputPath });
});

ipcMain.handle('validate-export', async (_event, filePath) => validateExport(filePath));

ipcMain.handle('merge-videos', async (_event, videoFiles) => {
  if (!Array.isArray(videoFiles) || videoFiles.length < 2) {
    throw new Error('请至少选择两个视频片段。');
  }
  const inputFiles = videoFiles
    .filter((filePath) => typeof filePath === 'string' && fs.existsSync(filePath))
    .sort(naturalSort);
  if (inputFiles.length !== videoFiles.length) {
    throw new Error('找不到待合并的视频文件。');
  }

  let ffmpegPath;
  try {
    ffmpegPath = getFfmpegPath();
  } catch (error) {
    throw new Error(`合并功能需要 FFmpeg 依赖；${error.message}`);
  }

  const defaultPath = path.join(
    path.dirname(inputFiles[0]),
    `merged_${new Date().toISOString().replace(/[:.]/g, '-')}.mp4`
  );
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存合并视频',
    defaultPath,
    filters: [{ name: 'MP4 视频', extensions: ['mp4'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };

  const outputPath = result.filePath.toLowerCase().endsWith('.mp4')
    ? result.filePath
    : `${result.filePath}.mp4`;
  const infos = await Promise.all(inputFiles.map(inspectVideoInfo));
  const firstInfo = infos[0];
  const needsPadding = infos.some((info) => info.width !== firstInfo.width || info.height !== firstInfo.height || info.height > info.width);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdbl-concat-'));
  let args;
  if (!needsPadding) {
    const concatListPath = path.join(tempDir, 'inputs.txt');
    const concatList = inputFiles
      .map((filePath) => `file '${filePath.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
      .join('\n');
    fs.writeFileSync(concatListPath, `${concatList}\n`, 'utf8');
    args = [
      '-y', '-f', 'concat', '-safe', '0', '-i', concatListPath,
      // Stream-copy mode is intentionally single-pass. Moving the moov atom
      // with +faststart would rewrite large output files a second time.
      '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy',
      outputPath
    ];
  } else {
    const targetWidth = Math.min(1920, Math.max(1280, firstInfo.width || 1920));
    const targetHeight = Math.round((targetWidth * 9) / 16 / 2) * 2;
    const inputs = inputFiles.flatMap((filePath) => ['-i', filePath]);
    const videoFilters = inputFiles.map((_, index) =>
      `[${index}:v:0]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1[v${index}]`
    );
    const concatInputs = inputFiles.map((_, index) => `[v${index}][${index}:a:0]`).join('');
    args = [
      '-y', ...inputs,
      '-filter_complex', `${videoFilters.join(';')};${concatInputs}concat=n=${inputFiles.length}:v=1:a=1[v][a]`,
      '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outputPath
    ];
  }

  return new Promise((resolve, reject) => {
    let lastProgress = 0;
    const ffmpeg = spawn(ffmpegPath, args, { windowsHide: true });
    ffmpeg.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      const match = text.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (match) {
        const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
        if (seconds - lastProgress >= 1) {
          lastProgress = seconds;
          mainWindow.webContents.send('merge-progress', { seconds });
        }
      }
    });
    ffmpeg.on('error', (error) => reject(new Error(`无法启动 FFmpeg：${error.message}`)));
    ffmpeg.on('close', (code) => {
      fs.rmSync(tempDir, { recursive: true, force: true });
      if (code === 0) resolve({ outputPath, count: inputFiles.length, mode: needsPadding ? 'padded' : 'copy' });
      else reject(new Error(`视频快速拼接失败（FFmpeg 退出代码 ${code}）。请确认各片段的编码参数一致。`));
    });
  });
});
