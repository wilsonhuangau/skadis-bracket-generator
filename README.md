# 洞洞板支架生成器 · IKEA SKÅDIS STL

浏览器里的参数化 3D 打印文件生成器：输入物品的**宽度**（沿洞洞板左右）、**深度**（垂直板面向外）和**高度**，选择支撑方式，实时预览并下载可直接切片的 STL；还可以进入**上墙模拟**，把多件物品放到洞洞板上拖拽、对齐，模拟整体摆放效果。

**在线使用：** https://wilsonhuangau.github.io/skadis-bracket-generator/ · **源码：** https://github.com/wilsonhuangau/skadis-bracket-generator

纯前端，本地生成：几何由 [Manifold-3D](https://github.com/elalish/manifold)（WASM）做布尔运算，预览用 [Three.js](https://threejs.org/)，文件不上传。

## 三种支撑类型

| 类型 | 结构 | 适合 |
| --- | --- | --- |
| **极简挂钩** | 侧躺 T 型：左右各一片窄托臂（默认 20 mm），挂钩居中、支架略窄于物品；背板在托板下延伸 12 mm，托板下方加一块垂直墙面的居中三角加强筋（3 mm 厚，向外延伸到物品深度中点/重心），只带最外侧前挡边，**没有左右挡板** | 最省料、强度更稳；小路由器、小盒子 |
| **简约双板** | 左右各一块较宽的平面托板（默认 32 mm 宽），中间留空 | 支撑面积和用料均衡；路由器、光猫 |
| **全支撑托架** | 一整块完整平面托板，左右侧挡边 + 前挡边 | 最稳固；长期摆放、较重或较宽的设备 |

每个支架使用同一条孔位上的**两个挂钩**（竖向 40 mm 间距）防转动、防点头；挂钩卡舌宽 4.6 mm，穿过 5×15 mm 竖槽后在板后下落 6 mm 锁住。

## 预览与透视

预览右上角有**上墙模拟**开关，以及 **洞洞板半透明** 和 **模型半透明** 两个独立开关，便于检查板后挂钩与孔位的对齐关系（两个半透明都打开、旋转到正面看最清楚）。洞洞板用正反两面带镂空槽位的木板渲染，四角 R8.3 mm 与 SKÅDIS 一致，从背面也能看到真实孔位和挂钩；半透明时木板仍保留孔位、不会整块消失。

模型只在**可见外轮廓**加圆角，与洞洞板统一：托板 / 背板 R1.8–2.2 mm、前挡边 R1.5 mm；挂钩卡舌、居中三角加强筋与侧挡边轮廓保留利落直线（避免圆角啃掉尖角导致连接变弱或贴合间隙变大），加强筋向后嵌入背板 2.5 mm、向上嵌入托板 0.5 mm 保证连接。洞洞板四角 R8.3 mm，预览中的物品示意同样使用圆角盒。圆角直接体现在导出的 STL 里。

挂钩卡舌高 5 mm、槽高 15 mm，挂上后靠重力落在**槽底**（卡舌底边与槽底齐平），所以半透明下看到卡舌位于槽的下部、槽上方留空是正常的挂稳位置；安装时先上提约 6 mm 穿入，再落下锁住。

## 上墙模拟

点预览右上角的**上墙模拟**（或侧栏「03 上墙模拟」里的添加按钮）把当前物品放上洞洞板：

- 每个墙面物品会带着自己当前参数生成的打印支架一起显示，物品示意框高度取自「高度」输入；不同物品用不同淡色区分，选中的物品带蓝色边框。
- **多物品**：点「添加物品（复制当前参数）」增加一件并自动选中，再修改尺寸/高度/支撑类型即可只改这一件；也可退出上墙模拟后在单件预览里调好参数，再点「添加当前物品到墙面」加入已有布局。
- **自由拖拽**：按住墙面上的物品即可沿洞洞板平面拖动（自动限制在板内）；空白处拖动仍旋转视角，滚轮缩放。
- **对齐**：`左对齐` 让所有物品左边缘与选中物品对齐；`水平对齐` 让所有托板处于同一水平高度（同样以选中物品为基准）。至少两件物品时可用；调整尺寸导致与其他物品重叠时会自动避让到附近空位。
- 墙面物体会保留各自加入时的参数快照，选中任意一件会把它载入侧栏，可直接编辑并下载它的支架 STL；`清空墙面` 清除所有墙面物品。
- 上墙模拟用于布局示意：物品位置可自由摆放（不受 20 mm 孔位晶格限制），支架本身仍按 SKÅDIS 孔位规则生成。

## 运行

需要 Node.js 20.19+ 或 22.12+（Vite 8 要求）。

```bash
npm install
npm run dev        # 开发预览，默认 http://localhost:5173
npm run build      # 产出 docs/ 静态站点（相对路径，可直接静态托管 / GitHub Pages）
npm run preview    # 预览 docs/
npm run verify     # 几何与 STL 自检（Node，无需浏览器）
```

GitHub Pages 直接使用 `main` 分支的 `/docs` 目录；更新代码后运行 `npm run build` 并把 `docs/` 一并提交即可。

`npm run verify` 会用 Node 直接加载 WASM 内核，生成 3 种类型 × 5 组尺寸，检查体积、水密网格、孔位晶格对齐、打印方向、二进制 STL 结构，以及物品高度参数和上墙模拟的自动摆放/对齐/边界限制。当前为 **40268 项检查全部通过**。

## 参数

- **宽度**：物品沿洞洞板左右方向的尺寸，40–320 mm。
- **深度**：物品从板面向外伸出的尺寸，40–240 mm。
- **高度**：物品垂直板面向上的示意高度，15–300 mm（默认 40）；只影响预览/上墙模拟里的物品示意，不改变打印的支架 STL。
- 常见预设：路由器 160×130×35、光猫 210×140×30、小盒子 100×90×60。
- **高级参数**（默认即可）：
  - 单侧支撑宽度：极简默认 20 mm，简约默认 32 mm；物品太窄时会自动收窄并给出提示，避免左右两件相碰。
  - 托板厚度：默认 5 mm（3–10）。
  - 前挡边高度：默认 8 mm（0 = 不要前挡边）。
  - 挂钩单边间隙：默认 0.2 mm（卡舌宽 = 5 − 2×间隙 = 4.6 mm）。
  - 洞洞板厚度：默认 5 mm（3–9），挂钩颈长与板后间隙随之调整。
  - 外侧加强挡边 / 左右侧挡边：默认开；**极简挂钩固定不带左右挡板**，简约双板与全支撑托架开启后为后高（22 mm）前低（与前挡边同高），兼作侧向限位和加强筋；全支撑关闭后得到纯平托板。

## 打印说明

- **STL 摆放方向**：简约双板 / 全支撑按直立方向摆好（托板贴床）；极简挂钩按侧躺方向摆好（托臂宽度朝上，侧躺 T 与托板下方居中三角加强筋平放打印），无需再旋转。
- 推荐：**0.2 mm 层高、4 圈外墙、25% 填充，PETG / PLA+**。
- **支撑**：模型**不含内置支撑**，请在切片软件中按需开启支撑（挂钩卡舌与加强筋下侧悬垂处）。
- 全支撑默认宽度 = 物品宽度 + 2×0.5 侧隙 + 2×3 侧挡边；打印件宽超过约 250 mm 或前后尺寸超过约 250 mm 时会提示确认热床尺寸（常见 256×256 mm）。
- 极简/简约默认导出**两件排版 STL**（左右支架同床一次打印），也可分别下载左/右支架。

## 几何与尺寸依据

宜家没有公开 SKÅDIS 的槽位工程图，以下采用社区多方独立实测的常用数值：

- 竖槽 5 × 15 mm 圆头长槽（stadium），板厚约 5 mm（喷漆 MDF）。
- 孔位晶格：x = 20·i，z = 20·k + 相位，满足 i、k 同奇偶；即同一行/列孔距 40 mm，相邻列水平错开 20 mm、竖向下沉 20 mm。
- 极简模式从物品边缘向内取最近的 20 mm 孔位，让**托臂以挂钩为中心**、两片支架整体略窄于物品（例如 160 mm 宽物品、20 mm 托臂时挂钩在 x = ±60 mm，托臂覆盖 50–70 mm / −70–−50 mm）；侧躺 T 的背板在托板下延伸 12 mm，托板下方居中一块 3 mm 厚、垂直墙面的三角加强筋，向外长度随物品深度取 **D/2**（延伸到物品重心），只起强化作用、不占用物品空间。简约双板仍与物品外沿对齐，挂钩吸附在托臂内的合法孔位。
- 挂钩卡舌高 5 mm、宽 4.6 mm（每边 0.2 mm 间隙）；板后间隙 0.3 mm；倒钩厚 3 mm、向下延伸 6 mm。安装时上提约 6 mm 推入、落下锁住。
- 两个挂钩竖向中心在托板上方 8 mm 与 48 mm（槽中心 13 mm 与 53 mm），间距 40 mm。

本工具的坐标约定（见 `src/geometry/bracket.js`）：

- `x` = 沿板向右，`y` = 垂直板面向外（板前表面 y = 0），`z` = 向上，托板上表面 z = 0。
- 背板贴板面 y ∈ [0, 5]，挂钩向后延伸（y < 0），板后倒钩位于 y ≈ −5.3 至 −8.3。
- 所有零件按直立打印姿态直接生成：托板/背板底部在 z = −plateThickness（导出时平移到打印床 z = 0），与安装姿态一致。

## 目录结构

```
index.html                 页面结构
src/main.js                状态、交互、摘要、STL 下载、上墙模拟状态
src/wall.js                上墙模拟纯数学：边界限制、自动摆放、对齐
src/preview.js             Three.js 场景、洞洞板纹理、单件/多物品预览、拖拽交互与相机
src/styles.css             界面样式（桌面 / 移动端）
src/geometry/kernel.js     Manifold WASM 加载、对象回收、网格工具
src/geometry/bracket.js    参数归一化、布局计算、三种支架几何
src/geometry/stl.js        二进制 STL 导出、两件排版
scripts/verify.mjs         Node 几何/STL 自检
public/favicon.svg         图标
docs/                      构建产物（GitHub Pages 静态站点）
```

## 已知限制

- 仅支持 SKÅDIS 规格（槽宽固定 5 mm）；其他洞洞板需改 `src/geometry/bracket.js` 中的常量。
- 挂钩列必须落在晶格上：单侧支架会自动把挂钩列吸附到最近的 20 mm 栅格，支架外沿仍与物品边缘对齐；全支撑按宽度选择 2–4 列同相位挂钩。
- 上墙模拟为布局示意，物品拖动不吸附 20 mm 孔位晶格；每个物品的支架本身仍按 SKÅDIS 晶格生成。
- 全支撑为单件整体，超热床时不自动分件；会给出提示。
- 承重参考：0.2 mm 层高、4 圈墙的 PETG/PLA+ 挂钩用于路由器、光猫、小音箱等几公斤以内物品没问题；更重或长期高温环境请增加墙数/填充或改用 PETG/ASA，并先做小样试装。

## 参考与致谢

调研时参考了以下公开资料与开源项目（几何代码为本项目原创实现；部分思路与 API 用法参考社区项目）：

- [apprentice3d/skadis-generator](https://github.com/apprentice3d/skadis-generator)（MIT）— SKÅDIS 槽位规格、挂钩打印姿态、可掰断支撑柱与 Manifold 用法参考。
- [IKEA Skadis 5×15 mm Slot Clearances & Side-Flat Strong Pegboard Hook STL Geometry in TypeScript](https://dev.to/almighty3d/ikea-skadis-5x15-mm-slot-clearances-side-flat-strong-pegboard-hook-stl-geometry-in-typescript-5804) — 4.6 mm 卡舌宽度、40/20 mm 错位孔距、5 mm 板厚。
- [Skadis T-Nuts Mounting System（Printables 228663）](https://www.printables.com/model/228663-skadis-t-nuts-mounting-system-for-ikea-skadis-pegb) / [Skadis T-Clip System（Printables 256896）](https://www.printables.com/model/256896-skadis-t-clip-system) — 社区实测槽位与板厚差异。
- [Skadis router attachment bracket（Printables 1569363）](https://www.printables.com/model/1569363-skadis-router-attachment-bracket-shortened-and-screwless) / [Benny-Gil/the-101-router-skadis-mount](https://github.com/Benny-Gil/the-101-router-skadis-mount) — 路由器挂架参考。
- [StefanRiese/skadis-generator](https://github.com/StefanRiese/skadis-generator)、[soloh4cker/skadis_shelf_studio_3D](https://github.com/soloh4cker/skadis_shelf_studio_3D) — 浏览器端 SKÅDIS 参数化工具参考。
- [colin2014/skadis-cut-studio](https://github.com/colin2014/skadis-cut-studio) — 板尺寸与槽位预设参考。

## 许可

MIT（见 [LICENSE](LICENSE)）。
