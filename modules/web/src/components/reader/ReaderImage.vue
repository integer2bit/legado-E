<template>
  <dialog
    ref="dialog"
    class="image-viewer"
    aria-label="正文插图"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    @cancel.prevent="$emit('close')"
    @keydown="onKey"
  >
    <div
      class="stage"
      @wheel.prevent="onWheel"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="cancelPointer"
      @dblclick="onDoubleClick"
    >
      <img v-if="!failed" ref="image" :src="src" alt="正文插图" draggable="false"
        :style="{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }"
        @error="failed = true" />
      <span v-else role="alert">图片加载失败</span>
    </div>
    <div class="tools">
      <button title="缩小" :disabled="view.scale <= 1 || failed" @click="zoom(view.scale / 1.25)"><el-icon><Minus /></el-icon></button>
      <output>{{ Math.round(view.scale * 100) }}%</output>
      <button title="放大" :disabled="view.scale >= 6 || failed" @click="zoom(view.scale * 1.25)"><el-icon><Plus /></el-icon></button>
      <button title="还原" :disabled="failed" @click="zoom(1)"><el-icon><FullScreen /></el-icon></button>
      <button title="保存图片" :disabled="failed || saving" @click="save"><el-icon><Download /></el-icon></button>
      <button title="关闭" autofocus @click="$emit('close')"><el-icon><Close /></el-icon></button>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { Close, Download, FullScreen, Minus, Plus } from '@element-plus/icons-vue'

const props = defineProps<{ src: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const image = ref<HTMLImageElement>()
const failed = ref(false)
const saving = ref(false)
const view = reactive({ scale: 1, x: 0, y: 0 })
type Point = { x: number; y: number }
const pointers = new Map<number, Point>()
let moved = false
let down: Point = { x: 0, y: 0 }
let lastTap = 0
let pinchDistance = 0

onMounted(() => {
  const el = dialog.value
  if (!el) return
  if (typeof el.showModal === 'function') el.showModal()
  else {
    el.setAttribute('open', '')
    el.focus()
  }
})

function zoom(value: number, x = innerWidth / 2, y = innerHeight / 2) {
  const scale = Math.max(1, Math.min(6, value))
  const factor = scale / view.scale
  view.x = scale === 1 ? 0 : view.x * factor + (x - innerWidth / 2) * (1 - factor)
  view.y = scale === 1 ? 0 : view.y * factor + (y - innerHeight / 2) * (1 - factor)
  view.scale = scale
}

function onWheel(event: WheelEvent) {
  zoom(view.scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15), event.clientX, event.clientY)
}

function onDoubleClick(event: MouseEvent) {
  if (event.target === image.value) zoom(view.scale > 1 ? 1 : 2.5, event.clientX, event.clientY)
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function onDown(event: PointerEvent) {
  if (event.button !== 0) return
  const point = { x: event.clientX, y: event.clientY }
  if (!pointers.size) {
    down = point
    moved = false
  }
  ;(event.target as HTMLElement).setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, point)
  if (pointers.size === 2) {
    const [a, b] = pointers.values()
    pinchDistance = distance(a, b)
    moved = true
  }
}

function onMove(event: PointerEvent) {
  const prev = pointers.get(event.pointerId)
  if (!prev) return
  const point = { x: event.clientX, y: event.clientY }
  pointers.set(event.pointerId, point)
  if (pointers.size === 2) {
    const [a, b] = pointers.values()
    const dist = distance(a, b)
    if (pinchDistance > 0) zoom(view.scale * dist / pinchDistance, (a.x + b.x) / 2, (a.y + b.y) / 2)
    pinchDistance = dist
  } else {
    if (distance(point, down) > 4) moved = true
    if (view.scale > 1) {
      view.x += point.x - prev.x
      view.y += point.y - prev.y
    }
  }
}

function cancelPointer(event: PointerEvent) {
  pointers.delete(event.pointerId)
  pinchDistance = 0
  moved = true
}

function onUp(event: PointerEvent) {
  if (!pointers.delete(event.pointerId) || pointers.size || moved) return
  if (event.target !== image.value) {
    emit('close')
  } else if (event.pointerType === 'touch') {
    const now = Date.now()
    if (now - lastTap < 320) {
      zoom(view.scale > 1 ? 1 : 2.5, event.clientX, event.clientY)
      lastTap = 0
      event.preventDefault()
    } else lastTap = now
  }
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close')
  else if (event.key === '+' || event.key === '=') zoom(view.scale * 1.25)
  else if (event.key === '-') zoom(view.scale / 1.25)
  else if (event.key === '0') zoom(1)
  else return
  event.preventDefault()
}

async function save() {
  saving.value = true
  try {
    const response = await fetch(props.src)
    if (!response.ok) throw new Error()
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `插图-${Date.now()}.${blob.type.split('/')[1]?.split('+')[0] || 'png'}`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    ElMessage.error('保存图片失败')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.image-viewer[open] {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  overflow: hidden;
  z-index: 3000;
  color: white;
  background: rgba(0, 0, 0, .9);
}

.image-viewer::backdrop { background: transparent; }
.stage { display: grid; place-items: center; height: 100%; touch-action: none; user-select: none; }
.stage img { max-width: 100%; max-height: 100%; min-height: 0; object-fit: contain; cursor: zoom-in; }
.tools {
  position: absolute;
  left: 50%;
  bottom: calc(20px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 24px;
  background: #282828ed;
}
.tools output { min-width: 3em; text-align: center; font-size: 12px; }
.tools button {
  display: grid; place-items: center; width: 36px; height: 36px;
  color: inherit; background: transparent; border: 0; border-radius: 50%; font-size: 18px; cursor: pointer;
}
.tools button:hover { background: #ffffff20; }
.tools button:disabled { opacity: .4; }
</style>
