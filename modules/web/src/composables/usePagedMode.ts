import {
  computed,
  nextTick,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue'
import { ChapterPosition, firstRect } from './chapterPosition'
import { usePageSwipe } from './usePageSwipe'
import type { BookChapter } from '@/book'
import type { PageAnim } from '@/stores/readerConfig'
import type { Segment } from '@/components/reader/types'
import { usePageAnimation } from '@/composables/usePageAnimation'

/**
 * 阅读页的分页模式：左右翻页（CSS 多栏，按栏宽平移）、上下翻页（单栏，按完整的文字行切页），
 * 章内翻页、跨章翻页和翻页动画
 */
export function usePagedMode(d: {
  chapters: Ref<BookChapter[]>
  curIndex: Ref<number>
  /** 章内进度 0..10000 */
  curPos: Ref<number>
  active: () => boolean
  isVertical: ComputedRef<boolean>
  /** 左右翻页时一屏显示两页 */
  isDouble: ComputedRef<boolean>
  pageAnim: ComputedRef<PageAnim>
  loadSegment: (index: number) => Promise<Segment>
  prefetch: (index: number) => void
  scheduleSave: () => void
}) {
  const pager = ref<HTMLElement | null>(null)
  const columns = ref<HTMLElement | null>(null)
  const pageClip = ref<HTMLElement | null>(null)
  const pageSeg = ref<Segment | null>(null)
  const page = ref(0)
  const pageCount = ref(1)
  const pageLoading = ref(false)
  const pageMetrics = reactive({ width: 0, gap: 48, height: 0, colWidth: 0 })
  const pageStarts = ref<number[]>([0])
  const noTransition = ref(false)

  const dragOffset = ref(0)
  /** 跟手滑动松手回弹 / 补全翻页时的过渡时长（ms），null 表示使用默认 CSS 过渡 */
  const settleDuration = ref<number | null>(null)
  let settleTimer: ReturnType<typeof setTimeout> | null = null

  const {
    snapshotPage,
    snapshotFull,
    createChapterHint,
    createCurlSession,
    animatePages,
    registerPageAnim,
    finishPageAnims,
  } = usePageAnimation({
    pager, pageClip, isVertical: d.isVertical, pageMetrics, pageLoading, pageAnim: d.pageAnim,
  })

  function setDragOffset(px: number) {
    if (settleTimer) {
      clearTimeout(settleTimer)
      settleTimer = null
    }
    settleDuration.value = null
    noTransition.value = true
    dragOffset.value = px
  }

  function clampPage(p: number) {
    return Math.max(0, Math.min(pageCount.value - 1, p))
  }

  /** 跟手平移松手后，以自定义 ease-out 时长过渡到新页或回弹到原位 */
  function settleSlide(targetDeltaPage: -1 | 0 | 1, duration: number) {
    if (settleTimer) {
      clearTimeout(settleTimer)
      settleTimer = null
    }
    // 先把无过渡状态下的当前位置提交给浏览器，再开启过渡到目标页
    void columns.value?.offsetWidth
    noTransition.value = false
    settleDuration.value = duration
    dragOffset.value = 0
    if (targetDeltaPage !== 0) {
      page.value = clampPage(page.value + targetDeltaPage)
      updatePagePos()
    }
    settleTimer = setTimeout(() => {
      settleTimer = null
      settleDuration.value = null
    }, duration + 40)
  }

  /** 计算同章内某一页的 transform（供覆盖、仿真、淡入淡出跟手拖动生成相邻页快照） */
  function pageTransformFor(targetPage: number): string {
    return d.isVertical.value
      ? `translateY(${-(pageStarts.value[targetPage] ?? 0)}px)`
      : `translateX(${-targetPage * (pageMetrics.width + pageMetrics.gap)}px)`
  }

  /** 计算上下翻页模式下某一页的裁剪高度 */
  function clipHeightFor(targetPage: number): string | undefined {
    if (!d.isVertical.value) return undefined
    const starts = pageStarts.value
    const next = starts[targetPage + 1]
    const h = pageMetrics.height
    return `${next !== undefined ? Math.min(h, next - (starts[targetPage] ?? 0)) : h}px`
  }

  let openSeq = 0
  let opening = false
  let position: ChapterPosition | undefined
  function invalidate() {
    ++openSeq
    opening = false
    position?.dispose()
    position = undefined
    pageLoading.value = false
    dragOffset.value = 0
    finishPageAnims()
  }
  watch(d.active, active => { if (!active) invalidate() }, { flush: 'sync' })

  async function openPage(
    index: number,
    pos = 0,
    toLast = false,
    anim: 'next' | 'prev' | null = null,
    startOffset = 0,
  ) {
    const seq = ++openSeq
    opening = true
    finishPageAnims()
    const kind = d.pageAnim.value
    const clean = startOffset ? pageTransformFor(page.value) : undefined
    const ghost = !anim || (kind === 'none' && !startOffset) ? null
      : kind === 'slide' || kind === 'none' ? snapshotPage(clean) : snapshotFull({ transform: clean })
    dragOffset.value = 0
    settleDuration.value = null
    if (ghost && startOffset && (kind === 'slide' || kind === 'none')) {
      ghost.style.transform = `${d.isVertical.value ? 'translateY' : 'translateX'}(${startOffset}px)`
    }
    const hiddenClip = ghost && startOffset ? pageClip.value : null
    if (hiddenClip) hiddenClip.style.visibility = 'hidden'
    const unregisterGhost = registerPageAnim(() => {
      ghost?.remove()
      if (hiddenClip) hiddenClip.style.visibility = ''
    })
    let slid = false
    const loadingTimer = setTimeout(() => {
      if (seq === openSeq) pageLoading.value = true
    }, 200)
    try {
      const seg = await d.loadSegment(index)
      if (seq !== openSeq) return
      noTransition.value = true
      pageSeg.value = seg
      position?.dispose()
      position = undefined
      d.curIndex.value = index
      clearTimeout(loadingTimer)
      pageLoading.value = false
      await nextTick()
      if (seq !== openSeq) return
      await measurePages()
      if (seq !== openSeq) return
      position = columns.value ? new ChapterPosition(columns.value) : undefined
      if (toLast) seekPage(pageCount.value - 1)
      else seek(pos)
      await nextTick()
      if (seq !== openSeq) return
      void columns.value?.offsetWidth
      noTransition.value = false
      if (hiddenClip) hiddenClip.style.visibility = ''
      if (ghost && anim) {
        animatePages(ghost, anim, startOffset)
        slid = true
      }
      d.prefetch(index)
    } finally {
      clearTimeout(loadingTimer)
      if (seq === openSeq) {
        if (hiddenClip) hiddenClip.style.visibility = ''
        opening = false
        pageLoading.value = false
        noTransition.value = false
      }
      unregisterGhost()
      if (ghost && !slid) ghost.remove()
    }
  }

  async function turnPage(dir: 'next' | 'prev') {
    const seq = ++openSeq
    finishPageAnims()
    const kind = d.pageAnim.value
    const old = kind === 'slide' || kind === 'none' ? null : snapshotFull()
    if (kind !== 'slide') noTransition.value = true
    page.value += dir === 'next' ? 1 : -1
    updatePagePos()
    if (kind === 'slide') return
    await nextTick()
    if (seq !== openSeq) { old?.remove(); return }
    void columns.value?.offsetWidth
    noTransition.value = false
    if (old) animatePages(old, dir)
  }

  async function measurePages() {
    const c = columns.value
    const p = pager.value
    if (!c || !p) return
    const style = getComputedStyle(p)
    if (d.isVertical.value) return measureVertical(c, p, style)
    const padL = parseFloat(style.paddingLeft)
    const padR = parseFloat(style.paddingRight)
    const w = c.getBoundingClientRect().width
    pageMetrics.height = p.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
    if (w <= 0) return
    const gap = Math.min(w / 2, Math.max(48, Math.ceil(padL + padR)))
    const colWidth = d.isDouble.value ? (w - gap) / 2 : w
    if (w !== pageMetrics.width || gap !== pageMetrics.gap || colWidth !== pageMetrics.colWidth) {
      pageMetrics.width = w
      pageMetrics.gap = gap
      pageMetrics.colWidth = colWidth
      await nextTick()
    }
    // scrollWidth includes overflowing decorations and can omit an almost-empty final column.
    // Block fragments provide the occupied column origins, even for image-only chapters.
    const left = c.getBoundingClientRect().left
    let cols = 1
    for (const el of Array.from(c.children)) {
      for (const rect of Array.from(el.getClientRects())) {
        if (rect.height) cols = Math.max(cols, 1 + Math.floor((rect.left - left + 0.5) / (colWidth + gap)))
      }
    }
    pageCount.value = d.isDouble.value ? Math.ceil(cols / 2) : cols
    if (page.value >= pageCount.value) page.value = pageCount.value - 1
  }

  async function measureVertical(c: HTMLElement, p: HTMLElement, style: CSSStyleDeclaration) {
    const h = Math.floor(p.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom))
    if (h <= 0) return
    pageMetrics.height = h
    await nextTick()
    const base = c.getBoundingClientRect().top
    const lines: { top: number; bottom: number }[] = []
    const range = document.createRange()
    const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node instanceof Text) range.selectNodeContents(node)
      else if (node instanceof HTMLImageElement || node instanceof HTMLBRElement) range.selectNode(node)
      else continue
      for (const r of Array.from(range.getClientRects())) {
        if (r.height) lines.push({ top: r.top - base, bottom: r.bottom - base })
      }
    }
    lines.sort((a, b) => a.top - b.top)
    const starts = [0]
    let start = 0
    // Inline images and styled text runs may contribute several overlapping rectangles to a line.
    for (let i = 0; i < lines.length;) {
      const { top, bottom } = lines[i++]
      let end = bottom
      while (i < lines.length && lines[i].top < end - 1) end = Math.max(end, lines[i++].bottom)
      if (end - start > h + 0.5 && top > start + 0.5) {
        start = top
        starts.push(start)
      }
      while (end - start > h + 0.5) starts.push(start += h)
    }
    pageStarts.value = starts
    pageCount.value = starts.length
    if (page.value >= pageCount.value) page.value = pageCount.value - 1
  }

  const clipStyle = computed(() => {
    if (!d.isVertical.value) return {}
    const starts = pageStarts.value
    const next = starts[page.value + 1]
    const h = pageMetrics.height
    return { height: `${next !== undefined ? Math.min(h, next - starts[page.value]) : h}px` }
  })

  function pageOf(rect: DOMRect, base: DOMRect) {
    if (!d.isVertical.value) {
      return Math.floor((rect.left - base.left + 0.5) / (pageMetrics.width + pageMetrics.gap))
    }
    const y = rect.top - base.top + 0.5
    let lo = 0
    let hi = pageStarts.value.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1
      if (pageStarts.value[mid] <= y) lo = mid
      else hi = mid
    }
    return lo
  }

  function updatePagePos() {
    const base = columns.value?.getBoundingClientRect()
    d.curPos.value = base && position && page.value
      ? position.firstPosition(rect => pageOf(rect, base) >= page.value)
      : 0
    d.scheduleSave()
  }

  function seekPage(index: number) {
    page.value = Math.min(pageCount.value - 1, Math.max(0, Math.round(index)))
    updatePagePos()
  }

  function reveal(range: Range) {
    const c = columns.value
    if (!c?.contains(range.commonAncestorContainer)) return
    const rect = firstRect(range)
    if (rect) seekPage(pageOf(rect, c.getBoundingClientRect()))
  }

  function seek(pos: number) {
    const range = position?.rangeAt(pos)
    if (!range || pos <= 0) seekPage(0)
    else if (pos >= 10000) seekPage(pageCount.value - 1)
    else reveal(range)
    d.curPos.value = Math.max(0, Math.min(10000, pos))
  }

  const baseColumnStyle = computed(() =>
    d.isVertical.value
      ? {
          transform: `translateY(${-(pageStarts.value[page.value] ?? 0) + dragOffset.value}px)`,
          '--page-h': `${pageMetrics.height}px`,
        }
      : {
          columnCount: d.isDouble.value ? 2 : 1,
          columnWidth: 'auto',
          '--page-h': `${pageMetrics.height}px`,
          columnGap: `${pageMetrics.gap}px`,
          transform: `translateX(${-page.value * (pageMetrics.width + pageMetrics.gap) + dragOffset.value}px)`,
        },
  )
  const columnStyle = computed(() => ({
    transition: noTransition.value ? 'none' : settleDuration.value !== null
      ? `transform ${settleDuration.value}ms cubic-bezier(0.22,1,0.36,1)` : undefined,
    ...baseColumnStyle.value,
  }))

  async function nextPage() {
    finishPageAnims()
    await nextTick()
    if (opening || !d.active()) return
    if (page.value < pageCount.value - 1) {
      await turnPage('next')
    } else if (d.curIndex.value < d.chapters.value.length - 1) {
      await openPage(d.curIndex.value + 1, 0, false, 'next')
    } else {
      ElMessage.info('已经是最后一章了')
    }
  }

  async function prevPage() {
    finishPageAnims()
    await nextTick()
    if (opening || !d.active()) return
    if (page.value > 0) {
      await turnPage('prev')
    } else if (d.curIndex.value > 0) {
      await openPage(d.curIndex.value - 1, 0, true, 'prev')
    } else {
      ElMessage.info('已经是第一章了')
    }
  }

  async function remeasure() {
    if (opening || !d.active()) return
    const seq = openSeq
    await measurePages()
    if (seq === openSeq && !opening) seek(d.curPos.value)
  }

  watch(d.isDouble, () => {
    if (d.active()) nextTick(remeasure)
  })

  let resizeTimer: ReturnType<typeof setTimeout> | null = null
  function onResize() {
    if (!d.active()) return
    if (resizeTimer) clearTimeout(resizeTimer)
    resizeTimer = setTimeout(remeasure, 150)
  }
  const resizeObserver =
    typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null
  watch(pager, (el, old) => {
    if (old) resizeObserver?.unobserve(old)
    if (el) resizeObserver?.observe(el)
  })
  onBeforeUnmount(() => {
    invalidate()
    clearTimeout(settleTimer ?? undefined)
    resizeObserver?.disconnect()
    if (resizeTimer) clearTimeout(resizeTimer)
  })

  function useSwipe(readerEl: Ref<HTMLElement | null>, menuVisible: Ref<boolean>, blocked: () => boolean) {
    return usePageSwipe({
      readerEl, pager, menuVisible, chapters: d.chapters, curIndex: d.curIndex,
      page, pageCount, pageMetrics, pageLoading, isPaged: computed(d.active),
      isVertical: d.isVertical, pageAnim: d.pageAnim,
      hasBlockingState: () => opening || blocked(),
      hasSelectedText: () => !!window.getSelection()?.toString(),
      setDragOffset, settleSlide, openPage, pageTransformFor, clipHeightFor,
      snapshotFull, createChapterHint, createCurlSession, registerPageAnim, finishPageAnims,
      async turnPageInstant(dir) {
        if (opening || !d.active()) return
        setDragOffset(0)
        seekPage(page.value + (dir === 'next' ? 1 : -1))
        await nextTick()
        void columns.value?.offsetWidth
        noTransition.value = false
      },
    })
  }

  return {
    useSwipe,
    pager,
    columns,
    pageClip,
    pageSeg,
    page,
    pageCount,
    pageLoading,
    pageMetrics,
    pageStarts,
    clipStyle,
    columnStyle,
    openPage,
    seek,
    seekPage,
    reveal,
    measurePages,
    remeasure,
    onResize,
    updatePagePos,
    nextPage,
    prevPage,
  }
}
