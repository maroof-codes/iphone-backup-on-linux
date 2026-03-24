'use strict';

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

        child.stdout.on('data', d => { if (!terminated) chunks.push(d); });
        child.on('close', (code, signal) => {
            if (registry) registry.clear();
            if (terminated || signal === 'SIGKILL' || signal === 'SIGTERM')
                return reject(new Error('Process terminated by user'));
            if (code !== 0) return reject(new Error(`Command failed (exit ${code})`));
            resolve(Buffer.concat(chunks).toString().trim());
        });
    });
}

async function clean(sendLog, destDir, registry = null) {
    const targetDir = destDir || path.join(process.env.HOME, 'Pictures', 'iPhone2_RAW');
    if (!fs.existsSync(targetDir)) throw new Error(`Directory not found: ${targetDir}`);

    sendLog(`Cleaning junk files in: ${targetDir}`, 'info');

    const patterns = ['*aux*', '*gainmap*', '*-depth*', '*.AAE', '*_THM.JPG'];
    let totalDeleted = 0;

    for (const pattern of patterns) {
        try {
            const result = await executeCommand(
                `find "${targetDir}" -type f -iname "${pattern}" -delete -print`,
                registry
            );
            const deleted = result.split('\n').filter(l => l.trim()).length;
            if (deleted > 0) {
                sendLog(`Deleted ${deleted} × ${pattern}`, 'success');
                totalDeleted += deleted;
            }
        } catch (error) {
            if (error.message === 'Process terminated by user') throw error;
            sendLog(`Warning: ${pattern}: ${error.message}`, 'warning');
        }
    }

    sendLog(`Cleanup done. ${totalDeleted} files removed.`, 'success');
    return `Deleted ${totalDeleted} junk files`;
}

module.exports = { clean };
