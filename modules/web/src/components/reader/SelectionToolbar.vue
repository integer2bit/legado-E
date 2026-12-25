<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { processingFor, updateProcessing, useReaderConfig } from '@/stores/readerConfig'
import { captureNoteQuotes, type NoteQuote } from './noteRange'
import ReaderNoteEditor from './ReaderNoteEditor.vue'
import { useReaderNotes, type ReaderPosition, type ReaderNote } from './readerNotes'

const props = withDefaults(defineProps<{
  bookName: string
  bookUrl: string
  highlightTrigger?: 'click' | 'dblclick' | 'longpress' | 'off'
}>(), { highlightTrigger: 'click' })
const emit = defineEmits<{ speak: [ReaderPosition]; replaced: []; busy: [boolean] }>()
const notes = useReaderNotes()
const root = ref<HTMLElement>()
interface Passage {
  start: ReaderPosition
  end: ReaderPosition
  text: string
  x: number
  y: number
}
const passage = shallowRef<Passage>()
const editing = ref<ReaderNote>()
const replacing = ref(false)
const bookmark = shallowRef<{ passage: Passage; quotes: NoteQuote[] }>()
const bookmarkComment = ref('')
const pattern = ref('')
const replacement = ref('')
const cfg = useReaderConfig().config
const busy = computed(() => !!passage.value || !!editing.value || !!bookmark.value || replacing.value)
watch(busy, v => emit('busy', v), { flush: 'sync' })
watch(notes.scope, () => { passage.value = undefined; replacing.value = false; editing.value = undefined; bookmark.value = undefined })

function endpoint(node: Node, offset: number): ReaderPosition | undefined {
  const el = node instanceof Element ? node : node.parentElement
  const para = el?.closest<HTMLElement>('[data-reader-para]')
  const chapter = para?.closest<HTMLElement>('[data-reader-chapter]')
  if (!para || !chapter || !root.value?.parentElement?.contains(chapter)) return
  const before = document.createRange()
  before.selectNodeContents(para)
  before.setEnd(node, offset)
  return { chapter: Number(chapter.dataset.readerChapter), para: Number(para.dataset.readerPara), offset: before.toString().length }
}

function selectedPassage(): Passage | undefined {
  if (editing.value || replacing.value || bookmark.value) return
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return
  const range = selection.getRangeAt(0)
  const start = endpoint(range.startContainer, range.startOffset)
  const end = endpoint(range.endContainer, range.endOffset)
  if (!start || !end) return
  const text = selection.toString()
  if (!text.trim()) return
  const rect = range.getBoundingClientRect()
  if (rect.bottom < 0 || rect.top > window.innerHeight) return
  return { start, end, text, x: rect.left + rect.width / 2,
    y: Math.min(window.innerHeight - 44, rect.top >= 48 ? rect.top - 43 : Math.max(6, rect.bottom + 6)) }
}

function readSelection() {
  passage.value = selectedPassage()
}
function clearSelection() {
  passage.value = undefined
  window.getSelection()?.removeAllRanges()
}
function add(kind: 'highlight'|'bookmark') {
  const p = passage.value
  const selected = window.getSelection()
  const reader = root.value?.parentElement
  if (!p || !reader || !selected?.rangeCount) return
  const quotes = captureNoteQuotes(reader, selected.getRangeAt(0), p.start, p.end)
  if (!quotes.length) return
  if (kind === 'bookmark') {
    bookmarkComment.value = ''
    bookmark.value = { passage: p, quotes }
  } else {
    editing.value = notes.add(kind, p.start, p.end, p.text, quotes)
  }
  clearSelection()
}
function saveBookmark() {
  const draft = bookmark.value
  if (!draft) return
  const p = draft.passage
  if (notes.add('bookmark', p.start, p.end, p.text, draft.quotes, bookmarkComment.value)) {
    bookmark.value = undefined
    ElMessage.success('已添加书签')
  }
}
async function copy() {
  const text = passage.value?.text
  if (!text) return
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
    else if (!document.execCommand('copy')) throw new Error()
    clearSelection()
    ElMessage.success('已复制')
  } catch { ElMessage.warning('复制失败，请使用系统复制功能') }
}
function speak() {
  const start = passage.value?.start
  if (!start) return
  clearSelection()
  emit('speak', start)
}
function openReplace() {
  if (!passage.value) return
  pattern.value = passage.value.text
  replacement.value = ''
  replacing.value = true
  clearSelection()
}
function saveRule() {
  if (!props.bookUrl || !pattern.value) return
  const rules = processingFor(cfg, props.bookUrl).replaceRules
  const rule = { pattern: pattern.value.replace(/\r?\n+/g, '\n'), replacement: replacement.value }
  const existing = rules.findIndex(item => item.pattern === rule.pattern)
  updateProcessing(cfg, props.bookUrl, {
    useReplaceRule: true,
    replaceRules: existing < 0 ? [...rules, rule] : rules.map((item, i) => i === existing ? rule : item),
  })
  replacing.value = false
  emit('replaced')
  ElMessage.success('已保存本书网页替换规则')
}
function openMark(e: Event) {
  const type = { click: 'click', dblclick: 'dblclick', longpress: 'contextmenu', off: '' }[props.highlightTrigger]
  if (e.type !== type || !(e.target instanceof Element)) return
  if (type === 'click' && !window.getSelection()?.isCollapsed) return
  const mark = e.target.closest<HTMLElement>('[data-reader-mark]')
  if (!mark || !root.value?.parentElement?.contains(mark)) return
  const note = notes.notes.value.find(n => n.id === mark.dataset.readerMark)
  if (!note) return
  e.stopPropagation()
  e.preventDefault()
  editing.value = note
  clearSelection()
}
let hold: { id: number; x: number; y: number; timer: number } | undefined
function cancelHold() {
  if (hold) window.clearTimeout(hold.timer)
  hold = undefined
}
function beginHold(e: PointerEvent) {
  cancelHold()
  if (props.highlightTrigger !== 'longpress' || e.pointerType === 'mouse' || !e.isPrimary || !(e.target instanceof Element)) return
  const mark = e.target.closest<HTMLElement>('[data-reader-mark]')
  if (!mark || !root.value?.parentElement?.contains(mark)) return
  hold = { id: e.pointerId, x: e.clientX, y: e.clientY, timer: window.setTimeout(() => {
    const note = notes.notes.value.find(n => n.id === mark.dataset.readerMark)
    if (note && mark.isConnected && props.highlightTrigger === 'longpress') {
      editing.value = note
      clearSelection()
    }
    cancelHold()
  }, 550) }
}
function moveHold(e: PointerEvent) {
  if (hold && (hold.id !== e.pointerId || Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10)) cancelHold()
}
const markEvents = ['click', 'dblclick', 'contextmenu']
onMounted(() => {
  document.addEventListener('pointerdown', beginHold, true)
  document.addEventListener('pointermove', moveHold, true)
  document.addEventListener('pointerup', cancelHold, true)
  document.addEventListener('pointercancel', cancelHold, true)
  document.addEventListener('selectionchange', readSelection)
  document.addEventListener('scroll', readSelection, true)
  window.addEventListener('resize', readSelection)
  for (const type of markEvents) document.addEventListener(type, openMark, true)
})
onUnmounted(() => {
  cancelHold()
  document.removeEventListener('pointerdown', beginHold, true)
  document.removeEventListener('pointermove', moveHold, true)
  document.removeEventListener('pointerup', cancelHold, true)
  document.removeEventListener('pointercancel', cancelHold, true)
  document.removeEventListener('selectionchange', readSelection)
  document.removeEventListener('scroll', readSelection, true)
  window.removeEventListener('resize', readSelection)
  for (const type of markEvents) document.removeEventListener(type, openMark, true)
  emit('busy', false)
})
</script>

<template>
  <div ref="root" class="selection-ui" @click.stop>
    <div v-if="passage" role="toolbar" aria-label="选中文字" class="bar"
      :style="{ '--x': passage.x + 'px', top: passage.y + 'px' }" @pointerdown.prevent>
      <button @click="copy">复制</button>
      <button @click="add('highlight')">高亮</button>
      <button @click="add('bookmark')">书签</button>
      <button :disabled="!bookName" @click="openReplace">替换</button>
      <button @click="speak">朗读</button>
    </div>
    <ReaderNoteEditor v-if="editing" :key="editing.id" :note="editing" @close="editing = undefined" />
    <el-dialog :model-value="!!bookmark" title="添加书签" width="min(420px, 92vw)" @close="bookmark = undefined">
      <p class="excerpt">{{ bookmark?.passage.text }}</p>
      <el-input v-model="bookmarkComment" type="textarea" placeholder="书签备注（可选）" aria-label="书签备注" />
      <template #footer>
        <el-button @click="bookmark = undefined">取消</el-button>
        <el-button type="primary" @click="saveBookmark">保存书签</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="replacing" title="快速替换" width="min(420px, 92vw)" :append-to-body="false">
      <el-form label-position="top" @submit.prevent="saveRule">
        <el-form-item label="查找文字"><el-input v-model="pattern" type="textarea" /></el-form-item>
        <el-form-item label="替换为"><el-input v-model="replacement" type="textarea" placeholder="留空即删除" /></el-form-item>
        <small>仅用于《{{ bookName }}》的网页正文</small>
      </el-form>
      <template #footer>
        <el-button @click="replacing = false">取消</el-button>
        <el-button type="primary" :disabled="!pattern" @click="saveRule">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped>
.selection-ui { --el-bg-color:var(--r-panel); --el-text-color-primary:var(--r-text); --el-text-color-regular:var(--r-text); --el-fill-color-blank:var(--r-bg); }
.bar { position:fixed; z-index:40; width:min(250px,calc(100vw - 12px)); left:clamp(6px,calc(var(--x) - 125px),calc(100vw - 256px)); display:flex; border:1px solid #8886; border-radius:8px; overflow:hidden; color:var(--r-text); background:var(--r-panel); box-shadow:0 3px 14px #0003; user-select:none; }
.bar button { flex:1; padding:8px 0; background:none; color:inherit; border:0; font:inherit; font-size:14px; cursor:pointer; }
.bar button:hover { background:#8882; }
.excerpt { white-space:pre-wrap; max-height:25vh; overflow:auto; }
</style>