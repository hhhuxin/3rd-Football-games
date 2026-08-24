(() => {
  const limitInput = document.getElementById('exportLimitInput');
  const folderButton = document.getElementById('exportFolderButton');
  const folderLabel = document.getElementById('exportFolderLabel');
  const planElement = document.getElementById('exportPlan');
  const validationStatus = document.getElementById('exportValidationStatus');
  const status = document.getElementById('exportStatus');
  const exportButton = document.getElementById('exportButton');
  const reportButton = document.getElementById('reportButton');
  const reportStatus = document.getElementById('reportStatus');
  const state = { outputDirectory: null, safetyLimitGb: 15.5, plans: [] };

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '--';
    const gb = bytes / (1024 ** 3);
    return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  }

  function joinPath(directory, fileName) {
    return `${String(directory).replace(/[\\/]+$/, '')}\\${fileName}`;
  }

  function buildPlans() {
    const project = window.matchProject;
    const validation = project.sourcePath
      ? window.matchTimeline.validateSectionRanges(project.sections, project.sourceDurationSeconds)
      : { valid: false, errors: ['请先在第一页生成或打开 FULL.mp4。'] };
    if (!validation.valid) {
      state.plans = [];
      planElement.innerHTML = `<p class="empty-state">${validation.errors[0]}</p>`;
      validationStatus.textContent = validation.errors[0];
      exportButton.disabled = true;
      reportButton.disabled = project.events.length === 0;
      return;
    }
    const limitBytes = state.safetyLimitGb * (1024 ** 3);
    state.plans = project.sections.map((section, index) => window.matchTimeline.planPartsForSection({
      sectionName: section.name,
      sectionIndex: index,
      sourceSizeBytes: project.sourceSizeBytes,
      sourceDurationSeconds: project.sourceDurationSeconds,
      startSeconds: section.startSeconds,
      endSeconds: section.endSeconds,
      limitBytes,
    }));
    planElement.innerHTML = state.plans.map((plan, index) => {
      const section = project.sections[index];
      const outputText = plan.outputs.map((item) => `<span class="export-output"><b>${item.outputName}</b><span>${formatBytes(item.estimatedBytes)} · ${window.formatVideoTime(item.endSeconds - item.startSeconds)}</span></span>`).join('');
      return `<article class="export-section-card"><div class="export-section-heading"><strong>${section.name}</strong><span>比赛时间 ${window.matchTimeline.formatMatchClock(index, 0)} → ${window.matchTimeline.formatMatchClock(index, section.endSeconds - section.startSeconds)}</span></div><div class="export-output-list">${outputText}</div></article>`;
    }).join('');
    validationStatus.textContent = project.timelineReady
      ? `${project.sections.length} 个节次已组合${project.timelinePath ? ` · ${window.displayFileName(project.timelinePath)}` : ''}`
      : '请先在第二页生成比赛时间轴预览';
    exportButton.disabled = !project.timelineReady || !state.outputDirectory;
    reportButton.disabled = project.events.length === 0;
  }

  async function chooseFolder() {
    const directory = await window.footballApp.pickOutputFolder();
    if (!directory) return;
    state.outputDirectory = directory;
    folderLabel.textContent = directory;
    buildPlans();
  }

  async function exportFiles() {
    buildPlans();
    if (exportButton.disabled) return window.showToast('请先完成比赛时间轴并选择导出文件夹。');
    const outputs = state.plans.flatMap((plan) => plan.outputs);
    exportButton.disabled = true;
    try {
      for (let index = 0; index < outputs.length; index += 1) {
        const item = outputs[index];
        status.textContent = `正在生成 ${item.outputName}（${index + 1}/${outputs.length}）...`;
        const result = await window.footballApp.exportSection({
          sourcePath: window.matchProject.sourcePath,
          startSeconds: item.startSeconds,
          endSeconds: item.endSeconds,
          outputPath: joinPath(state.outputDirectory, item.outputName),
        });
        await window.footballApp.validateExport(result.path);
      }
      status.textContent = `已生成 ${outputs.length} 个文件，原始 FULL.mp4 未修改。`;
      window.showToast('最终比赛视频已生成。');
    } catch (error) {
      status.textContent = error.message;
      window.showToast(error.message);
    } finally {
      buildPlans();
    }
  }

  function drawReport() {
    const events = [...window.matchProject.events].sort((a, b) => a.absoluteSourceTime - b.absoluteSourceTime);
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = Math.max(420, 170 + events.length * 68);
    const context = canvas.getContext('2d');
    context.fillStyle = '#191d1a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#f4f6ef';
    context.font = '700 34px "Microsoft YaHei"';
    context.fillText('山顶部落比赛战报', 48, 58);
    context.fillStyle = '#b8ff47';
    context.font = '700 22px "Microsoft YaHei"';
    context.fillText('比赛时间轴', 760, 58);
    events.forEach((event, index) => {
      const y = 125 + index * 68;
      context.fillStyle = '#2a332b';
      context.fillRect(42, y - 28, 916, 48);
      context.fillStyle = '#b8ff47';
      context.font = '700 18px Arial';
      context.fillText(event.displayClock, 62, y + 4);
      context.fillStyle = '#f4f6ef';
      context.font = '700 18px "Microsoft YaHei"';
      context.fillText(`${event.type} · ${event.player || '未填写姓名'}`, 160, y + 4);
      if (event.note) { context.fillStyle = '#9aa49a'; context.font = '15px "Microsoft YaHei"'; context.fillText(event.note, 620, y + 4); }
    });
    return canvas.toDataURL('image/png');
  }

  async function saveReport() {
    reportButton.disabled = true;
    try {
      const result = await window.footballApp.saveReportImage(drawReport(), `山顶部落赛况-${new Date().toISOString().slice(0, 10)}.png`);
      reportStatus.textContent = result.canceled ? '已取消保存。' : `已保存：${window.displayFileName(result.outputPath)}`;
    } catch (error) {
      reportStatus.textContent = error.message;
      window.showToast(error.message);
    } finally {
      reportButton.disabled = false;
    }
  }

  limitInput.addEventListener('input', () => {
    state.safetyLimitGb = Math.max(0.1, Number(limitInput.value) || 15.5);
    buildPlans();
  });
  folderButton.addEventListener('click', () => chooseFolder().catch((error) => window.showToast(error.message)));
  exportButton.addEventListener('click', () => exportFiles().catch((error) => window.showToast(error.message)));
  reportButton.addEventListener('click', () => saveReport());

  window.workspaces.export = { refresh: buildPlans, onEnter: buildPlans };
  buildPlans();
})();
