import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BOARD = {
    xMin: -380, xMax: 380,
    zMin: -360, zMax: 440,
    width: 760, height: 800,
    thickness: 5,
};
const CANVAS_PX_PER_MM = 2;

export function createPreview(container) {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 1, 3000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 180;
    controls.maxDistance = 1400;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI * 0.495;

    // --- Lights ---
    const hemi = new THREE.HemisphereLight(0xffffff, 0xb7c2d1, 1.12);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5e4, 2.15);
    key.position.set(-240, 420, -360);
    key.target.position.set(0, 20, -55);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -360;
    key.shadow.camera.right = 360;
    key.shadow.camera.top = 360;
    key.shadow.camera.bottom = -360;
    key.shadow.camera.near = 20;
    key.shadow.camera.far = 1300;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    scene.add(key.target);
    const fill = new THREE.DirectionalLight(0xcfe2ff, 0.72);
    fill.position.set(340, 130, -170);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.35);
    rim.position.set(60, 240, 240);
    scene.add(rim);

    // --- Pegboard ---
    // Two alpha-cut planes 5 mm apart: slots are real see-through holes from both sides,
    // so the board works when viewed from the back as well as from the front.
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = Math.round(BOARD.width * CANVAS_PX_PER_MM);
    boardCanvas.height = Math.round(BOARD.height * CANVAS_PX_PER_MM);
    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = boardCanvas.width;
    alphaCanvas.height = boardCanvas.height;
    const boardTexture = new THREE.CanvasTexture(boardCanvas);
    boardTexture.colorSpace = THREE.SRGBColorSpace;
    boardTexture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const alphaTexture = new THREE.CanvasTexture(alphaCanvas);
    alphaTexture.anisotropy = boardTexture.anisotropy;
    // Planes are rotated 180° around Y to face the front camera; flip U so textures align with world x.
    for (const texture of [boardTexture, alphaTexture]) {
        texture.center.set(0.5, 0.5);
        texture.repeat.x = -1;
    }

    const boardCenterZ = (BOARD.zMin + BOARD.zMax) / 2;
    const boardMat = new THREE.MeshStandardMaterial({
        map: boardTexture,
        alphaMap: alphaTexture,
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
        color: 0xffffff,
    });
    const boardGeo = new THREE.PlaneGeometry(BOARD.width, BOARD.height);
    const boardFront = new THREE.Mesh(boardGeo, boardMat);
    boardFront.rotation.y = Math.PI;
    boardFront.position.set(0, boardCenterZ, -0.02);
    boardFront.receiveShadow = true;
    scene.add(boardFront);

    const boardBack = new THREE.Mesh(boardGeo, boardMat);
    boardBack.rotation.y = Math.PI;
    boardBack.position.set(0, boardCenterZ, BOARD.thickness);
    boardBack.receiveShadow = true;
    scene.add(boardBack);

    // Thin perimeter rim so the 5 mm board thickness reads at the edges.
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd8bf8f, roughness: 0.9 });
    const edgeDepth = BOARD.thickness + 0.02;
    const edgeZ = (BOARD.thickness - 0.02) / 2;
    const edgeT = 0.6;
    for (const x of [BOARD.xMin, BOARD.xMax]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(edgeT, BOARD.height, edgeDepth), edgeMat);
        strip.position.set(x, boardCenterZ, edgeZ);
        scene.add(strip);
    }
    for (const z of [BOARD.zMin, BOARD.zMax]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(BOARD.width, edgeT, edgeDepth), edgeMat);
        strip.position.set(0, z, edgeZ);
        scene.add(strip);
    }

    // --- Bracket group ---
    const bracketGroup = new THREE.Group();
    scene.add(bracketGroup);
    const bracketMaterial = new THREE.MeshStandardMaterial({
        color: 0x1f6fc6,
        roughness: 0.4,
        metalness: 0.06,
    });

    // --- Item ghost ---
    const itemGroup = new THREE.Group();
    scene.add(itemGroup);
    const itemMaterial = new THREE.MeshPhysicalMaterial({
        color: 0xffae55,
        roughness: 0.22,
        metalness: 0.0,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
    });
    const itemEdgeMaterial = new THREE.LineBasicMaterial({
        color: 0xe28a2d,
        transparent: true,
        opacity: 0.62,
    });

    let lastZBase = null;
    let currentLayout = null;
    let framedLayoutKey = null;
    let userHasOrbited = false;
    let boardTransparent = false;
    let modelTransparent = false;
    controls.addEventListener('start', () => { userHasOrbited = true; });

    function applyTransparency() {
        // Board wood becomes translucent from both sides; alpha-cut slots stay open.
        boardMat.transparent = boardTransparent;
        boardMat.opacity = boardTransparent ? 0.3 : 1;
        // In Three.js alphaTest compares against opacity * alphaMap; lower it in translucent mode
        // so 0.3-opacity wood passes while alphaMap=0 slots are still cut out.
        boardMat.alphaTest = boardTransparent ? 0.02 : 0.5;
        boardMat.depthWrite = !boardTransparent;
        boardMat.needsUpdate = true;
        boardFront.receiveShadow = !boardTransparent;
        boardBack.receiveShadow = !boardTransparent;
        edgeMat.transparent = boardTransparent;
        edgeMat.opacity = boardTransparent ? 0.3 : 1;
        edgeMat.depthWrite = !boardTransparent;
        edgeMat.needsUpdate = true;
        // Model: all bracket meshes share one material.
        bracketMaterial.transparent = modelTransparent;
        bracketMaterial.opacity = modelTransparent ? 0.32 : 1;
        bracketMaterial.depthWrite = !modelTransparent;
        bracketMaterial.side = modelTransparent ? THREE.DoubleSide : THREE.FrontSide;
        bracketMaterial.needsUpdate = true;
    }

    function drawBoard(zBase) {
        const ctx = boardCanvas.getContext('2d');
        const actx = alphaCanvas.getContext('2d');
        const W = boardCanvas.width;
        const H = boardCanvas.height;
        const px = (x) => ((x - BOARD.xMin) / (BOARD.xMax - BOARD.xMin)) * W;
        const py = (z) => (1 - (z - BOARD.zMin) / (BOARD.zMax - BOARD.zMin)) * H;

        // Warm birch base with subtle grain
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#efddb9');
        bg.addColorStop(0.55, '#e9d2a7');
        bg.addColorStop(1, '#e2c794');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        // alphaMap: white = solid wood, black = through-slot
        actx.fillStyle = '#ffffff';
        actx.fillRect(0, 0, W, H);

        // deterministic soft wood grain
        let seed = 20260311;
        const rnd = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < 95; i++) {
            const x = rnd() * W;
            const alpha = 0.025 + rnd() * 0.045;
            ctx.strokeStyle = rnd() > 0.45 ? `rgba(122,86,44,${alpha})` : `rgba(255,246,224,${alpha * 1.15})`;
            ctx.lineWidth = 1 + rnd() * 2.2;
            ctx.beginPath();
            const drift = (rnd() - 0.5) * 18;
            ctx.moveTo(x, 0);
            ctx.bezierCurveTo(x + drift, H * 0.3, x - drift * 0.8, H * 0.68, x + drift * 0.5, H);
            ctx.stroke();
        }
        // gentle edge vignette
        const vg = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.22, W * 0.5, H * 0.5, W * 0.75);
        vg.addColorStop(0, 'rgba(255,255,255,0)');
        vg.addColorStop(1, 'rgba(92,62,28,0.13)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);

        // Skadis stadium slots: x = 20i, z = zBase + (i odd ? 20 : 0) + 40j
        const slotW = 5 * CANVAS_PX_PER_MM;
        const slotH = 15 * CANVAS_PX_PER_MM;
        const r = slotW / 2;
        const firstI = Math.floor(BOARD.xMin / 20) - 1;
        const lastI = Math.ceil(BOARD.xMax / 20) + 1;
        for (let i = firstI; i <= lastI; i++) {
            const x = i * 20;
            const parity = ((i % 2) + 2) % 2;
            const offset = parity === 1 ? 20 : 0;
            const firstJ = Math.floor((BOARD.zMin - zBase - offset) / 40) - 1;
            const lastJ = Math.ceil((BOARD.zMax - zBase - offset) / 40) + 1;
            for (let j = firstJ; j <= lastJ; j++) {
                const z = zBase + offset + 40 * j;
                const cx = px(x);
                const cy = py(z);
                // soft lit rim around each opening; the interior is cut out by the alphaMap
                ctx.strokeStyle = 'rgba(92,68,42,0.5)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.roundRect(cx - slotW / 2 - 0.6, cy - slotH / 2 - 0.6, slotW + 1.2, slotH + 1.2, r + 0.6);
                ctx.stroke();
                ctx.strokeStyle = 'rgba(255,248,231,0.55)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.roundRect(cx - slotW / 2 + 0.4, cy - slotH / 2 + 0.4, slotW - 0.8, slotH - 0.8, Math.max(0.5, r - 0.4));
                ctx.stroke();
                actx.fillStyle = '#000000';
                actx.beginPath();
                actx.roundRect(cx - slotW / 2, cy - slotH / 2, slotW, slotH, r);
                actx.fill();
            }
        }
        boardTexture.needsUpdate = true;
        alphaTexture.needsUpdate = true;
        lastZBase = zBase;
    }

    function disposeGroup(group) {
        for (const child of [...group.children]) {
            group.remove(child);
            if (child.geometry) child.geometry.dispose();
        }
    }

    function meshToGeometry(mesh, anchorX) {
        const src = mesh.positions;
        const positions = new Float32Array(src.length);
        for (let i = 0; i < src.length; i += 3) {
            const gx = src[i] + anchorX;
            const gy = src[i + 1];
            const gz = src[i + 2];
            positions[i] = gx;
            positions[i + 1] = gz;
            positions[i + 2] = -gy;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        return geometry;
    }

    function updateItem(layout) {
        disposeGroup(itemGroup);
        const p = layout.params;
        const itemBack = layout.constants.itemBackY;
        const itemH = Math.min(42, Math.max(22, p.depth * 0.27));
        const geo = new THREE.BoxGeometry(p.width, itemH, p.depth);
        const mesh = new THREE.Mesh(geo, itemMaterial);
        mesh.position.set(0, itemH / 2, -(itemBack + p.depth / 2));
        mesh.castShadow = false;
        itemGroup.add(mesh);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), itemEdgeMaterial);
        edges.position.copy(mesh.position);
        itemGroup.add(edges);
    }

    function fitCamera(layout = currentLayout, force = true) {
        if (!layout) return;
        if (!force && userHasOrbited) return;
        const p = layout.params;
        const d = layout.constants.footprintDepth;
        const assemblyWidth = p.type === 'full'
            ? layout.shelfWidth
            : Math.abs(layout.columns[0]) * 2 + layout.stats.partWidth;
        const assemblyDepth = layout.constants.yFront + Math.abs(layout.constants.yLipBack);
        const R = 0.5 * Math.hypot(assemblyWidth, assemblyDepth, 68) + 6;
        const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
        const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
        const half = Math.min(vHalf, hHalf);
        const dist = THREE.MathUtils.clamp((R / Math.max(0.12, Math.sin(half))) * 1.08, 320, 1400);
        const target = new THREE.Vector3(
            0,
            24,
            -(layout.constants.yFront + layout.constants.yLipBack) * 0.5,
        );
        const dir = new THREE.Vector3(0.44, 0.37, -0.82).normalize();
        camera.position.copy(target).addScaledVector(dir, dist);
        controls.target.copy(target);
        controls.minDistance = Math.max(150, dist * 0.42);
        controls.maxDistance = Math.max(900, dist * 2.2);
        controls.update();
        userHasOrbited = false;
        framedLayoutKey = `${p.width}|${p.depth}|${p.type}`;
    }

    function update(result, { fit = false } = {}) {
        const layout = result.layout;
        currentLayout = layout;
        const zBase = result.boardLattice.zBase;
        if (lastZBase !== zBase) drawBoard(zBase);

        disposeGroup(bracketGroup);
        for (const part of result.parts) {
            const geometry = meshToGeometry(part.mesh, part.anchorX);
            const mesh = new THREE.Mesh(geometry, bracketMaterial);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            bracketGroup.add(mesh);
        }
        updateItem(layout);
        if (fit) fitCamera(layout, true);
        else fitCamera(layout, false);
    }

    function resetView() {
        fitCamera(currentLayout, true);
    }

    function setAutoRotate(enabled) {
        controls.autoRotate = enabled;
        controls.autoRotateSpeed = 1.1;
    }

    function setBoardTransparent(enabled) {
        boardTransparent = Boolean(enabled);
        applyTransparency();
    }

    function setModelTransparent(enabled) {
        modelTransparent = Boolean(enabled);
        applyTransparency();
    }

    function resize() {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(() => resize());
    ro.observe(container);

    renderer.setAnimationLoop(() => {
        controls.update();
        renderer.render(scene, camera);
    });

    // initial guess until first update(fit)
    camera.position.set(200, 160, -430);
    controls.target.set(0, 28, -45);
    controls.update();

    return {
        update,
        resetView,
        setAutoRotate,
        setBoardTransparent,
        setModelTransparent,
    };
}
