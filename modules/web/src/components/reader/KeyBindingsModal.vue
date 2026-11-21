<template>
  <el-dialog
    v-model="visible"
    title="快捷键"
    width="min(520px, 94vw)"
    :close-on-click-modal="!capturing"
    :close-on-press-escape="!capturing"
  >
    <div class="rows">
      <div v-for="action in readerActions" :key="action.key" class="row">
        <div class="label">{{ action.label }}</div>
        <div class="keys">
          <el-tag
            v-for="k in value[action.key]"
            :key="k"
            size="small"
            closable
            @close="remove(action.key, k)"
          >
            {{ keyLabel(k) }}
          </el-tag>
          <el-button
            size="small"
            :type="capturing === action.key ? 'primary' : 'default'"
            @click="capturing = capturing === action.key ? null : action.key"
          >
            {{ capturing === action.key ? '请按下按键…（Esc 取消）' : '+ 添加' }}
          </el-button>
        </div>
      </div>
    </div>
    <p class="hint">
      可以组合 Ctrl / Alt / Shift。上下滚动模式下，↑ ↓ 保持浏览器原本的滚动，不会整页翻动。
    </p>
    <template #footer>
      <div class="foot">
        <el-button size="small" @click="resetAll">恢复默认</el-button>
        <el-button size="small" type="primary" @click="visible = false">完成</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  defaultKeyBindings,
  eventToKey,
  findAction,
  keyLabel,
  readerActions,
  type KeyBindings,
  type ReaderAction,
} from '@/utils/readerKeys'

const props = defineProps<{ show: boolean; value: KeyBindings }>()
const emit = defineEmits<{
  'update:show': [boolean]
  'update:value': [KeyBindings]
}>()

const visible = computed({
  get: () => props.show,
  set: v => emit('update:show', v),
})

const capturing = ref<ReaderAction | null>(null)

const update = (v: KeyBindings) => emit('update:value', v)

const remove = (action: ReaderAction, key: string) => {
  update({ ...props.value, [action]: props.value[action].filter(k => k !== key) })
}

const onCapture = (e: KeyboardEvent) => {
  if (!capturing.value) return
  e.preventDefault()
  e.stopImmediatePropagation()
  if (e.key === 'Escape') {
    capturing.value = null
    return
  }
  const key = eventToKey(e)
  if (!key) return
  const action = capturing.value
  capturing.value = null
  const next: KeyBindings = { ...props.value }
  const owner = findAction(next, key)
  if (owner === action) return
  if (owner) {
    next[owner] = next[owner].filter(k => k !== key)
    ElMessage.info(
      `「${keyLabel(key)}」已从「${readerActions.find(a => a.key === owner)?.label}」移到这里`,
    )
  }
  next[action] = [...next[action], key]
  update(next)
}

watch(capturing, v => {
  if (v) window.addEventListener('keydown', onCapture, true)
  else window.removeEventListener('keydown', onCapture, true)
})

watch(
  () => props.show,
  v => {
    if (!v) capturing.value = null
  },
)

onBeforeUnmount(() => window.removeEventListener('keydown', onCapture, true))

const resetAll = () => {
  update(defaultKeyBindings())
  ElMessage.success('已恢复默认快捷键')
}
</script>

<style scoped>
.rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.label {
  width: 72px;
  flex-shrink: 0;
  font-size: 14px;
  line-height: 24px;
}

.keys {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  min-height: 24px;
}

.hint {
  font-size: 12px;
  color: var(--app-text-3);
  margin: 14px 0 0;
}

.foot {
  display: flex;
  justify-content: space-between;
}
</style>
