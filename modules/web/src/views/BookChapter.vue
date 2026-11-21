<template>
  <div class="reader" :style="{ background: theme.body, color: theme.text }">
    <!-- 顶栏 -->
    <transition name="slide-down">
      <header v-if="barsVisible" class="topbar" :style="panelStyle" @click.stop>
        <button class="icon-btn" title="返回书籍" @click="toBook">
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <div class="titles">
          <div class="book-name ellipsis">{{ store.readingBook.name }}</div>
          <div class="chapter-name ellipsis">{{ currentChapter?.title }}</div>
        </div>
        <button class="text-btn" @click="toShelf">书架</button>
        <button class="text-btn" @click="toBook">详情</button>
      </header>
    </transition>

    <!-- 正文 -->
    <main
      class="content-wrap"
      :style="{ maxWidth: contentWidth }"
      @click="toggleBars"
    >
      <div v-if="!showContent" class="loading">
        <span class="spinner"></span>
        <span>正在加载…</span>
      </div>

      <template v-else>
        <div
          v-for="data in chapterData"
          :key="data.index"
          :chapterIndex="data.index"
          ref="chapter"
        >
          <ChapterContent
            ref="chapterRef"
            :chapterIndex="data.index"
            :contents="data.content"
            :title="data.title"
            :spacing="store.config.spacing"
            :fontSize="fontSize"
            :fontFamily="fontFamily"
            @readedLengthChange="onReadedLengthChange"
          />
        </div>

        <div ref="bottomSentinel" class="load-more">
          <span v-if="loadingChapter">正在加载下一章…</span>
          <span v-else-if="hasMore" @click="loadMore">加载下一章</span>
          <span v-else>已是最后一章</span>
        </div>
      </template>
    </main>

    <!-- 底栏 -->
    <transition name="slide-up">
      <footer v-if="barsVisible" class="bottombar" :style="panelStyle" @click.stop>
        <div class="progress-row">
          <button class="text-btn" :disabled="chapterIndex <= 0" @click="toPreChapter">
            上一章
          </button>
          <el-slider
            class="chapter-slider"
            :model-value="chapterIndex"
            :min="0"
            :max="Math.max(0, catalog.length - 1)"
            :show-tooltip="false"
            @update:model-value="onSliderChange"
          />
          <button
            class="text-btn"
            :disabled="chapterIndex >= catalog.length - 1"
            @click="toNextChapter"
          >
            下一章
          </button>
        </div>

        <div class="tool-row">
          <button class="tool" @click="openToc">
            <el-icon><List /></el-icon>
            <span>目录</span>
          </button>
          <button class="tool" @click="openSettings">
            <el-icon><Setting /></el-icon>
            <span>设置</span>
          </button>
          <button class="tool" @click="toggleNight">
            <el-icon><component :is="isNight ? Sunny : Moon" /></el-icon>
            <span>{{ isNight ? '日间' : '夜间' }}</span>
          </button>
          <button class="tool" @click="toTop">
            <el-icon><Top /></el-icon>
            <span>顶部</span>
          </button>
          <button class="tool" @click="toBottom">
            <el-icon><Bottom /></el-icon>
            <span>底部</span>
          </button>
        </div>

        <div class="progress-text">
          {{ progressPercent }}% · {{ chapterIndex + 1 }}/{{ catalog.length }}
        </div>
      </footer>
    </transition>

    <!-- 目录抽屉 -->
    <el-drawer
      v-model="tocVisible"
      class="reader-drawer reader-drawer-toc"
      direction="btt"
      size="70%"
      :with-header="false"
      :append-to-body="false"
      :style="drawerStyle"
    >
      <div class="drawer-head" :style="panelStyle">
        <span>目录</span>
        <span class="muted">共 {{ catalog.length }} 章</span>
      </div>
      <PopCatalog @getContent="onCatalogSelect" />
    </el-drawer>

    <!-- 阅读设置抽屉 -->
    <el-drawer
      v-model="settingsVisible"
      class="reader-drawer reader-drawer-settings"
      direction="btt"
      size="auto"
      :with-header="false"
      :append-to-body="false"
      :style="drawerStyle"
    >
      <div class="drawer-head" :style="panelStyle">
        <span>阅读设置</span>
      </div>
      <ReadSettings />
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { useThrottleFn } from '@vueuse/shared'
import {
  ArrowLeft,
  Bottom,
  List,
  Moon,
  Setting,
  Sunny,
  Top,
} from '@element-plus/icons-vue'
import API from '@api'
import settings from '@/config/themeConfig'
import { useBookStore } from '@/store/bookStore'
import { isNullOrBlank } from '@/utils/utils'

const store = useBookStore()
const router = useRouter()

const {
  catalog,
  popCataVisible,
  readSettingsVisible,
  showContent,
  bookProgress,
} = storeToRefs(store)

const chapterIndex = computed({
  get: () => store.readingBook.chapterIndex,
  set: value => (store.readingBook.chapterIndex = value),
})
const chapterPos = computed({
  get: () => store.readingBook.chapterPos,
  set: value => (store.readingBook.chapterPos = value),
})

const currentChapter = computed(() => catalog.value[chapterIndex.value])

// ---------- 主题 ----------

const themeIndex = computed(() => {
  const i = store.theme
  return i >= 0 && i < settings.themes.length ? i : 0
})
const theme = computed(() => settings.themes[themeIndex.value])
const isNight = computed(() => themeIndex.value === 6)

const panelStyle = computed(() => ({
  background: theme.value.popup,
  color: theme.value.text,
  borderColor: isNight.value ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)',
}))

/** 抽屉里复用全局变量，让阅读设置跟随阅读主题而不是界面主题 */
const drawerStyle = computed(() => ({
  ...panelStyle.value,
  '--app-text': theme.value.text,
  '--app-text-2': theme.value.text,
  '--app-text-3': theme.value.text,
  '--app-surface': theme.value.popup,
  '--app-surface-2': isNight.value ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)',
  '--app-border': isNight.value ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)',
  '--app-border-strong': isNight.value ? 'rgba(255,255,255,.24)' : 'rgba(0,0,0,.18)',
  '--app-accent': isNight.value ? '#d4a15c' : '#9c6b30',
  '--app-accent-soft': isNight.value ? 'rgba(212,161,92,.18)' : 'rgba(156,107,48,.12)',
}))

const toggleNight = () => {
  store.config.theme = isNight.value ? 0 : 6
}

// ---------- 布局 ----------

const barsVisible = ref(true)
const toggleBars = () => (barsVisible.value = !barsVisible.value)

const contentWidth = computed(() => {
  if (store.miniInterface) return '100%'
  const width = Math.min(store.config.readWidth, window.innerWidth - 96)
  return `${Math.max(480, width)}px`
})

const onResize = () => {
  store.setMiniInterface(window.innerWidth < 776)
}

// ---------- 字体 ----------

const fontFamily = computed(() => {
  if (store.config.font >= 0) return settings.fonts[store.config.font] ?? settings.fonts[0]
  return store.config.customFontName || 'inherit'
})
const fontSize = computed(() => `${store.config.fontSize}px`)

// ---------- 正文加载 ----------

interface ChapterBlock {
  index: number
  content: string[]
  title: string
}

const chapterData = ref<ChapterBlock[]>([])
const loadingChapter = ref(false)
const chapter = ref<HTMLElement[]>()
const chapterRef = ref<{ scrollToReadedLength: (pos: number) => void }[]>()
const bottomSentinel = ref<HTMLElement>()

const hasMore = computed(() => {
  const last = chapterData.value.slice(-1)[0]
  if (!last) return false
  return catalog.value.length - 1 > last.index
})

const progressPercent = computed(() => {
  if (catalog.value.length === 0) return 0
  return Math.round(((chapterIndex.value + 1) / catalog.value.length) * 100)
})

const getContent = async (
  index: number,
  reloadChapter = true,
  pos = 0,
) => {
  const target = catalog.value[index]
  if (!target) return

  if (reloadChapter) {
    store.setShowContent(false)
    window.scrollTo({ top: 0 })
    saveReadingBookProgressToBrowser(index, pos)
    chapterData.value = []
  }

  loadingChapter.value = true
  try {
    const res = await API.getBookContent(store.readingBook.bookUrl as string, target.index)
    if (res.data.isSuccess) {
      chapterData.value.push({
        index,
        content: String(res.data.data).split(/\n+/),
        title: target.title,
      })
      if (reloadChapter) toChapterPos(pos)
    } else {
      ElMessage.error(res.data.errorMsg)
      chapterData.value.push({
        index,
        content: [res.data.errorMsg || '获取章节内容失败'],
        title: target.title,
      })
    }
  } catch {
    chapterData.value.push({
      index,
      content: ['获取章节内容失败！'],
      title: target.title,
    })
  } finally {
    loadingChapter.value = false
    store.setContentLoading(true)
    store.setShowContent(true)
  }
}

const toChapterPos = (pos: number) => {
  nextTick(() => {
    if (chapterRef.value?.length === 1) {
      chapterRef.value[0].scrollToReadedLength(pos)
    }
  })
}

// 无限滚动
const loadMore = () => {
  const last = chapterData.value.slice(-1)[0]
  if (!last) return
  if (catalog.value.length - 1 > last.index) {
    getContent(last.index + 1, false)
    store.saveBookProgress()
  }
}

let scrollObserver: IntersectionObserver | null = null
const setupObserver = () => {
  scrollObserver?.disconnect()
  scrollObserver = new IntersectionObserver(
    entries => {
      if (loadingChapter.value) return
      if (entries.some(e => e.isIntersecting) && store.config.infiniteLoading) {
        loadMore()
      }
    },
    { rootMargin: '0px 0px 300px 0px' },
  )
  if (bottomSentinel.value) scrollObserver.observe(bottomSentinel.value)
}

watch(
  () => store.config.infiniteLoading,
  () => setupObserver(),
)

// ---------- 进度 ----------

const saveReadingBookProgressToBrowser = (index: number, pos: number) => {
  chapterIndex.value = index
  chapterPos.value = pos
}

const saveBookProgressThrottle = useThrottleFn(
  () => store.saveBookProgress(),
  60000,
)

const onReadedLengthChange = (index: number, pos: number) => {
  saveReadingBookProgressToBrowser(index, pos)
  saveBookProgressThrottle()
}

const onVisibilityChange = () => {
  if (document.visibilityState === 'hidden' && bookProgress.value) {
    store.saveBookProgress()
  }
}

const onSliderChange = (value: number | number[]) => {
  const index = Array.isArray(value) ? value[0] : value
  if (index === chapterIndex.value) return
  getContent(index)
  store.saveBookProgress()
}

// ---------- 章节切换 ----------

const toNextChapter = () => {
  const index = chapterIndex.value + 1
  if (catalog.value[index]) {
    getContent(index)
    store.saveBookProgress()
  } else {
    ElMessage.warning('本章是最后一章')
  }
}

const toPreChapter = () => {
  const index = chapterIndex.value - 1
  if (catalog.value[index]) {
    getContent(index)
    store.saveBookProgress()
  } else {
    ElMessage.warning('本章是第一章')
  }
}

// ---------- 目录 / 设置 ----------

const tocVisible = computed({
  get: () => popCataVisible.value,
  set: value => store.setPopCataVisible(value),
})

const settingsVisible = computed({
  get: () => readSettingsVisible.value,
  set: value => store.setReadSettingsVisible(value),
})

const openToc = () => {
  settingsVisible.value = false
  tocVisible.value = true
}

const openSettings = () => {
  tocVisible.value = false
  settingsVisible.value = true
}

const onCatalogSelect = (index: number) => {
  tocVisible.value = false
  getContent(index)
}

// ---------- 导航 ----------

const toShelf = () => router.push('/')

const toBook = () => {
  router.push({ path: '/book', query: { url: store.readingBook.bookUrl } })
}

const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

const toBottom = () =>
  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })

// ---------- 键盘 ----------

let canJump = true
const handleKeyPress = (event: KeyboardEvent) => {
  if (!canJump) return
  switch (event.key) {
    case 'ArrowLeft':
      event.preventDefault()
      toPreChapter()
      break
    case 'ArrowRight':
      event.preventDefault()
      toNextChapter()
      break
    case 'ArrowUp':
      event.preventDefault()
      window.scrollBy({ top: -window.innerHeight + 100, behavior: 'smooth' })
      break
    case 'ArrowDown':
      event.preventDefault()
      window.scrollBy({ top: window.innerHeight - 100, behavior: 'smooth' })
      break
  }
}

const ignoreKeyPress = (event: KeyboardEvent) => {
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    event.stopPropagation()
  }
}

// ---------- 生命周期 ----------

onMounted(async () => {
  await store.loadWebConfig()

  const bookUrl = sessionStorage.getItem('bookUrl')
  const name = sessionStorage.getItem('bookName')
  const author = sessionStorage.getItem('bookAuthor')
  const index = Number(sessionStorage.getItem('chapterIndex') || 0)
  const pos = Number(sessionStorage.getItem('chapterPos') || 0)
  const isSeachBook = sessionStorage.getItem('isSeachBook') === 'true'

  if (isNullOrBlank(bookUrl) || isNullOrBlank(name) || author === null) {
    ElMessage.warning('书籍信息为空，即将返回书架')
    setTimeout(() => router.replace('/'), 500)
    return
  }

  const book = {
    bookUrl: bookUrl as string,
    name: name as string,
    author,
    chapterIndex: index,
    chapterPos: pos,
    isSeachBook,
  }

  onResize()
  window.addEventListener('resize', onResize)

  try {
    const chapters = await store.loadWebCatalog(book)
    store.setReadingBook(book)
    await getContent(index, true, pos)
    window.addEventListener('keyup', handleKeyPress)
    window.addEventListener('keydown', ignoreKeyPress)
    document.addEventListener('visibilitychange', onVisibilityChange)
    setupObserver()
    document.title = `${name} | ${chapters[index]?.title ?? ''}`
  } catch {
    ElMessage.error('获取目录失败')
  }
})

onUnmounted(() => {
  window.removeEventListener('keyup', handleKeyPress)
  window.removeEventListener('keydown', ignoreKeyPress)
  window.removeEventListener('resize', onResize)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  readSettingsVisible.value = false
  popCataVisible.value = false
  scrollObserver?.disconnect()
  scrollObserver = null
})

// 阅读的是搜索出来的书、且没有加入书架时，离开前询问
const addToBookShelfConfirm = async () => {
  const book = store.readingBook
  if (book.isSeachBook !== true) return
  try {
    await ElMessageBox.confirm(`是否将《${book.name}》放入书架？`, '放入书架', {
      confirmButtonText: '放入书架',
      cancelButtonText: '不放入',
      type: 'info',
      closeOnHashChange: false,
    })
    book.isSeachBook = false
  } catch {
    await API.deleteBook(book)
  } finally {
    sessionStorage.removeItem('isSeachBook')
  }
}

onBeforeRouteLeave(async () => {
  window.removeEventListener('keyup', handleKeyPress)
  await addToBookShelfConfirm()
})

// 文档标题
watchEffect(() => {
  const title = catalog.value[chapterIndex.value]?.title
  if (!title) return
  const book = store.readingBook.name
  document.title = book ? `${book} | ${title}` : title
})
</script>

<style scoped>
.reader {
  min-height: 100vh;
  padding-bottom: 96px;
  transition: background 0.2s ease;
}

/* ---------- 顶栏 / 底栏 ---------- */

.topbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 56px;
  padding: 0 12px;
  padding-top: env(safe-area-inset-top);
  border-bottom: 1px solid transparent;
  backdrop-filter: blur(8px);
}

.icon-btn,
.text-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 13px;
  padding: 6px 8px;
  border-radius: 8px;
  opacity: 0.85;
}

.icon-btn:hover,
.text-btn:hover {
  background: rgba(128, 128, 128, 0.14);
  opacity: 1;
}

.text-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.titles {
  flex: 1;
  min-width: 0;
  text-align: center;
  line-height: 1.25;
}

.book-name {
  font-size: 14px;
  font-weight: 600;
}

.chapter-name {
  font-size: 12px;
  opacity: 0.7;
}

.bottombar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 30;
  padding: 8px 16px calc(8px + env(safe-area-inset-bottom));
  border-top: 1px solid transparent;
  backdrop-filter: blur(8px);
}

.progress-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chapter-slider {
  flex: 1;
}

.progress-row :deep(.el-slider__runway) {
  margin: 0;
}

.tool-row {
  display: flex;
  justify-content: space-around;
  margin-top: 4px;
}

.tool {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 11px;
  cursor: pointer;
  padding: 4px 10px;
  border-radius: 8px;
  opacity: 0.85;
}

.tool:hover {
  background: rgba(128, 128, 128, 0.14);
  opacity: 1;
}

.progress-text {
  margin-top: 2px;
  text-align: center;
  font-size: 11px;
  opacity: 0.55;
}

/* ---------- 正文 ---------- */

.content-wrap {
  margin: 0 auto;
  padding: 72px 24px 24px;
  min-height: 100vh;
  cursor: pointer;
}

.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 120px 0;
  font-size: 13px;
  opacity: 0.6;
}

.spinner {
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.load-more {
  padding: 32px 0 48px;
  text-align: center;
  font-size: 12px;
  opacity: 0.5;
}

.load-more span[role],
.load-more span {
  cursor: pointer;
}

/* ---------- 抽屉 ---------- */

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  font-size: 14px;
  font-weight: 600;
  border-bottom: 1px solid rgba(128, 128, 128, 0.16);
}

.reader-drawer-toc :deep(.el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
}

.reader-drawer-settings :deep(.el-drawer__body) {
  padding: 0;
  max-height: 76vh;
  overflow: auto;
}

/* ---------- 动画 ---------- */

.slide-down-enter-active,
.slide-down-leave-active,
.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.slide-down-enter-from,
.slide-down-leave-to {
  transform: translateY(-100%);
  opacity: 0;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0;
}

@media (max-width: 767px) {
  .content-wrap {
    padding: 64px 20px 24px;
  }

  .text-btn {
    font-size: 12px;
    padding: 6px;
  }
}
</style>

<style>
/* 抽屉被 teleport 到 body 时也要保持阅读主题 */
.reader-drawer {
  background: var(--app-surface);
  color: var(--app-text);
}

.reader-drawer .el-drawer__body {
  padding: 0;
}
</style>
