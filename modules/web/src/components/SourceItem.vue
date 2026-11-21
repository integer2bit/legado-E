<template>
  <el-checkbox
    :value="sourceUrl"
    class="source-item"
    :class="{ error: isSaveError, active: isCurrent }"
  >
    <div class="row">
      <div class="info">
        <div class="name ellipsis">
          {{ getSourceName(source) || '未命名源' }}
        </div>
        <div class="sub ellipsis">
          {{ group || sourceUrl }}
        </div>
      </div>

      <span v-if="!enabled" class="state">停用</span>
      <span v-else-if="isSaveError" class="state error-state">未保存</span>

      <button class="edit" title="编辑" @click.stop="handleSourceClick(source)">
        <el-icon><Edit /></el-icon>
      </button>
    </div>
  </el-checkbox>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Edit } from '@element-plus/icons-vue'
import { getSourceUniqueKey, getSourceName } from '@/utils/souce'
import { useSourceStore } from '@/store/sourceStore'
import type { Source } from '@/source'

const props = defineProps<{ source: Source }>()

const store = useSourceStore()

const sourceUrl = computed(() => getSourceUniqueKey(props.source))
const isCurrent = computed(() => sourceUrl.value === store.currentSourceUrl)

const group = computed(() => {
  const source = props.source as Record<string, unknown>
  return (source.bookSourceGroup as string) || (source.sourceGroup as string) || ''
})

const enabled = computed(() => {
  const source = props.source as Record<string, unknown>
  return source.enabled === undefined ? true : Boolean(source.enabled)
})

const isSaveError = computed(() => {
  const map = store.savedSourcesMap
  if (map.size === 0) return false
  return !map.has(sourceUrl.value)
})

const handleSourceClick = (source: Source) => {
  store.changeCurrentSource(source)
}
</script>

<style scoped>
.source-item {
  display: flex;
  width: 100%;
  height: 52px;
  margin: 0 0 4px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.source-item:hover {
  background: var(--app-surface-2);
}

.source-item.active {
  background: var(--app-accent-soft);
  border-color: var(--app-accent);
}

.source-item.error {
  border-color: var(--app-danger);
}

.source-item :deep(.el-checkbox__label) {
  flex: 1;
  min-width: 0;
  padding-left: 8px;
  display: block;
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 100%;
  min-width: 0;
}

.info {
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}

.name {
  font-size: 13px;
  color: var(--app-text);
}

.sub {
  margin-top: 2px;
  font-size: 11px;
  color: var(--app-text-3);
}

.state {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--app-surface-2);
  color: var(--app-text-3);
  font-size: 10px;
}

.error-state {
  background: rgba(180, 72, 60, 0.12);
  color: var(--app-danger);
}

.edit {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--app-text-2);
  cursor: pointer;
}

.edit:hover {
  background: var(--app-surface-2);
  color: var(--app-accent);
}
</style>
