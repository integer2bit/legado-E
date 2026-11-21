<template>
  <div
    class="reader"
    :style="cssVars"
    :class="[`mode-${mode}`, { 'menu-open': menuVisible }]"
    @click.self="isPaged && onTap($event)"
    @wheel.self.passive="onWheel"
    @touchstart.self.passive="onTouchStart"
    @touchend.self.passive="onTouchEnd"
  >
    <!-- 上下滚动 -->
    <div
      v-if="mode === 'scroll' && !loadingInit"
      ref="scroller"
      class="scroller"
      @scroll.passive="onScroll"
      @touchstart.passive="onScrollerTouchStart"
      @touchend.passive="onScrollerTouchEnd"
      @touchcancel.passive="onScrollerTouchEnd"
      @click="onTap"
    >
      <div class="paper">
        <article
          v-for="seg in segments"
          :key="seg.index"
          :ref="el => setSegRef(seg.index, el)"
          class="chapter"
        >
          <ChapterBody
            :seg="seg"
            :img-src="imgSrc"
            scroll-mode
            @img-load="onImgLoad"
            @reload="reloadChapter(seg.index)"
          />
        </article>
        <div class="chapter-end">
          <span v-if="loadingMore">正在加载下一章…</span>
          <span v-else-if="curIndex >= catalog.length - 1">— 全书完 —</span>
        </div>
      </div>
    </div>

    <!-- 翻页 -->
    <div
      v-if="isPaged && !loadingInit"
      ref="pager"
      class="pager"
      :class="{ vertical: isVertical, double: isDouble }"
      @click="onTap"
      @wheel.passive="onWheel"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <div v-if="pageLoading" class="center"><span class="spinner"></span></div>
      <div v-show="!pageLoading" ref="pageClip" class="page-clip" :style="clipStyle">
        <div ref="columns" class="columns" :style="columnStyle">
          <ChapterBody
            v-if="pageSeg"
            :seg="pageSeg"
            :img-src="imgSrc"
            @img-load="onImgLoad"
            @reload="pageSeg && reloadChapter(pageSeg.index)"
          />
        </div>
      </div>
      <div class="page-foot">
        <span class="ellipsis">{{ curTitle }}</span>
        <span>{{ page + 1 }} / {{ pageCount }}</span>
      </div>
    </div>

    <div v-if="loadingInit" class="center init"><span class="spinner"></span></div>

    <!-- 顶栏 -->
    <transition name="slide-down">
      <header v-if="menuVisible" class="topbar" @click.stop>
        <button class="icon-btn" title="返回书籍" @click="toBook">
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <div class="titles">
          <div class="book-name ellipsis">{{ readingBook.name }}</div>
          <div class="chapter-name ellipsis">{{ curTitle }}</div>
        </div>
        <button class="icon-btn" :title="isFullscreen ? '退出全屏' : '全屏'" @click="toggleFullscreen">
          <el-icon><component :is="isFullscreen ? Close : FullScreen" /></el-icon>
        </button>
        <button class="text-btn" @click="toBook">详情</button>
      </header>
    </transition>

    <!-- 底栏 -->
    <transition name="slide-up">
      <footer v-if="menuVisible" class="bottombar" @click.stop>
        <div class="progress-row">
          <button class="text-btn" :disabled="curIndex <= 0" @click="prevChapter">
            上一章
          </button>
          <el-slider
            class="chapter-slider"
            :model-value="curIndex"
            :min="0"
            :max="Math.max(0, catalog.length - 1)"
            :show-tooltip="false"
            @update:model-value="onSliderChange"
          />
          <button
            class="text-btn"
            :disabled="curIndex >= catalog.length - 1"
            @click="nextChapter"
          >
            下一章
          </button>
        </div>

        <div class="tool-row">
          <button class="tool" @click="openToc">
            <el-icon><List /></el-icon>
            <span>目录</span>
          </button>
          <button class="tool" @click="showSettings = true">
            <el-icon><Setting /></el-icon>
            <span>设置</span>
          </button>
          <button class="tool" @click="toggleAutoRead">
            <el-icon><component :is="autoRead.running.value ? VideoPause : VideoPlay" /></el-icon>
            <span>{{ autoRead.running.value ? '停止' : '自动' }}</span>
          </button>
          <button class="tool" @click="toggleFullscreen">
            <el-icon><FullScreen /></el-icon>
            <span>全屏</span>
          </button>
          <button class="tool" @click="toggleNight">
            <el-icon><component :is="isNight ? Sunny : Moon" /></el-icon>
            <span>{{ isNight ? '日间' : '夜间' }}</span>
          </button>
        </div>

        <div class="progress-text">
          {{ progressPercent }}% · 第 {{ curIndex + 1 }}/{{ catalog.length }} 章
          <template v-if="isPaged"> · 第 {{ page + 1 }}/{{ pageCount }} 页</template>
        </div>
      </footer>
    </transition>

    <!-- 桌面端侧边翻章 -->
    <div v-if="mode === 'scroll'" class="side-nav">
      <button title="上一章 [" @click="prevChapter">
        <el-icon><ArrowUp /></el-icon>
      </button>
      <button title="下一章 ]" @click="nextChapter">
        <el-icon><ArrowDown /></el-icon>
      </button>
    </div>

    <AutoReadBar
      v-if="autoRead.running.value && !menuVisible"
      :paused="autoPaused"
      :label="autoLabel"
      :progress="autoProgress"
      @toggle-pause="autoPaused = !autoPaused"
      @slower="autoFaster(false)"
      @faster="autoFaster(true)"
      @stop="stopAutoRead"
    />

    <!-- 目录抽屉 -->
    <el-drawer
      v-model="showToc"
      class="reader-drawer reader-drawer-toc"
      direction="btt"
      size="70%"
      :with-header="false"
      :append-to-body="false"
      :style="drawerStyle"
    >
      <div class="drawer-head">
        <span>目录</span>
        <span class="muted">共 {{ catalog.length }} 章</span>
      </div>
      <PopCatalog @getContent="onCatalogSelect" />
    </el-drawer>

    <ReaderSettings
      v-model:show="showSettings"
      :style="drawerStyle"
      :is-paged="isPaged"
      :page-anim="pageAnim"
      :auto-running="autoRead.running.value"
      :auto-label="autoLabel"
      @start-auto="startAutoRead"
      @stop-auto="stopAutoRead"
      @keys="showKeys = true"
      @new-theme="newTheme"
      @edit-theme="editTheme"
    />

    <CustomThemeModal
      v-model:show="showThemeEditor"
      :theme="editingTheme"
      @saved="onThemeSaved"
      @deleted="onThemeDeleted"
    />

    <KeyBindingsModal v-model:show="showKeys" v-model:value="cfg.keys" />
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowUp,
  Close,
  FullScreen,
  List,
  Moon,
  Setting,
  Sunny,
  VideoPause,
  VideoPlay,
} from '@element-plus/icons-vue'
import API, { legado_http_entry_point } from '@api'
import ChapterBody from '@/components/reader/ChapterBody.vue'
import AutoReadBar from '@/components/reader/AutoReadBar.vue'
import ReaderSettings from '@/components/reader/ReaderSettings.vue'
import CustomThemeModal from '@/components/reader/CustomThemeModal.vue'
import KeyBindingsModal from '@/components/reader/KeyBindingsModal.vue'
import PopCatalog from '@/components/PopCatalog.vue'
import type { Segment } from '@/components/reader/types'
import { useBookStore } from '@/store/bookStore'
import {
  customFontId,
  customThemeKey,
  customToTheme,
  fontFamily,
  readerThemes,
  useReaderConfig,
  type CustomTheme,
  type PageAnim,
} from '@/stores/readerConfig'
import { loadCustomFont } from '@/stores/customFonts'
import { usePagedMode } from '@/composables/usePagedMode'
import { useScrollMode } from '@/composables/useScrollMode'
import { useAutoRead } from '@/composables/useAutoRead'
import { useFullscreen } from '@/composables/useFullscreen'
import { useWakeLock } from '@/composables/useWakeLock'
import { eventToKey, findAction } from '@/utils/readerKeys'

const store = useBookStore()
const readerStore = useReaderConfig()
const cfg = readerStore.config
const router = useRouter()

const catalog = computed(() => store.catalog)
const readingBook = computed(() => store.readingBook)

const mode = computed(() => cfg.mode)
const isPaged = computed(() => mode.value === 'page' || mode.value === 'vpage')
const isVertical = computed(() => mode.value === 'vpage')
const pageAnim = computed<PageAnim>(() => cfg.pageAnim ?? 'slide')

const winSize = ref({ w: window.innerWidth, h: window.innerHeight })
const isDouble = computed(
  () =>
    mode.value === 'page' &&
    cfg.doublePage !== 'off' &&
    winSize.value.w >= 960 &&
    winSize.value.w > winSize.value.h,
)

// ---------- 主题 ----------

const currentCustom = computed(() =>
  (cfg.customThemes ?? []).find(c => customThemeKey(c.id) === cfg.theme),
)
const theme = computed(
  () =>
    (currentCustom.value ? customToTheme(currentCustom.value) : undefined) ??
    readerThemes.find(t => t.key === cfg.theme) ??
    readerThemes[0],
)
const isNight = computed(() => cfg.theme === 'night')

const cssVars = computed(() => ({
  '--r-bg': theme.value.bg,
  '--r-desk': theme.value.desk,
  '--r-text': theme.value.text,
  '--r-panel': theme.value.panel,
  '--r-font-size': `${cfg.fontSize}px`,
  '--r-line-height': String(cfg.lineHeight),
  '--r-para-gap': `${cfg.paragraphSpacing}em`,
  '--r-letter': `${cfg.letterSpacing}em`,
  '--r-width': `${cfg.width}px`,
  '--r-font': fontFamily(cfg.fontFamily),
  '--r-indent': cfg.indent ? '2em' : '0',
  '--r-weight': String(cfg.fontWeight),
  '--r-title-size': `${cfg.titleSize ?? 1.4}em`,
  '--r-title-align': cfg.titleAlign === 'center' ? 'center' : 'left',
  '--r-title-display': cfg.titleAlign === 'hidden' ? 'none' : 'block',
  '--r-title-top': `${cfg.titleTop ?? 0.4}em`,
  '--r-title-bottom': `${cfg.titleBottom ?? 1.2}em`,
}))

const panelStyle = computed(() => ({
  background: theme.value.panel,
  color: theme.value.text,
}))

const drawerStyle = computed(() => ({
  ...panelStyle.value,
  '--app-text': theme.value.text,
  '--app-text-2': theme.value.text,
  '--app-text-3': theme.value.text,
  '--app-surface': theme.value.panel,
  '--app-surface-2': isNight.value ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)',
  '--app-border': isNight.value ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)',
  '--app-border-strong': isNight.value ? 'rgba(255,255,255,.24)' : 'rgba(0,0,0,.18)',
  '--app-accent': isNight.value ? '#d4a15c' : '#9c6b30',
  '--app-accent-soft': isNight.value ? 'rgba(212,161,92,.18)' : 'rgba(156,107,48,.12)',
}))

const toggleNight = () => {
  if (cfg.theme === 'night') {
    const day = cfg.dayTheme
    const valid =
      day &&
      (readerThemes.some(t => t.key === day) ||
        (cfg.customThemes ?? []).some(c => customThemeKey(c.id) === day))
    cfg.theme = valid ? day! : 'paper'
  } else {
    cfg.dayTheme = cfg.theme
    cfg.theme = 'night'
  }
}

// 自定义主题
const showThemeEditor = ref(false)
const editingTheme = ref<CustomTheme | null>(null)

const newTheme = () => {
  editingTheme.value = null
  showThemeEditor.value = true
}
const editTheme = (theme: CustomTheme) => {
  editingTheme.value = theme
  showThemeEditor.value = true
}
const onThemeSaved = (theme: CustomTheme) => {
  const list = [...(cfg.customThemes ?? [])]
  const i = list.findIndex(x => x.id === theme.id)
  if (i >= 0) list[i] = theme
  else list.push(theme)
  cfg.customThemes = list
  cfg.theme = customThemeKey(theme.id)
}
const onThemeDeleted = (id: string) => {
  cfg.customThemes = (cfg.customThemes ?? []).filter(c => c.id !== id)
  if (cfg.theme === customThemeKey(id)) cfg.theme = 'paper'
}

// ---------- 正文 ----------

const curIndex = ref(0)
const curPos = ref(0)
const loadingInit = ref(true)
const menuVisible = ref(false)
const showToc = ref(false)
const showSettings = ref(false)
const showKeys = ref(false)

const contentCache = new Map<number, Segment>()
const pending = new Map<number, Promise<Segment>>()

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, '')
const textLength = (seg?: Segment | null) =>
  seg ? seg.paras.reduce((n, p) => n + stripHtml(p).length, 0) : 0

const loadSegment = (index: number): Promise<Segment> => {
  const cached = contentCache.get(index)
  if (cached) return Promise.resolve(cached)
  const running = pending.get(index)
  if (running) return running

  const chapter = catalog.value[index]
  if (!chapter) {
    return Promise.resolve({ index, title: '', paras: [], error: '章节不存在' })
  }
  const task = API.getBookContent(readingBook.value.bookUrl as string, chapter.index)
    .then(res => {
      const seg: Segment = res.data.isSuccess
        ? {
            index,
            title: chapter.title,
            paras: String(res.data.data ?? '')
              .split(/\n+/)
              .map(s => s.trim())
              .filter(Boolean),
          }
        : { index, title: chapter.title, paras: [], error: res.data.errorMsg }
      contentCache.set(index, seg)
      if (contentCache.size > 10) {
        const first = contentCache.keys().next().value
        if (first !== undefined) contentCache.delete(first)
      }
      return seg
    })
    .catch(e => ({
      index,
      title: chapter.title,
      paras: [],
      error: (e as Error).message || '加载失败',
    }))
    .finally(() => pending.delete(index))
  pending.set(index, task)
  return task
}

const isCached = (index: number) => contentCache.has(index)
const prefetch = (index: number) => {
  if (index < 0 || index >= catalog.value.length || isCached(index)) return
  void loadSegment(index)
}
const preload = prefetch

const imgSrc = (src: string) =>
  API.getProxyImageUrl(readingBook.value.bookUrl as string, src, cfg.width)

const reloadChapter = (index: number) => {
  contentCache.delete(index)
  if (isPaged.value) {
    void openPage(index, curPos.value)
  } else {
    void openScroll(index, curPos.value)
  }
}

const onImgLoad = () => {
  if (isPaged.value) void measurePages()
}


// ---------- 进度 ----------

let saveTimer: ReturnType<typeof setTimeout> | null = null

const scheduleSave = () => {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveProgress(), 1200)
}

const saveProgress = (force = false) => {
  if (!catalog.value.length) return
  const seg = isPaged.value
    ? pageSeg.value
    : segments.value.find(s => s.index === curIndex.value)
  const len = textLength(seg)
  const charPos = len > 0 ? Math.round((curPos.value / 10000) * len) : 0
  const chapter = catalog.value[curIndex.value]
  const payload = {
    name: readingBook.value.name,
    author: readingBook.value.author,
    durChapterIndex: curIndex.value,
    durChapterPos: charPos,
    durChapterTime: Date.now(),
    durChapterTitle: chapter?.title ?? '',
  }
  store.readingBook.chapterIndex = curIndex.value
  store.readingBook.chapterPos = charPos
  if (force && navigator.sendBeacon) {
    navigator.sendBeacon(
      new URL('saveBookProgress', legado_http_entry_point).toString(),
      JSON.stringify(payload),
    )
  } else {
    API.saveBookProgress(payload).catch(() => undefined)
  }
}

// ---------- 分页 / 滚动 ----------

const paged = usePagedMode({
  chapters: catalog,
  curIndex,
  curPos,
  active: () => isPaged.value,
  isVertical,
  isDouble,
  pageAnim,
  loadSegment,
  prefetch,
  scheduleSave,
})
const {
  pager,
  columns,
  pageClip,
  pageSeg,
  page,
  pageCount,
  pageLoading,
  clipStyle,
  columnStyle,
  openPage,
  measurePages,
  remeasure,
  onResize: onPagedResize,
  nextPage: nextPagedPage,
  prevPage: prevPagedPage,
} = paged

const scroll = useScrollMode({
  chapters: catalog,
  curIndex,
  curPos,
  active: () => !isPaged.value,
  menuVisible,
  loadSegment,
  isCached,
  preload,
  prefetch,
  scheduleSave,
})
const {
  scroller,
  segments,
  setSegRef,
  loadingMore,
  openScroll,
  onScroll,
  onTouchStart: onScrollerTouchStart,
  onTouchEnd: onScrollerTouchEnd,
  scrollBy,
  rememberScrollTop,
} = scroll


// 正文里的 <img> 是 v-html 渲染的，用捕获阶段的 load 事件重新分页
watch(columns, (el, old) => {
  old?.removeEventListener('load', onImgLoad, true)
  el?.addEventListener('load', onImgLoad, true)
})

const curTitle = computed(() =>
  isPaged.value ? pageSeg.value?.title ?? '' : catalog.value[curIndex.value]?.title ?? '',
)

const progressPercent = computed(() => {
  if (!catalog.value.length) return 0
  const inner = isPaged.value
    ? pageCount.value > 0
      ? (page.value + 1) / pageCount.value
      : 0
    : curPos.value / 10000
  return Math.min(100, Math.round(((curIndex.value + inner) / catalog.value.length) * 100))
})

const goChapter = async (index: number, ratio = 0) => {
  if (index < 0 || index >= catalog.value.length) return
  curPos.value = ratio
  if (isPaged.value) await openPage(index, ratio)
  else await openScroll(index, ratio)
}

const onCatalogSelect = (index: number) => {
  showToc.value = false
  void goChapter(index)
}

const onSliderChange = (value: number | number[]) => {
  const index = Array.isArray(value) ? value[0] : value
  if (index === curIndex.value) return
  void goChapter(index)
}

const nextChapter = () => {
  if (curIndex.value >= catalog.value.length - 1) return ElMessage.info('已经是最后一章了')
  void goChapter(curIndex.value + 1)
}
const prevChapter = () => {
  if (curIndex.value <= 0) return ElMessage.info('已经是第一章了')
  void goChapter(curIndex.value - 1)
}
const nextPage = () => (isPaged.value ? nextPagedPage() : scrollBy(1))
const prevPage = () => (isPaged.value ? prevPagedPage() : scrollBy(-1))

const openToc = () => {
  showSettings.value = false
  showToc.value = true
}

// ---------- 自动阅读 ----------

const autoPaused = ref(false)
const autoRead = useAutoRead({
  isPaged: () => isPaged.value,
  scroller: () => scroller.value,
  speed: () => cfg.autoScrollSpeed ?? 40,
  seconds: () => cfg.autoPageSeconds ?? 15,
  nextPage: () => nextPage(),
  atEnd: () => {
    if (isPaged.value) {
      return (
        curIndex.value >= catalog.value.length - 1 &&
        page.value >= pageCount.value - 1
      )
    }
    const s = scroller.value
    if (!s) return false
    return (
      curIndex.value >= catalog.value.length - 1 &&
      s.scrollTop + s.clientHeight >= s.scrollHeight - 2
    )
  },
  blocked: () =>
    autoPaused.value ||
    menuVisible.value ||
    showToc.value ||
    showSettings.value ||
    showKeys.value ||
    document.visibilityState !== 'visible',
  onEnd: () => ElMessage.info('已经读到最后了，自动阅读已停止'),
})

const autoLabel = computed(() =>
  isPaged.value
    ? `${cfg.autoPageSeconds ?? 15} 秒/页`
    : `${cfg.autoScrollSpeed ?? 40} 像素/秒`,
)

const autoProgress = computed(() =>
  isPaged.value
    ? Math.min(
        100,
        (autoRead.elapsed.value / ((cfg.autoPageSeconds ?? 15) * 1000)) * 100,
      )
    : null,
)

const startAutoRead = () => {
  menuVisible.value = false
  autoPaused.value = false
  autoRead.start()
}
const stopAutoRead = () => {
  autoRead.stop()
  autoPaused.value = false
}
const toggleAutoRead = () => (autoRead.running.value ? stopAutoRead() : startAutoRead())

const autoFaster = (faster: boolean) => {
  if (isPaged.value) {
    const v = (cfg.autoPageSeconds ?? 15) + (faster ? -1 : 1)
    cfg.autoPageSeconds = Math.min(60, Math.max(3, v))
  } else {
    const v = (cfg.autoScrollSpeed ?? 40) + (faster ? 5 : -5)
    cfg.autoScrollSpeed = Math.min(200, Math.max(10, v))
  }
}

watch([page, curIndex], () => autoRead.resetTimer())

// ---------- 全屏 / 常亮 ----------

const { isFullscreen, toggleFullscreen } = useFullscreen()
useWakeLock(() => cfg.keepScreenOn !== false)

// ---------- 点击 / 滚轮 / 滑动 / 按键 ----------

const onTap = (e: MouseEvent) => {
  if ((e.target as HTMLElement).closest('a,button,img.clickable,.auto-bar')) return
  if (Date.now() - lastSwipe < 400) return
  const w = window.innerWidth
  const hgt = window.innerHeight
  const x = e.clientX
  const y = e.clientY
  if (menuVisible.value) {
    menuVisible.value = false
    return
  }
  if (isVertical.value || !isPaged.value) {
    if (x > w * 0.3 && x < w * 0.7 && y > hgt * 0.3 && y < hgt * 0.7) {
      rememberScrollTop()
      menuVisible.value = true
      return
    }
    const forward = y >= hgt * 0.5 || cfg.tapNextOnLeft
    forward ? nextPage() : prevPage()
    return
  }
  if (x > w * 0.3 && x < w * 0.7) {
    menuVisible.value = true
    return
  }
  if (x >= w * 0.7 || cfg.tapNextOnLeft) nextPage()
  else prevPage()
}

let lastWheel = 0
const onWheel = (e: WheelEvent) => {
  if (!isPaged.value || Math.abs(e.deltaY) < 10 || Date.now() - lastWheel < 350) return
  lastWheel = Date.now()
  e.deltaY > 0 ? nextPage() : prevPage()
}

let touchStart: { x: number; y: number } | null = null
let lastSwipe = 0
const onTouchStart = (e: TouchEvent) => {
  const p = e.touches[0]
  touchStart = p ? { x: p.clientX, y: p.clientY } : null
}
const onTouchEnd = (e: TouchEvent) => {
  const p = e.changedTouches[0]
  if (!touchStart || !p || !isPaged.value) return
  const dx = p.clientX - touchStart.x
  const dy = p.clientY - touchStart.y
  touchStart = null
  const [main, cross] = isVertical.value ? [dy, dx] : [dx, dy]
  if (Math.abs(main) < 50 || Math.abs(main) < Math.abs(cross)) return
  lastSwipe = Date.now()
  if (menuVisible.value) menuVisible.value = false
  main < 0 ? nextPage() : prevPage()
}

const onKey = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null
  if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) {
    return
  }
  if (showKeys.value || showThemeEditor.value) return
  if (e.key === 'Escape') {
    menuVisible.value = false
    return
  }
  const key = eventToKey(e)
  if (!key) return
  const action = findAction(cfg.keys, key)
  if (!action) return
  if (!isPaged.value && (key === 'ArrowUp' || key === 'ArrowDown') && (action === 'nextPage' || action === 'prevPage')) {
    return
  }
  e.preventDefault()
  switch (action) {
    case 'nextPage':
      nextPage()
      break
    case 'prevPage':
      prevPage()
      break
    case 'nextChapter':
      nextChapter()
      break
    case 'prevChapter':
      prevChapter()
      break
    case 'toc':
      showToc.value = !showToc.value
      break
    case 'fullscreen':
      toggleFullscreen()
      break
  }
}

// ---------- 导航 ----------

const toBook = () => {
  router.push({ path: '/book', query: { url: readingBook.value.bookUrl } })
}

// ---------- 初始化与监听 ----------

const onResize = () => {
  winSize.value = { w: window.innerWidth, h: window.innerHeight }
  store.setMiniInterface(window.innerWidth < 776)
  onPagedResize()
}

const onVisibilityChange = () => {
  if (document.visibilityState === 'hidden') saveProgress(true)
}
const onBeforeUnload = () => saveProgress(true)

watch(
  () => cfg.fontFamily,
  async family => {
    const id = customFontId(family)
    if (id && (await loadCustomFont(id))) {
      if (isPaged.value) await nextTick()
      await remeasure()
    }
  },
  { immediate: true },
)

watch(
  () => [
    cfg.fontSize,
    cfg.lineHeight,
    cfg.paragraphSpacing,
    cfg.letterSpacing,
    cfg.fontFamily,
    cfg.width,
    cfg.indent,
    cfg.fontWeight,
    cfg.titleAlign,
    cfg.titleSize,
    cfg.titleTop,
    cfg.titleBottom,
  ],
  async () => {
    if (!isPaged.value) return
    await nextTick()
    await remeasure()
  },
)

watch(mode, () => {
  if (loadingInit.value) return
  void goChapter(curIndex.value, curPos.value)
})

watch(showToc, v => store.setPopCataVisible(v))
watch(curIndex, v => (store.readingBook.chapterIndex = v))

onMounted(async () => {
  await readerStore.loadRemote()

  const bookUrl = sessionStorage.getItem('bookUrl')
  const name = sessionStorage.getItem('bookName')
  const author = sessionStorage.getItem('bookAuthor')
  const index = Number(sessionStorage.getItem('chapterIndex') || 0)
  const pos = Number(sessionStorage.getItem('chapterPos') || 0)
  const isSearchBook = sessionStorage.getItem('isSeachBook') === 'true'

  if (!bookUrl || !name || author === null) {
    ElMessage.warning('书籍信息为空，即将返回书架')
    setTimeout(() => router.replace('/'), 500)
    return
  }

  const book = {
    bookUrl,
    name,
    author,
    chapterIndex: index,
    chapterPos: pos,
    isSeachBook: isSearchBook,
  }

  onResize()
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
  window.addEventListener('beforeunload', onBeforeUnload)
  document.addEventListener('visibilitychange', onVisibilityChange)

  try {
    const chapters = await store.loadWebCatalog(book)
    store.setReadingBook(book)
    curIndex.value = Math.min(Math.max(0, index), Math.max(0, chapters.length - 1))

    // 先加载本章，用正文长度把 App 的字符进度换算成 0..10000 的比例
    const seg = await loadSegment(curIndex.value)
    const len = textLength(seg)
    const ratio = len > 0 ? Math.min(10000, (pos / len) * 10000) : 0

    loadingInit.value = false
    await nextTick()
    if (isPaged.value) await openPage(curIndex.value, ratio)
    else await openScroll(curIndex.value, ratio)

    document.title = `${name} | ${chapters[curIndex.value]?.title ?? ''}`
  } catch {
    ElMessage.error('获取目录失败')
    loadingInit.value = false
  }
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('beforeunload', onBeforeUnload)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  saveProgress(true)
})

// 搜索书未加入书架时，离开前询问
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
  await addToBookShelfConfirm()
})
</script>

<style scoped>
.reader {
  position: fixed;
  inset: 0;
  background: var(--r-desk);
  color: var(--r-text);
  transition: background 0.2s, color 0.2s;
}

.center {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
}

.init {
  position: absolute;
  inset: 0;
}

.spinner {
  width: 16px;
  height: 16px;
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

.scroller {
  height: 100%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.paper {
  max-width: calc(var(--r-width) + 130px);
  min-height: 100%;
  margin: 0 auto;
  padding: 0 65px;
  background: var(--r-bg);
  box-shadow: 0 0 24px rgba(0, 0, 0, 0.08);
  transition: background 0.2s;
}

.chapter {
  padding: 32px 0 48px;
  font-family: var(--r-font);
  font-size: var(--r-font-size);
  line-height: var(--r-line-height);
  letter-spacing: var(--r-letter);
  font-weight: var(--r-weight);
}

.chapter-end {
  text-align: center;
  padding: 24px 0 120px;
  font-size: 13px;
  opacity: 0.6;
}

.muted {
  opacity: 0.6;
}

/* ---------- 翻页 ---------- */

.pager {
  position: absolute;
  inset: 0;
  max-width: calc(var(--r-width) + 130px);
  margin: 0 auto;
  padding: 36px 65px 40px;
  overflow: hidden;
  background: var(--r-bg);
  box-shadow: 0 0 24px rgba(0, 0, 0, 0.08);
  transition: background 0.2s;
}

.pager.double {
  max-width: calc(var(--r-width) * 2 + 260px);
}

.pager.double::after {
  content: '';
  position: absolute;
  top: 36px;
  bottom: 40px;
  left: 50%;
  width: 1px;
  background: currentColor;
  opacity: 0.08;
  pointer-events: none;
}

.columns {
  height: 100%;
  font-family: var(--r-font);
  font-size: var(--r-font-size);
  line-height: var(--r-line-height);
  letter-spacing: var(--r-letter);
  font-weight: var(--r-weight);
  column-fill: auto;
  transition: transform 0.25s ease;
}

.page-clip {
  height: 100%;
  overflow: hidden;
}

.page-ghost {
  pointer-events: none;
  z-index: 2;
}

.page-sheet {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: var(--r-bg);
  pointer-events: none;
}

.page-sheet.under {
  z-index: 1;
}

.page-sheet.top {
  z-index: 3;
}

.page-sheet.shadow {
  box-shadow: 0 0 22px rgba(0, 0, 0, 0.22);
}

.page-flap-wrap {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
  filter: drop-shadow(0 0 10px rgba(0, 0, 0, 0.28));
}

.page-flap {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  background-color: var(--r-bg);
}

.pager.vertical .columns {
  height: auto;
  column-fill: initial;
  display: flow-root;
}

.columns :deep(.para-img) {
  max-height: 80vh;
  break-inside: avoid;
}

.pager.vertical .columns :deep(.para-img) {
  max-height: min(80vh, calc(var(--page-h, 80vh) - 1.5em));
  object-fit: contain;
}

.page-foot {
  position: absolute;
  left: 65px;
  right: 65px;
  bottom: 12px;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  opacity: 0.55;
}

/* ---------- 菜单 ---------- */

.topbar,
.bottombar {
  position: fixed;
  left: 0;
  right: 0;
  z-index: 20;
  background: var(--r-panel);
  color: var(--r-text);
  box-shadow: 0 0 12px rgba(0, 0, 0, 0.12);
}

.topbar {
  top: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  padding-top: calc(8px + env(safe-area-inset-top));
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
  bottom: 0;
  padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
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

.progress-row {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 720px;
  margin: 0 auto;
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
  max-width: 520px;
  margin: 6px auto 2px;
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
  text-align: center;
  font-size: 11px;
  opacity: 0.55;
}

/* ---------- 侧边翻章 ---------- */

.side-nav {
  position: fixed;
  right: 18px;
  bottom: 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 5;
}

.side-nav button {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(128, 128, 128, 0.25);
  background: var(--r-panel);
  color: var(--r-text);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.15s;
}

.side-nav button:hover {
  opacity: 1;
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

@media (max-width: 799px) {
  .reader {
    background: var(--r-bg);
  }

  .paper {
    max-width: none;
    padding: 0 20px;
    box-shadow: none;
  }

  .pager {
    max-width: none;
    padding: 32px 20px 40px;
    box-shadow: none;
  }

  .page-foot {
    left: 20px;
    right: 20px;
  }

  .side-nav {
    display: none;
  }
}

@media (max-width: 767px) {
  .paper {
    padding: 0 16px;
  }

  .chapter {
    padding-top: 20px;
  }

  .pager {
    padding: 28px 18px 36px;
  }

  .page-foot {
    left: 18px;
    right: 18px;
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
