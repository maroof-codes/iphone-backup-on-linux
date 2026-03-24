const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const SOURCE_DIR = path.join(process.env.HOME, 'Pictures', 'iPhone2_RAW');

function executeCommand(command) {
    return new Promise((resolve, reject) => {
        exec(command, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
            if (error) {
                reject(new Error(stderr || error.message));
            } else {
                resolve(stdout.trim());
            }
        });
    });
}

async function backup(backupPath, sendLog) {
    try {
        // Validate backup path
        sendLog(`Validating backup destination: ${backupPath}...`, 'info');
        if (!fs.existsSync(backupPath)) {
            throw new Error(`Backup destination does not exist: ${backupPath}`);
        }

        // Check if source exists
        sendLog(`Checking source directory: ${SOURCE_DIR}...`, 'info');
        if (!fs.existsSync(SOURCE_DIR)) {
            throw new Error(`Source directory not found: ${SOURCE_DIR}`);
        }

        // Create backup subdirectory
        const backupDir = path.join(backupPath, 'iPhone2_RAW');
        sendLog(`Creating backup directory: ${backupDir}...`, 'info');
        if (!fs.existsSync(backupDir)) {
            fs.mkdirSync(backupDir, { recursive: true });
        }

        // Check if rsync is installed
        sendLog('Checking for rsync installation...', 'info');
        try {
            await executeCommand('which rsync');
        } catch (error) {
            throw new Error('rsync not installed. Install with: sudo apt-get install rsync');
        }

        // Backup using rsync
        sendLog(`Starting backup from ${SOURCE_DIR} to ${backupDir}...`, 'info');
        sendLog('This may take a while depending on the number of files...', 'warning');

        const command = `rsync -avh --progress "${SOURCE_DIR}/" "${backupDir}/"`;

        await new Promise((resolve, reject) => {
            const child = exec(command, { maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
                if (error) {
                    reject(new Error(stderr || error.message));
                } else {
                    resolve(stdout);
                }
            });

            // Stream output for progress
            child.stdout.on('data', (data) => {
                const lines = data.toString().split('\n').filter(l => l.trim());
                lines.forEach(line => {
                    if (line.includes('%') || line.includes('files')) {
                        sendLog(line, 'info');
                    }
                });
            });

            child.stderr.on('data', (data) => {
                const lines = data.toString().split('\n').filter(l => l.trim());
                lines.forEach(line => {
                    if (line.trim()) {
                        sendLog(line, 'info');
                    }
                });
            });
        });

        sendLog('Backup completed successfully', 'success');
        return 'Backup completed successfully';
    } catch (error) {
        throw error;
    }
}

module.exports = { backup };
