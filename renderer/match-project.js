(function exposeMatchProject(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.matchProjectStore = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  const defaultNames = ['第一节', '第二节', '第三节', '第四节'];

  function sectionName(index) {
    return defaultNames[index] || `第${index + 1}节`;
  }

  function createSections(count = 3, sourceSections = []) {
    return Array.from({ length: count }, (_value, index) => {
      const existing = sourceSections[index];
      return existing
        ? { ...existing }
        : { id: `q${index + 1}`, name: sectionName(index), startSeconds: 0, endSeconds: 0 };
    });
  }

  function createMatchProject(options = {}) {
    const sections = createSections(options.sectionCount || options.sections?.length || 3, options.sections || []);
    return {
      sourcePath: options.sourcePath || null,
      sourceDurationSeconds: Number(options.sourceDurationSeconds) || 0,
      sourceSizeBytes: Number(options.sourceSizeBytes) || 0,
      sectionCount: sections.length,
      sections,
      events: Array.isArray(options.events) ? [...options.events] : [],
    };
  }

  function resizeSections(project, count) {
    const nextCount = Math.max(1, Math.min(8, Math.floor(Number(count) || 3)));
    const sections = createSections(nextCount, project.sections);
    return { ...project, sectionCount: nextCount, sections };
  }

  return { createMatchProject, resizeSections };
});
