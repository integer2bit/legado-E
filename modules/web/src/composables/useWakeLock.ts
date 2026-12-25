import { onBeforeUnmount, onMounted, watch } from 'vue'

type WakeLockHandle = {
  release: () => Promise<void>
  addEventListener: (t: 'release', f: () => void) => void
}

const hasWakeLockApi = typeof navigator !== 'undefined' && 'wakeLock' in navigator

/** 浏览器是否支持屏幕常亮（局域网 http 下不是安全上下文，通常不可用） */
export const wakeLockSupported = hasWakeLockApi

/**
 * 屏幕常亮：页面打开期间不让手机自动熄屏。
 * 页面切到后台时系统会自动释放，回到前台再申请；enabled 返回 false 时释放
 */
export function useWakeLock(enabled: () => boolean) {
  let wakeLock: WakeLockHandle | null = null
  let acquiring = false
  let disposed = false

  async function acquire() {
    if (!enabled() || document.visibilityState !== 'visible') return
    if (!hasWakeLockApi || wakeLock || acquiring || disposed) return
    acquiring = true
    try {
      const lock = await (
        navigator as unknown as {
          wakeLock: { request: (t: 'screen') => Promise<WakeLockHandle> }
        }
      ).wakeLock.request('screen')
      if (disposed || !enabled() || document.hidden) {
        await lock.release()
        return
      }
      wakeLock = lock
      lock.addEventListener('release', () => {
        if (wakeLock === lock) wakeLock = null
      })
    } catch {
      /* 省电模式、未在 HTTPS 下等情况会被拒绝，忽略 */
    } finally {
      acquiring = false
    }
  }

  function release() {
    const lock = wakeLock
    wakeLock = null
    lock?.release().catch(() => {})
  }

  function onVisibility() {
    if (document.visibilityState === 'visible') acquire()
  }

  function onInteraction() {
    if (enabled() && !wakeLock) acquire()
  }

  watch(enabled, v => (v ? acquire() : release()))

  onMounted(() => {
    acquire()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pointerdown', onInteraction, true)
  })

  onBeforeUnmount(() => {
    disposed = true
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pointerdown', onInteraction, true)
    release()
  })
}
