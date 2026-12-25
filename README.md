# 宗谱 · Family Tree

> 本地优先、离线可用的中文族谱桌面软件。用 Electron + React + TypeScript，把人物、婚姻、亲子关系与生卒迁徙资料整理成一份可以长期维护的家族档案。

**当前状态：M0 工程骨架已完成并通过验证，并完成全屏大门、族系切换与族系设置迭代。** 应用打开先见全屏大门，匾额显示当前族系；推门进入世系图。顶部栏与匾额都可以切换陈氏、赵氏等族系，顶部还可进入“族系设置”添加新族系。

![宗谱大门首页](docs/screenshots/home.png)

| 切换族系 | 族系设置 |
| --- | --- |
| ![切换族系](docs/screenshots/family-menu.png) | ![族系设置](docs/screenshots/family-settings.png) |

| 世系图 | 成员名录 |
| --- | --- |
| ![世系图](docs/screenshots/tree.png) | ![成员名录](docs/screenshots/members.png) |

![添加家族成员](docs/screenshots/member-form.png)

## M0 已实现

- **全屏宗谱大门**：屋顶、立柱、双扇门与台阶贴边铺满整个窗口；门环、可切换匾额与门联保留。首页不再显示工作区顶部栏，顶部覆盖栏仅保留左上角品牌和右上角入口：轻推门环、按 Enter 或点击“推门入谱”入内，“族系设置”管理族系；也可从工作区“首页”/品牌区随时返回。
- **多族系切换与添加**：顶部栏族系按钮与大门匾额均可展开族系列表，在陈氏宗谱、赵氏宗谱等族系间切换；顶部“族系设置”可查看已存在族系并添加新族系，创建后自动切换。新族系可选择填写始祖姓名与简介；各族系独立保存人物、关系和世次。
- **顶部栏导航**：移除左侧栏，把族系切换、首页/世系图/成员名录、搜索、添加成员、数据目录、族系设置与保存状态统一收进顶部栏；统计概览移到页头，引言成为大门门联。
- **世系图**：按世次自动布局，配偶相邻、子女居中；支持平移、缩放、适应画布、节点选中、顶部栏搜索聚焦、在成员名录中定位人物。
- **人物档案**：详情面板展示字号、世次、生卒、地域、职业、小传，以及父母、配偶、子女；亲属卡片可直接跳转。
- **成员名录**：顶部栏搜索实时筛选；页内按世次、性别筛选。
- **录谱表单**：新增与编辑人物，支持不精确日期、父母关联、多位配偶；表单校验与领域校验双重把关。
- **关系模型**：人物 + 家庭单元（Union）+ 亲子链接（ChildLink），从第一版支持多段婚姻、共同父母；为收养、继亲、排行预留模型空间。
- **本地族谱库**：多个族系统一保存在 `family-tree.json` 的族谱库文档（`schemaVersion: 2`）中；原子写入并自动保留最近 5 份备份；损坏的数据文件不会被覆盖，界面会给出阻塞错误页。旧版单族谱数据首次加载会自动迁移并先留下备份。
- **安全基线**：contextIsolation、sandbox、禁用 nodeIntegration、最小化 preload API、生产 CSP、导航/新窗口/权限限制、IPC 发送方校验。
- **质量保障**：38 个单元测试 + 真实 Electron 进程的 Playwright 冒烟测试；覆盖全屏大门、键盘/门扇进入、顶部栏搜索与导航、族系切换与添加、重启后族系持久化、成员新增/编辑/删除、亲属跳转、名录定位与损坏数据错误页。
- **Windows 打包**：`npm run package` 已验证，可生成未签名的目录版 `release/win-unpacked/宗谱.exe`。

## 技术栈

| 层次 | 选择 |
| --- | --- |
| 桌面运行时 | Electron 45.8.2 |
| 界面 | React 19.3.1 + TypeScript 5.9.3（strict） |
| 构建 | electron-vite 6 + Vite 7 + @vitejs/plugin-react |
| 世系图 | @xyflow/react 12 |
| 样式 | 原生 CSS + 设计令牌，无整套 UI 组件库 |
| 持久化 | 主进程 JSON Repository，原子写入 + 自动备份 |
| 测试 | Vitest 5 + playwright-core（Electron） |
| 代码质量 | ESLint 10 + Prettier 3 |
| 打包 | electron-builder 26（Windows NSIS 配置） |

## 快速开始

### 环境

- **Node.js >= 22.14.0**；本轮使用 `22.14.0 LTS` 验证，长期建议升级到 Node 24 LTS。
- npm（使用仓库内的 `package-lock.json`）。
- 首次 `npm install` 会通过根 `postinstall`（`install-electron`）下载 Electron 运行时。若下载较慢，可先设置镜像：

```powershell
# PowerShell，可选
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
npm install
```

### 启动

```powershell
git clone https://github.com/glzhao-z/family-tree.git
cd family-tree
npm install
npm run dev
```

> 如果你的终端或自动化环境预置了 `ELECTRON_RUN_AS_NODE`，启动前需要移除该变量，否则 Electron 会以 Node 模式运行而不会显示窗口：`Remove-Item Env:ELECTRON_RUN_AS_NODE`。

### 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Vite 开发服务器与 Electron 窗口（HMR） |
| `npm run build` | 类型检查并构建 main / preload / renderer 到 `out/` |
| `npm start` | 预览构建产物 |
| `npm run typecheck` | 检查 node / web / test 三套 TypeScript 配置 |
| `npm test` | 运行 Vitest 单元测试 |
| `npm run lint` | 运行 ESLint |
| `npm run smoke` | 构建并启动真实 Electron 进程执行冒烟测试 |
| `npm run package` | 生成未安装的 Windows 目录版本 |
| `npm run dist` | 生成 Windows NSIS 安装包 |

### 数据保存在哪里

- Windows：`%APPDATA%\Zongpu\data\family-tree.json`（族谱库文档，`schemaVersion: 2`，包含全部族系与当前选中族系）
- 自动备份：`%APPDATA%\Zongpu\data\backups\`（保留最近 5 份；备份覆盖整个族谱库）
- 损坏文件副本：`%APPDATA%\Zongpu\data\family-tree.corrupt-*.json`
- 可在工作区顶部栏点击文件夹图标直接打开数据目录；错误页也保留“打开数据文件夹”。
- 开发与测试时可通过 `FAMILY_TREE_USER_DATA` 覆盖数据目录；该覆盖仅在非 packaged 模式下生效。

首次启动会自动生成一份 14 人、4 个世次、5 段婚姻的示例族谱（谱名“陈氏宗谱”）。之后可以在族系设置中添加“赵氏宗谱”等其他族系；每次保存都会保留当前族系与各族的成员。旧版单族谱 `schemaVersion: 1` 文件会先备份，再自动迁移为族谱库。

## 架构一览

```text
React 界面 → window.familyApi → preload → ipcRenderer.invoke
          → 主进程 IPC handler → 共享领域规则 → FamilyStore → JSON + 备份
```

- **main**：窗口生命周期、安全策略、IPC、数据存储；只有主进程可以访问文件系统。
- **preload**：通过 `contextBridge` 暴露白名单 API，不暴露原始 `ipcRenderer`。
- **renderer**：React 页面与组件、React Flow 世系图、受控表单。
- **shared**：类型、领域规则、世次推导、校验、IPC 契约和示例数据，主进程与渲染进程共用。

无需独立后端或 HTTP 服务：这是单机、本地优先应用，主进程就是本地后端，IPC 就是前后端契约。详细论证见[技术选型](docs/02-technology-selection.md)的“关于前后端分离”一节。

## 已知边界（M0）

- 单机单人使用；多族系已支持创建与切换，但重命名、删除、归档/合并、云同步、账号与协作尚未实现。全部族系暂存在同一个 `family-tree.json` 族谱库文件中，备份也以整个族谱库为单位。
- 界面仅开放亲生父母关系；收养/继亲/寄养等关系类型已在数据模型中预留，尚未提供编辑入口。
- 世次自动推导，人工校正字段（`generationOverride`）已预留但未开放界面；跨代婚配等特殊谱系可能需要后续完善。
- 世系图当前只读、不可拖拽节点；直系祖先图、分支折叠、PDF/GEDCOM 导入导出、撤销重做、照片和来源引证列入后续版本。
- 自动备份已落盘，但“从备份恢复”的界面入口尚未实现。
- Windows 目录版已验证；NSIS 安装包、代码签名与自动更新作为 M1 验收项；macOS/Linux 未测试。
- 成员表单暂未暴露别名、隐私级别与世次校正字段；编辑时会保留其已有值。
- 首页大门暂不支持自定义背景、封面标题或音效；匾额直接读取当前谱名。

完整限制、实现细节与验证记录见[开发指南](docs/03-development-guide.md)。

## 项目文档

- [需求分析](docs/01-requirements-analysis.md)
- [技术选型与实现方案](docs/02-technology-selection.md)
- [开发指南（M0 实现记录）](docs/03-development-guide.md)

## 后续路线

- **M1 首个可用版本**：补齐 P0（备份恢复入口、完整关系维护、族系重命名/删除/归档、导入前备份、发布打包），形成可供家人试用的 Windows 版本。
- **M2 V1.0**：直系祖先图、分支折叠、JSON/GEDCOM 导入导出、PDF/打印、撤销重做、照片与来源、跨族系检索与族系迁移。
- **M3**：大数据量布局优化、本地加密、CSV、全关系图、主题与自动更新。

## 远程仓库

`https://github.com/glzhao-z/family-tree` — 文档、M0 实现与测试按阶段提交并同步。

## 许可

当前为未声明开源许可的内部项目（`UNLICENSED`）。
