/**
 * 阅读界面主题与字体
 *
 * 配色参考 kukume/legado-web 的阅读主题；索引与 App 端 webReadConfig.theme 保持一致：
 * 0-5 为浅色主题，6 为夜间（store.isNight 判断 theme === 6）。
 */

export interface ReaderTheme {
  key: string
  name: string
  /** 阅读页外层背景 */
  body: string
  /** 正文区域背景 */
  content: string
  /** 顶栏 / 底栏 / 抽屉背景 */
  popup: string
  /** 正文与面板文字颜色 */
  text: string
}

const settings = {
  themes: [
    { key: 'paper', name: '羊皮纸', body: '#f3ead7', content: '#f3ead7', popup: '#fbf6ea', text: '#3b3226' },
    { key: 'white', name: '白色', body: '#ffffff', content: '#ffffff', popup: '#f7f7f7', text: '#222222' },
    { key: 'green', name: '护眼', body: '#cfe6cf', content: '#cfe6cf', popup: '#e3f1e3', text: '#233423' },
    { key: 'blue', name: '浅蓝', body: '#dce9f5', content: '#dce9f5', popup: '#ebf3fa', text: '#1f2d3a' },
    { key: 'gray', name: '雾灰', body: '#3a3a3c', content: '#3a3a3c', popup: '#48484b', text: '#d8d8d8' },
    { key: 'cream', name: '米黄', body: '#f6f1e7', content: '#f6f1e7', popup: '#fffdf8', text: '#2b2419' },
    { key: 'night', name: '夜间', body: '#141414', content: '#141414', popup: '#1f1f1f', text: '#8f8a80' },
  ] as ReaderTheme[],
  fonts: [
    'Microsoft YaHei, PingFangSC-Regular, HelveticaNeue-Light, Helvetica Neue Light, sans-serif',
    'PingFangSC-Regular, -apple-system, Simsun',
    'Kaiti',
  ],
}

export default settings
