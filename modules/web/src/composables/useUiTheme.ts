import { computed, onBeforeUnmount, ref, watchEffect } from 'vue'

export type UiThemeMode = 'auto' | 'light' | 'dark'

const STORAGE_KEY = 'legado_ui_theme'

function loadMode(): UiThemeMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'auto') return v
  } catch {
    /* ignore */
  }
  return 'auto'
}

const mode = ref<UiThemeMode>(loadMode())

const media =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

const systemDark = ref(media?.matches ?? false)

media?.addEventListener?.('change', e => {
  systemDark.value = e.matches
})

const isDark = computed(
  () => mode.value === 'dark' || (mode.value === 'auto' && systemDark.value),
)

const readerColor = ref('')
export function useReaderThemeColor(color: () => string) {
  watchEffect(() => { readerColor.value = color() })
  onBeforeUnmount(() => { readerColor.value = '' })
}

function applyTheme() {
  const dark = isDark.value
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.style.backgroundColor = readerColor.value
  document.body.style.backgroundColor = readerColor.value
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', readerColor.value || (dark ? '#16140f' : '#f6f1e7'))
}

watchEffect(() => {
  try {
    localStorage.setItem(STORAGE_KEY, mode.value)
  } catch {
    /* ignore */
  }
  applyTheme()
})

/** 界面主题（与阅读页的正文主题相互独立） */
export function useUiTheme() {
  const setMode = (m: UiThemeMode) => {
    mode.value = m
  }

  /** 在 auto → light → dark 之间循环 */
  const cycleMode = () => {
    mode.value = mode.value === 'auto' ? 'light' : mode.value === 'light' ? 'dark' : 'auto'
  }

  return { mode, isDark, setMode, cycleMode }
}

export const uiThemeLabel = (m: UiThemeMode) =>
  m === 'auto' ? '跟随系统' : m === 'light' ? '浅色' : '深色'
