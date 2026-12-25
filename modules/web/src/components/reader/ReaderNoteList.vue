<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue'
import type { Segment } from './types'
import { resolveNoteRange } from './noteRange'
import { parseStyle, styleToCss } from '@/utils/highlight'
import { useReaderNotes, type ReaderNote, type ReaderPosition } from './readerNotes'
import ReaderNoteEditor from './ReaderNoteEditor.vue'
const props = defineProps<{ kind: ReaderNote['kind']; loadSegment: (chapter: number) => Promise<Segment> }>()
const emit = defineEmits<{ jump: [ReaderPosition] }>()
const { notes } = useReaderNotes()
const filter = ref('')
const editing = ref<ReaderNote>()
const list = computed(() => {
  const term = filter.value.trim().toLowerCase()
  return notes.value.filter(n => n.kind === props.kind && [n.text, n.comment, n.start.title]
    .some(s => s.toLowerCase().includes(term))).sort((a,b) => a.start.chapter - b.start.chapter ||
    a.start.para - b.start.para || a.start.offset - b.start.offset)
})
let generation = 0
onBeforeUnmount(() => { generation++ })
async function jump(n: ReaderNote) {
  const token = ++generation
  try {
    const seg = await props.loadSegment(n.start.chapter)
    if (generation !== token) return
    if (seg.error) return ElMessage.error(seg.error)
    const range = resolveNoteRange(n, seg)
    if (!range) return ElMessage.warning('当前正文中无法定位这段原文')
    emit('jump', { ...range.start, length: range.start.para === range.end.para ? range.end.offset - range.start.offset : undefined })
  } catch { if (generation === token) ElMessage.error('章节加载失败') }
}
</script>
<template>
  <div class="notes">
    <el-input v-model="filter" clearable size="small" aria-label="搜索笔记" placeholder="搜索文字、备注或章节" />
    <p v-if="!list.length" class="empty">{{ filter ? '没有匹配的记录' : kind === 'bookmark' ? '选中正文文字即可添加书签' : '选中正文文字后点「高亮」即可添加标注' }}</p>
    <article v-for="n in list" :key="n.id">
      <button class="jump" :disabled="n.start.chapter < 0" @click="jump(n)">
        <small>{{ n.start.title }}{{ n.start.chapter < 0 ? '（章节已移除）' : '' }}</small>
        <span class="quote"><span :style="n.style ? styleToCss(parseStyle(n.style)) : {backgroundColor: kind === 'highlight' ? n.color : undefined}">{{ n.text }}</span></span>
        <span v-if="n.comment">{{ n.comment }}</span>
      </button>
      <el-button text size="small" @click="editing = n">编辑</el-button>
    </article>
    <ReaderNoteEditor v-if="editing" :key="editing.id" :note="editing" @close="editing = undefined" />
  </div>
</template>
<style scoped>
.notes { overflow: auto; padding: 12px; }
article { display: flex; align-items: flex-start; gap: 4px; padding: 10px 0; border-bottom: 1px solid #8884; }
.jump { color: inherit; background: transparent; cursor: pointer; border: 0; text-align: left; flex: 1; min-width: 0; display: grid; gap: 6px; overflow-wrap: anywhere; white-space: pre-wrap; }
.quote { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
small,.empty { opacity: .7; }
</style>