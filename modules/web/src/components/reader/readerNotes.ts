import { computed, inject, onMounted, onUnmounted, provide, shallowRef, watch, type ComputedRef, type InjectionKey } from 'vue'
import { legado_http_entry_point } from '@/api/api'
import type { BookChapter } from '@/book'
import type { NoteQuote } from './noteRange'
import { uuid } from '@/utils/highlight'
export { resolveNoteRange } from './noteRange'

export interface ReaderPosition {
  chapter: number
  para: number
  offset: number
  length?: number
}
export interface ReaderHighlight {
  id: string
  text: string
  style?: string
  quotes?: NoteQuote[]
  start: ReaderPosition
  end: ReaderPosition
  color: string
}
interface Anchor extends ReaderPosition {
  url: string
  title: string
}
type Kind = 'bookmark' | 'highlight'
export interface ReaderNote {
  id: string
  style?: string
  quotes?: (NoteQuote & { start: Anchor; end: Anchor })[]
  kind: Kind
  start: Anchor
  end: Anchor
  text: string
  comment: string
  color: string
}
export const noteColors = [
  { label: '金黄', value: '#f5cb5180' },
  { label: '青绿', value: '#59bc8880' },
  { label: '天蓝', value: '#6eaffe80' },
  { label: '粉红', value: '#ef91ab80' },
]

function isAnchor(a: Anchor | undefined) {
  return !!a && [a.chapter, a.para, a.offset].every(n => Number.isSafeInteger(n) && n >= 0)
    && typeof a.url === 'string' && typeof a.title === 'string'
}

function load(key: string): ReaderNote[] {
  if (!key) return []
  const data: unknown = JSON.parse(localStorage.getItem(key) || '[]')
  if (!Array.isArray(data)) throw new Error('笔记格式错误')
  return data.filter((n): n is ReaderNote => n && typeof n.id === 'string' &&
    ['bookmark', 'highlight'].includes(n.kind) && isAnchor(n.start) && isAnchor(n.end) &&
    typeof n.text === 'string' && typeof n.comment === 'string' && typeof n.color === 'string')
}

function createNotes(bookUrl: () => string, catalog: () => BookChapter[]) {
  const scope = computed(() => bookUrl() ? 'reader-notes:v1:' + JSON.stringify([legado_http_entry_point, bookUrl()]) : '')
  const stored = shallowRef<ReaderNote[]>([])
  function refresh() {
    try { stored.value = load(scope.value) }
    catch { stored.value = []; ElMessage.error('无法读取本书的本地笔记') }
  }
  watch(scope, refresh, { immediate: true, flush: 'sync' })
  function onStorage(event: StorageEvent) {
    if (event.key === scope.value || event.key === null) refresh()
  }
  onMounted(() => window.addEventListener('storage', onStorage))
  onUnmounted(() => window.removeEventListener('storage', onStorage))

  function update(fn: (data: ReaderNote[]) => ReaderNote[]) {
    if (!scope.value) return false
    try {
      const data = fn(load(scope.value))
      localStorage.setItem(scope.value, JSON.stringify(data))
      stored.value = data
      return true
    } catch { ElMessage.error('笔记保存失败，请检查浏览器存储空间'); return false }
  }
  function anchor(pos: ReaderPosition): Anchor {
    const ch = catalog()[pos.chapter]
    return { ...pos, url: ch.url, title: ch.title }
  }
  function resolve(a: Anchor) {
    const chapters = catalog()
    const prev = chapters[a.chapter]
    if (prev && prev.url === a.url && prev.title === a.title) return a.chapter
    let index = a.url ? chapters.findIndex(ch => ch.url === a.url && ch.title === a.title) : -1
    if (index < 0 && a.url) index = chapters.findIndex(ch => ch.url === a.url)
    if (index < 0) index = chapters.findIndex(ch => ch.title === a.title)
    return index
  }
  const notes = computed(() => stored.value.map(n => ({
    ...n, start: { ...n.start, chapter: resolve(n.start) }, end: { ...n.end, chapter: resolve(n.end) },
    quotes: Array.isArray(n.quotes) ? n.quotes.filter(q => q && isAnchor(q.start) && isAnchor(q.end)
      && typeof q.text === 'string' && typeof q.before === 'string' && typeof q.after === 'string').map(q => ({
        ...q, start: { ...q.start, chapter: resolve(q.start) }, end: { ...q.end, chapter: resolve(q.end) },
      })) : undefined,
  })))
  const highlights = computed<ReaderHighlight[]>(() => notes.value.filter(n =>
    n.kind === 'highlight' && n.start.chapter >= 0 && n.end.chapter >= n.start.chapter))
  function add(kind: Kind, start: ReaderPosition, end: ReaderPosition, text: string, quotes: NoteQuote[], comment = '') {
    if (!quotes.length || !catalog()[start.chapter] || !catalog()[end.chapter]) return
    const id = uuid()
    const note = { id, kind, start: anchor(start), end: anchor(end), text, comment, color: noteColors[0]!.value,
      quotes: quotes.map(q => ({ ...q, start: anchor(q.start), end: anchor(q.end) })) }
    if (update(data => [note, ...data])) return note
  }
  const edit = (id: string, comment: string, color: string, style?: string) =>
    update(data => data.map(n => n.id === id ? { ...n, comment, color, style } : n))
  const remove = (id: string) => update(data => data.filter(n => n.id !== id))
  return { scope, notes, highlights, add, edit, remove }
}

export interface ReaderNotes {
  scope: ComputedRef<string>
  notes: ComputedRef<ReaderNote[]>
  highlights: ComputedRef<ReaderHighlight[]>
  add(kind: Kind, start: ReaderPosition, end: ReaderPosition, text: string, quotes: NoteQuote[], comment?: string): ReaderNote | undefined
  edit(id: string, comment: string, color: string, style?: string): boolean
  remove(id: string): boolean
}
const notesKey: InjectionKey<ReaderNotes> = Symbol('readerNotes')
export function provideReaderNotes(bookUrl: () => string, catalog: () => BookChapter[]) {
  const notes = createNotes(bookUrl, catalog)
  provide(notesKey, notes)
  return notes
}
export function useReaderNotes() {
  const notes = inject(notesKey)
  if (!notes) throw new Error('阅读笔记尚未初始化')
  return notes
}
