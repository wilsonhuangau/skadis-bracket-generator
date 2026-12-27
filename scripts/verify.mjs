// Node verification: generates all three bracket families for several item sizes,
// checks watertight solid volume, hook/lattice alignment, print bounds and STL structure.
import Module from 'manifold-3d';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initKernel } from '../src/geometry/kernel.js';
import {
    SKADIS, DEFAULT_PARAMS, buildBracket, computeLayout, boardLatticeFor,
} from '../src/geometry/bracket.js';
import {
    exportPartMesh, exportTwoUpMesh, meshToBinarySTL,
} from '../src/geometry/stl.js';
import {
    BOARD, alignWallItems, clampWallPosition, findWallPlacement, isValidWallMount, itemExtents, snapWallMount, wallItemOverlaps,
} from '../src/wall.js';
import { rawString, translationKeys } from '../src/i18n.js';
import {
    CABLE_CLIP_TYPES, CABLE_COLORS, buildCableClip, clipSlotCenters, exportCableClipMesh,
    insertConnectionWaypoint, routeConnections, snapRoutePoint,
} from '../src/cable.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(here, '../node_modules/manifold-3d/manifold.wasm');
const module = await Module({ locateFile: () => wasmPath });
initKernel(module);

let checks = 0;
let failures = 0;
function ok(condition, message) {
    checks++;
    if (!condition) {
        failures++;
        console.error('FAIL:', message);
    }
}

const cases = [
    { width: 160, depth: 130 },
    { width: 100, depth: 80 },
    { width: 200, depth: 160 },
    { width: 300, depth: 200 },
    { width: 40, depth: 40 },
];
for (const type of ['hooks', 'plates', 'full']) {
    for (const size of cases) {
        const result = buildBracket({ ...DEFAULT_PARAMS, ...size, type });
        const { layout, parts } = result;
        ok(parts.length === (type === 'full' ? 1 : 2), `${type} ${size.width}: part count`);
        for (const part of parts) {
            ok(part.mesh.volume > 1000, `${type} ${size.width} ${part.key}: positive volume ${part.mesh.volume}`);
            ok(Number.isFinite(part.mesh.volume), `${type} ${size.width} ${part.key}: finite volume`);
            ok(part.mesh.triangles > 12, `${type} ${size.width} ${part.key}: has triangles`);
            ok(part.mesh.components === 1, `${type} ${size.width} ${part.key}: single connected solid (components=${part.mesh.components})`);
            // Print-ready STL
            const out = exportPartMesh(part);
            const stl = meshToBinarySTL(out, 'test');
            const facets = new DataView(stl.buffer).getUint32(80, true);
            ok(stl.length === 84 + facets * 50, `${type} ${size.width} ${part.key}: STL length`);
            ok(out.bounds.min[2] === 0, `${type} ${size.width} ${part.key}: sits on z=0`);
            ok(Math.abs(out.bounds.min[0] + out.bounds.max[0]) < 1e-3, `${type} ${size.width} ${part.key}: centered x`);
            // exported print height (upright = 58mm, minimal side-lying = arm width)
            const h = out.bounds.max[2] - out.bounds.min[2];
            ok(Math.abs(h - layout.stats.printHeight) < 0.05, `${type} ${size.width} ${part.key}: print height ${h.toFixed(2)} vs ${layout.stats.printHeight.toFixed(2)}`);
            // parse the binary STL back: finite vertices, unit normals
            if (size.width === 160) {
                const dv = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
                for (let f = 0; f < facets; f++) {
                    const off = 84 + f * 50;
                    const n = [dv.getFloat32(off, true), dv.getFloat32(off + 4, true), dv.getFloat32(off + 8, true)];
                    const nl = Math.hypot(...n);
                    ok(Math.abs(nl - 1) < 1e-4, `${type} ${size.width}: unit normal`);
                    for (let v = 0; v < 3; v++) {
                        for (let k = 0; k < 3; k++) {
                            const value = dv.getFloat32(off + 12 + v * 12 + k * 4, true);
                            ok(Number.isFinite(value), `${type} ${size.width}: finite STL coordinate`);
                        }
                    }
                }
            }
        }

        // Lattice alignment: each hook column x must match its hook z=13/53 slot parity
        const lat = boardLatticeFor(layout);
        layout.columns.forEach((col, idx) => {
            const i = Math.round(col / 20);
            const kLow = Math.round((13 - (lat.zBase + (Math.abs(i) % 2 === 1 ? 20 : 0))) / 40);
            const zAtSlot = lat.zBase + (Math.abs(i) % 2 === 1 ? 20 : 0) + 40 * kLow;
            ok(Math.abs(zAtSlot - 13) < 1e-9, `${type} ${size.width}: column ${col} aligned to lattice z=${zAtSlot}`);
            ok(Math.abs(zAtSlot + 40 - 53) < 1e-9, `${type} ${size.width}: column ${col} second hook 40mm above`);
            ok(Number.isInteger(col / 20), `${type} ${size.width}: column on 20mm lattice`);
            void idx;
        });
        // Every full-shelf column shares one phase so its tabs all sit at the same heights
        if (layout.columns.length > 1) {
            const parities = layout.columns.map((c) => Math.abs(Math.round(c / 20)) % 2);
            ok(parities.every((p) => p === parities[0]), `${type} ${size.width}: columns share phase (${layout.columns})`);
            const sorted = [...layout.columns].sort((a, b) => a - b);
            for (let i = 1; i < sorted.length; i++) {
                ok(sorted[i] - sorted[i - 1] >= 40, `${type} ${size.width}: column spacing >= 40 (${sorted})`);
            }
        }
        // Support area should be positive and reasonable
        ok(layout.stats.supportArea > 0, `${type} ${size.width}: support area > 0`);
    }
}

// Two-up layout check for side brackets
for (const type of ['hooks', 'plates']) {
    const result = buildBracket({ ...DEFAULT_PARAMS, width: 160, depth: 130, type });
    const left = result.parts.find((p) => p.key === 'left');
    const right = result.parts.find((p) => p.key === 'right');
    const two = exportTwoUpMesh(left, right, 6);
    const w = two.bounds.max[0] - two.bounds.min[0];
    const d = two.bounds.max[1] - two.bounds.min[1];
    const expectedW = left.printOrientation === 'side'
        ? leftPartWidth(result.layout)
        : leftPartWidth(result.layout) * 2 + 6;
    const expectedD = left.printOrientation === 'side'
        ? result.layout.stats.printDepth * 2 + 6
        : result.layout.stats.printDepth;
    ok(Math.abs(w - expectedW) < 0.05, `${type}: two-up width ${w.toFixed(2)} vs ${expectedW.toFixed(2)}`);
    ok(Math.abs(d - expectedD) < 0.05, `${type}: two-up depth ${d.toFixed(2)} vs ${expectedD.toFixed(2)}`);
}

function leftPartWidth(layout) {
    return layout.stats.printOrientation === 'side' ? layout.stats.printWidth : layout.stats.partWidth;
}

// Side walls toggle
const wallOn = buildBracket({ ...DEFAULT_PARAMS, type: 'full', sideWalls: true });
const pure = buildBracket({ ...DEFAULT_PARAMS, type: 'full', sideWalls: false });
ok(pure.layout.shelfWidth < wallOn.layout.shelfWidth, 'side walls off makes shelf narrower');
const pureVol = pure.parts[0].mesh.volume;
const wallVol = wallOn.parts[0].mesh.volume;
ok(wallVol > pureVol * 1.1, 'side walls add material');

// 极简挂钩 never has side walls, regardless of the sideWalls flag
const hooksOn = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', sideWalls: true });
const hooksOff = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', sideWalls: false });
ok(hooksOn.layout.constants.sideWalls === false, 'hooks ignores sideWalls (effective false)');
ok(Math.abs(hooksOn.parts[0].mesh.volume - hooksOff.parts[0].mesh.volume) < 1e-6, 'hooks volume identical with sideWalls on/off');
const platesWalls = buildBracket({ ...DEFAULT_PARAMS, type: 'plates', sideWalls: true });
const platesNoWalls = buildBracket({ ...DEFAULT_PARAMS, type: 'plates', sideWalls: false });
ok(platesWalls.layout.constants.sideWalls === true, 'plates keeps side walls when requested');
ok(platesWalls.parts[0].mesh.volume > platesNoWalls.parts[0].mesh.volume * 1.05, 'plates side walls add material');

// 极简挂钩：挂钩居中，托臂向内略窄于物品
for (const width of [60, 80, 100, 160, 180, 200, 300]) {
    const r = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', width });
    const arm = r.layout.arm;
    ok(arm.centered === true, `hooks ${width}: centered arm`);
    ok(Math.abs((arm.xIn + arm.xOut) / 2 - arm.column) < 1e-9, `hooks ${width}: hook centered in arm`);
    ok(arm.column % 20 === 0 && arm.column >= 20, `hooks ${width}: valid column ${arm.column}`);
    ok(arm.xOut <= width / 2 + 1e-6, `hooks ${width}: arm outer edge inside item (${arm.xOut} <= ${width / 2})`);
    ok(arm.xIn >= 2.5 - 1e-6, `hooks ${width}: center gap >= 5mm`);
    ok(Math.abs(arm.supportWidth - arm.pieceWidth) < 1e-9, `hooks ${width}: piece width equals support width`);
    const right = r.layout.sections.find((s) => s.key === 'right');
    ok(Math.abs((right.xRange[0] + right.xRange[1]) / 2) < 1e-9, `hooks ${width}: local arm centered on hook column`);
}

// 极简模式：侧躺 T（背板下延）+ 托板下方居中三角加强筋 + 侧放打印
const gussetMin = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks' });
const gussetPlates = buildBracket({ ...DEFAULT_PARAMS, type: 'plates' });
ok(gussetMin.layout.constants.minimalTail === 12, 'hooks backplate tail = 12mm below shelf');
ok(Math.abs(gussetMin.layout.constants.backBottom - (-gussetMin.layout.params.plateThickness - 12)) < 1e-9, 'hooks sideways-T bottom');
ok(gussetMin.layout.constants.ribRun === gussetMin.layout.params.depth / 2, 'hooks central rib reaches item center of gravity (D/2)');
ok(gussetMin.layout.constants.itemBackY === gussetMin.layout.constants.tb, 'hooks item sits flush against backplate');
ok(Math.abs(gussetMin.layout.constants.footprintDepth - gussetPlates.layout.constants.footprintDepth) < 1e-9, 'hooks arm depth unchanged');
ok(gussetMin.layout.stats.printOrientation === 'side', 'hooks exported lying on side');
ok(gussetPlates.layout.constants.minimalTail === 0, 'plates has no T tail');

// Item height option & wall simulation helpers
const heightCase = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', itemHeight: 75 });
const heightBase = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', itemHeight: 40 });
ok(heightCase.layout.params.itemHeight === 75, 'itemHeight reaches layout params');
ok(heightCase.parts.every((part, i) => part.mesh.volume === heightBase.parts[i].mesh.volume),
    'itemHeight does not alter bracket geometry');

const wallBase = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks', itemHeight: 40 });
const wallWide = buildBracket({ ...DEFAULT_PARAMS, width: 210, depth: 140, type: 'full', itemHeight: 30 });
const wallBox = buildBracket({ ...DEFAULT_PARAMS, width: 100, depth: 90, type: 'plates', itemHeight: 60 });
const wallBoardZBase = wallBase.boardLattice.zBase;
const p1 = snapWallMount(wallBase.layout, 0, 0, wallBoardZBase);
ok(p1.x === 0 && p1.z === 0, 'first wall item mounts at origin on its lattice');
const wallItems = [
    { id: 1, x: p1.x, z: p1.z, result: wallBase },
];
const p2 = findWallPlacement(wallItems, wallWide.layout, wallBoardZBase);
wallItems.push({ id: 2, x: p2.x, z: p2.z, result: wallWide });
const p3 = findWallPlacement(wallItems, wallBox.layout, wallBoardZBase);
wallItems.push({ id: 3, x: p3.x, z: p3.z, result: wallBox });
const intersects = (a, b) => a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
const rectOf = (it) => {
    const e = itemExtents(it.result.layout);
    return { left: it.x - e.halfWidth, right: it.x + e.halfWidth, bottom: it.z + e.bottom, top: it.z + e.top };
};
for (const it of wallItems) {
    const r = rectOf(it);
    ok(r.left >= BOARD.xMin - 1e-6 && r.right <= BOARD.xMax + 1e-6, `wall item ${it.id}: fits horizontal board bounds`);
    ok(r.bottom >= BOARD.zMin - 1e-6 && r.top <= BOARD.zMax + 1e-6, `wall item ${it.id}: fits vertical board bounds`);
    ok(isValidWallMount(it.result.layout, it.x, it.z, wallBoardZBase), `wall item ${it.id}: hooks snap to pegboard slots`);
}
for (let i = 0; i < wallItems.length; i++) {
    for (let j = i + 1; j < wallItems.length; j++) {
        ok(!intersects(rectOf(wallItems[i]), rectOf(wallItems[j])), `wall items ${i + 1}&${j + 1}: auto placement does not overlap`);
    }
}
ok(wallItemOverlaps(wallItems, wallWide.layout, wallItems[0].x, wallItems[0].z), 'wallItemOverlaps detects a collision');
ok(!wallItemOverlaps(wallItems, wallWide.layout, 0, -150), 'wallItemOverlaps accepts a free spot');
for (const res of [wallBase, wallWide, wallBox]) {
    const r = clampWallPosition(res.layout, 9999, -9999);
    const e = itemExtents(res.layout);
    ok(r.x + e.halfWidth <= BOARD.xMax && r.x - e.halfWidth >= BOARD.xMin, 'clampWallPosition keeps item horizontally on board');
    ok(r.z + e.top <= BOARD.zMax && r.z + e.bottom >= BOARD.zMin, 'clampWallPosition keeps item vertically on board');
}
for (const res of [wallBase, wallWide, wallBox]) {
    const s = snapWallMount(res.layout, 123, -47, wallBoardZBase);
    const e = itemExtents(res.layout);
    ok(isValidWallMount(res.layout, s.x, s.z, wallBoardZBase), 'drag target snaps onto a valid hook slot mount');
    ok(s.x + e.halfWidth <= BOARD.xMax && s.x - e.halfWidth >= BOARD.xMin, 'snapped mount stays horizontally on board');
    ok(s.z + e.top <= BOARD.zMax && s.z + e.bottom >= BOARD.zMin, 'snapped mount stays vertically on board');
    ok(Math.abs(s.x - 123) <= 10 + 1e-6, 'snap picks the nearest 20 mm column');
}
const leftAligned = alignWallItems(wallItems, 'left', 2, wallBoardZBase);
ok(leftAligned.length === 3, 'align left returns all wall items');
{
    const anchor = wallItems.find((w) => w.id === 2);
    const anchorLeft = anchor.x - anchor.result.layout.params.width / 2;
    ok(leftAligned.every((u) => {
        const it = wallItems.find((w) => w.id === u.id);
        const half = it.result.layout.params.width / 2;
        return isValidWallMount(it.result.layout, u.x, u.z, wallBoardZBase)
            && u.z === it.z
            && Math.abs((u.x - half) - anchorLeft) <= 20 + 1e-6;
    }), 'align left snaps hooks to slots with left edges nearest anchor');
}
const levelAligned = alignWallItems(wallItems, 'level', 1, wallBoardZBase);
ok(levelAligned.length === 3, 'align level returns all wall items');
ok(levelAligned.every((u) => u.z === 0), 'align level shares anchor shelf height');
ok(levelAligned.every((u) => {
    const it = wallItems.find((w) => w.id === u.id);
    return isValidWallMount(it.result.layout, u.x, u.z, wallBoardZBase) && Math.abs(u.x - it.x) <= 20 + 1e-6;
}), 'align level snaps x parity to keep hooks on slots');

// Localization key parity
const zhKeys = translationKeys('zh');
const enKeys = translationKeys('en');
ok(zhKeys.length === enKeys.length, 'zh and en dictionaries have the same key count');
for (const key of zhKeys) {
    ok(enKeys.includes(key), `en dictionary has key ${key}`);
    const placeholders = (s) => [...String(s ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    ok(placeholders(rawString(key, 'zh')) === placeholders(rawString(key, 'en')),
        `placeholders match for ${key}`);
}

// Semi-ring cable clips & flowchart-style orthogonal routing
for (const type of CABLE_CLIP_TYPES) {
    const clip = buildCableClip({ type });
    ok(clip.mesh.components === 1, `cable clip ${type}: single connected solid`);
    ok(clip.mesh.volume > 800, `cable clip ${type}: positive volume`);
    ok(clip.mesh.triangles > 200, `cable clip ${type}: semi-ring tube has triangles`);
    const slots = clipSlotCenters(type);
    ok(slots.length === 2, `cable clip ${type}: spans two slots`);
    const exported = exportCableClipMesh(clip);
    ok(Math.abs(exported.bounds.min[2]) < 1e-6, `cable clip ${type}: sits on bed`);
    ok(exported.bounds.max[2] - exported.bounds.min[2] < 15, `cable clip ${type}: lies flat for printing`);
    const stl = meshToBinarySTL(exported, 'clip');
    const facets = new DataView(stl.buffer).getUint32(80, true);
    ok(stl.length === 84 + facets * 50, `cable clip ${type}: valid STL length`);
}
{
    const base = buildBracket({ ...DEFAULT_PARAMS, type: 'hooks' });
    const wide = buildBracket({ ...DEFAULT_PARAMS, width: 210, type: 'full' });
    const cableItems = [
        { id: 1, x: 0, z: 0, params: base.layout.params, result: base },
        { id: 2, x: 200, z: 120, params: { ...wide.layout.params, width: 210 }, result: wide },
    ];
    const zBase = wallBoardZBase ?? base.boardLattice.zBase;
    const mod40 = (v) => ((v % 40) + 40) % 40;
    const isSlot = (x, z) => {
        const ix = x / 20;
        if (Math.abs(ix - Math.round(ix)) > 1e-6) return false;
        const parity = ((Math.round(ix) % 2) + 2) % 2;
        const off = parity === 1 ? 20 : 0;
        const r = mod40(z - zBase - off);
        return Math.abs(r) < 1e-6 || Math.abs(r - 40) < 1e-6;
    };
    const empty = routeConnections([], cableItems, zBase);
    ok(empty.connections.length === 0 && empty.segments.length === 0 && empty.clips.length === 0,
        'no cables are created by default');

    const waypoint = snapRoutePoint(90, 80, zBase);
    const conn = { id: 1, a: 1, b: 2, colorIndex: 0, waypoints: [waypoint] };
    const route = routeConnections([conn], cableItems, zBase);
    ok(route.connections.length === 1, 'one user-created connection yields one cable');
    ok(route.connections[0].waypoints.length === 1, 'cable keeps its user waypoints');
    ok(route.connections[0].points[0].x === 0 && route.connections[0].points[0].z === 0
        && route.connections[0].points.at(-1).x === 200 && route.connections[0].points.at(-1).z === 120,
        'cable starts and ends at the two selected devices');
    ok(route.connections[0].points.some((p) => p.x === waypoint.x && p.z === waypoint.z),
        'cable passes through the bend point');
    ok(route.segments.length > 0 && route.segments.every((s) =>
        Math.abs(s.a.x - s.b.x) < 1e-6 || Math.abs(s.a.z - s.b.z) < 1e-6),
        'all cable segments are orthogonal');
    ok(route.segments.every((s) => s.colorIndex === 0), 'cable segments use the connection color');
    ok(route.clips.some((c) => c.type === 'leftRight') && route.clips.some((c) => c.type === 'upDown'),
        'route previews both semi-ring clip orientations when segments allow');
    ok(route.clips.filter((c) => c.type === 'leftRight').every((c) =>
        isSlot(c.x, c.z) && isSlot(c.x + 20, c.z + 20)),
        'left/right semi-ring spans two real adjacent-column slots');
    ok(route.clips.filter((c) => c.type === 'upDown').every((c) =>
        isSlot(c.x, c.z) && isSlot(c.x, c.z + 40)),
        'up/down semi-ring spans two real same-column slots 40 mm apart');
    ok(route.clips.filter((c) => c.type === 'leftRight').every((c) =>
        Math.abs((c.centerX - c.x) - 10) < 1e-6 && Math.abs((c.centerZ - c.z) - 10) < 1e-6),
        'left/right clip centre is centred on the vertical cable run');
    ok(route.clips.filter((c) => c.type === 'upDown').every((c) =>
        Math.abs(c.centerX - c.x) < 1e-6 && Math.abs((c.centerZ - c.z) - 20) < 1e-6),
        'up/down clip centre is centred on the horizontal cable run');

    const second = routeConnections([
        conn,
        { id: 2, a: 2, b: 1, colorIndex: 1, waypoints: [] },
    ], cableItems, zBase);
    ok(second.connections.length === 2 && second.connections[0].colorIndex !== second.connections[1].colorIndex,
        'each connection has its own color');

    const inserted = insertConnectionWaypoint({ id: 1, a: 1, b: 2, waypoints: [] }, cableItems, zBase, 80, -7);
    ok(inserted.waypoints.length === 1 && inserted.waypoint.x === 90 && inserted.waypoint.z === -7,
        'board click inserts a snapped bend point');
    const withBend = routeConnections([{ ...conn, waypoints: inserted.waypoints }], cableItems, zBase);
    ok(withBend.connections[0].waypoints.length === 1 && withBend.segments.length > route.segments.length - 2,
        'inserted bend point reroutes the orthogonal path');
    ok(CABLE_COLORS.length >= 8, 'enough distinct cable colors are available');
}

// Summary for humans
console.log(`Geometry checks: ${checks - failures}/${checks} passed, ${failures} failed.`);
for (const type of ['hooks', 'plates', 'full']) {
    const r = buildBracket({ ...DEFAULT_PARAMS, type });
    const l = r.layout;
    console.log(JSON.stringify({
        type,
        parts: r.parts.length,
        columns: l.columns,
        supportAreaCm2: Math.round(l.stats.supportArea / 100),
        partWidth: +l.stats.partWidth.toFixed(1),
        printDepth: +l.stats.footprintDepth.toFixed(1),
        height: +l.constants.height.toFixed(1),
        warnings: l.warnings,
    }));
}
if (failures) process.exit(1);
