import type { Segment } from './types'
import type { ReaderPosition } from './readerNotes'
import { paragraphText } from '@/utils/readerText'

export interface NoteQuote {
  start: ReaderPosition
  end: ReaderPosition
  text: string
  before: string
  after: string
}

interface AnchoredRange {
  start: ReaderPosition
  end: ReaderPosition
  text: string
  quotes?: NoteQuote[]
}

const compact = (text: string) => text.replace(/\s+/gu, '')
const indexes = new WeakMap<string[], { rows: string[]; offsets: number[]; text: string }>()

/** A quote is matched in the rendered chapter without layout whitespace. */
export function resolveNoteRange(note: AnchoredRange, seg: Segment) {
  const quote = note.quotes?.find(q => q.start.chapter === seg.index)
  if (!quote && (note.quotes?.length || note.start.chapter !== seg.index || note.end.chapter !== seg.index)) return
  const wanted = compact(quote?.text ?? note.text)
  if (!wanted || !seg.paras.length) return
  let index = indexes.get(seg.paras)
  if (!index) {
    const offsets: number[] = []
    let length = 0
    const rows = seg.paras.map(paragraphText)
    const text = rows.map(row => {
      offsets.push(length)
      const key = compact(row)
      length += key.length
      return key
    }).join('')
    index = { rows, offsets, text }
    indexes.set(seg.paras, index)
  }
  const { rows, offsets, text } = index
  const old = quote?.start ?? note.start
  const preferred = (offsets[old.para] ?? 0) + compact(rows[old.para]?.slice(0, old.offset) ?? '').length
  const before = compact(quote?.before ?? '')
  const after = compact(quote?.after ?? '')
  let found = -1
  let best = -1
  // Context disambiguates repeated passages. Never attach an ambiguous quote to a new location.
  for (let i = text.indexOf(wanted); i >= 0; i = text.indexOf(wanted, i + 1)) {
    let score = 0
    for (let j = 1; j <= before.length && before[before.length - j] === text[i - j]; j++) score++
    for (let j = 0; j < after.length && after[j] === text[i + wanted.length + j]; j++) score++
    score = score * 2 + Number(i === preferred)
    if (score > best) { best = score; found = i }
    else if (score === best) found = -1
  }
  if (found < 0) return
  function point(i: number, end: boolean): ReaderPosition {
    // At a boundary, a starting point belongs to the next paragraph and an ending point to the previous.
    const target = end ? i - 1 : i
    let lo = 0, hi = rows.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1
      if (offsets[mid]! <= target) lo = mid
      else hi = mid
    }
    const row = rows[lo]!
    let remaining = target - offsets[lo]!
    for (let offset = 0; offset < row.length; offset++) {
      if (!/\s/u.test(row[offset]!) && remaining-- === 0) {
        return { chapter: seg.index, para: lo, offset: offset + Number(end) }
      }
    }
    return { chapter: seg.index, para: lo, offset: row.length }
  }
  return { start: point(found, false), end: point(found + wanted.length, true) }
}

/** Capture only rendered body paragraphs, excluding chapter headings and image controls. */
export function captureNoteQuotes(root: Element, range: Range, start: ReaderPosition, end: ReaderPosition) {
  const quotes: NoteQuote[] = []
  for (const para of root.querySelectorAll<HTMLElement>('[data-reader-para]')) {
    if (!range.intersectsNode(para)) continue
    const chapterEl = para.closest<HTMLElement>('[data-reader-chapter]')
    if (!chapterEl) continue
    const chapter = Number(chapterEl.dataset.readerChapter)
    const p = Number(para.dataset.readerPara)
    const row = para.textContent ?? ''
    const from = chapter === start.chapter && p === start.para ? start.offset : 0
    const to = chapter === end.chapter && p === end.para ? end.offset : row.length
    if (to <= from) continue
    const last = quotes[quotes.length - 1]
    if (last?.start.chapter === chapter) {
      last.end = { chapter, para: p, offset: to }
      last.text += '\n' + row.slice(from, to)
      last.after = row.slice(to, to + 32)
    } else quotes.push({
      start: { chapter, para: p, offset: from }, end: { chapter, para: p, offset: to },
      text: row.slice(from, to), before: row.slice(Math.max(0, from - 32), from), after: row.slice(to, to + 32),
    })
  }
  return quotes
}
