const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');

if (process.platform === 'linux') {
    app.commandLine.appendSwitch('no-sandbox');
    app.commandLine.appendSwitch('disable-gpu');
}

const mountService = require('./services/mount');
const copyService = require('./services/copy');
const cleanService = require('./services/clean');
const convertService = require('./services/convert');
const dedupeService = require('./services/dedupe');
const detectService = require('./services/detect');

let _activeChild = null;
const processRegistry = {
    set(child) { _activeChild = child; },
    clear() { _activeChild = null; },
    kill() {
        if (_activeChild) {
            try { _activeChild.kill(); } catch { }
            _activeChild = null;
        }
    },
};

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1100,
        height: 820,
        minWidth: 900,
        minHeight: 600,
        icon: path.join(__dirname, 'build', 'icon.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

    mainWindow.webContents.on('did-finish-load', () => {
        detectService.startPolling((status) => {
            if (mainWindow) mainWindow.webContents.send('iphone-status', status);
        });
    });
}

app.on('ready', createWindow);
app.on('window-all-closed', () => {
    detectService.stopPolling();
    if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => { if (!mainWindow) createWindow(); });

function sendLog(message, type = 'info') {
    if (mainWindow) mainWindow.webContents.send('log', { message, type });
}

ipcMain.handle('mount-iphone', async () => {
    sendLog('Starting iPhone mount…', 'info');
    try {
        await mountService.mount(sendLog);
        return { success: true };
    } catch (e) {
        sendLog(`Mount failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});

ipcMain.handle('import-raw', async (_e, opts = {}) => {
    sendLog('Starting RAW import…', 'info');
    try {
        await copyService.copy(sendLog, opts, processRegistry);
        sendLog('Import complete', 'success');
        return { success: true };
    } catch (e) {
        sendLog(`Import failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});

ipcMain.handle('clean-files', async (_e, destDir) => {
    sendLog('Starting cleanup…', 'info');
    try {
        await cleanService.clean(sendLog, destDir, processRegistry);
        return { success: true };
    } catch (e) {
        sendLog(`Cleanup failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});

ipcMain.handle('convert-heic', async (_e, destDir) => {
    sendLog('Starting HEIC conversion…', 'info');
    try {
        await convertService.convert(sendLog, destDir, processRegistry);
        return { success: true };
    } catch (e) {
        sendLog(`Conversion failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});

ipcMain.handle('dedupe-files', async (_e, destDir) => {
    sendLog('Starting deduplication…', 'info');
    try {
        await dedupeService.dedupe(destDir, sendLog);
        return { success: true };
    } catch (e) {
        sendLog(`Deduplication failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});

ipcMain.handle('terminate-operation', () => {
    processRegistry.kill();
    sendLog('Operation terminated', 'warning');
    return { success: true };
});

ipcMain.handle('check-iphone', async () => {
    const status = await detectService.checkDevice();
    if (!status.connected) return { connected: false };
    const { exec } = require('child_process');
    const name = await new Promise(resolve => {
        exec(`ideviceinfo -u ${status.udid} -k DeviceName`, (err, out) => {
            resolve((!err && out.trim()) ? out.trim() : 'iPhone');
        });
    });
    return { connected: true, udid: status.udid, name };
});

ipcMain.handle('select-folder', async (_e, opts = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory'],
        title: opts.title || 'Select Folder',
    });
    return result.filePaths[0] || null;
});

ipcMain.handle('open-external', (_e, url) => {
    shell.openExternal(url);
});

ipcMain.handle('open-folder', (_e, folderPath) => {
    shell.openPath(folderPath);
});

ipcMain.handle('unmount-iphone', async () => {
    try {
        await mountService.unmount(sendLog);
        sendLog('iPhone unmounted safely', 'success');
        return { success: true };
    } catch (e) {
        sendLog(`Unmount failed: ${e.message}`, 'error');
        return { success: false, message: e.message };
    }
});
