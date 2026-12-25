/** 一章正文（滚动模式下同时显示多章，翻页模式下只有当前章） */
export interface Segment {
  index: number
  title: string
  /** 段落：可能包含 <img> 等 HTML */
  paras: string[]
  /** 网页排版处理前的正文长度，用于换算 APK 的字符进度。 */
  sourceLength?: number
  error?: string
  loading?: boolean
}
