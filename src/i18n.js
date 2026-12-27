// Lightweight Chinese / English UI localization.

const STRINGS = {
    zh: {
        'meta.title': '洞洞板支架生成器 · IKEA SKÅDIS STL',
        'meta.description': '输入物品宽度、深度和高度，为 IKEA SKÅDIS 宜家洞洞板生成极简挂钩、简约双板或全支撑托架的 3D 打印 STL 文件，并支持多物品上墙模拟。',

        'brand.title': '洞洞板支架生成器',
        'brand.subtitle': 'IKEA SKÅDIS · 输入物品尺寸，下载可打印 STL',
        'top.highlights': '特点',
        'top.local': '本地生成',
        'top.noUpload': '无需上传',
        'top.github': '在 GitHub 查看源码',

        'params.aria': '参数设置',
        'dims.title': '物品尺寸',
        'dims.hint': '按物品底面填写',
        'dims.width': '宽度',
        'dims.widthHint': '沿洞洞板',
        'dims.depth': '深度',
        'dims.depthHint': '垂直板面',
        'dims.height': '高度',
        'dims.heightHint': '垂直向上',
        'presets.aria': '常见物品预设',
        'presets.label': '快速填入',
        'presets.router': '路由器 160×130×35',
        'presets.ont': '光猫 210×140×30',
        'presets.box': '小盒子 100×90×60',

        'types.title': '支撑类型',
        'types.hint': '三种结构',
        'types.aria': '支撑类型',
        'type.hooks.name': '极简挂钩',
        'type.hooks.tag': '最省料',
        'type.hooks.desc': '侧躺 T 型：左右各一片窄托臂，挂钩居中、无左右挡板；背板在托板下延伸，托板下方居中三角加强筋向前延伸到物品重心。',
        'type.plates.name': '简约双板',
        'type.plates.tag': '均衡',
        'type.plates.desc': '左右各一块较宽的平面托板，中间留空，支撑更稳也更好看。',
        'type.full.name': '全支撑托架',
        'type.full.tag': '最稳固',
        'type.full.desc': '一块完整平面的托架，左右加外侧挡边，适合路由器等长期摆放的物品。',

        'wall.title': '上墙模拟',
        'wall.hint': '多物品摆放',
        'wall.helpEmpty': '把当前物品加入墙面，可加入多个并吸附孔位摆放，模拟洞洞板整体布局。',
        'wall.helpItems': '点选物品可修改参数，点 ✎ 可重命名（名称显示在模拟墙面上）；拖动自动吸附到挂钩孔位；左对齐/水平对齐同样吸附孔位。',
        'wall.add': '＋ 添加当前物品到墙面',
        'wall.addAgain': '＋ 添加物品（复制当前参数）',
        'wall.alignLeft': '左对齐',
        'wall.alignLeftTitle': '以选中物品为基准，对齐所有物品的左边缘并吸附孔位',
        'wall.alignLevel': '水平对齐',
        'wall.alignLevelTitle': '以选中物品为基准，让所有托板处于同一水平高度并吸附孔位',
        'wall.clear': '清空墙面',
        'wall.snapped': '挂钩已对孔',
        'wall.leftLabel': '物品左缘距板左',
        'wall.shelfLabel': '托板离板底',
        'wall.item': '物品 {n}',
        'wall.rename': '重命名',
        'wall.renameAria': '重命名物品 {n}',
        'wall.renameSave': '保存名称',
        'wall.renameCancel': '取消重命名',
        'wall.remove': '移除',
        'wall.removeAria': '移除物品 {n}',
        'wall.needTwo': '至少需要 2 个物品才能对齐',
        'wall.alignedLeft': '已左对齐并吸附孔位（孔位限制下取最近）',
        'wall.alignedLevel': '已水平对齐并吸附孔位（托板同高）',
        'wall.addedFirst': '已把当前物品放上墙，拖动会自动吸附孔位',
        'wall.addedNth': '已添加物品 {n}，拖动会自动吸附孔位',
        'wall.cleared': '已清空墙面',

        'cable.title': '理线模拟',
        'cable.hint': '流程图式连线',
        'cable.show': '显示走线',
        'cable.showDesc': '点选两个设备连一条线；选中后在线缆或板面点一下加点并拖出折角，拖动节点吸附孔位网格',
        'cable.connect': '＋ 连接两个设备',
        'cable.cancelConnect': '取消连接',
        'cable.clearAll': '清空连线',
        'cable.needTwo': '请先在上墙模拟中添加至少 2 个设备',
        'cable.needItem': '请先在「上墙模拟」中添加物品',
        'cable.connectStart': '已选 {item}，再点另一件设备完成连线',
        'cable.connectSame': '再点另一件设备；点当前设备可取消起点',
        'cable.connectMode': '连线模式：依次点击两件设备，生成一条直角走线',
        'cable.connected': '已连接 {a} ↔ {b}',
        'cable.duplicate': '{a} 与 {b} 之间已有连线',
        'cable.cleared': '已清空所有连线',
        'cable.removed': '已删除连线',
        'cable.item': '物品 {n}',
        'cable.rowTitle': '{a} ↔ {b}',
        'cable.waypoints0': '自动布线 · 无转折节点',
        'cable.waypointCount': '{count} 个转折点',
        'cable.selectedHint': '已选中线缆：点线缆或板面添加转折点，按住线缆拖动可直接拉出折角；拖动圆点自动吸附 20 mm 排线网格，右键圆点删除，Esc 取消',
        'cable.resetRouting': '↺ 重置自动布线',
        'cable.resetRoutingTitle': '移除转折点，恢复自动直角走线（选中的线缆优先，未选中时重置全部）',
        'cable.autoReset': '已重置自动布线',
        'cable.statusNone': '默认没有连线。点「连接两个设备」，依次点选两件设备即可连出第一条线。',
        'cable.status': '线缆 <b>{connections}</b> 条 · <b>{waypoints}</b> 个转折点',
        'cable.statusOff': '走线显示已关闭；理线器 STL 下载不受影响',
        'cable.clipType': '半圆弧环理线器 STL（可选下载，不在墙面预览显示）',
        'cable.clipLeftRightTitle': '左右两孔半圆环',
        'cable.clipLeftRightSub': '给竖向线缆用 · 卡在左右相邻的错位两孔',
        'cable.clipUpDownTitle': '上下两孔半圆环',
        'cable.clipUpDownSub': '给横向线缆用 · 卡在同列相距 40 mm 两孔',
        'cable.downloadClip': '下载理线器 STL',

        'advanced.titleCurrent': '高级参数 · 当前物品',
        'advanced.titleItem': '高级参数 · 物品 {n}',
        'advanced.editItem': '编辑此物品的高级参数',
        'advanced.hint': '通常保持默认即可',
        'advanced.armHooks': '挂钩托臂宽',
        'advanced.armPlates': '单侧托板宽',
        'advanced.plateThickness': '托板厚度',
        'advanced.lipHeight': '前挡边高度',
        'advanced.tolerance': '挂钩单边间隙',
        'advanced.boardThickness': '洞洞板厚度',
        'advanced.note': '尺寸依据社区实测的 SKÅDIS 规格，槽宽固定为 5 mm。高级参数仅对当前选中的物品生效。',
        'advanced.sideFull': '左右侧挡边',
        'advanced.sideSide': '外侧加强挡边',
        'advanced.sideDescHooks': '极简模式不使用左右挡板',
        'advanced.sideDescFull': '后高前低，兼顾侧向限位与加强',
        'advanced.sideDescSide': '后高前低，兼作侧向限位与加强筋',

        'fineprint': '尺寸参考：SKÅDIS 竖槽约 5×15 mm，孔距 40 mm、隔列错位 20 mm，板厚约 5 mm（社区实测，非宜家官方图纸）。打印前请先用废料试装一个挂钩确认松紧。',

        'viewport.aria': '3D 预览',
        'vp.live': '实时预览',
        'vp.wallModeCount': '上墙模拟 · {count} 件',
        'vp.wallMode': '上墙模拟',
        'vp.wallModeTitle': '上墙模拟：多物品吸附孔位摆放与拖拽',
        'vp.boardAlpha': '洞洞板半透明',
        'vp.boardAlphaTitle': '洞洞板半透明（查看板后挂钩与孔位；钩舌落在槽底为正常挂稳位置）',
        'vp.modelAlpha': '模型半透明',
        'vp.modelAlphaTitle': '模型半透明',
        'vp.autoRotate': '自动旋转',
        'vp.autoRotateTitle': '自动旋转',
        'vp.resetView': '重置视角',
        'vp.resetViewTitle': '重置视角',
        'vp.legendBoard': '洞洞板',
        'vp.legendBracket': '打印支架',
        'vp.legendItem': '物品示意',
        'vp.hint': '拖拽旋转 · 滚轮缩放',
        'vp.hintWall': '拖动物品吸附孔位 · 空白处旋转 · 滚轮缩放',
        'loading.text': '正在加载几何内核…',
        'loading.error': '几何内核加载失败：{message}',

        'summary.head': '生成结果',
        'summary.parts': '打印件数',
        'summary.partUnit': '件',
        'summary.area': '支撑接触面积',
        'summary.hooks': '挂钩数量',
        'summary.hookUnit': '个',
        'summary.span': '左右挂钩跨距',
        'summary.singleColumn': '单列',
        'summary.maxPart': '打印件最大尺寸',
        'summary.fullWidth': '托架总宽 <b>{value} mm</b>',
        'summary.fullHooks': '挂钩 <b>{columns} 列 × 2 个</b>（40 mm 竖向间距）',
        'summary.oneSideWidth': '单侧支撑宽 <b>{value} mm</b>',
        'summary.twoUpSide': '两件排版约 <b>{width} × {depth} mm</b>',
        'summary.twoUpUpright': '两件排版宽约 <b>{width} mm</b>',
        'summary.tipsPrefix': '打印提示：',
        'summary.sideNoteHooks': '极简 STL 已侧放（托臂宽度方向朝上，侧躺 T 与托板下方居中三角加强筋平放打印）；',
        'summary.sideNoteUpright': 'STL 已按直立方向摆好，可直接切片；',
        'summary.settings': '建议 0.2 mm 层高、4 圈外墙、25% 填充，PETG 或 PLA+。',
        'summary.noSupports': '模型不含内置支撑；请在切片软件中按需开启支撑（挂钩卡舌与加强筋下侧悬垂处）。',
        'warning.hookInset': '物品较窄，受 SKÅDIS 20 mm 孔距限制，极简挂钩最内侧孔位仍使两件合计超出物品约 {amount} mm；建议改用「全支撑托架」。',
        'warning.printWidth': '打印件最宽 {value} mm，超过常见 256 mm 热床的稳妥范围；请确认打印平台尺寸，或减小物品宽度/深度后重新生成。',
        'warning.printDepth': '打印件前后尺寸约 {value} mm，超过常见 256 mm 热床的稳妥范围；请减小物品尺寸或确认打印平台尺寸。',
        'warning.armClamped': '物品较窄，单侧支撑宽度已自动收窄到 {value} mm，避免左右两件相碰；窄物品建议优先选「全支撑托架」。',

        'download.full': '下载全支撑托架 STL',
        'download.fullSub': '1 件 · {dims} · {orientation}',
        'download.pair': '下载两件排版 STL',
        'download.pairSubSide': '左支架 + 右支架 · 侧放同床一次打印',
        'download.pairSubUpright': '左支架 + 右支架 · 同一热床一次打印',
        'download.left': '左支架 STL',
        'download.right': '右支架 STL',
        'download.generated': '已生成 {filename} · {kb} KB',
        'print.side': '侧放可打印',
        'print.upright': '直立可打印',

        'toast.boardOn': '洞洞板已半透明：钩舌落在槽底是正常挂稳位置',
        'toast.boardOff': '洞洞板已恢复不透明',
        'toast.modelOn': '模型已半透明',
        'toast.modelOff': '模型已恢复不透明',

        'lang.target': 'EN',
        'lang.switch': 'Switch to English',
    },
    en: {
        'meta.title': 'SKÅDIS Bracket Generator · IKEA Pegboard STL',
        'meta.description': 'Enter an item\'s width, depth and height to generate 3D-printable minimalist hooks, twin plates or a full shelf for IKEA SKÅDIS pegboards, with a multi-item wall simulator.',

        'brand.title': 'SKÅDIS Bracket Generator',
        'brand.subtitle': 'IKEA SKÅDIS · Enter item size, download printable STLs',
        'top.highlights': 'Highlights',
        'top.local': 'Runs locally',
        'top.noUpload': 'No uploads',
        'top.github': 'View source on GitHub',

        'params.aria': 'Parameters',
        'dims.title': 'Item dimensions',
        'dims.hint': 'Enter the item footprint',
        'dims.width': 'Width',
        'dims.widthHint': 'along board',
        'dims.depth': 'Depth',
        'dims.depthHint': 'out from board',
        'dims.height': 'Height',
        'dims.heightHint': 'upward',
        'presets.aria': 'Common item presets',
        'presets.label': 'Quick presets',
        'presets.router': 'Router 160×130×35',
        'presets.ont': 'ONT modem 210×140×30',
        'presets.box': 'Small box 100×90×60',

        'types.title': 'Support type',
        'types.hint': 'Three designs',
        'types.aria': 'Support type',
        'type.hooks.name': 'Minimal hooks',
        'type.hooks.tag': 'Lowest material',
        'type.hooks.desc': 'Sideways-T design: two narrow arms with centered hooks and no side walls; the backplate extends below the shelf and a centered triangular rib reaches the item\'s center of gravity.',
        'type.plates.name': 'Twin plates',
        'type.plates.tag': 'Balanced',
        'type.plates.desc': 'Two wider flat plates with a gap between them: balanced strength and material use.',
        'type.full.name': 'Full shelf',
        'type.full.tag': 'Most solid',
        'type.full.desc': 'One full flat shelf with outer side walls, best for routers and other long-term items.',

        'wall.title': 'Wall simulator',
        'wall.hint': 'Multi-item layout',
        'wall.helpEmpty': 'Put the current item on the wall, add more items and place them on real hook slots to preview the whole pegboard layout.',
        'wall.helpItems': 'Click an item to edit parameters or ✎ to rename it (the name appears on the simulated wall); drag to snap to hook slots; Align left / Align level also snap to slots.',
        'wall.add': '+ Add current item to wall',
        'wall.addAgain': '+ Add item (copy current parameters)',
        'wall.alignLeft': 'Align left',
        'wall.alignLeftTitle': 'Align all item left edges to the selected item, snapped to hook slots',
        'wall.alignLevel': 'Align level',
        'wall.alignLevelTitle': 'Align all shelf heights to the selected item, snapped to hook slots',
        'wall.clear': 'Clear wall',
        'wall.snapped': 'Hooks on slots',
        'wall.leftLabel': 'Item left edge from board left',
        'wall.shelfLabel': 'Shelf above board bottom',
        'wall.item': 'Item {n}',
        'wall.rename': 'Rename',
        'wall.renameAria': 'Rename item {n}',
        'wall.renameSave': 'Save name',
        'wall.renameCancel': 'Cancel rename',
        'wall.remove': 'Remove',
        'wall.removeAria': 'Remove item {n}',
        'wall.needTwo': 'Add at least 2 items to align',
        'wall.alignedLeft': 'Aligned left and snapped to hook slots (nearest under hole spacing)',
        'wall.alignedLevel': 'Aligned level and snapped to hook slots (same shelf height)',
        'wall.addedFirst': 'Item added to the wall; drag to move and snap to hook slots',
        'wall.addedNth': 'Added item {n}; drag to move and snap to hook slots',
        'wall.cleared': 'Wall cleared',

        'cable.title': 'Cable management',
        'cable.hint': 'Flowchart-style links',
        'cable.show': 'Show cables',
        'cable.showDesc': 'Click two devices to link them; select a cable, then click the cable or board to add snap-aligned bends',
        'cable.connect': '＋ Connect two devices',
        'cable.cancelConnect': 'Cancel connect',
        'cable.clearAll': 'Clear all links',
        'cable.needTwo': 'Add at least 2 devices in Wall simulation first',
        'cable.needItem': 'Add items to Wall simulation first',
        'cable.connectStart': '{item} selected — click another device to finish the cable',
        'cable.connectSame': 'Click another device; click the same device to cancel the start',
        'cable.connectMode': 'Connect mode: click two devices in order to create one right-angle cable',
        'cable.connected': 'Connected {a} ↔ {b}',
        'cable.duplicate': '{a} and {b} are already connected',
        'cable.cleared': 'All cables cleared',
        'cable.removed': 'Cable removed',
        'cable.item': 'Item {n}',
        'cable.rowTitle': '{a} ↔ {b}',
        'cable.waypoints0': 'Auto-routed · no bends',
        'cable.waypointCount': '{count} bend points',
        'cable.selectedHint': 'Cable selected: click the cable or board to add a bend (dragging the cable pulls out a bend directly); drag dots to snap to the 20 mm routing grid, right-click a dot to remove, Esc to deselect',
        'cable.resetRouting': '↺ Reset auto routing',
        'cable.resetRoutingTitle': 'Remove bend points and restore automatic right-angle routing (selected cable first, otherwise all cables)',
        'cable.autoReset': 'Auto routing reset',
        'cable.statusNone': 'No cables by default. Click "Connect two devices", then pick two devices to draw the first cable.',
        'cable.status': 'Cable links: <b>{connections}</b> · bends: <b>{waypoints}</b>',
        'cable.statusOff': 'Cable display is off; clip STL downloads are unaffected',
        'cable.clipType': 'Semi-ring clip STLs (optional download, not shown in wall preview)',
        'cable.clipLeftRightTitle': 'Left/right holes semi-ring',
        'cable.clipLeftRightSub': 'For vertical cables · snaps into staggered adjacent holes',
        'cable.clipUpDownTitle': 'Up/down holes semi-ring',
        'cable.clipUpDownSub': 'For horizontal cables · snaps into same-column holes 40 mm apart',
        'cable.downloadClip': 'Download clip STL',

        'advanced.titleCurrent': 'Advanced settings · Current item',
        'advanced.titleItem': 'Advanced settings · Item {n}',
        'advanced.editItem': 'Edit advanced settings for this item',
        'advanced.hint': 'Defaults work well',
        'advanced.armHooks': 'Hook arm width',
        'advanced.armPlates': 'One plate width',
        'advanced.plateThickness': 'Shelf thickness',
        'advanced.lipHeight': 'Front lip height',
        'advanced.tolerance': 'Hook clearance per side',
        'advanced.boardThickness': 'Pegboard thickness',
        'advanced.note': 'Dimensions follow community-measured SKÅDIS specs; slot width is fixed at 5 mm. Advanced settings apply only to the currently selected item.',
        'advanced.sideFull': 'Left/right side walls',
        'advanced.sideSide': 'Outer side wall',
        'advanced.sideDescHooks': 'Minimal hooks never use side walls',
        'advanced.sideDescFull': 'Tall at the back, low at the front — side stop and stiffener',
        'advanced.sideDescSide': 'Tall at the back, low at the front — side stop and gusset',

        'fineprint': 'Reference dimensions: SKÅDIS vertical slots are about 5×15 mm, 40 mm apart with every other column staggered 20 mm, board about 5 mm thick (community measurements, not official IKEA drawings). Print a test hook with scrap filament to check fit first.',

        'viewport.aria': '3D preview',
        'vp.live': 'Live preview',
        'vp.wallModeCount': 'Wall simulator · {count} items',
        'vp.wallMode': 'Wall simulator',
        'vp.wallModeTitle': 'Wall simulator: place multiple items snapped to hook slots and drag them',
        'vp.boardAlpha': 'Translucent board',
        'vp.boardAlphaTitle': 'Translucent pegboard (see hooks and slots behind it; hook tabs resting at slot bottoms is the normal locked position)',
        'vp.modelAlpha': 'Translucent model',
        'vp.modelAlphaTitle': 'Translucent model',
        'vp.autoRotate': 'Auto-rotate',
        'vp.autoRotateTitle': 'Auto-rotate',
        'vp.resetView': 'Reset view',
        'vp.resetViewTitle': 'Reset view',
        'vp.legendBoard': 'Pegboard',
        'vp.legendBracket': 'Printed brackets',
        'vp.legendItem': 'Item preview',
        'vp.hint': 'Drag to orbit · scroll to zoom',
        'vp.hintWall': 'Drag items between slots · drag empty space to orbit · scroll to zoom',
        'loading.text': 'Loading geometry kernel…',
        'loading.error': 'Failed to load geometry kernel: {message}',

        'summary.head': 'Result',
        'summary.parts': 'Parts to print',
        'summary.partUnit': 'pcs',
        'summary.area': 'Support contact area',
        'summary.hooks': 'Hooks',
        'summary.hookUnit': 'pcs',
        'summary.span': 'Hook span',
        'summary.singleColumn': 'Single column',
        'summary.maxPart': 'Max part size',
        'summary.fullWidth': 'Overall shelf width <b>{value} mm</b>',
        'summary.fullHooks': 'Hooks <b>{columns} columns × 2</b> (40 mm vertical spacing)',
        'summary.oneSideWidth': 'One-side support width <b>{value} mm</b>',
        'summary.twoUpSide': 'Two-up layout approx. <b>{width} × {depth} mm</b>',
        'summary.twoUpUpright': 'Two-up width approx. <b>{width} mm</b>',
        'summary.tipsPrefix': 'Printing tips: ',
        'summary.sideNoteHooks': 'Minimal hooks STL is oriented on its side (arm width facing up; the sideways-T and under-shelf triangular rib print flat); ',
        'summary.sideNoteUpright': 'STL is oriented upright and ready to slice; ',
        'summary.settings': '0.2 mm layers, 4 perimeters and 25% infill recommended; PETG or PLA+.',
        'summary.noSupports': 'The model has no built-in supports; enable slicer supports where needed (under hook tabs and the rib overhang).',
        'warning.hookInset': 'The item is narrow; with SKÅDIS 20 mm hole spacing, the innermost hooks still make the pair overhang the item by about {amount} mm. Consider Full shelf instead.',
        'warning.printWidth': 'The widest printed part is {value} mm, beyond the safe range of a common 256 mm bed. Check your build plate or reduce the item width/depth and regenerate.',
        'warning.printDepth': 'The printed part is about {value} mm front-to-back, beyond the safe range of a common 256 mm bed. Reduce the item size or check your build plate.',
        'warning.armClamped': 'The item is narrow, so the one-side support width was reduced to {value} mm to keep the left and right pieces from colliding. For narrow items, prefer Full shelf.',

        'download.full': 'Download full shelf STL',
        'download.fullSub': '1 part · {dims} · {orientation}',
        'download.pair': 'Download two-up layout STL',
        'download.pairSubSide': 'Left + right bracket · side-lying, print both on one bed',
        'download.pairSubUpright': 'Left + right bracket · print both on one bed',
        'download.left': 'Left bracket STL',
        'download.right': 'Right bracket STL',
        'download.generated': 'Generated {filename} · {kb} KB',
        'print.side': 'side-lying, print-ready',
        'print.upright': 'upright, print-ready',

        'toast.boardOn': 'Board is translucent: hook tabs sitting at the slot bottom is the normal locked position',
        'toast.boardOff': 'Board is opaque again',
        'toast.modelOn': 'Model is translucent',
        'toast.modelOff': 'Model is opaque again',

        'lang.target': '中文',
        'lang.switch': '切换到中文',
    },
};

const STORAGE_KEY = 'skadis-lang';
let currentLang = 'zh';

export function detectLanguage() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'zh' || saved === 'en') return saved;
    } catch { /* ignore */ }
    const nav = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'zh').toLowerCase();
    return nav.startsWith('zh') ? 'zh' : 'en';
}

export function getLanguage() {
    return currentLang;
}

export function setLanguage(lang, { persist = true } = {}) {
    currentLang = lang === 'en' ? 'en' : 'zh';
    if (persist) {
        try { localStorage.setItem(STORAGE_KEY, currentLang); } catch { /* ignore */ }
    }
    return currentLang;
}

export function translationKeys(lang) {
    return Object.keys(STRINGS[lang === 'en' ? 'en' : 'zh']);
}

export function rawString(key, lang) {
    return (STRINGS[lang === 'en' ? 'en' : 'zh'] ?? {})[key];
}

export function t(key, vars = {}) {
    const dict = STRINGS[currentLang] ?? STRINGS.zh;
    let text = dict[key] ?? STRINGS.zh[key] ?? key;
    for (const [name, value] of Object.entries(vars)) {
        text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
}

/** Translate static markup nodes that carry data-i18n / data-i18n-title / data-i18n-aria. */
export function translateDocument() {
    document.documentElement.lang = currentLang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('meta.title');
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('meta.description'));
    for (const el of document.querySelectorAll('[data-i18n]')) {
        el.textContent = t(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll('[data-i18n-title]')) {
        el.setAttribute('title', t(el.dataset.i18nTitle));
    }
    for (const el of document.querySelectorAll('[data-i18n-aria]')) {
        el.setAttribute('aria-label', t(el.dataset.i18nAria));
    }
    const langButton = document.getElementById('langToggle');
    if (langButton) {
        langButton.textContent = t('lang.target');
        langButton.setAttribute('title', t('lang.switch'));
        langButton.setAttribute('aria-label', t('lang.switch'));
    }
}
