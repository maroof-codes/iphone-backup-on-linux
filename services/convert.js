const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function executeCommand(command, registry) {
    return new Promise((resolve, reject) => {
        let terminated = false;
        const child = spawn('bash', ['-c', command], { detached: true });
        const chunks = [];

        if (registry) {
            registry.set({
                kill() {
                    terminated = true;
                    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
                }
            });
        }

        child.stdout.on('data', d => chunks.push(d));
        child.on('close', (code, signal) => {
            if (registry) registry.clear();
            if (terminated || signal === 'SIGKILL' || signal === 'SIGTERM')
                return reject(new Error('Process terminated by user'));
            if (code !== 0) return reject(new Error(`Command failed (exit ${code})`));
            resolve(Buffer.concat(chunks).toString().trim());
        });
    });
}

async function convert(sendLog, destDir, registry = null) {
    const targetDir = destDir || path.join(process.env.HOME, 'Pictures', 'iPhone2_RAW');
    if (!fs.existsSync(targetDir)) throw new Error(`Directory not found: ${targetDir}`);

    try { await executeCommand('which heif-convert'); }
    catch { throw new Error('heif-convert not installed. Run: sudo apt-get install libheif-examples'); }

    sendLog('Searching for HEIC files…', 'info');
    let heicFiles = [];
    try {
        const result = await executeCommand(`find "${targetDir}" -type f -iname "*.heic"`, registry);
        heicFiles = result.split('\n').filter(f => f.trim());
    } catch { }

    if (heicFiles.length === 0) {
        sendLog('No HEIC files found', 'warning');
        return 'No HEIC files to convert';
    }

    sendLog(`Converting ${heicFiles.length} HEIC files…`, 'info');
    let converted = 0;

    for (const file of heicFiles) {
        try {
            const jpgFile = `${file}.jpg`;
            await executeCommand(`heif-convert "${file}" "${jpgFile}"`, registry);
            const finalName = path.join(path.dirname(file), `${path.basename(file, path.extname(file))}.jpg`);
            if (fs.existsSync(jpgFile)) {
                fs.renameSync(jpgFile, finalName);
                fs.unlinkSync(file);
                sendLog(`✓ ${path.basename(file)}`, 'success');
                converted++;
            }
        } catch (error) {
            sendLog(`Error: ${path.basename(file)}: ${error.message}`, 'error');
        }
    }

    sendLog(`Done. ${converted}/${heicFiles.length} files converted.`, 'success');
    return `Converted ${converted} HEIC files`;
}

module.exports = { convert };
