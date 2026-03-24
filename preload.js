const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    mountIphone: () => ipcRenderer.invoke('mount-iphone'),
    importRaw: (opts) => ipcRenderer.invoke('import-raw', opts),
    cleanFiles: (dest) => ipcRenderer.invoke('clean-files', dest),
    dedupeFiles: (dest) => ipcRenderer.invoke('dedupe-files', dest),
    convertHeic: (dest) => ipcRenderer.invoke('convert-heic', dest),
    terminateOperation: () => ipcRenderer.invoke('terminate-operation'),
    checkIphone: () => ipcRenderer.invoke('check-iphone'),
    selectFolder: (opts) => ipcRenderer.invoke('select-folder', opts),
    openExternal: (url) => ipcRenderer.invoke('open-external', url),
    openFolder: (p) => ipcRenderer.invoke('open-folder', p),
    unmountIphone: () => ipcRenderer.invoke('unmount-iphone'),
    onLog: (cb) => ipcRenderer.on('log', (_e, d) => cb(d)),
    onIphoneStatus: (cb) => ipcRenderer.on('iphone-status', (_e, s) => cb(s)),
});
