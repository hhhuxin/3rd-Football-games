const toast = document.getElementById('toast');
let toastTimer;

window.matchProject = window.matchProjectStore.createMatchProject();
window.activeWorkspace = 'merge';
window.workspaces = {};

window.displayFileName = (filePath) => String(filePath || '').split(/[\\/]/).pop();
window.formatVideoTime = (seconds) => {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const rest = value % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
};
window.fileUrlForPath = (filePath) => {
  const segments = String(filePath).replace(/\\/g, '/').split('/');
  return `file:///${segments[0]}/${segments.slice(1).map((segment) => encodeURIComponent(segment)).join('/')}`;
};
window.showToast = (message) => {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
};

window.refreshProjectViews = () => {
  Object.values(window.workspaces).forEach((workspace) => workspace.refresh?.());
};

window.activateWorkspace = (mode) => {
  window.activeWorkspace = mode;
  document.querySelectorAll('[data-mode]').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode));
  document.getElementById('mergeWorkspace').hidden = mode !== 'merge';
  document.getElementById('matchWorkspace').hidden = mode !== 'match';
  document.getElementById('exportWorkspace').hidden = mode !== 'export';
  window.workspaces[mode]?.onEnter?.();
};

document.getElementById('modeTabs').addEventListener('click', (event) => {
  const button = event.target.closest('[data-mode]');
  if (button) window.activateWorkspace(button.dataset.mode);
});

window.activateWorkspace('merge');
