<script setup lang="ts">
import { computed, onUnmounted, ref, shallowRef, triggerRef, watch } from 'vue'
import type { BookChapter } from '@/book'
import { paragraphText } from '@/utils/readerText'
import type { Segment } from './types'
import type { ReaderPosition } from './readerNotes'
const props = defineProps<{ chapters: BookChapter[], loadSegment: (index: number) => Promise<Segment>, active: boolean }>()
const emit = defineEmits<{ jump: [ReaderPosition] }>()
interface Hit { pos: ReaderPosition; before: string; match: string; after: string }
const query = ref('')
const hits = shallowRef<Hit[]>([])
const maxHits = 2000
const matches = ref(0)
const checked = ref(0)
const skipped = ref(0)
const status = ref<'idle'|'running'|'cancelled'|'done'>('idle')
const page = ref(1)
const rows = computed(() => hits.value.slice((page.value - 1) * 50, page.value * 50))
let revision = 0
function cancel() {
  revision++
  if (status.value === 'running') status.value = 'cancelled'
}
watch(() => props.active, active => { if (!active) cancel() }, { flush: 'sync' })
watch(() => props.chapters, () => {
  cancel()
  hits.value = []
  status.value = 'idle'
})
onUnmounted(cancel)
async function search() {
  const term = query.value.trim()
  if (!term) return
  const token = ++revision
  hits.value = []
  checked.value = skipped.value = matches.value = 0
  page.value = 1
  status.value = 'running'
  for (let chapter = 0; chapter < props.chapters.length && token === revision; chapter++) {
    try {
      const seg = await props.loadSegment(chapter)
      if (token !== revision) return
      if (seg.error) skipped.value++
      else for (const [para, html] of seg.paras.entries()) {
        const text = paragraphText(html)
        for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + term.length)) {
          matches.value++
          if (hits.value.length >= maxHits) continue
          hits.value.push({ pos: { chapter, para, offset: i, length: term.length },
            before: (i > 28 ? '…' : '') + text.slice(Math.max(0, i - 28), i),
            match: term, after: text.slice(i + term.length, i + term.length + 42) +
              (i + term.length + 42 < text.length ? '…' : '') })
        }
      }
      triggerRef(hits)
    } catch { if (token !== revision) return; skipped.value++ }
    checked.value++
    // 即使所有章节都已缓存，也让浏览器响应取消操作。
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  if (revision === token) status.value = 'done'
}
</script>
<template>
  <form class="search" @submit.prevent="search">
    <el-input v-model="query" clearable size="small" aria-label="搜索正文" placeholder="输入正文关键词" />
    <el-button native-type="submit" size="small" :disabled="!query.trim()">搜索</el-button>
    <el-button v-if="status === 'running'" size="small" @click="cancel">停止</el-button>
  </form>
  <div v-if="status !== 'idle'" class="progress" role="status">
    {{ status === 'running' ? '搜索中' : status === 'cancelled' ? '已停止' : '搜索完成' }}
    · {{ checked }}/{{ chapters.length }} 章 · {{ matches }} 处匹配
    <span v-if="matches > maxHits">（仅显示前 {{ maxHits }} 处）</span>
    <span v-if="skipped">（{{ skipped }} 章加载失败）</span>
  </div>
  <div class="results">
    <button v-for="hit in rows" :key="[hit.pos.chapter,hit.pos.para,hit.pos.offset].join('-')" @click="emit('jump', hit.pos)">
      <small>{{ chapters[hit.pos.chapter]?.title }} · 第 {{ hit.pos.para + 1 }} 段</small>
      <span>{{ hit.before }}<mark>{{ hit.match }}</mark>{{ hit.after }}</span>
    </button>
    <el-pagination v-if="hits.length > 50" v-model:current-page="page" layout="prev, pager, next" :page-size="50" :total="hits.length" :pager-count="5" small />
  </div>
</template>
<style scoped>
.search { display:flex; gap:6px; padding:12px; }
.search .el-button { margin:0; }
.progress { padding:0 12px 8px; opacity:.7; font-size:12px; }
.results { overflow:auto; }
.results button { border:0; border-bottom:1px solid #8884; background:transparent; color:inherit; display:grid; gap:4px; width:100%; text-align:left; padding:10px 14px; cursor:pointer; overflow-wrap:anywhere; }
small { opacity:.7; }
mark { background:#e6ae4870; color:inherit; }
</style>