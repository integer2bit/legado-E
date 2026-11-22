import type { BookChapter } from '@/book'

/** 目录项：chapter 是章节，pos 是它在完整目录数组里的下标（翻页/滚动都用这个下标） */
export interface TocEntry {
  chapter: BookChapter
  pos: number
}
