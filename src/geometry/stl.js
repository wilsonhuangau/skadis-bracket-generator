// STL export helpers: one binary STL per part (with optional built-in break-away supports),
// and a two-up layout that puts the left and right brackets side by side on one print bed.
import { centerOnBed, mergeMeshes, meshBounds, translateMesh } from './kernel.js';

/** Minimal hooks are exported lying on their side: print (X,Y,Z) = (design y, z, x), a proper rotation. */
function orientForPrint(mesh, orientation) {
    if (orientation !== 'side') return mesh;
    const src = mesh.positions;
    const positions = new Float32Array(src.length);
    for (let i = 0; i < src.length; i += 3) {
        positions[i] = src[i + 1];
        positions[i + 1] = src[i + 2];
        positions[i + 2] = src[i];
    }
    return { ...mesh, positions, bounds: meshBounds({ positions }) };
}

function partMesh(part, includeSupports) {
    const list = includeSupports && part.supportMeshes.length
        ? [part.mesh, ...part.supportMeshes]
        : [part.mesh];
    return orientForPrint(mergeMeshes(list), part.printOrientation);
}

export function exportPartMesh(part, includeSupports = true) {
    return centerOnBed(partMesh(part, includeSupports));
}

/** Two parts centered on one bed, separated by `gap` mm along the bed's wider layout axis. */
export function exportTwoUpMesh(leftPart, rightPart, gap = 6, includeSupports = true) {
    const left = exportPartMesh(leftPart, includeSupports);
    const right = exportPartMesh(rightPart, includeSupports);
    const wl = left.bounds.max[0] - left.bounds.min[0];
    const wr = right.bounds.max[0] - right.bounds.min[0];
    const dl = left.bounds.max[1] - left.bounds.min[1];
    const dr = right.bounds.max[1] - right.bounds.min[1];
    const side = leftPart.printOrientation === 'side';
    const a = side
        ? translateMesh(left, [0, -(gap / 2 + dl / 2), 0])
        : translateMesh(left, [-(gap / 2 + wl / 2), 0, 0]);
    const b = side
        ? translateMesh(right, [0, gap / 2 + dr / 2, 0])
        : translateMesh(right, [gap / 2 + wr / 2, 0, 0]);
    return centerOnBed(mergeMeshes([a, b]));
}

function facetNormal(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
}

export function meshToBinarySTL(mesh, headerText = 'SKADIS Bracket Generator') {
    const { positions, indices } = mesh;
    const facets = indices.length / 3;
    const buffer = new ArrayBuffer(84 + facets * 50);
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const header = new TextEncoder().encode(headerText).slice(0, 80);
    bytes.set(header, 0);
    view.setUint32(80, facets, true);
    let offset = 84;
    const verts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 0; t < facets; t++) {
        for (let k = 0; k < 3; k++) {
            const i = indices[t * 3 + k] * 3;
            verts[k][0] = positions[i];
            verts[k][1] = positions[i + 1];
            verts[k][2] = positions[i + 2];
        }
        const n = facetNormal(verts[0], verts[1], verts[2]);
        for (const value of n) { view.setFloat32(offset, value, true); offset += 4; }
        for (let k = 0; k < 3; k++) {
            for (let j = 0; j < 3; j++) { view.setFloat32(offset, verts[k][j], true); offset += 4; }
        }
        offset += 2;
    }
    return new Uint8Array(buffer);
}

export function filenameFor(part, params, suffix = '') {
    const base = part.filename ?? `skadis-${part.key}`;
    return `${base}-${Math.round(params.width)}x${Math.round(params.depth)}${suffix}.stl`;
}
