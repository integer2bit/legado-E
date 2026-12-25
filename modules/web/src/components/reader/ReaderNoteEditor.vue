<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBookStore } from '@/store/bookStore'
import { useReaderConfig } from '@/stores/readerConfig'
import { argbToHex, blankHighlightRule, cssToArgb, parseStyle, styleToCss, stringifyStyle, type HighlightStyle } from '@/utils/highlight'
import { noteColors, useReaderNotes, type ReaderNote } from './readerNotes'

const props = defineProps<{ note: ReaderNote }>()
const emit = defineEmits<{ close: [] }>()
const notes = useReaderNotes()
const cfg = useReaderConfig().config
const book = useBookStore()
const comment = ref(props.note.comment)
const style = ref<HighlightStyle>(props.note.style ? parseStyle(props.note.style) : { fill: cssToArgb(props.note.color) })
const quote = ref<HTMLElement>()
const createRule = ref(false)
const pattern = ref(props.note.text)
const allBooks = ref(false)
const underline = computed({
  get: () => !!style.value.underline,
  set: value => { style.value.underline = value ? { kind: 'SOLID' } : undefined },
})
const deleting = ref(false)
const shapes = [
  ['RECTANGLE', '色块'], ['ROUNDED', '圆角'], ['MARKER', '马克笔'],
  ['HALF', '半高'], ['BASELINE', '底线'], ['PILL', '胶囊'],
] as const
function save() {
  const rule = createRule.value ? {
    ...blankHighlightRule(), name: pattern.value.slice(0, 20), pattern: pattern.value,
    scope: allBooks.value ? null : book.readingBook.name, order: cfg.highlightRules.length,
    style: stringifyStyle(style.value),
  } : undefined
  if (rule && (!rule.pattern.trim() || (!allBooks.value && !rule.scope))) return
  if (!notes.edit(props.note.id, comment.value, argbToHex(style.value.fill) ?? props.note.color,
    props.note.kind === 'highlight' ? stringifyStyle(style.value) : undefined)) return
  if (rule) {
    cfg.highlightRules = [...cfg.highlightRules, rule]
    ElMessage.success(cfg.highlight ? '已添加高亮规则' : '已保存规则，可在阅读设置中启用高亮')
  }
  emit('close')
}
function remove() {
  if (notes.remove(props.note.id)) emit('close')
}
async function copy() {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(props.note.text)
    else {
      const selection = window.getSelection()
      if (!selection || !quote.value) throw new Error()
      selection.selectAllChildren(quote.value)
      if (!document.execCommand('copy')) throw new Error()
      selection.removeAllRanges()
    }
    ElMessage.success('已复制')
  } catch { ElMessage.warning('请选中原文，使用系统复制功能') }
}
</script>

<template>
  <el-dialog :model-value="true" :title="note.kind === 'highlight' ? '编辑标注' : '编辑书签'"
    width="min(440px, 92vw)" :append-to-body="false" @close="emit('close')">
    <blockquote><span ref="quote" :style="note.kind === 'highlight' ? styleToCss(style) : undefined">{{ note.text }}</span></blockquote>
    <el-input v-model="comment" type="textarea" placeholder="添加备注" aria-label="备注" />
    <template v-if="note.kind === 'highlight'">
      <div class="controls">
        <span>背景</span>
        <button v-for="option in noteColors" :key="option.value" class="swatch" :title="option.label"
          :aria-label="option.label" :aria-pressed="style.fill === cssToArgb(option.value)"
          :style="{ backgroundColor: option.value }" @click="style.fill = cssToArgb(option.value)"></button>
        <el-color-picker show-alpha :model-value="argbToHex(style.fill) ?? undefined" aria-label="自定义背景色"
          @change="style.fill = cssToArgb($event)" />
        <el-select :model-value="style.fillShape ?? 'RECTANGLE'" size="small" aria-label="填充样式" style="width:90px"
          @update:model-value="style.fillShape = $event">
          <el-option v-for="[value,label] in shapes" :key="value" :value="value" :label="label" />
        </el-select>
      </div>
      <div class="controls">
        <span>文字</span><el-color-picker show-alpha :model-value="argbToHex(style.textColor) ?? undefined" aria-label="文字颜色"
          @change="style.textColor = cssToArgb($event)" />
        <el-checkbox v-model="style.bold">粗体</el-checkbox>
        <el-checkbox v-model="style.italic">斜体</el-checkbox>
        <el-checkbox v-model="underline">下划线</el-checkbox>
      </div>
      <el-checkbox v-model="createRule">用此样式创建高亮规则</el-checkbox>
      <template v-if="createRule">
        <el-input v-model="pattern" placeholder="匹配文字" aria-label="规则匹配文字" />
        <el-checkbox v-model="allBooks">应用到所有书籍</el-checkbox>
      </template>
    </template>
    <template #footer>
      <template v-if="deleting">
        <span>删除这条{{ note.kind === 'bookmark' ? '书签' : '标注' }}？</span>
        <el-button @click="deleting = false">取消</el-button>
        <el-button type="danger" @click="remove">确认删除</el-button>
      </template>
      <template v-else>
        <el-button type="danger" plain @click="deleting = true">删除</el-button>
        <el-button @click="copy">复制</el-button>
        <el-button @click="emit('close')">关闭</el-button>
        <el-button type="primary" :disabled="createRule && !pattern.trim()" @click="save">保存</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<style scoped>
blockquote { max-height: 22vh; overflow: auto; margin: 0 0 14px; white-space: pre-wrap; overflow-wrap:anywhere; }
.controls { display: flex; align-items:center; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
.controls .el-checkbox { margin-right: 0; }
.swatch { width: 22px; height: 22px; border-radius: 50%; border: 1px solid #8885; cursor:pointer; }
.swatch[aria-pressed='true'] { outline: 1px solid currentColor; outline-offset: 2px; }
</style>