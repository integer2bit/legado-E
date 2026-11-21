<template>
  <div class="source-list">
    <div class="toolbar">
      <el-input
        v-model="searchKey"
        class="search"
        :prefix-icon="Search"
        placeholder="筛选源名称 / 地址 / 分组"
        clearable
      />
      <div class="toolbar-row">
        <div class="summary">
          <span>{{ sourcesFiltered.length }} / {{ sources.length }}</span>
          <button
            v-if="sourcesFiltered.length > 0"
            class="select-all"
            @click="toggleSelectAll"
          >
            {{ allSelected ? '取消全选' : '全选' }}
          </button>
          <span v-if="sourceSelect.length > 0" class="selected">
            已选 {{ sourceSelect.length }}
          </span>
        </div>

        <div class="actions">
          <el-button size="small" :icon="Folder" @click="importSourceFile">
            导入
          </el-button>
          <el-button
            size="small"
            :icon="Download"
            :disabled="sourcesFiltered.length === 0"
            @click="outExport"
          >
            导出
          </el-button>
          <el-button
            size="small"
            type="danger"
            plain
            :icon="Delete"
            :disabled="sourceSelect.length === 0"
            @click="deleteSelectSources"
          >
            删除
          </el-button>
          <el-button
            size="small"
            type="danger"
            plain
            :disabled="sources.length === 0"
            @click="clearAllSources"
          >
            清空
          </el-button>
        </div>
      </div>
    </div>

    <div v-if="sources.length === 0" class="empty">
      <el-empty description="还没有源，点击「导入」或「⇊拉取源」" />
    </div>

    <el-checkbox-group v-else id="source-list" v-model="sourceUrlSelect">
      <virtual-list
        class="virtual"
        :data-key="(source: Source) => getSourceName(source)"
        :data-sources="sourcesFiltered"
        :data-component="SourceItem"
        :estimate-size="56"
      />
    </el-checkbox-group>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import API from '@api'
import { Folder, Delete, Download, Search } from '@element-plus/icons-vue'
import {
  isSourceMatches,
  getSourceUniqueKey,
  getSourceName,
  convertSourcesToMap,
} from '@utils/souce'
import VirtualList from 'vue3-virtual-scroll-list'
import SourceItem from './SourceItem.vue'
import { useSourceStore } from '@/store/sourceStore'
import type { Source } from '@/source'

const store = useSourceStore()
const sourceUrlSelect = ref<string[]>([])
const searchKey = ref('')
const sources = computed(() => store.sources)

const sourcesFiltered = computed<Source[]>(() => {
  const key = searchKey.value
  if (key === '') return sources.value
  return sources.value.filter(source => isSourceMatches(source, key))
})

const sourceSelect = computed<Source[]>(() => {
  const urls = sourceUrlSelect.value
  if (urls.length === 0) return []
  const map =
    searchKey.value === '' ? store.sourcesMap : convertSourcesToMap(sourcesFiltered.value)
  return urls.reduce((list, url) => {
    const source = map.get(url)
    if (source) list.push(source)
    return list
  }, [] as Source[])
})

const allSelected = computed(
  () =>
    sourcesFiltered.value.length > 0 &&
    sourceSelect.value.length === sourcesFiltered.value.length,
)

const toggleSelectAll = () => {
  sourceUrlSelect.value = allSelected.value
    ? []
    : sourcesFiltered.value.map(source => getSourceUniqueKey(source))
}

const deleteSelectSources = async () => {
  const list = sourceSelect.value
  if (list.length === 0) return
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${list.length} 个源吗？`, '删除源', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const resp = await API.deleteSource(list)
  if (!resp.data.isSuccess) {
    ElMessage.error(resp.data.errorMsg || '删除失败')
    return
  }
  store.deleteSources(list)
  const selected = new Set(sourceUrlSelect.value)
  list.forEach(source => selected.delete(getSourceUniqueKey(source)))
  sourceUrlSelect.value = [...selected]
  ElMessage.success('已删除')
}

const clearAllSources = async () => {
  try {
    await ElMessageBox.confirm(
      '清空列表只影响当前编辑，不会删除 App 里的源；需要同步时再点「⇈推送源」。',
      '清空列表',
      { type: 'warning', confirmButtonText: '清空', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  store.clearAllSource()
  sourceUrlSelect.value = []
}

const importSourceFile = () => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,.txt'
  input.addEventListener('change', () => {
    const files = input.files
    if (files === null) return ElMessage.info('未选择文件')
    const reader = new FileReader()
    reader.readAsText(files[0])
    reader.onload = () => {
      try {
        const jsonData = JSON.parse(reader.result as string)
        store.saveSources(jsonData)
        ElMessage.success(`已导入 ${Array.isArray(jsonData) ? jsonData.length : 1} 个源`)
      } catch (e) {
        ElMessage.error('源格式错误：' + (e as Error).message)
      }
    }
  })
  input.click()
}

const isBookSource = /bookSource/i.test(window.location.href)

const outExport = () => {
  const list =
    sourceUrlSelect.value.length === 0 ? sourcesFiltered.value : sourceSelect.value
  const sourceType = isBookSource ? 'BookSource' : 'RssSource'
  const exportFile = document.createElement('a')
  exportFile.download = `${sourceType}_${Date()
    .replace(/.*?\s(\d+)\s(\d+)\s(\d+:\d+:\d+).*/, '$2$1$3')
    .replace(/:/g, '')}.json`
  const blob = new Blob([JSON.stringify(list, null, 4)], {
    type: 'application/json',
  })
  exportFile.href = window.URL.createObjectURL(blob)
  exportFile.click()
  window.URL.revokeObjectURL(exportFile.href)
}
</script>

<style scoped>
.source-list {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.toolbar {
  flex: 0 0 auto;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 6px 0;
  flex-wrap: wrap;
}

.summary {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--app-text-3);
}

.select-all {
  border: 0;
  background: transparent;
  color: var(--app-accent);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
}

.selected {
  color: var(--app-accent);
}

.actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.empty {
  padding: 32px 0;
}

#source-list {
  height: calc(100vh - 212px);
  margin-top: 2px;
}

.virtual {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
}

@media (max-width: 900px) {
  #source-list {
    height: 60vh;
    min-height: 280px;
  }
}
</style>
