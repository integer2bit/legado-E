/** DOM offsets count UTF-16 code units, including text split by a mark or inline formatting. */
export function paragraphRange(root: HTMLElement, para: number, offset = 0, length = 1) {
  const el = root.querySelector<HTMLElement>(`[data-reader-para="${para}"]`)
  if (!el) return null
  const range = document.createRange()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  let start = Math.max(0, offset)
  while (node && start >= (node.nodeValue?.length ?? 0)) {
    start -= node.nodeValue?.length ?? 0
    node = walker.nextNode()
  }
  if (!node) {
    range.selectNodeContents(el)
    return range
  }
  range.setStart(node, start)
  let end = start + Math.max(1, length)
  while (end > (node.nodeValue?.length ?? 0)) {
    const next = walker.nextNode()
    if (!next) break
    end -= node.nodeValue?.length ?? 0
    node = next
  }
  range.setEnd(node, Math.min(end, node.nodeValue?.length ?? 0))
  return range
}
