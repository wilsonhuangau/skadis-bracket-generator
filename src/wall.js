// Wall-simulation helpers: pure math shared by the UI, preview and verify script.
// Design frame: x right along the board, z up, y out from the board front.

export const BOARD = Object.freeze({
    xMin: -380,
    xMax: 380,
    zMin: -360,
    zMax: 440,
    width: 760,
    height: 800,
    thickness: 5,
});

export const WALL_MARGIN = 10;
export const WALL_GAP = 24;

// Item ghost colors for wall simulation (first one matches the single-item amber).
export const WALL_COLORS = Object.freeze([
    '#f2a14a',
    '#3ea7a0',
    '#8b7fd6',
    '#5fa55a',
    '#d96f8e',
    '#4d9bc9',
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const mod = (value, m) => ((value % m) + m) % m;

/** Parity (0/1) of the bracket's local hook columns in 20 mm lattice units. */
export function hookColumnParity(layout) {
    const column = layout.columns?.[0] ?? 0;
    return mod(Math.round(column / 20), 2);
}

/** Required slot-row residue (mod 40) for placing hook column index m on a board with zBase. */
export function mountZResidue(layout, m, boardZBase) {
    const actualParity = mod(m + hookColumnParity(layout), 2);
    return mod(boardZBase - 13 + 20 * actualParity, 40);
}

/** True when (x, z) puts every hook of this layout on a pegboard slot centre row/column. */
export function isValidWallMount(layout, x, z, boardZBase) {
    const m = x / 20;
    if (Math.abs(m - Math.round(m)) > 1e-6) return false;
    return Math.abs(mod(z, 40) - mountZResidue(layout, Math.round(m), boardZBase)) < 1e-6;
}

/** Horizontal half-extent of a wall item, including its generated bracket footprint. */
export function itemHalfWidth(layout) {
    const p = layout.params;
    if (p.type === 'full') return Math.max(p.width, layout.shelfWidth) / 2;
    return p.width / 2 + layout.constants.cs + layout.constants.ribT;
}

/** Vertical extent relative to the shelf top (z = 0): bottom is below the shelf, top is item height. */
export function itemExtents(layout) {
    return {
        halfWidth: itemHalfWidth(layout),
        bottom: Math.min(0, layout.constants.backBottom),
        top: layout.params.itemHeight,
    };
}

/** Allowed shelf-top position range for an item so it stays inside the visible board. */
export function wallPositionRange(layout) {
    const e = itemExtents(layout);
    return {
        minX: BOARD.xMin + WALL_MARGIN + e.halfWidth,
        maxX: BOARD.xMax - WALL_MARGIN - e.halfWidth,
        minZ: BOARD.zMin + WALL_MARGIN - e.bottom,
        maxZ: BOARD.zMax - WALL_MARGIN - e.top,
    };
}

/** Keep a wall item inside the board, snapped to whole millimetres. */
export function clampWallPosition(layout, x, z) {
    const r = wallPositionRange(layout);
    if (r.minX > r.maxX) {
        x = (BOARD.xMin + BOARD.xMax) / 2;
    } else {
        x = clamp(Math.round(x), Math.ceil(r.minX), Math.floor(r.maxX));
    }
    if (r.minZ > r.maxZ) {
        z = (BOARD.zMin + BOARD.zMax) / 2;
    } else {
        z = clamp(Math.round(z), Math.ceil(r.minZ), Math.floor(r.maxZ));
    }
    return { x, z };
}

/**
 * Snap a desired item position to the nearest pegboard mount where every hook
 * enters a real slot (x on 20 mm columns, z on the parity-matched 40 mm row phase).
 */
export function snapWallMount(layout, x, z, boardZBase) {
    const r = wallPositionRange(layout);
    const mMin = Math.ceil(r.minX / 20 - 1e-9);
    const mMax = Math.floor(r.maxX / 20 + 1e-9);
    let best = null;
    let bestDist = Infinity;
    for (let m = mMin; m <= mMax; m++) {
        const sx = 20 * m;
        const residue = mountZResidue(layout, m, boardZBase);
        const kMin = Math.ceil((r.minZ - residue) / 40 - 1e-9);
        const kMax = Math.floor((r.maxZ - residue) / 40 + 1e-9);
        if (kMin > kMax) continue;
        const k = clamp(Math.round((z - residue) / 40), kMin, kMax);
        const sz = residue + 40 * k;
        const dist = (sx - x) ** 2 + (sz - z) ** 2;
        if (dist < bestDist) {
            bestDist = dist;
            best = { x: sx, z: sz };
        }
    }
    return best ?? clampWallPosition(layout, x, z);
}

/**
 * Prefer keeping the requested z (used by alignment) and move only horizontally
 * to the nearest snap-valid column that shares that row phase; fall back to full snap.
 */
export function snapWallMountAtZ(layout, x, z, boardZBase) {
    const r = wallPositionRange(layout);
    if (z < r.minZ - 1e-6 || z > r.maxZ + 1e-6) return snapWallMount(layout, x, z, boardZBase);
    const residue = mod(z, 40);
    const mMin = Math.ceil(r.minX / 20 - 1e-9);
    const mMax = Math.floor(r.maxX / 20 + 1e-9);
    let bestX = null;
    let bestDist = Infinity;
    for (let m = mMin; m <= mMax; m++) {
        if (Math.abs(mountZResidue(layout, m, boardZBase) - residue) > 1e-6) continue;
        const sx = 20 * m;
        const dist = Math.abs(sx - x);
        if (dist < bestDist) {
            bestDist = dist;
            bestX = sx;
        }
    }
    if (bestX !== null) return { x: bestX, z };
    return snapWallMount(layout, x, z, boardZBase);
}

function itemRect(item, pad = 0) {
    const e = itemExtents(item.result.layout);
    return {
        left: item.x - e.halfWidth - pad,
        right: item.x + e.halfWidth + pad,
        bottom: item.z + e.bottom - pad,
        top: item.z + e.top + pad,
    };
}

function rectsOverlap(a, b) {
    return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
}

/** True when an item at (x, z) would overlap any existing wall item. */
export function wallItemOverlaps(existing, layout, x, z, pad = 0) {
    const e = itemExtents(layout);
    const r = {
        left: x - e.halfWidth - pad,
        right: x + e.halfWidth + pad,
        bottom: z + e.bottom - pad,
        top: z + e.top + pad,
    };
    return existing.some((it) => rectsOverlap(r, itemRect(it, 0)));
}

/**
 * Pick a free spot for a new wall item, preferring to sit next to existing items
 * on the same shelf height, then wrapping to rows, then scanning the whole board.
 */
export function findWallPlacement(existing, newLayout, boardZBase) {
    const e = itemExtents(newLayout);
    if (!existing.length) return snapWallMount(newLayout, 0, 0, boardZBase);

    const gap = WALL_GAP;
    const existingRects = existing.map((it) => itemRect(it, gap / 2));
    const isFree = (x, z) => {
        const r = {
            left: x - e.halfWidth - gap / 2,
            right: x + e.halfWidth + gap / 2,
            bottom: z + e.bottom - gap / 2,
            top: z + e.top + gap / 2,
        };
        return !existingRects.some((o) => rectsOverlap(r, o));
    };
    const tryMount = (tx, tz) => {
        const s = snapWallMount(newLayout, tx, tz, boardZBase);
        return isFree(s.x, s.z) ? s : null;
    };
    const reversed = [...existing].reverse();
    for (const it of reversed) {
        const ie = itemExtents(it.result.layout);
        const right = tryMount(it.x + ie.halfWidth + gap + e.halfWidth, it.z);
        if (right) return right;
        const left = tryMount(it.x - ie.halfWidth - gap - e.halfWidth, it.z);
        if (left) return left;
    }
    for (const it of reversed) {
        const ie = itemExtents(it.result.layout);
        const below = tryMount(it.x, it.z + ie.bottom - gap - e.top);
        if (below) return below;
        const above = tryMount(it.x, it.z + ie.top + gap - e.bottom);
        if (above) return above;
    }
    // Fallback: all snap-valid mounts, preferring the one closest to existing items.
    const range = wallPositionRange(newLayout);
    const mMin = Math.ceil(range.minX / 20 - 1e-9);
    const mMax = Math.floor(range.maxX / 20 + 1e-9);
    const cx = existing.reduce((sum, it) => sum + it.x, 0) / existing.length;
    const cz = existing.reduce((sum, it) => sum + it.z, 0) / existing.length;
    let best = null;
    let bestCost = Infinity;
    for (let m = mMin; m <= mMax; m++) {
        const sx = 20 * m;
        const residue = mountZResidue(newLayout, m, boardZBase);
        const kMin = Math.ceil((range.minZ - residue) / 40 - 1e-9);
        const kMax = Math.floor((range.maxZ - residue) / 40 + 1e-9);
        for (let k = kMin; k <= kMax; k++) {
            const sz = residue + 40 * k;
            if (!isFree(sx, sz)) continue;
            const cost = (sx - cx) ** 2 + (sz - cz) ** 2;
            if (cost < bestCost) {
                bestCost = cost;
                best = { x: sx, z: sz };
            }
        }
    }
    return best ?? snapWallMount(newLayout, 0, 0, boardZBase);
}

/**
 * Align all items to the selected reference item (or the first item if none selected).
 * mode = 'left'  -> all left edges share the reference item's left edge
 * mode = 'level' -> all shelf tops (bottom edges) share the reference item's height
 */
export function alignWallItems(items, mode, anchorId, boardZBase) {
    if (items.length < 2) return [];
    const anchor = items.find((it) => it.id === anchorId) ?? items[0];
    if (mode === 'left') {
        const anchorHalf = anchor.result.layout.params.width / 2;
        const targetLeft = anchor.x - anchorHalf;
        return items.map((it) => {
            const half = it.result.layout.params.width / 2;
            // Snap onto the nearest column that keeps the item's current row phase.
            const snapped = snapWallMountAtZ(it.result.layout, targetLeft + half, it.z, boardZBase);
            return { id: it.id, x: snapped.x, z: snapped.z };
        });
    }
    if (mode === 'level') {
        const targetZ = anchor.z;
        return items.map((it) => {
            // Keep each item's x as close as possible while matching the anchor row phase.
            const snapped = snapWallMountAtZ(it.result.layout, it.x, targetZ, boardZBase);
            return { id: it.id, x: snapped.x, z: snapped.z };
        });
    }
    return [];
}
