<p align="center">
  <img src="docs/readme/banner.png" alt="洞洞板支架生成器" width="860">
</p>

<p align="center">
  <a href="https://wilsonhuangau.github.io/skadis-bracket-generator/"><img src="https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%BF%E7%94%A8-GitHub%20Pages-0058a3?style=flat-square" alt="在线使用"></a>
  <img src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Web%20%E6%B5%8F%E8%A7%88%E5%99%A8-1f6fc6?style=flat-square" alt="Web 浏览器">
  <img src="https://img.shields.io/badge/%E6%9C%AC%E5%9C%B0%E7%94%9F%E6%88%90-%E6%97%A0%E9%9C%80%E4%B8%8A%E4%BC%A0-ffda1a?style=flat-square" alt="本地生成，无需上传">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/wilsonhuangau/skadis-bracket-generator?style=flat-square&color=555&label=%E8%AE%B8%E5%8F%AF%E8%AF%81" alt="MIT"></a>
</p>

<p align="center">
  <b>输入物品尺寸，生成适配 IKEA SKÅDIS 洞洞板的 3D 打印支架</b><br>
  <a href="https://wilsonhuangau.github.io/skadis-bracket-generator/">在线使用</a> ·
  <a href="#功能特性">功能特性</a> ·
  <a href="#上墙模拟">上墙模拟</a> ·
  <a href="#打印说明">打印说明</a> ·
  <a href="README.en.md">English</a>
</p>

---

洞洞板支架生成器是一个纯前端的参数化 STL 生成器：输入物品的**宽度、深度和高度**，选择极简挂钩、简约双板或全支撑托架，即可实时预览并下载可直接切片的二进制 STL。还可以进入**上墙模拟**，把多件物品和各自生成的支架放到同一块 SKÅDIS 洞洞板上，按真实孔位拖拽、对齐，先看看整体摆放效果再打印。

几何由 [Manifold-3D](https://github.com/elalish/manifold)（WASM）在本地做布尔运算，预览使用 [Three.js](https://threejs.org/)，界面支持**中文 / English** 一键切换，所有计算都在浏览器里完成，文件和尺寸不会上传。

> [!NOTE]
> SKÅDIS 没有官方工程图，以下尺寸来自社区实测（竖槽 5×15 mm、40 mm 孔距 + 20 mm 错位、板厚约 5 mm），非宜家官方数据。打印前建议先用废料试装一个挂钩确认松紧。

## 截图

<p align="center">
  <img src="docs/readme/screenshots/zh-main.png" width="49%" alt="主界面：极简挂钩实时预览">
  <img src="docs/readme/screenshots/zh-wall.png" width="49%" alt="上墙模拟：多物品按孔位摆放">
  <img src="docs/readme/screenshots/zh-slots.png" width="49%" alt="洞洞板半透明：查看挂钩对孔">
  <img src="docs/readme/screenshots/zh-mobile.png" width="49%" alt="移动端界面">
</p>

<details>
<summary>英文界面</summary>
<p align="center">
  <img src="docs/readme/screenshots/en-main.png" width="49%" alt="Main preview (English)">
  <img src="docs/readme/screenshots/en-wall.png" width="49%" alt="Wall simulator (English)">
  <img src="docs/readme/screenshots/en-slots.png" width="49%" alt="Translucent board (English)">
</p>
</details>

<sub>截图来自本仓库的实时 3D 预览，所见即所下载。</sub>

## 功能特性

- **三种支撑结构**：极简挂钩（最省料）、简约双板（均衡）、全支撑托架（最稳固），分别适合小盒子、路由器/光猫和较重的长期摆放设备。
- **真实 SKÅDIS 孔位**：挂钩列吸附在 20 mm 晶格上，同件支架的两个挂钩竖向相隔 40 mm 防转动；卡舌宽 4.6 mm（每边 0.2 mm 间隙），板后倒钩下落 6 mm 锁住。
- **上墙模拟**：添加多个物品，各自带着生成的支架显示在洞洞板上；拖动自动吸附挂钩孔位，支持左对齐与水平对齐，选中任意物品可继续改参数并下载它的 STL。
- **实时 3D 预览**：双面镂空洞洞板（四角 R8.3 mm）、半透明木板 / 模型开关、自动旋转、重置视角；物品示意盒按输入的高度渲染。
- **可选的打印摆放**：极简挂钩按侧躺方向导出（托臂宽度朝上，侧躺 T 与托板下方居中三角加强筋平放），双板与全支撑按直立方向导出；双件默认同床两件排版。
- **不含内置支撑**：导出模型只有零件本体，由切片软件按需生成支撑；可见外轮廓带 R1.5–2.2 mm 圆角，挂钩卡舌与加强筋保持利落直线以保证贴合与连接强度。

## 三种支撑类型

| 类型 | 结构 | 适合 |
| --- | --- | --- |
| **极简挂钩** | 侧躺 T 型：左右各一片窄托臂（默认 20 mm），挂钩居中、无左右挡板；背板在托板下延伸 12 mm，托板下方加一块 3 mm 厚、垂直墙面的居中三角加强筋，向前延伸到物品深度中点（重心） | 最省料、强度更稳；小路由器、小盒子 |
| **简约双板** | 左右各一块较宽的平面托板（默认 32 mm），中间留空，支撑面积和用料均衡 | 路由器、光猫 |
| **全支撑托架** | 一整块完整平面托板，左右加外侧挡边（后高 22 mm 前低）和前挡边 | 最稳固；长期摆放、较重或较宽的设备 |

每个支架使用同一条孔位上的**两个挂钩**（竖向 40 mm 间距）防转动、防点头；挂钩卡舌高 5 mm，穿过 5×15 mm 竖槽后落在槽底，板后 3 mm 厚倒钩下垂 6 mm 锁住。

## 上墙模拟

点预览右上角的**上墙模拟**（或侧栏「03 上墙模拟」的添加按钮）把当前物品放上洞洞板：

- **多物品布局**：点「添加物品（复制当前参数）」增加一件并自动选中，再修改尺寸/高度/支撑类型即可只改这一件；也可退出上墙模拟，在单件预览里调好参数，再点「添加当前物品到墙面」加入已有布局。
- **挂钩严格对孔**：所有墙面物品位置都吸附到 SKÅDIS 孔位晶格（`x` 为 20 mm 列，`z` 按列奇偶错开 20 mm 相位）；自动摆放、拖拽、改尺寸重新计算和对齐后，挂钩都会落在实际槽位里。
- **拖拽吸附**：按住物品沿洞洞板拖动时，吸附到最近的合法挂钩位置；跨到相邻奇偶列时自动上下错开 20 mm。空白处拖动仍旋转视角，滚轮缩放。
- **对齐（同样吸附孔位）**：`左对齐` 保持各自托板高度，将物品左缘对齐到选中物品并取最近合法孔位；`水平对齐` 让托板同高，必要时水平挪 20 mm 匹配列奇偶相位。
- **编辑与下载**：选中墙面物品会把它载入侧栏，可直接修改并下载对应支架 STL；**高级参数也按物品独立保存**，点列表中的 ⚙ 按钮可选中该物品并展开它的高级参数，修改只作用于这一件（不会改其它物品）；调整尺寸导致重叠时会自动避让，也可随时移除单件或清空墙面。

## 参数

- **宽度**：物品沿洞洞板左右方向的尺寸，40–320 mm。
- **深度**：物品从板面向外伸出的尺寸，40–240 mm。
- **高度**：物品垂直板面向上的示意高度，15–300 mm（默认 40）；只影响预览与上墙模拟里的物品示意，不改变支架 STL 结构。
- 常见预设：路由器 160×130×35、光猫 210×140×30、小盒子 100×90×60。
- **高级参数**（默认即可）：
  - 单侧支撑宽度：极简默认 20 mm，简约默认 32 mm；物品太窄时自动收窄并提示。
  - 托板厚度：默认 5 mm（3–10）；前挡边高度：默认 8 mm（0 = 不要前挡边）。
  - 挂钩单边间隙：默认 0.2 mm（卡舌宽 = 5 − 2×间隙 = 4.6 mm）。
  - 洞洞板厚度：默认 5 mm（3–9），挂钩颈长与板后间隙随之调整。
  - 外侧加强挡边：默认开；**极简挂钩固定不带左右挡板**。

## 打印说明

1. 下载 STL 后直接导入切片软件：简约双板 / 全支撑已直立摆好，极简挂钩已侧放摆好，无需旋转。
2. **开启切片器支撑**：模型不含内置支撑，请在挂钩卡舌和加强筋下侧悬垂处按需开启支撑。
3. 推荐 **0.2 mm 层高、4 圈外墙、25% 填充，PETG 或 PLA+**。
4. 安装时把卡舌对准竖槽、先上提约 6 mm 推入，再落下让板后倒钩锁住。

> [!IMPORTANT]
> 社区实测数值存在少量公差差异，批量打印前请先用废料打印一个挂钩试装，必要时在「高级参数」里把单边间隙从 0.2 mm 调到 0.25–0.3 mm。

## 常见问题

<details>
<summary><b>为什么半透明视图里钩舌没有居中在槽里？</b></summary>

挂钩卡舌高 5 mm、槽高 15 mm，挂上后靠重力落在**槽底**（卡舌底边与槽底齐平），所以槽上方留空是正常挂稳位置；安装时需先上提约 6 mm 才能越过板后倒钩。
</details>

<details>
<summary><b>为什么左对齐后物品边缘还差几毫米？</b></summary>

洞洞板挂钩必须落在 20 mm 列与奇偶错位的 40 mm 行上，不同宽度/支撑类型的物品受晶格限制，左对齐时会取最近合法孔位，边缘误差不超过 20 mm；水平对齐必要时水平挪 20 mm 匹配列相位，以保证挂钩真正对孔。
</details>

<details>
<summary><b>上墙拖动为什么会自动跳 20 mm？</b></summary>

这是 SKÅDIS 的孔位吸附：位置不是任意坐标，而是让所有挂钩落入真实槽位的离散安装点；横向换到相邻奇偶列时，行相位会自动错开 20 mm。
</details>

<details>
<summary><b>全支撑托架太宽，超过热床怎么办？</b></summary>

全支撑默认宽度 = 物品宽度 + 2×0.5 mm 侧隙 + 2×3 mm 侧挡边。打印件超过约 250 mm 时侧栏会给出热床提示；可关闭左右侧挡边、改用双板/极简挂钩，或确认自己的打印平台尺寸。
</details>

## 从源码构建

需要 Node.js 20.19+ 或 22.12+（Vite 8 要求）。

```bash
npm install
npm run dev        # 开发预览，默认 http://localhost:5173
npm run build      # 产出 docs/ 静态站点（相对路径，GitHub Pages 从 main /docs 发布）
npm run preview    # 预览 docs/
npm run verify     # 几何 / STL / 上墙吸附自检（Node，无需浏览器）
```

`npm run verify` 会直接加载 WASM 内核，检查 3 种类型 × 5 组尺寸的体积、单实体连通性、孔位晶格对齐、打印方向、二进制 STL 结构，以及物品高度与上墙自动摆放/吸附/对齐/边界限制。当前为 **40550 项检查全部通过**。

## 尺寸依据

- 竖槽 5 × 15 mm 圆头长槽，板厚约 5 mm（喷漆 MDF）。
- 孔位晶格：x = 20·i，z = 20·k + 相位，i、k 同奇偶；同行/列孔距 40 mm，相邻列水平错开 20 mm、竖向下沉 20 mm。
- 挂钩卡舌高 5 mm、宽 4.6 mm（每边 0.2 mm 间隙）；板后间隙 0.3 mm；倒钩厚 3 mm、向下延伸 6 mm。两个挂钩竖向中心在托板上方 8 mm 与 48 mm（槽中心 13 mm 与 53 mm）。

## 许可证

[MIT](LICENSE)。
