<template>
  <el-drawer
    v-model="visible"
    class="reader-drawer reader-drawer-toc"
    direction="ltr"
    size="360px"
    :with-header="false"
    :append-to-body="false"
    @opened="onOpened"
  >
    <div class="toc">
      <div class="toc-head">
        <div class="tabs" aria-label="阅读导航">
          <button v-for="item in tabs" :key="item" :aria-pressed="tab === item"
            @click="tab = item">{{ item }}<template v-if="item === '目录'">（{{ chapters.length }}）</template></button>
        </div>
        <button class="close" title="关闭" @click="visible = false">×</button>
      </div>

      <template v-if="tab === '目录'">
      <div class="toc-search">
        <el-input
          v-model="keyword"
          size="small"
          placeholder="搜索章节"
          clearable
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button size="small" :disabled="curIndex < 0" @click="locateCurrent">
          当前章
        </el-button>
      </div>

      <div v-if="filtered.length === 0" class="empty">没有匹配的章节</div>

      <virtual-list
        v-else
        ref="listRef"
        class="toc-list"
        :data-key="(entry: TocEntry) => entry.pos"
        :data-sources="filtered"
        :data-component="TocItem"
        :estimate-size="42"
        :extra-props="{ curIndex, goto }"
      />
      </template>
      <ReaderNoteList v-if="visible && (tab === '书签' || tab === '标注')" :key="tab + scope" :load-segment="loadSegment"
        :kind="tab === '书签' ? 'bookmark' : 'highlight'" @jump="jump" />
      <section v-show="tab === '书内搜索'" class="search-panel">
        <ReaderBookSearch :key="scope" :chapters="chapters" :load-segment="loadSegment"
          :active="visible && tab === '书内搜索'" @jump="jump" />
      </section>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import VirtualList from 'vue3-virtual-scroll-list'
import TocItem from '@/components/reader/TocItem.vue'
import type { TocEntry } from '@/components/reader/tocTypes'
import type { BookChapter } from '@/book'
import ReaderBookSearch from './ReaderBookSearch.vue'
import ReaderNoteList from './ReaderNoteList.vue'
import { useReaderNotes, type ReaderPosition } from './readerNotes'
import type { Segment } from './types'
const { scope } = useReaderNotes()
const tabs = ['目录', '书签', '标注', '书内搜索'] as const
const tab = ref<typeof tabs[number]>('目录')

const props = defineProps<{
  show: boolean
  chapters: BookChapter[]
  curIndex: number
  loadSegment: (index: number) => Promise<Segment>
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  go: [pos: number]
  jump: [position: ReaderPosition]
}>()

const visible = computed({
  get: () => props.show,
  set: v => emit('update:show', v),
})

const keyword = ref('')
const listRef = ref<{ $el?: HTMLElement }>()

/** 带上数组下标：章节的 index 字段和数组位置不一定一致，跳转必须用数组位置 */
const all = computed<TocEntry[]>(() =>
  props.chapters.map((chapter, pos) => ({ chapter, pos })),
)

const filtered = computed(() => {
  const k = keyword.value.trim()
  if (!k) return all.value
  return all.value.filter(entry => entry.chapter.title.includes(k))
})

const goto = (pos: number) => {
  visible.value = false
  emit('go', pos)
}

function jump(position: ReaderPosition) {
  visible.value = false
  emit('jump', position)
}

const scrollToTop = () => {
  const el = listRef.value?.$el
  if (el) el.scrollTop = 0
}

/** 把当前章节滚动到列表中间 */
const scrollToCurrent = () => {
  const index = props.curIndex
  if (index < 0) return
  const el = listRef.value?.$el
  if (!el) return
  if (!el.clientHeight) return
  const rowHeight = 42
  const center = index * rowHeight - el.clientHeight / 2 + rowHeight / 2
  el.scrollTop = Math.max(0, center)
}

/** 「当前章」按钮：有搜索词时先清空再定位 */
const locateCurrent = () => {
  if (keyword.value) {
    keyword.value = ''
    nextTick(() => nextTick(scrollToCurrent))
    return
  }
  scrollToCurrent()
}

/** 抽屉打开后自动定位到当前章（只定位一次，之后可以自由滚动） */
const onOpened = () => {
  keyword.value = ''
  nextTick(() => setTimeout(scrollToCurrent, 60))
}

watch(tab, value => {
  if (value === '目录') nextTick(locateCurrent)
})

// 搜索：有关键词时回到顶部，清空后回到当前章
watch(keyword, k => {
  nextTick(() => (k.trim() ? scrollToTop() : scrollToCurrent()))
})
</script>

<style scoped>
.tabs { display:flex; flex-wrap:wrap; gap:2px; }
.tabs button { border:0; border-bottom:2px solid transparent; background:transparent; color:inherit; padding:6px; cursor:pointer; }
.tabs button[aria-pressed="true"] { border-color:currentColor; font-weight:600; }
.search-panel { display:flex; flex-direction:column; min-height:0; }
.reader-drawer-toc {
  max-width: 88vw;
}

.toc {
  --el-bg-color: var(--app-surface);
  --el-text-color-primary: var(--app-text);
  --el-text-color-regular: var(--app-text);
  --el-fill-color-blank: var(--app-surface);
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.toc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.16);
  font-size: 15px;
  font-weight: 600;
}

.close {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.6;
  padding: 0 4px;
}

.close:hover {
  opacity: 1;
}

.toc-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
}

.toc-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.empty {
  padding: 32px 16px;
  text-align: center;
  font-size: 13px;
  opacity: 0.55;
}
</style>
