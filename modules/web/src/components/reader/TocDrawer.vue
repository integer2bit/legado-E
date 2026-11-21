<template>
  <el-drawer
    v-model="visible"
    class="reader-drawer reader-drawer-toc"
    direction="ltr"
    size="360px"
    :with-header="false"
    :append-to-body="false"
  >
    <div class="toc">
      <div class="toc-head">
        <span>目录（{{ chapters.length }}）</span>
        <button class="close" title="关闭" @click="visible = false">×</button>
      </div>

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
        <el-button size="small" :disabled="curIndex < 0" @click="scrollToCurrent">
          当前章
        </el-button>
      </div>

      <div v-if="filtered.length === 0" class="empty">没有匹配的章节</div>

      <virtual-list
        v-else
        ref="listRef"
        class="toc-list"
        :data-key="(chapter: BookChapter) => chapter.index"
        :data-sources="filtered"
        :data-component="TocItem"
        :estimate-size="42"
        :extra-props="{ curIndex, goto }"
      />
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Search } from '@element-plus/icons-vue'
import VirtualList from 'vue3-virtual-scroll-list'
import TocItem from '@/components/reader/TocItem.vue'
import type { BookChapter } from '@/book'

const props = defineProps<{
  show: boolean
  chapters: BookChapter[]
  curIndex: number
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  go: [index: number]
}>()

const visible = computed({
  get: () => props.show,
  set: v => emit('update:show', v),
})

const keyword = ref('')
const listRef = ref<{ $el?: HTMLElement }>()

const filtered = computed(() => {
  const k = keyword.value.trim()
  if (!k) return props.chapters
  return props.chapters.filter(c => c.title.includes(k))
})

const goto = (index: number) => {
  visible.value = false
  emit('go', index)
}

const scrollToTop = () => {
  const el = listRef.value?.$el
  if (el) el.scrollTop = 0
}

/** 把当前章节滚动到列表中间 */
const scrollToCurrent = () => {
  if (keyword.value) {
    keyword.value = ''
    nextTick(() => nextTick(scrollToCurrent))
    return
  }
  const index = props.chapters.findIndex(c => c.index === props.curIndex)
  if (index < 0) return
  const el = listRef.value?.$el
  if (!el) return
  const rowHeight = 42
  const center = index * rowHeight - el.clientHeight / 2 + rowHeight / 2
  el.scrollTop = Math.max(0, center)
}

// 打开时从目录开头显示（不自动跳到当前章）；清空搜索后回到开头
watch(visible, v => {
  if (!v) return
  keyword.value = ''
  nextTick(scrollToTop)
})

watch(keyword, () => nextTick(scrollToTop))
</script>

<style scoped>
.reader-drawer-toc {
  max-width: 88vw;
}

.toc {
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
