const video = document.getElementById('video');
const videoFrame = document.getElementById('videoFrame');
const timeline = document.getElementById('timeline');
const timeLabel = document.getElementById('timeLabel');
const playButton = document.getElementById('playButton');
const fullscreenButton = document.getElementById('fullscreenButton');
const fullscreenPlayButton = document.getElementById('fullscreenPlayButton');
const fullscreenControls = document.getElementById('fullscreenControls');
const fullscreenTimeLabel = document.getElementById('fullscreenTimeLabel');
const mergeButton = document.getElementById('mergeButton');
const mergeStatus = document.getElementById('mergeStatus');
const toast = document.getElementById('toast');
const timelineEvents = document.getElementById('timelineEvents');
const timelineProgress = document.getElementById('timelineProgress');
const timelineMarkers = document.getElementById('timelineMarkers');
const timelineRuler = document.getElementById('timelineRuler');
const sectionBadge = document.getElementById('sectionBadge');
const eventTimeHint = document.getElementById('eventTimeHint');
const eventDialog = document.getElementById('eventDialog');
const eventForm = document.getElementById('eventForm');
const eventDialogTitle = document.getElementById('eventDialogTitle');
const eventDialogTime = document.getElementById('eventDialogTime');
const customTypeField = document.getElementById('customTypeField');
const customEventType = document.getElementById('customEventType');
const reportButton = document.getElementById('reportButton');
const reportStatus = document.getElementById('reportStatus');
const eventPlayer = document.getElementById('eventPlayer');
const eventNote = document.getElementById('eventNote');

let mergeFiles = [];
let toastTimer;
let pendingEventType = '';
let pendingEventTime = 0;
const matchEvents = [];
const sectionDuration = 30 * 60;
const sectionNames = ['第一节', '第二节', '第三节'];

function displayFileName(filePath) {
  return filePath.split(/[\\/]/).pop();
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '00:00';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function sectionForTime(seconds) {
  return Math.min(sectionNames.length - 1, Math.max(0, Math.floor((seconds || 0) / sectionDuration)));
}

function updateTimelineClock() {
  const sectionIndex = sectionForTime(video.currentTime);
  sectionBadge.textContent = sectionNames[sectionIndex];
  eventTimeHint.textContent = `当前 ${formatTime(video.currentTime)}`;
  const progress = video.duration ? Math.min(1, Math.max(0, video.currentTime / video.duration)) : 0;
  timelineProgress.style.width = `${progress * 100}%`;
}

function eventIcon(type) {
  if (type === '进球') return '⚽';
  if (type === '丢球') return '⚽×';
  if (type === '威胁进攻') return '⚡';
  if (type === '超距失误') return '✕';
  if (type === '换人') return '🔄';
  if (type === '扑救') return '🧤';
  if (type === '精彩') return '🔥';
  return '😂';
}

function roundedRect(context, x, y, width, height, radius, fill, stroke) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  if (fill) { context.fillStyle = fill; context.fill(); }
  if (stroke) { context.strokeStyle = stroke; context.stroke(); }
}

function drawReportImage() {
  const events = [...matchEvents].sort((a, b) => a.time - b.time);
  const grouped = sectionNames.map((_name, sectionIndex) => ({ sectionIndex, events: sectionEvents(sectionIndex) })).filter((group) => group.events.length);
  const width = 900;
  const height = Math.max(1050, 300 + events.length * 122 + grouped.length * 70);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#191b1f';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#f4f0e7';
  context.font = '700 38px "Microsoft YaHei", sans-serif';
  context.fillText('山顶部落足球赛况', 58, 72);
  context.fillStyle = '#a8b09f';
  context.font = '18px "Microsoft YaHei", sans-serif';
  context.fillText(new Date().toLocaleDateString('zh-CN'), 60, 108);
  context.fillStyle = '#b8ff47';
  context.font = '700 20px "Microsoft YaHei", sans-serif';
  context.fillText('赛事事件时间轴', 650, 76);
  const lineX = width / 2;
  const top = 170;
  const bottom = height - 80;
  context.strokeStyle = '#35bf59';
  context.lineWidth = 5;
  context.beginPath(); context.moveTo(lineX, top); context.lineTo(lineX, bottom); context.stroke();
  let row = 0;
  let currentSection = -1;
  events.forEach((event, index) => {
    if (event.sectionIndex !== currentSection) {
      currentSection = event.sectionIndex;
      const sectionY = top + row * 122 - 25;
      context.fillStyle = '#b8ff47';
      context.font = '700 22px "Microsoft YaHei", sans-serif';
      context.fillText(sectionNames[currentSection], 58, sectionY);
      row += 0.45;
    }
    const y = top + row * 122;
    const left = index % 2 === 0;
    const cardX = left ? 55 : 480;
    const cardW = 365;
    context.fillStyle = '#25292b';
    roundedRect(context, cardX, y - 35, cardW, 88, 8, '#25292b', '#3b4443');
    context.fillStyle = '#c8ff6d';
    context.beginPath(); context.arc(lineX, y, 24, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#111511';
    context.font = '700 16px Arial';
    context.textAlign = 'center'; context.fillText(String(index + 1), lineX, y + 6); context.textAlign = 'left';
    context.fillStyle = '#f4f0e7';
    context.font = '700 21px "Microsoft YaHei", sans-serif';
    context.fillText(`${eventIcon(event.type)}  ${event.type}`, cardX + 18, y - 5);
    context.fillStyle = '#b8ff47';
    context.font = '700 16px Arial';
    context.fillText(formatTime(event.time - event.sectionIndex * sectionDuration), cardX + 18, y + 24);
    context.fillStyle = '#d7ddd4';
    context.font = '16px "Microsoft YaHei", sans-serif';
    context.fillText(event.player || '未填写姓名', cardX + 110, y + 24);
    if (event.note) {
      context.fillStyle = '#9ca79a';
      context.font = '14px "Microsoft YaHei", sans-serif';
      context.fillText(event.note.slice(0, 26), cardX + 18, y + 47);
    }
    row += 1;
  });
  if (!events.length) {
    context.fillStyle = '#9ca79a';
    context.font = '20px "Microsoft YaHei", sans-serif';
    context.fillText('暂无赛事事件，请先在播放器中进行打点。', 210, 260);
  }
  return canvas.toDataURL('image/png');
}

function sectionEvents(sectionIndex) {
  return matchEvents.filter((event) => event.sectionIndex === sectionIndex).sort((a, b) => a.time - b.time);
}

function renderTimelineMarkers() {
  if (!video.duration) {
    timelineMarkers.innerHTML = '';
    return;
  }
  let markup = '';
  sectionNames.forEach((_name, sectionIndex) => {
    sectionEvents(sectionIndex).forEach((event, index) => {
      const percent = Math.min(100, Math.max(0, (event.time / video.duration) * 100));
      markup += `<button type="button" class="timeline-marker" data-marker-id="${event.id}" style="left:${percent}%" title="${escapeHtml(event.type)} · ${formatTime(event.time)}"><span class="timeline-marker-number">${index + 1}</span><span class="timeline-marker-icon">${eventIcon(event.type)}</span></button>`;
    });
  });
  timelineMarkers.innerHTML = markup;
}

function updateTimelineRuler() {
  if (!video.duration) return;
  const labels = timelineRuler.querySelectorAll('span');
  labels.forEach((label, index) => { label.textContent = formatTime((video.duration * index) / (labels.length - 1)); });
}

function renderTimelineEvents() {
  if (!matchEvents.length) {
    timelineEvents.innerHTML = '<p class="timeline-empty">播放视频后，在右侧选择事件进行打点</p>';
    renderTimelineMarkers();
    return;
  }
  const groups = sectionNames.map((name, sectionIndex) => {
    const items = sectionEvents(sectionIndex);
    if (!items.length) return '';
    return `<div class="event-section-title">${name}</div>${items.map((event, index) => `
      <div class="event-item" data-event-id="${event.id}">
        <span class="event-minute">${index + 1}<br>${formatTime(event.time - event.sectionIndex * sectionDuration)}</span>
        <span class="event-copy"><strong><span class="event-type-icon">${eventIcon(event.type)}</span> ${escapeHtml(event.type)}${event.player ? ` · ${escapeHtml(event.player)}` : ''}</strong>${event.note ? `<span class="event-note">${escapeHtml(event.note)}</span>` : ''}</span>
        <span class="event-actions"><button type="button" data-action="jump" title="跳转到事件">定位</button><button type="button" data-action="delete" title="删除事件">删除</button></span>
      </div>
    `).join('')}`;
  }).join('');
  timelineEvents.innerHTML = groups || '<p class="timeline-empty">尚未记录事件</p>';
  renderTimelineMarkers();
}

function openEventDialog(type) {
  if (!video.src || !Number.isFinite(video.currentTime)) {
    showToast('请先打开视频，再进行事件打点。');
    return;
  }
  pendingEventType = type;
  pendingEventTime = video.currentTime;
  video.pause();
  eventDialogTitle.textContent = `记录${type}`;
  eventDialogTime.textContent = `${sectionNames[sectionForTime(pendingEventTime)]} · ${formatTime(pendingEventTime)}`;
  customTypeField.hidden = type !== '自定义';
  customEventType.value = '';
  eventPlayer.value = '';
  eventNote.value = '';
  eventDialog.showModal();
  (type === '自定义' ? customEventType : eventPlayer).focus();
}

function showToast(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
}

async function chooseVideo() {
  const filePath = await window.footballApp.pickVideo();
  if (!filePath) return;
  try {
    mergeStatus.textContent = '正在检查视频编码...';
    const prepared = await window.footballApp.prepareVideo(filePath);
    if (prepared.converted) {
      showToast(prepared.progressive ? '视频正在后台转换，已先开始播放。' : '该视频编码不兼容，已自动转换为可播放画面。');
    }
    loadForPlayback(prepared.path);
  } catch (error) {
    showToast(`视频准备失败：${error.message}`);
  } finally {
    mergeStatus.textContent = mergeFiles.length >= 2 ? `${mergeFiles.length} 个片段已就绪` : '按文件名排序后直接拼接，不重新编码';
  }
}

function renderSequenceList() {
  const list = document.getElementById('sequenceList');
  const countLabel = document.getElementById('mergeCountLabel');
  countLabel.textContent = `${mergeFiles.length} 个片段`;
  if (!mergeFiles.length) {
    list.innerHTML = '<p class="sequence-empty">尚未选择视频片段</p>';
    return;
  }
  list.innerHTML = mergeFiles.map((filePath, index) => `
    <div class="sequence-item" title="${filePath.replace(/"/g, '&quot;')}">
      <span class="file-index">${String(index + 1).padStart(2, '0')}</span>
      <span class="sequence-name">${displayFileName(filePath)}</span>
    </div>
  `).join('');
}

function setMergeFiles(filePaths) {
  mergeFiles = [...new Set(filePaths)].sort((a, b) => displayFileName(a).localeCompare(displayFileName(b), undefined, { numeric: true, sensitivity: 'base' }));
  renderSequenceList();
}

async function chooseMergeFiles() {
  const selected = await window.footballApp.pickVideoFiles();
  if (selected.length) setMergeFiles(selected);
}

async function chooseMergeFolder() {
  const folderPath = await window.footballApp.pickVideoFolder();
  if (!folderPath) return;
  const selected = await window.footballApp.listVideoFolder(folderPath);
  if (!selected.length) {
    showToast('该文件夹中没有 MP4 视频。');
    return;
  }
  setMergeFiles(selected);
}

function loadForPlayback(filePath) {
  // Encode each path segment so spaces, # and other Windows filename characters
  // do not get interpreted as part of the file URL.
  const normalizedPath = filePath.replace(/\\/g, '/');
  const segments = normalizedPath.split('/');
  const fileUrl = `file:///${segments[0]}/${segments.slice(1).map((segment) => encodeURIComponent(segment)).join('/')}`;
  videoFrame.style.removeProperty('--video-aspect');
  video.src = fileUrl;
  videoFrame.classList.add('has-video');
  video.load();
  video.play().catch(() => {});
  video.focus({ preventScroll: true });
}

function togglePlayback() {
  if (!video.src) return chooseVideo();
  if (video.paused) video.play();
  else video.pause();
}

document.getElementById('openButton').addEventListener('click', () => chooseVideo());
document.getElementById('addVideoButton').addEventListener('click', chooseMergeFiles);
document.getElementById('chooseFilesButton').addEventListener('click', chooseMergeFiles);
document.getElementById('chooseFolderButton').addEventListener('click', chooseMergeFolder);
playButton.addEventListener('click', togglePlayback);
fullscreenPlayButton.addEventListener('click', togglePlayback);
document.getElementById('backButton').addEventListener('click', () => { video.currentTime = Math.max(0, video.currentTime - 5); });
document.getElementById('forwardButton').addEventListener('click', () => { video.currentTime = Math.min(video.duration || 0, video.currentTime + 5); });

document.querySelectorAll('[data-speed]').forEach((button) => {
  button.addEventListener('click', () => {
    video.playbackRate = Number(button.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((item) => item.classList.toggle('active', item === button));
  });
});

document.querySelectorAll('[data-speed]').forEach((button) => {
  const clone = button.cloneNode(true);
  clone.addEventListener('click', () => {
    video.playbackRate = Number(clone.dataset.speed);
    document.querySelectorAll('[data-speed]').forEach((item) => item.classList.toggle('active', Number(item.dataset.speed) === video.playbackRate));
  });
  document.getElementById('fullscreenSpeedGroup').appendChild(clone);
});

async function toggleFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await videoFrame.requestFullscreen();
}

fullscreenButton.addEventListener('click', () => toggleFullscreen().catch(() => showToast('当前系统不支持全屏播放。')));
document.addEventListener('fullscreenchange', () => {
  const active = document.fullscreenElement === videoFrame || videoFrame.matches(':fullscreen');
  videoFrame.classList.toggle('is-fullscreen', active);
  fullscreenButton.textContent = active ? '退出全屏' : '全屏';
  fullscreenControls.hidden = false;
  fullscreenControls.classList.toggle('visible', active);
});

video.addEventListener('play', () => { playButton.textContent = 'II'; fullscreenPlayButton.textContent = 'II'; });
video.addEventListener('pause', () => { playButton.textContent = '\u25b6'; fullscreenPlayButton.textContent = '\u25b6'; });
video.addEventListener('loadedmetadata', () => {
  if (video.videoWidth && video.videoHeight) {
    videoFrame.style.setProperty('--video-aspect', `${video.videoWidth} / ${video.videoHeight}`);
  }
  const label = `${formatTime(0)} / ${formatTime(video.duration)}`;
  timeLabel.textContent = label;
  fullscreenTimeLabel.textContent = label;
  updateTimelineRuler();
  renderTimelineMarkers();
  updateTimelineClock();
});
video.addEventListener('timeupdate', () => {
  timeline.value = video.duration ? String((video.currentTime / video.duration) * 1000) : '0';
  const label = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
  timeLabel.textContent = label;
  fullscreenTimeLabel.textContent = label;
  updateTimelineClock();
});
video.addEventListener('ended', () => { playButton.textContent = '\u25b6'; fullscreenPlayButton.textContent = '\u25b6'; });
video.addEventListener('error', () => showToast('该视频仍无法显示画面，请确认文件完整且包含有效视频轨道。'));
timeline.addEventListener('input', () => {
  if (video.duration) {
    video.currentTime = (Number(timeline.value) / 1000) * video.duration;
    updateTimelineClock();
  }
});

document.querySelectorAll('[data-event-type]').forEach((button) => {
  button.addEventListener('click', () => openEventDialog(button.dataset.eventType));
});

eventForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const finalType = pendingEventType === '自定义' ? customEventType.value.trim() : pendingEventType;
  if (!finalType) {
    showToast('请输入自定义事件名称。');
    customEventType.focus();
    return;
  }
  matchEvents.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type: finalType,
    time: pendingEventTime,
    sectionIndex: sectionForTime(pendingEventTime),
    player: eventPlayer.value.trim(),
    note: eventNote.value.trim()
  });
  renderTimelineEvents();
  eventDialog.close();
  showToast(`${finalType}已记录：${formatTime(pendingEventTime)}`);
});

timelineMarkers.addEventListener('click', (event) => {
  const marker = event.target.closest('[data-marker-id]');
  if (!marker) return;
  const record = matchEvents.find((entry) => entry.id === marker.dataset.markerId);
  if (record) video.currentTime = record.time;
});

reportButton.addEventListener('click', async () => {
  if (!matchEvents.length) {
    showToast('请至少记录一个赛事事件后再生成赛况。');
    return;
  }
  reportButton.disabled = true;
  reportStatus.textContent = '正在生成赛况图片...';
  try {
    const result = await window.footballApp.saveReportImage(drawReportImage(), `山顶部落赛况-${new Date().toISOString().slice(0, 10)}.png`);
    if (result.canceled) reportStatus.textContent = '已取消保存。';
    else {
      reportStatus.textContent = `已保存：${displayFileName(result.outputPath)}`;
      showToast(`赛况图片已保存：${result.outputPath}`);
    }
  } catch (error) {
    reportStatus.textContent = error.message;
    showToast(error.message);
  } finally {
    reportButton.disabled = false;
  }
});

document.getElementById('eventCancelButton').addEventListener('click', () => eventDialog.close());
document.getElementById('eventCancelAction').addEventListener('click', () => eventDialog.close());
timelineEvents.addEventListener('click', (event) => {
  const action = event.target.closest('[data-action]');
  const item = event.target.closest('[data-event-id]');
  if (!action || !item) return;
  const record = matchEvents.find((entry) => entry.id === item.dataset.eventId);
  if (!record) return;
  if (action.dataset.action === 'jump') {
    video.currentTime = record.time;
    updateTimelineClock();
  } else if (action.dataset.action === 'delete') {
    const index = matchEvents.findIndex((entry) => entry.id === record.id);
    if (index >= 0) matchEvents.splice(index, 1);
    renderTimelineEvents();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.target.matches('input, button, textarea, select')) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    toggleFullscreen().catch(() => showToast('当前系统不支持全屏播放。'));
  } else if (event.key === 'Escape' && document.fullscreenElement) {
    event.preventDefault();
    document.exitFullscreen().catch(() => {});
  } else if (event.code === 'Space') {
    event.preventDefault();
    togglePlayback();
  } else if (event.key === 'ArrowLeft' && video.duration) {
    event.preventDefault();
    video.currentTime = Math.max(0, video.currentTime - 5);
  } else if (event.key === 'ArrowRight' && video.duration) {
    event.preventDefault();
    video.currentTime = Math.min(video.duration, video.currentTime + 5);
  }
});

mergeButton.addEventListener('click', async () => {
  if (mergeFiles.length < 2) {
    showToast('请至少选择两个视频片段。');
    return;
  }
  mergeButton.disabled = true;
  mergeButton.textContent = '正在合并...';
    mergeStatus.textContent = '正在按文件名快速拼接，不重新编码。';
  try {
    const result = await window.footballApp.mergeVideos(mergeFiles);
    if (result.canceled) {
      mergeStatus.textContent = '已取消保存。';
    } else {
      mergeStatus.textContent = result.mode === 'padded'
        ? `已拼接 ${result.count} 个片段（竖屏已加黑边）：${displayFileName(result.outputPath)}`
        : `已快速拼接 ${result.count} 个片段：${displayFileName(result.outputPath)}`;
      showToast(`拼接完成：${result.outputPath}`);
    }
  } catch (error) {
    mergeStatus.textContent = error.message;
    showToast(error.message);
  } finally {
    mergeButton.disabled = false;
    mergeButton.textContent = '快速拼接并保存 MP4';
  }
});

window.footballApp.onMergeProgress(() => {
  mergeStatus.textContent = 'FFmpeg 正在合并视频，请稍候。';
});
