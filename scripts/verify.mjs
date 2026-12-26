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
            // Print-ready combined STL
            const out = exportPartMesh(part, true);
            const stl = meshToBinarySTL(out, 'test');
            const facets = new DataView(stl.buffer).getUint32(80, true);
            ok(stl.length === 84 + facets * 50, `${type} ${size.width} ${part.key}: STL length`);
            ok(out.bounds.min[2] === 0, `${type} ${size.width} ${part.key}: sits on z=0`);
            ok(Math.abs(out.bounds.min[0] + out.bounds.max[0]) < 1e-3, `${type} ${size.width} ${part.key}: centered x`);
            // exported print height (upright = 58mm, minimal side-lying = arm width)
            const h = out.bounds.max[2] - out.bounds.min[2];
            ok(Math.abs(h - layout.stats.printHeight) < 0.05, `${type} ${size.width} ${part.key}: print height ${h.toFixed(2)} vs ${layout.stats.printHeight.toFixed(2)}`);
            // supports, if any, stand on the bed and stay 0.2 below the overhang
            const side = layout.stats.printOrientation === 'side';
            const x0 = -layout.stats.partWidth / 2;
            for (const s of part.supportMeshes) {
                ok(s.volume > 1, `${type} ${size.width} ${part.key}: support volume`);
                if (side) {
                    ok(Math.abs(s.bounds.min[0] - x0) < 1e-6, `${type} ${size.width} ${part.key}: side support on bed x`);
                    const top = s.bounds.max[0];
                    const isHook = Math.abs(top - (-layout.constants.halfTab - 0.2)) < 1e-3;
                    const isRib = Math.abs(top - (-SKADIS.minimalRibThickness / 2 - 0.2)) < 1e-3;
                    ok(isHook || isRib, `${type} ${size.width} ${part.key}: side support top ${top} sits 0.2 below hook/rib`);
                } else {
                    ok(Math.abs(s.bounds.min[2] - (-layout.params.plateThickness)) < 1e-6, `${type} ${size.width} ${part.key}: support on bed`);
                    const top = s.bounds.max[2];
                    const isLow = Math.abs(top - (8 - SKADIS.tabHeight / 2 - SKADIS.lipDrop - 0.2)) < 1e-3;
                    const isHigh = Math.abs(top - (48 - SKADIS.tabHeight / 2 - SKADIS.lipDrop - 0.2)) < 1e-3;
                    ok(isLow || isHigh, `${type} ${size.width} ${part.key}: support top ${top} sits 0.2 below a lip`);
                }
            }
            // parse the binary STL back: finite vertices, unit normals, on-bed bounds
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
    const two = exportTwoUpMesh(left, right, 6, true);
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

// Supports toggle
const noSup = buildBracket({ ...DEFAULT_PARAMS, type: 'full', supports: false });
ok(noSup.parts[0].supportMeshes.length === 0, 'supports toggle off');
const withSup = buildBracket({ ...DEFAULT_PARAMS, type: 'full', supports: true });
ok(withSup.parts[0].supportMeshes.length === withSup.layout.columns.length * 2, 'supports count = columns * 2');

// Side walls toggle
const pure = buildBracket({ ...DEFAULT_PARAMS, type: 'full', sideWalls: false });
ok(pure.layout.shelfWidth < withSup.layout.shelfWidth, 'side walls off makes shelf narrower');
const pureVol = pure.parts[0].mesh.volume;
const wallVol = withSup.parts[0].mesh.volume;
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
ok(gussetMin.parts[0].supportMeshes.length === 3, 'hooks side-print has 2 hook supports + 1 rib support');
ok(gussetPlates.layout.constants.minimalTail === 0, 'plates has no T tail');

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
        supports: r.parts.reduce((n, p) => n + p.supportMeshes.length, 0),
        warnings: l.warnings,
    }));
}
if (failures) process.exit(1);
