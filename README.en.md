<p align="center">
  <img src="docs/readme/banner.png" alt="SKÅDIS Bracket Generator" width="860">
</p>

<p align="center">
  <a href="https://wilsonhuangau.github.io/skadis-bracket-generator/"><img src="https://img.shields.io/badge/Try%20it%20online-GitHub%20Pages-0058a3?style=flat-square" alt="Try it online"></a>
  <img src="https://img.shields.io/badge/platform-Web%20browser-1f6fc6?style=flat-square" alt="Web browser">
  <img src="https://img.shields.io/badge/runs%20locally-no%20uploads-ffda1a?style=flat-square" alt="Runs locally, no uploads">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/wilsonhuangau/skadis-bracket-generator?style=flat-square&color=555" alt="MIT"></a>
</p>

<p align="center">
  <b>Generate 3D-printable brackets for IKEA SKÅDIS pegboards</b><br>
  <a href="https://wilsonhuangau.github.io/skadis-bracket-generator/">Website</a> ·
  <a href="#features">Features</a> ·
  <a href="#wall-simulator">Wall simulator</a> ·
  <a href="#printing">Printing</a> ·
  <a href="README.md">中文</a>
</p>

---

SKÅDIS Bracket Generator is a client-only parametric STL generator. Enter an item's **width, depth and height**, pick one of three support styles — **Minimal hooks**, **Twin plates** or **Full shelf** — and download a binary STL ready for your slicer. The **wall simulator** lets you place several items and their generated brackets on one SKÅDIS pegboard, dragging, aligning and renaming them onto real hook slots, while the **cable manager** connects two devices and lets you add/drag snap-aligned bend points along each cable.

Geometry is built locally with [Manifold-3D](https://github.com/elalish/manifold) (WASM) and previewed with [Three.js](https://threejs.org/). Switch between **中文 / English** from the top bar; nothing is uploaded and all computation stays in your browser.

> [!NOTE]
> IKEA does not publish official SKÅDIS engineering drawings. Dimensions here come from community measurements (5×15 mm slots, 40 mm pitch with 20 mm stagger, ~5 mm board thickness), not official IKEA specs. Print a test hook with scrap filament to verify fit first.

## Screenshots

<p align="center">
  <img src="docs/readme/screenshots/en-main.png" width="49%" alt="Main preview">
  <img src="docs/readme/screenshots/en-wall.png" width="49%" alt="Wall simulator">
  <img src="docs/readme/screenshots/en-cables.png" width="49%" alt="Cable management">
  <img src="docs/readme/screenshots/zh-mobile.png" width="49%" alt="Mobile layout (language can be switched)">
</p>

<details>
<summary>Translucent board</summary>
<p align="center">
  <img src="docs/readme/screenshots/en-slots.png" width="49%" alt="Translucent board and hook alignment">
</p>
</details>

<details>
<summary>Chinese screenshots</summary>
<p align="center">
  <img src="docs/readme/screenshots/zh-main.png" width="49%" alt="主界面">
  <img src="docs/readme/screenshots/zh-wall.png" width="49%" alt="上墙模拟">
  <img src="docs/readme/screenshots/zh-slots.png" width="49%" alt="洞洞板半透明">
</p>
</details>

<sub>Screenshots are live captures of the browser preview — what you see is what you download.</sub>

## Features

- **Three support styles**: Minimal hooks (lowest material), Twin plates (balanced), and Full shelf (most solid), for small boxes, routers/ONTs and heavier long-term gear.
- **Real SKÅDIS hole lattice**: hook columns snap to the 20 mm grid; the two hooks in each bracket are 40 mm apart vertically to prevent rotation. Tabs are 4.6 mm wide (0.2 mm clearance per side) with a 6 mm drop lip behind the board.
- **Wall simulator**: add multiple items with their generated brackets, drag them onto actual hook slots, align left / align level, rename each item with an on-wall label, and edit/download any item's STL from the list.
- **Live 3D preview**: double-sided alpha-cut pegboard with R8.3 mm corners, translucent board / model toggles, auto-rotate, reset view, and a rounded item preview box scaled to the entered height.
- **Print-ready orientation**: Minimal hooks are laid on their side (arm width upward, sideways-T and under-shelf triangular rib print flat); Twin plates and Full shelf are upright. Two side pieces default to a two-up layout on one bed.
- **No built-in supports**: exported STLs contain only part solids; let your slicer generate supports where needed. Visible outer edges have R1.5–2.2 mm fillets, while hook tabs and the reinforcing rib stay crisp for fit and strength.
- **Flowchart links & snap-aligned polylines**: no cables by default; click **Connect two devices**, then pick two devices to draw a right-angle cable, each with its own color. Select a cable and drag directly on it to pull out a bend, click the cable or board to insert a bend, drag yellow dots to snap onto the 20 mm routing grid; right-click a dot to remove it, or use **Reset auto routing** to restore the automatic path. The wall preview shows cables only (no clip arcs); both semi-ring clip STLs remain downloadable as optional flat-print files.

## Support types

| Type | Structure | Best for |
| --- | --- | --- |
| **Minimal hooks** | Sideways-T: two narrow arms (default 20 mm) with centered hooks and no side walls; backplate extends 12 mm below the shelf, plus a centered 3 mm triangular rib under the shelf reaching the item's center of gravity | Lowest material, strong; small routers, boxes |
| **Twin plates** | Two wider flat plates (default 32 mm) with a gap between them — balanced strength and material use | Routers, ONT modems |
| **Full shelf** | One flat full-width shelf with outer side walls (22 mm tall at the back) and a front lip | Most solid; heavier or wider items kept in place long-term |

Each bracket uses **two hooks in the same column** (40 mm vertical spacing) to resist twisting and tipping. Tabs are 5 mm tall, drop into 5×15 mm vertical slots, rest on the slot bottom, and lock behind the board with a 3 mm thick lip hanging 6 mm down.

## Wall simulator

Open **Wall simulator** from the viewport toolbar (or the "Add current item to wall" button in the sidebar):

- **Multiple items**: "Add item (copy current parameters)" adds a new item and selects it, so you can change its width/depth/height/type without touching the others. You can also exit the simulator, adjust the single-item preview, then add that item to the existing wall.
- **Rename & on-wall labels**: click the ✎ button in an item row to rename it (leave empty to restore the automatic "Item N" name). The name appears live above the item on the simulated wall, in the sidebar list and in cable connection rows, so routers, modems and boxes are easy to tell apart.
- **Hooks always on slots**: every wall position snaps to the SKÅDIS lattice (`x` on 20 mm columns, `z` on the parity-matched 40 mm row phase). Auto-placement, dragging, resizing and alignment all keep every hook in a real slot.
- **Snapped dragging**: drag an item along the board to snap to the nearest legal hook mount; moving to an adjacent staggered column automatically shifts the row by 20 mm. Drag empty space to orbit, scroll to zoom.
- **Alignment (also snapped)**: **Align left** keeps each item's shelf height and aligns item left edges to the selected item at the nearest legal slot position; **Align level** gives all shelves the same height, shifting x by up to 20 mm when needed to match column parity.
- **Edit & download**: selecting a wall item loads its parameters into the sidebar; edits rebuild just that item and its download buttons. **Advanced settings are also stored per item** — click the ⚙ button in a row to select that item and open its advanced settings, which affect only that item. Resizing into another item auto-relocates to a free spot; individual items or the whole wall can be cleared.

## Cable management

Sidebar section **04 Cable management** provides flowchart-style device links, freely adjustable polylines, and optional semi-ring clip STL downloads:

- **No cables by default**: there is no per-device cable count anymore. Click **Connect two devices** to enter connect mode, click one device (highlighted as the start), then click another to create one cable. Every cable gets its own color.
- **Snap-aligned polyline interaction**: each cable drops vertically from its device bottom to the nearest 20 mm horizontal lane, then keeps horizontal/vertical right-angle turns. With a cable selected:
  - **Drag directly on the cable**: inserts a bend under the pointer and pulls it out in one gesture;
  - **Click the cable or an empty board spot**: inserts a new bend point there, then drag the yellow dot to adjust;
  - **Snapping**: bend points snap to the 20 mm routing grid (`x = 10 + 20i`, `z = board phase + 20k`) while dragging, keeping cables aligned with the pegboard;
  - **Right-click a dot** to remove one bend;
  - **Reset auto routing**: click **↺ Reset auto routing** to remove bends and restore the automatic right-angle route (selected cable first, otherwise all cables); press Esc or click the list row to deselect.
- **Cables only in preview**: the wall view renders colored right-angle cables only, with no clip arcs; status counts cables and bend points only.
- **Optional clip STLs**: both **left/right holes semi-ring** and **up/down holes semi-ring** STLs remain downloadable flat-ready for printing, but are not drawn in wall preview.
- **Display & cleanup**: toggle **Show cables** at any time; select or delete individual cables, clear all links, and removing a device also removes its attached cables.

## Parameters

- **Width**: item size along the pegboard, 40–320 mm.
- **Depth**: item size out from the board, 40–240 mm.
- **Height**: item preview height upward, 15–300 mm (default 40); visual only, does not change the printed bracket.
- Quick presets: Router 160×130×35, ONT modem 210×140×30, Small box 100×90×60.
- **Advanced settings** (defaults work well):
  - One-side support width: 20 mm for hooks, 32 mm for plates; automatically narrowed with a warning on narrow items.
  - Shelf thickness 5 mm (3–10); front lip height 8 mm (0 = no lip).
  - Hook clearance per side 0.2 mm (tab width = 5 − 2×clearance = 4.6 mm).
  - Pegboard thickness 5 mm (3–9), adjusts hook neck and rear gap.
  - Outer side walls: on by default; **Minimal hooks never use side walls**.

## Printing

1. Download the STL and open it in your slicer: Twin plates / Full shelf are already upright, Minimal hooks are already lying on their side — no rotation needed.
2. **Enable slicer supports** where needed (under hook tabs and the rib overhang). No supports are baked into the model.
3. Recommended: **0.2 mm layers, 4 perimeters, 25% infill, PETG or PLA+**.
4. To mount, lift the item about 6 mm to clear the rear lip, push the tabs into the slots, then let it drop and lock.

> [!IMPORTANT]
> Community-measured SKÅDIS dimensions have small tolerances. Print a single test hook with scrap filament before a full batch; if it is too tight, increase the hook clearance in Advanced settings from 0.2 mm to 0.25–0.3 mm.

## Help

<details>
<summary><b>Why isn't the hook tab centered in the slot in the translucent view?</b></summary>

Tabs are 5 mm tall and slots are 15 mm, so gravity rests the tab on the **slot bottom** (leaving empty space above the tab). That is the normal locked position; lift the item about 6 mm to clear the rear lip when installing.
</details>

<details>
<summary><b>Why are left edges still a few millimetres apart after Align left?</b></summary>

Hooks must land on 20 mm columns and parity-staggered 40 mm rows. Widths and bracket types with different local column parity can only align to the nearest legal slot, so left edges may differ by up to 20 mm; Align level can shift x by 20 mm to match column parity. This keeps every hook genuinely on a pegboard hole.
</details>

<details>
<summary><b>Why does dragging jump in 20 mm steps?</b></summary>

That is pegboard slot snapping: positions are discrete mounts where all hooks enter real slots, not arbitrary coordinates. Switching to an adjacent staggered column shifts the row phase by 20 mm automatically.
</details>

<details>
<summary><b>Why are there no clip arcs in the wall preview?</b></summary>

The wall preview now shows cables only so the polyline stays easy to edit. The two semi-ring clips are kept as optional STL downloads in the sidebar.
</details>

<details>
<summary><b>How do I adjust an existing cable?</b></summary>

Click the cable once to select it, then press and drag anywhere on the cable to insert and pull out a new bend. You can also click the cable or empty board to add a bend, then drag yellow dots — bends snap to the 20 mm routing grid. Right-click a dot to remove it, click **Reset auto routing** to restore the automatic path, or press Esc to deselect.
</details>

<details>
<summary><b>My full shelf is wider than the build plate.</b></summary>

Full shelf width = item width + 2×0.5 mm clearance + 2×3 mm side walls. Parts over ~250 mm show a build-plate warning in the sidebar; turn off side walls, choose Twin plates or Minimal hooks, or check your printer's bed size.
</details>

## Build from source

Requires Node.js 20.19+ or 22.12+ (Vite 8).

```bash
npm install
npm run dev        # dev preview at http://localhost:5173
npm run build      # builds docs/ for GitHub Pages (main /docs)
npm run preview    # preview docs/
npm run verify     # Node geometry / STL / wall-snap checks, no browser needed
```

`npm run verify` loads the WASM kernel directly and checks 3 types × 5 sizes for volume, single connected solid, hook lattice alignment, print orientation, binary STL structure, item height, wall placement / snapping / alignment / board bounds, plus both semi-ring clip STLs (single solid, flat orientation, STL), empty-by-default cables, click-created links, right-angle paths, snap-grid bend insertion and cables-only preview data (no clip arcs). Currently **40652 checks pass**.

## Dimension references

- Vertical stadium slots 5 × 15 mm, board about 5 mm thick (painted MDF).
- Lattice: x = 20·i, z = 20·k + phase, with i and k sharing parity; 40 mm pitch along rows/columns, adjacent columns staggered 20 mm horizontally and vertically.
- Hook tab 5 mm tall × 4.6 mm wide (0.2 mm clearance per side); 0.3 mm rear gap; 3 mm lip hanging 6 mm below the tab. Hook tab centres are 8 mm and 48 mm above shelf top (slot centres 13 mm and 53 mm).

## License

[MIT](LICENSE).
