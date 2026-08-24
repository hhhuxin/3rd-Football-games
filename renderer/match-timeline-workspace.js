(() => {
  const video = document.getElementById('matchTimelineVideo');
  const empty = document.getElementById('matchTimelineEmpty');
  const sourceLabel = document.getElementById('matchTimelineSourceLabel');
  const clockLabel = document.getElementById('matchTimelineClock');
  const timeHint = document.getElementById('matchEventTimeHint');
  const plan = document.getElementById('matchPlan');
  const eventList = document.getElementById('matchEventList');
  const buildButton = document.getElementById('matchBuildButton');
  const eventDialog = document.getElementById('eventDialog');
  const eventForm = document.getElementById('eventForm');
  const eventTitle = document.getElementById('eventDialogTitle');
  const eventTime = document.getElementById('eventDialogTime');
  const customTypeField = document.getElementById('customTypeField');
  const customType = document.getElementById('customEventType');
  const eventPlayer = document.getElementById('eventPlayer');
  const eventNote = document.getElementById('eventNote');
  let pendingEventType = '';
  let pendingEventSourceTime = 0;

  function currentTiming() {
    return window.matchTimeline.deriveEventTime(window.matchProject.sections, video.currentTime);
  }

  function loadPlayback() {
    const project = window.matchProject;
    if (!project.sourcePath) {
      empty.hidden = false;
      sourceLabel.textContent = '等待第一页的 FULL.mp4';
      return;
    }
    const playbackPath = project.playbackPath || project.sourcePath;
    video.src = window.fileUrlForPath(playbackPath);
    video.load();
    empty.hidden = true;
    sourceLabel.textContent = `${window.displayFileName(project.sourcePath)} · ${project.sections.length} 个节次`;
  }

  function renderPlan() {
    const project = window.matchProject;
    if (!project.sourcePath) {
      plan.innerHTML = '<p class="empty-state">尚未读取节次边界。</p>';
      return;
    }
    plan.innerHTML = project.sections.map((section, index) => {
      const localDuration = Math.max(0, section.endSeconds - section.startSeconds);
      const events = project.events.filter((event) => event.sectionIndex === index).length;
      return `<article class="match-plan-card"><div><strong>${section.name}</strong><span>${events} 个事件</span></div><p>原始 ${window.formatVideoTime(section.startSeconds)} → ${window.formatVideoTime(section.endSeconds)}</p><p class="match-local-clock">比赛时间 ${window.matchTimeline.formatMatchClock(index, 0)} → ${window.matchTimeline.formatMatchClock(index, localDuration)}</p><button type="button" class="small-action" data-jump-section="${index}">跳到本节开始</button></article>`;
    }).join('');
  }

  function renderEvents() {
    const events = [...window.matchProject.events].sort((a, b) => a.absoluteSourceTime - b.absoluteSourceTime);
    eventList.innerHTML = events.length
      ? events.map((event) => `<div class="event-item"><div><strong>${event.displayClock} · ${event.type}</strong><span>${event.player || '未填写姓名'}${event.note ? ` · ${event.note}` : ''}</span></div><button type="button" data-delete-event="${event.id}">删除</button></div>`).join('')
      : '<p class="empty-state">播放视频后，在当前时刻记录事件。</p>';
  }

  function updateClock() {
    const timing = currentTiming();
    const sourceClock = window.formatVideoTime(video.currentTime);
    clockLabel.textContent = timing ? `${timing.displayClock} · 原始 ${sourceClock}` : `原始 ${sourceClock} · 当前不在有效节次`;
    timeHint.textContent = timing ? timing.displayClock : '--';
  }

  function openEventDialog(type) {
    const timing = currentTiming();
    if (!timing) return window.showToast('当前播放位置不在已定义的比赛节次内。');
    pendingEventType = type;
    pendingEventSourceTime = video.currentTime;
    eventTitle.textContent = type === '自定义' ? '记录自定义事件' : `记录${type}`;
    eventTime.textContent = `${timing.displayClock} · 原始 ${window.formatVideoTime(video.currentTime)}`;
    customTypeField.hidden = type !== '自定义';
    customType.value = '';
    eventPlayer.value = '';
    eventNote.value = '';
    eventDialog.showModal();
    (type === '自定义' ? customType : eventPlayer).focus();
  }

  document.querySelectorAll('#matchEventPanel [data-event-type]').forEach((button) => button.addEventListener('click', () => openEventDialog(button.dataset.eventType)));
  eventForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const type = pendingEventType === '自定义' ? customType.value.trim() : pendingEventType;
    if (!type) return window.showToast('请输入自定义事件名称。');
    const record = window.matchTimeline.createMatchEvent({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      type,
      player: eventPlayer.value.trim(),
      note: eventNote.value.trim(),
      absoluteSourceTime: pendingEventSourceTime,
    }, window.matchProject.sections);
    if (!record) return window.showToast('当前事件不在有效比赛节次内。');
    window.matchProject.events.push(record);
    eventDialog.close();
    renderEvents();
    renderPlan();
    window.refreshProjectViews();
  });
  document.getElementById('eventCancelButton').addEventListener('click', () => eventDialog.close());
  document.getElementById('eventCancelAction').addEventListener('click', () => eventDialog.close());
  eventList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-delete-event]');
    if (!button) return;
    window.matchProject.events = window.matchProject.events.filter((item) => item.id !== button.dataset.deleteEvent);
    renderEvents();
    renderPlan();
    window.refreshProjectViews();
  });
  plan.addEventListener('click', (event) => {
    const button = event.target.closest('[data-jump-section]');
    if (!button) return;
    const section = window.matchProject.sections[Number(button.dataset.jumpSection)];
    if (section) video.currentTime = section.startSeconds;
  });
  video.addEventListener('loadedmetadata', updateClock);
  video.addEventListener('timeupdate', updateClock);
  video.addEventListener('error', () => window.showToast('比赛时间轴预览无法显示当前视频。'));
  buildButton.addEventListener('click', async () => {
    const validation = window.matchTimeline.validateSectionRanges(window.matchProject.sections, window.matchProject.sourceDurationSeconds);
    if (!validation.valid) return window.showToast(validation.errors[0]);
    buildButton.disabled = true;
    buildButton.textContent = '正在重新组合节次...';
    try {
      const result = await window.footballApp.composeMatchTimeline({
        sourcePath: window.matchProject.sourcePath,
        sections: window.matchProject.sections,
      });
      if (result.canceled) return;
      window.matchProject.timelineReady = true;
      window.matchProject.timelinePath = result.path;
      buildButton.textContent = '已生成比赛时间轴预览';
      window.showToast(`比赛时间轴已生成：${window.displayFileName(result.path)}`);
      window.refreshProjectViews();
    } catch (error) {
      window.showToast(`比赛时间轴生成失败：${error.message}`);
      buildButton.textContent = '生成比赛时间轴预览';
    } finally {
      buildButton.disabled = false;
    }
  });

  window.workspaces.match = { refresh: () => { renderPlan(); renderEvents(); updateClock(); }, onEnter: loadPlayback };
  renderPlan();
  renderEvents();
})();
