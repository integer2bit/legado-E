<template>
  <div
    ref="readerEl"
    class="reader"
    :style="{ ...drawerStyle, ...cssVars }"
    :class="[`mode-${mode}`, { comic: isComic, zoomed: pageSwipe.zoomed.value }]"
    @click.self="onTap"
    @wheel.self.passive="onWheel"
    @pointerdown.capture="noteInteraction"
    @wheel.capture.passive="noteInteraction"
  >
    <!-- 上下滚动 -->
    <div
      v-if="mode === 'scroll' && !loadingInit && !initError"
      ref="scroller"
      class="scroller"
      @scroll.passive="onScroll"
      @wheel.passive="scroll.beginMenuScroll"
      @pointerdown.self="scroll.beginMenuScroll"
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
          :data-reader-chapter="seg.index"
        >
          <ChapterBody
            :seg="seg"
            :img-src="imgSrc"
            :highlights="highlights"
            :book="readingBook"
            scroll-mode
            @img-load="onImgLoad"
            @reload="reloadChapter(seg.index)"
          />
        </article>
        <div class="chapter-end">
          <span v-if="loadingMore">正在加载下一章…</span>
          <span v-else-if="segments.length && segments[segments.length - 1].index === catalog.length - 1">— 全书完 —</span>
        </div>
      </div>
    </div>

    <!-- 翻页 -->
    <div
      v-if="isPaged && !loadingInit && !initError"
      ref="pager"
      class="pager"
      :class="{ vertical: isVertical, double: isDouble, selecting: selectionBusy }"
      @click="onTap"
      @wheel.passive="onWheel"
    >
      <div v-if="pageLoading" class="center"><span class="spinner"></span></div>
      <div v-show="!pageLoading" ref="pageClip" class="page-clip" :style="clipStyle">
        <div ref="columns" class="columns" :style="columnStyle" :data-reader-chapter="pageSeg?.index">
          <ChapterBody
            v-if="pageSeg"
            :seg="pageSeg"
            :img-src="imgSrc"
            :highlights="highlights"
            :book="readingBook"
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

    <section v-if="initError" class="center reader-error" role="alert">
      <p>{{ initError }}</p>
      <div>
        <el-button @click="goBack">返回</el-button>
        <el-button type="primary" @click="openReader()">重试</el-button>
      </div>
    </section>

    <ReaderMenu
      :visible="menuVisible && !loadingInit && !initError"
      :book="readingBook.name" :source="originName" :title="curTitle"
      :index="curIndex" :total="catalog.length" :pos="curPos"
      :paged="isPaged" :page="page" :pages="pageCount" :percent="progressPercent"
      :reloading="reloading" :fullscreen="isFullscreen" :night="isNight" :comic="isComic"
      @back="goBack" @info="toBook" @reload="reloadChapter(curIndex)"
      @previous="prevChapter" @next="nextChapter" @seek="seekInChapter"
      @toc="openToc" @settings="showSettings = true" @speech="openSpeech"
      @fullscreen="toggleFullscreen" @night="themeFollow.toggle"
    />

    <!-- 桌面端侧边翻章 -->
    <div v-if="mode === 'scroll' && !loadingInit && !initError && !menuVisible" class="side-nav">
      <button title="上一章" :disabled="curIndex <= 0" @click="prevChapter">
        <el-icon><ArrowLeft /></el-icon>
      </button>
      <button title="下一章" :disabled="curIndex + 1 >= catalog.length" @click="nextChapter">
        <el-icon><ArrowRight /></el-icon>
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

    <!-- 目录抽屉（左侧，参考 kukume） -->
    <TocDrawer
      v-model:show="showToc"
      :chapters="catalog"
      :cur-index="curIndex"
      :style="drawerStyle"
      :load-segment="loadSegment"
      @go="onCatalogSelect"
      @jump="jumpToPosition"
    />

    <ReaderSettings
      v-model:show="showSettings"
      :style="drawerStyle"
      :is-comic="isComic"
      :book-url="bookUrl"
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

    <SelectionToolbar
      v-if="!isComic && !loadingInit && !initError"
      :book-name="readingBook.name" :book-url="bookUrl" :highlight-trigger="cfg.highlightTrigger ?? 'click'"
      @busy="selectionBusy = $event" @speak="speakFrom" @replaced="stopSpeech"
    />
    <ReaderSpeech
      v-if="!isComic" ref="speech" v-model="speechOpen" :chapter="curIndex"
      :chapter-count="catalog.length" :load-segment="loadSegment" :go-chapter="goChapter"
      @position="onSpeechPosition"
    />
    <ReaderImage v-if="imageUrl" :src="imageUrl" @close="imageUrl = ''" />
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import API, { legado_http_entry_point } from '@api'
import ChapterBody from '@/components/reader/ChapterBody.vue'
import AutoReadBar from '@/components/reader/AutoReadBar.vue'
import ReaderSettings from '@/components/reader/ReaderSettings.vue'
import CustomThemeModal from '@/components/reader/CustomThemeModal.vue'
import KeyBindingsModal from '@/components/reader/KeyBindingsModal.vue'
import TocDrawer from '@/components/reader/TocDrawer.vue'
import ReaderMenu from '@/components/reader/ReaderMenu.vue'
import ReaderSpeech from '@/components/reader/ReaderSpeech.vue'
import ReaderImage from '@/components/reader/ReaderImage.vue'
import SelectionToolbar from '@/components/reader/SelectionToolbar.vue'
import { provideReaderNotes, type ReaderPosition } from '@/components/reader/readerNotes'
import { useReaderContent } from '@/composables/useReaderContent'
import { useThemeFollow } from '@/composables/useThemeFollow'
import { useReaderThemeColor } from '@/composables/useUiTheme'
import { paragraphRange } from '@/utils/readerRange'
import { isLight, mix } from '@/utils/color'
import { useBookStore } from '@/store/bookStore'
import type { BookProgress } from '@/book'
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

const readerEl = ref<HTMLElement | null>(null)
const bookUrl = sessionStorage.getItem('bookUrl') ?? ''
const shelfBook = computed(() => store.shelf.find(book => book.bookUrl === bookUrl))
const originName = computed(() => shelfBook.value?.originName || sessionStorage.getItem('bookOriginName') || '')
// 本地 PDF 由 APK 返回逐页图片，与漫画共用连续滚动排版。
const isComic = computed(() => {
  const type = shelfBook.value?.type ?? Number(sessionStorage.getItem('bookType'))
  const origin = shelfBook.value?.origin || sessionStorage.getItem('bookOrigin')
  return !!(type & 64) || ((!!(type & 256) || origin === 'loc_book') && /\.pdf$/i.test(originName.value))
})
const mode = computed(() => isComic.value ? 'scroll' : cfg.mode)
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
const isNight = computed(() => !isLight(theme.value.bg))
const themeFollow = useThemeFollow(cfg)
useReaderThemeColor(() => theme.value.bg)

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

const drawerStyle = computed(() => ({
  colorScheme: isNight.value ? 'dark' : 'light',
  '--el-bg-color': theme.value.panel,
  '--el-bg-color-overlay': theme.value.panel,
  '--el-fill-color-blank': theme.value.panel,
  '--el-text-color-primary': theme.value.text,
  '--el-text-color-regular': theme.value.text,
  '--el-text-color-secondary': mix(theme.value.text, theme.value.panel, 0.25),
  '--el-fill-color-light': mix(theme.value.panel, theme.value.text, 0.08),
  '--el-border-color': mix(theme.value.panel, theme.value.text, 0.24),
  '--el-color-primary': isNight.value ? '#d4a15c' : '#9c6b30',
  '--app-text': theme.value.text,
  '--app-text-2': mix(theme.value.text, theme.value.panel, 0.2),
  '--app-text-3': mix(theme.value.text, theme.value.panel, 0.28),
  '--app-surface': theme.value.panel,
  '--app-surface-2': isNight.value ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)',
  '--app-border': isNight.value ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)',
  '--app-border-strong': isNight.value ? 'rgba(255,255,255,.24)' : 'rgba(0,0,0,.18)',
  '--app-accent': isNight.value ? '#d4a15c' : '#9c6b30',
  '--app-accent-soft': isNight.value ? 'rgba(212,161,92,.18)' : 'rgba(156,107,48,.12)',
}))

// Element Plus 的下拉框和嵌套弹窗挂在 body 上，需要与正文使用同一套面板颜色。
const previousPalette = new Map<string, string>()
watch(drawerStyle, palette => {
  for (const [property, value] of Object.entries(palette)) {
    const key = property === 'colorScheme' ? 'color-scheme' : property
    if (!previousPalette.has(key)) previousPalette.set(key, document.body.style.getPropertyValue(key))
    document.body.style.setProperty(key, value)
  }
}, { immediate: true })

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

const initError = ref('')
const reloading = ref(false)
let interruptedResume: { index: number; offset: number } | undefined
const selectionBusy = ref(false)
const speechOpen = ref(false)
const speech = ref<InstanceType<typeof ReaderSpeech>>()
const imageUrl = ref('')
const { highlights } = provideReaderNotes(() => bookUrl, () => catalog.value)
const { loadSegment, isCached, preload, prefetch, invalidate } = useReaderContent(
  () => bookUrl, () => catalog.value, cfg, () => isComic.value,
)
const imgSrc = (src: string) => /^data:image\//i.test(src)
  ? src : API.getProxyImageUrl(bookUrl, src, isComic.value ? Math.max(cfg.width, 860) : cfg.width)

async function reloadChapter(index: number) {
  if (reloading.value) return
  reloading.value = true
  stopSpeech()
  const pos = index === curIndex.value ? curPos.value : 0
  invalidate(index)
  try {
    await goChapter(index, pos)
    restoreSavedOffset()
  } finally {
    reloading.value = false
  }
}

function onImgLoad() {
  if (isPaged.value) onPagedResize()
}


// ---------- 进度 ----------

let saveTimer: ReturnType<typeof setTimeout> | undefined
let ready = false
let disposed = false
let lastSaved = ''
let sending = false
let lastProgressTime = 0
let lastInput = 0
let following = false
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('legado-reader-progress') : null
function noteInteraction() {
  lastInput = Date.now()
  following = false
}

function scheduleSave() {
  if (!ready || disposed || saveTimer) return
  saveTimer = setTimeout(() => saveProgress(), 600)
}

function saveProgress(leaving = false) {
  clearTimeout(saveTimer)
  saveTimer = undefined
  if (!ready || disposed || following || readingBook.value.bookUrl !== bookUrl) return
  const index = curIndex.value
  const chapter = catalog.value[index]
  const seg = currentSegment.value
  if (!chapter || !seg || seg.index !== index || seg.error || seg.loading) return
  const charPos = Math.round((seg.sourceLength ?? 0) * curPos.value / 10000)
  const key = `${chapter.index}:${charPos}`
  if (key === lastSaved && !(leaving && sending)) return
  const payload = {
    name: readingBook.value.name,
    author: readingBook.value.author,
    durChapterIndex: chapter.index,
    durChapterPos: charPos,
    durChapterTime: Date.now(),
    durChapterTitle: chapter.title,
  }
  Object.assign(readingBook.value, { chapterIndex: chapter.index, chapterPos: charPos })
  if (shelfBook.value) Object.assign(shelfBook.value, payload)
  sessionStorage.setItem('chapterIndex', String(chapter.index))
  sessionStorage.setItem('chapterPos', String(charPos))
  if (!sending || leaving) {
    lastProgressTime = payload.durChapterTime
    channel?.postMessage({ server: legado_http_entry_point, bookUrl, progress: payload })
  }
  if (leaving && navigator.sendBeacon?.(
    new URL('saveBookProgress', legado_http_entry_point), JSON.stringify(payload),
  )) {
    lastSaved = key
    return
  }
  if (sending) { scheduleSave(); return }
  sending = true
  lastSaved = key
  API.saveBookProgress(payload)
    .then(({ data }) => { if (!data.isSuccess && lastSaved === key) lastSaved = '' })
    .catch(() => { if (lastSaved === key) lastSaved = '' })
    .finally(() => { sending = false })
}

async function followProgress(progress: BookProgress) {
  const idle = () => ready && !disposed && !document.hidden && Date.now() - lastInput > 3000 &&
    !blocking.value && !menuVisible.value && !autoRead.running.value && !spoken
  if (!idle() || progress.durChapterTime <= lastProgressTime) return
  const index = catalog.value.findIndex(ch => ch.index === progress.durChapterIndex)
  if (index < 0) return
  const seg = await loadSegment(index)
  if (seg.error || !idle() || progress.durChapterTime <= lastProgressTime) return
  const ratio = seg.sourceLength ? Math.min(10000, progress.durChapterPos * 10000 / seg.sourceLength) : 0
  lastProgressTime = progress.durChapterTime
  following = true
  lastSaved = `${progress.durChapterIndex}:${progress.durChapterPos}`
  if (index !== curIndex.value) await goChapter(index, ratio)
  else if (isPaged.value) paged.seek(ratio)
  else scroll.seek(ratio)
  if (disposed || !following || lastProgressTime !== progress.durChapterTime) return
  sessionStorage.setItem('chapterIndex', String(progress.durChapterIndex))
  sessionStorage.setItem('chapterPos', String(progress.durChapterPos))
  if (shelfBook.value) Object.assign(shelfBook.value, progress)
}
if (channel) channel.onmessage = ({ data }) => {
  if (data?.server === legado_http_entry_point && data.bookUrl === bookUrl && data.progress)
    void followProgress(data.progress)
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
} = scroll


const blocking = computed(() => showToc.value || showSettings.value || showKeys.value ||
  showThemeEditor.value || selectionBusy.value || !!imageUrl.value || speechOpen.value)
const pageSwipe = paged.useSwipe(readerEl, menuVisible, () => blocking.value)

const currentSegment = computed(() => isPaged.value
  ? pageSeg.value : segments.value.find(seg => seg.index === curIndex.value))
function restoreSavedOffset() {
  const seg = currentSegment.value
  if (!interruptedResume || !seg || seg.index !== interruptedResume.index || seg.error || seg.loading) return
  const pos = seg.sourceLength ? Math.min(10000, interruptedResume.offset / seg.sourceLength * 10000) : 0
  interruptedResume = undefined
  if (isPaged.value) paged.seek(pos)
  else scroll.seek(pos)
}

const curTitle = computed(() =>
  isPaged.value ? pageSeg.value?.title ?? '' : catalog.value[curIndex.value]?.title ?? '',
)

watch(
  [curIndex, curTitle],
  () => {
    const book = readingBook.value.name
    const title = catalog.value[curIndex.value]?.title ?? ''
    document.title = title ? `${book} | ${title}` : book
  },
  { immediate: true },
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
  if (isPaged.value) await openPage(index, ratio)
  else await openScroll(index, ratio)
}

function stopSpeech() {
  speech.value?.stop()
  speechOpen.value = false
}

function onCatalogSelect(index: number) {
  stopSpeech()
  menuVisible.value = showToc.value = false
  void goChapter(index)
}

function seekInChapter(value: number) {
  stopSpeech()
  if (isPaged.value) paged.seekPage(value)
  else scroll.seek(value)
}

function nextChapter() {
  if (curIndex.value + 1 < catalog.value.length) {
    menuVisible.value = false
    stopSpeech()
    void goChapter(curIndex.value + 1)
  }
}
function prevChapter() {
  if (curIndex.value > 0) {
    menuVisible.value = false
    stopSpeech()
    void goChapter(curIndex.value - 1)
  }
}
const nextPage = () => (isPaged.value ? nextPagedPage() : scrollBy(1))
const prevPage = () => (isPaged.value ? prevPagedPage() : scrollBy(-1))

function chapterElement(chapter: number) {
  return isPaged.value
    ? (pageSeg.value?.index === chapter ? columns.value : null)
    : scroll.segRefs.get(chapter)
}

let flashTimer: ReturnType<typeof setTimeout> | undefined
let flashElement: HTMLElement | null = null
function clearFlash() {
  clearTimeout(flashTimer)
  flashElement?.classList.remove('reader-hit')
  flashElement = null
  searchHighlight?.highlights?.delete('reader-search-hit')
}
const searchHighlight = typeof CSS === 'undefined' ? undefined : CSS as typeof CSS & {
  highlights?: Map<string, unknown>
}
function flash(range: Range, element: HTMLElement) {
  clearFlash()
  const highlight = (window as Window & { Highlight?: new (range: Range) => unknown }).Highlight
  if (searchHighlight?.highlights && highlight) {
    searchHighlight.highlights.set('reader-search-hit', new highlight(range))
  } else {
    flashElement = element
    element.classList.add('reader-hit')
  }
  flashTimer = setTimeout(clearFlash, 1800)
}

async function jumpToPosition(target: ReaderPosition) {
  stopSpeech()
  menuVisible.value = showToc.value = false
  if (!chapterElement(target.chapter)) await goChapter(target.chapter)
  await nextTick()
  const root = chapterElement(target.chapter)
  if (!root) return
  const range = paragraphRange(root, target.para, target.offset, target.length)
  if (!range) return
  ;(isPaged.value ? paged : scroll).reveal(range)
  const el = root.querySelector<HTMLElement>(`[data-reader-para="${target.para}"]`)
  if (el) flash(range, el)
}

let spoken: HTMLElement | null = null
function onSpeechPosition(target: { chapter: number; paragraph: number } | null) {
  spoken?.classList.remove('speaking')
  spoken = null
  if (!target) return
  const root = chapterElement(target.chapter)
  const el = root?.querySelector<HTMLElement>(`[data-reader-para="${target.paragraph}"]`)
  if (!el || !root) return
  spoken = el
  el.classList.add('speaking')
  const range = paragraphRange(root, target.paragraph)
  if (range) (isPaged.value ? paged : scroll).reveal(range)
}
function openSpeech() {
  stopAutoRead()
  menuVisible.value = false
  speechOpen.value = true
  speech.value?.startVisible()
}
function speakFrom(pos: ReaderPosition) {
  stopAutoRead()
  menuVisible.value = false
  speech.value?.startAt(pos.chapter, pos.para, pos.offset)
}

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
    const last = segments.value[segments.value.length - 1]
    if (!s || !last || last.loading || last.error || last.index !== catalog.value.length - 1) return false
    const end = scroll.segRefs.get(last.index)?.getBoundingClientRect().bottom
    return end !== undefined && end <= s.getBoundingClientRect().bottom - 24
  },
  blocked: () =>
    autoPaused.value ||
    menuVisible.value ||
    blocking.value ||
    pageLoading.value ||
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
  stopSpeech()
  showSettings.value = menuVisible.value = false
  autoPaused.value = false
  autoRead.start()
}
const stopAutoRead = () => {
  autoRead.stop()
  autoPaused.value = false
}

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
  if (e.defaultPrevented || loadingInit.value || initError.value || pageSwipe.wasRecentlySwiped()) return
  const target = e.target as HTMLElement
  if (target.closest('a,button') || (cfg.highlightTrigger !== 'off' && target.closest('[data-reader-mark]'))) return
  if (!window.getSelection()?.isCollapsed || selectionBusy.value) return
  if (target instanceof HTMLImageElement && !isComic.value) {
    imageUrl.value = target.currentSrc || target.src
    return
  }
  if (speechOpen.value) { speechOpen.value = false; return }
  if (blocking.value || pageSwipe.zoomed.value) return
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
  if (!isPaged.value || blocking.value || pageSwipe.zoomed.value || e.ctrlKey || Date.now() - lastWheel < 350) return
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
  if (Math.abs(delta) < 10) return
  lastWheel = Date.now()
  delta > 0 ? nextPage() : prevPage()
}

const onKey = (e: KeyboardEvent) => {
  noteInteraction()
  const target = e.target as HTMLElement | null
  if (e.defaultPrevented || e.isComposing || loadingInit.value || initError.value ||
      target?.closest('input,textarea,select,[contenteditable="true"],[role="slider"],[role="dialog"],dialog')) return
  if (e.key === 'Escape' && speechOpen.value) { speechOpen.value = false; return }
  if (blocking.value || (!window.getSelection()?.isCollapsed) ||
      ((e.key === ' ' || e.key === 'Enter') && target?.closest('button,a'))) return
  if (e.key === 'Escape') {
    menuVisible.value = false
    return
  }
  const key = eventToKey(e)
  if (!key) return
  const action = findAction(cfg.keys, key)
  if (!action) return
  if (!isPaged.value && (key === 'ArrowUp' || key === 'ArrowDown') && (action === 'nextPage' || action === 'prevPage')) {
    scroll.beginMenuScroll()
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

function goBack() {
  if (router.options.history.state.back) router.back()
  else void router.replace('/')
}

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
  if (document.hidden) {
    saveProgress(true)
  } else if (ready) {
    void API.getBookShelf().then(({ data }) => {
      const remote = data.isSuccess && data.data.find(book => book.bookUrl === bookUrl)
      if (remote) void followProgress(remote)
    }).catch(() => undefined)
  }
}
const onPageHide = () => saveProgress(true)

watch(
  () => cfg.fontFamily,
  async family => {
    const id = customFontId(family)
    if (id && (await loadCustomFont(id))) {
      if (isPaged.value) {
        await nextTick()
        await remeasure()
      }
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
    pageSeg.value?.paras,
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

async function openReader(preferences?: Promise<void>) {
  const name = sessionStorage.getItem('bookName')
  const author = sessionStorage.getItem('bookAuthor')
  if (!bookUrl || !name || author === null) {
    void router.replace('/')
    return
  }
  ready = false
  initError.value = ''
  loadingInit.value = true
  const book = {
    bookUrl, name, author,
    chapterIndex: Number(sessionStorage.getItem('chapterIndex')) || 0,
    chapterPos: Number(sessionStorage.getItem('chapterPos')) || 0,
    origin: shelfBook.value?.origin ?? sessionStorage.getItem('bookOrigin') ?? '',
    isSeachBook: sessionStorage.getItem('isSeachBook') === 'true',
  }
  store.setReadingBook(book)
  try {
    const [chapters] = await Promise.all([store.loadWebCatalog(book), preferences])
    if (disposed) return
    themeFollow.start()
    lastProgressTime = shelfBook.value?.durChapterTime ?? 0
    if (!chapters.length) throw new Error('本书暂无章节')
    const exact = chapters.findIndex(ch => ch.index === book.chapterIndex)
    curIndex.value = exact >= 0 ? exact : Math.max(0, Math.min(chapters.length - 1, book.chapterIndex))
    interruptedResume = book.chapterPos > 0 ? { index: curIndex.value, offset: book.chapterPos } : undefined
    loadingInit.value = false
    await nextTick()
    await goChapter(curIndex.value)
    if (disposed) return
    restoreSavedOffset()
    ready = true
    scheduleSave()
  } catch (error) {
    if (!disposed) initError.value = error instanceof Error && error.message ? error.message : '获取目录失败'
  } finally {
    loadingInit.value = false
  }
}

onMounted(async () => {
  onResize()
  window.addEventListener('resize', onResize)
  window.addEventListener('keydown', onKey)
  window.addEventListener('pagehide', onPageHide)
  document.addEventListener('visibilitychange', onVisibilityChange)
  await openReader(readerStore.loadRemote())
})

onBeforeUnmount(() => {
  saveProgress(true)
  disposed = true
  channel?.close()
  clearFlash()
  for (const [key, value] of previousPalette) document.body.style.setProperty(key, value)
  window.removeEventListener('resize', onResize)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pagehide', onPageHide)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  readerStore.flush()
})

// 搜索书未加入书架时，离开前询问
const addToBookShelfConfirm = async () => {
  const book = store.readingBook
  if (book.bookUrl !== bookUrl || book.isSeachBook !== true) return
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

.reader-error { flex-direction: column; padding: 0 16px; text-align: center; }
.reader.mode-page, .pager { touch-action: pan-y pinch-zoom; }
.reader.mode-vpage, .pager.vertical { touch-action: pan-x pinch-zoom; }
.reader.zoomed, .reader.zoomed .pager, .pager.selecting { touch-action: auto; }

.reader :deep(.speaking), .reader :deep(.reader-hit) { background-color: var(--app-accent-soft); }
.reader :deep(::highlight(reader-search-hit)) { background-color: #f0c453a6; color: inherit; }
.reader:not(.comic) :deep(.para-img), .reader:not(.comic) :deep(.inline-img) { cursor: zoom-in; }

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
  overscroll-behavior-y: contain;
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
  min-height: 100vh;
  min-height: 100dvh;
  text-align: center;
  padding: 24px 0 120px;
  font-size: 13px;
  opacity: 0.6;
}

.reader.comic .paper { padding: 0; max-width: min(100%, 860px); }
.reader.comic .chapter { padding: 0 0 6px; }
.reader.comic :deep(.chapter-title) {
  display: block; margin: 0; padding: 10px 14px;
  font: 500 13px/1.4 var(--app-font); opacity: .65;
}
.reader.comic :deep(.para-img) { width: 100%; min-height: 120px; margin: 0; border-radius: 0; }
.reader.comic :deep(.para) { padding: 0 14px; font-size: 14px; }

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

.page-chapter-hint {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  justify-content: center; align-items: center; gap: 10px; color: var(--r-text);
  padding: 40px 28px; text-align: center; pointer-events: none;
}
.page-chapter-hint.transparent { z-index: 2; background: transparent; }
.page-chapter-hint :deep(.hint-label) { font-size: 13px; opacity: .6; }
.page-chapter-hint :deep(.hint-title) { max-width: 82%; font-size: 16px; font-weight: 500; }

.pager.vertical .columns {
  height: auto;
  column-fill: initial;
  display: flow-root;
}

.columns :deep(img) {
  max-width: 100%;
  max-height: var(--page-h, 80vh);
  break-inside: avoid;
  object-fit: contain;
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

.side-nav button:disabled { opacity: .25; cursor: default; }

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
