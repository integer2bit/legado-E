import type { BaseBook } from '@/book'
import router from '@/router'

export interface RecentBook {
  name: string
  author: string
  bookUrl: string
  chapterIndex: number
  chapterPos: number
  isSeachBook?: boolean
}

const RECENT_KEY = 'readingRecent'

/** 打开阅读页（沿用 BookChapter 既有的 sessionStorage 约定） */
export function openBook(
  book: BaseBook & { type?: number; originName?: string; origin?: string },
  chapterIndex = 0,
  chapterPos = 0,
  isSeachBook = false,
) {
  const recent: RecentBook = {
    name: book.name,
    author: book.author,
    bookUrl: book.bookUrl,
    chapterIndex,
    chapterPos,
    isSeachBook,
  }
  sessionStorage.setItem('bookUrl', book.bookUrl)
  sessionStorage.setItem('bookName', book.name)
  sessionStorage.setItem('bookAuthor', book.author)
  sessionStorage.setItem('bookType', String(book.type ?? 0))
  sessionStorage.setItem('bookOriginName', book.originName ?? '')
  sessionStorage.setItem('bookOrigin', book.origin ?? '')
  sessionStorage.setItem('chapterIndex', String(chapterIndex))
  sessionStorage.setItem('chapterPos', String(chapterPos))
  sessionStorage.setItem('isSeachBook', String(isSeachBook))
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
  } catch {
    /* ignore */
  }
  router.push('/chapter')
}

export function readRecent(): RecentBook | null {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return null
    const book = JSON.parse(raw) as RecentBook
    if (!book?.bookUrl || !book?.name) return null
    return book
  } catch {
    return null
  }
}

export function clearRecent() {
  try {
    localStorage.removeItem(RECENT_KEY)
  } catch {
    /* ignore */
  }
}
