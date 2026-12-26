# AGENTS.md — skadis-bracket-generator

Project-specific guidance. Read `README.md` first for user-facing behavior and references.

## What it is
Client-only web generator for custom IKEA SKÅDIS pegboard shelves/hooks. Inputs: item width (along board), depth (out from board); three support types (`hooks` 极简挂钩, `plates` 简约双板, `full` 全支撑托架). Exports binary STL centered on the print bed, already upright for printing, with optional built-in break-away support pillars. No backend, no uploads.

## Commands
- `npm run dev` — Vite dev server (default 5173)
- `npm run build` — static `docs/` with relative base (`./`) for GitHub Pages (`main` /docs)
- `npm run preview` — preview docs
- `npm run verify` — Node geometry/STL checks; must stay green after geometry edits
- `node scripts/verify.mjs` loads `manifold-3d/manifold.wasm` from `node_modules` directly. Browser/Node kernel init is separated: `src/geometry/kernel.js` takes an already-loaded Manifold module; `src/main.js` loads WASM via `?url`, `scripts/verify.mjs` via filesystem path. Do not import `?url` inside `geometry/`.
- Public remote: `https://github.com/wilsonhuangau/skadis-bracket-generator` (Pages from `main` `/docs`; commit `docs/` after rebuilding).

## Architecture
- `src/geometry/kernel.js`: init/build/keep/tracked-free wrapper over Manifold-3D, `toMesh`, mesh bounds/translate/center/merge helpers.
- `src/geometry/bracket.js`: `DEFAULT_PARAMS`, `PARAM_LIMITS`, `TYPES`, `computeLayout`, `buildBracket`, `boardLatticeFor`. Pure layout math first (also used for UI stats/warnings), then solids in `build()`. No built-in supports are added to exported STLs; the slicer generates supports where needed. `box()` is a true 3D rounded box (intersection of three rounded-rectangle prisms, radius 1–2.2 mm) used **only for visible outer corners** (shelf/backplate/lip); `sharpBox()` and sharp `extrudeYZ()` keep functional features crisp (hook tabs, central rib, side wall profiles). The central triangular rib embeds 2.5 mm into the backplate and 0.5 mm into the shelf underside so it is robustly connected (`components === 1` in verify).
- `src/geometry/stl.js`: `exportPartMesh`, `exportTwoUpMesh`, `meshToBinarySTL`, `filenameFor`.
- `src/preview.js`: Three.js scene. Mapping from design frame to Three: `(gx, gy, gz) -> (gx, gz, -gy)` (proper rotation, preserves winding). Board slots texture uses `zBase = boardLatticeFor(layout).zBase` and is flipped via `texture.repeat.x = -1` after `rotation.y = π`. The board is **two DoubleSide planes 5 mm apart with an alphaMap cutting real through-slots** (front at Z3=-0.02, back at Z3=5); no solid backing box, so holes and hooks behind are visible from both front and back. The alphaMap also rounds board outer corners R8.3 mm (matching SKÅDIS), and the item ghost uses `RoundedBoxGeometry` (radius 4 mm) for visual unity. `alphaTest` is 0.5 when opaque and **0.02 when translucent** — Three compares `opacity * alphaMap` against alphaTest, so leaving 0.5 with opacity 0.3 would discard the entire board. Board canvas (wood + rim) and alpha canvas (white wood / black slots) are redrawn together when `zBase` changes. Transparency toggles: board mode sets `boardMat`/`edgeMat` transparent with depthWrite=false; model mode sets `bracketMaterial` transparent with DoubleSide. Hook tabs rest at slot bottoms (slot centre z=13/53 above shelf top, tab centre z=8/48, tab 5 mm tall) — this is physically correct, not a 5 mm misalignment.
- `src/main.js`: UI state, inputs, summary, downloads, dynamic type cards, toast, boot. Exposes `window.__skadis = { state, result, rebuild, preview }` for debugging/browser tests.
- `src/styles.css`, `index.html`: layout must keep `#app { height: 100dvh }` on desktop so panel scrolls and canvas doesn't stretch; mobile uses `height:auto` + sticky download bar.

## Geometry invariants (do not break)
- Design frame: x right along board, y outward from board front (`y=0`), z up; shelf top `z=0`.
- SKADIS lattice: columns `x = 20i`; vertical slot phase depends on parity of `i`: even columns at `zBase + 40j`, odd at `zBase + 20 + 40j`. All columns in one part must share parity. Hook slots are at `z = 13` and `53` (tab centres `z = 8` and `48`, spacing 40); `boardLatticeFor` picks `zBase` to match the selected columns. Verify script checks this.
- Slot 5×15; tab width `5 - 2*tolerance` (default 4.6), tab height 5; lip 3 mm thick hanging 6 mm below tab bottom; board gap 0.3 behind board. Tab bottom rests on slot bottom; lifting 6 mm clears the slot (total tab+lip height 11 < 15).
- Print orientation is the design frame upright for `plates` and `full`: all part bottoms at `z = -plateThickness`, exported with z-min at 0; shelf horizontal, backplate/walls vertical, hooks pointing `-y`. **`hooks` is exported lying on its side** (`print X,Y,Z = design y,z,x`, a proper rotation): print Z = arm width, so the sideways-T profile and under-shelf central rib lie flat on the bed. `exportPartMesh` / `exportTwoUpMesh` apply `orientForPrint` using `part.printOrientation` (two-up offsets along Y for side mode, X for upright).
- Support pillars are **separate solids** (not unioned; stand on bed, top `0.2 mm` below lip bottom = one layer gap). If you union them or close the gap, breakaway stops working. STL may contain multiple shells legitimately.
- Side pieces: outer wall thickness `ribT=3` sits outside the item clearance (`x = W/2 + cs + ribT`) for `plates` only; wall profile is a trapezoid extruded in x (height `max(22, lipH)` at back → `lipH` at front), so it prints upright without support. **极简挂钩 (`hooks`) never has side walls** (`layout.constants.sideWalls = false`, `ribT=0`): only arm plate + front lip, regardless of `sideWalls` param; UI hides the side-wall toggle for `hooks`. In `hooks` mode the hook column is **centered in its arm** (`rightRange = [-armW/2, armW/2]`, `column = 20 * floor((W/2 - armW/2)/20)`, minimum 20; arm clamped to leave ≥5 mm inner gap), so the two arms sit slightly inside the item width. The backplate extends `SKADIS.minimalTail` (12 mm) below the shelf underside (sideways T), and a centered triangular rib `[[tb,backBottom],[tb+ribRun,-ts],[tb,-ts]]` of thickness `SKADIS.minimalRibThickness` (3 mm) sits **under** the shelf, where `ribRun = D / 2` (reaches the item centre of gravity); item ghost starts at `itemBackY = tb` (flush) with usable depth `D`. Side-print break-away support pillars were removed: no `supports` param, no `supportMeshes`; `exportPartMesh` / `exportTwoUpMesh` export only the part mesh (two-up offsets along Y for side mode, X for upright). In `plates` mode the hook column snaps to the nearest legal lattice column inside the arm while the arm aligns with the item edge. Preview places left at `-col`, right at `+col`; exported left is mirrored.
- Full shelf: width = `W + 2*sideClearance + 2*ribT` (if walls on); hooks columns chosen on one parity lattice (see `computeLayout`); current rule gives 2–4 columns.
- All Manifold objects created inside `build()` are freed automatically. Never stash a Manifold object in returned data; only plain `{positions, indices}` meshes leave `build()`.

## Verification / pitfalls
- After changing geometry or layout: run `npm run verify && npm run build`. Check warnings for default and edge cases. `toMesh` records `components = solid.decompose().length`; every part must be a single connected solid (`components === 1`).
- Build warning about `node:module` externalized from `manifold-3d` is harmless (browser branch doesn't use it).
- Preview gotchas: board front/back planes must stay ≥0.5 mm apart from any solid edge geometry to avoid z-fighting; do not reintroduce a solid backing box (it would block holes/hooks from the back). Canvas size 1520×1600 (2 px/mm) for board 760×800 mm; keep both color and alpha slot drawing mapped with `px(x)`/`py(z)` and slot centers matching `zBase`.
- CSS: `.field { display:flex }` can override hidden; `[hidden]{display:none!important}` is required.
- Narrow items: arm width clamps to `W/2 + cs - 2.5` to keep ≥5 mm gap between left/right pieces; if clamped, a warning is added in layout and shown in summary.

## Conventions
- UI is Chinese; file names and code identifiers English. User-facing measurement labels use mm.
- License: MIT. Public repo `wilsonhuangau/skadis-bracket-generator`, live at https://wilsonhuangau.github.io/skadis-bracket-generator/.
