// SKÅDIS two-hole cable clips and orthogonal cable routing simulation.
// Design frame: x right along board, y out from board front, z up.

import { build, centerOnBed, kernel, toMesh } from './geometry/kernel.js';
import { SKADIS, roundedBox, sharpBox } from './geometry/bracket.js';
import { BOARD, WALL_MARGIN } from './wall.js';

export const CABLE_COLORS = Object.freeze([
    '#e55345', '#f08a24', '#e8c229', '#4aa85c', '#2fa8c8', '#2f6fd0',
    '#8c62d6', '#d95b9a', '#9a6b45', '#7ac943', '#1e9e8b', '#c94fc0',
]);

export const CABLE_CLIP_TYPES = Object.freeze(['horizontal', 'vertical']);

export const DEFAULT_CLIP = Object.freeze({
    type: 'horizontal',
    channels: 2,
    cableDiameter: 4.5,
    boardThickness: 5.0,
    slotTolerance: 0.2,
});

export const CLIP_LIMITS = Object.freeze({
    channels: [1, 4],
    cableDiameter: [2.5, 8],
    boardThickness: [3, 9],
    slotTolerance: [0.05, 0.6],
});

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const mod = (v, m) => ((v % m) + m) % m;

export function normalizeClip(input = {}) {
    const p = { ...DEFAULT_CLIP, ...input };
    if (!CABLE_CLIP_TYPES.includes(p.type)) p.type = 'horizontal';
    for (const [key, [min, max]] of Object.entries(CLIP_LIMITS)) {
        const n = Number(p[key]);
        p[key] = clamp(Number.isFinite(n) ? n : DEFAULT_CLIP[key], min, max);
    }
    return p;
}

/** Two adjacent slot centres (global design frame) used by a clip variant. */
export function clipSlotCenters(type) {
    return type === 'vertical' ? [[0, 0], [0, 40]] : [[0, 0], [20, 20]];
}

function addClipHook(solids, x, slotZ, halfTab, boardT, yLipFront, yLipBack) {
    const tabHalf = SKADIS.tabHeight / 2;
    // Tab bottom rests on the slot bottom: slot centre - 7.5 + 2.5 = slot centre - 5.
    const tabZ = slotZ - 5;
    solids.push(sharpBox(
        x - halfTab, yLipFront - 0.5, tabZ - tabHalf,
        x + halfTab, 0.5, tabZ + tabHalf,
    ));
    solids.push(sharpBox(
        x - halfTab, yLipBack, tabZ - tabHalf - SKADIS.lipDrop,
        x + halfTab, yLipFront, tabZ + tabHalf,
    ));
}

/** Build a printable cable clip snapping into two adjacent SKÅDIS slots. */
export function buildCableClip(input) {
    const p = normalizeClip(input);
    const { Manifold } = kernel();
    const halfTab = (SKADIS.slotWidth - 2 * p.slotTolerance) / 2;
    const tb = 5;
    const yLipFront = -(p.boardThickness + SKADIS.boardGap);
    const yLipBack = yLipFront - SKADIS.lipThickness;
    const wall = 2.0;
    const inner = p.cableDiameter + 0.4;
    const outer = inner + 2 * wall;
    const loopLen = 18;
    const pitch = outer + 1.5;
    const solids = [];

    for (const [hx, hz] of clipSlotCenters(p.type)) {
        addClipHook(solids, hx, hz, halfTab, p.boardThickness, yLipFront, yLipBack);
    }

    const innerRadius = Math.max(0.2, Math.min(wall * 0.85, inner / 2 - 0.1));
    const outerRadius = Math.min(2.0, wall * 0.9);
    if (p.type === 'horizontal') {
        const n = p.channels;
        const loopZ0 = 8;
        const lastZ = loopZ0 + (n - 1) * pitch;
        const plateZ1 = Math.max(26, lastZ + outer / 2 + 3);
        solids.push(roundedBox(-5, 0, -6, 25, tb, plateZ1, 1.6));
        for (let k = 0; k < n; k++) {
            const cz = loopZ0 + k * pitch;
            const outerLoop = roundedBox(
                3, tb - 0.5, cz - outer / 2,
                3 + loopLen, tb - 0.5 + outer, cz + outer / 2,
                outerRadius,
            );
            const innerTunnel = roundedBox(
                2, tb - 0.5 + wall, cz - inner / 2,
                4 + loopLen, tb - 0.5 + outer - wall, cz + inner / 2,
                innerRadius,
            );
            solids.push(outerLoop.subtract(innerTunnel));
        }
    } else {
        const n = p.channels;
        const plateX = Math.max(6, ((n - 1) * pitch) / 2 + outer / 2 + 3);
        solids.push(roundedBox(-plateX, 0, -6, plateX, tb, 46, 1.6));
        for (let k = 0; k < n; k++) {
            const cx = (k - (n - 1) / 2) * pitch;
            const outerLoop = roundedBox(
                cx - outer / 2, tb - 0.5, 11,
                cx + outer / 2, tb - 0.5 + outer, 11 + loopLen,
                outerRadius,
            );
            const innerTunnel = roundedBox(
                cx - inner / 2, tb - 0.5 + wall, 10,
                cx + inner / 2, tb - 0.5 + outer - wall, 12 + loopLen,
                innerRadius,
            );
            solids.push(outerLoop.subtract(innerTunnel));
        }
    }
    return build(() => ({ params: p, mesh: toMesh(Manifold.union(solids)) }));
}

export function exportCableClipMesh(clip) {
    return centerOnBed(clip.mesh);
}

/* ------------------------------------------------------------------ */
/*  Orthogonal routing on the SKÅDIS hole lattice                       */
/* ------------------------------------------------------------------ */

const rowResidue = (boardZBase, parity) => mod(boardZBase + 20 * (parity ? 1 : 0), 40);
const belowZero = (r) => (r === 0 ? 0 : r - 40);

/** Choose the 40 mm parity sublattice whose first slot row sits just below the shelf. */
export function routeParityFor(boardZBase) {
    const d0 = Math.abs(belowZero(rowResidue(boardZBase, 0)) + 10);
    const d1 = Math.abs(belowZero(rowResidue(boardZBase, 1)) + 10);
    return d1 < d0 ? 1 : 0;
}

function routeGrid(boardZBase) {
    const parity = routeParityFor(boardZBase);
    const x0 = 20 * parity;
    const z0 = rowResidue(boardZBase, parity);
    const uMin = Math.ceil((BOARD.xMin + WALL_MARGIN + 4 - x0) / 40);
    const uMax = Math.floor((BOARD.xMax - WALL_MARGIN - 4 - x0) / 40);
    const vMin = Math.ceil((BOARD.zMin + WALL_MARGIN + 4 - z0) / 40);
    const vMax = Math.floor((BOARD.zMax - WALL_MARGIN - 4 - z0) / 40);
    return {
        parity, x0, z0, uMin, uMax, vMin, vMax,
        node: (u, v) => ({ x: x0 + 40 * u, z: z0 + 40 * v }),
        coords: (n) => ({ u: Math.round((n.x - x0) / 40), v: Math.round((n.z - z0) / 40) }),
        key: (n) => `${n.x},${n.z}`,
    };
}

function clampNode(grid, u, v) {
    return grid.node(clamp(u, grid.uMin, grid.uMax), clamp(v, grid.vMin, grid.vMax));
}

function snapNode(grid, x, z, below = null) {
    const u = Math.round((x - grid.x0) / 40);
    const v = below === null
        ? Math.round((z - grid.z0) / 40)
        : Math.floor((below - grid.z0) / 40 + 1e-9);
    return clampNode(grid, u, v);
}

const nodeKey = (n) => `${n.x},${n.z}`;
function edgeKey(a, b) {
    const ka = nodeKey(a);
    const kb = nodeKey(b);
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
}

/**
 * Compute one cable endpoint per output of each wall item, on the routing lattice
 * just below the item's shelf, spread across its width.
 */
export function cableEndpoints(wallItems, boardZBase) {
    const grid = routeGrid(boardZBase);
    const occupied = new Set();
    const endpoints = [];
    let colorIndex = 0;
    for (const item of wallItems) {
        const count = clamp(Math.round(item.params.cableCount ?? 0), 0, 6);
        const width = item.params.width;
        for (let k = 0; k < count; k++) {
            const frac = (k + 1) / (count + 1);
            const desiredX = item.x - width / 2 + 10 + frac * Math.max(1, width - 20);
            let node = snapNode(grid, desiredX, item.z, item.z - 10);
            let guard = 0;
            while (occupied.has(nodeKey(node)) && guard < 8) {
                const dir = guard % 2 === 0 ? 1 : -1;
                const { u, v } = grid.coords(node);
                node = clampNode(grid, u + dir * Math.ceil((guard + 1) / 2), v);
                guard++;
            }
            occupied.add(nodeKey(node));
            endpoints.push({
                id: `${item.id}:${k}`,
                itemId: item.id,
                colorIndex: colorIndex++ % CABLE_COLORS.length,
                x: node.x,
                z: node.z,
                deviceX: item.x,
                deviceZ: item.z,
            });
        }
    }
    return { endpoints, grid };
}

/** Greedy rectilinear Steiner tree: shared trunk edges cost almost nothing. */
export function routeCables(wallItems, boardZBase, clipType = null) {
    const { endpoints, grid } = cableEndpoints(wallItems, boardZBase);
    if (endpoints.length === 0) {
        return { endpoints, grid, edges: [], paths: [], segments: [], clipAnchors: [] };
    }
    const treeEdges = new Map(); // edgeKey -> {a,b}
    const treeNodes = new Set();
    const root = endpoints.reduce((best, e) => (
        Math.hypot(e.x - endpoints[0].x, e.z - endpoints[0].z) <
        Math.hypot(best.x - endpoints[0].x, best.z - endpoints[0].z) ? e : best
    ), endpoints[0]);
    treeNodes.add(nodeKey(root));
    const connected = new Set([root.id]);

    const neighbors = (n) => {
        const { u, v } = grid.coords(n);
        return [
            clampNode(grid, u + 1, v), clampNode(grid, u - 1, v),
            clampNode(grid, u, v + 1), clampNode(grid, u, v - 1),
        ].filter((m) => nodeKey(m) !== nodeKey(n));
    };

    const shortestToTree = (start) => {
        const dist = new Map([[nodeKey(start), 0]]);
        const prev = new Map();
        const pending = [start];
        while (pending.length) {
            pending.sort((a, b) => (dist.get(nodeKey(a)) ?? Infinity) - (dist.get(nodeKey(b)) ?? Infinity));
            const cur = pending.shift();
            const ck = nodeKey(cur);
            if (treeNodes.has(ck)) {
                const path = [cur];
                let k = ck;
                while (prev.has(k)) {
                    const parent = prev.get(k);
                    path.push(parent);
                    k = nodeKey(parent);
                }
                return path.reverse();
            }
            for (const nb of neighbors(cur)) {
                const nk = nodeKey(nb);
                const cost = treeEdges.has(edgeKey(cur, nb)) ? 1 : 10;
                const nd = (dist.get(ck) ?? Infinity) + cost;
                if (nd < (dist.get(nk) ?? Infinity)) {
                    dist.set(nk, nd);
                    prev.set(nk, cur);
                    if (!pending.some((p) => nodeKey(p) === nk)) pending.push(nb);
                }
            }
        }
        return [start];
    };

    while (connected.size < endpoints.length) {
        let bestPath = null;
        let bestEndpoint = null;
        for (const ep of endpoints) {
            if (connected.has(ep.id)) continue;
            const path = shortestToTree(ep);
            if (!bestPath || path.length < bestPath.length) {
                bestPath = path;
                bestEndpoint = ep;
            }
        }
        if (!bestPath || !bestEndpoint) break;
        for (let i = 1; i < bestPath.length; i++) {
            const a = bestPath[i - 1];
            const b = bestPath[i];
            treeEdges.set(edgeKey(a, b), { a, b });
            treeNodes.add(nodeKey(a));
            treeNodes.add(nodeKey(b));
        }
        connected.add(bestEndpoint.id);
    }

    // Unique path from each endpoint to the root in the final tree.
    const adjacency = new Map();
    for (const { a, b } of treeEdges.values()) {
        const ka = nodeKey(a), kb = nodeKey(b);
        if (!adjacency.has(ka)) adjacency.set(ka, []);
        if (!adjacency.has(kb)) adjacency.set(kb, []);
        adjacency.get(ka).push(b);
        adjacency.get(kb).push(a);
    }
    const paths = endpoints.map((ep) => {
        const start = { x: ep.x, z: ep.z };
        const queue = [start];
        const from = new Map([[nodeKey(start), null]]);
        while (queue.length) {
            const cur = queue.shift();
            if (nodeKey(cur) === nodeKey(root)) break;
            for (const nb of adjacency.get(nodeKey(cur)) ?? []) {
                const nk = nodeKey(nb);
                if (!from.has(nk)) {
                    from.set(nk, cur);
                    queue.push(nb);
                }
            }
        }
        const points = [];
        let cur = { x: root.x, z: root.z };
        const endKey = nodeKey(start);
        if (from.has(endKey)) {
            while (cur) {
                points.push(cur);
                cur = from.get(nodeKey(cur));
            }
            points.reverse();
        } else {
            points.push(start);
        }
        return { endpointId: ep.id, points };
    });

    const users = new Map();
    for (const path of paths) {
        for (let i = 1; i < path.points.length; i++) {
            const key = edgeKey(path.points[i - 1], path.points[i]);
            if (!users.has(key)) users.set(key, []);
            users.get(key).push(path.endpointId);
        }
    }
    const byId = new Map(endpoints.map((e) => [e.id, e]));
    const edges = [...treeEdges.values()].map(({ a, b }) => {
        const epIds = (users.get(edgeKey(a, b)) ?? []).sort(
            (x, y) => byId.get(x).colorIndex - byId.get(y).colorIndex,
        );
        return { a, b, count: epIds.length, users: epIds };
    });

    const segments = buildSegments(edges, byId, endpoints);
    const clipAnchors = buildClipAnchors(edges, grid, clipType);
    return { endpoints, grid, root: { x: root.x, z: root.z }, edges, paths, segments, clipAnchors };
}

function buildSegments(edges, byId, endpoints) {
    const segments = [];
    const strandGap = 2.7;
    for (const edge of edges) {
        const horizontal = edge.a.z === edge.b.z;
        edge.users.forEach((epId, idx) => {
            const shift = (idx - (edge.users.length - 1) / 2) * strandGap;
            const off = (p) => ({
                x: p.x + (horizontal ? 0 : shift),
                z: p.z + (horizontal ? shift : 0),
            });
            segments.push({
                a: off(edge.a),
                b: off(edge.b),
                colorIndex: byId.get(epId).colorIndex,
                endpointId: epId,
                shared: edge.users.length > 1,
            });
        });
    }
    // Short orthogonal drop from each device bottom to its lattice endpoint.
    for (const ep of endpoints) {
        const colorIndex = ep.colorIndex;
        const startY = ep.deviceZ - 4;
        const corner = { x: ep.x, z: startY };
        if (Math.abs(startY - ep.z) > 0.01) {
            if (Math.abs(ep.deviceX - ep.x) > 0.01) {
                segments.push({ a: { x: ep.deviceX, z: startY }, b: corner, colorIndex, endpointId: ep.id, shared: false });
            }
            segments.push({ a: corner, b: { x: ep.x, z: ep.z }, colorIndex, endpointId: ep.id, shared: false });
        } else if (Math.abs(ep.deviceX - ep.x) > 0.01) {
            segments.push({ a: { x: ep.deviceX, z: startY }, b: { x: ep.x, z: ep.z }, colorIndex, endpointId: ep.id, shared: false });
        }
    }
    return segments;
}

function buildClipAnchors(edges, grid, clipType = null) {
    const maxZ = BOARD.zMax - WALL_MARGIN - 24;
    const anchors = [];
    const sorted = [...edges].sort((a, b) => b.count - a.count);
    for (const edge of sorted) {
        if (anchors.length >= 14) break;
        const vertical = edge.a.x === edge.b.x;
        const type = vertical ? 'vertical' : 'horizontal';
        if (clipType && type !== clipType) continue;
        const low = vertical
            ? { x: edge.a.x, z: Math.min(edge.a.z, edge.b.z) }
            : { x: Math.min(edge.a.x, edge.b.x), z: edge.a.z };
        const candidate = vertical
            ? low
            : (low.z + 20 <= maxZ ? low : { x: low.x, z: low.z - 20 });
        if (candidate.x < grid.x0 - 40 || candidate.x > BOARD.xMax - WALL_MARGIN - 30) continue;
        if (candidate.z < BOARD.zMin + WALL_MARGIN || candidate.z > maxZ) continue;
        if (anchors.some((a) => Math.hypot(a.x - candidate.x, a.z - candidate.z) < 60)) continue;
        anchors.push({ type, x: candidate.x, z: candidate.z });
    }
    return anchors;
}
