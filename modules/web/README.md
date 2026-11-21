# 阅读web端
 使用vue3 web书架和web源编辑
## 路由
* http://localhost:8080/ 书架
* http://localhost:8080/#/book 书籍详情
* http://localhost:8080/#/rules 替换规则
* http://localhost:8080/#/settings 我的
* http://localhost:8080/#/bookSource 书源编辑
* http://localhost:8080/#/rssSource 订阅源编辑

## 兼容性

| ![IE](https://cdn.jsdelivr.net/npm/@browser-logos/edge/edge_32x32.png) | ![Firefox](https://cdn.jsdelivr.net/npm/@browser-logos/firefox/firefox_32x32.png) | ![Chrome](https://cdn.jsdelivr.net/npm/@browser-logos/chrome/chrome_32x32.png) | ![Safari](https://cdn.jsdelivr.net/npm/@browser-logos/safari/safari_32x32.png) |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Edge ≥ 85                                                              | Firefox ≥ 79                                                                      | Chrome ≥ 85                                                                    | Safari ≥ 14.1                                                                    |

## 开发
> 需要阅读 App 提供后端服务（我的 → Web 服务）

```bash
npm install   # 或 pnpm i

# 指定手机上的阅读 Web 服务地址（HTTP 1122，WebSocket 自动用 1123）
VITE_API=http://192.168.1.2:1122 npm run dev -- --host
```

## 构建

```bash
# 只构建
npm run build-only

# 构建并复制到 app/src/main/assets/web/vue（本地出 APK 用）
npm run build:local
```

界面改造说明见仓库根目录 `docs/web-ui-kukume.md`。
