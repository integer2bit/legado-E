# 内置 Web 界面改造（参考 kukume/legado-web）

把 App 内置 Web（`modules/web`）的界面改成 [kukume/legado-web](https://github.com/kukume/legado-web) 的视觉风格：
米黄纸张配色、左侧栏 / 手机底部导航、网格书架、书籍详情页、抽屉式阅读菜单。

**不改后端 API**：继续使用 `io.legado.app.web.HttpServer` 现有的 26 个端点，
只重写前端视图层，`src/api/`、`src/store/` 的业务逻辑保持不变。

## 设计基准

| 项 | 取值 |
| --- | --- |
| 页面底色 | `#f6f1e7`（深色 `#16140f`） |
| 卡片 / 面板 | `#fffdf8`（深色 `#211e18`） |
| 边框 | `#e6dccb` |
| 主色 | `#9c6b30`（深色 `#d4a15c`） |
| 圆角 | 12px（小 8px） |
| 字体 | `-apple-system, PingFang SC, Microsoft YaHei` |
| 书架网格 | `repeat(auto-fill, minmax(118px, 1fr))`，封面 3:4，手机 3 列 |
| 断点 | 767px（侧栏 → 底部导航） |

Element Plus 的 CSS 变量在 `src/assets/theme.css` 里统一映射到上面这套 token，
所以 `el-button` / `el-input` / `el-dialog` 等组件会自动跟随主题。

## 已完成

### 第一阶段：书架与整体框架

- `assets/theme.css`：设计 token + Element Plus 变量映射 + 深色模式
- `composables/useUiTheme.ts`：界面主题（跟随系统 / 浅色 / 深色，独立于阅读正文主题）
- `components/AppLayout.vue`：桌面侧栏 + 手机底部导航 + 主题切换 + 连接状态
- `components/BookCard.vue`：网格卡片 / 列表行，封面代理与失败兜底、阅读进度
- `views/BookShelf.vue`：重写
  - 书架 / 在线搜索（沿用 WebSocket `searchBook`）
  - 排序（最近阅读 / 最近更新 / 书名 / 手动）、网格 / 列表切换（本地持久化）
  - 批量选择与删除、刷新全部目录（并发 3）
  - 继续阅读入口
- `views/BookDetail.vue`：新增（纯前端，数据来自书架）
- `views/SettingsView.vue`：新增（主题、书源入口、上传本地书、后端地址）
- `router/index.ts`：`/` 挂 `AppLayout`，新增 `/book`、`/settings`；继续使用 hash 模式
- `api/api.ts`：新增 `refreshToc`（对应 App 的 `refreshToc` 接口）
- `store/bookStore.ts`：新增 `reloadBookShelf()`（加入 / 删除书籍后强制刷新）
- `AssetsWeb.kt`：补全 MIME（woff2 / svg / webp / wasm / json …）并加长缓存头

### 第二阶段：阅读页、书源页、规则页

- `views/BookChapter.vue`：重写为 kukume 风格
  - 顶栏（返回 / 书名 + 章节 / 书架 / 详情）、底栏（章节进度条、上一章 / 下一章、目录 / 设置 / 夜间 / 顶部 / 底部）
  - 点击正文呼出 / 收起上下栏
  - 目录、阅读设置改为底部抽屉，复用 `PopCatalog`、`ReadSettings`
  - 正文宽度、字号、行距、段距、字距、无限加载、键盘翻页、进度同步等原有逻辑保留
- `config/themeConfig.ts`：阅读主题换成 kukume 的 6 套配色 + 米黄，索引仍为 0–6（6 = 夜间，兼容 `store.isNight`）
- `components/ReadSettings.vue`：重写为滑杆式设置面板，主题色块、字体、字号、行距、段距、字距、页面宽度、翻页速度、无限加载
- `components/PopCatalog.vue` / `CatalogItem.vue`：适配抽屉，当前章节高亮
- `views/RulesView.vue`：新增替换规则页（列表、搜索、启用开关、新增 / 编辑 / 删除、测试替换）
- `views/SourceEditor.vue`：加顶部栏（返回书架、标题、源数量），适配移动端；移除 `useDark()` 避免和界面主题冲突
- `AppLayout` 导航新增「规则」

### 第三阶段：书源页与分组

- `components/SourceList.vue`：重写为紧凑列表
  - 顶部筛选框 + 数量 / 全选 / 已选统计
  - 导入、导出、删除（带确认）、清空（带说明）
  - 保留虚拟列表，几千个源也不卡
- `components/SourceItem.vue`：单行源条目（名称、分组、停用 / 未保存状态、编辑按钮、当前源高亮）
- `components/SourceTabForm.vue`：表单标签、间距、粘性标签页；手机端标签在上、输入占满
- `components/SourceTabTools.vue`、`SourceJson.vue`、`SourceDebug.vue`、`SourceHelp.vue`：统一视觉
  - JSON 面板增加格式化 / 压缩 / 复制
  - 调试面板增加清空按钮，等宽字体输出
  - 帮助页改成链接列表 + 正则小抄
- 手机端源编辑器：工具栏变横向按钮条并置顶，表单 / 列表纵向堆叠
- 新增 App 接口 `GET /getBookGroups`（`HttpServer.kt`，约 2 行），书架支持分组 Tab
  - 前端用 `fetch` 静默请求，旧版本 App 没有该接口时自动隐藏分组

## 开发

```bash
cd modules/web
npm install          # 或 pnpm i

# 连接手机上的阅读 Web 服务（默认端口 1122，WebSocket 自动用 1123）
VITE_API=http://192.168.1.2:1122 npm run dev -- --host
```

打开 `http://localhost:8080`，改样式会热更新，数据直接读写手机里的书架。

> 不设置 `VITE_API` 时，前端会请求 `localhost:8080`，只能看静态界面。

## 构建进 APK

```bash
cd modules/web
npm run build:local     # vite build + 复制 dist 到 app/src/main/assets/web/vue
cd ../..
./gradlew app:assembleAppDebug
```

`build:local` 等价于 `vite build && node scripts/sync.js --local`；
CI 里的 `pnpm build` 行为不变（仍由 `GITHUB_ENV` 判断是否复制）。

## 能力边界

现有 App Web API 只覆盖书架、目录、正文、进度、书源、替换规则、订阅源、上传本地书。
以下 kukume 界面元素暂时没有数据来源，已隐藏或不做：

- 发现 / 探索
- 书签、阅读统计、TTS、字体上传、备份 / WebDAV、Z-Library、多用户与登录
- 离线阅读 / PWA（局域网 http 下 Service Worker 不可用）
- 换源、刷新书籍详情、段评、正文图片点击

### 第四阶段：阅读排版与翻页（对齐 kukume 阅读器）

- 新增 `stores/readerConfig.ts`：完整复刻 kukume 的阅读配置（主题、字体、字号、字重、行距、段距、字距、页宽、翻页方式、翻页动画、双页、自动阅读、标题、快捷键、屏幕常亮、自定义主题）
  - 保存到 localStorage，并防抖同步到 App 的 `saveReadConfig`（仍是一段不透明 JSON，无需改 App）
  - 兼容旧的 `webReadConfig`（数字主题/字体/间距）自动迁移
- 新增 `composables/usePagedMode.ts` + `usePageAnimation.ts`：
  - 左右翻页（CSS 多栏）、上下翻页（按文字行切页）
  - 平移 / 覆盖 / 仿真 / 淡入淡出 / 无 五种翻页动画
  - 双页显示（宽屏时两栏并排）
  - 章内翻页、跨章翻页、尺寸/排版变化后按进度重新分页
- 新增 `composables/useScrollMode.ts`：
  - 上下滚动连续显示多章，滚到底部接下一章、滚到顶部接上一章
  - 只保留最近 6 章，自动校正滚动位置
- 新增 `composables/useAutoRead.ts`：自动滚动（像素/秒）、自动翻页（秒/页），底部控制条可暂停/调速/停止
- 新增 `composables/useFullscreen.ts`、`useWakeLock.ts`：网页全屏、屏幕常亮（http 下浏览器不支持时自动禁用）
- 新增 `utils/readerKeys.ts` + `components/reader/KeyBindingsModal.vue`：可自定义快捷键（翻页/翻章/目录/全屏）
- 新增 `components/reader/CustomThemeModal.vue`：自定义背景色/文字色/面板色/外部底色，最多 10 套
- 新增 `stores/customFonts.ts`：本地字体上传（IndexedDB 保存，FontFace 注册）
- `components/reader/ChapterBody.vue`：正文排版全部走 CSS 变量（字号/字重/行距/段距/字距/缩进/标题）
- 点击区域：上下滚动/上下翻页为上下半屏翻页、中间呼出菜单；左右翻页为左右翻页、中间菜单；支持"点击任意位置都向后翻"
- 进度兼容：内部使用 0..10000 的章内比例，保存时换算回 App 的字符偏移 `durChapterPos`
- 菜单在滚动超过 30px 时自动收起；桌面端滚动模式显示侧边上一章/下一章按钮

### 第五阶段：目录与设置持久化

- 目录改为 kukume 风格的**左侧抽屉**（360px，窄屏 88vw）
  - 标题显示章节总数；章节搜索框；「当前章」按钮
  - 打开时从第 1 章开始显示（不再被自动拉回当前章，之前 `onUpdated` 每次更新都滚回当前章导致列表无法上下浏览）
  - 单列 42px 行高，当前章高亮，卷名不可点击
- 目录跳转修复
  - 打开目录后自动定位到当前章（只定位一次，之后可自由滚动）；「当前章」按钮可随时回到当前章
  - 目录项改用**数组下标**跳转：App 返回的 `chapter.index` 与目录数组位置不一定一致，之前用它跳转可能落到之后几十章
  - 向上接上一章时以当前阅读章节为锚点，避免 `curIndex` 一路往回漂移
- 阅读设置持久化修复
  - localStorage + App `saveReadConfig` 双写，保存防抖 800ms
  - 配置带 `updatedAt`：只有 App 里的配置比本地新才覆盖本地，避免 App 保存失败/旧配置导致刷新后回到默认
  - `visibilitychange` / `pagehide` 用 `sendBeacon` 保存；退出阅读页时 `flush()`
  - 旧版 `webReadConfig`（数字主题/字体/间距）自动迁移

已知限制：
- 屏幕常亮依赖 Screen Wake Lock，局域网 `http://` 不是安全上下文，通常不可用
- 字体上传在本机浏览器 IndexedDB 中，不随 App 同步到其他设备
- 自动阅读、翻页动画在低端机上可能掉帧，可改用"无动画"


1. 书源编辑表单按 kukume 的分组折叠样式重排（当前是标签页 + 表单项）
2. 可选：书籍详情页的「刷新详情」「换源」需要新增 App 接口
3. 可选：段评 / 书签 / 阅读统计需要新增 App 接口

## 已知限制

- `BookController` 是单例且持有可变状态，多个标签页同时加载正文 / 图片时可能串数据（后续修）
- `refreshToc` 是同步阻塞请求，刷新全部时前端限制并发为 3
