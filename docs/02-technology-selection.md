# 宗谱 · 技术选型与实现方案

| 项目 | 内容 |
| --- | --- |
| 版本 | v0.4（M0 + 全屏大门 + 多族系） |
| 日期 | 2026-12-25 |
| 状态 | M0 已按本方案实现并通过验证；全屏大门、顶部栏导航与多族系迭代已完成；Node 22.14.0 LTS 已验证 |
| 需求文档 | [01-requirements-analysis.md](./01-requirements-analysis.md) |
| 实施记录 | [03-development-guide.md](./03-development-guide.md) |

## 1. 选型原则

- **技术栈按约定**：桌面端使用 Electron，界面使用 React + TypeScript。
- **本地优先与隐私**：运行时不依赖后端，业务数据只保存在本机。
- **安全边界清楚**：渲染进程不直接访问 Node/文件系统；渲染进程到主进程只通过受控的 IPC。
- **优先成熟组合**：核心依赖锁定版本，降低脚手架阶段的不确定性。
- **不过度设计**：M0 不引入状态管理框架、UI 组件库、原生数据库，先把“领域模型—存储—界面”闭环做正确。
- **保留升级路径**：存储接口、关系模型、布局计算从第一天就为多族谱、复杂关系和大数据留出空间。

## 2. 技术栈总览

| 层次 | 选择 | 版本（2026-12-25 核对） | 说明 |
| --- | --- | --- | --- |
| 桌面运行时 | Electron | 45.8.2 | 当前最新稳定版；npm 包要求 Node >= 22.12 |
| 开发运行时 | Node.js + npm | Node 22.14.0 LTS（已验证；建议 24 LTS） | `engines` 要求 `>=22.14.0`；生成并提交 `package-lock.json` |
| 语言 | TypeScript | 5.9.3 | `strict` 模式；TypeScript 7 待周边工具稳定后再评估 |
| 界面 | React + React DOM | 19.3.1 | 函数组件 + Hooks |
| 构建 | electron-vite | 6.0.0 | 统一管理 main / preload / renderer 的构建与开发服务器 |
| 开发服务器 / 打包 | Vite + @vitejs/plugin-react | 7.3.8 / 5.2.0 | 与 electron-vite 6 组合成熟；Vite 8 的 React 插件依赖链更新，暂不冒险 |
| 世系可视化 | @xyflow/react（React Flow） | 12.12.1 | 节点/边/视口交互成熟，支持自定义节点与边 |
| 图标 | lucide-react | 1.96.0 | 按需引入，风格统一 |
| 样式 | 原生 CSS + CSS 变量 | — | 自建设计令牌，不引入整套 UI 框架 |
| 状态管理 | React 内置状态 + Hooks | — | M0 不引入 Redux/Zustand；复杂度上来后再评估 |
| 持久化 | JSON 文档 + 自建 Repository | — | 原子写入、备份、schemaVersion；详见 3.3 |
| 单元测试 | Vitest | 5.1.2 | 领域规则、布局计算、存储 |
| 端到端测试 | playwright-core（Electron） | 1.66.1 | 启动真实 Electron 进程，验证界面与持久化 |
| 打包 | electron-builder | 26.18.0 | 先 Windows NSIS，后续再扩展 macOS/Linux |
| 代码质量 | TypeScript strict + ESLint + Prettier | 随工具链安装 | 统一风格、提前发现 Hook/导入问题 |

### 2.1 环境现状（已解决）

当前开发环境：`node v22.14.0`、`npm 10.9.2`，`engines` 要求 `>=22.14.0`。

- Electron 45 的 npm 包要求 Node `>= 22.12`。
- Vitest 5 要求 Node `^22.12.0 || ^24.0.0 || >=26.0.0`；ESLint 10 要求 `^20.19.0 || ^22.13.0 || >=24`。Node 22.14.0 满足全部约束。
- 长期仍建议升级到 **Node 24 LTS**；本轮已验证的组合为 Node 22.14.0 + Electron 45.8.2，M0 不需要再切换运行时。
- **Electron 二进制安装**：Electron 45 的 npm 包不再通过自身 postinstall 自动下载二进制，因此根 `package.json` 增加了 `"postinstall": "install-electron"`。国内网络在安装前可设置 `ELECTRON_MIRROR` 指向可用镜像。
- 原评审阶段的“降级到 Electron 40”退路不再需要。

### 2.2 关于“前后端分离”

本项目**不做传统的“独立 Web 后端 + 前端网页”拆分**，但始终保留清晰的逻辑分层：

- **渲染进程（renderer）**：React 界面，相当于前端。
- **主进程（main）**：负责领域规则、数据访问和文件系统，充当受信任的“本地后端”。
- **预加载脚本（preload）**：安全桥，只暴露白名单 API。
- **IPC**：前后端之间的接口契约，替代 HTTP 接口承担请求、返回和错误传递。

也就是说，前后端边界并没有消失，只是从网络请求变成了 **Electron 进程内的 IPC**。数据流是：

```text
React 界面 → window.familyApi → preload → ipcRenderer.invoke
          → 主进程 IPC handler → 领域校验 → FamilyStore → JSON 文件
```

这样做的直接原因：

1. **本地优先**：无服务端、无端口、无网络依赖，断网也能完整使用。
2. **隐私**：族谱数据不离开本机；渲染进程即使被注入脚本，也不直接拥有 Node/文件系统权限。
3. **部署简单**：不需要安装数据库服务、启动后端进程、处理 CORS/反向代理/端口冲突。
4. **仍然可测试、可迁移**：领域层是独立模块，IPC 有类型契约，数据访问在 Repository 后面；未来要接云端，不需要推翻界面层。

**什么时候才需要独立后端？**

- 要支持账号、多设备云同步、家人共享/协作、Web 版访问时；
- 届时增加独立的同步 API 服务（认证、数据库、版本合并/冲突处理），推荐先做“本地优先 + 增量同步”，而不是把本机数据整体搬到云端。

如果当前目标只包括单机族谱管理，M0 不引入 HTTP 服务是最稳妥的选择；如果已经确定要做云同步或 Web 版，应在 M0 就把“可独立部署的 API 服务”列入架构，而不是事后硬拆。

## 3. 关键决策与理由

### 3.1 进程架构与安全

```mermaid
flowchart LR
  subgraph Renderer["渲染进程（React）"]
    UI[页面 / 组件] --> API["window.familyApi"]
  end

  subgraph Preload["预加载脚本"]
    Bridge["contextBridge + 白名单 API"]
  end

  subgraph Main["主进程（Electron / Node）"]
    IPC["IPC handlers"] --> Domain["共享领域规则"]
    Domain --> Store["FamilyStore"]
    Store --> Files[("JSON 数据 + 备份")]
  end

  API -->|"ipcRenderer.invoke"| Bridge
  Bridge -->|"类型化通道"| IPC
```

**职责划分**

- **main**：应用生命周期、窗口、IPC 处理器、数据仓库、文件系统、打开数据目录。只有主进程能读写磁盘。
- **preload**：用 `contextBridge.exposeInMainWorld` 暴露一个最小的 `familyApi`，只做通道映射与参数转发；不承载业务逻辑。
- **renderer**：React 界面、视图状态（选中人物、当前页面、弹窗）、展示格式化；不直接使用 Node、fs 或任意 IPC。
- **shared**：领域类型、纯函数规则（关系/世次/校验）、IPC 通道名、IPC 返回类型。主进程用它做权威校验；渲染进程用它做辅助预校验和展示。shared 不依赖 Node 或 DOM 的专有 API。

**安全基线**

- `nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`。
- 不向渲染进程暴露 `ipcRenderer` 原始对象，只暴露具名方法。
- 不允许加载远程网页；拦截 `will-navigate` 与新窗口请求；拒绝所有权限请求。
- 生产模式由主进程注入 CSP；开发模式仅为 Vite HMR 放宽必要来源。
- 开发环境支持按环境变量切换 `userData` 做隔离测试；该能力仅在非 packaged 模式生效。
- 单实例锁避免两个进程同时写同一数据目录（测试模式除外）。
- IPC 输入在主进程重新校验，不能只相信界面表单。

### 3.2 亲属关系模型

采用**人物 + 家庭单元 + 亲子链接**，不使用 `Person.fatherId / motherId / spouseIds` 这种冗余字段。

```ts
type Gender = 'male' | 'female' | 'unknown'
type LifeStatus = 'living' | 'deceased' | 'unknown'

interface PartialDate {
  precision: 'day' | 'month' | 'year' | 'text' | 'unknown'
  year?: number
  month?: number
  day?: number
  text?: string          // 原谱/口述中的原始写法
  calendar?: 'gregorian' | 'lunar' | 'unknown'
}

interface Person {
  id: string
  name: string
  courtesyName?: string
  aliases?: string[]
  gender: Gender
  lifeStatus: LifeStatus
  birth?: PartialDate
  death?: PartialDate
  birthPlace?: string
  ancestralHome?: string
  residence?: string
  occupation?: string
  biography?: string
  privacy?: 'public' | 'family' | 'private'
  generationOverride?: number
  createdAt: string
  updatedAt: string
}

type UnionKind = 'marriage' | 'partnership' | 'coparent' | 'unknown'
type UnionStatus = 'married' | 'divorced' | 'widowed' | 'separated' | 'unknown'

interface Union {
  id: string
  partnerIds: string[]    // M0：1–2 位；多配偶通过多个 Union 表达
  kind: UnionKind
  status?: UnionStatus
  startDate?: PartialDate
  endDate?: PartialDate
  place?: string
  note?: string
  createdAt: string
  updatedAt: string
}

type ChildRelationKind = 'biological' | 'adopted' | 'step' | 'foster'
type ParentRole = 'father' | 'mother' | 'parent'

interface ChildLink {
  id: string
  childId: string
  unionId: string
  relation: ChildRelationKind
  parentIds?: string[]    // 缺省 = Union 的全部伴侣；继亲/单方收养可指定实际父母
  parentRoles?: Record<string, ParentRole> // 表单选择的称谓；缺省按性别推断
  birthOrder?: number
  note?: string
  createdAt: string
  updatedAt: string
}
```

**族谱库与族系**

```ts
interface FamilyBookMeta {
  id: string
  name: string
  description?: string
  founderId: string | null
  createdAt: string
  updatedAt: string
}

interface FamilyBookDocument {
  schemaVersion: 1
  meta: FamilyBookMeta
  persons: Person[]
  unions: Union[]
  childLinks: ChildLink[]
}

// 最外层数据文件：一个本地族谱库存放全部族系与当前选中族系
interface FamilyLibraryDocument {
  schemaVersion: 2
  activeBookId: string
  books: FamilyBookDocument[]
}
```

- 一个“族系”（如陈氏宗谱、赵氏宗谱）对应一份 `FamilyBookDocument`；族系之间的人物、关系、世次完全隔离。
- `FamilyLibraryDocument` 是 `family-tree.json` 的顶层格式；`schemaVersion: 2` 表示族谱库，单本族谱的 `schemaVersion` 仍为 `1`。M0 的单族谱文件（`schemaVersion: 1`）在首次加载时先备份再迁移为单本族谱库。

**关键不变量**

- 所有 `id` 唯一；所有引用都指向存在的人物/家庭单元。
- 一个人不能是 Union 中自己的伴侣，也不能是自己的父母或祖先（写入前检查祖先环）。
- 同一个人可在多个 Union 中担任伴侣；一个人只作为子女出现在若干 `ChildLink` 中（亲生、收养等）。
- 子女排行放在 `ChildLink` 上，而不是人物对象上。
- M0 中每位人物最多一条亲生父母链接（`relation: 'biological'`）；收养/继亲链接可在后续版本增加。
- 表单选择的“父亲/母亲”称谓保存在 `parentRoles`；未记录时按性别推断。
- “父亲/母亲/配偶”是界面按关系推导的呈现，不是三列独立外键。
- 设计上支持收养/继亲/过继；M0 界面可先只暴露亲生关系，但数据的表达方式不再需要推倒重来。

**世次推导（默认规则）**

1. 始祖为第 1 世；没有被指定为始祖的族谱以最早一代为起点。
2. 家庭单元中的伴侣默认同世；子女 = 父母世次 + 1。
3. 血缘关系优先于收养/继亲关系；遇到不明确的收养世次、跨代婚姻或手工修正时，使用 `generationOverride`。
4. 界面显示“第 N 世”，不以“第几代”混用。

**界面如何映射**

- “父亲/母亲”选择器：保存时查找/创建对应 Union，并生成指向该 Union 的亲子链接。
- “配偶”选择器：只展示/维护 `marriage`、`partnership` 类型的 Union；`coparent` 关系不会伪装成配偶。
- 解除配偶关系时，如果该 Union 已有子女链接，则保留 Union 并转为 `coparent`，避免因为婚姻变化丢掉亲子关系；具体删除/解除规则全部放在领域服务里，并有单元测试。

### 3.3 持久化：先用 JSON，而不是 SQLite

**首版方案**

- 本地族谱库存放全部族系，保存在 `app.getPath('userData')/data/family-tree.json`；顶层结构为 `{ schemaVersion: 2, activeBookId, books: FamilyBookDocument[] }`。
- 每个族系仍是一个完整 `FamilyBookDocument`（`schemaVersion: 1`），包含 `meta`、`persons`、`unions`、`childLinks`。
- 主进程把 `userData` 固定为 `%APPDATA%/Zongpu`（Windows），保证开发模式与安装包读写同一份数据；测试时用 `FAMILY_TREE_USER_DATA` 覆盖。
- 同目录 `backups/` 保存最近 5 份成功保存的备份；备份对象是整个族谱库（包含全部族系）。
- 所有写操作由 `FamilyStore` 串行化，避免并发 IPC 写坏文件。切换当前族系、新增族系、修改人物都走同一条写入队列。
- 族系名称必须唯一；`activeBookId` 必须指向存在的族系；整库与每个族系都在加载时校验。
- 旧版单族谱（`schemaVersion: 1` 的 `FamilyBookDocument`）首次加载时自动迁移为单本族谱库，并先为原文件生成备份。

**一次保存的流程**

1. 领域校验通过，生成新文档。
2. 写入同目录临时文件并 `fsync`。
3. 将当前文件复制为带时间戳的备份（轮转保留最近 5 份）。
4. 用临时文件原子替换当前文件（同一磁盘分区内 rename）。
5. 替换成功后才更新内存状态并向渲染进程返回成功；失败时保留旧状态并返回可读错误。

**启动与损坏处理**

- 文件不存在：创建并写入示例谱。
- 文件存在且校验通过：加载。
- 文件存在但 JSON 损坏/结构非法：**不覆盖、不静默重建**。将原文件保留为 `family-tree.corrupt-<时间戳>.json`，界面显示阻塞式错误页，提供“打开数据文件夹”和后续的“从备份恢复”；绝不悄悄用示例谱覆盖用户数据。
- 结构迁移由 `schemaVersion` 驱动，迁移函数可单独测试。

**为什么现在不用 SQLite**

- M0/MVP 的用户量级是单机、单人、数千人，JSON 一次性加载与写入完全可控。
- 无原生模块，Windows 打包、CI 和 Electron ABI 配对更简单。
- 数据文件可直接查看、复制、纳入版本管理/压缩备份，适合族谱这种“长期保存”的诉求。
- **迁移触发条件**：人物达到数万级、需要复杂查询/全文检索、多窗口并发写、附件索引或真正的历史版本存储时，再通过 Repository 接口迁移到 SQLite。M0 的内存领域模型不要散落文件操作，给迁移留出边界。

### 3.4 IPC 设计

- 通道名集中在 `shared/ipc.ts`，渲染进程通过 `window.familyApi` 调用。
- 统一返回信封，避免把异常堆栈直接暴露到界面：

```ts
type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }
```

**M0 已实现通道**（所有通道统一返回 `IpcResult<T>` 信封；下表为成功时的 `data`）

| 通道 | 作用 | 返回 |
| --- | --- | --- |
| `family:get-library` | 读取族谱库：当前族系文档、全部族系摘要与当前选中 id | `{ activeBookId, books, document }` |
| `family:switch-book` | 切换当前族系并持久化 | `{ activeBookId, books, document }` |
| `family:create-book` | 新建族系（可选创建始祖）并自动切换 | `{ activeBookId, books, document }` |
| `family:upsert-person` | 在**当前族系**中新增或更新人物，并协调父母/配偶关系 | `{ document, personId }` |
| `family:remove-person` | 在当前族系中移出人物并清理其关系 | `{ document }` |
| `family:get-data-info` | 获取数据目录、主文件与备份目录 | `{ directory, filePath, backupDirectory }` |
| `family:open-data-folder` | 在文件管理器中打开数据目录 | `null` |

- 后续再增加备份、导入导出、恢复等通道；不要开一个“万能执行”或“写任意文件”的通道。
- 主进程收到参数后必须重新做结构校验与领域校验；错误信息用中文、可操作，不返回堆栈。
- 未预期错误写入主进程日志，并向界面返回统一的失败信息。

### 3.5 世系图：React Flow + 自有布局

- 用 `@xyflow/react` 处理视口：平移、缩放、适应画布、节点点击与自定义边。
- 用纯函数 `treeLayout.ts` 计算节点位置，便于单元测试；不让 React 组件承担布局算法。
- M0 布局：后代视图，按世次分行；配偶相邻；每棵子树占据所需宽度；父母在子女上方居中。
- 同时支持自定义“人物节点”“婚姻边”“亲子边”，并在选中人物时高亮直系关系。
- M0 中节点不开放拖拽（避免手工拖动破坏树结构）；用户拖动画布、缩放；后续再考虑“手动微调布局”的独立能力。
- 后续的直系祖先图、折叠分支、Worker 布局都是同一画布能力的扩展，不另换一套渲染方案。

### 3.6 UI 与状态

- **样式**：CSS 变量定义颜色、圆角、阴影、间距；按 tokens / base / layout / topbar / gate / family / tree / members / modal 分文件维护。样式文件名在实现时保持这组边界。
- **组件库**：不用 Ant Design/MUI。当前界面数量少、视觉要求具体，整套组件库的默认样式和体积不划算；用原生按钮、表单控件和原生 `<dialog>` 实现语义与可访问性。
- **图标**：lucide-react。
- **表单**：受控组件；错误在字段级与表单级同时可见。IPC 层的领域校验是最终防线。
- **状态**：
  - 当前族系文档（`FamilyBookDocument`）、族系摘要列表（`books`）、选中人物、当前页面、是否位于首页（大门）、顶部栏搜索词与弹窗状态在 `App` 集中管理。
  - 成员名录的世代/性别筛选留在页面组件内；两页共用的顶部栏搜索词需要提升到 `App`。
  - 切换或新增族系后，`App` 重新挂载当前页面（以族系 id 作为 key），清空焦点请求与搜索词；当前视图保留。
  - 后续出现撤销/重做、跨页编辑会话或复杂树交互时再评估 Zustand；M0 不引入全局状态库。
- **全屏大门与族系入口**：首页由 `GateCover` 铺满整个窗口，不渲染工作区顶部栏；屋顶、立柱、门扇与台阶按 100vw × 100vh 布局贴边铺满。顶部覆盖栏左侧为品牌，右侧为 Enter 提示、“推门入谱”与“族系设置”；匾额本身是可点击的族系切换按钮，弹出族系列表。点击门扇/按钮/Enter 进入工作区；工作区顶部栏的品牌、`首页` 标签与族系按钮共同提供返回与切换。大门由 CSS + 内联 SVG 构成（无外部图片资源），使用容器查询单位随窗口缩放；门联保留原引言。大门动画遵循 `prefers-reduced-motion`。
- **工作区顶部栏与族系设置**：移除左侧栏；58px 顶部栏含品牌（返回首页）、族系下拉、导航、搜索、添加成员、数据目录、族系设置与保存状态，并与 Windows `titleBarOverlay` 对齐、预留窗口控制按钮区域。`FamilySettingsModal` 列出全部族系（成员数、当前标识、切换按钮）并提供添加表单；当前族系与全部族系的摘要来自主进程族谱库快照。
- **窗口**：Windows 使用自定义标题栏 + 系统绘制窗口控制按钮（`titleBarStyle: 'hidden'` + `titleBarOverlay`），工作区顶部栏与大门顶部控制区高 58px 并与之对齐；macOS 保留 `hiddenInset` 安全区。首选项 1480×930，启动时按主屏可用工作区自动收敛（四周留 24px），最小 1120×680，避免在小屏/高缩放下窗口超出屏幕。
- **字体**：M0 使用系统字体栈（宋体/思源宋体用于标题，系统中文无衬线用于正文）；导出打印前再评估随包携带开源字体子集，避免中文字体缺失。
- **设计方向**：暖纸色底、墨绿主色、朱砂强调色；避免通用后台模板感。具体视觉由实现时统一在 tokens 中落地。

### 3.7 测试与工程化

- **单元测试（Vitest）**：
  - 关系命令：新增/更新/删除、配偶解除、亲子链接一致性、祖先环检测、引用完整性。
  - 世次推导：普通家庭、多配偶、收养/继亲、缺失父母、人工校正、异常路径。
  - 布局：无重叠、父母居中、配偶相邻、坐标稳定性。
  - 存储：首次生成、原子写入、备份轮转、损坏文件处理、旧版单族谱迁移、新建/切换族系、重复名称拒绝、族谱库持久化。
- **E2E / 冒烟（Playwright Electron）**：
  - 使用隔离的 `userData` 目录启动真实 Electron 进程。
  - 验证全屏大门、键盘/门扇进入、顶部栏搜索与导航、族系设置创建、匾额与顶部栏切换族系、重启后族系与当前族系持久化、添加成员、编辑、删除确认、数据损坏错误页；打开数据文件夹可按平台跳过系统文件管理器。
  - 截图作为每次界面改动的视觉回归辅助。
- **静态检查**：`tsc --noEmit`、ESLint、Prettier。
- **CI**：后续接入；M0 先在本地提供一条 `npm run smoke` 命令完成构建 + 启动 + 基础断言。

### 3.8 打包与发布

- electron-builder，Windows 优先；M0 只要求能构建安装包，不要求签名。
- 应用名 `宗谱`；可执行文件名/AppId 在实现时固定，之后不要随意改，否则会影响升级和 userData 路径。
- 图标放 `resources/`，构建产物放 `release/`，不提交。
- 不包含原生扩展（SQLite 暂未引入），避免 Electron 版本升级时重新编译。
- 自动更新、代码签名、macOS 公证不列入 M0；后续通过 electron-updater 或平台方案单列。

## 4. 目录结构

```text
family-tree/
├─ docs/
│  ├─ 01-requirements-analysis.md
│  └─ 02-technology-selection.md
├─ resources/                  # 应用图标、后续字体等随应用资源
├─ scripts/
│  └─ smoke.mjs                # 构建后启动真实 Electron 的冒烟测试
├─ src/
│  ├─ main/
│  │  ├─ index.ts              # 应用生命周期、BrowserWindow、单实例
│  │  ├─ ipc.ts                # IPC handlers、结果信封、来源校验
│  │  ├─ security.ts           # CSP、导航拦截、权限策略
│  │  └─ store/
│  │     ├─ familyStore.ts     # 内存族谱库 + 串行写入 + 备份 + 旧格式迁移
│  │     └─ atomicFile.ts      # 原子写入工具
│  ├─ preload/
│  │  └─ index.ts              # contextBridge 白名单 API
│  ├─ shared/
│  │  ├─ types.ts              # Person / Union / ChildLink / FamilyBookDocument / FamilyLibraryDocument 等
│  │  ├─ ipc.ts                # 通道名、请求/返回类型、FamilyApi
│  │  ├─ domain/
│  │  │  ├─ relations.ts       # 父母、配偶、子女的关系协调
│  │  │  ├─ generations.ts     # 世次推导
│  │  │  ├─ validation.ts      # 字段与结构校验
│  │  │  └─ personCommands.ts  # upsert / remove 等领域命令
│  │  └─ demo.ts               # 示例族谱
│  └─ renderer/
│     ├─ index.html
│     └─ src/
│        ├─ main.tsx
│        ├─ App.tsx
│        ├─ pages/
│        │  ├─ TreePage.tsx
│        │  └─ MembersPage.tsx
│        ├─ components/        # Avatar、Modal、ConfirmDialog、MemberForm 等
│        ├─ lib/
│        │  ├─ treeLayout.ts   # 纯布局函数
│        │  └─ format.ts       # 日期、世次、生卒显示
│        ├─ styles/
│        └─ env.d.ts           # window.familyApi 类型
├─ package.json
├─ package-lock.json
├─ electron.vite.config.ts
├─ tsconfig.json
├─ tsconfig.node.json
├─ tsconfig.web.json
├─ eslint.config.mjs
└─ README.md
```

**模块边界**

- `renderer` 不导入 `main` 或 `fs`；`main` 不导入 React 组件。
- `shared` 不依赖 Electron/Node/DOM 专有 API，保持可测试、可复用。
- 布局算法在 renderer/lib，领域规则不能依赖 React。
- 唯一的数据写入口是主进程的领域命令；界面不会直接拼装整个文档再发回。

## 5. 开发与验证命令（M0 实现后）

| 命令 | 作用 |
| --- | --- |
| `npm install` | 安装依赖并下载 Electron 二进制；需 Node >=22.14（已验证 22.14.0，建议 24 LTS） |
| `npm run dev` | 启动 Vite 开发服务器 + Electron 窗口（HMR） |
| `npm run typecheck` | 检查 node、web、test 三套 TypeScript 配置 |
| `npm test` | 运行领域、存储、布局单元测试 |
| `npm run lint` | 运行 ESLint |
| `npm run build` | 类型检查 + 构建 main/preload/renderer 到 `out/` |
| `npm run smoke` | 构建并用隔离数据目录启动应用做冒烟测试 |
| `npm run package` | 生成未安装的 Windows 目录版本 |
| `npm run dist` | 生成 Windows 安装包（NSIS） |

**测试隔离**

- 通过 `FAMILY_TREE_USER_DATA` 环境变量覆盖数据目录；只在非 packaged 的开发和测试模式生效。
- 测试不读写真实用户数据目录，每次使用临时目录。

## 6. M0 实施记录（2026-12-25 已完成）

以下步骤均已执行并通过验证，详细命令输出、截图与已知边界见 [03-development-guide.md](./03-development-guide.md)。

1. 使用 Node 22.14.0 LTS（`engines >=22.14.0`）验证工具链；Electron 二进制由根 `postinstall` 下载。
2. 初始化工程与 electron-vite 配置，启用 TypeScript strict、路径别名、ESLint/Prettier。
3. 编写 `shared` 领域类型、校验、关系与世次规则，以及对应单元测试。
4. 实现主进程 `FamilyStore`：加载、示例谱、原子写入、备份、损坏处理；接入带安全设置的 BrowserWindow 与 IPC。
5. 实现 preload 的 `familyApi` 与渲染进程类型声明。
6. 实现 UI 外壳（全屏大门、顶部栏、族系切换与族系设置）、族谱库多族系读写、世系图布局、成员名录、人物详情、增删改表单与搜索聚焦。
7. 完成构建、单元测试与 Playwright 冒烟；实际启动应用，确认窗口可见、示例谱可操作、重启后数据保留。
8. 补充 README、开发说明与运行截图。

**M0 验收清单**

- `npm run dev` 能打开 Electron 窗口，先显示写有示例谱名的大门首页，推门后显示世系图。
- 全屏大门、顶部栏导航、族系切换/创建、搜索聚焦、随时返回首页、选择人物、查看详情、从亲属卡片跳转均可用。
- 新增人物并关联父母/配偶成功；世次和关系双向正确；编辑与删除生效。
- 关闭并重新启动后，刚才的修改仍在。
- 数据损坏场景不会静默覆盖，界面有明确错误提示。
- `npm run typecheck`、`npm run lint`、`npm test`、`npm run build`、`npm run smoke` 通过。
- 无运行时网络请求；IPC 不暴露任意 Node 能力。

## 7. 备选方案与取舍

| 备选 | 优点 | 不选的原因 | 何时重新考虑 |
| --- | --- | --- | --- |
| Tauri | 安装包小、内存占用低 | 用户指定 Electron；Rust 与插件生态带来额外学习成本 | 不在此项目当前范围 |
| SQLite（better-sqlite3） | 事务、索引、查询、大数据 | M0 需处理原生模块与 Electron ABI 打包；当前规模不需要 | 人物数万、附件索引、多窗口并发或需要真正历史版本时 |
| Ant Design / MUI | 表单、表格开发快 | 体积大、样式同质化，和定制谱牒视觉冲突 | 后续出现大量管理型表单且视觉要求降低时 |
| Redux / Zustand | 状态集中、可预测 | M0 状态简单；过早抽象会让代码绕路 | 撤销/重做、跨页编辑会话或复杂树交互出现时 |
| D3 / Cytoscape | 图形能力更强 | React Flow 的节点/边/交互模型更适合当前页面，且能自定义节点 | 需要重度图分析或数千节点同屏时 |
| Tailwind CSS | 开发速度快 | 设计令牌和样式职责分散，团队/个人偏好未确认 | 可在 UI 设计稳定后评估 |

## 8. 技术决策结论

> M0 已按以下结论实现；后续如调整，另行评审并记录。

| 编号 | 决策 | 结论 | 说明 |
| --- | --- | --- | --- |
| TD-1 | Node/Electron 版本 | Electron 45.8.2 + Node 22.14.0 LTS | 已满足全部工具链要求；Node 24 LTS 作为后续升级目标，不阻塞 M0 |
| TD-2 | 关系模型 | Union + ChildLink | 已从 M0 采用规范化关系模型，并加入 `parentRoles` |
| TD-3 | 存储 | JSON 文档 + 原子写入/备份 | 已实现；SQLite 留到明确触发条件 |
| TD-4 | 首轮范围 | M0 工程骨架 | 已按需求文档 3.1 节完成并验收 |
| TD-5 | 测试 | Vitest + Playwright Electron 冒烟 | 已接入；覆盖领域、存储、布局、真实启动与持久化 |
| TD-6 | 多族谱 | 本轮已实现多族系创建/切换；数据层采用族谱库 | 全部族系同库存储；重命名、删除、归档/合并仍待后续 |
| TD-7 | 多族系文件格式 | `family-tree.json` 顶层升级为 `schemaVersion: 2` 族谱库 | 旧 `schemaVersion: 1` 单族谱自动迁移并备份；备份以整库为单位 |

> 版本号基于 2026-12-25 的 npm 查询结果；已由 `package-lock.json` 锁定。升级依赖需单独评审。

## 9. M0 实际交付摘要

- Electron 45 + React 19 + TypeScript 5.9 工程可安装、可开发启动、可构建，并带 electron-builder 配置与应用图标。
- 共享领域层：人物、Union、ChildLink 模型，关系协调、世次推导、全量文档校验、示例谱（14 人 / 5 段婚姻 / 8 条亲子链接）。
- 主进程：原子 JSON 写入、最近 5 份备份、损坏文件保留与阻塞错误页、串行写入队列、类型化 IPC 与安全基线。
- 界面：全屏大门首页（屋顶/立柱/门扇/台阶贴边铺满窗口、匾额族系切换、门环门联、顶部推门入口与设置、推门动效）、工作区单一顶部栏（族系切换、首页/世系图/成员名录、搜索、添加成员、数据目录、族系设置、保存状态）、族系设置弹窗（族系列表/切换/添加）、世系图、人物档案面板、成员名录、页头家族概览、新增/编辑表单、移出确认。左侧栏已移除。
- 多族系：族谱库 `schemaVersion: 2` 保存全部族系与当前选中族系；首次加载旧单族谱时自动迁移并备份；支持创建族系（可选始祖与简介）、切换当前族系、名称唯一校验。
- 质量：38 个单元测试通过；Playwright Electron 冒烟覆盖全屏大门、门扇/键盘进入、顶部栏搜索与导航、族系创建与匾额/顶部切换、族系与成员重启持久化、成员新增/编辑/删除、成员页定位人物与损坏数据错误页。
- 与评审稿相比的新增实现细节：
  - `ChildLink.parentRoles` 记录表单选择的父亲/母亲称谓；
  - 因 Electron 45 不再内置 postinstall，根 `package.json` 增加 `"postinstall": "install-electron"`；
  - 因受控节点不回写 `measured`，世系图以 `nodeLookup` 的内部尺寸/句柄测量完成度作为 fitView 就绪条件；
  - `userData` 固定在 `%APPDATA%/Zongpu`，开发与安装包共用数据目录；
  - 大门首页使用 CSS + 内联 SVG 与容器查询单位实现，不引入外部插画或字体资源；工作区顶部栏与大门顶部控制区高度调整为 58px，并与 Windows `titleBarOverlay` 高度同步；
  - 全部族系暂存在同一个 `family-tree.json` 族谱库文件中，由主进程 `FamilyStore` 统一串行写入与整库备份；尚未拆分独立族系文件或提供族系删除/重命名界面。
- M0 打包情况：`npm run package` 已成功生成未签名的 Windows 目录版 `release/win-unpacked/宗谱.exe`；NSIS 安装包（`npm run dist`）、应用签名与自动更新尚未在 M0 验证，列入 M1。
- 运行截图：[大门首页](./screenshots/home.png)、[切换族系](./screenshots/family-menu.png)、[族系设置](./screenshots/family-settings.png)、[推门过渡](./screenshots/gate-opening.png)、[世系图](./screenshots/tree.png)、[成员名录](./screenshots/members.png)、[成员表单](./screenshots/member-form.png)。
