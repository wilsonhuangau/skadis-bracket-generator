// Parametric IKEA SKÅDIS pegboard bracket family.
//
// Wall/mount frame used while designing:
//   x = right along the board, y = out from the board front toward the viewer, z = up.
// The shelf's top surface is z = 0. The board front face is y = 0 and the board sits behind it (y < 0).
// Upright parts (plates / full) are already in print orientation: bottom on z = 0 after export.
// 极简挂钩 (hooks) is exported lying on its side (print Z = arm width) so the sideways-T + under-shelf
// central triangular gusset lie flat on the bed; break-away pillars support the hook tabs and central rib.
//
// Geometry dimensions follow community measurements of IKEA SKÅDIS:
//   slots 5 x 15 mm vertical stadiums, board ~5 mm, 40 mm pitch with 20 mm staggered rows.
// Hook tabs are 4.6 mm wide (0.2 mm clearance per side), 5 mm tall, with a 6 mm drop lip behind the board.

import { build, kernel, toMesh } from './kernel.js';

export const SKADIS = Object.freeze({
    slotWidth: 5.0,
    slotHeight: 15.0,
    boardThickness: 5.0,
    tabHeight: 5.0,
    lipDrop: 6.0,
    lipThickness: 3.0,
    boardGap: 0.3,
    ribThickness: 3.0,
    ribBackHeight: 22.0,
    minimalTail: 12.0,          // 极简模式：侧躺 T 的背板在托板下方延伸量
    minimalRibThickness: 3.0,   // 极简模式：托板下方居中三角加强筋厚度（沿 x）
    hookZ: Object.freeze([8.0, 48.0]), // tab centres above shelf top
    plateTop: 53.0,
});

export const TYPES = Object.freeze([
    {
        id: 'hooks',
        name: '极简挂钩',
        tag: '最省料',
        desc: '侧躺 T 型：左右各一片窄托臂，背板在托板下延伸一点，托板下加一块垂直墙面的居中三角加强筋并向前延伸到物品重心；挂钩居中、无左右挡板。',
    },
    {
        id: 'plates',
        name: '简约双板',
        tag: '均衡',
        desc: '左右各一块较宽的平面托板，中间留空，支撑更稳也更好看。',
    },
    {
        id: 'full',
        name: '全支撑托架',
        tag: '最稳固',
        desc: '一块完整平面的托架，左右加外侧挡边，适合路由器等长期摆放的物品。',
    },
]);

export const DEFAULT_PARAMS = Object.freeze({
    width: 160,
    depth: 130,
    type: 'hooks',
    hookWidth: 20,
    plateWidth: 32,
    plateThickness: 5,
    lipHeight: 8,
    lipThickness: 4,
    slotTolerance: 0.2,
    boardThickness: 5.0,
    sideClearance: 0.5,
    frontClearance: 0.5,
    sideWalls: true,
    supports: true,
});

export const PARAM_LIMITS = Object.freeze({
    width: [40, 320],
    depth: [40, 240],
    hookWidth: [12, 40],
    plateWidth: [18, 60],
    plateThickness: [3, 10],
    lipHeight: [0, 30],
    lipThickness: [2.5, 8],
    slotTolerance: [0.05, 0.6],
    boardThickness: [3, 9],
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const fmtMm = (value) => String(Math.round(value * 10) / 10);

export function normalizeParams(input = {}) {
    const p = { ...DEFAULT_PARAMS, ...input };
    for (const [key, [min, max]] of Object.entries(PARAM_LIMITS)) {
        const value = Number(p[key]);
        p[key] = clamp(Number.isFinite(value) ? value : DEFAULT_PARAMS[key], min, max);
    }
    if (!TYPES.some((t) => t.id === p.type)) p.type = 'hooks';
    p.sideWalls = Boolean(p.sideWalls);
    p.supports = Boolean(p.supports);
    return p;
}

function halfTabWidth(p) {
    return (SKADIS.slotWidth - 2 * p.slotTolerance) / 2;
}

/**
 * Pure arithmetic layout: where the pieces go, how wide they are, support area, warnings.
 * 20 mm lattice rule: slot centres are at (20i, 20k) where i and k have the same parity.
 */
export function computeLayout(input) {
    const p = normalizeParams(input);
    const ts = p.plateThickness;
    const tb = 5.0;
    const lipH = p.lipHeight;
    const lipT = p.lipThickness;
    const hasLip = lipH > 0.01;
    const cs = p.sideClearance;
    const fc = p.frontClearance;
    const boardT = p.boardThickness;
    const halfTab = halfTabWidth(p);
    // 极简挂钩只保留托臂底板 + 最外侧前挡边，不要左右挡板。
    const sideWalls = Boolean(p.sideWalls && p.type !== 'hooks');
    const ribT = sideWalls ? SKADIS.ribThickness : 0;
    const minimalTail = p.type === 'hooks' ? SKADIS.minimalTail : 0;
    const ribRun = p.type === 'hooks' ? p.depth / 2 : 0; // 向外延伸到物品重心（深度中点）
    const backBottom = -ts - minimalTail;
    const itemBackY = tb;
    const yFront = tb + p.depth + fc + (hasLip ? lipT : 0);
    const yLipFront = -(boardT + SKADIS.boardGap);
    const yLipBack = yLipFront - SKADIS.lipThickness;
    const bedZ = -ts;
    const zTop = SKADIS.plateTop;
    // Include the rear foot of the break-away support pillars in the printed bounding depth.
    const footprintDepth = yFront - (yLipBack - 2.2);
    const height = zTop - backBottom;
    const usableDepth = p.depth + fc;
    const warnings = [];

    const layout = {
        params: p,
        constants: {
            ts, tb, lipH, lipT, cs, fc, boardT, halfTab, ribT, sideWalls,
            minimalTail, ribRun, backBottom, itemBackY, yFront, yLipFront, yLipBack,
            bedZ, zTop, footprintDepth, height, usableDepth, ribBackHeight: Math.max(SKADIS.ribBackHeight, lipH),
        },
        sections: [],
        columns: [],
        parts: [],
        warnings,
        stats: {},
    };

    if (p.type === 'full') {
        const innerWidth = p.width + 2 * cs;
        const shelfWidth = innerWidth + 2 * ribT;
        const x0 = -shelfWidth / 2;
        const x1 = shelfWidth / 2;
        const maxAbs = shelfWidth / 2 - 10;
        let columns;
        if (maxAbs < 20) {
            columns = [0];
        } else {
            const dMax = Math.floor(maxAbs / 20) * 20;
            const k = dMax / 20;
            if (k % 2 === 0) {
                columns = dMax >= 80 ? [-dMax, 0, dMax] : [-dMax, dMax];
            } else {
                columns = dMax >= 100 ? [-dMax, -(dMax - 80), dMax - 80, dMax] : [-dMax, dMax];
            }
        }
        columns.sort((a, b) => a - b);
        layout.columns = columns;
        layout.shelfWidth = shelfWidth;
        layout.innerWidth = innerWidth;
        layout.sections.push({
            key: 'full',
            side: 'both',
            xRange: [x0, x1],
            wallSides: sideWalls ? ['left', 'right'] : [],
            columns,
        });
        layout.parts.push({
            key: 'full',
            label: '全支撑托架',
            filename: 'skadis-full-shelf',
            anchorX: 0,
            width: shelfWidth,
            footprintDepth,
            height,
        });
        layout.stats = {
            pieceCount: 1,
            supportArea: innerWidth * usableDepth,
            hooks: columns.length * 2,
            columns: columns.length,
            columnSpan: columns.length > 1 ? columns[columns.length - 1] - columns[0] : 0,
            partWidth: shelfWidth,
            footprintDepth,
            height,
        };
    } else {
        let xIn, xOut, rightRange, leftRange, supportWidth, pieceWidth, column, clamped;
        let inset = null;
        if (p.type === 'hooks') {
            // 极简模式：从物品边缘向内找最近的 20 mm 孔位，托臂以挂钩为中心，整体略窄于物品。
            const requested = p.hookWidth;
            let armW = clamp(requested, 8, Math.max(8, p.width / 2 - 2.5));
            column = 20 * Math.floor((p.width / 2 - armW / 2) / 20 + 1e-9);
            if (column < 20) column = 20; // 左右两列至少相距 40 mm
            armW = Math.min(armW, Math.max(8, 2 * (column - 2.5))); // 左右两件内侧至少留 5 mm
            xIn = column - armW / 2;
            xOut = column + armW / 2;
            rightRange = [-armW / 2, armW / 2];
            leftRange = [-armW / 2, armW / 2];
            supportWidth = armW;
            pieceWidth = armW;
            clamped = armW < requested - 1e-6;
            inset = p.width / 2 - xOut;
            layout.arm = { xIn, xOut, column, supportWidth, pieceWidth, requestedArm: requested, centered: true, inset, clamped };
        } else {
            const requested = p.plateWidth;
            const maxArm = Math.max(8, p.width / 2 + cs - 2.5);
            const armW = clamp(requested, 8, maxArm);
            xOut = p.width / 2 + cs + ribT;
            xIn = xOut - ribT - armW;
            const margin = 1.0;
            const lo = xIn + halfTab + margin;
            const hi = xOut - halfTab - margin;
            const center = (xIn + xOut) / 2;
            const candidates = [];
            for (let k = Math.max(1, Math.ceil(lo / 20)); k <= Math.floor(hi / 20); k++) candidates.push(k * 20);
            if (candidates.length) {
                column = candidates.reduce((best, c) => (Math.abs(c - center) < Math.abs(best - center) ? c : best), candidates[0]);
            } else {
                column = Math.max(20, Math.floor(hi / 20) * 20);
                if (column > hi || column < lo) xIn = Math.min(xIn, column - halfTab - margin);
            }
            supportWidth = xOut - ribT - xIn;
            pieceWidth = xOut - xIn;
            rightRange = [xIn - column, xOut - column];
            leftRange = [-rightRange[1], -rightRange[0]];
            clamped = armW < requested - 1e-6;
            layout.arm = { xIn, xOut, column, supportWidth, pieceWidth, requestedArm: requested, centered: false, clamped };
        }
        layout.columns = [-column, column];
        layout.sections.push({
            key: 'right',
            side: 'right',
            xRange: rightRange,
            wallSides: sideWalls ? ['right'] : [],
            columns: [0],
        });
        layout.sections.push({
            key: 'left',
            side: 'left',
            xRange: leftRange,
            wallSides: sideWalls ? ['left'] : [],
            columns: [0],
        });
        layout.parts.push(
            {
                key: 'left',
                label: '左支架',
                filename: 'skadis-bracket-left',
                anchorX: -column,
                width: pieceWidth,
                footprintDepth,
                height,
            },
            {
                key: 'right',
                label: '右支架',
                filename: 'skadis-bracket-right',
                anchorX: column,
                width: pieceWidth,
                footprintDepth,
                height,
            },
        );
        layout.stats = {
            pieceCount: 2,
            supportArea: 2 * supportWidth * usableDepth,
            supportWidth,
            hooks: 4,
            columns: 2,
            columnSpan: column * 2,
            columnSpacing: column * 2,
            partWidth: pieceWidth,
            footprintDepth,
            height,
            clampedArm: clamped,
        };
        if (p.type === 'hooks' && inset < -0.01) {
            warnings.push(`物品较窄，受 SKÅDIS 20 mm 孔距限制，极简挂钩最内侧孔位仍使两件合计超出物品约 ${fmtMm(-inset * 2)} mm；建议改用「全支撑托架」。`);
        }
    }

    // Print orientation: minimal hooks lie on their side so the T profile + central rib print flat.
    const side = p.type === 'hooks';
    layout.stats.printOrientation = side ? 'side' : 'upright';
    layout.stats.printWidth = side ? layout.stats.footprintDepth : layout.stats.partWidth;
    layout.stats.printDepth = side ? layout.stats.height : layout.stats.footprintDepth;
    layout.stats.printHeight = side ? layout.stats.partWidth : layout.stats.height;

    if (layout.stats.printWidth > 250) {
        warnings.push(`打印件最宽 ${layout.stats.printWidth.toFixed(1)} mm，超过常见 256 mm 热床的稳妥范围；请确认打印平台尺寸，或减小物品宽度/深度后重新生成。`);
    } else if (layout.stats.printDepth > 250) {
        warnings.push(`打印件前后尺寸约 ${layout.stats.printDepth.toFixed(1)} mm，超过常见 256 mm 热床的稳妥范围；请减小物品尺寸或确认打印平台尺寸。`);
    }
    if (p.type !== 'full' && layout.stats.clampedArm) {
        warnings.push(`物品较窄，单侧支撑宽度已自动收窄到 ${layout.stats.supportWidth.toFixed(1)} mm，避免左右两件相碰；窄物品建议优先选「全支撑托架」。`);
    }
    return layout;
}

function roundedRectPoints(width, height, radius, cx = 0, cy = 0, segments = 8) {
    const r = Math.max(0.01, Math.min(radius, width / 2 - 0.01, height / 2 - 0.01));
    const hx = width / 2 - r;
    const hy = height / 2 - r;
    const points = [];
    for (const [x, y, start] of [[hx, hy, 0], [-hx, hy, 90], [-hx, -hy, 180], [hx, -hy, 270]]) {
        for (let i = 0; i <= segments; i++) {
            const a = ((start + (90 * i) / segments) * Math.PI) / 180;
            points.push([cx + x + r * Math.cos(a), cy + y + r * Math.sin(a)]);
        }
    }
    return points;
}

/** Rounded rectangular prism (all 12 edges and 8 corners filleted by r), via intersection of three rounded extrusions. */
function box(x0, y0, z0, x1, y1, z1, r = 1.6) {
    const { CrossSection } = kernel();
    const w = x1 - x0, d = y1 - y0, h = z1 - z0;
    const rr = Math.max(0.01, Math.min(r, w / 2 - 0.01, d / 2 - 0.01, h / 2 - 0.01));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const prismZ = new CrossSection([roundedRectPoints(w, d, rr, cx, cy)]).extrude(h).translate([0, 0, z0]);
    const prismY = new CrossSection([roundedRectPoints(w, h, rr, cx, cz)]).extrude(d).warp((v) => {
        const [a, b, c] = [v[0], v[1], v[2]];
        v[0] = a; v[1] = y1 - c; v[2] = b;
    });
    const prismX = extrudeYZ(roundedRectPoints(d, h, rr, cy, cz), x0, x1);
    return prismZ.intersect(prismY).intersect(prismX);
}

/** Round the corners of a 2D polygon profile (CrossSection offset trick). */
function roundProfile(points, r) {
    const { CrossSection } = kernel();
    return new CrossSection([points])
        .offset(-r, 'Round', 2, 12)
        .offset(2 * r, 'Round', 2, 12)
        .offset(-r, 'Round', 2, 12)
        .simplify(0.01);
}

/** Extrude a polygon or CrossSection drawn in the (y, z) plane across x from x0 to x1. */
function extrudeYZ(profile, x0, x1) {
    const { CrossSection } = kernel();
    const section = Array.isArray(profile) ? new CrossSection([profile]) : profile;
    return section.extrude(x1 - x0).warp((v) => {
        const [a, b, c] = [v[0], v[1], v[2]];
        v[0] = c + x0;
        v[1] = a;
        v[2] = b;
    });
}

function addHook(solids, layout, column, hookZ) {
    const { halfTab, boardT, yLipFront, yLipBack, ts } = layout.constants;
    const tabHalf = SKADIS.tabHeight / 2;
    const neckStartY = yLipFront - 0.5;
    const tabR = Math.min(1.2, halfTab - 0.3, tabHalf - 0.1);
    const lipR = Math.min(1.0, SKADIS.lipThickness / 2 - 0.1, halfTab - 0.3);
    // Neck: passes through the board slot and reaches into the lip behind the board.
    solids.push(box(
        column - halfTab, neckStartY, hookZ - tabHalf,
        column + halfTab, 0.5, hookZ + tabHalf, tabR,
    ));
    // Lip: hangs 6 mm below the tab bottom, 3 mm thick, behind the board.
    solids.push(box(
        column - halfTab, yLipBack, hookZ - tabHalf - SKADIS.lipDrop,
        column + halfTab, yLipFront, hookZ + tabHalf, lipR,
    ));
    void boardT; void ts;
}

function makeSupportPillar(layout, column, hookZ) {
    const { Manifold } = kernel();
    const { halfTab, bedZ, yLipFront, yLipBack } = layout.constants;
    const tabHalf = SKADIS.tabHeight / 2;
    const lipBottom = hookZ - tabHalf - SKADIS.lipDrop;
    const top = lipBottom - 0.2; // one 0.2 mm layer gap: snaps off after printing
    if (top - bedZ < 0.4) return null;
    const bottom = {
        x0: column - 5.0, x1: column + 5.0,
        y0: yLipBack - 2.2, y1: yLipFront + 2.2,
    };
    const head = {
        x0: column - halfTab - 0.3, x1: column + halfTab + 0.3,
        y0: yLipBack - 0.2, y1: yLipFront + 0.2,
    };
    const points = [];
    for (const z of [bedZ, top]) {
        const r = z === bedZ ? bottom : head;
        for (const x of [r.x0, r.x1]) for (const y of [r.y0, r.y1]) points.push([x, y, z]);
    }
    return Manifold.hull(points);
}

function makeSideHookSupport(layout, hookZ, x0) {
    const { Manifold } = kernel();
    const { halfTab, yLipFront, yLipBack } = layout.constants;
    const tabTop = hookZ + SKADIS.tabHeight / 2;
    const lipBottom = hookZ - SKADIS.tabHeight / 2 - SKADIS.lipDrop;
    const topX = -halfTab - 0.2; // 0.2 mm below the hook band in the side-lying print direction
    if (topX - x0 < 0.4) return null;
    const foot = { x: x0, y0: yLipBack - 2.2, y1: 1.5, z0: lipBottom - 2, z1: tabTop + 2 };
    const head = { x: topX, y0: yLipBack - 0.2, y1: 0.2, z0: lipBottom, z1: tabTop - 0.2 };
    const points = [];
    for (const r of [foot, head]) for (const y of [r.y0, r.y1]) for (const z of [r.z0, r.z1]) points.push([r.x, y, z]);
    return Manifold.hull(points);
}

function makeSideRibSupport(layout, x0) {
    const { Manifold } = kernel();
    const { tb, ts, minimalTail, ribRun } = layout.constants;
    const topX = -SKADIS.minimalRibThickness / 2 - 0.2;
    if (topX - x0 < 0.4) return null;
    const zBottom = -ts - minimalTail;
    const foot = { x: x0, y0: tb, y1: tb + Math.min(ribRun, minimalTail + 4), z0: zBottom, z1: -ts + 0.5 };
    // small head strictly inside the triangular rib footprint
    const head = {
        x: topX,
        y0: tb + ribRun * 0.30,
        y1: tb + ribRun * 0.40,
        z0: zBottom + minimalTail * 0.10,
        z1: zBottom + minimalTail * 0.25,
    };
    const points = [];
    for (const r of [foot, head]) for (const y of [r.y0, r.y1]) for (const z of [r.z0, r.z1]) points.push([r.x, y, z]);
    return Manifold.hull(points);
}

function makeSectionSolid(layout, section) {
    const { Manifold } = kernel();
    const { ts, tb, lipH, lipT, yFront, yLipFront, zTop, ribT, ribBackHeight, boardT, backBottom, ribRun, minimalTail } = layout.constants;
    const p = layout.params;
    const [x0, x1] = section.xRange;
    const solids = [];

    // Shelf / arm plate, top surface at z = 0.
    solids.push(box(x0, 0, -ts, x1, yFront, 0, Math.min(2.0, ts / 2 - 0.1)));
    // Back plate: sideways T in minimal mode extends a little below the shelf.
    solids.push(box(x0, 0, backBottom, x1, tb, zTop, Math.min(2.2, tb / 2 - 0.1)));
    // Front lip.
    if (lipH > 0.01) {
        solids.push(box(x0, yFront - lipT, -ts, x1, yFront, lipH, Math.min(1.8, lipT / 2 - 0.1)));
    }
    // 极简模式：托板下方、垂直墙面的居中三角加强筋（沿 x 薄片，只起强化作用，不占用物品空间）。
    if (p.type === 'hooks') {
        const halfRib = SKADIS.minimalRibThickness / 2;
        solids.push(extrudeYZ(roundProfile([
            [tb, backBottom],
            [tb + ribRun, -ts],
            [tb, -ts],
        ], Math.min(1.0, minimalTail / 3)), -halfRib, halfRib));
    }
    // Outer side walls: low lip at the front, sweeping up to a deep gusset at the back.
    if (layout.constants.sideWalls) {
        const profile = roundProfile([
            [tb, -ts],
            [yFront, -ts],
            [yFront, lipH],
            [tb, ribBackHeight],
        ], 1.2);
        for (const side of section.wallSides) {
            if (side === 'right') solids.push(extrudeYZ(profile, x1 - ribT, x1));
            if (side === 'left') solids.push(extrudeYZ(profile, x0, x0 + ribT));
        }
    }
    for (const hookZ of SKADIS.hookZ) {
        for (const column of section.columns) {
            // hook column is local to the section's own x frame
            addHook(solids, layout, column, hookZ);
        }
    }
    void yLipFront; void boardT; void Manifold;
    return Manifold.union(solids);
}

// Convert layout columns to section-local columns:
// full shelf uses absolute x; side pieces use hooks at local x = 0.
function prepareSections(layout) {
    return layout.sections.map((section) => {
        if (layout.params.type === 'full') {
            section.localColumns = section.columns;
        } else {
            // side piece anchor is collapsed into local frame (hook column at 0)
            section.localColumns = [0];
        }
        return section;
    });
}

/**
 * Build all solids for the selected type/parameters.
 * Returns plain mesh data (safe outside Manifold's WASM heap):
 *   { layout, parts: [{ key, label, mesh, supportMeshes, anchorX }] }
 * Side pieces' meshes are in local coordinates around their hook column; place at anchorX for mounting preview.
 */
export function buildBracket(input) {
    const layout = computeLayout(input);
    const sections = prepareSections(layout);
    return build(() => {
        const parts = [];
        for (const meta of layout.parts) {
            const section = sections.find((s) => s.key === meta.key);
            const solid = makeSectionSolid(layout, section);
            const mesh = toMesh(solid);
            const supportMeshes = [];
            if (layout.params.supports) {
                if (layout.params.type === 'hooks') {
                    const [x0] = section.xRange;
                    for (const hookZ of SKADIS.hookZ) {
                        const support = makeSideHookSupport(layout, hookZ, x0);
                        if (support) {
                            supportMeshes.push(toMesh(support));
                            support.delete();
                        }
                    }
                    const ribSupport = makeSideRibSupport(layout, x0);
                    if (ribSupport) {
                        supportMeshes.push(toMesh(ribSupport));
                        ribSupport.delete();
                    }
                } else {
                    for (const hookZ of SKADIS.hookZ) {
                        for (const column of section.localColumns) {
                            const support = makeSupportPillar(layout, column, hookZ);
                            if (support) {
                                supportMeshes.push(toMesh(support));
                                support.delete();
                            }
                        }
                    }
                }
            }
            parts.push({
                key: meta.key,
                label: meta.label,
                filename: meta.filename,
                anchorX: meta.anchorX,
                printOrientation: layout.stats.printOrientation,
                mesh,
                supportMeshes,
            });
        }
        return { layout, parts, boardLattice: boardLatticeFor(layout) };
    });
}

/** Slot centre phase: choose a board lattice that matches the generated hook columns. */
export function boardLatticeFor(layout) {
    const column = layout.columns[0] ?? 0;
    const i = Math.round(column / 20);
    const parity = ((i % 2) + 2) % 2;
    // hook slot centres sit at z = hookZ + 5 = 13 and 53 (same phase for every column)
    const zBase = (((13 - (parity === 1 ? 20 : 0)) % 40) + 40) % 40;
    return { zBase, columnPitch: 20, rowPitch: 40, stagger: 20 };
}
