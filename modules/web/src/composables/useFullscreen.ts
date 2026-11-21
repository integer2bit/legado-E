import { onBeforeUnmount, onMounted, ref } from 'vue'

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void }

function fullscreenElement() {
  const d = document as WebkitDocument
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null
}

/** 网页全屏（阅读页）：不支持时按设备给出提示 */
export function useFullscreen() {
  const isFullscreen = ref(false)

  function toggleFullscreen() {
    const d = document as WebkitDocument
    if (fullscreenElement()) {
      if (d.exitFullscreen) d.exitFullscreen().catch(() => {})
      else d.webkitExitFullscreen?.()
      return
    }
    const el = document.documentElement as WebkitElement
    if (el.requestFullscreen) el.requestFullscreen().catch(showUnsupported)
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
    else showUnsupported()
  }

  function showUnsupported() {
    const standalone =
      matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    if (standalone) {
      ElMessage.info('当前已是全屏模式，系统不允许网页隐藏顶部状态栏')
    } else if (/iPhone|iPod/.test(navigator.userAgent)) {
      ElMessage.info('iPhone 的浏览器不支持网页全屏，可添加到主屏幕后打开')
    } else {
      ElMessage.info('当前浏览器不支持全屏')
    }
  }

  function onChange() {
    isFullscreen.value = !!fullscreenElement()
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('webkitfullscreenchange', onChange)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', onChange)
    document.removeEventListener('webkitfullscreenchange', onChange)
  })

  return { isFullscreen, toggleFullscreen }
}
