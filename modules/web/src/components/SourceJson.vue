<template>
  <div class="source-json">
    <div class="json-toolbar">
      <span class="hint">序列化后的 JSON，可直接导入阅读 App</span>
      <div class="json-actions">
        <el-button size="small" text @click="formatJson">格式化</el-button>
        <el-button size="small" text @click="minifyJson">压缩</el-button>
        <el-button size="small" text @click="copyJson">复制</el-button>
      </div>
    </div>
    <el-input
      id="source-json"
      v-model="sourceString"
      type="textarea"
      class="mono"
      placeholder="这里输出序列化的 JSON 数据"
      :rows="20"
      @change="update"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { useSourceStore } from '@/store/sourceStore'

const store = useSourceStore()
const sourceString = ref('')

const update = async (string: string) => {
  try {
    store.changeEditTabSource(JSON.parse(string))
  } catch {
    ElMessage.error('粘贴的源格式错误')
  }
}

const formatJson = () => {
  try {
    sourceString.value = JSON.stringify(JSON.parse(sourceString.value), null, 4)
    update(sourceString.value)
  } catch {
    ElMessage.error('当前内容不是合法 JSON')
  }
}

const minifyJson = () => {
  try {
    sourceString.value = JSON.stringify(JSON.parse(sourceString.value))
    update(sourceString.value)
  } catch {
    ElMessage.error('当前内容不是合法 JSON')
  }
}

const copyJson = async () => {
  try {
    await navigator.clipboard.writeText(sourceString.value)
    ElMessage.success('已复制')
  } catch {
    ElMessage.error('复制失败，请手动选择复制')
  }
}

watchEffect(() => {
  const source = store.editTabSource
  sourceString.value =
    Object.keys(source).length > 0 ? JSON.stringify(source, null, 4) : ''
})
</script>

<style scoped>
.source-json {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.json-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.hint {
  font-size: 11px;
  color: var(--app-text-3);
}

.json-actions {
  display: flex;
  gap: 2px;
}

#source-json {
  width: 100%;
}

#source-json :deep(textarea) {
  height: calc(100vh - 190px);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  background: var(--app-surface);
  resize: none;
}

@media (max-width: 900px) {
  #source-json :deep(textarea) {
    height: 50vh;
  }
}
</style>
