import { shallowRef } from 'vue'
import type { BookProcessing, ReaderConfig } from '@/stores/readerConfig'

type Part = { text: string; src?: never } | { src: string; text?: never }
const parsed = new Map<string, Part[]>()

/** 只提取文字、换行和图片地址，不将书源 HTML 插入页面。 */
export function paragraphParts(input: string): Part[] {
  if (!/[<&]/.test(input)) return [{ text: input }]
  const hit = parsed.get(input)
  if (hit) return hit
  const parts: Part[] = []
  const append = (text: string) => {
    const last = parts[parts.length - 1]
    if (last?.text !== undefined) last.text += text
    else if (text) parts.push({ text })
  }
  const template = document.createElement('template')
  template.innerHTML = input
  function visit(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) append(node.textContent ?? '')
    if (!(node instanceof Element)) return
    switch (node.localName) {
      case 'img': {
        const src = node.getAttribute('src')?.trim()
        if (src && !/^(?:javascript:|vbscript:|data:(?!image\/))/i.test(src)) parts.push({ src })
        break
      }
      case 'br': append('\n'); break
      case 'script': case 'style': case 'iframe': case 'template': break
      default:
        if (['div', 'p'].includes(node.localName) && parts.length && !parts[parts.length - 1]?.text?.endsWith('\n')) append('\n')
        node.childNodes.forEach(visit)
    }
  }
  template.content.childNodes.forEach(visit)
  if (parsed.size >= 1800) parsed.clear()
  parsed.set(input, parts)
  return parts
}

export function paragraphText(input: string) {
  return paragraphParts(input).map(part => part.text ?? '').join('')
}

type Convert = (text: string) => string
const converters = shallowRef<Partial<Record<1 | 2, Convert>>>({})
const pending = new Map<number, Promise<void>>()

export function loadChinese(mode: ReaderConfig['chinese']): Promise<void> {
  if (!mode || converters.value[mode]) return Promise.resolve()
  const existing = pending.get(mode)
  if (existing) return existing
  const task = (mode === 1 ? import('opencc-js/t2cn') : import('opencc-js/cn2t'))
    .then(({ Converter }) => {
      const convert = Converter(mode === 1 ? { from: 't', to: 'cn' } : { from: 'cn', to: 't' })
      converters.value = { ...converters.value, [mode]: convert }
    }).finally(() => pending.delete(mode))
  pending.set(mode, task)
  return task
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function processReaderParas(
  rawParas: string[], title: string, chinese: ReaderConfig['chinese'], processing: BookProcessing,
): string[] {
  const convert = chinese ? converters.value[chinese] : undefined
  const rules = processing.useReplaceRule ? processing.replaceRules.filter(rule => rule.pattern) : []
  const compact = (s: string) => s.replace(/\s+/g, '')
  const start = processing.removeSameTitle && rawParas.length && compact(paragraphText(rawParas[0]!)) === compact(title) ? 1 : 0
  if (!processing.reSegment && !convert && !rules.length) return start ? rawParas.slice(start) : rawParas

  let text = ''
  const output: string[] = []
  function flushText() {
    if (!text) return
    if (convert) text = convert(text)
    if (processing.reSegment) text = text.replace(/([。！？!?…]+[”’」』】）]*)/gu, '$1\n')
    for (const rule of rules) text = text.split(rule.pattern).join(rule.replacement)
    output.push(escape(text))
    text = ''
  }
  for (let i = start; i < rawParas.length; i++) {
    if (i > start) text += '\n'
    for (const part of paragraphParts(rawParas[i]!)) {
      if (part.src !== undefined) {
        flushText()
        output.push('<img src="' + escape(part.src).replace(/"/g, '&quot;') + '">')
      } else text += part.text
    }
  }
  flushText()
  return output.join('').split(/\n+/).map(line => line.trim()).filter(Boolean)
}
