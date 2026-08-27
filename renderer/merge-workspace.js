(() => {
  const video = document.getElementById('video');
  const videoFrame = document.getElementById('videoFrame');
  const timeline = document.getElementById('timeline');
  const timeLabel = document.getElementById('timeLabel');
  const playButton = document.getElementById('playButton');
  const mergeButton = document.getElementById('mergeButton');
  const mergeStatus = document.getElementById('mergeStatus');
  const sequenceList = document.getElementById('sequenceList');
  const mergeCountLabel = document.getElementById('mergeCountLabel');
  const sectionCountInput = document.getElementById('sectionCountInput');
  const sectionCards = document.getElementById('mergeSectionCards');
  const boundaryStatus = document.getElementById('mergeBoundaryStatus');
  const continueButton = document.getElementById('mergeContinueButton');
  const thumbnail = document.getElementById('markerPreviewCanvas');
  const thumbnailContext = thumbnail.getContext('2d');
  let mergeFiles = [];
  let speed = 1;

  function parseTimeInput(value) {
    const parts = String(value || '').trim().split(':').map(Number);
    if (parts.length === 1 && Number.isFinite(parts[0])) return parts[0];
    if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  }

  function defaultSections(duration, count) {
    const span = duration / count;
    return Array.from({ length: count }, (_value, index) => ({
      id: `q${index + 1}`,
      name: index < 4 ? ['第一节', '第二节', '第三节', '第四节'][index] : `第${index + 1}节`,
      startSeconds: span * index,
      endSeconds: index === count - 1 ? duration : span * (index + 1),
    }));
  }

  function renderSequence() {
    mergeCountLabel.textContent = `${mergeFiles.length} 个片段`;
    sequenceList.innerHTML = mergeFiles.length
      ? mergeFiles.map((filePath, index) => `<div class="sequence-item"><span class="file-index">${String(index + 1).padStart(2, '0')}</span><span class="sequence-name">${window.displayFileName(filePath)}</span></div>`).join('')
      : '<p class="sequence-empty">尚未选择视频片段</p>';
  }

  function renderSections() {
    sectionCountInput.value = window.matchProject.sections.length;
    sectionCards.innerHTML = window.matchProject.sections.map((section, index) => `
      <article class="boundary-card" data-section-index="${index}">
        <div class="boundary-heading"><input class="section-name-input" data-field="name" value="${section.name}" /><span data-boundary-state>待设置</span></div>
        <div class="boundary-fields"><label>开始<input type="text" data-field="startSeconds" value="${window.formatVideoTime(section.startSeconds)}" /></label><button type="button" class="boundary-button" data-boundary="start">取当前</button><label>结束<input type="text" data-field="endSeconds" value="${window.formatVideoTime(section.endSeconds)}" /></label><button type="button" class="boundary-button" data-boundary="end">取当前</button></div>
        <div class="boundary-summary"><span data-boundary-range>原始时间 -- → --</span><span data-boundary-duration>节内 --</span></div>
      </article>`).join('');
    refreshSections();
  }

  function refreshSections() {
    const project = window.matchProject;
    const hasSource = Boolean(project.sourcePath && project.sourceDurationSeconds > 0);
    const validation = hasSource
      ? window.matchTimeline.validateSectionRanges(project.sections, project.sourceDurationSeconds)
      : { valid: false, errors: ['请先生成或打开 FULL.mp4。'] };
    project.sections.forEach((section, index) => {
      const card = sectionCards.querySelector(`[data-section-index="${index}"]`);
      if (!card) return;
      const localDuration = Math.max(0, (section.endSeconds || 0) - (section.startSeconds || 0));
      const error = validation.errors.find((item) => item.includes(`第${index + 1}节`));
      card.querySelector('[data-boundary-state]').textContent = error ? '需要调整' : (hasSource ? '已设置' : '待设置');
      card.querySelector('[data-boundary-range]').textContent = `原始时间 ${window.formatVideoTime(section.startSeconds)} → ${window.formatVideoTime(section.endSeconds)}`;
      card.querySelector('[data-boundary-duration]').textContent = localDuration > 0 ? `节内 ${window.formatVideoTime(localDuration)}` : '节内 --';
      card.classList.toggle('has-error', Boolean(error));
    });
    boundaryStatus.textContent = validation.valid ? `${project.sections.length} 个节次边界有效` : validation.errors[0];
    continueButton.disabled = !validation.valid;
  }

  function updateThumbnail() {
    if (video.readyState < 2 || !video.videoWidth) return;
    thumbnailContext.fillStyle = '#080b09';
    thumbnailContext.fillRect(0, 0, thumbnail.width, thumbnail.height);
    const scale = Math.min(thumbnail.width / video.videoWidth, thumbnail.height / video.videoHeight);
    const width = video.videoWidth * scale;
    const height = video.videoHeight * scale;
    thumbnailContext.drawImage(video, (thumbnail.width - width) / 2, (thumbnail.height - height) / 2, width, height);
  }

  async function setSource(filePath) {
    mergeStatus.textContent = '正在读取 FULL.mp4 信息...';
    const probe = await window.footballApp.probeVideo(filePath);
    mergeStatus.textContent = '正在准备预览...';
    const prepared = await window.footballApp.prepareVideo(filePath);
    const project = window.matchProject;
    project.sourcePath = filePath;
    project.playbackPath = prepared.path;
    project.sourceDurationSeconds = probe.durationSeconds;
    project.sourceSizeBytes = probe.sizeBytes;
    const hasValidBoundaries = project.sections.some((section) => section.endSeconds > section.startSeconds);
    if (!hasValidBoundaries) project.sections = defaultSections(probe.durationSeconds, project.sections.length);
    video.src = window.fileUrlForPath(prepared.path);
    videoFrame.classList.add('has-video');
    video.load();
    renderSections();
    mergeStatus.textContent = `已打开 FULL.mp4：${window.formatVideoTime(probe.durationSeconds)} · ${probe.sizeBytes ? (probe.sizeBytes / (1024 ** 3)).toFixed(2) : '--'} GB`;
    window.refreshProjectViews();
  }

  async function chooseFiles() {
    const selected = await window.footballApp.pickVideoFiles();
    if (selected.length) {
      mergeFiles = [...new Set(selected)].sort((a, b) => window.displayFileName(a).localeCompare(window.displayFileName(b), undefined, { numeric: true, sensitivity: 'base' }));
      renderSequence();
    }
  }

  async function chooseFolder() {
    const folder = await window.footballApp.pickVideoFolder();
    if (!folder) return;
    const selected = await window.footballApp.listVideoFolder(folder);
    if (!selected.length) return window.showToast('该文件夹中没有 MP4 视频。');
    mergeFiles = selected;
    renderSequence();
  }

  async function mergeSelected() {
    if (mergeFiles.length < 2) return window.showToast('请至少选择两个 DJI 视频片段。');
    mergeButton.disabled = true;
    mergeStatus.textContent = '正在快速拼接 FULL.mp4，请稍候...';
    try {
      const result = await window.footballApp.mergeVideos(mergeFiles);
      if (result.canceled) return;
      await setSource(result.outputPath);
      window.showToast(`FULL.mp4 已生成：${window.displayFileName(result.outputPath)}`);
    } catch (error) {
      mergeStatus.textContent = error.message;
      window.showToast(error.message);
    } finally {
      mergeButton.disabled = false;
    }
  }

  function updateCurrentTime() {
    const label = `${window.formatVideoTime(video.currentTime)} / ${window.formatVideoTime(video.duration)}`;
    timeLabel.textContent = label;
    timeline.value = video.duration ? String(video.currentTime / video.duration * 1000) : '0';
    updateThumbnail();
  }

  document.getElementById('addVideoButton').addEventListener('click', chooseFiles);
  document.getElementById('chooseFilesButton').addEventListener('click', chooseFiles);
  document.getElementById('chooseFolderButton').addEventListener('click', chooseFolder);
  document.getElementById('openFullButton').addEventListener('click', async () => {
    const filePath = await window.footballApp.pickVideo();
    if (filePath) setSource(filePath).catch((error) => {
      mergeStatus.textContent = error.message;
      window.showToast(error.message);
    });
  });
  mergeButton.addEventListener('click', mergeSelected);
  playButton.addEventListener('click', () => {
    if (!video.src) return window.showToast('请先生成或打开 FULL.mp4。');
    if (video.paused) video.play(); else video.pause();
  });
  document.getElementById('backButton').addEventListener('click', () => { video.currentTime = Math.max(0, video.currentTime - 5); });
  document.getElementById('forwardButton').addEventListener('click', () => { video.currentTime = Math.min(video.duration || 0, video.currentTime + 5); });
  document.getElementById('fullscreenButton').addEventListener('click', () => videoFrame.requestFullscreen().catch(() => window.showToast('当前系统不支持全屏播放。')));
  document.querySelectorAll('[data-speed]').forEach((button) => button.addEventListener('click', () => {
    speed = Number(button.dataset.speed);
    video.playbackRate = speed;
    document.querySelectorAll('[data-speed]').forEach((item) => item.classList.toggle('active', item.dataset.speed === button.dataset.speed));
  }));
  timeline.addEventListener('input', () => { if (video.duration) video.currentTime = Number(timeline.value) / 1000 * video.duration; });
  video.addEventListener('play', () => { playButton.textContent = 'II'; });
  video.addEventListener('pause', () => { playButton.textContent = '▶'; });
  video.addEventListener('loadedmetadata', updateCurrentTime);
  video.addEventListener('timeupdate', updateCurrentTime);
  video.addEventListener('error', () => window.showToast('FULL.mp4 无法显示，请确认文件完整且包含有效视频轨道。'));

  sectionCountInput.addEventListener('change', () => {
    window.matchProject = window.matchProjectStore.resizeSections(window.matchProject, sectionCountInput.value);
    renderSections();
    window.refreshProjectViews();
  });
  sectionCards.addEventListener('input', (event) => {
    const input = event.target.closest('[data-field]');
    if (!input) return;
    const index = Number(input.closest('[data-section-index]').dataset.sectionIndex);
    const section = window.matchProject.sections[index];
    if (input.dataset.field === 'name') section.name = input.value.trim() || `第${index + 1}节`;
    else section[input.dataset.field] = parseTimeInput(input.value);
    refreshSections();
    window.refreshProjectViews();
  });
  sectionCards.addEventListener('click', (event) => {
    const button = event.target.closest('[data-boundary]');
    if (!button || !video.src) return;
    const index = Number(button.closest('[data-section-index]').dataset.sectionIndex);
    const field = button.dataset.boundary === 'start' ? 'startSeconds' : 'endSeconds';
    window.matchProject.sections[index][field] = video.currentTime;
    button.closest('[data-section-index]').querySelector(`[data-field="${field}"]`).value = window.formatVideoTime(video.currentTime);
    refreshSections();
    window.refreshProjectViews();
  });
  continueButton.addEventListener('click', () => {
    if (!continueButton.disabled) window.activateWorkspace('match');
  });

  window.workspaces.merge = { refresh: refreshSections, onEnter: () => { renderSections(); updateCurrentTime(); } };
  renderSequence();
  renderSections();
})();
