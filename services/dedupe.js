'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function hashFile(filePath) {
    const hash = crypto.createHash('sha256');
    hash.update(fs.readFileSync(filePath));
    return hash.digest('hex');
}

function walkDir(dir) {
    const results = [];
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return results; }
    for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) results.push(...walkDir(full));
        else if (entry.isFile()) results.push(full);
    }
    return results;
}

async function dedupe(destDir, sendLog) {
    if (!destDir) destDir = path.join(process.env.HOME, 'Pictures', 'iPhone2_RAW');
    if (!fs.existsSync(destDir)) throw new Error(`Directory not found: ${destDir}`);

    sendLog(`Scanning for duplicates in: ${destDir}`, 'info');
    const allFiles = walkDir(destDir);
    sendLog(`Found ${allFiles.length} files. Grouping by size…`, 'info');

    const bySize = new Map();
    for (const f of allFiles) {
        try {
            const size = fs.statSync(f).size;
            if (!bySize.has(size)) bySize.set(size, []);
            bySize.get(size).push(f);
        } catch { }
    }

    const candidates = [...bySize.values()].filter(g => g.length > 1);
    sendLog(`${candidates.length} size groups with potential duplicates. Hashing…`, 'info');

    let removed = 0;
    for (const group of candidates) {
        const seen = new Map();
        for (const f of group) {
            let hash;
            try { hash = hashFile(f); } catch (err) {
                sendLog(`Could not hash ${path.basename(f)}: ${err.message}`, 'warning');
                continue;
            }
            if (seen.has(hash)) {
                try {
                    fs.unlinkSync(f);
                    sendLog(`Removed duplicate: ${path.basename(f)}`, 'info');
                    removed++;
                } catch (err) {
                    sendLog(`Failed to delete ${path.basename(f)}: ${err.message}`, 'warning');
                }
            } else {
                seen.set(hash, f);
            }
        }
    }

    sendLog(`Done. Removed ${removed} duplicate${removed !== 1 ? 's' : ''}.`, 'success');
    return `Removed ${removed} duplicates`;
}

module.exports = { dedupe };
