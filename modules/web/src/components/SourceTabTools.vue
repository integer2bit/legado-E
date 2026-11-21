<template>
  <el-tabs v-model="current_tab" class="source-tools">
    <el-tab-pane
      v-for="(tab, index) in tabData"
      :key="tab[0]"
      :name="tab[0]"
      :label="tab[1]"
    >
      <source-json v-if="index == 0" />
      <source-debug v-if="index == 1" />
      <source-list v-if="index == 2" />
      <source-help v-if="index == 3" />
    </el-tab-pane>
  </el-tabs>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSourceStore } from '@/store/sourceStore'

const store = useSourceStore()

const current_tab = computed({
  get: () => store.currentTab,
  set: val => (store.currentTab = val),
})

const tabData = ref([
  ['editTab', '编辑源'],
  ['editDebug', '调试源'],
  ['editList', '源列表'],
  ['editHelp', '帮助信息'],
])
</script>

<style scoped>
.source-tools {
  min-width: 0;
}

.source-tools :deep(.el-tabs__header) {
  position: sticky;
  top: 0;
  z-index: 2;
  margin: 0;
  padding-top: 4px;
  background: var(--app-bg);
}

.source-tools :deep(.el-tabs__item) {
  font-size: 13px;
  color: var(--app-text-2);
}

.source-tools :deep(.el-tabs__item.is-active) {
  color: var(--app-accent);
  font-weight: 600;
}

.source-tools :deep(.el-tab-pane) {
  padding-top: 10px;
}
</style>
