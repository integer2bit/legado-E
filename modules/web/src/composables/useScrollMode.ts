import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { BookChapter } from '@/book'
import type { Segment } from '@/components/reader/types'
import { animateScrollBy } from '@/utils/animateScroll'

/**
 * 阅读页的上下滚动模式：连续显示多章，滚到底部附近接上下一章、滚到顶部附近接上上一章，
 * 只保留最近的若干章，并根据滚动位置更新当前章节和进度
 */
export function useScrollMode(d: {
  chapters: Ref<BookChapter[]>
  curIndex: Ref<number>
  /** 章内进度 0..10000 */
  curPos: Ref<number>
  active: () => boolean
  menuVisible: Ref<boolean>
  loadSegment: (index: number) => Promise<Segment>
  isCached: (index: number) => boolean
  preload: (index: number) => void
  prefetch: (index: number) => void
  scheduleSave: () => void
}) {
  const scroller = ref<HTMLElement | null>(null)
  const segments = ref<Segment[]>([])
  const loadingMore = ref(false)
  const segRefs = new Map<number, HTMLElement>()

  function setSegRef(index: number, el: any) {
    if (el) segRefs.set(index, el as HTMLElement)
    else segRefs.delete(index)
  }

  let openSeq = 0

  async function openScroll(index: number, pos = 0) {
    const seq = ++openSeq
    prevFailed = -1
    segments.value = [{ index, title: d.chapters.value[index]?.title ?? '', paras: [], loading: true }]
    const seg = await d.loadSegment(index)
    if (seq !== openSeq) return
    segments.value = [seg]
    d.curIndex.value = index
    d.curPos.value = pos
    await nextTick()
    const el = segRefs.get(index)
    if (scroller.value && el) {
      scroller.value.scrollTop = el.offsetTop + (pos / 10000) * el.offsetHeight
    }
    d.prefetch(index)
    checkLoadMore()
    schedulePrepend()
  }

  // ---- 往上滑到顶部附近时接上上一章 ----
  const loadingPrev = ref(false)
  let prevFailed = -1
  let prependTimer: ReturnType<typeof setTimeout> | null = null
  let lastScrollAt = 0

  function schedulePrepend() {
    if (prependTimer) clearTimeout(prependTimer)
    prependTimer = setTimeout(checkPrepend, 200)
  }

  function checkPrepend() {
    prependTimer = null
    const s = scroller.value
    if (!s || !s.clientHeight || !d.active()) return
    if (s.scrollTop < s.clientHeight) prependPrev()
  }

  async function waitScrollIdle() {
    const start = Date.now()
    while ((touching || Date.now() - lastScrollAt < 150) && Date.now() - start < 4000) {
      await new Promise(r => setTimeout(r, 50))
    }
  }

  async function prependPrev() {
    const first = segments.value[0]
    if (!first || first.loading || loadingPrev.value) return
    const prev = first.index - 1
    if (prev < 0 || prev === prevFailed) return
    loadingPrev.value = true
    try {
      const seg = await d.loadSegment(prev)
      if (seg.error) {
        prevFailed = prev
        return
      }
      await waitScrollIdle()
      const s = scroller.value
      // 以当前阅读的章节为参照，而不是最早的一章：否则每往上接一章，视口都会跳到上一章，
      // curIndex 会一路往回漂移（打开第 50 章，接了 10 章后变成第 40 章）
      const anchor =
        segRefs.get(d.curIndex.value) ?? segRefs.get(first.index)
      if (!s || !anchor || segments.value[0]?.index !== first.index || !d.active()) return
      const offset = anchor.offsetTop - s.scrollTop
      segments.value.unshift(seg)
      await nextTick()
      s.scrollTop = anchor.offsetTop - offset
      scheduleTrim()
      if (prev > 0 && !d.isCached(prev - 1)) d.preload(prev - 1)
    } finally {
      loadingPrev.value = false
    }
  }

  async function appendNext() {
    const last = segments.value[segments.value.length - 1]
    if (!last || last.loading || last.error || loadingMore.value) return
    const next = last.index + 1
    if (next >= d.chapters.value.length) return
    loadingMore.value = true
    try {
      const seg = await d.loadSegment(next)
      if (segments.value[segments.value.length - 1]?.index === last.index) {
        segments.value.push(seg)
        scheduleTrim()
        d.prefetch(next)
      }
    } finally {
      loadingMore.value = false
      nextTick(checkLoadMore)
    }
  }

  let scrollerCheckTimer: ReturnType<typeof setTimeout> | null = null
  const scrollerObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (scrollerCheckTimer) clearTimeout(scrollerCheckTimer)
          scrollerCheckTimer = setTimeout(checkLoadMore, 100)
        })
      : null
  watch(scroller, (el, old) => {
    if (old) scrollerObserver?.unobserve(old)
    if (el) scrollerObserver?.observe(el)
  })

  function onVisible() {
    if (document.visibilityState === 'visible') checkLoadMore()
  }
  document.addEventListener('visibilitychange', onVisible)

  // ---- 只保留最近的若干章，避免 DOM 过大 ----
  const KEEP_SEGMENTS = 6
  let trimTimer: ReturnType<typeof setTimeout> | null = null
  let touching = false

  function scheduleTrim() {
    if (trimTimer) clearTimeout(trimTimer)
    trimTimer = null
    if (segments.value.length <= KEEP_SEGMENTS) return
    trimTimer = setTimeout(trimSegments, 800)
  }

  async function trimSegments() {
    trimTimer = null
    const s = scroller.value
    if (!s || touching || segments.value.length <= KEEP_SEGMENTS) return
    const at = segments.value.findIndex(seg => seg.index === d.curIndex.value)
    if (at >= 0 && at < segments.value.length / 2) {
      segments.value.splice(Math.max(KEEP_SEGMENTS, at + 2))
      return
    }
    const removeCount = segments.value.length - KEEP_SEGMENTS
    const anchor = segRefs.get(segments.value[removeCount].index)
    if (!anchor) return
    if (anchor.offsetTop > s.scrollTop) return
    const offset = anchor.offsetTop - s.scrollTop
    segments.value.splice(0, removeCount)
    await nextTick()
    s.scrollTop = anchor.offsetTop - offset
  }

  function onTouchStart() {
    touching = true
    if (trimTimer) clearTimeout(trimTimer)
    trimTimer = null
  }

  function onTouchEnd() {
    touching = false
    scheduleTrim()
  }

  function checkLoadMore() {
    const s = scroller.value
    if (!s || !s.clientHeight || !d.active()) return
    if (s.scrollHeight - s.scrollTop - s.clientHeight < s.clientHeight * 1.5) appendNext()
  }

  let lastScrollTop = 0
  function onScroll() {
    const s = scroller.value
    if (!s) return
    const top = s.scrollTop + 60
    for (const seg of segments.value) {
      const el = segRefs.get(seg.index)
      if (!el) continue
      if (top >= el.offsetTop && top < el.offsetTop + el.offsetHeight) {
        if (d.curIndex.value !== seg.index) d.curIndex.value = seg.index
        d.curPos.value = Math.max(
          0,
          Math.min(10000, ((s.scrollTop - el.offsetTop) / Math.max(1, el.offsetHeight)) * 10000),
        )
        break
      }
    }
    if (Math.abs(s.scrollTop - lastScrollTop) > 30) {
      lastScrollTop = s.scrollTop
      if (d.menuVisible.value) d.menuVisible.value = false
    }
    d.scheduleSave()
    checkLoadMore()
    lastScrollAt = Date.now()
    if (s.scrollTop < s.clientHeight) schedulePrepend()
    if (trimTimer) scheduleTrim()
  }

  function rememberScrollTop() {
    lastScrollTop = scroller.value?.scrollTop ?? 0
  }

  function scrollBy(dir: 1 | -1) {
    const s = scroller.value
    if (!s) return
    animateScrollBy(s, dir * (s.clientHeight - 60))
  }

  onBeforeUnmount(() => {
    if (prependTimer) clearTimeout(prependTimer)
    if (trimTimer) clearTimeout(trimTimer)
    if (scrollerCheckTimer) clearTimeout(scrollerCheckTimer)
    scrollerObserver?.disconnect()
    document.removeEventListener('visibilitychange', onVisible)
  })

  return {
    scroller,
    segments,
    segRefs,
    setSegRef,
    loadingMore,
    openScroll,
    appendNext,
    onScroll,
    onTouchStart,
    onTouchEnd,
    scrollBy,
    rememberScrollTop,
  }
}
