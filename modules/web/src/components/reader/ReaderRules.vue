<template>
  <div class="rule-section">
    <div class="rule-heading">
      <label>网页替换净化</label><el-switch :model-value="processing.useReplaceRule"
        @update:model-value="v => updateProcessing(cfg, bookUrl, { useReplaceRule: !!v })" />
      <el-button size="small" @click="open('replace')">管理规则（{{ processing.replaceRules.length }}）</el-button>
    </div>
    <div class="rule-heading">
      <label>高亮规则</label><el-switch v-model="cfg.highlight" />
      <el-button size="small" @click="open('highlight')">管理规则（{{ cfg.highlightRules.length }}）</el-button>
    </div>
  </div>
  <el-dialog :model-value="editor !== null" append-to-body width="min(620px, 94vw)"
    :title="editor === 'replace' ? '网页替换规则' : '网页高亮规则'" @close="editor = null">
    <template v-if="editor === 'replace'">
      <p>按顺序替换本书网页正文中的文字。替换内容留空即可删除匹配文字。</p>
      <div v-for="(rule, i) in replacements" :key="i" class="rule-row">
        <el-input v-model="rule.pattern" aria-label="查找文字" placeholder="查找文字" />
        <el-input v-model="rule.replacement" aria-label="替换为" placeholder="替换为" />
        <el-button link @click="replacements.splice(i, 1)">删除</el-button>
      </div>
      <el-button @click="replacements.push({ pattern: '', replacement: '' })">添加规则</el-button>
    </template>
    <template v-else>
      <div v-for="(rule, i) in highlights" :key="rule.uuid" class="rule-row">
        <el-checkbox v-model="rule.isEnabled" aria-label="启用规则" />
        <el-input v-model="rule.pattern" :placeholder="rule.name || '高亮文字'" aria-label="高亮文字" />
        <el-checkbox v-model="rule.isRegex">正则</el-checkbox>
        <el-checkbox v-model="rule.applyToTitle">标题</el-checkbox>
        <el-checkbox v-model="rule.applyToBody">正文</el-checkbox>
        <el-color-picker :model-value="argbToHex(parseStyle(rule.style).fill) ?? undefined" show-alpha
          aria-label="高亮背景" @change="setFill(rule, $event)" />
        <el-button link @click="highlights.splice(i, 1)">删除</el-button>
      </div>
      <el-button @click="highlights.push(blankHighlightRule())">添加规则</el-button>
      <el-button @click="file?.click()">导入阅读规则 JSON</el-button>
      <input ref="file" type="file" hidden accept="application/json,.json" @change="importRules" />
    </template>
    <template #footer>
      <el-button @click="editor = null">取消</el-button><el-button type="primary" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { processingFor, updateProcessing, useReaderConfig } from '@/stores/readerConfig'
import {
  argbToHex, blankHighlightRule, cssToArgb, highlightRuleError, mergeImported,
  normalizeHighlightRules, parseStyle, stringifyStyle, type HighlightRule,
} from '@/utils/highlight'

const cfg = useReaderConfig().config
const props = defineProps<{ bookUrl: string }>()
const processing = computed(() => processingFor(cfg, props.bookUrl))
const editor = ref<'replace' | 'highlight' | null>(null)
const replacements = ref<typeof cfg.replaceRules>([])
const highlights = ref<HighlightRule[]>([])
const file = ref<HTMLInputElement>()
function open(kind: 'replace' | 'highlight') {
  if (kind === 'replace') replacements.value = processing.value.replaceRules.map(r => ({ ...r }))
  else highlights.value = cfg.highlightRules.map(r => ({ ...r }))
  editor.value = kind
}
function setFill(rule: HighlightRule, color?: string | null) {
  rule.style = stringifyStyle({ ...parseStyle(rule.style), fill: cssToArgb(color) })
}
async function importRules(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  input.value = ''
  if (!selected) return
  try {
    const rules = normalizeHighlightRules(JSON.parse(await selected.text()))
    if (!rules.length) throw new Error()
    highlights.value = mergeImported(highlights.value, rules)
  } catch { ElMessage.error('未找到有效的高亮规则') }
}
function save() {
  if (editor.value === 'replace') updateProcessing(cfg, props.bookUrl, { replaceRules: replacements.value.filter(r => r.pattern) })
  else {
    const rules = highlights.value.filter(r => r.pattern)
    if (rules.some(r => highlightRuleError(r))) {
      ElMessage.error('正则表达式无效或会匹配空文本')
      return
    }
    cfg.highlightRules = rules.map((rule, order) => ({ ...rule, order }))
  }
  editor.value = null
}
</script>
<style scoped>
.rule-section { display: grid; gap: 14px }
.rule-heading, .rule-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap }
.rule-heading label { min-width: 96px; font-size: 13px; opacity: .75 }
.rule-row { margin-bottom: 12px }
.rule-row .el-input { flex: 1; min-width: 110px }
.rule-row .el-checkbox { margin-right: 0 }
</style>
