'use strict';

const $ = id => document.getElementById(id);

const mountBtn = $('mountBtn');
const importBtn = $('importBtn');
const cleanBtn = $('cleanBtn');
const dedupeBtn = $('dedupeBtn');
const convertBtn = $('convertBtn');
const mountStopBtn = $('mountStopBtn');
const importStopBtn = $('importStopBtn');
const cleanStopBtn = $('cleanStopBtn');
const dedupeStopBtn = $('dedupeStopBtn');
const convertStopBtn = $('convertStopBtn');
const pipelineBtn = $('pipelineBtn');
const pipelineBtnText = $('pipelineBtnText');
const cancelBtn = $('cancelBtn');
const selectImportDestBtn = $('selectImportDestBtn');
const clearDatesBtn = $('clearDatesBtn');
const clearLogBtn = $('clearLogBtn');
const logOutput = $('logOutput');
const importDestInput = $('importDest');
const importDestDisplay = $('importDestDisplay');
const dateFrom = $('dateFrom');
const dateTo = $('dateTo');
const deviceStatus = $('deviceStatus');
const statusDot = $('statusDot');
const statusText = $('statusText');
const statusBarDot = $('statusBarDot');
const statusBarText = $('statusBarText');
const activeOperation = $('activeOperation');
const logCount = $('logCount');
const pipelineStatus = $('pipelineStatus');
const pipelineSteps = $('pipelineSteps');
const checkDeviceBtn = $('checkDeviceBtn');
const stepsPanel = $('stepsPanel');

const STEPS = [
    { id: 0, runBtn: mountBtn, stopBtn: mountStopBtn, label: 'Mount iPhone' },
    { id: 1, runBtn: importBtn, stopBtn: importStopBtn, label: 'Import RAW' },
    { id: 2, runBtn: cleanBtn, stopBtn: cleanStopBtn, label: 'Clean Files' },
    { id: 3, runBtn: dedupeBtn, stopBtn: dedupeStopBtn, label: 'Deduplicate' },
    { id: 4, runBtn: convertBtn, stopBtn: convertStopBtn, label: 'Convert HEIC' },
];
const STEP_LABELS = STEPS.map(s => s.label);

let isRunning = false;
let deviceConnected = false;
let logEntries = [];
let filterMode = 'all';

function validateDates() {
    const from = dateFrom.value, to = dateTo.value;
    if (from) dateTo.setAttribute('min', from); else dateTo.removeAttribute('min');
    if (to) dateFrom.setAttribute('max', to); else dateFrom.removeAttribute('max');
    const invalid = from && to && from > to;
    dateFrom.style.borderColor = invalid ? '#ef4444' : '';
    dateTo.style.borderColor = invalid ? '#ef4444' : '';
    const hint = $('dateRangeHint');
    if (hint) hint.style.display = invalid ? '' : 'none';
    return !invalid;
}

function getImportOpts() {
    if (!validateDates()) return null;
    return { destDir: importDestInput.value || null, dateFrom: dateFrom.value || null, dateTo: dateTo.value || null };
}

function initPipelineDots() {
    pipelineSteps.innerHTML = '';
    STEP_LABELS.forEach((label, i) => {
        const dot = document.createElement('div');
        dot.className = 'pipeline-dot';
        dot.id = `pdot-${i}`;
        dot.title = label;
        pipelineSteps.appendChild(dot);
    });
}

function setPipelineDot(i, state) {
    const d = $(`pdot-${i}`);
    if (d) d.className = `pipeline-dot ${state}`;
}

function resetPipelineDots() { STEP_LABELS.forEach((_, i) => setPipelineDot(i, '')); }

function setStepState(stepId, state) {
    const row = $(`step-row-${stepId}`);
    const badge = $(`badge-${stepId}`);
    const step = STEPS[stepId];
    if (!row || !badge || !step) return;

    row.classList.remove('step-row-running', 'step-row-done', 'step-row-error');
    badge.className = 'step-badge';

    if (state === 'running') {
        row.classList.add('step-row-running');
        badge.classList.add('step-badge-running');
        badge.textContent = '…';
        badge.style.display = '';
        step.runBtn.style.display = 'none';
        step.stopBtn.style.display = 'flex';
    } else if (state === 'done') {
        row.classList.add('step-row-done');
        badge.classList.add('step-badge-done');
        badge.textContent = '✓';
        badge.style.display = '';
        step.runBtn.style.display = 'flex';
        step.stopBtn.style.display = 'none';
    } else if (state === 'error') {
        row.classList.add('step-row-error');
        badge.classList.add('step-badge-error');
        badge.textContent = '✗';
        badge.style.display = '';
        step.runBtn.style.display = 'flex';
        step.stopBtn.style.display = 'none';
    } else {
        badge.style.display = 'none';
        step.runBtn.style.display = 'flex';
        step.stopBtn.style.display = 'none';
    }
}

function setDeviceConnected(connected) {
    deviceConnected = connected;
    const disabled = !connected;
    STEPS.forEach(s => { s.runBtn.disabled = disabled || isRunning; });
    selectImportDestBtn.disabled = disabled || isRunning;
    pipelineBtn.disabled = disabled || isRunning;
    pipelineBtn.style.opacity = disabled ? '0.35' : '';
    stepsPanel.style.opacity = disabled ? '0.5' : '';
    dateFrom.disabled = disabled;
    dateTo.disabled = disabled;
    clearDatesBtn.disabled = disabled;
}

function setRunning(running, label = '') {
    isRunning = running;
    STEPS.forEach(s => { s.runBtn.disabled = running || !deviceConnected; });
    selectImportDestBtn.disabled = running || !deviceConnected;
    pipelineBtn.disabled = running || !deviceConnected;

    const iconEl = $('pipelineIcon');
    if (iconEl) {
        const pathEl = iconEl.querySelector('path');
        if (running) {
            iconEl.classList.add('spin');
            if (pathEl) pathEl.setAttribute('d', 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15');
        } else {
            iconEl.classList.remove('spin');
            if (pathEl) pathEl.setAttribute('d', 'M5 3l14 9-14 9V3z');
        }
    }

    pipelineBtnText.textContent = running ? (label || 'Running…') : 'Run Full Pipeline';
    cancelBtn.style.display = running ? 'flex' : 'none';
    setStatusBar(running ? 'running' : 'idle', running ? (label || 'Operation in progress…') : 'ready');
    if (!running) activeOperation.textContent = '';
}

function setStatusBar(state, text) {
    statusBarText.textContent = text;
    statusBarDot.className = 'statusbar-dot';
    if (state === 'running') { statusBarDot.style.background = '#8d33e9'; statusBarDot.classList.add('spin'); }
    else if (state === 'success') { statusBarDot.style.background = '#10b981'; statusBarDot.classList.remove('spin'); }
    else if (state === 'error') { statusBarDot.style.background = '#ef4444'; statusBarDot.classList.remove('spin'); }
    else { statusBarDot.style.background = ''; statusBarDot.classList.remove('spin'); }
}

const MAX_LOG = 500;

function addLog(message, type = 'info') {
    const entry = { message, type, time: new Date().toLocaleTimeString('en-GB', { hour12: false }) };
    logEntries.push(entry);
    if (logEntries.length > MAX_LOG) {
        logEntries.splice(0, logEntries.length - MAX_LOG);
        renderAllLogs();
        return;
    }
    updateLogCount();
    if (filterMode === 'all' || (filterMode === 'error' && type === 'error')) appendLogRow(entry);
}

function appendLogRow(entry) {
    const atBottom = logOutput.scrollHeight - logOutput.scrollTop - logOutput.clientHeight < 40;
    const row = document.createElement('div');
    row.className = 'log-entry';
    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = entry.time;
    const msg = document.createElement('span');
    msg.className = `log-${entry.type}`;
    msg.textContent = entry.message;
    row.appendChild(time);
    row.appendChild(msg);
    logOutput.appendChild(row);
    if (atBottom) logOutput.scrollTop = logOutput.scrollHeight;
}

function updateLogCount() {
    logCount.textContent = `${logEntries.length} ${logEntries.length === 1 ? 'entry' : 'entries'}`;
}

function renderAllLogs() {
    const visible = filterMode === 'error' ? logEntries.filter(e => e.type === 'error') : logEntries;
    const frag = document.createDocumentFragment();
    visible.forEach(entry => {
        const row = document.createElement('div');
        row.className = 'log-entry';
        const time = document.createElement('span');
        time.className = 'log-time';
        time.textContent = entry.time;
        const msg = document.createElement('span');
        msg.className = `log-${entry.type}`;
        msg.textContent = entry.message;
        row.appendChild(time);
        row.appendChild(msg);
        frag.appendChild(row);
    });
    logOutput.innerHTML = '';
    logOutput.appendChild(frag);
    logOutput.scrollTop = logOutput.scrollHeight;
    updateLogCount();
}

let toastTimer;
function showToast(message, type = 'success') {
    const toast = $('toast'), inner = $('toastInner'), icon = $('toastIcon'), msg = $('toastMsg');
    clearTimeout(toastTimer);
    const s = {
        success: { color: '#6ee7b7', icon: '✓' },
        error: { color: '#fca5a5', icon: '✗' },
        warning: { color: '#fcd34d', icon: '⚠' },
    }[type] || { color: '#6ee7b7', icon: '✓' };
    inner.style.color = s.color;
    icon.textContent = s.icon;
    msg.textContent = message;
    toast.style.display = 'block';
    toastTimer = setTimeout(() => { toast.style.display = 'none'; }, 3500);
}

window.api.onLog((data) => {
    addLog(data.message, data.type);
    if (data.type === 'error') activeOperation.textContent = '⚠ ' + data.message.slice(0, 60);
});

window.api.onIphoneStatus((status) => {
    if (status.connected) {
        deviceStatus.className = 'device-status status-connected';
        statusDot.className = 'status-dot dot-connected';
        statusText.textContent = status.name ? `${status.name} connected` : 'iPhone connected';
        if (!deviceConnected) {
            addLog(`iPhone detected: ${status.name || 'iPhone'} (${status.udid})`, 'success');
            showToast(`${status.name || 'iPhone'} connected`, 'success');
        }
        setDeviceConnected(true);
    } else {
        deviceStatus.className = 'device-status status-disconnected';
        statusDot.className = 'status-dot';
        statusText.textContent = 'No iPhone detected';
        if (deviceConnected) {
            addLog('iPhone disconnected', 'warning');
            showToast('iPhone disconnected', 'warning');
        }
        setDeviceConnected(false);
    }
});

checkDeviceBtn.addEventListener('click', async () => {
    checkDeviceBtn.disabled = true;
    checkDeviceBtn.textContent = 'Checking…';
    addLog('Checking for iPhone…', 'info');
    try {
        const status = await window.api.checkIphone();
        if (status && status.connected) {
            addLog(`Found: ${status.name || 'iPhone'} (${status.udid})`, 'success');
            showToast(`${status.name || 'iPhone'} connected`, 'success');
            deviceStatus.className = 'device-status status-connected';
            statusDot.className = 'status-dot dot-connected';
            statusText.textContent = status.name ? `${status.name} connected` : 'iPhone connected';
            setDeviceConnected(true);
        } else {
            addLog('No iPhone detected - check USB connection and unlock the device', 'warning');
            showToast('No iPhone detected', 'warning');
            setDeviceConnected(false);
        }
    } catch (e) {
        addLog(`Check failed: ${e.message}`, 'error');
    } finally {
        checkDeviceBtn.disabled = false;
        checkDeviceBtn.textContent = 'Check Device';
    }
});

selectImportDestBtn.addEventListener('click', async () => {
    const p = await window.api.selectFolder({ title: 'Select Import Destination' });
    if (p) {
        importDestInput.value = p;
        importDestDisplay.textContent = p.length > 34 ? '…' + p.slice(-34) : p;
        importDestDisplay.classList.add('has-value');
    }
});

clearDatesBtn.addEventListener('click', () => { dateFrom.value = ''; dateTo.value = ''; validateDates(); });
dateFrom.addEventListener('change', validateDates);
dateTo.addEventListener('change', validateDates);

async function runStep(stepId, apiFn) {
    if (isRunning) return;
    const step = STEPS[stepId];
    isRunning = true;
    STEPS.forEach(s => { if (s.id !== stepId) s.runBtn.disabled = true; });
    pipelineBtn.disabled = true;
    setStepState(stepId, 'running');
    setStatusBar('running', step.label);
    addLog(`─── ${step.label} ───`, 'divider');
    try {
        const result = await apiFn();
        if (result && result.success) {
            setStepState(stepId, 'done');
            setStatusBar('success', `${step.label} completed`);
            showToast(`${step.label} completed`, 'success');
        } else {
            setStepState(stepId, 'error');
            setStatusBar('error', `${step.label} failed`);
            addLog((result && result.message) || `${step.label} failed`, 'error');
            showToast((result && result.message) || `${step.label} failed`, 'error');
        }
    } catch (err) {
        setStepState(stepId, 'error');
        addLog(err.message, 'error');
        showToast(err.message, 'error');
    } finally {
        isRunning = false;
        STEPS.forEach(s => { s.runBtn.disabled = !deviceConnected; });
        pipelineBtn.disabled = !deviceConnected;
        activeOperation.textContent = '';
    }
}

async function stopStep(stepId) {
    await window.api.terminateOperation();
    setStepState(stepId, 'error');
    isRunning = false;
    STEPS.forEach(s => { s.runBtn.disabled = !deviceConnected; });
    pipelineBtn.disabled = !deviceConnected;
    setStatusBar('idle', 'ready');
    activeOperation.textContent = '';
    addLog(`${STEPS[stepId].label} stopped`, 'warning');
    showToast(`${STEPS[stepId].label} stopped`, 'warning');
}

mountBtn.addEventListener('click', () => runStep(0, () => window.api.mountIphone()));

importBtn.addEventListener('click', () => {
    const opts = getImportOpts();
    if (!opts) { showToast('Fix the date range before importing', 'warning'); return; }
    runStep(1, () => window.api.importRaw(opts));
});

cleanBtn.addEventListener('click', () => runStep(2, () => window.api.cleanFiles(importDestInput.value || null)));
dedupeBtn.addEventListener('click', () => runStep(3, () => window.api.dedupeFiles(importDestInput.value || null)));
convertBtn.addEventListener('click', () => runStep(4, () => window.api.convertHeic(importDestInput.value || null)));

mountStopBtn.addEventListener('click', () => stopStep(0));
importStopBtn.addEventListener('click', () => stopStep(1));
cleanStopBtn.addEventListener('click', () => stopStep(2));
dedupeStopBtn.addEventListener('click', () => stopStep(3));
convertStopBtn.addEventListener('click', () => stopStep(4));

pipelineBtn.addEventListener('click', async () => {
    if (isRunning) return;
    const importOpts = getImportOpts();
    if (!importOpts) { showToast('Fix the date range before running the pipeline', 'warning'); return; }
    const dest = importDestInput.value || null;

    setRunning(true, 'Running Pipeline…');
    resetPipelineDots();
    STEPS.forEach(s => setStepState(s.id, ''));
    pipelineStatus.textContent = 'running';
    pipelineStatus.style.color = '#8d33e9';
    addLog('============= Full Pipeline Started =============', 'divider');

    const pipeline = [
        { id: 0, fn: () => window.api.mountIphone() },
        { id: 1, fn: () => window.api.importRaw(importOpts) },
        { id: 2, fn: () => window.api.cleanFiles(dest) },
        { id: 3, fn: () => window.api.dedupeFiles(dest) },
        { id: 4, fn: () => window.api.convertHeic(dest) },
    ];

    let failed = false;
    for (const { id, fn } of pipeline) {
        const label = STEPS[id].label;
        addLog(`[${id + 1}/${pipeline.length}] ${label}…`, 'info');
        setStepState(id, 'running');
        setPipelineDot(id, 'active');
        activeOperation.textContent = `Step ${id + 1}/${pipeline.length} · ${label}`;
        try {
            const result = await fn();
            if (result && result.success) {
                setStepState(id, 'done'); setPipelineDot(id, 'done');
                addLog(`✓ ${label} completed`, 'success');
            } else {
                setStepState(id, 'error'); setPipelineDot(id, 'error');
                addLog(`✗ ${label} failed: ${result && result.message}`, 'error');
                failed = true; break;
            }
        } catch (err) {
            setStepState(id, 'error'); setPipelineDot(id, 'error');
            addLog(`✗ ${label} error: ${err.message}`, 'error');
            failed = true; break;
        }
    }

    addLog('======================================================', 'divider');
    if (failed) {
        pipelineStatus.textContent = 'failed';
        pipelineStatus.style.color = '#ef4444';
        showToast('Pipeline failed - check the log', 'error');
        setStatusBar('error', 'pipeline failed');
    } else {
        pipelineStatus.textContent = 'complete';
        pipelineStatus.style.color = '#10b981';
        addLog('Pipeline completed successfully', 'success');
        showToast('Full pipeline completed', 'success');
        setStatusBar('success', 'pipeline completed');
    }
    setRunning(false);
});

cancelBtn.addEventListener('click', async () => {
    await window.api.terminateOperation();
    setRunning(false);
    pipelineStatus.textContent = 'terminated';
    pipelineStatus.style.color = '#ef4444';
    showToast('Pipeline terminated', 'warning');
});

clearLogBtn.addEventListener('click', () => {
    logEntries = [];
    logOutput.innerHTML = '';
    updateLogCount();
    addLog('Log cleared', 'info');
});

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active-filter'));
        btn.classList.add('active-filter');
        filterMode = btn.dataset.filter;
        renderAllLogs();
    });
});

initPipelineDots();
setDeviceConnected(false);
addLog('iPhone Backup Offline Manager ready - connect your iPhone via USB', 'info');

document.querySelectorAll('a[target="_blank"]').forEach(a => {
    a.addEventListener('click', e => { e.preventDefault(); window.api.openExternal(a.href); });
});

$('openFolderBtn').addEventListener('click', () => {
    const dest = importDestInput.value || `${process.env.HOME}/Pictures/iPhone_RAW`;
    window.api.openFolder(dest);
});

$('unmountBtn').addEventListener('click', async () => {
    const btn = $('unmountBtn');
    btn.disabled = true;
    btn.textContent = 'Unmounting…';
    try {
        const result = await window.api.unmountIphone();
        if (result.success) showToast('iPhone unmounted safely', 'success');
        else showToast(result.message || 'Unmount failed', 'error');
    } catch (e) {
        showToast(e.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg> Unmount iPhone`;
    }
});
