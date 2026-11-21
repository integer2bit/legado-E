import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import API from '@api'
import { isLight, mix } from '@/utils/color'
import {
  defaultKeyBindings,
  normalizeKeyBindings,
  type KeyBindings,
} from '@/utils/readerKeys'

export interface ReaderTheme {
  key: string
  name: string
  /** 正文纸张背景 */
  bg: string
  /** 正文文字 */
  text: string
  /** 顶栏 / 底栏 / 抽屉 */
  panel: string
  /** 纸张外的底色（宽屏时正文显示在居中的纸张上） */
  desk: string
}

/** 自定义主题（只有颜色）。panel、desk 留空时由背景色自动推算 */
export interface CustomTheme {
  id: string
  name: string
  bg: string
  text: string
  panel?: string
  desk?: string
}

/** 自定义主题在 theme 设置中的值 */
export const customThemeKey = (id: string) => `custom:${id}`

/** 自定义主题转为完整的主题颜色 */
export function customToTheme(c: CustomTheme): ReaderTheme {
  const light = isLight(c.bg)
  return {
    key: customThemeKey(c.id),
    name: c.name,
    bg: c.bg,
    text: c.text,
    panel: c.panel || (light ? mix(c.bg, '#ffffff', 0.45) : mix(c.bg, '#ffffff', 0.08)),
    desk: c.desk || (light ? mix(c.bg, '#000000', 0.08) : mix(c.bg, '#000000', 0.3)),
  }
}

export const readerThemes: ReaderTheme[] = [
  { key: 'paper', name: '羊皮纸', bg: '#f3ead7', text: '#3b3226', panel: '#fbf6ea', desk: '#e4d9c1' },
  { key: 'white', name: '白色', bg: '#ffffff', text: '#222222', panel: '#f7f7f7', desk: '#ebebeb' },
  { key: 'green', name: '护眼', bg: '#cfe6cf', text: '#233423', panel: '#e3f1e3', desk: '#bad5ba' },
  { key: 'blue', name: '浅蓝', bg: '#dce9f5', text: '#1f2d3a', panel: '#ebf3fa', desk: '#c6d7e8' },
  { key: 'gray', name: '雾灰', bg: '#3a3a3c', text: '#d8d8d8', panel: '#48484b', desk: '#2b2b2d' },
  { key: 'night', name: '夜间', bg: '#141414', text: '#8f8a80', panel: '#1f1f1f', desk: '#0a0a0a' },
]

export const readerFonts = [
  { label: '系统默认', value: 'system' },
  { label: '宋体 / 衬线', value: 'serif' },
  { label: '楷体', value: 'kai' },
  { label: '黑体', value: 'sans' },
]

/** 用户上传的字体：设置中保存为 custom:<id>，加载后注册为 legado-font-<id> */
export const customFontId = (v: string) =>
  v.startsWith('custom:') ? v.slice(7) || null : null
export const customFontName = (id: string) => `legado-font-${id}`

export function fontFamily(v: string) {
  const id = customFontId(v)
  if (id) {
    return `"${customFontName(id)}", "PingFang SC", "Microsoft YaHei", sans-serif`
  }
  switch (v) {
    case 'serif':
      return '"Noto Serif SC", "Source Han Serif SC", "Songti SC", SimSun, serif'
    case 'kai':
      return '"LXGW WenKai", "Kaiti SC", STKaiti, KaiTi, serif'
    case 'sans':
      return '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'
    default:
      return 'inherit'
  }
}

export type PageAnim = 'slide' | 'cover' | 'curl' | 'fade' | 'none'

export interface ReaderConfig {
  theme: string
  customThemes?: CustomTheme[]
  /** 切到夜间前使用的主题（切回日间时恢复） */
  dayTheme?: string
  fontSize: number
  lineHeight: number
  paragraphSpacing: number
  letterSpacing: number
  fontFamily: string
  /** 正文最大宽度（px） */
  width: number
  /** scroll: 上下滚动；page: 左右翻页；vpage: 上下翻页 */
  mode: 'scroll' | 'page' | 'vpage'
  indent: boolean
  /** 点击左侧也向后翻页（单手模式） */
  tapNextOnLeft: boolean
  fontWeight: number
  keys: KeyBindings
  keepScreenOn?: boolean
  doublePage?: 'auto' | 'off'
  pageAnim?: PageAnim
  /** 自动滚动速度（像素 / 秒） */
  autoScrollSpeed?: number
  /** 自动翻页间隔（秒） */
  autoPageSeconds?: number
  /** 章节标题：left 居左；center 居中；hidden 隐藏 */
  titleAlign?: 'left' | 'center' | 'hidden'
  titleSize?: number
  titleTop?: number
  titleBottom?: number
}

const defaults: ReaderConfig = {
  theme: 'paper',
  fontSize: 19,
  lineHeight: 1.8,
  paragraphSpacing: 0.6,
  letterSpacing: 0.02,
  fontFamily: 'system',
  width: 670,
  mode: 'scroll',
  indent: true,
  tapNextOnLeft: false,
  fontWeight: 400,
  keys: defaultKeyBindings(),
  keepScreenOn: true,
  pageAnim: 'slide',
  doublePage: 'auto',
  autoScrollSpeed: 40,
  autoPageSeconds: 15,
  titleAlign: 'left',
  titleSize: 1.4,
  titleTop: 0.4,
  titleBottom: 1.2,
}

const OLD_THEME_MAP = ['paper', 'white', 'green', 'blue', 'gray', 'cream', 'night']
const OLD_FONT_MAP = ['system', 'serif', 'kai']

/**
 * 兼容旧版 webReadConfig：
 * { theme:number, font:number, fontSize, readWidth, infiniteLoading, customFontName, spacing:{...} }
 */
function migrate(raw: unknown): ReaderConfig {
  const c: ReaderConfig = { ...defaults, keys: defaultKeyBindings() }
  if (!raw || typeof raw !== 'object') return c
  const r = raw as Record<string, any>

  if (typeof r.theme === 'number' && r.mode === undefined) {
    c.theme = OLD_THEME_MAP[r.theme] ?? 'paper'
    if (typeof r.fontSize === 'number') c.fontSize = r.fontSize
    if (typeof r.readWidth === 'number') c.width = r.readWidth
    if (typeof r.font === 'number') c.fontFamily = OLD_FONT_MAP[r.font] ?? 'system'
    if (r.spacing) {
      if (typeof r.spacing.line === 'number') c.lineHeight = 1 + r.spacing.line
      if (typeof r.spacing.paragraph === 'number') c.paragraphSpacing = r.spacing.paragraph
      if (typeof r.spacing.letter === 'number') c.letterSpacing = r.spacing.letter
    }
    return c
  }

  Object.assign(c, r)
  c.keys = normalizeKeyBindings(r.keys)
  c.customThemes = Array.isArray(r.customThemes) ? r.customThemes : []
  if (!['scroll', 'page', 'vpage'].includes(c.mode)) c.mode = 'scroll'
  return c
}

const LOCAL_KEY = 'legado_reader_config'

export const useReaderConfig = defineStore('readerConfig', () => {
  let initial = migrate(null)
  try {
    const s = localStorage.getItem(LOCAL_KEY)
    if (s) initial = migrate(JSON.parse(s))
  } catch {
    /* ignore */
  }

  const config = ref<ReaderConfig>(initial)
  let syncTimer: ReturnType<typeof setTimeout> | null = null
  let loadedRemote = false

  watch(
    config,
    v => {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(v))
      } catch {
        /* ignore */
      }
      if (!loadedRemote) return
      if (syncTimer) clearTimeout(syncTimer)
      syncTimer = setTimeout(() => {
        API.saveReadConfig(v).catch(() => undefined)
      }, 1000)
    },
    { deep: true },
  )

  /** 从 App 同步阅读设置（多设备共享） */
  async function loadRemote() {
    try {
      const remote = await API.getReadConfig()
      if (remote) config.value = migrate(remote)
    } catch {
      /* ignore */
    } finally {
      loadedRemote = true
    }
  }

  function reset() {
    config.value = { ...defaults, keys: defaultKeyBindings() }
  }

  return { config, loadRemote, reset }
})
