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

  const { snapshotPage, snapshotFull, animatePages, finishPageAnims } = usePageAnimation({
    pager,
    pageClip,
    isVertical: d.isVertical,
    pageMetrics,
    pageLoading,
    pageAnim: d.pageAnim,
  })

  let openSeq = 0

  async function openPage(
    index: number,
    pos = 0,
    toLast = false,
    anim: 'next' | 'prev' | null = null,
  ) {
    const seq = ++openSeq
    finishPageAnims()
    const kind = d.pageAnim.value
    const ghost =
      !anim || kind === 'none' ? null : kind === 'slide' ? snapshotPage() : snapshotFull()
    let slid = false
    const loadingTimer = setTimeout(() => (pageLoading.value = true), 200)
    try {
      await nextTick()
      await measurePages()
      const seg = await d.loadSegment(index)
      if (seq !== openSeq) return
      noTransition.value = true
      pageSeg.value = seg
      d.curIndex.value = index
      clearTimeout(loadingTimer)
      pageLoading.value = false
      await nextTick()
      await measurePages()
      if (toLast) page.value = pageCount.value - 1
      else page.value = Math.min(pageCount.value - 1, Math.floor((pos / 10000) * pageCount.value + 0.01))
      await nextTick()
      void columns.value?.offsetWidth
      noTransition.value = false
      if (ghost && anim) {
        animatePages(ghost, anim)
        slid = true
      }
      updatePagePos()
      d.prefetch(index)
    } finally {
      clearTimeout(loadingTimer)
      if (seq === openSeq) {
        pageLoading.value = false
        noTransition.value = false
      }
      if (ghost && !slid) ghost.remove()
    }
  }

  async function turnPage(dir: 'next' | 'prev') {
    finishPageAnims()
    const kind = d.pageAnim.value
    const old = kind === 'slide' || kind === 'none' ? null : snapshotFull()
    if (kind !== 'slide') noTransition.value = true
    page.value += dir === 'next' ? 1 : -1
    updatePagePos()
    if (kind === 'slide') return
    await nextTick()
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
    const w = Math.floor(p.clientWidth - padL - padR)
    if (w <= 0) return
    const gap = Math.max(48, Math.ceil(padL + padR))
    const colWidth = d.isDouble.value ? (w - gap) / 2 : w
    if (w !== pageMetrics.width || gap !== pageMetrics.gap || colWidth !== pageMetrics.colWidth) {
      pageMetrics.width = w
      pageMetrics.gap = gap
      pageMetrics.colWidth = colWidth
      await nextTick()
    }
    const total = c.scrollWidth
    const cols = Math.max(1, Math.round((total + gap) / (colWidth + gap)))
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
    for (const el of Array.from(c.children) as HTMLElement[]) {
      if (el.tagName === 'IMG' || !el.textContent?.trim()) {
        const r = el.getBoundingClientRect()
        if (r.height) lines.push({ top: r.top - base, bottom: r.bottom - base })
        continue
      }
      range.selectNodeContents(el)
      for (const r of Array.from(range.getClientRects())) {
        if (r.height) lines.push({ top: r.top - base, bottom: r.bottom - base })
      }
    }
    lines.sort((a, b) => a.top - b.top)
    const starts = [0]
    let start = 0
    for (const l of lines) {
      if (l.bottom - start > h + 0.5 && l.top > start) {
        start = l.top
        starts.push(start)
      }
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

  function updatePagePos() {
    d.curPos.value = pageCount.value > 1 ? (page.value / pageCount.value) * 10000 : 0
    d.scheduleSave()
  }

  const baseColumnStyle = computed(() =>
    d.isVertical.value
      ? {
          transform: `translateY(${-(pageStarts.value[page.value] ?? 0)}px)`,
          '--page-h': `${pageMetrics.height}px`,
        }
      : {
          columnWidth: `${pageMetrics.colWidth || pageMetrics.width}px`,
          columnGap: `${pageMetrics.gap}px`,
          transform: `translateX(${-page.value * (pageMetrics.width + pageMetrics.gap)}px)`,
        },
  )
  const columnStyle = computed(() => ({
    ...(noTransition.value ? { transition: 'none' } : {}),
    ...baseColumnStyle.value,
  }))

  async function nextPage() {
    if (page.value < pageCount.value - 1) {
      await turnPage('next')
    } else if (d.curIndex.value < d.chapters.value.length - 1) {
      await openPage(d.curIndex.value + 1, 0, false, 'next')
    } else {
      ElMessage.info('已经是最后一章了')
    }
  }

  async function prevPage() {
    if (page.value > 0) {
      await turnPage('prev')
    } else if (d.curIndex.value > 0) {
      await openPage(d.curIndex.value - 1, 0, true, 'prev')
    } else {
      ElMessage.info('已经是第一章了')
    }
  }

  async function remeasure() {
    const ratio = d.curPos.value
    await measurePages()
    page.value = Math.min(pageCount.value - 1, Math.floor((ratio / 10000) * pageCount.value))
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
    resizeObserver?.disconnect()
    if (resizeTimer) clearTimeout(resizeTimer)
  })

  return {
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
    measurePages,
    remeasure,
    onResize,
    updatePagePos,
    nextPage,
    prevPage,
  }
}
