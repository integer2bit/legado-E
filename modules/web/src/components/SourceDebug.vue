<template>
  <div class="source-debug">
    <div class="debug-toolbar">
      <el-input
        v-if="isBookSource"
        id="debug-key"
        v-model="searchKey"
        size="small"
        placeholder="搜索书名、作者，回车开始调试"
        :prefix-icon="Search"
        class="debug-key"
        @keydown.enter="startDebug"
      />
      <span v-else class="hint">订阅源调试</span>
      <el-button size="small" text @click="printDebug = ''">清空</el-button>
    </div>

    <el-input
      id="debug-text"
      v-model="printDebug"
      type="textarea"
      readonly
      :rows="20"
      class="mono"
      placeholder="这里用于输出调试信息"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import API from '@api'
import { Search } from '@element-plus/icons-vue'
import { useSourceStore } from '@/store/sourceStore'

const store = useSourceStore()

const printDebug = ref('')
const searchKey = ref('')

watch(
  () => store.isDebuging,
  () => {
    if (store.isDebuging) startDebug()
  },
)

const appendDebugMsg = (msg: string) => {
  const el = document.querySelector('#debug-text') as HTMLTextAreaElement | null
  if (el) el.scrollTop = el.scrollHeight
  printDebug.value += msg + '\n'
}

const startDebug = async () => {
  printDebug.value = ''
  try {
    await API.saveSource(store.currentSource)
  } catch (e) {
    store.debugFinish()
    throw e
  }
  API.debug(
    store.currentSourceUrl,
    searchKey.value || store.searchKey,
    appendDebugMsg,
    store.debugFinish,
  )
}

const isBookSource = computed(() => /bookSource/i.test(window.location.href))
</script>

<style scoped>
.source-debug {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.debug-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.debug-key {
  flex: 1;
}

.hint {
  flex: 1;
  font-size: 11px;
  color: var(--app-text-3);
}

#debug-text :deep(textarea) {
  height: calc(100vh - 200px);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  background: var(--app-surface);
  resize: none;
}

@media (max-width: 900px) {
  #debug-text :deep(textarea) {
    height: 50vh;
  }
}
</style>
