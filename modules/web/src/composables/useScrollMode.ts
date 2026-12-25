import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { ChapterPosition, firstRect } from './chapterPosition'
import type { BookChapter } from '@/book'
import type { Segment } from '@/components/reader/types'
import { animateScrollBy, cancelScrollAnimation } from '@/utils/animateScroll'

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
    if (el) {
      segRefs.set(index, el as HTMLElement)
      scrollerObserver?.observe(el)
    } else {
      const old = segRefs.get(index)
      if (old) {
        indexes.get(old)?.dispose()
        scrollerObserver?.unobserve(old)
      }
      segRefs.delete(index)
    }
  }

  let openSeq = 0
  let opening = false
  const indexes = new WeakMap<HTMLElement, ChapterPosition>()
  function bodyIndex(el: HTMLElement) {
    let index = indexes.get(el)
    if (!index) {
      index = new ChapterPosition(el)
      indexes.set(el, index)
    }
    return index
  }

  function invalidate() {
    ++openSeq
    cancelScrollAnimation(scroller.value)
    opening = false
    loadingMore.value = false
    loadingPrev.value = false
  }
  watch(d.active, active => { if (!active) invalidate() }, { flush: 'sync' })

  function seek(pos: number) {
    const s = scroller.value
    const el = segRefs.get(d.curIndex.value)
    if (!s || !el) return
    cancelScrollAnimation(s)
    const range = pos > 0 ? bodyIndex(el).rangeAt(pos) : null
    const target = (range && firstRect(range)) || el.getBoundingClientRect()
    s.scrollTop += target.top - s.getBoundingClientRect().top
    observedTop = s.scrollTop
    menuScrollStart = null
    d.curPos.value = Math.max(0, Math.min(10000, pos))
    d.scheduleSave()
    checkLoadMore()
    schedulePrepend()
  }

  function reveal(range: Range) {
    const s = scroller.value
    const rect = firstRect(range)
    if (!s || !s.contains(range.commonAncestorContainer) || !rect) return
    cancelScrollAnimation(s)
    s.scrollTop += rect.top - s.getBoundingClientRect().top
    onScroll()
  }

  async function openScroll(index: number, pos = 0) {
    invalidate()
    const seq = openSeq
    opening = true
    prevFailed = -1
    segments.value = [{ index, title: d.chapters.value[index]?.title ?? '', paras: [], loading: true }]
    const seg = await d.loadSegment(index)
    if (seq !== openSeq) return
    segments.value = [seg]
    d.curIndex.value = index
    d.curPos.value = pos
    await nextTick()
    if (seq !== openSeq) return
    const el = segRefs.get(index)
    if (el) {
      indexes.get(el)?.dispose()
      indexes.delete(el)
    }
    opening = false
    seek(pos)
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
    if (opening || !s || !s.clientHeight || !d.active()) return
    if (s.scrollTop < s.clientHeight) void prependPrev()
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
    const seq = openSeq
    loadingPrev.value = true
    try {
      const seg = await d.loadSegment(prev)
      if (seq !== openSeq) return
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
      if (seq !== openSeq || !s || !anchor || segments.value[0]?.index !== first.index || !d.active()) return
      const offset = anchor.getBoundingClientRect().top
      segments.value.unshift(seg)
      await nextTick()
      if (seq !== openSeq) return
      s.scrollTop += anchor.getBoundingClientRect().top - offset
      schedulePrepend()
      scheduleTrim()
      if (prev > 0 && !d.isCached(prev - 1)) d.preload(prev - 1)
    } finally {
      if (seq === openSeq) loadingPrev.value = false
    }
  }

  async function appendNext() {
    const last = segments.value[segments.value.length - 1]
    if (!last || last.loading || last.error || loadingMore.value) return
    const next = last.index + 1
    if (next >= d.chapters.value.length) return
    const seq = openSeq
    loadingMore.value = true
    try {
      const seg = await d.loadSegment(next)
      if (seq === openSeq && segments.value[segments.value.length - 1]?.index === last.index) {
        segments.value.push(seg)
        scheduleTrim()
        d.prefetch(next)
      }
    } finally {
      if (seq === openSeq) {
        loadingMore.value = false
        nextTick(checkLoadMore)
      }
    }
  }

  let scrollerCheckTimer: ReturnType<typeof setTimeout> | null = null
  const scrollerObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(entries => {
          const current = segRefs.get(d.curIndex.value)
          if (!entries.some(e => e.target === current || e.target === scroller.value)) return
          const index = d.curIndex.value
          const seq = openSeq
          if (scrollerCheckTimer) clearTimeout(scrollerCheckTimer)
          scrollerCheckTimer = setTimeout(() => {
            if (seq === openSeq && index === d.curIndex.value && d.active() && !opening && !touching) {
              seek(d.curPos.value)
            }
          }, 100)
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
      const boundary = segments.value[Math.max(KEEP_SEGMENTS, at + 2)]
      const el = boundary && segRefs.get(boundary.index)
      if (el && el.getBoundingClientRect().top > s.getBoundingClientRect().bottom + s.clientHeight * 1.5)
        segments.value.splice(Math.max(KEEP_SEGMENTS, at + 2))
      return
    }
    const removeCount = segments.value.length - KEEP_SEGMENTS
    const anchor = segRefs.get(segments.value[removeCount].index)
    if (!anchor) return
    const offset = anchor.getBoundingClientRect().top
    if (offset > s.getBoundingClientRect().top - s.clientHeight) return
    const seq = openSeq
    segments.value.splice(0, removeCount)
    await nextTick()
    if (seq === openSeq) s.scrollTop += anchor.getBoundingClientRect().top - offset
  }

  function onTouchStart() {
    beginMenuScroll()
    cancelScrollAnimation(scroller.value)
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
    if (opening || !s || !s.clientHeight || !d.active()) return
    const last = segments.value[segments.value.length - 1]
    const el = last && segRefs.get(last.index)
    if (el && el.getBoundingClientRect().bottom < s.getBoundingClientRect().bottom + s.clientHeight * 1.5)
      void appendNext()
  }

  // 只有用户主动滚动才收起菜单。翻页定位、接上前一章和全屏切换也会产生 scroll 事件。
  let observedTop = 0
  let menuScrollStart: number | null = null
  watch(d.menuVisible, open => {
    menuScrollStart = null
    if (open) observedTop = scroller.value?.scrollTop ?? 0
  }, { flush: 'sync' })
  function beginMenuScroll() {
    // passive wheel 回调执行时，浏览器可能已经移动了视口。
    if (d.menuVisible.value && menuScrollStart === null) menuScrollStart = observedTop
  }

  function onScroll() {
    const s = scroller.value
    if (!s || opening || !d.active()) return
    const top = s.getBoundingClientRect().top
    for (let i = segments.value.length - 1; i >= 0; i--) {
      const seg = segments.value[i]
      const el = segRefs.get(seg.index)
      if (!el) continue
      const box = el.getBoundingClientRect()
      if (box.top > top + 1 && i > 0) continue
      d.curIndex.value = seg.index
      d.curPos.value = box.top >= top - 1 ? 0 : bodyIndex(el).firstPosition(rect => rect.bottom > top + 1)
      break
    }
    observedTop = s.scrollTop
    if (menuScrollStart !== null && Math.abs(observedTop - menuScrollStart) > 30) d.menuVisible.value = false
    d.scheduleSave()
    checkLoadMore()
    lastScrollAt = Date.now()
    if (s.scrollTop < s.clientHeight) schedulePrepend()
    if (trimTimer) scheduleTrim()
  }

  function scrollBy(dir: 1 | -1) {
    beginMenuScroll()
    const s = scroller.value
    if (!s) return
    animateScrollBy(s, dir * (s.clientHeight - 60))
  }

  onBeforeUnmount(() => {
    invalidate()
    for (const el of segRefs.values()) indexes.get(el)?.dispose()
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
    reveal,
    seek,
    appendNext,
    onScroll,
    onTouchStart,
    onTouchEnd,
    scrollBy,
    beginMenuScroll,
  }
}
