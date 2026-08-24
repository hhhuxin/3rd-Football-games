(function exposeMatchTimeline(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.matchTimeline = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  function asNumber(value) {
    return Number.isFinite(Number(value)) ? Number(value) : NaN;
  }

  function formatMatchClock(sectionIndex, sectionLocalSeconds) {
    const index = Math.max(0, Math.floor(asNumber(sectionIndex) || 0));
    const seconds = Math.max(0, Math.floor(asNumber(sectionLocalSeconds) || 0));
    return `${index + 1}-${String(Math.floor(seconds / 60)).padStart(2, '0')}`;
  }

  function formatDuration(totalSeconds) {
    const seconds = Math.max(0, Math.floor(asNumber(totalSeconds) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    return hours > 0
      ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
      : `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  function validateSectionRanges(sections, sourceDurationSeconds = Infinity) {
    const errors = [];
    if (!Array.isArray(sections) || sections.length < 1 || sections.length > 8) {
      return { valid: false, errors: ['比赛节数必须在 1 到 8 节之间。'] };
    }

    sections.forEach((section, index) => {
      const start = asNumber(section.startSeconds);
      const end = asNumber(section.endSeconds);
      const label = `第${index + 1}节`;
      if (!Number.isFinite(start) || !Number.isFinite(end)) {
        errors.push(`${label}的开始和结束时间必须是数字。`);
      } else if (start < 0 || end > sourceDurationSeconds) {
        errors.push(`${label}必须位于完整比赛视频范围内。`);
      } else if (end <= start) {
        errors.push(`${label}的结束时间必须晚于开始时间。`);
      }
      if (index > 0) {
        const previousEnd = asNumber(sections[index - 1].endSeconds);
        if (Number.isFinite(start) && Number.isFinite(previousEnd) && start < previousEnd) {
          errors.push(`${label}与上一节时间重叠。`);
        }
      }
    });

    return { valid: errors.length === 0, errors };
  }

  function deriveEventTime(sections, absoluteSourceTime) {
    const sourceTime = asNumber(absoluteSourceTime);
    const index = sections.findIndex((section, sectionIndex) => {
      const isLast = sectionIndex === sections.length - 1;
      return sourceTime >= section.startSeconds && (sourceTime < section.endSeconds || (isLast && sourceTime <= section.endSeconds));
    });
    if (index < 0) return null;
    const sectionLocalSeconds = Math.max(0, Math.floor(sourceTime - sections[index].startSeconds));
    return {
      sectionIndex: index,
      sectionLocalSeconds,
      displayClock: formatMatchClock(index, sectionLocalSeconds),
    };
  }

  function createMatchEvent(event, sections) {
    const timing = deriveEventTime(sections, event.absoluteSourceTime);
    if (!timing) return null;
    return { ...event, ...timing };
  }

  function estimateClipBytes({ sourceSizeBytes, sourceDurationSeconds, startSeconds, endSeconds }) {
    const size = asNumber(sourceSizeBytes);
    const duration = asNumber(sourceDurationSeconds);
    const clipDuration = asNumber(endSeconds) - asNumber(startSeconds);
    if (!Number.isFinite(size) || !Number.isFinite(duration) || duration <= 0 || clipDuration <= 0) return 0;
    return Math.round(size * clipDuration / duration);
  }

  function sectionCode(sectionName, sectionIndex = 0) {
    const match = String(sectionName || '').match(/Q([1-8])/i);
    return match ? `Q${match[1]}` : `Q${Math.max(1, Math.floor(sectionIndex) + 1)}`;
  }

  function planPartsForSection({
    sectionName,
    sectionIndex = 0,
    sourceSizeBytes,
    sourceDurationSeconds,
    startSeconds,
    endSeconds,
    limitBytes,
  }) {
    const limit = asNumber(limitBytes);
    const start = asNumber(startSeconds);
    const end = asNumber(endSeconds);
    const totalEstimate = estimateClipBytes({ sourceSizeBytes, sourceDurationSeconds, startSeconds: start, endSeconds: end });
    if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      return { estimatedBytes: totalEstimate, outputs: [], error: '请先设置有效的分节范围和文件大小上限。' };
    }

    const code = sectionCode(sectionName, sectionIndex);
    if (totalEstimate <= limit) {
      return {
        estimatedBytes: totalEstimate,
        outputs: [{
          partIndex: 1,
          startSeconds: start,
          endSeconds: end,
          estimatedBytes: totalEstimate,
          outputName: `${code}.mp4`,
        }],
      };
    }

    const duration = end - start;
    const conservativePartCount = Math.max(2, Math.ceil(totalEstimate / limit));
    const bytesPerSecond = totalEstimate / duration;
    const maxPartDuration = Math.max(0.01, (limit / bytesPerSecond) * 0.98);
    const outputs = [];
    let cursor = start;
    let partIndex = 1;

    while (cursor < end - 0.001) {
      const remaining = end - cursor;
      let partDuration = Math.min(remaining, maxPartDuration);
      if (remaining <= maxPartDuration * 1.02 || outputs.length + 1 >= conservativePartCount) partDuration = remaining;
      const partEnd = Math.min(end, cursor + partDuration);
      const estimatedBytes = estimateClipBytes({
        sourceSizeBytes,
        sourceDurationSeconds,
        startSeconds: cursor,
        endSeconds: partEnd,
      });
      outputs.push({
        partIndex,
        startSeconds: cursor,
        endSeconds: partEnd,
        estimatedBytes,
        outputName: `${code}_Part${partIndex}.mp4`,
      });
      cursor = partEnd;
      partIndex += 1;
    }

    return { estimatedBytes: totalEstimate, outputs };
  }

  return {
    formatMatchClock,
    formatDuration,
    validateSectionRanges,
    deriveEventTime,
    createMatchEvent,
    estimateClipBytes,
    planPartsForSection,
  };
});
