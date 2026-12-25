# 3D 拆解实验室 · 3D Teardown Lab

**纯离线、零外部依赖**的交互式 3D 机械拆解工作台与赛道物理驾驶模拟器。通过统一壳层窗口（`app/shell.html`）集成三大独立 3D 实验室：**14 台超跑整车拆解与赛道驾驶**、**迈巴赫 S680 拆解台**、**QX-450 四旋翼无人机拆解台**。

> An offline-ready, zero-dependency interactive 3D teardown workbench & circuit simulator featuring **14 supercars/hypercars**, a **Maybach S680**, and a **QX-450 quadcopter drone**, all running smoothly in a single browser window with lazy WebGL tab caching.

<p align="center">
  <img src="docs/screenshots/ferrari-explode.png" width="49%" alt="Ferrari 458 爆炸拆解视图" />
  <img src="docs/screenshots/circuit-track.png" width="49%" alt="赛道驾驶模式" />
</p>
<p align="center">
  <img src="docs/screenshots/valkyrie-explode.png" width="49%" alt="Aston Martin Valkyrie 拆解视图" />
  <img src="docs/screenshots/chiron-explode.png" width="49%" alt="Bugatti Chiron 拆解视图" />
</p>

---

## 三大实验室与模型清单

### 1. 整车拆解 & 赛道驾驶（`ferrari-f458/`）— 共 14 台超跑

所有模型均已预编译为离线 JS 网格包（位于 `ferrari-f458/models/`），开箱即用、无需联网下载：

| 键名 | 车型 | 模型文件 |
| --- | --- | --- |
| `ferrari` | Ferrari 458 Italia | `models/ferrari458.js` |
| `laferrari` | Ferrari LaFerrari | `models/laferrari.js` |
| `chiron` | Bugatti Chiron | `models/chiron.js` |
| `chiron_ss` | Bugatti Chiron Super Sport | `models/chiron_ss.js` |
| `bolide` | Bugatti Bolide | `models/bolide.js` |
| `tourbillon` | Bugatti Tourbillon | `models/tourbillon.js` |
| `valkyrie` | Aston Martin Valkyrie | `models/valkyrie.js` |
| `valhalla` | Aston Martin Valhalla | `models/valhalla.js` |
| `p1` | McLaren P1 | `models/p1.js` |
| `senna` | McLaren Senna | `models/senna.js` |
| `jesko` | Koenigsegg Jesko | `models/jesko.js` |
| `revuelto` | Lamborghini Revuelto | `models/revuelto.js` |
| `mc12` | Maserati MC12 | `models/mc12.js` |
| `huayra_r` | Pagani Huayra R | `models/huayra_r.js` |

- 支持 **总成级爆炸拆解**、部件点击高亮与隔离查看、发动机点火声浪（Web Audio 合成）与车身抖动。
- 一键切换 **赛道驾驶模式**（5.93 km 赛道，5 种机位含座舱视角、自动导播电影模式、天气切换、自动驾驶 / 手动接管驾驶）。

### 2. 迈巴赫 S680（`maybach-s680/`）
- V12 旗舰轿车 **10 大总成** 拆解、标注、隔离与参数检视。

### 3. 无人机 QX-450（`drone-qx450/`）
- 四旋翼无人机 **10 大模块**（机架、电机、电调、飞控、电池、螺旋桨等）拆解与结构讲解。

---

## 核心特色

- **纯离线运行，零 npm 依赖**：Three.js 与 HDRI 环境贴图均内置于各场景的 `vendor/` 目录。
- **单窗口多实验室切换**：顶栏标签栏按需懒加载 iframe，隐藏场景自动暂停渲染，避免多 WebGL 上下文抢占显存；支持一键「释放内存」。
- **内置轻量本地服务（`app/server.js`）**：仅绑定 `127.0.0.1`（默认端口 `17800`，占用时自动递增），带健康检查与闲置自动退出机制。
- **Windows 无黑框启动器**：双击根目录 `启动.vbs`（或 `app/start.vbs`）即可后台启动服务并打开独立应用窗口。

---

## 快速开始

### 方式一：跨平台命令行（Windows / macOS / Linux）

环境要求：[Node.js](https://nodejs.org/) 16+（无任何第三方依赖，无需 `npm install`）。

```bash
git clone https://github.com/WZX73938-maker/3d-teardown-lab.git
cd 3d-teardown-lab
npm start
# 或直接运行：node app/server.js
```

启动后在浏览器打开终端输出的地址（默认 **`http://127.0.0.1:17800/app/shell.html`**）。

### 方式二：Windows 双击启动

双击根目录 **`启动.vbs`**（确保系统已安装 Node.js），会自动启动本地服务并打开浏览器应用窗口；退出可点击顶栏「退出」按钮或运行 `app/stop.vbs`。

> 说明：请勿直接双击打开 `.html` 文件，因为跨模块加载与音频/资源需要本地 HTTP 服务。

---

## 快捷键指南

### 切换实验室

| 快捷键 | 场景 |
| --- | --- |
| `Alt` + `1` | 整车拆解（14 台超跑 & 赛道） |
| `Alt` + `2` | 迈巴赫 S680 |
| `Alt` + `3` | 无人机 QX-450 |
| `?` | 打开/关闭快捷键帮助弹窗 |

### 拆解台模式

| 操作 / 按键 | 功能 |
| --- | --- |
| 左键拖拽 / 右键拖拽 / 滚轮 | 旋转视角 / 平移焦点 / 阻尼缩放 |
| 双击部件 | 聚焦到对应总成 |
| `E` | 展开 / 收拢拆解 |
| `1` – `0` | 快捷选择总成 |
| `O` | 单独查看 / 退出隔离 |
| `I` | 发动机点火声浪与抖动 |
| `A` / `L` / `G` | 自动旋转 / 部件标注 / 地面网格 |
| `R` / `Esc` | 复位视角 / 取消选中 |

### 赛道驾驶模式

| 按键 | 功能 |
| --- | --- |
| `T` | 进入赛道模式 |
| `W A S D` / 方向键 | 接管驾驶（油门 / 转向 / 刹车） |
| `R` | 交还自动驾驶 |
| `C` | 循环切换 5 种机位（含座舱） |
| `D` | 开关自动导播电影模式 |
| `B` | 切换天气（晴 / 雨 / 风 / 暴 / 动态） |
| `M` | 开关引擎声浪 |
| `H` | 精简 / 展开底部控制栏 |
| `Space` | 暂停 / 继续物理仿真 |
| `Q` / `Esc` | 返回拆解台 |

---

## 目录结构

```text
3d-teardown-lab/
├── 启动.vbs                   # Windows 无黑框一键启动器
├── package.json               # 零依赖启动脚本（npm start）
├── app/
│   ├── server.js              # 本地静态 HTTP 服务（127.0.0.1:17800）
│   ├── shell.html / .css / .js # 统一工作台壳层、标签切换与帮助弹窗
│   ├── smooth.css / .js       # 交互过渡与平滑体验增强
│   ├── world.js               # 公共场景辅助模块
│   ├── start.vbs / stop.vbs   # 启动与停止脚本
│   ├── icon.ico               # 应用图标
│   └── tools/                 # 模型转换与自动化检查工具（开发用）
├── ferrari-f458/              # 14 台超跑拆解台 + 赛道驾驶模式
│   ├── index.html / styles.css / app.js / track.js / audio.js
│   ├── models/                # 14 个预编译离线车型网格文件（.js）
│   └── vendor/                # 离线 Three.js 与 HDRI 环境贴图
├── maybach-s680/              # 迈巴赫 S680 拆解台（含 vendor/）
├── drone-qx450/               # QX-450 四旋翼无人机拆解台（含 vendor/）
└── docs/screenshots/          # README 展示截图
```

---

## 归属与许可

- 本项目集成与开发：**WZX73938-maker**（<wzx73938@gmail.com>）
- 渲染引擎：内置 Three.js（MIT License）。
- 代码许可证：[MIT License](LICENSE)（各车型品牌名称与外观设计商标归原权利人所有，本项目仅用于个人学习与非商业 3D 交互展示）。
