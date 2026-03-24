'use strict';

const { exec } = require('child_process');

const POLL_INTERVAL = 3000;
let pollTimer = null;
let lastStatus = null;

function checkDevice() {
    return new Promise((resolve) => {
        exec('idevice_id -l', (error, stdout) => {
            if (error || !stdout.trim()) resolve({ connected: false, udid: null });
            else resolve({ connected: true, udid: stdout.trim().split('\n')[0] });
        });
    });
}

function getDeviceInfo(udid) {
    return new Promise((resolve) => {
        exec(`ideviceinfo -u ${udid} -k DeviceName`, (error, stdout) => {
            const name = (!error && stdout.trim()) ? stdout.trim() : 'iPhone';
            exec(`ideviceinfo -u ${udid} -k ProductType`, (err2, stdout2) => {
                resolve({ name, model: (!err2 && stdout2.trim()) ? stdout2.trim() : '' });
            });
        });
    });
}

function startPolling(onStatusChange) {
    if (pollTimer) return;

    async function poll() {
        const status = await checkDevice();
        if (status.connected && (!lastStatus || !lastStatus.connected)) {
            const info = await getDeviceInfo(status.udid);
            lastStatus = { connected: true, udid: status.udid, ...info };
            onStatusChange({ connected: true, udid: status.udid, name: info.name, model: info.model });
        } else if (!status.connected && (!lastStatus || lastStatus.connected)) {
            lastStatus = { connected: false };
            onStatusChange({ connected: false });
        }
        pollTimer = setTimeout(poll, POLL_INTERVAL);
    }

    poll();
}

function stopPolling() {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
}

module.exports = { checkDevice, getDeviceInfo, startPolling, stopPolling };
