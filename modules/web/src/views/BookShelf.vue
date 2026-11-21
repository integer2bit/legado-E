<template>
  <div class="shelf page">
    <header class="page-header">
      <h2>
        书架
        <span class="count">{{ store.shelf.length }}</span>
      </h2>

      <div class="actions">
        <el-input
          v-model="keyword"
          class="search"
          placeholder="搜索书架，回车在线搜索"
          clearable
          @keyup.enter="onSearch"
          @clear="onClear"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>

        <el-button
          :icon="Refresh"
          :loading="refreshing"
          :disabled="searchMode || store.shelf.length === 0"
          @click="refreshAll"
        >
          {{ refreshing ? `${refreshDone}/${refreshTotal}` : '刷新' }}
        </el-button>

        <el-button :icon="Upload" @click="openUpload">传书</el-button>

        <div class="view-switch">
          <button :class="{ on: view === 'grid' }" title="网格" @click="setView('grid')">
            <el-icon><Grid /></el-icon>
          </button>
          <button :class="{ on: view === 'list' }" title="列表" @click="setView('list')">
            <el-icon><List /></el-icon>
          </button>
        </div>

        <el-dropdown trigger="click" @command="setSort">
          <el-button :icon="Sort">{{ sortLabel }}</el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item
                v-for="option in sortOptions"
                :key="option.value"
                :command="option.value"
                :class="{ 'is-active': sort === option.value }"
              >
                {{ option.label }}
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>

        <el-button :type="selecting ? 'primary' : 'default'" @click="toggleSelecting">
          {{ selecting ? '完成' : '管理' }}
        </el-button>
      </div>
    </header>

    <div
      v-if="!searchMode && availableGroups.length > 0"
      class="group-tabs"
    >
      <button
        class="group-tab"
        :class="{ on: activeGroup === -1 }"
        @click="activeGroup = -1"
      >
        全部
      </button>
      <button
        v-for="group in availableGroups"
        :key="group.groupId"
        class="group-tab"
        :class="{ on: activeGroup === group.groupId }"
        @click="activeGroup = group.groupId"
      >
        {{ group.groupName }}
      </button>
    </div>

    <div v-if="searchMode" class="search-tip">
      <span>
        在线搜索「{{ lastKeyword }}」
        <i v-if="searching" class="loading-dot"></i>
        <template v-else>· {{ store.searchBooks.length }} 本</template>
      </span>
      <el-button link type="primary" @click="onClear">返回书架</el-button>
    </div>

    <section
      v-if="!searchMode && !selecting && recentBook"
      class="continue card"
      @click="continueReading"
    >
      <div class="continue-cover">
        <img :src="recentCover" alt="" @error.once="onRecentCoverError" />
      </div>
      <div class="continue-info">
        <div class="continue-label">继续阅读</div>
        <div class="continue-name ellipsis">{{ recentBook.name }}</div>
        <div class="continue-sub ellipsis">
          {{ recentChapterTitle || '上次读到' }}
          <template v-if="recentPercent > 0"> · {{ recentPercent }}%</template>
        </div>
      </div>
      <el-icon class="continue-arrow"><ArrowRight /></el-icon>
    </section>

    <div v-if="loading" class="shelf-grid grid">
      <div v-for="i in 12" :key="i" class="skeleton-card">
        <div class="skeleton-cover"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line short"></div>
      </div>
    </div>

    <div v-else-if="shown.length === 0" class="empty">
      <el-empty
        :description="
          searchMode ? (searching ? '正在搜索…' : '没有搜索到书籍') : '书架还是空的'
        "
      >
        <el-button v-if="!searchMode" type="primary" @click="openUpload">
          上传本地书籍
        </el-button>
        <el-button v-else @click="onClear">返回书架</el-button>
      </el-empty>
    </div>

    <div v-else class="shelf-grid" :class="view">
      <BookCard
        v-for="book in shown"
        :key="book.bookUrl"
        :book="book"
        :is-search="searchMode"
        :view="view"
        :selecting="selecting"
        :selected="selected.has(book.bookUrl)"
        @click="onBookClick(book)"
        @select="toggleSelect(book)"
      />
    </div>

    <div v-if="selecting" class="batch-bar">
      <span>已选 {{ selected.size }} 本</span>
      <div class="batch-actions">
        <el-button size="small" @click="selectAll">全选</el-button>
        <el-button
          size="small"
          type="danger"
          :disabled="selected.size === 0"
          @click="deleteSelected"
        >
          删除
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowRight,
  Grid,
  List,
  Refresh,
  Search,
  Sort,
  Upload,
} from '@element-plus/icons-vue'
import API, { legado_http_entry_point } from '@api'
import type { Book, BookGroup, SeachBook } from '@/book'
import BookCard from '@/components/BookCard.vue'
import { useBookStore } from '@/store/bookStore'
import { openBook, readRecent } from '@/utils/openBook'

type SortMode = 'read' | 'update' | 'name' | 'manual'
type ViewMode = 'grid' | 'list'

const SORT_KEY = 'legado_shelf_sort'
const VIEW_KEY = 'legado_shelf_view'

const router = useRouter()
const store = useBookStore()

const loading = ref(true)
const groups = ref<BookGroup[]>([])
const activeGroup = ref(-1)
const keyword = ref('')
const lastKeyword = ref('')
const searchMode = ref(false)
const searching = ref(false)

const sort = ref<SortMode>(
  (localStorage.getItem(SORT_KEY) as SortMode) || 'read',
)
const view = ref<ViewMode>(
  (localStorage.getItem(VIEW_KEY) as ViewMode) || 'grid',
)

const sortOptions: { label: string; value: SortMode }[] = [
  { label: '最近阅读', value: 'read' },
  { label: '最近更新', value: 'update' },
  { label: '书名', value: 'name' },
  { label: '手动排序', value: 'manual' },
]

const sortLabel = computed(
  () => sortOptions.find(o => o.value === sort.value)?.label ?? '排序',
)

const collator = new Intl.Collator('zh-Hans-CN')

function sortBooks(list: Book[]) {
  const arr = [...list]
  switch (sort.value) {
    case 'update':
      return arr.sort(
        (a, b) => (b.latestChapterTime || 0) - (a.latestChapterTime || 0),
      )
    case 'name':
      return arr.sort((a, b) => collator.compare(a.name, b.name))
    case 'manual':
      return arr.sort(
        (a, b) => a.order - b.order || b.durChapterTime - a.durChapterTime,
      )
    default:
      return arr.sort((a, b) => (b.durChapterTime || 0) - (a.durChapterTime || 0))
  }
}

const shown = computed<Array<Book | SeachBook>>(() => {
  if (searchMode.value) return store.searchBooks
  const k = keyword.value.trim()
  let list = store.shelf
  if (k) {
    list = list.filter(
      b => b.name.includes(k) || (b.author ?? '').includes(k),
    )
  }
  if (activeGroup.value >= 0) {
    list = list.filter(b => (Number(b.group) & activeGroup.value) > 0)
  }
  return sortBooks(list)
})

/** 只显示书架里确实有书的可见分组 */
const availableGroups = computed(() =>
  groups.value.filter(
    group =>
      group.groupName &&
      group.show !== false &&
      store.shelf.some(b => (Number(b.group) & group.groupId) > 0),
  ),
)

/**
 * 分组接口是后加的，旧版本 App 没有：用 fetch 静默失败，避免 axios 拦截器弹错误提示
 */
const loadGroups = async () => {
  try {
    const url = new URL('getBookGroups', legado_http_entry_point).toString()
    const res = await fetch(url)
    if (!res.ok) return
    const data = await res.json()
    if (data?.isSuccess) groups.value = data.data ?? []
  } catch {
    /* 忽略：旧版本没有分组接口 */
  }
}

const setView = (v: ViewMode) => {
  view.value = v
  try {
    localStorage.setItem(VIEW_KEY, v)
  } catch {
    /* ignore */
  }
}

const setSort = (v: SortMode) => {
  sort.value = v
  try {
    localStorage.setItem(SORT_KEY, v)
  } catch {
    /* ignore */
  }
}

// ---------- 继续阅读 ----------

const recent = readRecent()

const recentBook = computed(() => {
  if (!recent) return null
  return store.shelf.find(b => b.bookUrl === recent.bookUrl) ?? null
})

const recentChapterTitle = computed(
  () => recentBook.value?.durChapterTitle || '',
)

const recentPercent = computed(() => {
  const b = recentBook.value
  if (!b || !b.totalChapterNum) return 0
  return Math.min(
    100,
    Math.round(((b.durChapterIndex + 1) / b.totalChapterNum) * 100),
  )
})

const recentCover = computed(() => {
  const b = recentBook.value
  if (!b) return ''
  const url = b.coverUrl
  return url ? API.getProxyCoverUrl(url) : API.getProxyCoverUrl(b.bookUrl)
})

const onRecentCoverError = (evt: Event) => {
  const target = evt.target as HTMLImageElement
  const fallback = API.getProxyCoverUrl(recentBook.value?.bookUrl ?? '')
  if (target.src !== fallback) target.src = fallback
}

const continueReading = () => {
  const b = recentBook.value
  if (!b) return
  openBook(b, b.durChapterIndex || 0, b.durChapterPos || 0)
}

// ---------- 搜索 ----------

let searchTimer: number | undefined

const onSearch = () => {
  const key = keyword.value.trim()
  if (!key) return onClear()
  lastKeyword.value = key
  searchMode.value = true
  searching.value = true
  store.clearSearchBooks()
  window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    if (searching.value) {
      searching.value = false
      ElMessage.warning('搜索超时，请检查书源或网络')
    }
  }, 30000)
  API.search(
    key,
    books => {
      try {
        store.setSearchBooks(books)
      } catch {
        ElMessage.error('后端数据错误')
      }
    },
    () => {
      searching.value = false
      window.clearTimeout(searchTimer)
      if (store.searchBooks.length === 0) ElMessage.info('搜索结果为空')
    },
  )
}

const onClear = () => {
  window.clearTimeout(searchTimer)
  searchMode.value = false
  searching.value = false
  keyword.value = ''
  lastKeyword.value = ''
  store.clearSearchBooks()
}

// ---------- 选择与删除 ----------

const selecting = ref(false)
const selected = ref<Set<string>>(new Set())

const toggleSelecting = () => {
  selecting.value = !selecting.value
  selected.value = new Set()
}

const toggleSelect = (book: Book | SeachBook) => {
  const next = new Set(selected.value)
  if (next.has(book.bookUrl)) next.delete(book.bookUrl)
  else next.add(book.bookUrl)
  selected.value = next
}

const selectAll = () => {
  if (selected.value.size === shown.value.length) {
    selected.value = new Set()
  } else {
    selected.value = new Set(shown.value.map(b => b.bookUrl))
  }
}

const deleteSelected = async () => {
  const books = shown.value.filter(b => selected.value.has(b.bookUrl))
  if (books.length === 0) return
  try {
    await ElMessageBox.confirm(
      `确定从书架删除选中的 ${books.length} 本书吗？`,
      '删除书籍',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  for (const book of books) {
    await API.deleteBook(book).catch(() => undefined)
  }
  const urls = new Set(books.map(b => b.bookUrl))
  store.shelf = store.shelf.filter(b => !urls.has(b.bookUrl))
  selected.value = new Set()
  selecting.value = false
  ElMessage.success('已删除')
}

// ---------- 刷新目录 ----------

const refreshing = ref(false)
const refreshDone = ref(0)
const refreshTotal = ref(0)

async function runPool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<unknown>,
) {
  let cursor = 0
  const workers = Array.from(
    { length: Math.max(1, Math.min(limit, items.length)) },
    async () => {
      while (cursor < items.length) {
        const item = items[cursor++]
        await fn(item).catch(() => undefined)
      }
    },
  )
  await Promise.all(workers)
}

const refreshAll = async () => {
  if (refreshing.value || store.shelf.length === 0) return
  refreshing.value = true
  refreshDone.value = 0
  refreshTotal.value = store.shelf.length
  await runPool(store.shelf, 3, async book => {
    await API.refreshToc(book.bookUrl)
    refreshDone.value++
  })
  refreshing.value = false
  await store.reloadBookShelf()
  ElMessage.success('目录已刷新')
}

// ---------- 打开书籍 ----------

const isSearchBook = (book: Book | SeachBook): book is SeachBook =>
  'respondTime' in book

const onBookClick = async (book: Book | SeachBook) => {
  if (selecting.value) return toggleSelect(book)
  if (isSearchBook(book)) {
    const resp = await API.saveBook(book)
    if (!resp.data.isSuccess) {
      ElMessage.error(resp.data.errorMsg || '加入书架失败')
      return
    }
    await store.reloadBookShelf()
    onClear()
  }
  router.push({ path: '/book', query: { url: book.bookUrl } })
}

const openUpload = () => {
  window.open(new URL('uploadBook/index.html', location.origin + '/').href, '_blank')
}

// ---------- 初始化 ----------

onMounted(async () => {
  try {
    await store.loadWebConfig()
    await Promise.all([store.loadBookShelf(), loadGroups()])
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.shelf {
  padding-bottom: 96px;
}

.group-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.group-tab {
  flex: 0 0 auto;
  padding: 5px 14px;
  border-radius: 999px;
  border: 1px solid var(--app-border);
  background: var(--app-surface);
  color: var(--app-text-2);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.group-tab.on {
  border-color: var(--app-accent);
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.count {
  margin-left: 6px;
  font-size: 13px;
  font-weight: 400;
  color: var(--app-text-3);
}

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.actions .search {
  width: 240px;
}

.view-switch {
  display: flex;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  overflow: hidden;
  background: var(--app-surface);
}

.view-switch button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 30px;
  border: 0;
  background: transparent;
  color: var(--app-text-2);
  cursor: pointer;
}

.view-switch button.on {
  background: var(--app-accent-soft);
  color: var(--app-accent);
}

.search-tip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-size: 13px;
}

.loading-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 6px;
  border-radius: 50%;
  background: currentColor;
  animation: blink 0.9s infinite alternate;
}

@keyframes blink {
  from {
    opacity: 0.2;
  }
  to {
    opacity: 1;
  }
}

/* 继续阅读 */
.continue {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  margin-bottom: 16px;
  cursor: pointer;
}

.continue-cover {
  width: 44px;
  height: 59px;
  flex: 0 0 auto;
  border-radius: 6px;
  overflow: hidden;
  background: var(--app-surface-2);
}

.continue-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.continue-info {
  flex: 1;
  min-width: 0;
}

.continue-label {
  font-size: 11px;
  color: var(--app-accent);
}

.continue-name {
  margin-top: 2px;
  font-size: 15px;
  font-weight: 600;
}

.continue-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--app-text-2);
}

.continue-arrow {
  color: var(--app-text-3);
}

/* 书架网格 */
.shelf-grid.grid {
  display: grid;
  gap: 16px 12px;
  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));
}

.shelf-grid.list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 720px;
}

.empty {
  padding: 48px 0;
}

/* 骨架屏 */
.skeleton-card {
  min-width: 0;
}

.skeleton-cover {
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-2);
  animation: pulse 1.2s infinite alternate;
}

.skeleton-line {
  height: 10px;
  margin-top: 8px;
  border-radius: 4px;
  background: var(--app-surface-2);
  animation: pulse 1.2s infinite alternate;
}

.skeleton-line.short {
  width: 60%;
}

@keyframes pulse {
  from {
    opacity: 0.5;
  }
  to {
    opacity: 1;
  }
}

/* 批量操作条 */
.batch-bar {
  position: fixed;
  left: 50%;
  bottom: 16px;
  z-index: 30;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  border-radius: 999px;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  box-shadow: var(--app-shadow-lg);
  font-size: 13px;
}

.batch-actions {
  display: flex;
  gap: 8px;
}

@media (max-width: 767px) {
  .shelf {
    padding-bottom: 120px;
  }

  .actions .search {
    width: 100%;
    order: -1;
  }

  .shelf-grid.grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px 8px;
  }

  .batch-bar {
    bottom: calc(68px + env(safe-area-inset-bottom));
  }
}
</style>
