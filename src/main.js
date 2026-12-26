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

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const fmt = (n, digits = 1) => String(Math.round(n * 10 ** digits) / 10 ** digits);

const state = { ...DEFAULT_PARAMS };
let ready = false;
let current = null;
let rafId = 0;
let pendingFit = false;
let toastTimer = 0;

const els = {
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
    sideWallsLabel: $('sideWallsLabel'),
    sideWallsToggle: $('sideWallsToggle'),
};

const preview = createPreview($('viewport'));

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
                    <span class="type-title">${type.name}</span>
                    <span class="type-tag">${type.tag}</span>
                </span>
                <span class="type-desc">${type.desc}</span>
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
    set('plateThickness', fmt(state.plateThickness, 1));
    set('lipHeight', fmt(state.lipHeight, 1));
    set('slotTolerance', fmt(state.slotTolerance, 2));
    set('boardThickness', fmt(state.boardThickness, 1));
    if (state.type !== 'full') set('armWidth', fmt(state[armKey()], 1));
    $('sideWalls').checked = state.sideWalls;
    $('supports').checked = state.supports;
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
        els.armWidthLabel.textContent = state.type === 'hooks' ? '挂钩托臂宽' : '单侧托板宽';
    }
    els.sideWallsLabel.textContent = isFull ? '左右侧挡边' : '外侧加强挡边';
    els.sideWallsLabel.closest('.toggle-text').querySelector('small').textContent = state.type === 'hooks'
        ? '极简模式不使用左右挡板'
        : (isFull ? '后高前低，兼顾侧向限位与加强' : '后高前低，兼作侧向限位与加强筋');
    const type = TYPES.find((t) => t.id === state.type);
    els.vpTypeLabel.textContent = type?.name ?? '';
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
    const type = TYPES.find((t) => t.id === p.type);
    const s = layout.stats;
    const area = s.supportArea / 100;
    const areaText = area >= 100 ? fmt(area, 0) : fmt(area, 1);
    const spanText = s.columnSpan > 0 ? `${fmt(s.columnSpan, 1)}<small>mm</small>` : `单列`;
    const dimsText = `${fmt(s.printWidth, 1)} × ${fmt(s.printDepth, 1)} × ${fmt(s.printHeight, 1)} mm`;
    let extra = '';
    if (p.type === 'full') {
        extra = `<span>托架总宽 <b>${fmt(layout.shelfWidth, 1)} mm</b></span><span>挂钩 <b>${s.columns} 列 × 2 个</b>（40 mm 竖向间距）</span>`;
    } else {
        const pairNote = s.printOrientation === 'side'
            ? `两件排版约 <b>${fmt(s.printWidth, 1)} × ${fmt(s.printDepth * 2 + 6, 1)} mm</b>`
            : `两件排版宽约 <b>${fmt(s.partWidth * 2 + 6, 1)} mm</b>`;
        extra = `<span>单侧支撑宽 <b>${fmt(s.supportWidth, 1)} mm</b></span><span>${pairNote}</span>`;
    }
    const warnings = layout.warnings.length
        ? `<ul class="warn-list">${layout.warnings.map((w) => `<li class="warn-item">${w}</li>`).join('')}</ul>`
        : '';
    const sideNote = p.type === 'hooks'
        ? '极简 STL 已侧放（托臂宽度方向朝上，侧躺 T 与托板下方居中三角加强筋平放打印）；'
        : 'STL 已按直立方向摆好，可直接切片；';
    const supportTarget = p.type === 'hooks' ? '挂钩卡舌与中央三角加强筋' : '挂钩后侧';
    const settings = '建议 0.2 mm 层高、4 圈外墙、25% 填充，PETG 或 PLA+。';
    const printTip = p.supports
        ? `${sideNote}${settings}内置可掰断支撑已包含在 STL 中，会托住${supportTarget}；打印后沿 0.2 mm 间隙掰掉即可，切片时无需再开支撑。`
        : `${sideNote}${settings}已关闭内置支撑：请在切片软件中为${supportTarget}添加支撑。`;
    els.summary.innerHTML = `
        <div class="summary-head">
            <h3>生成结果</h3>
            <span class="summary-type">${type.name}</span>
        </div>
        <div class="stat-grid">
            <div class="stat">
                <div class="stat-label">打印件数</div>
                <div class="stat-value">${s.pieceCount}<small>件</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">支撑接触面积</div>
                <div class="stat-value">${areaText}<small>cm²</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">挂钩数量</div>
                <div class="stat-value">${s.hooks}<small>个</small></div>
            </div>
            <div class="stat">
                <div class="stat-label">左右挂钩跨距</div>
                <div class="stat-value">${spanText}</div>
            </div>
        </div>
        <div class="summary-line">
            <span>打印件最大尺寸 <b>${dimsText}</b></span>
            ${extra}
        </div>
        ${warnings}
        <p class="tips"><strong>打印提示：</strong>${printTip}</p>
    `;
    els.vpChip.textContent = `${fmt(p.width, 1)} × ${fmt(p.depth, 1)} mm`;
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
        els.downloadBar.innerHTML = `
            <button type="button" class="btn-primary" data-dl="full">
                <span class="btn-icon">${downloadIcon()}</span>
                <span class="btn-copy">
                    <strong>下载全支撑托架 STL</strong>
                    <small>1 件 · ${fmt(s.printWidth, 1)} × ${fmt(s.printDepth, 1)} × ${fmt(s.printHeight, 1)} mm · ${p.type === 'hooks' ? '侧放可打印' : '直立可打印'}</small>
                </span>
                ${arrowIcon()}
            </button>
        `;
    } else {
        els.downloadBar.innerHTML = `
            <button type="button" class="btn-primary" data-dl="pair">
                <span class="btn-icon">${downloadIcon()}</span>
                <span class="btn-copy">
                    <strong>下载两件排版 STL</strong>
                    <small>左支架 + 右支架 · ${p.type === 'hooks' ? '侧放同床一次打印' : '同一热床一次打印'}</small>
                </span>
                ${arrowIcon()}
            </button>
            <div class="mini-row">
                <button type="button" class="btn-mini" data-dl="left">${miniIcon()}左支架 STL</button>
                <button type="button" class="btn-mini" data-dl="right">${miniIcon()}右支架 STL</button>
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
    showToast(`已生成 ${filename} · ${Math.max(1, Math.round(bytes.length / 1024))} KB`);
}

function handleDownload(mode) {
    if (!current) return;
    const p = current.layout.params;
    const includeSupports = p.supports;
    const size = `${Math.round(p.width)}x${Math.round(p.depth)}`;
    let mesh;
    let filename;
    if (mode === 'full') {
        const part = current.parts[0];
        mesh = exportPartMesh(part, includeSupports);
        filename = `skadis-full-shelf-${size}.stl`;
    } else if (mode === 'pair') {
        const left = current.parts.find((part) => part.key === 'left');
        const right = current.parts.find((part) => part.key === 'right');
        mesh = exportTwoUpMesh(left, right, 6, includeSupports);
        filename = `skadis-bracket-pair-${size}.stl`;
    } else {
        const part = current.parts.find((item) => item.key === mode);
        if (!part) return;
        mesh = exportPartMesh(part, includeSupports);
        filename = filenameFor(part, p);
    }
    const stl = meshToBinarySTL(mesh, 'SKADIS pegboard bracket generator');
    triggerDownload(stl, filename);
}

/* ------------------------------------------------------------------ */
/*  Build pipeline                                                     */
/* ------------------------------------------------------------------ */

function rebuild({ fit = false } = {}) {
    if (!ready) return;
    Object.assign(state, normalizeParams(state));
    const result = buildBracket(state);
    current = result;
    preview.update(result, { fit });
    renderSummary(result);
    renderDownloads(result);
    syncDynamicField();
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
        afterInput: () => { if (ready) els.vpChip.textContent = `${fmt(state.width, 1)} × ${fmt(state.depth, 1)} mm`; },
    });
    bindNumber('depth', 'depth', PARAM_LIMITS.depth, {
        afterInput: () => { if (ready) els.vpChip.textContent = `${fmt(state.width, 1)} × ${fmt(state.depth, 1)} mm`; },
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
    $('supports').addEventListener('change', (event) => {
        state.supports = event.target.checked;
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
        showToast(on ? '洞洞板已半透明：钩舌落在槽底是正常挂稳位置' : '洞洞板已恢复不透明');
    });
    els.modelAlphaBtn.addEventListener('click', () => {
        const on = els.modelAlphaBtn.getAttribute('aria-pressed') !== 'true';
        els.modelAlphaBtn.setAttribute('aria-pressed', String(on));
        preview.setModelTransparent(on);
        showToast(on ? '模型已半透明' : '模型已恢复不透明');
    });
}

/* ------------------------------------------------------------------ */
/*  Boot                                                               */
/* ------------------------------------------------------------------ */

async function boot() {
    renderTypeCards();
    syncInputsFromState({ preserveActive: false });
    syncDynamicField();
    wireEvents();
    try {
        const module = await Module({ locateFile: () => wasmUrl });
        initKernel(module);
        ready = true;
        els.loading.classList.add('is-hidden');
        rebuild({ fit: true });
        window.__skadis = {
            get state() { return { ...state }; },
            get result() { return current; },
            rebuild,
            preview,
        };
    } catch (error) {
        console.error(error);
        els.loading.querySelector('p').textContent = `几何内核加载失败：${error?.message ?? error}`;
        const spinner = els.loading.querySelector('.spinner');
        if (spinner) spinner.style.display = 'none';
    }
}

void boot();
