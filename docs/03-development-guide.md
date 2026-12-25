# 宗谱 · 开发指南（M0）

| 项目 | 内容 |
| --- | --- |
| 版本 | v0.4（M0 实现 + 全屏大门/多族系） |
| 日期 | 2026-12-25 |
| 适用代码 | `main` 分支 M0 实现与族系迭代 |
| 需求分析 | [01-requirements-analysis.md](./01-requirements-analysis.md) |
| 技术选型 | [02-technology-selection.md](./02-technology-selection.md) |

## 1. 当前阶段

**M0 工程骨架已完成。** 这是一个可以真实启动、浏览、编辑并持久化的 Electron 桌面应用，不是纯静态原型。M0 的重点是把“领域模型 → 本地存储 → 类型化 IPC → React 界面 → 自动化验证”整条链路打通，为 M1 补全 P0 和后续功能提供稳定底座。

当前实现的功能：

- Electron 窗口、应用图标、单实例与开发快捷键。工作区为单一深色顶部栏，承载族系切换、首页/世系图/成员名录导航、搜索、添加成员、数据目录、族系设置与保存状态；左侧栏已移除。
- 示例族谱：谱名“陈氏宗谱”，陈氏四世、14 位成员、5 个家庭单元、8 条亲子链接；位于本地族谱库中。
- 全屏大门首页：屋顶、立柱、双扇木门与台阶贴边铺满整个窗口，配黄铜门环、匾额与门联；首页不渲染工作区顶部栏，顶部覆盖栏只保留左上角品牌及右上角进入提示、“推门入谱”和“族系设置”。匾额是族系切换入口；点击门扇/“推门入谱”或按 Enter 进入；从顶部栏“首页”/品牌区可随时返回。
- 多族系：可创建“赵氏宗谱”等新族系、在匾额/顶部栏族系列表中切换；创建时可填始祖与简介；当前族系与全部族系持久化，旧版单族谱自动迁移。
- 世系图：自动布局、节点/婚姻边/亲子边、选中高亮、缩放平移、适应画布、节点点击、顶部栏搜索聚焦、从成员名录定位人物。
- 人物档案面板：生卒日期、字号、地域、职业、小传、父母/配偶/子女关系与亲属跳转。
- 成员名录：顶部栏搜索实时筛选、世次筛选、性别筛选、排序、行内查看世系/编辑/移出。
- 页头家族概览：世次、成员、家庭统计收进页头右侧；原侧栏引言移至大门门联。
- 新增/编辑表单：基本资料、父亲、母亲、多位配偶；客户端校验 + 主进程领域校验。
- 本地族谱库 JSON 存储：`schemaVersion: 2` 保存全部族系与当前选中族系；原子写入、最近 5 份自动备份、损坏文件保留、错误页；旧版单族谱迁移前先备份。
- 单元测试与真实 Electron 冒烟测试。

## 2. M0 验收结果

验证环境：Windows、Node `22.14.0`、npm `10.9.2`、Electron `45.8.2`。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 开发模式启动 | `npm run dev` | 通过：Vite + Electron 窗口正常打开；窗口加载 14 位示例成员、预加载 API 可用，StrictMode 下无控制台错误 |
| 类型检查 | `npm run typecheck` | 通过（node / web / test 三套配置） |
| 代码检查 | `npm run lint` | 通过 |
| 格式检查 | `npm run format:check` | 通过 |
| 单元测试 | `npm test` | 通过：3 个文件、38 个用例 |
| 生产构建 | `npm run build` | 通过：main 约 70 kB、preload 约 1.0 kB、renderer JS 约 1.18 MB、CSS 约 87 kB |
| 真实 Electron 冒烟 | `npm run smoke` | 通过（见下文步骤） |
| Windows 目录版打包 | `npm run package` | 构建通过：生成 `release/win-unpacked/宗谱.exe`，未签名。M0 基线曾启动验证目录版；本轮多族系功能通过真实 Electron 冒烟与开发模式验证，目录版启动复验尚未执行 |
| NSIS 安装包 | `npm run dist` | 尚未在 M0 验证，列入 M1 |

冒烟测试（Playwright Electron，使用隔离的临时 `userData`）覆盖：

1. 启动后出现贴边铺满窗口的大门首页，匾额显示“陈氏宗谱”，无工作区顶部栏，顶部“推门入谱”与“族系设置”可用。
2. 按 Enter 推门进入工作区；世系图适配置画布，显示 14 位示例成员，默认选中始祖。
3. 顶部栏搜索“知行”并按 Enter 聚焦；点击详情中的亲属卡片“陈明哲”跳转。
4. 点击顶部栏“添加成员”，添加带父母的人物“陈知远”；世系图更新为 15 个节点。
5. 完全退出并重新启动：全屏大门再次出现；点击左门扇进入，确认新成员仍存在。
6. 进入成员名录；顶部栏搜索“知远”筛选为 1 行，点击“清除筛选”恢复 15 行。
7. 从成员名录“在世系图中查看”，验证页面切换、选中人物与视口居中。
8. 编辑人物职业并确认成员列表更新。
9. 打开移出确认框，移出该成员并恢复为 14 人。
10. 点击顶部栏“首页”返回全屏大门，打开“族系设置”创建“赵氏宗谱”（始祖“赵明德”）；创建后匾额更新。
11. 打开匾额族系菜单，确认陈氏/赵氏两个族系并来回切换；随后登门进入赵氏，改用顶部栏族系切换器在陈氏/赵氏之间切换。
12. 重新启动，确认当前族系仍为赵氏、两个族系都保留。
13. 用损坏的 `data/family-tree.json` 重新启动，确认显示阻塞错误页、不显示大门、不覆盖原文件。

> 冒烟脚本在 `scripts/smoke.mjs`；失败时会把截图保存到 `artifacts/`，并保留临时数据目录用于排查。

运行截图位于 `docs/screenshots/`：

- [全屏大门首页](./screenshots/home.png)
- [切换族系](./screenshots/family-menu.png)
- [族系设置](./screenshots/family-settings.png)
- [推门过渡](./screenshots/gate-opening.png)
- [世系图](./screenshots/tree.png)
- [成员名录](./screenshots/members.png)
- [成员表单](./screenshots/member-form.png)

## 3. 环境与安装

- 需要 Node.js `>=22.14.0`；已验证 `22.14.0 LTS`，长期建议升级到 Node 24 LTS。
- 使用 npm 与仓库内 `package-lock.json`，不要混用不同版本的 lockfile。
- Electron 45 的 npm 包不再自带 postinstall；根 `package.json` 通过 `"postinstall": "install-electron"` 下载运行时。网络受限时可以设置 `ELECTRON_MIRROR` 后再安装。
- 在部分自动化环境里，进程会继承 `ELECTRON_RUN_AS_NODE`，它会让 Electron 以 Node 模式启动而不显示窗口。从这类终端启动前需要清除该环境变量。
- 代码基线：TypeScript strict、ESLint 10 flat config、Prettier；运行 `npm run lint`、`npm run format:check` 可检查。

安装与启动：

```powershell
npm install
npm run dev
```

首次运行会在本机数据目录生成示例族谱；`npm install` 后如果没有生成 `node_modules/electron/dist`，先执行 `npm run postinstall` 或重新运行 `npm install`。

## 4. 目录结构（当前实际）

```text
family-tree/
├─ docs/
│  ├─ 01-requirements-analysis.md
│  ├─ 02-technology-selection.md
│  ├─ 03-development-guide.md
│  └─ screenshots/
├─ resources/                  # icon.png / icon.ico
├─ scripts/
│  └─ smoke.mjs
├─ src/
│  ├─ main/
│  │  ├─ index.ts              # 生命周期、窗口、单实例、路径、图标
│  │  ├─ ipc.ts                # IPC handlers、来源校验、结果信封
│  │  ├─ security.ts           # CSP 响应头、权限策略、导航拦截
│  │  └─ store/
│  │     ├─ familyStore.ts     # 族谱库加载、串行写入、备份、迁移、损坏处理
│  │     └─ atomicFile.ts      # 临时文件 + fsync + rename
│  ├─ preload/
│  │  └─ index.ts              # contextBridge 白名单 API
│  ├─ shared/
│  │  ├─ types.ts              # 领域类型
│  │  ├─ dates.ts              # 不精确日期解析/显示/比较
│  │  ├─ relations.ts          # 关系查询与派生
│  │  ├─ generations.ts        # 世次推导
│  │  ├─ validation.ts         # 文档结构与业务不变量校验
│  │  ├─ commands.ts           # upsertPerson / removePerson / createFamilyBook 领域命令
│  │  ├─ demo.ts               # 示例族谱
│  │  ├─ ipc.ts                # 通道、FamilyApi、返回类型
│  │  ├─ errors.ts             # AppError
│  │  └─ csp.ts                # 生产 CSP 内容
│  └─ renderer/
│     ├─ index.html
│     └─ src/
│        ├─ App.tsx
│        ├─ main.tsx
│        ├─ pages/             # TreePage / MembersPage
│        ├─ components/        # TopBar / FamilySwitcher / FamilyMenuList / FamilySettingsModal / GateCover / TopBarSearch / FamilyStats / 表单、详情、确认框、...
│        │  └─ tree/           # PersonNode / FamilyEdges
│        ├─ lib/               # api、format、treeLayout（含单测）
│        └─ styles/            # tokens / base / layout / topbar / gate / family / tree / members / modal
├─ package.json
├─ electron.vite.config.ts
├─ electron-builder.yml
├─ tsconfig.*.json
├─ eslint.config.mjs
└─ README.md
```

## 5. 架构与数据流

```text
React 页面/组件
  → window.familyApi（preload contextBridge）
    → ipcRenderer.invoke
      → 主进程 handler（校验发送方，捕获错误）
        → shared 领域命令/校验
          → FamilyStore（队列 + 原子写入 + 备份）
            → %APPDATA%/Zongpu/data/family-tree.json
```

- **renderer 不访问 Node / 文件系统**；唯一数据写入口是主进程领域命令。
- **preload 不承载业务逻辑**，只映射通道。
- **shared** 不依赖 Electron、Node 专属文件系统或 DOM 专有 API，便于单测和后续复用。
- IPC 统一返回 `{ ok: true, data } | { ok: false, error: { code, message } }`。界面不显示堆栈和内部异常细节；主进程日志保留错误对象。

实际 IPC 通道：

| 通道 | 说明 |
| --- | --- |
| `family:get-library` | 读取族谱库：当前族系文档、全部族系摘要与当前族系 id |
| `family:switch-book` | 切换当前族系并写回族谱库 |
| `family:create-book` | 新建族系（可选创建始祖）并自动切换 |
| `family:upsert-person` | 在当前族系中新增/编辑人物并协调父母、配偶关系 |
| `family:remove-person` | 在当前族系中移出人物并清理关系 |
| `family:get-data-info` | 返回数据目录、主文件、备份目录 |
| `family:open-data-folder` | 在系统文件管理器中打开数据目录 |

## 6. 关键实现说明

### 6.1 数据目录与可靠性

- 主进程在 ready 之前把 `userData` 固定为 `%APPDATA%/Zongpu`，使 `npm run dev` 和安装包的读写位置一致。
- 数据文件：`%APPDATA%/Zongpu/data/family-tree.json` 存放族谱库：`schemaVersion: 2`、`activeBookId`、`books`（每个族系一个 `schemaVersion: 1` 的 `FamilyBookDocument`）。备份：`%APPDATA%/Zongpu/data/backups/family-tree-<timestamp>-<seq>.json`，保留最近 5 份，备份单位是整个族谱库。
- 测试通过 `FAMILY_TREE_USER_DATA` 指向独立目录；该覆盖只在非 packaged 模式下生效，并会跳过单实例锁。
- 保存流程：领域校验 → 序列化整库 → 同目录临时文件写入并 `fsync` → 当前文件复制成备份 → rename 替换。写失败不更新内存状态。
- 旧版单族谱（`schemaVersion: 1`）首次加载时：校验通过 → 先备份旧文件 → 写入单本族谱库（`schemaVersion: 2`）；不会丢失原有族谱。
- 新建/切换族系同样走串行写入队列：`createBook` 生成新族系并设为当前；`switchBook` 只修改 `activeBookId`。名称唯一性在写入前检查，并再次由 `validateLibrary` 校验。
- 启动加载失败：`init()` 不抛出致命异常；Store 进入 fatal 状态并保留错误；`getLibrary`/`getSnapshot` 等方法返回 `DATA_CORRUPT`/`STORAGE_ERROR`。界面显示阻塞错误页，仍可打开数据文件夹。
- JSON 损坏或结构非法时（含族谱库结构错误），不覆盖原文件；同时复制到 `family-tree.corrupt-<timestamp>.json`。

### 6.2 关系命令

- `createFamilyBook` 生成新的空族系；`founderName` 存在时以该姓名创建第一位成员（性别、生死状态暂记为“不详”），并自动成为该族系始祖。族系名称必填且去掉首尾空白，重名在 `FamilyStore` 层拒绝。
- `PersonEditorInput` 携带完整资料、可选 `parentIds`、可选 `spouseIds`；编辑时省略关系字段表示保留原关系，M0 表单总是提交完整关系。所有人物命令都作用于当前活动族系。
- **父亲/母亲**：按所选父母集合查找完全匹配的 Union；找不到则创建 `coparent` Union；若该对父母已有婚姻 Union，则直接复用。写入一条 `relation: 'biological'` 的 ChildLink，并把界面选择的称谓写入 `parentRoles`。
- **多位配偶**：每位配偶保持一个 `marriage` Union。若两人已因共同子女存在 `coparent` Union，则将其升级为 `marriage`，不创建重复单元。
- **解除配偶**：没有子女的 Union 删除；有子女的 Union 转为 `coparent` 并保留，避免丢失亲子关系。未再被引用的 `coparent`/`unknown` Union 会被清理。
- **移出人物**：只解除该人物相关的亲子链接与 Union 成员关系，不级联删除他人。若有子女的婚姻 Union 只剩一位伴侣，则转为 `coparent`；无子女或彻底失效的 Union 被移除。若移出始祖，则从未被移出者中按世次、出生时间重新选择。
- **不变量**：人物/Union/ChildLink 引用完整；同一对人物最多一个两伴侣 Union；每位人物最多一条亲生父母链接；禁止自指、祖先环、人物与自己的祖先/后代成为伴侣；死亡日期不得早于出生日期。
- 父亲/母亲槽位以外的异常角色组合会被 `getParentSlots` 归一化到两个槽位；M0 界面面向常规父母结构，数据层保留 `ParentRole = 'parent'`。

### 6.3 世次推导

- 规则：始祖为第 1 世；同一 Union 的伴侣同世；亲生子女 = 父母世次最大值 + 1；领养/继亲链接不改变血缘世次。
- 算法：构建 Union 伴侣边 + 亲生亲子边的连通分量；每个分量优先使用 `founderId`、`generationOverride` 或最早的根作为起点；随后迭代传播（伴侣补全、子女世次上调），直至稳定。
- 界面只显示“第 N 世”；`generationOverride` 已预留并被编辑表单保留，但没有界面入口。
- 已知边界：跨代婚姻、远亲婚配等导致伴侣双方各有不同世代来源的复杂谱系，当前启发式推导可能以其中一条路径为准；后续需要显式冲突提示与人工校正入口。

### 6.4 世系图

- 布局函数 `src/renderer/src/lib/treeLayout.ts` 是纯函数，有独立单元测试。
- Union 用并查集合并成员组；以始祖或最早一代为根递归布局；父母在子女整体上方居中，伴侣相邻，子树之间保留固定间距。
- 布局不依赖 React 组件；`buildFlowGraph` 将布局转换为 React Flow 节点与边，签名只包含节点位置，用来判定是否需要重新适配画布。
- 婚姻/共同父母边使用自定义 `union` 边；亲子边使用正交折线 `descent` 边，选中人物时高亮相连边。
- M0 节点不可手工拖拽；React Flow 的受控节点未经过 `onNodesChange`，不会把测量结果写回 `userNode`，因此 TreePage 直属订阅内部 `nodeLookup`，当每个节点都有内部尺寸与 `handleBounds` 时才执行 `fitView`。这是调试后确定的关键实现细节，改动这里时需要保留测试。
- 顶部栏搜索、页面内“在世系图中查看”通过 `setCenter` 聚焦；直接点击节点只在当前视口中选中，不改变视口。
- 每次布局签名变化或节点重新测量完成后会重新适配画布；选中人物变化不触发重新适配。
- 从大门首页返回再进入时，`TreePage` 会重新挂载并再次适配画布；选中的成员与上次所在页面由 `App` 保留。

### 6.5 界面

- 设计令牌定义在 `styles/tokens.css`；整体为暖纸色底、墨绿外壳、朱砂强调色，标题用宋体/思源宋体系统字体，正文用中文无衬线体。
- 没有引入 UI 组件库；按钮、输入、`<dialog>`、原生单选组等原生语义优先。
- **全屏大门首页**：首页只渲染 `GateCover`，不渲染工作区 `TopBar`；`.gate-showcase` 与 `.gate-scene` 固定为 100vw × 100vh，屋顶、左右立柱、门扇和台阶按视口比例贴边铺满，`.gate-roof` 的 SVG 以 `preserveAspectRatio="none"` 与 24.19% 高度适配整屏。顶部覆盖全局拖拽区 `gate-chrome`：左侧品牌，右侧 Enter 提示、“推门入谱”与“族系设置”；`titleBarOverlay` 高度仍为 58px。`GateCover` 由内联 SVG 屋顶与 CSS 木门构成（无外部插画资源），门联为“木有本　水有源 / 家有谱　世有序”。
- **匾额族系切换**：匾额本身是按钮（`.gate-plaque`），显示当前 `meta.name` 与下拉箭头；点击后在其下方打开 `.family-menu--plaque`，由 `FamilyMenuList` 显示族系列表、成员数、当前标识与“管理族系”入口。切换成功后首页保留并更新匾额；点击菜单中的“管理族系”可打开族系设置。Esc、点击外部、窗口缩放都会关闭菜单；打开菜单时全局 Enter 不会误触发推门，模态框打开时 Enter 也不会触发开门。
- **推门**：点击任一扇门、顶部“推门入谱”或按 Enter，触发门扇外开与暖光透出，约 1.15s 后进入工作区；`prefers-reduced-motion` 下缩短等待与动画。开门动画期间禁用门、匾额、推门与设置按钮，并淡出顶部覆盖栏。
- **工作区顶部栏**：移除左侧栏；58px 高的深色 `TopBar` 包含品牌（返回首页）、族系下拉（`FamilySwitcher`）、首页/世系图/成员名录标签、搜索、添加成员、数据文件夹图标、族系设置齿轮与保存状态；Windows 的 `titleBarOverlay` 高度同步为 58px。搜索在“世系图”中自动补全定位，在“成员名录”中实时筛选；搜索词提升到 `App` 统一管理，切换页面或返回首页时清空。窗口较窄时隐藏状态文字并压缩搜索框；在 1120×680 下顶部栏不溢出。
- **族系设置**：`FamilySettingsModal` 复用原生 `<dialog>`，列出全部族系与成员数，当前族系带“当前”标识，其余可点击“切换”；下方提供“族系名称 / 始祖姓名（可选）/ 简介（可选）”表单。名称在前端判空，重名与非法输入由主进程返回错误；创建成功后自动切换。切换或新建族系会清空搜索与焦点请求、关闭人物表单/移出确认，并用 `key={tree.meta.id}` 重新挂载当前页面，避免上一族系的本地筛选残留。
- **页头概览**：世次、成员、家庭统计移到“世系图”和“成员名录”的页头右侧；谱名与简介也在页头/Topbar 展示。引言只在首页门联出现，不再占用工作区。
- 新增/编辑使用原生 `<dialog>` + `showModal()`，含 Esc 关闭、遮罩点击关闭、提交中锁定、错误横幅和字段级提示；关闭/编辑等操作在提交时禁用。
- 窗口首选项为 1480×930，创建时按主屏工作区收敛并居中；在当前 137.5% 缩放、Electron 工作区 1862×1004 的主屏上以 1480×930 打开，小屏时自动收敛，最小尺寸 1120×680。顶部栏与内容总高在最小窗口下仍不产生页面级滚动，全屏大门同样不产生滚动。
- 成员表单会保留未展示的 `aliases`、`privacy`、`generationOverride` 字段。
- 有死亡日期但状态为“健在/不详”时，领域层会自动改为“已故”；表单禁止同时提交“健在 + 逝世日期”，用户输入逝世日期时界面自动切换到“已故”。
- `成员名录` 可在顶部栏搜索，并按世次与性别筛选；页头的家族概览同时作为全族统计入口。
- 错误、空状态、加载、保存中、成功/失败 toast 均有中文反馈。

### 6.6 安全

- BrowserWindow：`contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、关闭 spellcheck、非 packaged 才启用 DevTools。
- 生产页面由构建插件注入 CSP meta，同时主进程通过响应头再加一层 CSP；开发模式仅为 HMR 跳过 CSP 限制。
- 拒绝所有权限请求；阻止新窗口、WebView 和站外导航；IPC handler 校验发送方 frame 来源。
- 不加载远程页面，运行时不发起业务网络请求；没有遥测。
- 预加载只暴露 `window.familyApi` 的七个具名方法（`getLibrary`、`switchBook`、`createBook`、`upsertPerson`、`removePerson`、`getDataInfo`、`openDataFolder`）；未暴露 `ipcRenderer`。
- 文件名输入只接受预定义通道；所有文件操作在主进程完成。

## 7. 测试与验证

- 单元测试：领域命令/校验（19）、布局（6）、存储（13），共 38 个。
- 存储测试覆盖：首次生成、新增/修改/移出持久化、重启加载、并发写入串行化、备份轮转、损坏 JSON/结构非法时不覆盖、非法目录报错、嵌套目录、旧版单族谱迁移并保留备份、创建族系（含始祖/空族系）、切换族系、族系状态重启保留、重复名称/空名称/不存在族系拒绝、损坏族谱库结构不覆盖。
- 布局测试覆盖：节点/边数量、世次分行、伴侣相邻、同行不重叠、选中不改变签名、新增节点参与布局、空/单人谱。
- 端到端：`npm run smoke` 会先构建，再以隔离数据目录启动真实 Electron 进程并运行前述 13 步冒烟；最后用损坏数据目录启动，验证错误页与文件未被覆盖。
- 当前没有组件级 DOM 测试和 CI 配置；界面回归依赖 Playwright 冒烟与 `docs/screenshots/` 手工截图。
- 当前没有性能基准与大规模树测试；计划在 M1/M2 补齐。

## 8. 与评审稿的差异与补充

- Node 版本：实际验证环境为 Node 22.14.0 LTS（满足所有工具链要求）；Node 24 LTS 作为后续升级目标。
- 新增数据类型 `ChildLink.parentRoles`，用于保存父亲/母亲表单槽位。
- Electron 45 的 npm 包不再提供 postinstall，因此根 `package.json` 增加 `"postinstall": "install-electron"`。
- `userData` 明确固定在 `%APPDATA%/Zongpu`，避免开发模式与安装包数据分裂。
- React Flow 的 `useNodesInitialized` 在受控 nodes 场景下未按预期变为 true；改用内部 `nodeLookup` 就绪判断。
- UI 评审迭代：移除左侧栏，将导航/搜索/添加/数据目录入口迁入顶部栏；家族概览迁入页头；引言移到大门门联；新增启动与常驻“大门首页”；示例谱名改为“陈氏宗谱”。
- 大门首页使用 CSS + 内联 SVG 与容器查询单位，不引入图片资源；顶部栏高度与 Windows 标题栏覆盖层同步为 58px。
- 多族系与数据格式：新增 `FamilyLibraryDocument`（`schemaVersion: 2`）、`FamilyBookSummary`、`CreateFamilyBookInput`；`FamilyStore` 从单文档升级为族谱库，新增 `getLibrary` / `switchBook` / `createBook`，并实现旧单族谱迁移、整库校验、名称唯一与整库备份；IPC 由 `family:get-snapshot` 演进为 `family:get-library`、`family:switch-book`、`family:create-book`。
- 大门首页迭代：首页改为全屏、不渲染工作区顶部栏；匾额可切换族系；顶部增加族系设置入口与模态框；顶部栏增加族系下拉与设置齿轮。
- Windows 目录版构建与 M0 基线启动已验证；本轮未再次启动目录版 exe，NSIS 安装包与代码签名留给 M1。
- 自动备份没有界面恢复入口；备份目录可手工访问。

## 9. 已知边界

- 本机单人；无账号、云同步、协作、移动端。多族系支持创建与切换，但不支持重命名、删除、归档/合并；全部族系暂存在同一个 `family-tree.json` 族谱库文件中，备份以整库为单位。任一族系结构损坏会阻止整个族谱库加载，族系级容错待后续完善。
- 仅提供亲生父母的界面录入；收养/继亲/寄养、Union 关系类型与时间地点、子女排行等已预留但未开放 UI。
- 无直系祖先图、分支折叠、全关系图、PDF/打印、PNG 导出、GEDCOM/JSON/CSV 导入导出。
- 无撤销/重做、无编辑历史界面；自动备份仅保留最近 5 份。
- 无照片、生平事件、来源引证与隐私级别界面；`aliases`、`privacy`、`generationOverride` 仅为数据预留并在编辑时保留。族系设置仅支持切换与添加，尚不支持重命名/删除。
- 大门首页暂不支持自定义背景、音效或独立封面标题；匾额直接读取当前谱名。
- 复杂多 Union 家族的布局为简化策略：同一组内多个 Union 的子女都排在该组成员下方，跨代/复杂姻亲不保证理想可读性；需要 M1/M2 再完善。
- 大树（数百节点以上）没有虚拟化/Worker 布局；当前布局在渲染进程中同步执行。
- 节点固定布局，不能拖拽微调；视口不持久化。
- 仅在 Windows 上运行与打包验证；macOS/Linux 仅保留平台分支与菜单代码，未测试。
- 安装包未签名；Windows SmartScreen 可能提示未知发布者；自动更新未实现。

## 10. 下一步（M1）

1. 备份与恢复：备份列表/恢复入口，恢复前二次确认和当前数据快照。
2. 族系管理：重命名、删除（含最后族系保护）、归档/合并、族系级存储隔离与跨族系检索。
3. 导入导出：JSON 导入/导出、GEDCOM 子集（带往返测试）。
4. 关系编辑器：Union 详情、收养/继亲/排行、父母称谓的自定义与冲突提示。
5. 世系图：直系祖先图、分支折叠、节点拖拽/布局微调、较大数据量优化。
6. 体验：撤销/重做、键盘操作增强、组件级测试与 CI。
7. 发布：NSIS 安装包实际验证、签名、升级策略。
8. 工具链：升级 Node 24 LTS 并复跑全部验证，评估 React Flow 新版和打包产物瘦身。

## 11. Git 同步

远程仓库：`https://github.com/glzhao-z/family-tree`，分支 `main`。阶段提交包括：

- 需求分析与技术选型文档；
- M0 工程骨架与全部实现；
- 冒烟测试增强（亲属跳转、损坏数据错误页）；
- Prettier 全量格式化与主窗口按屏幕工作区自适应修复；
- 移除左侧栏、顶部栏导航与“宗谱大门”首页迭代（实现、冒烟测试与源码）；
- 更新 README、需求/技术/开发文档与运行截图；
- 全屏大门、多族系创建/切换、族系设置与族谱库迁移（实现、单元测试与冒烟测试）；
- 更新族系相关 README、文档与截图。

每个阶段在本地验证通过后提交并推送到远程；提交前请确认工作区没有意外数据文件（`out/`、`release/`、`artifacts/`、`node_modules/` 均被忽略）。
