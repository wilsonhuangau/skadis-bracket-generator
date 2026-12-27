import './styles.css';
import Module from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { initKernel } from './geometry/kernel.js';
import {
    DEFAULT_PARAMS,
    PARAM_LIMITS,
    TYPES,
    buildBracket,
    normalizeParams,
} from './geometry/bracket.js';
import {
    exportPartMesh,
    exportTwoUpMesh,
    filenameFor,
    meshToBinarySTL,
} from './geometry/stl.js';
import { createPreview } from './preview.js';
import {
    BOARD,
    WALL_COLORS,
    alignWallItems,
    findWallPlacement,
    snapWallMount,
    wallItemOverlaps,
} from './wall.js';
import { detectLanguage, getLanguage, setLanguage, t, translateDocument } from './i18n.js';
import {
    CABLE_COLORS, CABLE_CLIP_TYPES, buildCableClip, exportCableClipMesh,
    insertConnectionWaypoint, normalizeClip, normalizeWaypoint, routeConnections,
} from './cable.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const fmt = (n, digits = 1) => String(Math.round(n * 10 ** digits) / 10 ** digits);

setLanguage(detectLanguage(), { persist: false });

function typeName(id) { return t(`type.${id}.name`); }
function typeTag(id) { return t(`type.${id}.tag`); }
function typeDesc(id) { return t(`type.${id}.desc`); }

function formatWarning(warning) {
    if (!warning || typeof warning !== 'object') return String(warning ?? '');
    if (warning.code === 'hookInset') return t('warning.hookInset', { amount: fmt(warning.amount, 1) });
    if (warning.code === 'printWidth') return t('warning.printWidth', { value: fmt(warning.value, 1) });
    if (warning.code === 'printDepth') return t('warning.printDepth', { value: fmt(warning.value, 1) });
    if (warning.code === 'armClamped') return t('warning.armClamped', { value: fmt(warning.value, 1) });
    return '';
}

const state = { ...DEFAULT_PARAMS };
const itemDimsText = (p) => `${fmt(p.width, 1)} × ${fmt(p.depth, 1)} × ${fmt(p.itemHeight, 1)} mm`;
let ready = false;
let loadError = '';
let current = null;
let rafId = 0;
let pendingFit = false;
let toastTimer = 0;

const els = {
    langToggle: $('langToggle'),
    typeList: $('typeList'),
    summary: $('summary'),
    downloadBar: $('downloadBar'),
    loading: $('loading'),
    vpTypeLabel: $('vpTypeLabel'),
    vpChip: $('vpChip'),
    autoRotateBtn: $('autoRotateBtn'),
    resetViewBtn: $('resetViewBtn'),
    boardAlphaBtn: $('boardAlphaBtn'),
    modelAlphaBtn: $('modelAlphaBtn'),
    toast: $('toast'),
    armWidthField: $('armWidthField'),
    armWidthLabel: $('armWidthLabel'),
    advancedTitle: $('advancedTitle'),
    sideWallsLabel: $('sideWallsLabel'),
    sideWallsToggle: $('sideWallsToggle'),
    wallModeBtn: $('wallModeBtn'),
    wallCard: $('wallCard'),
    vpModeText: $('vpModeText'),
    vpHint: $('vpHint'),
    wallHelp: $('wallHelp'),
    wallList: $('wallList'),
    addWallBtn: $('addWallBtn'),
    wallAlignRow: $('wallAlignRow'),
    alignLeftBtn: $('alignLeftBtn'),
    alignLevelBtn: $('alignLevelBtn'),
    wallSelection: $('wallSelection'),
    clearWallBtn: $('clearWallBtn'),
    showCables: $('showCables'),
    connectCableBtn: $('connectCableBtn'),
    clearCablesBtn: $('clearCablesBtn'),
    cableStatus: $('cableStatus'),
    cableList: $('cableList'),
    resetRoutingBtn: $('resetRoutingBtn'),
    cableHint: $('cableHint'),
    clipDownloadBar: $('clipDownloadBar'),
};

const preview = createPreview($('viewport'));

let wallMode = false;
let wallItems = [];
let selectedWallId = null;
let nextWallId = 1;
let wallBoardZBase = null;
let clipState = normalizeClip();
let showCables = true;
let cableRoute = null;
let cableConnections = [];
let selectedCableId = null;
let connectMode = false;
let connectStartId = null;
let nextCableId = 1;
const clipMeshCache = new Map();

/* ------------------------------------------------------------------ */
/*  Icons                                                              */
/* ------------------------------------------------------------------ */

const CHECK_SVG = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.4 6.3 4.9 8.7 9.6 3.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function typeIcon(id) {
    const ghost = `<rect class="ic-ghost" x="18" y="5" width="30" height="16" rx="3.5" fill="rgba(255,174,85,0.14)" stroke-width="1.35" stroke-dasharray="3 2.4"/>`;
    // 极简挂钩没有左右挡板，只保留底板和前挡边。
    const walls = state.sideWalls && id !== 'hooks'
        ? `<rect x="14.3" y="12.2" width="2.2" height="12.4" rx="1" fill="currentColor"/><rect x="49.5" y="12.2" width="2.2" height="12.4" rx="1" fill="currentColor"/>`
        : '';
    let arms = '';
    if (id === 'hooks') {
        arms = `<rect x="20.5" y="20.8" width="9" height="3.7" rx="1.3" fill="currentColor"/><rect x="36.5" y="20.8" width="9" height="3.7" rx="1.3" fill="currentColor"/>`;
    } else if (id === 'plates') {
        arms = `<rect x="16.5" y="20.8" width="15" height="3.7" rx="1.3" fill="currentColor"/><rect x="34.5" y="20.8" width="15" height="3.7" rx="1.3" fill="currentColor"/>`;
    } else {
        arms = `<rect x="16.5" y="20.8" width="33" height="3.7" rx="1.3" fill="currentColor"/>`;
    }
    return `<svg viewBox="0 0 66 42" aria-hidden="true">${ghost}${arms}${walls}</svg>`;
}

/* ------------------------------------------------------------------ */
/*  UI construction & syncing                                          */
/* ------------------------------------------------------------------ */

function renderTypeCards() {
    els.typeList.innerHTML = TYPES.map((type) => `
        <button type="button" class="type-card" role="radio" aria-checked="${type.id === state.type}" data-type="${type.id}">
            <span class="type-icon">${typeIcon(type.id)}</span>
            <span class="type-body">
                <span class="type-title-row">
                    <span class="type-title">${typeName(type.id)}</span>
                    <span class="type-tag">${typeTag(type.id)}</span>
                </span>
                <span class="type-desc">${typeDesc(type.id)}</span>
            </span>
            <span class="type-check" aria-hidden="true">${CHECK_SVG}</span>
        </button>
    `).join('');
}

function refreshTypeIcon() {
    // side wall toggle changes the little icon; update it in place without rebuilding cards
    for (const card of els.typeList.querySelectorAll('.type-card')) {
        const icon = card.querySelector('.type-icon');
        if (icon) icon.innerHTML = typeIcon(card.dataset.type);
    }
}

function armKey() {
    return state.type === 'hooks' ? 'hookWidth' : 'plateWidth';
}

function syncInputsFromState({ preserveActive = true } = {}) {
    const set = (id, value) => {
        const el = $(id);
        if (!el) return;
        if (preserveActive && document.activeElement === el) return;
        el.value = value;
    };
    set('width', fmt(state.width, 1));
    set('depth', fmt(state.depth, 1));
    set('itemHeight', fmt(state.itemHeight, 1));
    set('plateThickness', fmt(state.plateThickness, 1));
    set('lipHeight', fmt(state.lipHeight, 1));
    set('slotTolerance', fmt(state.slotTolerance, 2));
    set('boardThickness', fmt(state.boardThickness, 1));
    if (state.type !== 'full') set('armWidth', fmt(state[armKey()], 1));
    $('sideWalls').checked = state.sideWalls;
}

function syncDynamicField() {
    const isFull = state.type === 'full';
    const armInput = $('armWidth');
    els.armWidthField.hidden = isFull;
    els.sideWallsToggle.hidden = state.type === 'hooks';
    if (!isFull) {
        const limits = state.type === 'hooks' ? PARAM_LIMITS.hookWidth : PARAM_LIMITS.plateWidth;
        armInput.min = limits[0];
        armInput.max = limits[1];
        if (document.activeElement !== armInput) armInput.value = fmt(state[armKey()], 1);
        els.armWidthLabel.textContent = state.type === 'hooks' ? t('advanced.armHooks') : t('advanced.armPlates');
    }
    els.sideWallsLabel.textContent = isFull ? t('advanced.sideFull') : t('advanced.sideSide');
    els.sideWallsLabel.closest('.toggle-text').querySelector('small').textContent = state.type === 'hooks'
        ? t('advanced.sideDescHooks')
        : (isFull ? t('advanced.sideDescFull') : t('advanced.sideDescSide'));
    els.vpTypeLabel.textContent = typeName(state.type);
    for (const card of els.typeList.querySelectorAll('.type-card')) {
        card.setAttribute('aria-checked', String(card.dataset.type === state.type));
        const check = card.querySelector('.type-check');
        if (check) check.innerHTML = CHECK_SVG;
    }
}

/* ------------------------------------------------------------------ */
/*  Summary & downloads                                                */
/* ------------------------------------------------------------------ */

function renderSummary(result) {
    const { layout } = result;
    const p = layout.params;
    const s = layout.stats;
    const area = s.supportArea / 100;
    const areaText = area >= 100 ? fmt(area, 0) : fmt(area, 1);
    const spanText = s.columnSpan > 0 ? `${fmt(s.columnSpan, 1)}<small>mm</small>` : t('summary.singleColumn');
    const dimsText = `${fmt(s.printWidth, 1)} × ${fmt(s.printDepth, 1)} × ${fmt(s.printHeight, 1)} mm`;
    let extra = '';
    if (p.type === 'full') {
        extra = `<span>${t('summary.fullWidth', { value: fmt(layout.shelfWidth, 1) })}</span><span>${t('summary.fullHooks', { columns: s.columns })}</span>`;
    } else {
        const pairNote = s.printOrientation === 'side'
            ? t('summary.twoUpSide', { width: fmt(s.printWidth, 1), depth: fmt(s.printDepth * 2 + 6, 1) })
            : t('summary.twoUpUpright', { width: fmt(s.partWidth * 2 + 6, 1) });
        extra = `<span>${t('summary.oneSideWidth', { value: fmt(s.supportWidth, 1) })}</span><span>${pairNote}</span>`;
    }
    const warnings = layout.warnings.length
        ? `<ul class="warn-list">${layout.warnings.map((w) => `<li class="warn-item">${formatWarning(w)}</li>`).join('')}</ul>`
        : '';
    const sideNote = p.type === 'hooks' ? t('summary.sideNoteHooks') : t('summary.sideNoteUpright');
    const settings = t('summary.settings');
    const joiner = getLanguage() === 'en' ? ' ' : '';
    const printTip = `${sideNote}${settings}${joiner}${t('summary.noSupports')}`;
    els.summary.innerHTML = `
        <div class="summary-head">
            <h3>${t('summary.head')}</h3>
            <span class="summary-type">${typeName(p.type)}</span>
        </div>
        <div class="stat-grid">
            <div class="stat">
                <div class="stat-label">${t('summary.parts')}</div>
                <div class="stat-value">${s.pieceCount}<small>${t('summary.partUnit')}</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">${t('summary.area')}</div>
                <div class="stat-value">${areaText}<small>cm²</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">${t('summary.hooks')}</div>
                <div class="stat-value">${s.hooks}<small>${t('summary.hookUnit')}</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">${t('summary.span')}</div>
                <div class="stat-value">${spanText}</div>
            </div>
        </div>
        <div class="summary-line">
            <span>${t('summary.maxPart')} <b>${dimsText}</b></span>
            ${extra}
        </div>
        ${warnings}
        <p class="tips"><strong>${t('summary.tipsPrefix')}</strong>${printTip}</p>
    `;
    els.vpChip.textContent = itemDimsText(p);
}

function downloadIcon() {
    return `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.2v9.2M6.4 9.2l3.6 3.6 3.6-3.6M3.8 15.8h12.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function arrowIcon() {
    return `<svg class="btn-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10h10M10.5 5.8 14.7 10l-4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function miniIcon() {
    return `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.2M5.1 7l2.9 2.9L10.9 7M3 13h10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function renderDownloads(result) {
    const { layout } = result;
    const p = layout.params;
    const s = layout.stats;
    if (p.type === 'full') {
        const orientation = t(p.type === 'hooks' ? 'print.side' : 'print.upright');
        const dims = `${fmt(s.printWidth, 1)} × ${fmt(s.printDepth, 1)} × ${fmt(s.printHeight, 1)} mm`;
        els.downloadBar.innerHTML = `
            <button type="button" class="btn-primary" data-dl="full">
                <span class="btn-icon">${downloadIcon()}</span>
                <span class="btn-copy">
                    <strong>${t('download.full')}</strong>
                    <small>${t('download.fullSub', { dims, orientation })}</small>
                </span>
                ${arrowIcon()}
            </button>
        `;
    } else {
        const sub = p.type === 'hooks' ? t('download.pairSubSide') : t('download.pairSubUpright');
        els.downloadBar.innerHTML = `
            <button type="button" class="btn-primary" data-dl="pair">
                <span class="btn-icon">${downloadIcon()}</span>
                <span class="btn-copy">
                    <strong>${t('download.pair')}</strong>
                    <small>${sub}</small>
                </span>
                ${arrowIcon()}
            </button>
            <div class="mini-row">
                <button type="button" class="btn-mini" data-dl="left">${miniIcon()}${t('download.left')}</button>
                <button type="button" class="btn-mini" data-dl="right">${miniIcon()}${t('download.right')}</button>
            </div>
        `;
    }
}

/* ------------------------------------------------------------------ */
/*  Toast & download actions                                           */
/* ------------------------------------------------------------------ */

function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 2600);
}

function triggerDownload(bytes, filename) {
    const blob = new Blob([bytes], { type: 'model/stl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(t('download.generated', { filename, kb: Math.max(1, Math.round(bytes.length / 1024)) }));
}

function handleDownload(mode) {
    if (!current) return;
    const p = current.layout.params;
    const size = `${Math.round(p.width)}x${Math.round(p.depth)}`;
    let mesh;
    let filename;
    if (mode === 'full') {
        const part = current.parts[0];
        mesh = exportPartMesh(part);
        filename = `skadis-full-shelf-${size}.stl`;
    } else if (mode === 'pair') {
        const left = current.parts.find((part) => part.key === 'left');
        const right = current.parts.find((part) => part.key === 'right');
        mesh = exportTwoUpMesh(left, right, 6);
        filename = `skadis-bracket-pair-${size}.stl`;
    } else {
        const part = current.parts.find((item) => item.key === mode);
        if (!part) return;
        mesh = exportPartMesh(part);
        filename = filenameFor(part, p);
    }
    const stl = meshToBinarySTL(mesh, 'SKADIS pegboard bracket generator');
    triggerDownload(stl, filename);
}

/* ------------------------------------------------------------------ */
/*  Cable clips & flowchart-style routing                              */
/* ------------------------------------------------------------------ */

function clipKey(p) {
    return `${p.type}|${p.boardThickness}|${p.slotTolerance}`;
}

function getClipMesh(type, override = {}) {
    const p = normalizeClip({ ...clipState, type, ...override });
    const key = clipKey(p);
    if (!clipMeshCache.has(key)) clipMeshCache.set(key, buildCableClip(p));
    return clipMeshCache.get(key);
}

function clipIcon(type) {
    if (type === 'leftRight') {
        return `<svg viewBox="0 0 32 28" width="28" height="24" aria-hidden="true"><path d="M5 19 A11 11 0 0 1 27 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="5" cy="22.5" r="2.3" fill="currentColor"/><circle cx="27" cy="22.5" r="2.3" fill="currentColor"/></svg>`;
    }
    return `<svg viewBox="0 0 28 32" width="24" height="28" aria-hidden="true"><path d="M19 5 A11 11 0 0 1 19 27" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><circle cx="22.5" cy="5" r="2.3" fill="currentColor"/><circle cx="22.5" cy="27" r="2.3" fill="currentColor"/></svg>`;
}

function renderClipDownloads() {
    els.clipDownloadBar.innerHTML = CABLE_CLIP_TYPES.map((type) => {
        const lr = type === 'leftRight';
        const title = t(lr ? 'cable.clipLeftRightTitle' : 'cable.clipUpDownTitle');
        const sub = t(lr ? 'cable.clipLeftRightSub' : 'cable.clipUpDownSub');
        return `
        <button type="button" class="clip-download-btn" data-clip-dl="${type}" title="${t('cable.downloadClip')} · ${title}">
            <span class="clip-download-icon" aria-hidden="true">${clipIcon(type)}</span>
            <span class="clip-download-copy">
                <strong>${title}</strong>
                <small>${sub}</small>
            </span>
            <span class="clip-download-arrow" aria-hidden="true">${miniIcon()}</span>
        </button>`;
    }).join('');
}

function handleClipDownload(type) {
    if (!CABLE_CLIP_TYPES.includes(type)) return;
    const clip = getClipMesh(type);
    const stl = meshToBinarySTL(exportCableClipMesh(clip), 'SKADIS semi-ring cable clip');
    const filename = `skadis-cable-clip-${type === 'leftRight' ? 'left-right' : 'up-down'}.stl`;
    triggerDownload(stl, filename);
}

function findConnection(id) {
    return cableConnections.find((conn) => conn.id === id) ?? null;
}

function itemLabel(id) {
    const item = findWallItem(id);
    return item ? wallItemName(item) : '?';
}

function renderCableStatus() {
    const has = cableConnections.length > 0;
    els.clearCablesBtn.hidden = !has;
    els.connectCableBtn.textContent = connectMode ? t('cable.cancelConnect') : t('cable.connect');
    els.connectCableBtn.setAttribute('aria-pressed', String(connectMode));
    els.cableStatus.classList.toggle('is-connect', connectMode);
    if (connectMode) {
        els.cableStatus.textContent = connectStartId != null
            ? t('cable.connectStart', { item: itemLabel(connectStartId) })
            : t('cable.connectMode');
    } else if (!showCables) {
        els.cableStatus.textContent = t('cable.statusOff');
    } else if (wallItems.length === 0) {
        els.cableStatus.textContent = t('cable.needItem');
    } else if (!has) {
        els.cableStatus.textContent = t('cable.statusNone');
    } else {
        const waypoints = cableConnections.reduce((sum, conn) => sum + (conn.waypoints?.length ?? 0), 0);
        els.cableStatus.innerHTML = t('cable.status', {
            connections: cableConnections.length,
            waypoints,
        });
    }
    const selected = findConnection(selectedCableId);
    const totalBends = cableConnections.reduce((sum, conn) => sum + (conn.waypoints?.length ?? 0), 0);
    els.resetRoutingBtn.hidden = !has;
    els.resetRoutingBtn.disabled = totalBends === 0;
    els.resetRoutingBtn.title = t('cable.resetRoutingTitle');
    if (selected && !connectMode) {
        els.cableHint.hidden = false;
        els.cableHint.textContent = t('cable.selectedHint');
    } else {
        els.cableHint.hidden = true;
        els.cableHint.textContent = '';
    }
}

function renderCableList() {
    if (!cableConnections.length) {
        els.cableList.hidden = true;
        els.cableList.innerHTML = '';
        return;
    }
    els.cableList.hidden = false;
    els.cableList.innerHTML = cableConnections.map((conn) => {
        const color = CABLE_COLORS[(conn.colorIndex ?? (conn.id - 1)) % CABLE_COLORS.length];
        const count = conn.waypoints?.length ?? 0;
        const title = t('cable.rowTitle', { a: itemLabel(conn.a), b: itemLabel(conn.b) });
        const sub = count > 0
            ? t('cable.waypointCount', { count })
            : t('cable.waypoints0');
        const selected = conn.id === selectedCableId;
        return `
        <div class="cable-row${selected ? ' is-selected' : ''}" data-cable-row="${conn.id}">
            <button type="button" class="cable-pick" data-cable-pick="${conn.id}" aria-pressed="${selected}">
                <span class="cable-dot" style="background:${color}"></span>
                <span class="cable-row-body">
                    <strong>${title}</strong>
                    <small>${sub}</small>
                </span>
            </button>
            <button type="button" class="cable-del" data-cable-del="${conn.id}" title="${t('wall.remove')}" aria-label="${t('wall.remove')} ${title}">×</button>
        </div>`;
    }).join('');
}

function renderCablePanel() {
    renderCableList();
    renderCableStatus();
}

function recomputeCables() {
    cableRoute = routeConnections(cableConnections, wallItems, wallBoardZBase ?? 33);
    preview.updateCables(showCables ? cableRoute : null);
    renderCableStatus();
}

function refreshClipPreview() {
    preview.setCableVisible(showCables);
    renderClipDownloads();
    recomputeCables();
    renderCableList();
}

function cancelConnectMode() {
    if (!connectMode && connectStartId == null) return;
    connectMode = false;
    connectStartId = null;
    preview.setConnectMode(false);
    preview.setConnectStart(null);
    renderCablePanel();
}

function toggleConnectMode() {
    if (!ready) return;
    if (connectMode) {
        cancelConnectMode();
        return;
    }
    if (wallItems.length < 2) {
        showToast(t('cable.needTwo'));
        return;
    }
    if (!showCables) {
        showCables = true;
        els.showCables.checked = true;
        preview.setCableVisible(true);
    }
    if (!wallMode) enterWallWithExisting();
    connectMode = true;
    connectStartId = null;
    selectedCableId = null;
    preview.setCableSelection(null);
    preview.setConnectMode(true);
    preview.setConnectStart(null);
    recomputeCables();
    renderCablePanel();
    showToast(t('cable.connectMode'));
}

function handleConnectItem(id) {
    if (!connectMode) return;
    if (!findWallItem(id)) return;
    if (connectStartId == null) {
        connectStartId = id;
        preview.setConnectStart(id);
        renderCablePanel();
        showToast(t('cable.connectStart', { item: itemLabel(id) }));
        return;
    }
    if (connectStartId === id) {
        connectStartId = null;
        preview.setConnectStart(null);
        renderCablePanel();
        return;
    }
    const aId = connectStartId;
    const bId = id;
    const existing = cableConnections.find((conn) => (
        (conn.a === aId && conn.b === bId) || (conn.a === bId && conn.b === aId)
    ));
    connectMode = false;
    connectStartId = null;
    preview.setConnectMode(false);
    preview.setConnectStart(null);
    if (existing) {
        selectedCableId = existing.id;
        preview.setCableSelection(existing.id);
        recomputeCables();
        renderCablePanel();
        showToast(t('cable.duplicate', { a: itemLabel(aId), b: itemLabel(bId) }));
        return;
    }
    const conn = {
        id: nextCableId++,
        a: aId,
        b: bId,
        colorIndex: (nextCableId - 2) % CABLE_COLORS.length,
        waypoints: [],
    };
    cableConnections.push(conn);
    selectedCableId = conn.id;
    preview.setCableSelection(conn.id);
    recomputeCables();
    renderCablePanel();
    showToast(t('cable.connected', { a: itemLabel(aId), b: itemLabel(bId) }));
}

function setSelectedCable(id, { toggle = false } = {}) {
    if (!findConnection(id)) id = null;
    const next = toggle && selectedCableId === id ? null : id;
    if (next === selectedCableId) return;
    selectedCableId = next;
    preview.setCableSelection(selectedCableId);
    recomputeCables();
    renderCablePanel();
}

function deleteConnection(id) {
    const index = cableConnections.findIndex((conn) => conn.id === id);
    if (index < 0) return;
    cableConnections.splice(index, 1);
    if (selectedCableId === id) {
        selectedCableId = null;
        preview.setCableSelection(null);
    }
    recomputeCables();
    renderCablePanel();
    showToast(t('cable.removed'));
}

function clearConnections() {
    if (!cableConnections.length) return;
    cableConnections = [];
    selectedCableId = null;
    nextCableId = 1;
    cancelConnectMode();
    preview.setCableSelection(null);
    recomputeCables();
    renderCablePanel();
    showToast(t('cable.cleared'));
}

function handleCableBoardClick(x, z) {
    const conn = findConnection(selectedCableId);
    if (!conn) return;
    const result = insertConnectionWaypoint(conn, wallItems, wallBoardZBase ?? 33, x, z);
    conn.waypoints = result.waypoints;
    recomputeCables();
    renderCablePanel();
}

function handleCableDown(cableId, x, z) {
    const conn = findConnection(cableId);
    if (!conn) return null;
    if (selectedCableId !== cableId) {
        selectedCableId = cableId;
        preview.setCableSelection(cableId);
        recomputeCables();
        renderCablePanel();
        return null;
    }
    if (x == null || z == null) return null;
    const result = insertConnectionWaypoint(conn, wallItems, wallBoardZBase ?? 33, x, z);
    conn.waypoints = result.waypoints;
    recomputeCables();
    renderCablePanel();
    return { index: result.index };
}

function handleWaypointMove(id, index, x, z) {
    const conn = findConnection(id);
    if (!conn || !conn.waypoints[index]) return;
    if (selectedCableId !== id) {
        selectedCableId = id;
        preview.setCableSelection(id);
    }
    const point = normalizeWaypoint(x, z, wallBoardZBase ?? 33);
    conn.waypoints[index] = point;
    recomputeCables();
}

function removeWaypoint(id, index) {
    const conn = findConnection(id);
    if (!conn || !conn.waypoints[index]) return;
    conn.waypoints.splice(index, 1);
    recomputeCables();
    renderCablePanel();
}

function resetAutoRouting() {
    const selected = findConnection(selectedCableId);
    const targets = selected?.waypoints?.length
        ? [selected]
        : cableConnections.filter((conn) => conn.waypoints?.length);
    let removed = 0;
    for (const conn of targets) {
        removed += conn.waypoints.length;
        conn.waypoints = [];
    }
    if (!removed) return;
    recomputeCables();
    renderCablePanel();
    showToast(t('cable.autoReset'));
}

/* ------------------------------------------------------------------ */
/*  Wall simulation                                                     */
/* ------------------------------------------------------------------ */

function findWallItem(id) {
    return wallItems.find((item) => item.id === id) ?? null;
}

function wallItemName(item) {
    const index = wallItems.findIndex((entry) => entry.id === item.id);
    return (item.name ?? '').trim() || t('wall.item', { n: index + 1 });
}

function syncWallLabels() {
    for (const item of wallItems) {
        item.label = wallItemName(item);
        preview.setWallItemLabel(item.id, item.label);
    }
}

function wallColor(item) {
    return WALL_COLORS[item.colorIndex % WALL_COLORS.length];
}

function makeWallItemFromState() {
    const params = normalizeParams(state);
    const result = buildBracket(params);
    if (wallBoardZBase === null) {
        wallBoardZBase = result.boardLattice.zBase;
        preview.setWallBoardZBase(wallBoardZBase);
    }
    const id = nextWallId++;
    const placement = findWallPlacement(wallItems, result.layout, wallBoardZBase);
    return {
        id,
        name: '',
        label: '',
        params,
        result,
        x: placement.x,
        z: placement.z,
        colorIndex: (id - 1) % WALL_COLORS.length,
    };
}

function updateWallModeChrome() {
    els.wallModeBtn.setAttribute('aria-pressed', String(wallMode));
    els.vpModeText.textContent = wallMode ? t('vp.wallModeCount', { count: wallItems.length }) : t('vp.live');
    els.vpHint.textContent = wallMode ? t('vp.hintWall') : t('vp.hint');
}

function scrollToWallCard() {
    const scroller = els.wallCard.closest('.panel-scroll');
    if (!scroller) return;
    const top = els.wallCard.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 10;
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function updateWallSelectionMeta() {
    const item = findWallItem(selectedWallId);
    if (!item) {
        els.wallSelection.hidden = true;
        return;
    }
    const left = item.x - item.params.width / 2;
    els.wallSelection.hidden = false;
    els.wallSelection.innerHTML = `${t('wall.snapped')} · ${t('wall.leftLabel')} <b>${fmt(left - BOARD.xMin, 0)}</b> mm · ${t('wall.shelfLabel')} <b>${fmt(item.z - BOARD.zMin, 0)}</b> mm`;
}

function renderWallPanel() {
    const has = wallItems.length > 0;
    els.wallHelp.textContent = has ? t('wall.helpItems') : t('wall.helpEmpty');
    els.addWallBtn.textContent = has ? t('wall.addAgain') : t('wall.add');
    els.wallList.hidden = !has;
    els.wallAlignRow.hidden = !has;
    els.alignLeftBtn.disabled = wallItems.length < 2;
    els.alignLevelBtn.disabled = wallItems.length < 2;
    els.clearWallBtn.hidden = !has;
    if (has) {
        const structure = wallItems.map((item) => item.id).join(',');
        if (els.wallList.dataset.structure !== structure) {
            els.wallList.innerHTML = wallItems.map((item, index) => `
                <div class="wall-item" data-wall-row="${item.id}">
                    <button type="button" class="wall-pick" data-wall-pick="${item.id}">
                        <span class="wall-dot"></span>
                        <span class="wall-item-body">
                            <strong class="wall-name-display"><span class="wall-name-text"></span><span class="wall-type-tag"></span></strong>
                            <small></small>
                        </span>
                    </button>
                    <button type="button" class="wall-rename" data-wall-rename="${item.id}" title="${t('wall.rename')}">
                        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.4 2.3 13.7 4.6 5.5 12.8 2.3 13.7 3.2 10.5Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                    </button>
                    <div class="wall-rename-box" data-wall-rename-box hidden>
                        <input type="text" class="wall-name-input" data-wall-name-input="${item.id}" maxlength="40" spellcheck="false" />
                        <button type="button" class="wall-name-ok" data-wall-name-save="${item.id}" title="${t('wall.renameSave')}" aria-label="${t('wall.renameSave')}">✓</button>
                        <button type="button" class="wall-name-cancel" data-wall-name-cancel="${item.id}" title="${t('wall.renameCancel')}" aria-label="${t('wall.renameCancel')}">×</button>
                    </div>
                    <button type="button" class="wall-gear" data-wall-gear="${item.id}" title="${t('advanced.editItem')}" aria-label="${t('advanced.editItem')}">
                        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="5.5" cy="4" r="1.6" fill="currentColor"/><circle cx="10.5" cy="8" r="1.6" fill="currentColor"/><circle cx="6.5" cy="12" r="1.6" fill="currentColor"/></svg>
                    </button>
                    <button type="button" class="wall-del" data-wall-del="${item.id}" title="${t('wall.remove')}">×</button>
                </div>`).join('');
            els.wallList.dataset.structure = structure;
        }
        wallItems.forEach((item, index) => {
            const row = els.wallList.querySelector(`[data-wall-row="${item.id}"]`);
            if (!row) return;
            const p = item.params;
            row.classList.toggle('is-selected', item.id === selectedWallId);
            row.querySelector('.wall-dot').style.background = wallColor(item);
            row.querySelector('.wall-name-text').textContent = wallItemName(item);
            row.querySelector('.wall-type-tag').textContent = typeName(p.type);
            row.querySelector('.wall-item-body small').textContent = `${fmt(p.width, 0)} × ${fmt(p.depth, 0)} × ${fmt(p.itemHeight, 0)} mm`;
            const renameBtn = row.querySelector('.wall-rename');
            renameBtn.dataset.wallRename = String(item.id);
            renameBtn.title = t('wall.rename');
            renameBtn.setAttribute('aria-label', t('wall.renameAria', { n: index + 1 }));
            const nameInput = row.querySelector('[data-wall-name-input]');
            nameInput.dataset.wallNameInput = String(item.id);
            nameInput.placeholder = t('wall.item', { n: index + 1 });
            nameInput.setAttribute('aria-label', t('wall.renameAria', { n: index + 1 }));
            const saveBtn = row.querySelector('[data-wall-name-save]');
            saveBtn.dataset.wallNameSave = String(item.id);
            const cancelBtn = row.querySelector('[data-wall-name-cancel]');
            cancelBtn.dataset.wallNameCancel = String(item.id);
            const del = row.querySelector('.wall-del');
            del.setAttribute('aria-label', t('wall.removeAria', { n: index + 1 }));
            del.title = t('wall.remove');
            del.dataset.wallDel = String(item.id);
            const gear = row.querySelector('.wall-gear');
            gear.title = t('advanced.editItem');
            gear.setAttribute('aria-label', t('advanced.editItem'));
            gear.dataset.wallGear = String(item.id);
        });
    } else {
        els.wallList.innerHTML = '';
        els.wallList.dataset.structure = '';
    }
    updateWallSelectionMeta();
    updateWallModeChrome();
    const selectedIndex = wallItems.findIndex((item) => item.id === selectedWallId);
    els.advancedTitle.textContent = wallMode && selectedIndex >= 0
        ? t('advanced.titleItem', { n: selectedIndex + 1 })
        : t('advanced.titleCurrent');
}

function closeWallRename(id) {
    const row = els.wallList.querySelector(`[data-wall-row="${id}"]`);
    if (!row) return;
    row.classList.remove('is-renaming');
    const box = row.querySelector('[data-wall-rename-box]');
    if (box) box.hidden = true;
}

function beginWallRename(id) {
    const item = findWallItem(id);
    if (!item) return;
    pickWallItem(id);
    const row = els.wallList.querySelector(`[data-wall-row="${id}"]`);
    if (!row) return;
    row.classList.add('is-renaming');
    const box = row.querySelector('[data-wall-rename-box]');
    const input = row.querySelector('[data-wall-name-input]');
    input.dataset.originalName = item.name ?? '';
    input.value = item.name || wallItemName(item);
    box.hidden = false;
    input.focus();
    input.select();
}

function commitWallRename(id, value, { close = true } = {}) {
    const item = findWallItem(id);
    if (!item) return;
    const clean = String(value ?? '').trim().slice(0, 40);
    if (clean !== (item.name ?? '')) {
        item.name = clean;
        syncWallLabels();
        renderWallPanel();
        renderCablePanel();
    }
    if (close) closeWallRename(id);
}

function cancelWallRename(id) {
    const row = els.wallList.querySelector(`[data-wall-row="${id}"]`);
    const input = row?.querySelector('[data-wall-name-input]');
    if (input && input.dataset.originalName != null) {
        commitWallRename(id, input.dataset.originalName, { close: false });
    }
    closeWallRename(id);
}

function selectWallItem(id) {
    const item = findWallItem(id);
    if (!item) return;
    if (selectedCableId != null) {
        selectedCableId = null;
        preview.setCableSelection(null);
    }
    selectedWallId = id;
    Object.assign(state, item.params);
    current = item.result;
    syncInputsFromState({ preserveActive: false });
    syncDynamicField();
    preview.setWallSelection(id);
    renderSummary(current);
    renderDownloads(current);
    renderWallPanel();
    recomputeCables();
    renderCablePanel();
}

function pickWallItem(id) {
    if (!findWallItem(id)) return;
    if (connectMode) cancelConnectMode();
    if (!wallMode) {
        wallMode = true;
        preview.setWallMode(true);
    }
    selectWallItem(id);
}

function enterWallWithExisting() {
    wallMode = true;
    preview.setWallMode(true);
    const id = findWallItem(selectedWallId) ? selectedWallId : wallItems[wallItems.length - 1].id;
    selectWallItem(id);
    recomputeCables();
    renderCablePanel();
}

function addCurrentItemToWall() {
    if (!ready) return;
    Object.assign(state, normalizeParams(state));
    const item = makeWallItemFromState();
    wallItems.push(item);
    syncWallLabels();
    selectedWallId = item.id;
    Object.assign(state, item.params);
    current = item.result;
    preview.upsertWallItem(item);
    preview.setWallSelection(item.id);
    if (!wallMode) {
        wallMode = true;
        preview.setWallMode(true);
    }
    syncInputsFromState({ preserveActive: false });
    syncDynamicField();
    renderSummary(current);
    renderDownloads(current);
    renderWallPanel();
    recomputeCables();
    renderCablePanel();
    els.wallList.scrollTop = els.wallList.scrollHeight;
    scrollToWallCard();
    showToast(wallItems.length === 1 ? t('wall.addedFirst') : t('wall.addedNth', { n: wallItems.length }));
}

function exitWallMode() {
    if (!wallMode) return;
    wallMode = false;
    connectMode = false;
    connectStartId = null;
    preview.setConnectMode(false);
    preview.setConnectStart(null);
    preview.setWallMode(false);
    if (current) {
        preview.update(current, { fit: true });
        renderSummary(current);
        renderDownloads(current);
    }
    updateWallModeChrome();
    renderWallPanel();
    recomputeCables();
    renderCablePanel();
}

function removeWallItem(id) {
    const index = wallItems.findIndex((item) => item.id === id);
    if (index < 0) return;
    wallItems.splice(index, 1);
    syncWallLabels();
    preview.removeWallItem(id);
    if (connectStartId === id) connectStartId = null;
    const removedConnections = cableConnections.filter((conn) => conn.a === id || conn.b === id);
    if (removedConnections.length) {
        cableConnections = cableConnections.filter((conn) => conn.a !== id && conn.b !== id);
        if (removedConnections.some((conn) => conn.id === selectedCableId)) {
            selectedCableId = null;
            preview.setCableSelection(null);
        }
    }
    if (wallItems.length === 0) {
        selectedWallId = null;
        wallBoardZBase = null;
        preview.setWallBoardZBase(null);
        if (wallMode) exitWallMode();
        else {
            updateWallModeChrome();
            renderWallPanel();
            recomputeCables();
            renderCablePanel();
        }
        return;
    }
    if (selectedWallId === id) {
        const next = wallItems[Math.min(index, wallItems.length - 1)];
        selectedWallId = next.id;
        if (wallMode) {
            selectWallItem(next.id);
        } else {
            preview.setWallSelection(next.id);
            renderWallPanel();
        }
    } else {
        preview.setWallSelection(selectedWallId);
        renderWallPanel();
    }
    if (wallItems.length < 2 && connectMode) cancelConnectMode();
    recomputeCables();
    renderCablePanel();
}

function clearWall() {
    wallItems = [];
    selectedWallId = null;
    wallBoardZBase = null;
    connectMode = false;
    connectStartId = null;
    cableConnections = [];
    selectedCableId = null;
    nextCableId = 1;
    preview.setConnectMode(false);
    preview.setConnectStart(null);
    preview.setCableSelection(null);
    preview.clearWallItems();
    preview.setWallBoardZBase(null);
    if (wallMode) {
        wallMode = false;
        preview.setWallMode(false);
        if (current) preview.update(current, { fit: true });
    }
    renderSummary(current);
    renderDownloads(current);
    renderWallPanel();
    recomputeCables();
    renderCablePanel();
    showToast(t('wall.cleared'));
}

function alignWall(mode) {
    if (wallItems.length < 2) {
        showToast(t('wall.needTwo'));
        return;
    }
    const anchorId = findWallItem(selectedWallId) ? selectedWallId : wallItems[0].id;
    const updates = alignWallItems(wallItems, mode, anchorId, wallBoardZBase);
    for (const update of updates) {
        const item = findWallItem(update.id);
        if (!item) continue;
        item.x = update.x;
        item.z = update.z;
        preview.moveWallItem(item.id, item.x, item.z);
    }
    renderWallPanel();
    recomputeCables();
    showToast(mode === 'left' ? t('wall.alignedLeft') : t('wall.alignedLevel'));
}

function toggleWallMode() {
    if (!ready) return;
    if (wallMode) {
        exitWallMode();
        return;
    }
    if (wallItems.length === 0) addCurrentItemToWall();
    else {
        enterWallWithExisting();
        scrollToWallCard();
    }
}

/* ------------------------------------------------------------------ */
/*  Build pipeline                                                     */
/* ------------------------------------------------------------------ */

function rebuild({ fit = false } = {}) {
    if (!ready) return;
    Object.assign(state, normalizeParams(state));
    const result = buildBracket(state);
    current = result;
    if (wallMode && findWallItem(selectedWallId)) {
        const item = findWallItem(selectedWallId);
        item.params = { ...state };
        item.result = result;
        if (wallBoardZBase === null) {
            wallBoardZBase = result.boardLattice.zBase;
            preview.setWallBoardZBase(wallBoardZBase);
        }
        let pos = snapWallMount(result.layout, item.x, item.z, wallBoardZBase);
        const others = wallItems.filter((it) => it.id !== item.id);
        if (wallItemOverlaps(others, result.layout, pos.x, pos.z, 8)) {
            pos = findWallPlacement(others, result.layout, wallBoardZBase);
        }
        item.x = pos.x;
        item.z = pos.z;
        preview.upsertWallItem(item);
        preview.setWallSelection(item.id);
        renderSummary(result);
        renderDownloads(result);
        syncDynamicField();
        renderWallPanel();
        recomputeCables();
    } else {
        preview.update(result, { fit });
        renderSummary(result);
        renderDownloads(result);
        syncDynamicField();
    }
}

function scheduleRebuild({ fit = false } = {}) {
    pendingFit = pendingFit || fit;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
        rafId = 0;
        const shouldFit = pendingFit;
        pendingFit = false;
        rebuild({ fit: shouldFit });
    });
}

/* ------------------------------------------------------------------ */
/*  Event wiring                                                       */
/* ------------------------------------------------------------------ */

function bindNumber(id, key, limits, { getKey = null, afterInput = null, afterBlur = null } = {}) {
    const el = $(id);
    const resolveKey = getKey || (() => key);
    el.addEventListener('input', () => {
        const raw = parseFloat(el.value);
        if (!Number.isFinite(raw)) return;
        state[resolveKey()] = clamp(raw, limits[0], limits[1]);
        afterInput?.();
        scheduleRebuild();
    });
    el.addEventListener('blur', () => {
        const k = resolveKey();
        const raw = parseFloat(el.value);
        const fallback = DEFAULT_PARAMS[k] ?? limits[0];
        state[k] = clamp(Number.isFinite(raw) ? raw : fallback, limits[0], limits[1]);
        el.value = fmt(state[k], k === 'slotTolerance' ? 2 : 1);
        afterBlur?.();
        rebuild();
    });
    el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') el.blur();
    });
}

function wireEvents() {
    els.typeList.addEventListener('click', (event) => {
        const card = event.target.closest('.type-card');
        if (!card || card.dataset.type === state.type) return;
        state.type = card.dataset.type;
        syncDynamicField();
        syncInputsFromState({ preserveActive: false });
        if (ready) rebuild({ fit: true });
    });

    bindNumber('width', 'width', PARAM_LIMITS.width, {
        afterInput: () => { if (ready) els.vpChip.textContent = itemDimsText(state); },
    });
    bindNumber('depth', 'depth', PARAM_LIMITS.depth, {
        afterInput: () => { if (ready) els.vpChip.textContent = itemDimsText(state); },
    });
    bindNumber('itemHeight', 'itemHeight', PARAM_LIMITS.itemHeight, {
        afterInput: () => { if (ready) els.vpChip.textContent = itemDimsText(state); },
    });
    bindNumber('plateThickness', 'plateThickness', PARAM_LIMITS.plateThickness);
    bindNumber('lipHeight', 'lipHeight', PARAM_LIMITS.lipHeight);
    bindNumber('slotTolerance', 'slotTolerance', PARAM_LIMITS.slotTolerance);
    bindNumber('boardThickness', 'boardThickness', PARAM_LIMITS.boardThickness);
    bindNumber('armWidth', null, [8, 60], {
        getKey: () => armKey(),
        afterInput: () => {
            const limits = state.type === 'hooks' ? PARAM_LIMITS.hookWidth : PARAM_LIMITS.plateWidth;
            const raw = parseFloat($('armWidth').value);
            if (Number.isFinite(raw)) state[armKey()] = clamp(raw, limits[0], limits[1]);
        },
        afterBlur: () => {
            const limits = state.type === 'hooks' ? PARAM_LIMITS.hookWidth : PARAM_LIMITS.plateWidth;
            state[armKey()] = clamp(state[armKey()], limits[0], limits[1]);
            $('armWidth').value = fmt(state[armKey()], 1);
        },
    });

    for (const preset of document.querySelectorAll('.preset')) {
        preset.addEventListener('click', () => {
            state.width = clamp(Number(preset.dataset.width), PARAM_LIMITS.width[0], PARAM_LIMITS.width[1]);
            state.depth = clamp(Number(preset.dataset.depth), PARAM_LIMITS.depth[0], PARAM_LIMITS.depth[1]);
            state.itemHeight = clamp(
                Number(preset.dataset.height) || DEFAULT_PARAMS.itemHeight,
                PARAM_LIMITS.itemHeight[0],
                PARAM_LIMITS.itemHeight[1],
            );
            syncInputsFromState({ preserveActive: false });
            rebuild({ fit: true });
        });
    }

    $('sideWalls').addEventListener('change', (event) => {
        state.sideWalls = event.target.checked;
        refreshTypeIcon();
        syncDynamicField();
        scheduleRebuild();
    });

    els.downloadBar.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-dl]');
        if (btn) handleDownload(btn.dataset.dl);
    });

    els.autoRotateBtn.addEventListener('click', () => {
        const next = els.autoRotateBtn.getAttribute('aria-pressed') !== 'true';
        els.autoRotateBtn.setAttribute('aria-pressed', String(next));
        preview.setAutoRotate(next);
    });
    els.resetViewBtn.addEventListener('click', () => preview.resetView());

    els.boardAlphaBtn.addEventListener('click', () => {
        const on = els.boardAlphaBtn.getAttribute('aria-pressed') !== 'true';
        els.boardAlphaBtn.setAttribute('aria-pressed', String(on));
        preview.setBoardTransparent(on);
        showToast(on ? t('toast.boardOn') : t('toast.boardOff'));
    });
    els.modelAlphaBtn.addEventListener('click', () => {
        const on = els.modelAlphaBtn.getAttribute('aria-pressed') !== 'true';
        els.modelAlphaBtn.setAttribute('aria-pressed', String(on));
        preview.setModelTransparent(on);
        showToast(on ? t('toast.modelOn') : t('toast.modelOff'));
    });

    els.wallModeBtn.addEventListener('click', toggleWallMode);
    els.addWallBtn.addEventListener('click', addCurrentItemToWall);
    els.wallList.addEventListener('click', (event) => {
        const renameBtn = event.target.closest('[data-wall-rename]');
        if (renameBtn) {
            beginWallRename(Number(renameBtn.dataset.wallRename));
            return;
        }
        const saveNameBtn = event.target.closest('[data-wall-name-save]');
        if (saveNameBtn) {
            const id = Number(saveNameBtn.dataset.wallNameSave);
            const input = els.wallList.querySelector(`[data-wall-name-input="${id}"]`);
            commitWallRename(id, input?.value ?? '');
            return;
        }
        const cancelNameBtn = event.target.closest('[data-wall-name-cancel]');
        if (cancelNameBtn) {
            cancelWallRename(Number(cancelNameBtn.dataset.wallNameCancel));
            return;
        }
        const gearBtn = event.target.closest('[data-wall-gear]');
        if (gearBtn) {
            pickWallItem(Number(gearBtn.dataset.wallGear));
            const details = $('advanced');
            details.open = true;
            const scroller = els.wallCard.closest('.panel-scroll');
            if (scroller) {
                const top = details.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 10;
                scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
            }
            return;
        }
        const removeBtn = event.target.closest('[data-wall-del]');
        if (removeBtn) {
            removeWallItem(Number(removeBtn.dataset.wallDel));
            return;
        }
        const pickBtn = event.target.closest('[data-wall-pick]');
        if (pickBtn) pickWallItem(Number(pickBtn.dataset.wallPick));
    });
    els.wallList.addEventListener('pointerdown', (event) => {
        if (event.target.closest('[data-wall-name-save], [data-wall-name-cancel]')) event.preventDefault();
    });
    els.wallList.addEventListener('input', (event) => {
        const input = event.target.closest('[data-wall-name-input]');
        if (input) commitWallRename(Number(input.dataset.wallNameInput), input.value, { close: false });
    });
    els.wallList.addEventListener('focusout', (event) => {
        const input = event.target.closest('[data-wall-name-input]');
        if (!input) return;
        const row = input.closest('.wall-item');
        if (!row || !row.classList.contains('is-renaming')) return;
        const id = Number(input.dataset.wallNameInput);
        const value = input.value;
        // Escape may blur the input before its keydown arrives; let cancel win first.
        setTimeout(() => {
            if (row.classList.contains('is-renaming')) commitWallRename(id, value);
        }, 0);
    });
    els.wallList.addEventListener('keydown', (event) => {
        const input = event.target.closest('[data-wall-name-input]');
        if (!input) return;
        const id = Number(input.dataset.wallNameInput);
        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            commitWallRename(id, input.value);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            cancelWallRename(id);
        }
    });
    els.alignLeftBtn.addEventListener('click', () => alignWall('left'));
    els.alignLevelBtn.addEventListener('click', () => alignWall('level'));
    els.clearWallBtn.addEventListener('click', clearWall);

    els.showCables.addEventListener('change', (event) => {
        showCables = event.target.checked;
        preview.setCableVisible(showCables);
        recomputeCables();
        renderCablePanel();
    });
    els.connectCableBtn.addEventListener('click', toggleConnectMode);
    els.clearCablesBtn.addEventListener('click', clearConnections);
    els.clipDownloadBar.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-clip-dl]');
        if (btn) handleClipDownload(btn.dataset.clipDl);
    });
    els.cableList.addEventListener('click', (event) => {
        const delBtn = event.target.closest('[data-cable-del]');
        if (delBtn) {
            deleteConnection(Number(delBtn.dataset.cableDel));
            return;
        }
        const pickBtn = event.target.closest('[data-cable-pick]');
        if (pickBtn) setSelectedCable(Number(pickBtn.dataset.cablePick), { toggle: true });
    });
    window.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        const active = document.activeElement;
        if (active && active.matches?.('[data-wall-name-input]')) {
            // Escape can blur the input before a bubbling handler runs, so cancel in capture phase.
            event.preventDefault();
            event.stopPropagation();
            cancelWallRename(Number(active.dataset.wallNameInput));
            return;
        }
        if (connectMode) cancelConnectMode();
        else if (selectedCableId != null) setSelectedCable(null);
    }, true);

    preview.setWallHandlers({
        onSelect: (id) => {
            if (!wallMode) return;
            if (selectedWallId !== id) selectWallItem(id);
        },
        onMove: (id, x, z) => {
            const item = findWallItem(id);
            if (!item) return;
            item.x = x;
            item.z = z;
            updateWallSelectionMeta();
        },
        onMoveEnd: (id, x, z) => {
            const item = findWallItem(id);
            if (!item) return;
            item.x = x;
            item.z = z;
            renderWallPanel();
            recomputeCables();
        },
    });
    preview.setCableHandlers({
        onSelectCable: (id) => {
            if (!findConnection(id)) return;
            if (selectedCableId !== id) {
                selectedCableId = id;
                preview.setCableSelection(id);
                recomputeCables();
                renderCablePanel();
            }
        },
        onCableDown: (id, x, z) => handleCableDown(id, x, z),
        onConnectItem: (id) => handleConnectItem(id),
        onBoardClick: (x, z) => handleCableBoardClick(x, z),
        onWaypointMove: (id, index, x, z) => handleWaypointMove(id, index, x, z),
        onWaypointEnd: () => renderCablePanel(),
        onWaypointRemove: (id, index) => removeWaypoint(id, index),
    });
    els.resetRoutingBtn.addEventListener('click', resetAutoRouting);

    els.langToggle.addEventListener('click', () => {
        setLanguage(getLanguage() === 'zh' ? 'en' : 'zh');
        applyLanguage();
    });
}

function applyLanguage() {
    translateDocument();
    renderTypeCards();
    syncDynamicField();
    if (current) {
        renderSummary(current);
        renderDownloads(current);
    } else {
        els.vpChip.textContent = itemDimsText(state);
    }
    syncWallLabels();
    renderWallPanel();
    renderClipDownloads();
    renderCablePanel();
    if (loadError) {
        els.loading.querySelector('p').textContent = t('loading.error', { message: loadError });
    }
}

/* ------------------------------------------------------------------ */
/*  Boot                                                               */
/* ------------------------------------------------------------------ */

async function boot() {
    syncInputsFromState({ preserveActive: false });
    wireEvents();
    applyLanguage();
    try {
        const module = await Module({ locateFile: () => wasmUrl });
        initKernel(module);
        ready = true;
        els.loading.classList.add('is-hidden');
        refreshClipPreview();
        rebuild({ fit: true });
        window.__skadis = {
            get state() { return { ...state }; },
            get result() { return current; },
            get wall() {
                return {
                    mode: wallMode,
                    selectedId: selectedWallId,
                    items: wallItems.map((item) => ({
                        id: item.id,
                        name: item.name,
                        label: item.label,
                        x: item.x,
                        z: item.z,
                        params: { ...item.params },
                    })),
                };
            },
            get cable() {
                return {
                    show: showCables,
                    selectedId: selectedCableId,
                    connectMode,
                    connectStartId,
                    connections: cableConnections.map((c) => ({
                        ...c,
                        waypoints: c.waypoints.map((w) => ({ ...w })),
                    })),
                    route: cableRoute,
                };
            },
            rebuild,
            preview,
            wallActions: {
                toggle: toggleWallMode,
                add: addCurrentItemToWall,
                alignLeft: () => alignWall('left'),
                alignLevel: () => alignWall('level'),
                clear: clearWall,
                select: pickWallItem,
                remove: removeWallItem,
                rename: (id, name) => commitWallRename(id, name),
            },
            cableActions: {
                connect: toggleConnectMode,
                select: (id) => setSelectedCable(id),
                add: (a, b) => {
                    if (!findWallItem(a) || !findWallItem(b) || a === b) return;
                    cableConnections.push({
                        id: nextCableId,
                        a,
                        b,
                        colorIndex: (nextCableId - 1) % CABLE_COLORS.length,
                        waypoints: [],
                    });
                    nextCableId++;
                    selectedCableId = cableConnections[cableConnections.length - 1].id;
                    preview.setCableSelection(selectedCableId);
                    recomputeCables();
                    renderCablePanel();
                },
                remove: deleteConnection,
                clear: clearConnections,
                addWaypoint: handleCableBoardClick,
                removeWaypoint,
                resetRouting: resetAutoRouting,
                cancelConnect: cancelConnectMode,
            },
        };
    } catch (error) {
        console.error(error);
        loadError = error?.message ?? String(error);
        els.loading.querySelector('p').textContent = t('loading.error', { message: loadError });
        const spinner = els.loading.querySelector('.spinner');
        if (spinner) spinner.style.display = 'none';
    }
}

void boot();
