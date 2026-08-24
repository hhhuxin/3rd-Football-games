const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('footballApp', {
  pickVideo: () => ipcRenderer.invoke('pick-video'),
  prepareVideo: (filePath) => ipcRenderer.invoke('prepare-video', filePath),
  pickVideoFiles: () => ipcRenderer.invoke('pick-video-files'),
  pickVideoFolder: () => ipcRenderer.invoke('pick-video-folder'),
  listVideoFolder: (folderPath) => ipcRenderer.invoke('list-video-folder', folderPath),
  mergeVideos: (videoFiles) => ipcRenderer.invoke('merge-videos', videoFiles),
  saveReportImage: (dataUrl, defaultName) => ipcRenderer.invoke('save-report-image', dataUrl, defaultName),
  onMergeProgress: (callback) => ipcRenderer.on('merge-progress', (_event, data) => callback(data))
});
