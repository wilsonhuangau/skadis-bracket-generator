// Thin wrapper around Manifold-3D (WASM): tracks allocated objects and frees them after each build,
// and converts solids to plain typed-array meshes so nothing leaks across live parameter updates.
let wasm = null;
let tracked = null;

/** Pass the loaded manifold-3d module (browser main.js / Node verify script decides how to load the WASM). */
export function initKernel(module) {
    if (wasm) return wasm;
    module.setup();
    wasm = module;
    wrapAllocations(wasm.Manifold, [
        'cube', 'cylinder', 'sphere', 'extrude', 'union', 'difference', 'intersection',
        'compose', 'ofMesh', 'hull',
    ], [
        'add', 'subtract', 'intersect', 'translate', 'rotate', 'scale', 'mirror', 'transform',
        'warp', 'hull', 'decompose', 'simplify', 'trimByPlane',
    ]);
    wrapAllocations(wasm.CrossSection, [
        'square', 'circle', 'union', 'difference', 'intersection', 'hull', 'compose', 'ofPolygons',
    ], [
        'add', 'subtract', 'intersect', 'translate', 'rotate', 'scale', 'mirror', 'offset',
        'simplify', 'hull', 'extrude', 'decompose', 'transform', 'warp',
    ]);
    return wasm;
}

export function kernel() {
    if (!wasm) throw new Error('Geometry kernel is not initialized');
    return wasm;
}

/** Run fn, then free every Manifold/CrossSection object created inside it. */
export function build(fn) {
    const previous = tracked;
    tracked = new Set();
    try {
        return fn(kernel());
    } finally {
        for (const object of tracked) {
            try { object.delete(); } catch { /* already freed */ }
        }
        tracked = previous;
    }
}

/** Keep an object alive only until the current build() ends. */
export function keep(object) {
    if (tracked) tracked.add(object);
    return object;
}

function wrapAllocations(Class, statics, methods) {
    const remember = (result) => {
        if (Array.isArray(result)) {
            result.forEach((item) => tracked?.add(item));
        } else if (tracked && result && typeof result.delete === 'function') {
            tracked.add(result);
        }
        return result;
    };
    for (const name of statics) {
        const original = Class[name];
        if (typeof original !== 'function') continue;
        Class[name] = function (...args) { return remember(original.apply(this, args)); };
    }
    for (const name of methods) {
        const original = Class.prototype[name];
        if (typeof original !== 'function') continue;
        Class.prototype[name] = function (...args) { return remember(original.apply(this, args)); };
    }
}

/** Convert a Manifold solid to a plain mesh. */
export function toMesh(solid) {
    const mesh = solid.getMesh();
    const stride = mesh.numProp;
    const count = mesh.vertProperties.length / stride;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        positions[i * 3] = mesh.vertProperties[i * stride];
        positions[i * 3 + 1] = mesh.vertProperties[i * stride + 1];
        positions[i * 3 + 2] = mesh.vertProperties[i * stride + 2];
    }
    const indices = new Uint32Array(mesh.triVerts);
    const box = solid.boundingBox();
    return {
        positions,
        indices,
        bounds: { min: [...box.min], max: [...box.max] },
        volume: solid.volume(),
        components: solid.decompose().length,
        triangles: indices.length / 3,
    };
}

export function meshBounds(mesh) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const p = mesh.positions;
    for (let i = 0; i < p.length; i += 3) {
        for (let k = 0; k < 3; k++) {
            const value = p[i + k];
            if (value < min[k]) min[k] = value;
            if (value > max[k]) max[k] = value;
        }
    }
    return { min, max };
}

/** Translate a mesh, returning a new mesh. */
export function translateMesh(mesh, [dx, dy, dz]) {
    const positions = new Float32Array(mesh.positions.length);
    for (let i = 0; i < positions.length; i += 3) {
        positions[i] = mesh.positions[i] + dx;
        positions[i + 1] = mesh.positions[i + 1] + dy;
        positions[i + 2] = mesh.positions[i + 2] + dz;
    }
    return {
        ...mesh,
        positions,
        bounds: {
            min: [mesh.bounds.min[0] + dx, mesh.bounds.min[1] + dy, mesh.bounds.min[2] + dz],
            max: [mesh.bounds.max[0] + dx, mesh.bounds.max[1] + dy, mesh.bounds.max[2] + dz],
        },
    };
}

/** Center a mesh on x/y and set its lowest point on z = 0 (ready for the slicer). */
export function centerOnBed(mesh) {
    const b = meshBounds(mesh);
    return translateMesh(mesh, [
        -(b.min[0] + b.max[0]) / 2,
        -(b.min[1] + b.max[1]) / 2,
        -b.min[2],
    ]);
}

/** Join several meshes into one geometry (multiple shells are valid in a single STL). */
export function mergeMeshes(meshes) {
    const totalPositions = meshes.reduce((sum, m) => sum + m.positions.length, 0);
    const totalIndices = meshes.reduce((sum, m) => sum + m.indices.length, 0);
    const positions = new Float32Array(totalPositions);
    const indices = new Uint32Array(totalIndices);
    let po = 0;
    let io = 0;
    let vo = 0;
    for (const mesh of meshes) {
        positions.set(mesh.positions, po);
        for (let i = 0; i < mesh.indices.length; i++) indices[io + i] = mesh.indices[i] + vo;
        po += mesh.positions.length;
        io += mesh.indices.length;
        vo += mesh.positions.length / 3;
    }
    return { positions, indices, bounds: meshBounds({ positions }) };
}
