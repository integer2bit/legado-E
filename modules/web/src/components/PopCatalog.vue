<template>
  <div class="cata-wrapper">
    <virtual-list
      class="cata-list"
      ref="virtualListRef"
      data-key="index"
      wrap-class="data-wrapper"
      item-class="cata"
      :data-sources="virtualListdata"
      :data-component="CatalogItem"
      :estimate-size="44"
      :extra-props="{ gotoChapter, currentChapterIndex }"
    />
  </div>
</template>

<script setup lang="ts">
import VirtualList from 'vue3-virtual-scroll-list'
import CatalogItem from './CatalogItem.vue'
import type { BookChapter } from '@/book'
import { useBookStore } from '@/store/bookStore'

const store = useBookStore()

const { catalog, popCataVisible, miniInterface } = storeToRefs(store)

const virtualListdata = computed(() => {
  const list = catalog.value
  if (miniInterface.value) return list

  // PC 端一个虚拟列表项里放两章
  const length = Math.ceil(list.length / 2)
  const result = new Array<{ index: number; catas: BookChapter[] }>(length)
  let i = 0
  while (i < length) {
    result[i] = { index: i, catas: list.slice(2 * i, 2 * i + 2) }
    i++
  }
  return result
})

const virtualListRef = ref<{ scrollToIndex: (index: number) => void }>()

const currentChapterIndex = computed({
  get: () => store.readingBook.chapterIndex,
  set: value => (store.readingBook.chapterIndex = value),
})

const virtualListIndex = computed(() => {
  const index = currentChapterIndex.value
  return miniInterface.value ? index : Math.floor(index / 2)
})

onUpdated(() => {
  if (!popCataVisible.value) return
  virtualListRef.value?.scrollToIndex(virtualListIndex.value)
})

const emit = defineEmits<{ getContent: [index: number] }>()

const gotoChapter = (chapter: BookChapter) => {
  const chapterIndex = catalog.value.indexOf(chapter)
  currentChapterIndex.value = chapterIndex
  store.setPopCataVisible(false)
  store.setContentLoading(true)
  store.saveBookProgress()
  emit('getContent', chapterIndex)
}
</script>

<style scoped>
.cata-wrapper {
  height: 100%;
  min-height: 0;
}

.cata-list {
  height: 100%;
  overflow: auto;
}

.cata-wrapper :deep(.data-wrapper) {
  padding: 0 16px;
}

.cata-wrapper :deep(.cata) {
  height: 44px;
  line-height: 44px;
  border-bottom: 1px solid var(--app-border);
  font-size: 14px;
  color: var(--app-text);
}
</style>
