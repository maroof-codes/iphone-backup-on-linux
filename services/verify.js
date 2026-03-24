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

async function verify(backupPath, sendLog) {
    try {
        // Validate paths
        sendLog(`Verifying backup at: ${backupPath}...`, 'info');
        if (!fs.existsSync(backupPath)) {
            throw new Error(`Backup destination does not exist: ${backupPath}`);
        }

        const backupDir = path.join(backupPath, 'iPhone2_RAW');
        if (!fs.existsSync(backupDir)) {
            throw new Error(`Backup directory not found: ${backupDir}`);
        }

        if (!fs.existsSync(SOURCE_DIR)) {
            throw new Error(`Source directory not found: ${SOURCE_DIR}`);
        }

        sendLog('Starting backup verification...', 'info');

        // Get source size
        sendLog('Calculating source size...', 'info');
        const sourceSize = await executeCommand(`du -sh "${SOURCE_DIR}" | cut -f1`);
        sendLog(`Source size: ${sourceSize}`, 'info');

        // Get backup size
        sendLog('Calculating backup size...', 'info');
        const backupSize = await executeCommand(`du -sh "${backupDir}" | cut -f1`);
        sendLog(`Backup size: ${backupSize}`, 'info');

        // Count source files
        sendLog('Counting source files...', 'info');
        const sourceCount = await executeCommand(`find "${SOURCE_DIR}" -type f | wc -l`);
        sendLog(`Source file count: ${sourceCount}`, 'info');

        // Count backup files
        sendLog('Counting backup files...', 'info');
        const backupCount = await executeCommand(`find "${backupDir}" -type f | wc -l`);
        sendLog(`Backup file count: ${backupCount}`, 'info');

        // Compare counts
        const sourceNum = parseInt(sourceCount);
        const backupNum = parseInt(backupCount);

        if (sourceNum === backupNum) {
            sendLog(`✓ File count matches: ${sourceNum} files`, 'success');
        } else {
            sendLog(`⚠ File count mismatch: Source=${sourceNum}, Backup=${backupNum}`, 'warning');
        }

        // Get file list comparison
        sendLog('Comparing file lists...', 'info');
        const sourceFiles = await executeCommand(`find "${SOURCE_DIR}" -type f -printf '%f\\n' | sort`);
        const backupFiles = await executeCommand(`find "${backupDir}" -type f -printf '%f\\n' | sort`);

        const sourceLinesCount = sourceFiles.split('\n').filter(l => l.trim()).length;
        const backupLinesCount = backupFiles.split('\n').filter(l => l.trim()).length;

        if (sourceLinesCount === backupLinesCount) {
            sendLog(`✓ All files present in backup`, 'success');
        } else {
            sendLog(`⚠ Some files may be missing in backup`, 'warning');
        }

        sendLog('\n=== Verification Summary ===', 'info');
        sendLog(`Source: ${sourceSize} (${sourceNum} files)`, 'info');
        sendLog(`Backup: ${backupSize} (${backupNum} files)`, 'info');
        sendLog('Verification completed', 'success');

        return `Verification completed. Source: ${sourceSize} (${sourceNum} files), Backup: ${backupSize} (${backupNum} files)`;
    } catch (error) {
        throw error;
    }
}

module.exports = { verify };
