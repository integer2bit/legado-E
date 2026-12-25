import { computed, markRaw } from 'vue'
import API from '@api'
import type { BookChapter } from '@/book'
import type { Segment } from '@/components/reader/types'
import { processingFor, type ReaderConfig } from '@/stores/readerConfig'
import { paragraphParts, processReaderParas } from '@/utils/readerText'

export function useReaderContent(
  bookUrl: () => string,
  catalog: () => BookChapter[],
  cfg: ReaderConfig,
  isComic: () => boolean,
) {
  const cache = new Map<number, Segment>()
  const pending = new Map<number, Promise<Segment>>()

  function loadSegment(index: number): Promise<Segment> {
    const cached = cache.get(index)
    if (cached) return Promise.resolve(cached)
    const loading = pending.get(index)
    if (loading) return loading
    const chapter = catalog()[index]
    const title = chapter?.title ?? ''
    if (!chapter) return Promise.resolve({ index, title, paras: [], error: '章节不存在' })

    const task: Promise<Segment> = API.getBookContent(bookUrl(), chapter.index)
      .then(({ data }) => {
        if (!data.isSuccess) return { index, title, paras: [], error: data.errorMsg || '加载失败' }
        const raw = String(data.data ?? '').split(/\n+/).map(line => line.trim()).filter(Boolean)
        const paragraphs = computed(() => isComic() ? raw : processReaderParas(raw, title, cfg.chinese, processingFor(cfg, bookUrl())))
        const segment = markRaw({
          index,
          title,
          sourceLength: raw.reduce((length, line) =>
            paragraphParts(line).reduce((sum, part) => sum + (part.text?.length ?? 1), length), 0),
          get paras() { return paragraphs.value },
        })
        return segment
      })
      .then((segment: Segment) => {
        // 预读失败时，正式打开该章会重新请求。旧响应不能覆盖手动刷新后的正文。
        if (!segment.error && pending.get(index) === task) {
          cache.set(index, segment)
          const oldest = cache.keys().next().value
          if (cache.size > 12 && oldest !== undefined) cache.delete(oldest)
        }
        return segment
      })
      .catch((error: Error) => ({ index, title, paras: [], error: error.message || '加载失败' }))
      .finally(() => {
        if (pending.get(index) === task) pending.delete(index)
      })
    pending.set(index, task)
    return task
  }

  function invalidate(index: number) {
    cache.delete(index)
    pending.delete(index)
  }

  function preload(index: number) {
    if (index >= 0 && index < catalog().length && !cache.has(index)) void loadSegment(index)
  }

  function prefetch(index: number) {
    if (!cache.has(index)) return
    preload(index + 1)
    preload(index + 2)
  }

  return { loadSegment, isCached: (index: number) => cache.has(index), preload, prefetch, invalidate }
}
