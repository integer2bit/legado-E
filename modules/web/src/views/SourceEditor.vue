<template>
  <div class="editor-page">
    <header class="editor-header">
      <button class="back" @click="router.push('/')">
        <el-icon><ArrowLeft /></el-icon>
        <span>书架</span>
      </button>
      <div class="title">{{ isBookSource ? '书源管理' : '订阅源管理' }}</div>
      <div class="count">{{ store.sources.length }} 个</div>
    </header>

    <div class="editor">
      <source-tab-form class="left" :config="config" />
      <tool-bar />
      <source-tab-tools class="right" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import bookSourceConfig from '@/config/bookSourceEditConfig'
import rssSourceConfig from '@/config/rssSourceEditConfig'
import '@/assets/sourceeditor.css'
import type { SourceConfig } from '@/config/sourceConfig'
import { useSourceStore } from '@/store/sourceStore'

const router = useRouter()
const store = useSourceStore()

const isBookSource = ref<boolean>(/bookSource/i.test(location.href))
provide('isBookSource', isBookSource)

const config: SourceConfig = isBookSource.value
  ? (bookSourceConfig as SourceConfig)
  : (rssSourceConfig as SourceConfig)

document.title = isBookSource.value ? '书源管理' : '订阅源管理'
</script>

<style scoped>
.editor-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--app-bg);
  color: var(--app-text);
}

.editor-header {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  flex: 0 0 52px;
  padding: 0 12px;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-surface);
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--app-text-2);
  font-size: 13px;
  cursor: pointer;
}

.back:hover {
  background: var(--app-surface-2);
  color: var(--app-text);
}

.title {
  flex: 1;
  text-align: center;
  font-size: 15px;
  font-weight: 600;
}

.count {
  font-size: 12px;
  color: var(--app-text-3);
}

.editor {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.editor .left {
  flex: 1;
  min-width: 0;
  margin-left: 20px;
}

.editor .right {
  flex: 1;
  min-width: 0;
  width: 360px;
  margin-right: 20px;
}

@media (max-width: 900px) {
  .editor-page {
    height: auto;
    min-height: 100vh;
  }

  .editor {
    flex-direction: column;
    overflow: visible;
  }

  .editor .left,
  .editor .right {
    flex: none;
    width: auto;
    margin: 0 12px;
  }

  /* 工具栏变成横向按钮条，放到表单上方 */
  .editor :deep(.menu) {
    flex-direction: row;
    flex-wrap: wrap;
    order: -1;
    margin: 8px 12px 0;
  }

  .editor :deep(.menu > .el-button) {
    width: auto;
    padding: 8px 10px;
    margin: 3px;
    font-size: 12px;
  }
}
</style>
