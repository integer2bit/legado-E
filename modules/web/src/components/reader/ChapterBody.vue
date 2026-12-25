<template>
  <h2 class="chapter-title"><template v-if="titleParts"><span v-for="(part, i) in titleParts" :key="i" :style="part.style">{{ part.text }}</span></template><template v-else>{{ seg.title }}</template></h2>

  <div v-if="seg.loading" class="center small-pad">
    <span class="spinner"></span>
  </div>

  <div v-else-if="seg.error" class="error">
    <p>加载失败：{{ seg.error }}</p>
    <el-button size="small" @click.stop="$emit('reload')">重试</el-button>
  </div>

  <template v-else>
    <template v-for="(row, i) in rows" :key="i">
      <img v-if="row.length === 1 && row[0]?.src" class="para-img full"
        :src="imageUrl(row[0].src)" :loading="scrollMode ? 'lazy' : undefined"
        alt="" @load="$emit('imgLoad')" />
      <p v-else class="para" :data-reader-para="i"><template v-for="(part, j) in row" :key="j"><img
        v-if="part.src" class="inline-img" :src="imageUrl(part.src)" alt="" @load="$emit('imgLoad')"
      /><span v-else-if="part.style || part.id" :data-reader-mark="part.id" :style="part.style">{{ part.text }}</span><template v-else>{{ part.text }}</template></template></p>
    </template>
  </template>
</template>

<script setup lang="ts">
import type { Segment } from '@/components/reader/types'
import { computed } from 'vue'
import { paragraphParts } from '@/utils/readerText'
import { createHighlighter, cssToArgb, marksOnly, parseStyle, shiftMarks, type Mark } from '@/utils/highlight'
import { useReaderConfig } from '@/stores/readerConfig'
import { resolveNoteRange, type ReaderHighlight } from './readerNotes'

const props = withDefaults(
  defineProps<{
    seg: Segment
    imgSrc: (src: string) => string
    scrollMode?: boolean
    highlights?: ReaderHighlight[]
    book?: { name?: string; origin?: string }
  }>(),
  { scrollMode: false },
)

defineEmits<{ imgLoad: []; reload: [] }>()

const cfg = useReaderConfig().config
const highlighter = computed(() => cfg.highlight && cfg.highlightRules.length
  ? createHighlighter(cfg.highlightRules, props.book ?? null) : marksOnly)
const titleParts = computed(() => highlighter.value(props.seg.title, true))
const imageUrl = (src: string) => /^(?:data:image\/|blob:)/i.test(src) ? src : props.imgSrc(src)

interface DisplayPart { text?: string; src?: string; id?: string; style?: Record<string, string> }
const rows = computed(() => {
  const chapter = props.seg.index
  const notes = (props.highlights ?? [])
    .filter(n => n.start.chapter <= chapter && n.end.chapter >= chapter)
    .flatMap(note => {
      const range = resolveNoteRange(note, props.seg)
      return range ? [{ ...note, ...range, renderStyle: note.style ? parseStyle(note.style) : { fill: cssToArgb(note.color) } }] : []
    })
  return props.seg.paras.map((para, index) => {
    const marks: Mark[] = []
    for (const [id, note] of notes.entries()) {
      if ((note.start.chapter === chapter && note.start.para > index) ||
        (note.end.chapter === chapter && note.end.para < index)) continue
      const start = note.start.chapter === chapter && note.start.para === index ? note.start.offset : 0
      const end = note.end.chapter === chapter && note.end.para === index ? note.end.offset : Infinity
      if (end > start) marks.push({ id, start, end, style: note.renderStyle })
    }
    const row: DisplayPart[] = []
    let offset = 0
    for (const part of paragraphParts(para)) {
      if (part.text === undefined) row.push(part)
      else {
        const runs = highlighter.value(part.text, false, shiftMarks(marks, offset, part.text.length))
        if (runs) for (const run of runs) row.push({ ...run, id: run.mark === undefined ? undefined : notes[run.mark]?.id })
        else row.push(part)
        offset += part.text.length
      }
    }
    return row
  })
})
</script>

<style scoped>
.chapter-title {
  display: var(--r-title-display, block);
  text-align: var(--r-title-align, left);
  font-size: var(--r-title-size, 1.4em);
  font-weight: 700;
  margin: var(--r-title-top, 0.4em) 0 var(--r-title-bottom, 1.2em);
  line-height: 1.4;
  letter-spacing: 0.02em;
}

.center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.small-pad {
  height: 120px;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.para {
  white-space: pre-line;
  margin: 0 0 var(--r-para-gap);
  text-indent: var(--r-indent);
  text-align: justify;
  word-break: break-word;
}

.para-img {
  display: block;
  max-width: 100%;
  margin: 0.5em auto;
  border-radius: 4px;
}

[data-reader-mark] { cursor: pointer }
.para span {
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.inline-img {
  max-width: 100%;
  vertical-align: middle;
}
.para-img.full {
  width: 100%;
}

.error {
  padding: 24px 0;
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 15px;
}
</style>
