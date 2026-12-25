import { defineStore } from 'pinia'
import { ref, toRaw, watch } from 'vue'
import API, { legado_http_entry_point } from '@api'
import { isLight, mix } from '@/utils/color'
import { normalizeHighlightRules, type HighlightRule } from '@/utils/highlight'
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

export interface BookProcessing {
  useReplaceRule: boolean
  replaceRules: { pattern: string; replacement: string }[]
  removeSameTitle: boolean
  reSegment: boolean
}

export interface ReaderConfig extends BookProcessing {
  bookProcessing: Record<string, BookProcessing>
  theme: string
  customThemes?: CustomTheme[]
  /** 切到夜间前使用的主题（切回日间时恢复） */
  dayTheme?: string
  nightTheme?: string
  followSystem: 'ask' | 'auto' | 'off'
  chinese: 0 | 1 | 2
  highlight: boolean
  highlightRules: HighlightRule[]
  highlightTrigger: 'click' | 'dblclick' | 'longpress' | 'off'
  ttsRate: number
  ttsVoice: string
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
  /** 最后一次修改时间，用于和 App 里的配置比较新旧 */
  updatedAt?: number
}

const defaults: ReaderConfig = {
  theme: 'paper',
  dayTheme: 'paper',
  nightTheme: 'night',
  followSystem: 'ask',
  chinese: 0,
  bookProcessing: {},
  useReplaceRule: true,
  replaceRules: [],
  removeSameTitle: true,
  reSegment: false,
  highlight: true,
  highlightRules: [],
  highlightTrigger: 'click',
  ttsRate: 1,
  ttsVoice: '',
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

const OLD_THEME_MAP = ['paper', 'white', 'green', 'blue', 'gray', 'paper', 'night']
const OLD_FONT_MAP = ['system', 'serif', 'kai']

export function processingFor(cfg: ReaderConfig, url: string): BookProcessing {
  return cfg.bookProcessing['book:' + url] ?? cfg
}

export function updateProcessing(cfg: ReaderConfig, url: string, patch: Partial<BookProcessing>) {
  const { useReplaceRule, replaceRules, removeSameTitle, reSegment } = processingFor(cfg, url)
  cfg.bookProcessing['book:' + url] = { useReplaceRule, replaceRules, removeSameTitle, reSegment, ...patch }
}

function readReplacements(value: unknown): BookProcessing['replaceRules'] {
  return Array.isArray(value) ? value.filter(rule =>
    typeof rule?.pattern === 'string' && typeof rule.replacement === 'string') : []
}

/**
 * 兼容旧版 webReadConfig：
 * { theme:number, font:number, fontSize, readWidth, infiniteLoading, customFontName, spacing:{...} }
 */
function migrate(raw: unknown): ReaderConfig {
  const c: ReaderConfig = { ...defaults, keys: defaultKeyBindings(), bookProcessing: {}, replaceRules: [], highlightRules: [], customThemes: [] }
  if (!raw || typeof raw !== 'object') return c
  const r = raw as Record<string, unknown>

  if (typeof r.theme === 'number' && r.mode === undefined) {
    c.theme = OLD_THEME_MAP[r.theme] ?? 'paper'
    if (typeof r.fontSize === 'number') c.fontSize = r.fontSize
    if (typeof r.readWidth === 'number') c.width = r.readWidth
    if (typeof r.font === 'number') c.fontFamily = OLD_FONT_MAP[r.font] ?? 'system'
    if (r.spacing && typeof r.spacing === 'object') {
      const spacing = r.spacing as Record<string, unknown>
      if (typeof spacing.line === 'number') c.lineHeight = 1 + spacing.line
      if (typeof spacing.paragraph === 'number') c.paragraphSpacing = spacing.paragraph
      if (typeof spacing.letter === 'number') c.letterSpacing = spacing.letter
    }
    return c
  }

  for (const key of Object.keys(defaults) as (keyof ReaderConfig)[]) {
    const value = r[key]
    if (typeof value !== 'object' && typeof value === typeof defaults[key]) {
      Reflect.set(c, key, value)
    }
  }
  c.keys = normalizeKeyBindings(r.keys && typeof r.keys === 'object' ? r.keys : undefined)
  c.highlightRules = normalizeHighlightRules(r.highlightRules)
  c.replaceRules = readReplacements(r.replaceRules)
  if (r.bookProcessing && typeof r.bookProcessing === 'object') {
    for (const [key, value] of Object.entries(r.bookProcessing)) {
      if (!key.startsWith('book:') || !value || typeof value !== 'object') continue
      c.bookProcessing[key] = {
        useReplaceRule: value.useReplaceRule !== false,
        removeSameTitle: value.removeSameTitle === true,
        reSegment: value.reSegment === true,
        replaceRules: readReplacements(value.replaceRules),
      }
    }
  }
  if (![0, 1, 2].includes(c.chinese)) c.chinese = 0
  if (!['click', 'dblclick', 'longpress', 'off'].includes(c.highlightTrigger)) c.highlightTrigger = 'click'
  if (!['ask', 'auto', 'off'].includes(c.followSystem)) c.followSystem = 'ask'
  c.customThemes = Array.isArray(r.customThemes) ? r.customThemes.filter(theme => theme &&
    ['bg', 'text', 'name', 'id'].every(key => typeof theme[key] === 'string')) : []
  if (!['scroll', 'page', 'vpage'].includes(c.mode)) c.mode = 'scroll'
  return c
}

const LOCAL_KEY = 'legado_reader_config'
const LOCAL_AT_KEY = 'legado_reader_config_at'

function readLocal(): { config: ReaderConfig; at: number } | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY) || localStorage.getItem('webReadConfig')
    if (!raw) return null
    const parsed = JSON.parse(raw) as ReaderConfig
    const at = Number(localStorage.getItem(LOCAL_AT_KEY) || parsed.updatedAt || 0)
    return { config: migrate(parsed), at: Number.isFinite(at) ? at : 0 }
  } catch {
    return null
  }
}

export const useReaderConfig = defineStore('readerConfig', () => {
  const local = readLocal()
  const config = ref<ReaderConfig>(local?.config ?? migrate(null))
  let localAt = local?.at ?? 0
  let syncTimer: ReturnType<typeof setTimeout> | null = null
  let loadedRemote = false
  let posting = false
  let applying = false
  let dirty = false

  function applyConfig(next: ReaderConfig) {
    applying = true
    try {
      for (const key of Object.keys(config.value) as (keyof ReaderConfig)[]) {
        if (!(key in next)) Reflect.deleteProperty(config.value, key)
      }
      Object.assign(config.value, next)
    } finally {
      applying = false
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(config.value))
      localStorage.setItem(LOCAL_AT_KEY, String(localAt))
    } catch {
      /* ignore */
    }
  }

  /** 立即保存到本地和 App；beacon 用于页面关闭 / 切到后台 */
  function saveNow(beacon = false) {
    if (!loadedRemote || !dirty) return
    const payload = { ...toRaw(config.value), updatedAt: localAt }
    if (beacon && navigator.sendBeacon?.(
      new URL('saveReadConfig', legado_http_entry_point), JSON.stringify(payload),
    )) {
      dirty = false
      return
    }
    if (posting) return
    posting = true
    dirty = false
    API.saveReadConfig(payload)
      .then(({ data }) => {
        posting = false
        if (!data.isSuccess) dirty = true
        else if (dirty && !syncTimer) saveNow()
      })
      .catch(() => { posting = false; dirty = true })
  }

  function flush(beacon = false) {
    if (syncTimer) {
      clearTimeout(syncTimer)
      syncTimer = null
    }
    saveNow(beacon)
  }

  watch(
    config,
    () => {
      if (applying) return
      dirty = true
      localAt = Date.now()
      saveLocal()
      if (!loadedRemote) return
      if (syncTimer) clearTimeout(syncTimer)
      syncTimer = setTimeout(() => {
        syncTimer = null
        saveNow()
      }, 800)
    },
    { deep: true, flush: 'sync' },
  )

  /**
   * 从 App 同步阅读设置。
   * 只有 App 里的配置比本地新（updatedAt 更大）时才覆盖本地，
   * 避免 App 里保存失败或保存的是旧配置时，刷新页面把本地设置重置回默认值。
   */
  async function loadRemote() {
    try {
      const remote = await API.getReadConfig()
      const remoteAt = Number(remote?.updatedAt || 0)
      if (remote && (remoteAt > localAt || (!local && !dirty && !loadedRemote && !remoteAt))) {
        applyConfig(migrate(remote))
        dirty = false
        localAt = remoteAt
        saveLocal()
      } else if (localAt > remoteAt) {
        dirty = true
      }
    } catch {
      /* ignore */
    } finally {
      loadedRemote = true
      if (dirty) flush()
    }
  }

  function reset() {
    applyConfig(migrate(null))
    dirty = true
    localAt = Date.now()
    saveLocal()
    flush()
  }

  // 关闭页面 / 切到后台时把还没发出去的设置用 beacon 发出去
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush(true)
    })
    window.addEventListener('pagehide', () => flush(true))
  }

  return { config, loadRemote, reset, flush }
})
