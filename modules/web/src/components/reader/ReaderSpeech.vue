<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useReaderConfig } from '@/stores/readerConfig'
import { paragraphText } from '@/utils/readerText'
import type { Segment } from './types'

const props = defineProps<{
  modelValue: boolean
  chapter: number
  chapterCount: number
  loadSegment: (index: number) => Promise<Segment>
  goChapter: (index: number) => Promise<void>
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  position: [value: { chapter: number; paragraph: number } | null]
}>()

const config = useReaderConfig().config
const synth = typeof window !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'
  ? window.speechSynthesis : undefined
const voices = shallowRef<SpeechSynthesisVoice[]>([])
const state = ref<'idle' | 'loading' | 'playing' | 'paused'>('idle')
const error = ref('')
const text = ref('')
const options = ref(false)
const sleepMinutes = ref(0)
const remaining = ref(0)
let sleepTimer: ReturnType<typeof setInterval> | undefined
let deadline = 0
let generation = 0
let segment: Segment | undefined
let chapter = -1
let paragraph = 0
let offset = 0
let utterance: SpeechSynthesisUtterance | undefined
let startTimer: ReturnType<typeof setTimeout> | undefined

function refreshVoices() {
  voices.value = synth?.getVoices() ?? []
}
onMounted(() => {
  refreshVoices()
  synth?.addEventListener('voiceschanged', refreshVoices)
})

function clearSleep() {
  clearInterval(sleepTimer)
  sleepTimer = undefined
  sleepMinutes.value = remaining.value = deadline = 0
}
function syncSleep() {
  if (deadline) remaining.value = Math.max(0, deadline - Date.now())
  deadline = state.value === 'playing' && remaining.value ? Date.now() + remaining.value : 0
  if (!remaining.value && sleepMinutes.value) stop()
}
watch(state, syncSleep, { flush: 'sync' })
function setSleep(minutes: number) {
  clearSleep()
  sleepMinutes.value = minutes
  if (!minutes) return
  remaining.value = minutes * 60000
  syncSleep()
  sleepTimer = setInterval(syncSleep, 1000)
}
const sleepLabel = computed(() => {
  const seconds = Math.ceil(remaining.value / 1000)
  return seconds ? `剩余 ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '定时停止'
})

function cancelAudio() {
  generation++
  clearTimeout(startTimer)
  if (utterance) {
    utterance.onend = utterance.onerror = utterance.onstart = utterance.onboundary = null
    utterance = undefined
    synth?.cancel()
  }
}
function stop() {
  cancelAudio()
  clearSleep()
  state.value = 'idle'
  segment = undefined
  chapter = -1
  paragraph = offset = 0
  text.value = error.value = ''
  emit('position', null)
}
function fail(message: string) {
  cancelAudio()
  state.value = 'paused'
  error.value = message
}

// Short utterances keep long paragraphs playable on mobile speech engines.
function speakChunk(token: number) {
  if (generation !== token || !synth) return
  const source = text.value
  const start = offset
  const slice = source.slice(start, start + 160)
  const punctuation = /[。！？；.!?;\n]/.exec(slice)
  let end = start + (punctuation ? punctuation.index + 1 : slice.length)
  if (end < source.length && /[\uD800-\uDBFF]/.test(source[end - 1]!)) end++
  const chunk = source.slice(start, end)
  const speech = new SpeechSynthesisUtterance(chunk)
  const list = voices.value
  speech.voice = list.find(v => v.name === config.ttsVoice)
    ?? list.find(v => /^zh/i.test(v.lang)) ?? list.find(v => v.default) ?? list[0] ?? null
  speech.lang = speech.voice?.lang || 'zh-CN'
  speech.rate = config.ttsRate || 1
  utterance = speech
  const current = () => token === generation && utterance === speech
  speech.onstart = () => {
    if (!current()) return
    clearTimeout(startTimer)
    state.value = 'playing'
  }
  speech.onboundary = event => {
    if (current() && event.charIndex < chunk.length) offset = start + event.charIndex
  }
  speech.onend = () => {
    if (!current()) return
    clearTimeout(startTimer)
    utterance = undefined
    offset = end
    if (end < source.length) speakChunk(token)
    else void move(chapter, paragraph + 1)
  }
  speech.onerror = event => {
    if (current()) fail(`朗读失败（${event.error}），请检查系统语音或更换语音后重试。`)
  }
  startTimer = setTimeout(() => {
    if (current()) fail('语音引擎未响应，请检查系统语音后重试。')
  }, 10000)
  try {
    synth.speak(speech)
  } catch {
    fail('无法启动朗读，请检查浏览器的语音权限。')
  }
}

async function move(index: number, para: number, charOffset = 0, direction = 1) {
  cancelAudio()
  const token = generation
  state.value = 'loading'
  error.value = ''
  try {
    while (index >= 0 && index < props.chapterCount && token === generation) {
      chapter = index
      paragraph = para
      offset = charOffset
      if (segment?.index !== index || segment.error) {
        const loaded = await props.loadSegment(index)
        if (token !== generation) return
        segment = loaded
      }
      if (segment.error) return fail(`章节加载失败：${segment.error}`)
      if (index !== props.chapter) {
        await props.goChapter(index)
        if (token !== generation) return
      }
      para = direction < 0 ? Math.min(para, segment.paras.length - 1) : Math.max(para, 0)
      for (; para >= 0 && para < segment.paras.length; para += direction) {
        const source = paragraphText(segment.paras[para]!)
        if (!source.trim()) {
          charOffset = 0
          continue
        }
        paragraph = para
        offset = Math.max(0, Math.min(charOffset, source.length - 1))
        text.value = source
        emit('position', { chapter, paragraph })
        refreshVoices()
        if (!synth) return fail('当前浏览器不支持语音朗读。')
        speakChunk(token)
        return
      }
      if (direction < 0 && index === 0) {
        // Stay on the first readable paragraph at the beginning of the book.
        direction = 1
        para = 0
      } else {
        index += direction
        para = direction < 0 ? Infinity : 0
      }
      charOffset = 0
    }
    if (token === generation) stop()
  } catch {
    if (token === generation) fail('无法读取本章，请重试。')
  }
}

function visibleParagraph() {
  const nodes = document.querySelectorAll<HTMLElement>(
    `[data-reader-chapter="${props.chapter}"] [data-reader-para]`,
  )
  for (const node of nodes) {
    const range = document.createRange()
    range.selectNodeContents(node)
    if (Array.from(range.getClientRects()).some(r =>
      r.height > 0 && r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
    )) return Number(node.dataset.readerPara) || 0
  }
  return 0
}

function startAt(index: number, para: number, charOffset = 0) {
  emit('update:modelValue', true)
  void move(index, para, charOffset)
}
function toggle() {
  if (state.value === 'playing' || state.value === 'loading') {
    cancelAudio()
    state.value = 'paused'
  } else if (state.value === 'paused') {
    void move(chapter, paragraph, offset)
  } else {
    startAt(props.chapter, visibleParagraph())
  }
}

watch(() => props.chapter, index => {
  if (state.value !== 'idle' && index !== chapter) stop()
})
watch(() => [config.ttsRate, config.ttsVoice], () => {
  if (utterance) void move(chapter, paragraph, offset)
})
onBeforeUnmount(() => {
  synth?.removeEventListener('voiceschanged', refreshVoices)
  stop()
})
function startVisible() {
  if (state.value === 'idle') startAt(props.chapter, visibleParagraph())
}
defineExpose({ startAt, startVisible, stop })
</script>

<template>
  <section v-if="modelValue" class="speech-panel" aria-label="朗读控制" @click.stop>
    <header>
      <strong>朗读</strong>
      <button type="button" @click="emit('update:modelValue', false)">收起</button>
    </header>
    <p :role="error ? 'alert' : undefined">{{ !synth ? '当前浏览器不支持语音朗读。' : error || (state === 'loading' ? '正在准备…' : text || '从当前段落开始朗读') }}</p>
    <div class="controls">
      <button :disabled="state === 'idle'" @click="move(chapter, paragraph - 1, 0, -1)">上一段</button>
      <button :disabled="!synth" class="primary" @click="toggle">
        {{ state === 'idle' ? '开始朗读' : state === 'paused' ? (error ? '重试' : '继续') : '暂停' }}
      </button>
      <button :disabled="state === 'idle'" @click="move(chapter, paragraph + 1)">下一段</button>
      <button :disabled="state === 'idle'" @click="stop">停止</button>
      <button :aria-expanded="options" @click="options = !options">设置</button>
    </div>
    <div v-if="options" class="options">
      <label>语音
        <select v-model="config.ttsVoice">
          <option value="">自动（中文优先）</option>
          <option v-for="v in voices" :key="v.voiceURI" :value="v.name">{{ v.name }}（{{ v.lang }}）</option>
        </select>
      </label>
      <label>语速 {{ (config.ttsRate || 1).toFixed(1) }}×
        <input v-model.number="config.ttsRate" type="range" min="0.5" max="3" step="0.1">
      </label>
      <label>{{ sleepLabel }}
        <select :value="sleepMinutes" @change="setSleep(Number(($event.target as HTMLSelectElement).value))">
          <option value="0">不开启</option>
          <option v-for="m in [15, 30, 60, 90]" :key="m" :value="m">{{ m }} 分钟</option>
        </select>
      </label>
    </div>
  </section>
</template>

<style scoped>
.speech-panel {
  position: fixed;
  z-index: 50;
  bottom: calc(12px + env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: min(480px, calc(100vw - 20px));
  box-sizing: border-box;
  padding: 12px 16px;
  border-radius: 12px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-overlay);
  box-shadow: var(--el-box-shadow);
}
header, .controls, label {
  display: flex;
  align-items: center;
  gap: 8px;
}
header, label { justify-content: space-between; }
p {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  margin: 8px 0;
}
.controls { flex-wrap: wrap; }
button, select {
  font: inherit;
  color: inherit;
  background: var(--el-fill-color-light);
  border: 0;
  border-radius: 6px;
  padding: 5px 8px;
}
button { cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
.primary { background: var(--el-color-primary); color: white; }
.options { margin-top: 12px; display: grid; gap: 8px; }
select, input { width: 64%; min-width: 0; }
</style>
