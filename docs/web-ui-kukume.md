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

## 已完成（第一阶段）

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

- 发现 / 探索、分组名称（`Book.group` 只有数字，`BookGroup` 未暴露接口）
- 书签、阅读统计、TTS、字体上传、备份 / WebDAV、Z-Library、多用户与登录
- 离线阅读 / PWA（局域网 http 下 Service Worker 不可用）
- 换源、刷新书籍详情、段评、正文图片点击

## 后续计划

1. 阅读页外壳：顶栏 + 底栏 + 底部抽屉（目录 / 设置），复用现有 `PopCatalog`、`ReadSettings`
2. 阅读主题对齐 kukume 的 6 套配色（保留 `webReadConfig.theme` 数字索引，兼容 App 端）
3. 书源 / 订阅源页套 `AppLayout`，列表改成卡片 / 紧凑表格
4. 替换规则页（接口已存在：`getReplaceRules` / `saveReplaceRule` / `deleteReplaceRule` / `testReplaceRule`）
5. 可选：加一个 `getBookGroups` 端点（约 10 行）以支持分组 Tab

## 已知限制

- `BookController` 是单例且持有可变状态，多个标签页同时加载正文 / 图片时可能串数据（后续修）
- `refreshToc` 是同步阻塞请求，刷新全部时前端限制并发为 3
