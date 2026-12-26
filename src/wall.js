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
export function findWallPlacement(existing, newLayout) {
    const e = itemExtents(newLayout);
    if (!existing.length) return clampWallPosition(newLayout, 0, 0);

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
    const range = wallPositionRange(newLayout);
    const candidates = [];
    const reversed = [...existing].reverse();
    for (const it of reversed) {
        const ie = itemExtents(it.result.layout);
        candidates.push({ x: it.x + ie.halfWidth + gap + e.halfWidth, z: it.z });
        candidates.push({ x: it.x - ie.halfWidth - gap - e.halfWidth, z: it.z });
    }
    for (const it of reversed) {
        const ie = itemExtents(it.result.layout);
        candidates.push({ x: it.x, z: it.z + ie.bottom - gap - e.top });
        candidates.push({ x: it.x, z: it.z + ie.top + gap - e.bottom });
    }
    // fallback grid near shelf level first, then the rest of the board
    for (let z = 0; z <= range.maxZ; z += 20) {
        for (let x = range.minX; x <= range.maxX; x += 20) candidates.push({ x, z });
    }
    for (let z = -20; z >= range.minZ; z -= 20) {
        for (let x = range.minX; x <= range.maxX; x += 20) candidates.push({ x, z });
    }
    for (const c of candidates) {
        if (c.x < range.minX - 1e-6 || c.x > range.maxX + 1e-6) continue;
        if (c.z < range.minZ - 1e-6 || c.z > range.maxZ + 1e-6) continue;
        const rounded = { x: Math.round(c.x), z: Math.round(c.z) };
        if (isFree(rounded.x, rounded.z)) {
            return clampWallPosition(newLayout, rounded.x, rounded.z);
        }
    }
    return clampWallPosition(newLayout, 0, 0);
}

/**
 * Align all items to the selected reference item (or the first item if none selected).
 * mode = 'left'  -> all left edges share the reference item's left edge
 * mode = 'level' -> all shelf tops (bottom edges) share the reference item's height
 */
export function alignWallItems(items, mode, anchorId) {
    if (items.length < 2) return [];
    const anchor = items.find((it) => it.id === anchorId) ?? items[0];
    if (mode === 'left') {
        const entries = items.map((it) => ({ it, e: itemExtents(it.result.layout) }));
        const maxHalf = Math.max(...entries.map((entry) => entry.e.halfWidth));
        const anchorHalf = itemExtents(anchor.result.layout).halfWidth;
        const minLeft = BOARD.xMin + WALL_MARGIN;
        const maxLeft = Math.max(minLeft, BOARD.xMax - WALL_MARGIN - 2 * maxHalf);
        const targetLeft = clamp(anchor.x - anchorHalf, minLeft, maxLeft);
        return entries.map(({ it, e }) => ({ id: it.id, x: Math.round(targetLeft + e.halfWidth), z: it.z }));
    }
    if (mode === 'level') {
        const entries = items.map((it) => ({ it, e: itemExtents(it.result.layout) }));
        const maxTop = Math.max(...entries.map((entry) => entry.e.top));
        const minBottom = Math.min(...entries.map((entry) => entry.e.bottom));
        const minZ = BOARD.zMin + WALL_MARGIN - minBottom;
        const maxZ = Math.max(minZ, BOARD.zMax - WALL_MARGIN - maxTop);
        const targetZ = clamp(anchor.z, minZ, maxZ);
        return entries.map(({ it }) => ({ id: it.id, x: it.x, z: Math.round(targetZ) }));
    }
    return [];
}
