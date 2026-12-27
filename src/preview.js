import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOARD, WALL_COLORS, snapWallMount } from './wall.js';
import { CABLE_COLORS, normalizeWaypoint } from './cable.js';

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
    const camera = new THREE.PerspectiveCamera(32, width / height, 1, 5000);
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

    // --- Single-item preview groups ---
    const bracketGroup = new THREE.Group();
    scene.add(bracketGroup);
    const bracketMaterial = new THREE.MeshStandardMaterial({
        color: 0x1f6fc6,
        roughness: 0.4,
        metalness: 0.06,
    });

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

    // --- Wall-simulation groups ---
    const wallRoot = new THREE.Group();
    wallRoot.visible = false;
    scene.add(wallRoot);
    const wallEntries = new Map(); // id -> { group, ghostMat, edges, layout, zBase }
    let wallMode = false;
    let wallBoardZBase = null;
    let selectedWallId = null;

    // --- Cable simulation ---
    const cableRoot = new THREE.Group();
    const waypointRoot = new THREE.Group();
    cableRoot.visible = false;
    waypointRoot.visible = false;
    scene.add(cableRoot);
    scene.add(waypointRoot);
    const cableMaterials = new Map();
    const waypointGeometry = new THREE.SphereGeometry(1, 16, 12);
    const waypointMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.3,
        roughness: 0.35,
        metalness: 0.04,
    });
    const waypointSelectedMaterial = new THREE.MeshStandardMaterial({
        color: 0xfff1a6,
        emissive: 0xf0b400,
        emissiveIntensity: 0.72,
        roughness: 0.3,
        metalness: 0.04,
    });
    // Invisible, non-rendering tubes make the thin cables easy to click.
    const cableHitMaterial = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
    });
    let cableVisible = false;
    let selectedCableId = null;
    let connectMode = false;
    let connectStartId = null;

    function cableMaterial(index) {
        if (!cableMaterials.has(index)) {
            cableMaterials.set(index, new THREE.MeshStandardMaterial({
                color: new THREE.Color(CABLE_COLORS[index % CABLE_COLORS.length]),
                emissive: new THREE.Color(CABLE_COLORS[index % CABLE_COLORS.length]),
                emissiveIntensity: 0.16,
                roughness: 0.3,
                metalness: 0.04,
            }));
        }
        return cableMaterials.get(index);
    }

    function addCableSegment(a, b, radius, material, cableId = null) {
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = dir.length();
        if (len < 1e-6) return;
        const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 10), material);
        cylinder.position.copy(a).addScaledVector(dir, 0.5);
        cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        cylinder.castShadow = true;
        cableRoot.add(cylinder);
        for (const p of [a, b]) {
            const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), material);
            joint.position.copy(p);
            cableRoot.add(joint);
        }
        if (cableId != null) {
            const hit = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, len, 6), cableHitMaterial);
            hit.position.copy(cylinder.position);
            hit.quaternion.copy(cylinder.quaternion);
            hit.userData.cableId = cableId;
            cableRoot.add(hit);
        }
    }

    function updateCables(route) {
        disposeGroup(cableRoot);
        disposeGroup(waypointRoot, waypointGeometry);
        const hasSegments = Boolean(route?.segments?.length);
        cableRoot.visible = wallMode && cableVisible && hasSegments;
        waypointRoot.visible = wallMode && cableVisible && Boolean(route?.connections?.length);
        if (!cableRoot.visible && !waypointRoot.visible) return;
        const y = -9; // design y = 9 mm out from board front
        if (route) {
            for (const seg of route.segments ?? []) {
                const a = new THREE.Vector3(seg.a.x, seg.a.z, y);
                const b = new THREE.Vector3(seg.b.x, seg.b.z, y);
                const selected = seg.cableId === selectedCableId;
                addCableSegment(a, b, selected ? 2.8 : 2.1, cableMaterial(seg.colorIndex), seg.cableId);
            }
            for (const conn of route.connections ?? []) {
                const selected = conn.id === selectedCableId;
                (conn.waypoints ?? []).forEach((wp, index) => {
                    const mesh = new THREE.Mesh(
                        waypointGeometry,
                        selected ? waypointSelectedMaterial : waypointMaterial,
                    );
                    mesh.position.set(wp.x, wp.z, y);
                    mesh.scale.setScalar(selected ? 5.6 : 4.0);
                    mesh.userData.waypointCableId = conn.id;
                    mesh.userData.waypointIndex = index;
                    waypointRoot.add(mesh);
                });
            }
        }
    }

    function setCableVisible(enabled) {
        cableVisible = Boolean(enabled);
        if (!cableVisible) {
            cableRoot.visible = false;
            waypointRoot.visible = false;
        } else if (wallMode) {
            cableRoot.visible = cableRoot.children.length > 0;
            waypointRoot.visible = waypointRoot.children.length > 0;
        }
    }

    function setCableSelection(id) {
        selectedCableId = id ?? null;
    }

    function setConnectMode(enabled) {
        connectMode = Boolean(enabled);
        if (!connectMode) connectStartId = null;
        renderer.domElement.style.cursor = connectMode ? 'crosshair' : '';
        applyWallSelection();
    }

    function setConnectStart(id) {
        connectStartId = id ?? null;
        applyWallSelection();
    }

    let lastZBase = null;
    let currentLayout = null;
    let userHasOrbited = false;
    let boardTransparent = false;
    let modelTransparent = false;
    controls.addEventListener('start', () => { userHasOrbited = true; });

    const wallHandlers = {
        onSelect: null,
        onMove: null,
        onMoveEnd: null,
    };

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
        // alphaMap: white = solid wood, black = through-slot; board outer corners R8.3 like SKÅDIS
        actx.fillStyle = '#000000';
        actx.fillRect(0, 0, W, H);
        actx.fillStyle = '#ffffff';
        actx.beginPath();
        actx.roundRect(0, 0, W, H, 8.3 * CANVAS_PX_PER_MM);
        actx.fill();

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

    function disposeGroup(group, skipGeometry = null) {
        for (const child of [...group.children]) {
            group.remove(child);
            if (child.geometry && child.geometry !== skipGeometry) child.geometry.dispose();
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
        const itemH = p.itemHeight;
        const geo = new RoundedBoxGeometry(p.width, itemH, p.depth, 4, 4);
        const mesh = new THREE.Mesh(geo, itemMaterial);
        mesh.position.set(0, itemH / 2, -(itemBack + p.depth / 2));
        mesh.castShadow = false;
        itemGroup.add(mesh);
    }

    function fitCamera(layout = currentLayout, force = true) {
        if (!layout) return;
        if (!force && userHasOrbited) return;
        const p = layout.params;
        const assemblyWidth = p.type === 'full'
            ? layout.shelfWidth
            : Math.abs(layout.columns[0]) * 2 + layout.stats.partWidth;
        const assemblyDepth = layout.constants.yFront + Math.abs(layout.constants.yLipBack);
        const R = 0.5 * Math.hypot(assemblyWidth, assemblyDepth, Math.max(68, p.itemHeight + 12)) + 6;
        const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
        const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
        const half = Math.min(vHalf, hHalf);
        const dist = THREE.MathUtils.clamp((R / Math.max(0.12, Math.sin(half))) * 1.08, 320, 1600);
        const target = new THREE.Vector3(
            0,
            Math.min(24 + p.itemHeight * 0.25, 120),
            -(layout.constants.yFront + layout.constants.yLipBack) * 0.5,
        );
        const dir = new THREE.Vector3(0.44, 0.37, -0.82).normalize();
        camera.position.copy(target).addScaledVector(dir, dist);
        controls.target.copy(target);
        controls.minDistance = Math.max(150, dist * 0.42);
        controls.maxDistance = Math.max(1200, dist * 2.2);
        controls.update();
        userHasOrbited = false;
    }

    function fitWallCamera() {
        const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
        const tanV = Math.tan(vHalf);
        const distV = (BOARD.height / 2 + 30) / tanV;
        const distH = (BOARD.width / 2 + 30) / (tanV * Math.max(0.2, camera.aspect));
        const dist = THREE.MathUtils.clamp(Math.max(distV, distH) * 1.06, 520, 2600);
        const target = new THREE.Vector3(0, 40, -44);
        const dir = new THREE.Vector3(0.2, 0.14, -0.97).normalize();
        camera.position.copy(target).addScaledVector(dir, dist);
        controls.target.copy(target);
        controls.minDistance = 220;
        controls.maxDistance = Math.max(900, dist * 1.9);
        controls.update();
        userHasOrbited = false;
    }

    /* --------------------------------------------------------------- */
    /*  Wall-simulation items                                           */
    /* --------------------------------------------------------------- */

    function wallColorFor(item) {
        const index = ((item.colorIndex ?? 0) % WALL_COLORS.length + WALL_COLORS.length) % WALL_COLORS.length;
        return WALL_COLORS[index];
    }

    function disposeWallEntry(entry) {
        wallRoot.remove(entry.group);
        entry.group.traverse((child) => {
            // THREE.Sprite shares one global geometry; disposing it would break all other labels.
            if (child.geometry && !child.isSprite) child.geometry.dispose();
            if (child.material && child.material !== bracketMaterial) child.material.dispose();
        });
        if (entry.labelTexture) entry.labelTexture.dispose();
    }

    function drawWallLabel(entry, text, accent = false) {
        const label = String(text ?? '').trim() || ' ';
        entry.label = label;
        const ctx = entry.labelCanvas.getContext('2d');
        const W = entry.labelCanvas.width;
        const H = entry.labelCanvas.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.strokeStyle = accent ? '#0a65b5' : entry.color;
        ctx.lineWidth = accent ? 6 : 4;
        ctx.beginPath();
        ctx.roundRect(10, 10, W - 20, H - 20, 30);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = entry.color;
        ctx.beginPath();
        ctx.arc(46, H / 2, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#243a4f';
        ctx.font = '600 44px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 74, H / 2 + 2, W - 100);
        const measured = Math.max(70, ctx.measureText(label).width);
        const worldW = THREE.MathUtils.clamp(90 + measured * 0.32, 104, 250);
        const worldH = worldW * (H / W);
        entry.labelSprite.scale.set(worldW, worldH, 1);
        const p = entry.layout.params;
        entry.labelSprite.position.set(
            0,
            p.itemHeight + worldH / 2 + 14,
            -(entry.layout.constants.itemBackY + p.depth / 2),
        );
        entry.labelTexture.needsUpdate = true;
    }

    function setWallItemLabel(id, label) {
        const entry = wallEntries.get(id);
        if (!entry) return;
        drawWallLabel(entry, label, entry.labelAccent);
    }

    function applyWallSelection() {
        for (const [id, entry] of wallEntries) {
            const selected = id === selectedWallId;
            const start = connectMode && id === connectStartId;
            entry.ghostMat.opacity = selected ? 0.46 : start ? 0.38 : 0.2;
            entry.ghostMat.needsUpdate = true;
            entry.edges.visible = selected || start;
            entry.edges.material.color.set(start ? 0x1e9e8b : 0x0a65b5);
            const accent = selected || start;
            if (accent !== entry.labelAccent) {
                entry.labelAccent = accent;
                drawWallLabel(entry, entry.label, accent);
            }
        }
    }

    function buildWallEntry(item) {
        const group = new THREE.Group();
        group.userData.wallItemId = item.id;
        const layout = item.result.layout;
        const p = layout.params;

        for (const part of item.result.parts) {
            const geometry = meshToGeometry(part.mesh, part.anchorX);
            const mesh = new THREE.Mesh(geometry, bracketMaterial);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
        }

        const ghostMat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(wallColorFor(item)),
            roughness: 0.26,
            metalness: 0.0,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
            clearcoat: 0.35,
            clearcoatRoughness: 0.35,
        });
        const itemBack = layout.constants.itemBackY;
        const itemGeo = new RoundedBoxGeometry(p.width, p.itemHeight, p.depth, 4, 4);
        const ghost = new THREE.Mesh(itemGeo, ghostMat);
        ghost.position.set(0, p.itemHeight / 2, -(itemBack + p.depth / 2));
        ghost.castShadow = false;
        group.add(ghost);

        const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(p.width + 2, p.itemHeight + 2, p.depth + 2));
        const edgesMat = new THREE.LineBasicMaterial({ color: 0x0a65b5, transparent: true, opacity: 0.9 });
        const edges = new THREE.LineSegments(edgesGeo, edgesMat);
        edges.position.copy(ghost.position);
        edges.visible = false;
        group.add(edges);

        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = 512;
        labelCanvas.height = 128;
        const labelTexture = new THREE.CanvasTexture(labelCanvas);
        labelTexture.colorSpace = THREE.SRGBColorSpace;
        const labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: labelTexture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            toneMapped: false,
        }));
        labelSprite.renderOrder = 10;
        group.add(labelSprite);

        group.position.set(item.x, item.z, 0);
        const color = wallColorFor(item);
        const entry = {
            group,
            ghostMat,
            edges,
            layout,
            color,
            labelCanvas,
            labelTexture,
            labelSprite,
            label: '',
            labelAccent: false,
            zBase: item.result.boardLattice.zBase,
        };
        drawWallLabel(entry, item.label ?? '');
        return entry;
    }

    function upsertWallItem(item) {
        selectedWallId = selectedWallId ?? item.id;
        const old = wallEntries.get(item.id);
        if (old) {
            disposeWallEntry(old);
            wallEntries.delete(item.id);
        }
        const entry = buildWallEntry(item);
        wallEntries.set(item.id, entry);
        wallRoot.add(entry.group);
        if (wallMode && wallBoardZBase === null) {
            wallBoardZBase = entry.zBase;
            drawBoard(wallBoardZBase);
        }
        applyWallSelection();
    }

    function removeWallItem(id) {
        const entry = wallEntries.get(id);
        if (!entry) return;
        disposeWallEntry(entry);
        wallEntries.delete(id);
        if (connectStartId === id) connectStartId = null;
        if (wallEntries.size === 0) wallBoardZBase = null;
        applyWallSelection();
    }

    function clearWallItems() {
        for (const entry of wallEntries.values()) disposeWallEntry(entry);
        wallEntries.clear();
        wallBoardZBase = null;
        selectedWallId = null;
        connectStartId = null;
    }

    function moveWallItem(id, x, z) {
        const entry = wallEntries.get(id);
        if (entry) entry.group.position.set(x, z, 0);
    }

    function setWallSelection(id) {
        selectedWallId = id;
        applyWallSelection();
    }

    function setWallBoardZBase(zBase) {
        wallBoardZBase = zBase ?? null;
        if (wallMode && wallBoardZBase !== null && lastZBase !== wallBoardZBase) drawBoard(wallBoardZBase);
    }

    function setWallMode(enabled) {
        wallMode = Boolean(enabled);
        wallRoot.visible = wallMode;
        cableRoot.visible = wallMode && cableVisible && cableRoot.children.length > 0;
        waypointRoot.visible = wallMode && cableVisible && waypointRoot.children.length > 0;
        bracketGroup.visible = !wallMode;
        itemGroup.visible = !wallMode;
        if (!wallMode) {
            connectStartId = null;
            connectMode = false;
            renderer.domElement.style.cursor = '';
        }
        if (wallMode) {
            if (wallBoardZBase === null) {
                const first = wallEntries.values().next().value;
                if (first) wallBoardZBase = first.zBase;
            }
            if (wallBoardZBase !== null && lastZBase !== wallBoardZBase) drawBoard(wallBoardZBase);
            fitWallCamera();
        }
    }

    /* --------------------------------------------------------------- */
    /*  Pointer interaction: drag wall items along the board            */
    /* --------------------------------------------------------------- */

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const waypointPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 9);
    const boardPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const dragPoint = new THREE.Vector3();
    const dragState = {
        active: false,
        pointerId: null,
        id: null,
        offsetX: 0,
        offsetZ: 0,
    };
    const waypointDrag = {
        active: false,
        pointerId: null,
        cableId: null,
        index: null,
    };
    let emptyClick = null;
    const cableHandlers = {
        onSelectCable: null,
        onCableDown: null,
        onConnectItem: null,
        onBoardClick: null,
        onWaypointMove: null,
        onWaypointEnd: null,
        onWaypointRemove: null,
    };

    function updateRay(event) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
    }

    function pickWallItem(event) {
        if (!wallMode || wallEntries.size === 0) return null;
        updateRay(event);
        const roots = [...wallEntries.values()].map((entry) => entry.group);
        const hits = raycaster.intersectObjects(roots, true);
        for (const hit of hits) {
            let obj = hit.object;
            while (obj && obj.userData.wallItemId == null) obj = obj.parent;
            if (obj && wallEntries.has(obj.userData.wallItemId)) {
                return { id: obj.userData.wallItemId, hit };
            }
        }
        return null;
    }

    function pickWaypoint(event) {
        if (!wallMode || !waypointRoot.visible || waypointRoot.children.length === 0) return null;
        updateRay(event);
        const hits = raycaster.intersectObjects(waypointRoot.children, true);
        for (const hit of hits) {
            const data = hit.object.userData;
            if (data.waypointCableId != null) {
                return {
                    cableId: data.waypointCableId,
                    index: data.waypointIndex,
                    hit,
                };
            }
        }
        return null;
    }

    function pickCable(event) {
        if (!wallMode || !cableRoot.visible || cableRoot.children.length === 0) return null;
        updateRay(event);
        const hits = raycaster.intersectObjects(cableRoot.children, true);
        for (const hit of hits) {
            const data = hit.object.userData;
            if (data.cableId != null) return { cableId: data.cableId, hit };
        }
        return null;
    }

    function beginWaypointDrag(event, cableId, index) {
        waypointDrag.active = true;
        waypointDrag.pointerId = event.pointerId;
        waypointDrag.cableId = cableId;
        waypointDrag.index = index;
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        try { renderer.domElement.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    }

    function onPointerDown(event) {
        if (!wallMode || dragState.active || waypointDrag.active) return;
        if (event.pointerType === 'mouse' && event.button === 2) {
            const pickedWaypoint = pickWaypoint(event);
            if (pickedWaypoint) {
                event.stopPropagation();
                event.stopImmediatePropagation();
                event.preventDefault();
                cableHandlers.onWaypointRemove?.(pickedWaypoint.cableId, pickedWaypoint.index);
            }
            return;
        }
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        if (connectMode) {
            const pickedItem = pickWallItem(event);
            if (!pickedItem) return;
            event.stopPropagation();
            event.stopImmediatePropagation();
            event.preventDefault();
            cableHandlers.onConnectItem?.(pickedItem.id);
            return;
        }

        const pickedWaypoint = pickWaypoint(event);
        if (pickedWaypoint) {
            event.stopPropagation();
            event.stopImmediatePropagation();
            event.preventDefault();
            cableHandlers.onSelectCable?.(pickedWaypoint.cableId);
            beginWaypointDrag(event, pickedWaypoint.cableId, pickedWaypoint.index);
            return;
        }

        const pickedCable = pickCable(event);
        if (pickedCable) {
            event.stopPropagation();
            event.stopImmediatePropagation();
            event.preventDefault();
            let x = null;
            let z = null;
            if (raycaster.ray.intersectPlane(waypointPlane, dragPoint)) {
                x = dragPoint.x;
                z = dragPoint.y;
            }
            const result = cableHandlers.onCableDown?.(pickedCable.cableId, x, z);
            if (result && result.index != null) {
                beginWaypointDrag(event, pickedCable.cableId, result.index);
            }
            return;
        }

        const picked = pickWallItem(event);
        if (!picked) {
            // Leave OrbitControls active; pointerup decides whether this was a click to add a bend point.
            emptyClick = {
                pointerId: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                moved: false,
            };
            return;
        }
        event.stopPropagation();
        event.stopImmediatePropagation();
        event.preventDefault();

        const { id, hit } = picked;
        wallHandlers.onSelect?.(id);
        const entry = wallEntries.get(id);
        if (!entry) return;

        dragPlane.set(new THREE.Vector3(0, 0, 1), -hit.point.z);
        const start = raycaster.ray.intersectPlane(dragPlane, new THREE.Vector3());
        if (!start) return;
        dragState.active = true;
        dragState.pointerId = event.pointerId;
        dragState.id = id;
        dragState.offsetX = start.x - entry.group.position.x;
        dragState.offsetZ = start.y - entry.group.position.y;

        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        try { renderer.domElement.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    }

    function onPointerMove(event) {
        if (waypointDrag.active) {
            if (event.pointerId !== waypointDrag.pointerId) return;
            event.preventDefault();
            updateRay(event);
            if (!raycaster.ray.intersectPlane(waypointPlane, dragPoint)) return;
            const snapped = normalizeWaypoint(dragPoint.x, dragPoint.y, wallBoardZBase ?? 33);
            cableHandlers.onWaypointMove?.(waypointDrag.cableId, waypointDrag.index, snapped.x, snapped.z);
            return;
        }
        if (dragState.active) {
            if (event.pointerId !== dragState.pointerId) return;
            event.preventDefault();
            updateRay(event);
            if (!raycaster.ray.intersectPlane(dragPlane, dragPoint)) return;
            const entry = wallEntries.get(dragState.id);
            if (!entry) return;
            const snapped = snapWallMount(
                entry.layout,
                dragPoint.x - dragState.offsetX,
                dragPoint.y - dragState.offsetZ,
                wallBoardZBase ?? entry.zBase,
            );
            entry.group.position.set(snapped.x, snapped.z, 0);
            wallHandlers.onMove?.(dragState.id, snapped.x, snapped.z);
            return;
        }
        if (emptyClick && event.pointerId === emptyClick.pointerId) {
            if (Math.hypot(event.clientX - emptyClick.x, event.clientY - emptyClick.y) > 4) {
                emptyClick.moved = true;
            }
        }
        if (wallMode && event.buttons === 0) {
            let cursor = '';
            if (connectMode) {
                cursor = pickWallItem(event) ? 'crosshair' : '';
            } else if (pickWaypoint(event)) {
                cursor = 'grab';
            } else {
                const hoverCable = pickCable(event);
                if (hoverCable) {
                    cursor = hoverCable.cableId === selectedCableId ? 'crosshair' : 'pointer';
                } else if (pickWallItem(event)) {
                    cursor = 'grab';
                }
            }
            renderer.domElement.style.cursor = cursor;
        }
    }

    function finishDrag(event) {
        if (!dragState.active) return;
        if (event.pointerId !== dragState.pointerId) return;
        const id = dragState.id;
        const entry = wallEntries.get(id);
        const pos = entry ? { x: entry.group.position.x, z: entry.group.position.y } : null;
        dragState.active = false;
        dragState.id = null;
        dragState.pointerId = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = connectMode ? 'crosshair' : '';
        try { renderer.domElement.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
        if (id != null && pos) wallHandlers.onMoveEnd?.(id, pos.x, pos.z);
    }

    function finishWaypointDrag(event) {
        if (!waypointDrag.active) return;
        if (event.pointerId !== waypointDrag.pointerId) return;
        const { cableId, index } = waypointDrag;
        waypointDrag.active = false;
        waypointDrag.pointerId = null;
        waypointDrag.cableId = null;
        waypointDrag.index = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = connectMode ? 'crosshair' : '';
        try { renderer.domElement.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
        cableHandlers.onWaypointEnd?.(cableId, index);
    }

    function onPointerUp(event) {
        if (waypointDrag.active) {
            finishWaypointDrag(event);
            return;
        }
        if (dragState.active) {
            finishDrag(event);
            emptyClick = null;
            return;
        }
        if (emptyClick && event.pointerId === emptyClick.pointerId) {
            const info = emptyClick;
            emptyClick = null;
            if (!info.moved && wallMode && !connectMode) {
                updateRay(event);
                if (raycaster.ray.intersectPlane(boardPlane, dragPoint)) {
                    const x = dragPoint.x;
                    const z = dragPoint.y;
                    if (x >= BOARD.xMin && x <= BOARD.xMax && z >= BOARD.zMin && z <= BOARD.zMax) {
                        cableHandlers.onBoardClick?.(x, z);
                    }
                }
            }
        }
    }

    function onPointerCancel(event) {
        emptyClick = null;
        if (waypointDrag.active) finishWaypointDrag(event);
        else finishDrag(event);
    }

    function onPointerLeave() {
        if (!dragState.active && !waypointDrag.active) {
            renderer.domElement.style.cursor = connectMode ? 'crosshair' : '';
        }
    }

    function onContextMenu(event) {
        if (wallMode) event.preventDefault();
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    /* --------------------------------------------------------------- */
    /*  Public API                                                      */
    /* --------------------------------------------------------------- */

    function update(result, { fit = false } = {}) {
        const layout = result.layout;
        currentLayout = layout;
        const zBase = result.boardLattice.zBase;
        if (!wallMode && lastZBase !== zBase) drawBoard(zBase);

        disposeGroup(bracketGroup);
        for (const part of result.parts) {
            const geometry = meshToGeometry(part.mesh, part.anchorX);
            const mesh = new THREE.Mesh(geometry, bracketMaterial);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            bracketGroup.add(mesh);
        }
        updateItem(layout);
        if (!wallMode) fitCamera(layout, fit || !userHasOrbited);
    }

    function resetView() {
        if (wallMode) fitWallCamera();
        else fitCamera(currentLayout, true);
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

    camera.position.set(200, 160, -430);
    controls.target.set(0, 28, -45);
    controls.update();

    function projectDesignPoint(x, z, out = 0) {
        const v = new THREE.Vector3(x, z, -out).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return {
            x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
            y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
        };
    }

    return {
        update,
        resetView,
        setAutoRotate,
        setBoardTransparent,
        setModelTransparent,
        setWallMode,
        setWallBoardZBase,
        setCableVisible,
        setCableSelection,
        setConnectMode,
        setConnectStart,
        updateCables,
        upsertWallItem,
        removeWallItem,
        clearWallItems,
        moveWallItem,
        setWallSelection,
        setWallItemLabel,
        setWallHandlers: (handlers) => Object.assign(wallHandlers, handlers),
        setCableHandlers: (handlers) => Object.assign(cableHandlers, handlers),
        projectDesignPoint,
        fitWallView: fitWallCamera,
    };
}
