/** 一章正文（滚动模式下同时显示多章，翻页模式下只有当前章） */
export interface Segment {
  index: number
  title: string
  /** 段落：可能包含 <img> 等 HTML */
  paras: string[]
  error?: string
  loading?: boolean
}
