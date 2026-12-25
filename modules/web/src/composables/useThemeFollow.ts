import { inject, onBeforeUnmount, provide, ref, watch, type InjectionKey, type Ref } from 'vue'
import { customThemeKey, readerThemes, type ReaderConfig } from '@/stores/readerConfig'
import { isLight } from '@/utils/color'
import { useUiTheme } from './useUiTheme'

interface ThemeFollow {
  prompt: Ref<boolean | null>
  start(): void
  toggle(): void
  dismiss(): void
  switchNow(): void
  always(): void
  never(): void
}

function createFollow(cfg: ReaderConfig): ThemeFollow {
  const ui = useUiTheme()
  const prompt = ref<boolean | null>(null)
  let active = false
  let checkTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  const key = 'legado_reader_last_dark'
  let last: string | null = null
  try { last = localStorage.getItem(key) } catch { /* unavailable */ }
  function darkness(theme?: string) {
    const color = readerThemes.find(t => t.key === theme)?.bg ??
      cfg.customThemes?.find(t => customThemeKey(t.id) === theme)?.bg
    return color ? !isLight(color) : undefined
  }
  function dismiss() {
    clearTimeout(closeTimer)
    prompt.value = null
  }
  function remember() {
    const dark = darkness(cfg.theme)
    if (dark !== undefined) cfg[dark ? 'nightTheme' : 'dayTheme'] = cfg.theme
    dismiss()
  }
  function apply(dark: boolean) {
    const target = dark ? cfg.nightTheme : cfg.dayTheme
    cfg.theme = target && darkness(target) === dark ? target : dark ? 'night' : 'paper'
    dismiss()
  }
  function check() {
    if (!active || document.hidden) return
    const dark = ui.isDark.value
    const next = dark ? 'dark' : 'light'
    if (last === next) return
    const changed = last !== null
    last = next
    try { if (localStorage.getItem(key) !== next) localStorage.setItem(key, next) } catch { /* unavailable */ }
    if (darkness(cfg.theme) === dark) return dismiss()
    if (cfg.followSystem === 'auto') apply(dark)
    else if (changed && cfg.followSystem === 'ask') {
      prompt.value = dark
      clearTimeout(closeTimer)
      closeTimer = setTimeout(dismiss, 10_000)
    }
  }
  function schedule() {
    clearTimeout(checkTimer)
    checkTimer = setTimeout(check, 1500)
  }
  watch(() => [cfg.theme, darkness(cfg.theme)], () => { if (active) remember() })
  watch(ui.isDark, schedule)
  watch(() => cfg.followSystem, mode => {
    dismiss()
    if (active && mode === 'auto') apply(ui.isDark.value)
  })
  document.addEventListener('visibilitychange', schedule)
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', schedule)
    clearTimeout(checkTimer)
    clearTimeout(closeTimer)
  })
  return {
    prompt, dismiss,
    start() { active = true; remember(); schedule() },
    toggle() { apply(!darkness(cfg.theme)) },
    switchNow() { if (prompt.value !== null) apply(prompt.value) },
    always() { cfg.followSystem = 'auto'; apply(ui.isDark.value) },
    never() { cfg.followSystem = 'off'; dismiss() },
  }
}

const followKey: InjectionKey<ThemeFollow> = Symbol()
export function useThemeFollow(cfg: ReaderConfig) {
  const follow = createFollow(cfg)
  provide(followKey, follow)
  return follow
}
export const useFollowPrompt = () => inject(followKey, null)
