<template>
  <div
    class="book-card"
    :class="[view, { selected, selecting }]"
    @click="$emit('click')"
  >
    <div class="cover">
      <img :src="cover" alt="" loading="lazy" @error.once="onCoverError" />
      <span v-if="isSearch" class="badge">未加入</span>
      <span v-else-if="percent > 0" class="progress">
        <i :style="{ width: percent + '%' }"></i>
      </span>
    </div>

    <div class="meta">
      <div class="name" :class="view === 'grid' ? 'ellipsis-2' : 'ellipsis'">
        {{ book.name }}
      </div>
      <div class="author ellipsis">{{ book.author || '佚名' }}</div>
      <template v-if="view === 'list'">
        <div class="extra ellipsis">
          <template v-if="isSearch">
            {{ (book as SeachBook).originName }}
            <template v-if="(book as SeachBook).latestChapterTitle">
              · {{ (book as SeachBook).latestChapterTitle }}
            </template>
          </template>
          <template v-else>
            已读：{{ (book as Book).durChapterTitle || '未开始' }}
          </template>
        </div>
        <div v-if="!isSearch" class="extra ellipsis">
          最新：{{ (book as Book).latestChapterTitle || '暂无' }}
        </div>
      </template>
      <div v-if="view === 'grid' && !isSearch && percent > 0" class="percent">
        {{ percent }}%
      </div>
    </div>

    <div
      v-if="selecting"
      class="check"
      :class="{ on: selected }"
      @click.stop="$emit('select')"
    >
      <span v-if="selected">✓</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import API from '@api'
import type { Book, SeachBook } from '@/book'
import { isLegadoUrl } from '@/utils/utils'

const props = withDefaults(
  defineProps<{
    book: Book | SeachBook
    isSearch?: boolean
    view?: 'grid' | 'list'
    selecting?: boolean
    selected?: boolean
  }>(),
  {
    isSearch: false,
    view: 'grid',
    selecting: false,
    selected: false,
  },
)

defineEmits<{ click: []; select: [] }>()

const cover = computed(() => {
  const url = props.book.coverUrl
  if (!url) return API.getProxyCoverUrl(props.book.bookUrl)
  return isLegadoUrl(url) ? API.getProxyCoverUrl(url) : url
})

const percent = computed(() => {
  if (props.isSearch) return 0
  const b = props.book as Book
  const total = b.totalChapterNum || 0
  if (total <= 0) return 0
  return Math.min(100, Math.round(((b.durChapterIndex + 1) / total) * 100))
})

const onCoverError = (evt: Event) => {
  const target = evt.target as HTMLImageElement
  const fallback = API.getProxyCoverUrl(props.book.bookUrl)
  if (target.src !== fallback) target.src = fallback
}
</script>

<style scoped>
.book-card {
  position: relative;
  cursor: pointer;
  user-select: none;
  border-radius: var(--app-radius-sm);
  transition: transform 0.15s ease, background 0.15s ease;
}

.book-card.grid {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.book-card.grid .cover {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--app-radius-sm);
  overflow: hidden;
  background: var(--app-surface-2);
  box-shadow: var(--app-shadow);
}

/* 旧 WebView 不支持 aspect-ratio 时的兜底 */
@supports not (aspect-ratio: 3 / 4) {
  .book-card.grid .cover {
    height: 0;
    padding-bottom: 133%;
  }
  .book-card.grid .cover img {
    position: absolute;
    inset: 0;
  }
}

.book-card.grid .cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.book-card.grid:hover .cover {
  transform: translateY(-2px);
  transition: transform 0.15s ease;
}

.book-card.grid .meta {
  margin-top: 6px;
  min-width: 0;
}

.book-card .name {
  font-size: 13px;
  line-height: 1.35;
  font-weight: 500;
  color: var(--app-text);
}

.book-card .author,
.book-card .extra {
  margin-top: 2px;
  font-size: 12px;
  color: var(--app-text-2);
}

.book-card .percent {
  margin-top: 2px;
  font-size: 11px;
  color: var(--app-accent);
}

.book-card .badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
  color: #fff;
  background: rgba(156, 107, 48, 0.88);
}

.book-card .progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(0, 0, 0, 0.18);
}

.book-card .progress i {
  display: block;
  height: 100%;
  background: var(--app-accent);
}

/* 列表模式 */
.book-card.list {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px;
  border-radius: var(--app-radius-sm);
}

.book-card.list:hover {
  background: var(--app-surface-2);
}

.book-card.list .cover {
  position: relative;
  width: 56px;
  height: 75px;
  flex: 0 0 auto;
  border-radius: 6px;
  overflow: hidden;
  background: var(--app-surface-2);
}

.book-card.list .cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.book-card.list .meta {
  flex: 1;
  min-width: 0;
}

.book-card.list .name {
  font-size: 14px;
}

.book-card.selected .cover {
  outline: 2px solid var(--app-accent);
  outline-offset: 2px;
}

.book-card .check {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1.5px solid var(--app-border-strong);
  background: var(--app-surface);
  color: #fff;
  font-size: 13px;
  line-height: 1;
}

.book-card .check.on {
  background: var(--app-accent);
  border-color: var(--app-accent);
}

.book-card.list .check {
  position: static;
  flex: 0 0 auto;
}
</style>
