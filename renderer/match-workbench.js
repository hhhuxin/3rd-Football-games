(() => {
  const timeline = window.matchTimeline;
  const modeTabs = document.getElementById('modeTabs');
  const mergeWorkspace = document.getElementById('mergeWorkspace');
  const matchWorkspace = document.getElementById('matchWorkspace');
  const matchPreviewVideo = document.getElementById('matchPreviewVideo');
  const matchVideoEmpty = document.getElementById('matchVideoEmpty');
  const matchSourceMeta = document.getElementById('matchSourceMeta');
  const matchOutputFolderLabel = document.getElementById('matchOutputFolderLabel');
  const matchOpenButton = document.getElementById('matchOpenButton');
  const matchOutputButton = document.getElementById('matchOutputButton');
  const matchLimitInput = document.getElementById('matchLimitInput');
  const sectionEditorGrid = document.getElementById('sectionEditorGrid');
  const matchValidationStatus = document.getElementById('matchValidationStatus');
  const matchExportStatus = document.getElementById('matchExportStatus');
  const matchExportButton = document.getElementById('matchExportButton');

  const sectionNames = ['第一节', '第二节', '第三节'];
  const state = {
    sourcePath: null,
    sourceDurationSeconds: 0,
    sourceSizeBytes: 0,
    outputDirectory: null,
    safetyLimitGb: 15.5,
    sections: sectionNames.map(() => ({ startSeconds: 0, endSeconds: 0 })),
  };

  function displayFileName(filePath) {
    return String(filePath || '').split(/[\\/]/).pop();
  }

  function fileUrlForPath(filePath) {
    const normalized = String(filePath).replace(/\\/g, '/');
    const segments = normalized.split('/');
    return `file:///${segments[0]}/${segments.slice(1).map((segment) => encodeURIComponent(segment)).join('/')}`;
  }

  function parseTimeInput(value) {
    const text = String(value || '').trim();
    if (!text) return NaN;
    if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
    const parts = text.split(':').map(Number);
    if (parts.some((part) => !Number.isFinite(part)) || parts.length > 3) return NaN;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  }

  function formatInputSeconds(seconds) {
    return timeline.formatDuration(seconds);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '--';
    const gb = bytes / (1024 ** 3);
    return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  }

  function joinPath(directory, fileName) {
    return `${String(directory).replace(/[\\/]+$/, '')}\\${fileName}`;
  }

  function showMessage(message) {
    matchExportStatus.textContent = message;
    if (typeof showToast === 'function') showToast(message);
  }

  function defaultSections(duration) {
    const third = duration / 3;
    return [
      { startSeconds: 0, endSeconds: third },
      { startSeconds: third, endSeconds: third * 2 },
      { startSeconds: third * 2, endSeconds: duration },
    ];
  }

  function renderSectionCards() {
    sectionEditorGrid.innerHTML = sectionNames.map((name, index) => {
      const section = state.sections[index];
      return `
        <article class="section-card" data-section-index="${index}">
          <div class="section-card-heading"><strong>${name}</strong><span data-section-state>待设置</span></div>
          <div class="section-fields">
            <label>原始开始<input type="text" data-section-field="startSeconds" value="${formatInputSeconds(section.startSeconds)}" placeholder="00:01:20" /></label>
            <button type="button" class="set-boundary-button" data-boundary="start">取当前</button>
            <label>原始结束<input type="text" data-section-field="endSeconds" value="${formatInputSeconds(section.endSeconds)}" placeholder="00:38:45" /></label>
            <button type="button" class="set-boundary-button" data-boundary="end">取当前</button>
          </div>
          <div class="section-match-time"><span>比赛时间</span><strong data-section-match>--</strong></div>
          <div class="section-size-row"><span data-section-estimate>预计文件：--</span><span data-section-parts></span></div>
          <p class="section-error" data-section-error></p>
        </article>`;
    }).join('');
    refreshSectionSummary();
  }

  function refreshSectionSummary() {
    const hasSource = Boolean(state.sourcePath && state.sourceDurationSeconds > 0);
    const validation = hasSource
      ? timeline.validateSectionRanges(state.sections, state.sourceDurationSeconds)
      : { valid: false, errors: ['请先打开完整 Merge 视频。'] };
    const limitBytes = state.safetyLimitGb * (1024 ** 3);

    state.sections.forEach((section, index) => {
      const card = sectionEditorGrid.querySelector(`[data-section-index="${index}"]`);
      if (!card) return;
      const sectionValidation = validation.errors.find((error) => error.includes(`第${index + 1}节`));
      const plan = hasSource && Number.isFinite(section.startSeconds) && Number.isFinite(section.endSeconds)
        ? timeline.planPartsForSection({
          sectionName: sectionNames[index],
          sectionIndex: index,
          sourceSizeBytes: state.sourceSizeBytes,
          sourceDurationSeconds: state.sourceDurationSeconds,
          startSeconds: section.startSeconds,
          endSeconds: section.endSeconds,
          limitBytes,
        })
        : { outputs: [], estimatedBytes: 0 };
      const localDuration = Math.max(0, (section.endSeconds || 0) - (section.startSeconds || 0));
      card.querySelector('[data-section-match]').textContent = hasSource && localDuration > 0
        ? `${timeline.formatMatchClock(index, 0)} → ${timeline.formatMatchClock(index, localDuration)}`
        : '--';
      card.querySelector('[data-section-estimate]').textContent = `预计文件：${formatBytes(plan.estimatedBytes)}`;
      card.querySelector('[data-section-parts]').textContent = plan.outputs.length > 1 ? `将拆分 ${plan.outputs.length} 个 Part` : '完整节次文件';
      card.querySelector('[data-section-state]').textContent = sectionValidation ? '需要调整' : (hasSource ? '已就绪' : '待设置');
      card.querySelector('[data-section-error]').textContent = sectionValidation || '';
      card.classList.toggle('has-error', Boolean(sectionValidation));
    });

    matchExportButton.disabled = !validation.valid || !state.sourcePath || !state.outputDirectory;
    if (!hasSource) {
      matchValidationStatus.textContent = '请先打开完整 Merge 视频';
    } else if (validation.valid) {
      matchValidationStatus.textContent = state.outputDirectory ? '三节边界有效，可以生成' : '请选择导出文件夹';
    } else {
      matchValidationStatus.textContent = validation.errors[0];
    }
  }

  async function openSourceVideo() {
    const filePath = await window.footballApp.pickVideo();
    if (!filePath) return;
    matchOpenButton.disabled = true;
    matchSourceMeta.textContent = '正在读取视频信息...';
    try {
      const probe = await window.footballApp.probeVideo(filePath);
      const prepared = await window.footballApp.prepareVideo(filePath);
      state.sourcePath = filePath;
      state.sourceDurationSeconds = probe.durationSeconds;
      state.sourceSizeBytes = probe.sizeBytes;
      state.sections = defaultSections(probe.durationSeconds);
      matchPreviewVideo.src = fileUrlForPath(prepared.path);
      matchPreviewVideo.load();
      matchVideoEmpty.hidden = true;
      matchSourceMeta.textContent = `${displayFileName(filePath)} · 时长 ${timeline.formatDuration(probe.durationSeconds)} · ${formatBytes(probe.sizeBytes)} · ${probe.width || '?'}×${probe.height || '?'}`;
      renderSectionCards();
    } catch (error) {
      matchSourceMeta.textContent = error.message;
      showMessage(`读取视频失败：${error.message}`);
    } finally {
      matchOpenButton.disabled = false;
    }
  }

  async function chooseOutputDirectory() {
    const directory = await window.footballApp.pickOutputFolder();
    if (!directory) return;
    state.outputDirectory = directory;
    matchOutputFolderLabel.textContent = `导出到：${directory}`;
    refreshSectionSummary();
  }

  async function exportSections() {
    const validation = timeline.validateSectionRanges(state.sections, state.sourceDurationSeconds);
    if (!validation.valid || !state.sourcePath) return;
    if (!state.outputDirectory) {
      await chooseOutputDirectory();
      if (!state.outputDirectory) return;
    }
    const limitBytes = state.safetyLimitGb * (1024 ** 3);
    const plans = state.sections.map((section, index) => timeline.planPartsForSection({
      sectionName: sectionNames[index],
      sectionIndex: index,
      sourceSizeBytes: state.sourceSizeBytes,
      sourceDurationSeconds: state.sourceDurationSeconds,
      startSeconds: section.startSeconds,
      endSeconds: section.endSeconds,
      limitBytes,
    }));
    const outputs = plans.flatMap((plan) => plan.outputs);
    matchExportButton.disabled = true;
    try {
      for (let index = 0; index < outputs.length; index += 1) {
        const item = outputs[index];
        matchExportStatus.textContent = `正在生成 ${item.outputName}（${index + 1}/${outputs.length}）...`;
        const result = await window.footballApp.exportSection({
          sourcePath: state.sourcePath,
          startSeconds: item.startSeconds,
          endSeconds: item.endSeconds,
          outputPath: joinPath(state.outputDirectory, item.outputName),
        });
        await window.footballApp.validateExport(result.path);
      }
      matchExportStatus.textContent = `已生成 ${outputs.length} 个文件，完整母版未修改。`;
      if (typeof showToast === 'function') showToast('三节视频生成完成。');
    } catch (error) {
      showMessage(`导出失败：${error.message}`);
    } finally {
      refreshSectionSummary();
    }
  }

  modeTabs.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    const isMatch = button.dataset.mode === 'match';
    modeTabs.querySelectorAll('[data-mode]').forEach((item) => item.classList.toggle('active', item === button));
    mergeWorkspace.hidden = isMatch;
    matchWorkspace.hidden = !isMatch;
  });

  sectionEditorGrid.addEventListener('input', (event) => {
    const input = event.target.closest('[data-section-field]');
    if (!input) return;
    const index = Number(input.closest('[data-section-index]').dataset.sectionIndex);
    state.sections[index][input.dataset.sectionField] = parseTimeInput(input.value);
    refreshSectionSummary();
  });

  sectionEditorGrid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-boundary]');
    if (!button || !Number.isFinite(matchPreviewVideo.currentTime)) return;
    const card = button.closest('[data-section-index]');
    const index = Number(card.dataset.sectionIndex);
    const field = button.dataset.boundary === 'start' ? 'startSeconds' : 'endSeconds';
    state.sections[index][field] = matchPreviewVideo.currentTime;
    card.querySelector(`[data-section-field="${field}"]`).value = formatInputSeconds(matchPreviewVideo.currentTime);
    refreshSectionSummary();
  });

  matchLimitInput.addEventListener('input', () => {
    state.safetyLimitGb = Math.max(0.1, Number(matchLimitInput.value) || 15.5);
    refreshSectionSummary();
  });
  matchOpenButton.addEventListener('click', () => openSourceVideo().catch((error) => showMessage(error.message)));
  matchOutputButton.addEventListener('click', () => chooseOutputDirectory().catch((error) => showMessage(error.message)));
  matchExportButton.addEventListener('click', () => exportSections().catch((error) => showMessage(error.message)));

  renderSectionCards();
})();
