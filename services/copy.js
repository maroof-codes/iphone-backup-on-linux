const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const { MOUNT_POINT } = require('./mount');

function findDcimDir(sendLog) {
    const candidates = [
        path.join(MOUNT_POINT, 'DCIM'),
        path.join(MOUNT_POINT, 'iTunes_Control', 'iTunes', 'DCIM'),
        MOUNT_POINT,
    ];

    for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.readdirSync(candidate).length > 0) {
            sendLog(`Found media at: ${candidate}`, 'info');
            return candidate;
        }
    }

    sendLog('Searching for media files in mount…', 'info');
    try {
        const result = execSync(
            `find "${MOUNT_POINT}" -maxdepth 4 -type d -name "DCIM" 2>/dev/null | head -1`
        ).toString().trim();
        if (result) return result;
    } catch { }

    return null;
}

async function copy(sendLog, opts = {}, registry = null) {
    const destDir = opts.destDir || path.join(process.env.HOME, 'Pictures', 'iPhone2_RAW');
    const dateFrom = opts.dateFrom || null;
    const dateTo = opts.dateTo || null;

    const sourceDir = findDcimDir(sendLog);
    if (!sourceDir) {
        const mountContents = fs.existsSync(MOUNT_POINT)
            ? (fs.readdirSync(MOUNT_POINT).join(', ') || '(empty)')
            : '(not mounted)';
        throw new Error(`Could not find media on mounted iPhone. Mount contents: ${mountContents}`);
    }

    sendLog(`Source: ${sourceDir}`, 'info');
    sendLog(`Destination: ${destDir}`, 'info');
    fs.mkdirSync(destDir, { recursive: true });

    try { execSync('which rsync'); }
    catch { throw new Error('rsync not found. Run: sudo apt-get install rsync'); }

    if (dateFrom || dateTo) {
        sendLog(`Date filter: ${dateFrom || 'any'} → ${dateTo || 'any'}`, 'info');
        await copyWithDateFilter(sourceDir, destDir, dateFrom, dateTo, sendLog, registry);
    } else {
        await copyAll(sourceDir, destDir, sendLog, registry);
    }

    return `Import complete → ${destDir}`;
}

function spawnRsync(args, sendLog, registry) {
    return new Promise((resolve, reject) => {
        let terminated = false;
        const child = spawn('rsync', args, { detached: true });

        if (registry) {
            registry.set({
                kill() {
                    terminated = true;
                    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
                }
            });
        }

        child.stdout.on('data', (data) => {
            if (terminated) return;
            data.toString().split('\n').filter(l => l.trim()).forEach(l => sendLog(l, 'info'));
        });
        child.stderr.on('data', (data) => {
            if (terminated) return;
            data.toString().split('\n').filter(l => l.trim()).forEach(l => sendLog(l, 'warning'));
        });
        child.on('close', (code, signal) => {
            if (registry) registry.clear();
            if (terminated || signal === 'SIGKILL' || signal === 'SIGTERM')
                return reject(new Error('Process terminated by user'));
            if (code !== 0) return reject(new Error(`rsync exited with code ${code}`));
            resolve();
        });
    });
}

function copyAll(src, dest, sendLog, registry) {
    sendLog('Starting rsync…', 'info');
    return spawnRsync(['-avh', '--progress', `${src}/`, `${dest}/`], sendLog, registry);
}

function buildExifDateMap(srcDir, allFiles, sendLog, registry) {
    return new Promise((resolve) => {
        sendLog('Reading EXIF dates (this may take a moment over USB)…', 'info');
        const map = new Map();
        let terminated = false;
        const chunks = [];
        let lastReported = 0;

        const child = spawn('exiftool', ['-r', '-json', '-progress', '-DateTimeOriginal', srcDir], {
            detached: true,
        });

        if (registry) {
            registry.set({
                kill() {
                    terminated = true;
                    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
                }
            });
        }

        child.stdout.on('data', d => { if (!terminated) chunks.push(d); });
        child.stderr.on('data', d => {
            if (terminated) return;
            const m = d.toString().match(/\[(\d+)\/(\d+)\]/);
            if (m) {
                const current = parseInt(m[1], 10), total = parseInt(m[2], 10);
                if (current - lastReported >= 50 || current === total) {
                    sendLog(`Scanning dates… ${current} / ${total}`, 'info');
                    lastReported = current;
                }
            }
        });

        child.on('close', (code, signal) => {
            if (registry) registry.clear();
            if (terminated || signal === 'SIGKILL' || signal === 'SIGTERM') return resolve(map);

            if (code === 0 && chunks.length > 0) {
                try {
                    const entries = JSON.parse(Buffer.concat(chunks).toString());
                    for (const entry of entries) {
                        const raw = entry.DateTimeOriginal;
                        if (raw) {
                            const iso = raw.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').replace(' ', 'T');
                            const ms = new Date(iso).getTime();
                            if (!isNaN(ms)) map.set(entry.SourceFile, ms);
                        }
                    }
                    sendLog(`EXIF scan done: ${map.size} / ${allFiles.length} files have date metadata.`, 'info');
                } catch (e) {
                    sendLog(`EXIF parse error: ${e.message}, falling back to mtime.`, 'warning');
                }
            } else if (code !== 0) {
                sendLog(`exiftool exited with code ${code}, falling back to mtime.`, 'warning');
            }

            for (const f of allFiles) {
                if (!map.has(f)) {
                    try { map.set(f, fs.statSync(f).mtimeMs); } catch { }
                }
            }

            resolve(map);
        });
    });
}

function copyWithDateFilter(src, dest, dateFrom, dateTo, sendLog, registry) {
    return new Promise(async (resolve, reject) => {
        const fromMs = dateFrom ? new Date(dateFrom + 'T00:00:00').getTime() : null;
        const toMs = dateTo ? new Date(dateTo + 'T23:59:59').getTime() : null;

        const allFiles = [];
        function walk(dir) {
            let entries;
            try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
            for (const entry of entries) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walk(full);
                else if (entry.isFile()) allFiles.push(full);
            }
        }
        walk(src);

        if (allFiles.length === 0) {
            sendLog('No files found in source directory.', 'warning');
            return resolve();
        }

        sendLog(`Found ${allFiles.length} files. Reading EXIF dates…`, 'info');
        const dateMap = await buildExifDateMap(src, allFiles, sendLog, registry);

        const filtered = allFiles.filter(f => {
            const ts = dateMap.get(f);
            if (ts === undefined) return false;
            if (fromMs !== null && ts < fromMs) return false;
            if (toMs !== null && ts > toMs) return false;
            return true;
        });

        if (filtered.length === 0) {
            sendLog('No files found in the selected date range.', 'warning');
            return resolve();
        }

        sendLog(`${filtered.length} files match date range. Copying…`, 'info');

        const tmpList = `/tmp/iphone_filelist_${Date.now()}.txt`;
        fs.writeFileSync(tmpList, filtered.map(f => path.relative(src, f)).join('\n'));

        spawnRsync(
            ['-avh', '--progress', `--files-from=${tmpList}`, `${src}/`, `${dest}/`],
            sendLog, registry
        ).then(() => {
            fs.unlink(tmpList, () => { });
            resolve();
        }).catch(err => {
            fs.unlink(tmpList, () => { });
            reject(err);
        });
    });
}

module.exports = { copy };
