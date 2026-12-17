const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('potion', {
  getConfig: () => ipcRenderer.invoke('potion:get-config'),
  updateConfig: (patch) => ipcRenderer.invoke('potion:update-config', patch),
  selectVault: (options) => ipcRenderer.invoke('potion:select-vault', options),
  useDefaultVault: (options) => ipcRenderer.invoke('potion:use-default-vault', options),
  switchVault: (vaultPath) => ipcRenderer.invoke('potion:switch-vault', vaultPath),
  detectCloudFolders: () => ipcRenderer.invoke('potion:detect-cloud-folders'),
  connectCloudFolder: (opts) => ipcRenderer.invoke('potion:connect-cloud-folder', opts),
  listTree: () => ipcRenderer.invoke('potion:list-tree'),
  readNote: (filePath) => ipcRenderer.invoke('potion:read-note', filePath),
  writeNote: (filePath, content) => ipcRenderer.invoke('potion:write-note', { filePath, content }),
  createNote: (opts) => ipcRenderer.invoke('potion:create-note', opts),
  createFolder: (opts) => ipcRenderer.invoke('potion:create-folder', opts),
  renameEntry: (targetPath, newName) => ipcRenderer.invoke('potion:rename-entry', { targetPath, newName }),
  moveEntry: (sourcePath, targetFolderPath) =>
    ipcRenderer.invoke('potion:move-entry', { sourcePath, targetFolderPath }),
  deleteEntry: (targetPath) => ipcRenderer.invoke('potion:delete-entry', targetPath),
  archiveEntry: (targetPath) => ipcRenderer.invoke('potion:archive-entry', targetPath),
  listArchived: () => ipcRenderer.invoke('potion:list-archived'),
  restoreArchived: (archivedPath) => ipcRenderer.invoke('potion:restore-archived', archivedPath),
  listTrash: () => ipcRenderer.invoke('potion:list-trash'),
  restoreTrash: (trashPath) => ipcRenderer.invoke('potion:restore-trash', trashPath),
  deletePermanently: (targetPath) => ipcRenderer.invoke('potion:delete-permanently', targetPath),
  emptyTrash: () => ipcRenderer.invoke('potion:empty-trash'),
  searchVault: (query, caseSensitive) => ipcRenderer.invoke('potion:search-vault', { query, caseSensitive }),
  revealInExplorer: (targetPath) => ipcRenderer.invoke('potion:reveal-in-explorer', targetPath),
  fetchMetadata: (url) => ipcRenderer.invoke('potion:fetch-metadata', url),
  fetchArticle: (url) => ipcRenderer.invoke('potion:fetch-article', url),
  searchMedia: (params) => ipcRenderer.invoke('potion:search-media', params),
  aiChat: (payload) => ipcRenderer.invoke('potion:ai-chat', payload),
  getMetadataEndpoint: () => ipcRenderer.invoke('potion:get-metadata-endpoint'),
  checkUpdates: () => ipcRenderer.invoke('potion:check-updates'),
  downloadUpdate: (payload) => ipcRenderer.invoke('potion:download-update', payload),
  installUpdate: (filePath) => ipcRenderer.invoke('potion:install-update', filePath),
  onUpdateProgress: (callback) => {
    const handler = (_event, info) => callback(info);
    ipcRenderer.on('potion:update-progress', handler);
    return () => ipcRenderer.removeListener('potion:update-progress', handler);
  },
  windowControl: (action) => ipcRenderer.invoke('potion:window-control', action),
  onWindowState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('potion:window-state', handler);
    return () => ipcRenderer.removeListener('potion:window-state', handler);
  },
});
