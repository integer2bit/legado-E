<template>
  <el-tabs id="source-edit" class="source-form">
    <el-tab-pane
      v-for="{ name, children } in Object.values(config)"
      :label="name"
      :key="name"
    >
      <el-form label-position="right" label-width="auto" class="form">
        <el-form-item
          v-for="{
            type,
            title,
            namespace,
            id,
            array,
            hint,
            required = false,
          } in children"
          :label="title"
          :key="title"
          :required="required"
        >
          <el-input
            v-if="type == 'String' && typeof namespace == 'undefined'"
            type="textarea"
            v-model="currentSource[id]"
            :placeholder="hint"
            :autosize="{ minRows: 1, maxRows: 8 }"
          />
          <el-input
            v-if="type == 'String' && typeof namespace != 'undefined'"
            type="textarea"
            v-model="currentSource[namespace][id]"
            :placeholder="hint"
            :autosize="{ minRows: 1, maxRows: 8 }"
          />

          <el-switch v-if="(type as string) === 'Boolean'" v-model="currentSource[id]" />

          <el-input-number
            v-if="(type as string) === 'Number'"
            v-model="currentSource[id]"
            :min="0"
          />

          <el-select v-if="(type as string) === 'Array'" v-model="currentSource[id]">
            <el-option
              v-for="(optionName, index) in array"
              :value="index"
              :key="optionName"
              :label="optionName"
            />
          </el-select>
        </el-form-item>
      </el-form>
    </el-tab-pane>
  </el-tabs>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SourceConfig } from '@/config/sourceConfig'
import { useSourceStore } from '@/store/sourceStore'

defineProps<{ config: SourceConfig }>()

const store = useSourceStore()
const currentSource = computed(() => store.currentSource)
</script>

<style scoped>
.source-form {
  min-width: 0;
}

.source-form :deep(.el-tabs__header) {
  position: sticky;
  top: 0;
  z-index: 2;
  margin: 0;
  padding-top: 4px;
  background: var(--app-bg);
}

.source-form :deep(.el-tabs__item) {
  font-size: 13px;
  color: var(--app-text-2);
}

.source-form :deep(.el-tabs__item.is-active) {
  color: var(--app-accent);
  font-weight: 600;
}

.source-form :deep(.el-tab-pane) {
  height: calc(100vh - 150px);
  padding: 12px 8px 24px 0;
  overflow-y: auto;
}

.form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.form :deep(.el-form-item__label) {
  font-size: 12px;
  color: var(--app-text-2);
  line-height: 1.4;
}

.form :deep(.el-textarea__inner),
.form :deep(.el-input__wrapper) {
  background: var(--app-surface);
}

.form :deep(.el-textarea__inner) {
  font-size: 13px;
  line-height: 1.6;
}

@media (max-width: 900px) {
  .source-form :deep(.el-tab-pane) {
    height: auto;
    overflow: visible;
    padding-bottom: 16px;
  }

  .form :deep(.el-form-item) {
    display: block;
  }

  .form :deep(.el-form-item__label) {
    display: block;
    width: auto !important;
    padding: 0 0 4px;
    text-align: left;
  }

  .form :deep(.el-form-item__content) {
    margin-left: 0 !important;
  }
}
</style>
