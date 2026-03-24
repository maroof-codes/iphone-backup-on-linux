const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const MOUNT_POINT = path.join(process.env.HOME, 'iPhone');

function run(cmd) {
    return new Promise((resolve, reject) => {
        exec(cmd, (error, stdout, stderr) => {
            if (error) reject(new Error(stderr.trim() || error.message));
            else resolve(stdout.trim());
        });
    });
}

function isMounted() {
    return new Promise((resolve) => {
        exec(`mount | grep "${MOUNT_POINT}"`, (err, stdout) => resolve(!!stdout.trim()));
    });
}

function isDirPopulated(dir) {
    try { return fs.existsSync(dir) && fs.readdirSync(dir).length > 0; }
    catch { return false; }
}

async function unmount(sendLog) {
    try {
        await run(`fusermount -u "${MOUNT_POINT}"`);
        sendLog('Unmounted existing mount', 'info');
    } catch {
        try { await run(`umount "${MOUNT_POINT}"`); } catch { }
    }
}

async function mount(sendLog) {
    try { await run('which ifuse'); }
    catch { throw new Error('ifuse not installed. Run: sudo apt-get install ifuse libimobiledevice-utils'); }

    fs.mkdirSync(MOUNT_POINT, { recursive: true });

    if (await isMounted()) {
        if (isDirPopulated(MOUNT_POINT)) {
            sendLog('iPhone already mounted', 'info');
            return 'already mounted';
        }
        sendLog('Stale mount detected, remounting…', 'warning');
        await unmount(sendLog);
    }

    try {
        const devices = await run('idevice_id -l');
        if (!devices) throw new Error();
        sendLog(`Device found: ${devices.split('\n')[0]}`, 'info');
    } catch {
        throw new Error('No iPhone detected. Connect your iPhone and tap Trust.');
    }

    sendLog('Mounting iPhone filesystem…', 'info');
    try {
        await run(`ifuse "${MOUNT_POINT}"`);
    } catch (e) {
        if (e.message.includes('Permission denied') || e.message.includes('lockdown'))
            throw new Error('Trust not granted. Unlock your iPhone and tap "Trust This Computer".');
        throw new Error(`Mount failed: ${e.message}`);
    }

    await new Promise(r => setTimeout(r, 2000));

    let contents = [];
    try { contents = fs.readdirSync(MOUNT_POINT); } catch { }

    if (contents.length === 0) {
        sendLog('Mount is empty, retrying with --allow-other…', 'warning');
        await unmount(sendLog);
        await new Promise(r => setTimeout(r, 800));

        try {
            await run(`ifuse -o allow_other "${MOUNT_POINT}"`);
            await new Promise(r => setTimeout(r, 2000));
            try { contents = fs.readdirSync(MOUNT_POINT); } catch { }
        } catch (e2) {
            sendLog(`allow_other failed: ${e2.message}`, 'warning');
        }

        if (contents.length === 0) {
            sendLog('• Unlock your iPhone screen', 'warning');
            sendLog('• Tap "Trust This Computer" if prompted', 'warning');
            sendLog('• To enable allow_other: sudo sh -c "echo user_allow_other >> /etc/fuse.conf"', 'warning');
            throw new Error('iPhone mounted but no files visible. Unlock, confirm Trust, then retry.');
        }
    }

    sendLog(`Mounted at ${MOUNT_POINT}`, 'success');
    return MOUNT_POINT;
}

module.exports = { mount, unmount, MOUNT_POINT };
