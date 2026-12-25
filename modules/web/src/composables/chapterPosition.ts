// Text and images share a document-order coordinate across both reader layouts.
export class ChapterPosition {
  private runs: { node: Node; start: number }[] = []
  private length = 0
  private range = document.createRange()

  private dirty = true
  private observer = new MutationObserver(() => { this.dirty = true })

  constructor(private root: HTMLElement) {
    this.observer.observe(root, { childList: true, characterData: true, subtree: true })
  }

  dispose() {
    this.observer.disconnect()
  }

  private refresh() {
    if (!this.observer.takeRecords().length && !this.dirty) return
    this.dirty = false
    this.runs.length = 0
    this.length = 0
    const walker = document.createTreeWalker(this.root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node instanceof Element) {
          if (node.matches('.chapter-title,.error,.center,script,style')) return NodeFilter.FILTER_REJECT
          return node.tagName === 'IMG' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        }
        return node.textContent?.length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      },
    })
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      this.runs.push({ node, start: this.length })
      this.length += node instanceof Text ? node.length : 1
    }
  }

  private at(offset: number) {
    let lo = 0
    let hi = this.runs.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1
      if (this.runs[mid].start <= offset) lo = mid
      else hi = mid
    }
    const run = this.runs[lo]
    if (!run) return null
    if (run.node instanceof Text) {
      this.range.setStart(run.node, offset - run.start)
      this.range.setEnd(run.node, offset - run.start + 1)
    } else this.range.selectNode(run.node)
    return this.range
  }

  rangeAt(pos: number) {
    this.refresh()
    return this.at(Math.min(this.length - 1, Math.round(Math.max(0, pos) * this.length / 10000)))
  }

  firstPosition(matches: (r: DOMRect) => boolean) {
    this.refresh()
    let lo = 0
    let hi = this.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      const rect = firstRect(this.at(mid)!)
      if (rect && matches(rect)) hi = mid
      else lo = mid + 1
    }
    return this.length ? lo * 10000 / this.length : 0
  }
}

export function firstRect(range: Range) {
  const rects = range.getClientRects()
  for (let i = 0; i < rects.length; i++) {
    if (rects[i].height) return rects[i]
  }
  return null
}
