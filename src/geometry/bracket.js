// Parametric IKEA SKÅDIS pegboard bracket family.
//
// Wall/mount frame used while designing:
//   x = right along the board, y = out from the board front toward the viewer, z = up.
// The shelf's top surface is z = 0. The board front face is y = 0 and the board sits behind it (y < 0).
// Every part is already in its upright print orientation: the shelf/backplate underside (z = -plateThickness)
// sits on the print bed, hooks point backward (-y) and are supported by break-away pillars.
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
    minimalGusset: 14.0,   // 极简模式：托臂向前延长并在背板根部加 45° 三角加强筋
    hookZ: Object.freeze([8.0, 48.0]), // tab centres above shelf top
    plateTop: 53.0,
});

export const TYPES = Object.freeze([
    {
        id: 'hooks',
        name: '极简挂钩',
        tag: '最省料',
        desc: '左右各一片窄托臂底板，向内吸附到就近孔位，挂钩居中、支架略窄于物品；底板前延并带 45° 三角加强筋，只带最外侧前挡边，没有左右挡板。',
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
    // 极简挂钩只保留托臂底板 + 最外侧前挡边，不要左右挡板/加强筋。
    const sideWalls = Boolean(p.sideWalls && p.type !== 'hooks');
    const ribT = sideWalls ? SKADIS.ribThickness : 0;
    const gussetRun = p.type === 'hooks' ? SKADIS.minimalGusset : 0;
    const itemBackY = tb + gussetRun;
    const yFront = itemBackY + p.depth + fc + (hasLip ? lipT : 0);
    const yLipFront = -(boardT + SKADIS.boardGap);
    const yLipBack = yLipFront - SKADIS.lipThickness;
    const bedZ = -ts;
    const zTop = SKADIS.plateTop;
    const footprintDepth = yFront - yLipBack;
    const height = zTop + ts;
    const usableDepth = p.depth + fc;
    const warnings = [];

    const layout = {
        params: p,
        constants: {
            ts, tb, lipH, lipT, cs, fc, boardT, halfTab, ribT, sideWalls,
            gussetRun, itemBackY, yFront, yLipFront, yLipBack,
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

    if (layout.stats.partWidth > 250) {
        warnings.push(`最宽打印件 ${layout.stats.partWidth.toFixed(1)} mm，超过常见 256 mm 热床的稳妥范围；请确认打印平台尺寸，或减小物品宽度后重新生成。`);
    } else if (layout.stats.footprintDepth > 250) {
        warnings.push(`打印件前后尺寸约 ${layout.stats.footprintDepth.toFixed(1)} mm，超过常见 256 mm 热床的稳妥范围；请减小物品深度或确认打印平台尺寸。`);
    }
    if (p.type !== 'full' && layout.stats.clampedArm) {
        warnings.push(`物品较窄，单侧支撑宽度已自动收窄到 ${layout.stats.supportWidth.toFixed(1)} mm，避免左右两件相碰；窄物品建议优先选「全支撑托架」。`);
    }
    return layout;
}

function box(x0, y0, z0, x1, y1, z1) {
    const { Manifold } = kernel();
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
}

/** Extrude a polygon drawn in the (y, z) plane across x from x0 to x1. */
function extrudeYZ(points, x0, x1) {
    const { CrossSection } = kernel();
    const section = new CrossSection([points]);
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
    // Neck: passes through the board slot and reaches into the lip behind the board.
    solids.push(box(
        column - halfTab, neckStartY, hookZ - tabHalf,
        column + halfTab, 0.5, hookZ + tabHalf,
    ));
    // Lip: hangs 6 mm below the tab bottom, 3 mm thick, behind the board.
    solids.push(box(
        column - halfTab, yLipBack, hookZ - tabHalf - SKADIS.lipDrop,
        column + halfTab, yLipFront, hookZ + tabHalf,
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

function makeSectionSolid(layout, section) {
    const { Manifold } = kernel();
    const { ts, tb, lipH, lipT, yFront, yLipFront, zTop, ribT, ribBackHeight, boardT } = layout.constants;
    const p = layout.params;
    const [x0, x1] = section.xRange;
    const solids = [];

    // Shelf / arm plate, top surface at z = 0, underside on the bed.
    solids.push(box(x0, 0, -ts, x1, yFront, 0));
    // Back plate: sits against the board, spans two 40 mm-spaced hook positions.
    solids.push(box(x0, 0, -ts, x1, tb, zTop));
    // Front lip.
    if (lipH > 0.01) {
        solids.push(box(x0, yFront - lipT, -ts, x1, yFront, lipH));
    }
    // 极简模式：没有侧挡板，在背板与托板交界处加一条 45° 三角加强筋（贯穿整个托臂宽度）。
    if (layout.constants.gussetRun > 0) {
        const g = layout.constants.gussetRun;
        solids.push(extrudeYZ([
            [tb, 0],
            [tb + g, 0],
            [tb, g],
        ], x0, x1));
    }
    // Outer side walls: low lip at the front, sweeping up to a deep gusset at the back.
    if (layout.constants.sideWalls) {
        const profile = [
            [tb, -ts],
            [yFront, -ts],
            [yFront, lipH],
            [tb, ribBackHeight],
        ];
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
            parts.push({
                key: meta.key,
                label: meta.label,
                filename: meta.filename,
                anchorX: meta.anchorX,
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
