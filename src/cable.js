// SKÅDIS semi-ring cable clips and flowchart-style cable routing.
// Design frame: x right along board, y out from board front, z up.

import { build, centerOnBed, kernel, meshBounds, toMesh } from './geometry/kernel.js';
import { SKADIS, sharpBox } from './geometry/bracket.js';
import { BOARD, WALL_MARGIN } from './wall.js';

export const CABLE_COLORS = Object.freeze([
    '#e55345', '#f08a24', '#e8c229', '#4aa85c', '#2fa8c8', '#2f6fd0',
    '#8c62d6', '#d95b9a', '#9a6b45', '#7ac943', '#1e9e8b', '#c94fc0',
]);

// leftRight = clips into two adjacent/staggered columns; its arch opening points vertically.
// upDown    = clips into two holes 40 mm apart in one column; its arch opening points horizontally.
export const CABLE_CLIP_TYPES = Object.freeze(['leftRight', 'upDown']);

export const DEFAULT_CLIP = Object.freeze({
    type: 'leftRight',
    boardThickness: 5.0,
    slotTolerance: 0.2,
});

export const CLIP_LIMITS = Object.freeze({
    boardThickness: [3, 9],
    slotTolerance: [0.05, 0.6],
});

const EPS = 1e-6;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const mod = (v, m) => ((v % m) + m) % m;

export function normalizeClip(input = {}) {
    const p = { ...DEFAULT_CLIP, ...input };
    if (!CABLE_CLIP_TYPES.includes(p.type)) p.type = DEFAULT_CLIP.type;
    for (const [key, [min, max]] of Object.entries(CLIP_LIMITS)) {
        const n = Number(p[key]);
        p[key] = clamp(Number.isFinite(n) ? n : DEFAULT_CLIP[key], min, max);
    }
    return p;
}

/** Two adjacent SKÅDIS slot centres (local clip frame, z up, y out from board). */
export function clipSlotCenters(type) {
    return type === 'upDown' ? [[0, 0], [0, 40]] : [[0, 0], [20, 20]];
}

function addClipHook(solids, x, slotZ, halfTab, boardT, yLipFront, yLipBack) {
    const slotBottom = slotZ - SKADIS.slotHeight / 2;
    // Tab passes through the slot and reaches the centreline of the ring so they fuse.
    solids.push(sharpBox(
        x - halfTab, yLipFront - 0.5, slotBottom,
        x + halfTab, 0.5, slotZ + 1.0,
    ));
    // Rear lip drops below the slot and catches the back of the board.
    solids.push(sharpBox(
        x - halfTab, yLipBack, slotBottom - SKADIS.lipDrop,
        x + halfTab, yLipFront, slotZ - 2.0,
    ));
}

/** Half-torus ring in local XY plane: diameter along X, bulges toward +Y, tube axis along Z. */
function halfRing(R, tube, quality = 64) {
    const { CrossSection } = kernel();
    const section = CrossSection.circle(tube, 24).translate(R, 0);
    return section.revolve(quality, 180);
}

function rotateHalfRing(ring, m) {
    return ring.transform(m);
}

/** Build a printable semi-ring cable clip snapping into two SKÅDIS slots. */
export function buildCableClip(input) {
    const p = normalizeClip(input);
    const { Manifold } = kernel();
    const halfTab = (SKADIS.slotWidth - 2 * p.slotTolerance) / 2;
    const yLipFront = -(p.boardThickness + SKADIS.boardGap);
    const yLipBack = yLipFront - SKADIS.lipThickness;
    const tube = 2.0;
    const solids = [];

    for (const [hx, hz] of clipSlotCenters(p.type)) {
        addClipHook(solids, hx, hz, halfTab, p.boardThickness, yLipFront, yLipBack);
    }

    if (p.type === 'upDown') {
        // Arch lies in the Y-Z plane, diameter spanning z = 0..40 (centre z = 20).
        const ring = halfRing(20, tube);
        // local X -> design Z, local Y -> design Y, local Z -> -design X (right-handed).
        const ringRot = rotateHalfRing(ring, [
            0, 0, -1, 0,
            0, 1, 0, 0,
            1, 0, 0, 0,
            0, 0, 20, 1,
        ]);
        solids.push(ringRot);
    } else {
        // Arch spans the diagonal slot pair (0,0)-(20,20); centre (10,0,10).
        const R = Math.hypot(20, 20) / 2;
        const ring = halfRing(R, tube);
        const s = Math.SQRT1_2;
        // local X -> (1,0,1)/sqrt2, local Y -> (0,1,0), local Z -> (-1,0,1)/sqrt2.
        const ringRot = rotateHalfRing(ring, [
            s, 0, s, 0,
            0, 1, 0, 0,
            -s, 0, s, 0,
            10, 0, 10, 1,
        ]);
        solids.push(ringRot);
    }

    return build(() => ({
        params: p,
        mesh: toMesh(Manifold.union(solids)),
    }));
}

function mapMesh(mesh, fn) {
    const positions = new Float32Array(mesh.positions.length);
    for (let i = 0; i < mesh.positions.length; i += 3) {
        const [x, y, z] = fn(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]);
        positions[i] = x;
        positions[i + 1] = y;
        positions[i + 2] = z;
    }
    const next = { ...mesh, positions };
    next.bounds = meshBounds(next);
    return next;
}

/** Rotate each clip onto its flattest printable orientation, then center it on the bed. */
export function exportCableClipMesh(clip) {
    const type = clip?.params?.type ?? 'leftRight';
    let mesh = clip.mesh;
    if (type === 'upDown') {
        // Lay the Y-Z arch plane flat: print Z = design X.
        mesh = mapMesh(mesh, (x, y, z) => [z, y, -x]);
    } else {
        // Lay the diagonal arch plane flat: print Z = wall-plane normal (-x+z)/sqrt2.
        const s = Math.SQRT1_2;
        mesh = mapMesh(mesh, (x, y, z) => [(x + z) * s, y, (z - x) * s]);
    }
    return centerOnBed(mesh);
}

/* ------------------------------------------------------------------ */
/*  Flowchart-style orthogonal routing on a 20 mm SKÅDIS grid          */
/* ------------------------------------------------------------------ */

const xGridClamp = (x) => {
    const minX = BOARD.xMin + WALL_MARGIN + 10;
    const maxX = BOARD.xMax - WALL_MARGIN - 10;
    const iMin = Math.ceil((minX - 10) / 20 - EPS);
    const iMax = Math.floor((maxX - 10) / 20 + EPS);
    const i = clamp(Math.round((x - 10) / 20), iMin, iMax);
    return 10 + 20 * i;
};

const zGridClamp = (z, zBase) => {
    const minZ = BOARD.zMin + WALL_MARGIN + 16;
    const maxZ = BOARD.zMax - WALL_MARGIN - 26;
    const kMin = Math.ceil((minZ - zBase) / 20 - EPS);
    const kMax = Math.floor((maxZ - zBase) / 20 + EPS);
    const k = clamp(Math.round((z - zBase) / 20), kMin, kMax);
    return zBase + 20 * k;
};

/** Snap a bend / waypoint to the routing grid: x between column pairs, z between slot rows. */
export function snapRoutePoint(x, z, boardZBase = 33) {
    const zBase = Number.isFinite(boardZBase) ? boardZBase : 33;
    const sx = xGridClamp(x);
    const sz = zGridClamp(z, zBase);
    return { x: sx, z: sz };
}

/** Horizontal lane just below a device, on the row where up/down clips can straddle it. */
export function laneZBelow(z, boardZBase = 33) {
    const zBase = Number.isFinite(boardZBase) ? boardZBase : 33;
    return zGridClamp(zBase + 20 * Math.floor((z - 4 - zBase) / 20), zBase);
}

const samePoint = (a, b) => Math.abs(a.x - b.x) < EPS && Math.abs(a.z - b.z) < EPS;

/**
 * Orthogonal polyline for one flowchart connection: device bottom port -> lane ->
 * ordered user waypoints -> lane -> other device bottom port. Every user waypoint
 * arrives vertically and leaves horizontally so it acts as a real bend.
 */
export function buildConnectionPath(connection, wallItems, boardZBase = 33) {
    const zBase = Number.isFinite(boardZBase) ? boardZBase : 33;
    const byId = new Map(wallItems.map((it) => [it.id, it]));
    const a = byId.get(connection.a);
    const b = byId.get(connection.b);
    if (!a || !b) return null;

    const waypoints = (connection.waypoints ?? []).map((w) => snapRoutePoint(w.x, w.z, zBase));
    const start = { x: a.x, z: a.z };
    const laneA = { x: a.x, z: laneZBelow(a.z, zBase) };
    const laneB = { x: b.x, z: laneZBelow(b.z, zBase) };
    const end = { x: b.x, z: b.z };

    const points = [];
    const push = (pt) => {
        const clean = { x: Math.round(pt.x * 1e6) / 1e6, z: Math.round(pt.z * 1e6) / 1e6 };
        if (!points.length || !samePoint(points[points.length - 1], clean)) points.push(clean);
    };

    push(start);
    push(laneA);
    let cur = laneA;
    for (const w of [...waypoints, laneB]) {
        if (!samePoint(cur, w)) {
            if (Math.abs(cur.x - w.x) > EPS) {
                const corner = { x: w.x, z: cur.z };
                push(corner);
                cur = corner;
            }
            if (Math.abs(cur.z - w.z) > EPS) {
                push({ x: w.x, z: w.z });
                cur = { x: w.x, z: w.z };
            }
        }
        cur = { x: w.x, z: w.z };
    }
    push(end);

    const segments = [];
    for (let i = 1; i < points.length; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        if (samePoint(p0, p1)) continue;
        segments.push({
            a: p0,
            b: p1,
            orientation: Math.abs(p0.x - p1.x) < EPS ? 'vertical' : 'horizontal',
        });
    }

    return {
        aId: a.id,
        bId: b.id,
        start,
        end,
        laneA,
        laneB,
        waypoints,
        points,
        segments,
    };
}

function polylineLength(points) {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
        total += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].z - points[i - 1].z);
    }
    return total;
}

function distanceToSegment(px, pz, a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < EPS) return Math.hypot(px - a.x, pz - a.z);
    const t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / len2, 0, 1);
    return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

export function distanceToPolyline(px, pz, points) {
    if (!points || points.length === 0) return Infinity;
    if (points.length === 1) return Math.hypot(px - points[0].x, pz - points[0].z);
    let best = Infinity;
    for (let i = 1; i < points.length; i++) {
        best = Math.min(best, distanceToSegment(px, pz, points[i - 1], points[i]));
    }
    return best;
}

/** Insert a snapped bend point at the position along the existing route closest to the click. */
export function insertConnectionWaypoint(connection, wallItems, boardZBase, x, z) {
    const zBase = Number.isFinite(boardZBase) ? boardZBase : 33;
    const waypoint = snapRoutePoint(x, z, zBase);
    const existing = [...(connection.waypoints ?? [])];
    const origDist = distanceToPolyline(x, z, buildConnectionPath(connection, wallItems, zBase)?.points);
    let bestIndex = existing.length;
    let bestScore = Infinity;
    for (let index = 0; index <= existing.length; index++) {
        const candidate = [...existing.slice(0, index), waypoint, ...existing.slice(index)];
        const path = buildConnectionPath({ ...connection, waypoints: candidate }, wallItems, zBase);
        const dist = distanceToPolyline(x, z, path?.points) ?? Infinity;
        // Prefer a route that stays close to the click and does not add a detour.
        const score = dist * 6 + polylineLength(path?.points ?? []) - (origDist * 0);
        if (score < bestScore) {
            bestScore = score;
            bestIndex = index;
        }
    }
    const waypoints = [...existing.slice(0, bestIndex), waypoint, ...existing.slice(bestIndex)];
    return { waypoint, index: bestIndex, waypoints };
}

/* ------------------------------------------------------------------ */
/*  Automatic clip anchors along routed segments                       */
/* ------------------------------------------------------------------ */

const isSlotPoint = (x, z, zBase) => {
    const ix = x / 20;
    if (Math.abs(ix - Math.round(ix)) > EPS) return false;
    const i = Math.round(ix);
    const offset = mod(i, 2) ? 20 : 0;
    return Math.abs(mod(z - zBase - offset, 40)) < 1e-4
        || Math.abs(mod(z - zBase - offset, 40) - 40) < 1e-4;
};

const holeInBoard = (x, z) => (
    x >= BOARD.xMin + WALL_MARGIN + 8 && x <= BOARD.xMax - WALL_MARGIN - 8
    && z >= BOARD.zMin + WALL_MARGIN + 8 && z <= BOARD.zMax - WALL_MARGIN - 8
);

function anchorsForSegment(seg, zBase, existing, limit) {
    const added = [];
    if (limit <= 0) return added;
    const minSpacing = 48;

    if (seg.orientation === 'vertical') {
        const x = seg.a.x;
        const i = Math.round((x - 10) / 20);
        // Only between-column vertical runs can centre a left/right half-ring.
        if (Math.abs(x - (20 * i + 10)) > 1e-4) return added;
        const hx = 20 * i;
        const offset = mod(i, 2) ? 20 : 0;
        const residue = mod(zBase + offset + 10, 40);
        const zLow = Math.min(seg.a.z, seg.b.z) + 12;
        const zHigh = Math.max(seg.a.z, seg.b.z) - 12;
        if (zLow > zHigh) return added;
        let centerZ = residue + 40 * Math.ceil((zLow - residue) / 40);
        for (; centerZ <= zHigh + 1e-4 && added.length < limit; centerZ += 40) {
            const hz = centerZ - 10;
            if (!isSlotPoint(hx, hz, zBase) || !isSlotPoint(hx + 20, hz + 20, zBase)) continue;
            if (!holeInBoard(hx, hz) || !holeInBoard(hx + 20, hz + 20)) continue;
            if (existing.some((a) => Math.hypot(a.centerX - x, a.centerZ - centerZ) < minSpacing)) continue;
            added.push({
                type: 'leftRight', x: hx, z: hz, centerX: x, centerZ, cableId: seg.cableId,
            });
        }
    } else {
        const z = seg.a.z;
        const k = Math.round((z - zBase) / 20);
        // Only lanes on the 20 mm midpoint phase can centre an up/down half-ring.
        if (Math.abs(z - (zBase + 20 * k)) > 1e-4) return added;
        const requiredParity = mod(k, 2) === 0 ? 1 : 0;
        const xLow = Math.min(seg.a.x, seg.b.x) + 12;
        const xHigh = Math.max(seg.a.x, seg.b.x) - 12;
        if (xLow > xHigh) return added;
        let i = Math.ceil((xLow - 1e-4) / 20);
        if (mod(i, 2) !== requiredParity) i++;
        for (let hx = 20 * i; hx <= xHigh + 1e-4 && added.length < limit; hx += 40, i += 2) {
            const hz = z - 20;
            if (!isSlotPoint(hx, hz, zBase) || !isSlotPoint(hx, hz + 40, zBase)) continue;
            if (!holeInBoard(hx, hz) || !holeInBoard(hx, hz + 40)) continue;
            if (existing.some((a) => Math.hypot(a.centerX - hx, a.centerZ - z) < minSpacing)) continue;
            added.push({
                type: 'upDown', x: hx, z: hz, centerX: hx, centerZ: z, cableId: seg.cableId,
            });
        }
    }
    return added;
}

/**
 * Route all user-created wall connections. No automatic device connections are made;
 * each edge is an explicit flowchart-style cable with its own color and bend points.
 */
export function routeConnections(connections, wallItems, boardZBase = 33, { maxClips = 24 } = {}) {
    const zBase = Number.isFinite(boardZBase) ? boardZBase : 33;
    const routed = [];
    const allSegments = [];
    const clips = [];

    for (const connection of connections) {
        const path = buildConnectionPath(connection, wallItems, zBase);
        if (!path) continue;
        const colorIndex = Number.isFinite(connection.colorIndex)
            ? connection.colorIndex
            : (Math.max(1, connection.id) - 1) % CABLE_COLORS.length;
        const segments = path.segments.map((seg) => ({
            ...seg,
            colorIndex,
            cableId: connection.id,
        }));
        const localMax = 8;
        const localClips = [];
        for (const seg of segments) {
            const remaining = Math.min(2, localMax - localClips.length, maxClips - clips.length - localClips.length);
            if (remaining <= 0) break;
            const found = anchorsForSegment(seg, zBase, [...clips, ...localClips], remaining);
            localClips.push(...found);
        }
        routed.push({
            ...connection,
            colorIndex,
            waypoints: path.waypoints,
            points: path.points,
            segments,
            clips: localClips,
        });
        allSegments.push(...segments);
        clips.push(...localClips);
    }

    return {
        connections: routed,
        segments: allSegments,
        clips,
        boardZBase: zBase,
    };
}
