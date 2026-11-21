import { customFontName } from '@/stores/readerConfig'

export interface UserFont {
  id: string
  name: string
}

interface FontRecord extends UserFont {
  blob: Blob
}

const DB_NAME = 'legado-web'
const DB_VERSION = 1
const STORE = 'fonts'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode)
        const req = fn(t.objectStore(STORE))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
        t.oncomplete = () => db.close()
      }),
  )
}

export async function listFonts(): Promise<UserFont[]> {
  const rows = await tx<FontRecord[]>('readonly', store => store.getAll())
  return rows.map(({ id, name }) => ({ id, name }))
}

export async function uploadFont(file: File): Promise<UserFont> {
  const name = file.name.replace(/\.[^.]+$/, '') || '自定义字体'
  const id = Date.now().toString(36)
  await tx('readwrite', store => store.put({ id, name, blob: file } as FontRecord))
  return { id, name }
}

export async function removeFont(id: string): Promise<void> {
  await tx('readwrite', store => store.delete(id))
}

const loaded = new Set<string>()

/** 把用户字体注册成 FontFace；已经注册过时直接返回 true */
export async function loadCustomFont(id: string): Promise<boolean> {
  const family = customFontName(id)
  if (loaded.has(id)) return true
  try {
    const rec = await tx<FontRecord | undefined>('readonly', store => store.get(id))
    if (!rec?.blob) return false
    const url = URL.createObjectURL(rec.blob)
    const face = new FontFace(family, `url("${url}")`)
    await face.load()
    document.fonts.add(face)
    loaded.add(id)
    return true
  } catch {
    return false
  }
}
