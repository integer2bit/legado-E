<template>
  <div
    class="toc-row"
    :class="{ active: source.index === curIndex, volume: source.isVolume }"
    @click="!source.isVolume && goto(source.index)"
  >
    <span class="ellipsis">{{ source.title }}</span>
  </div>
</template>

<script setup lang="ts">
import type { BookChapter } from '@/book'

defineProps<{
  source: BookChapter
  curIndex: number
  goto: (index: number) => void
}>()
</script>

<style scoped>
.toc-row {
  display: flex;
  align-items: center;
  height: 42px;
  padding: 0 16px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.12);
  font-size: 14px;
  color: var(--app-text);
  cursor: pointer;
}

.toc-row:hover {
  background: rgba(128, 128, 128, 0.08);
}

.toc-row.active {
  color: var(--app-accent);
  font-weight: 600;
}

.toc-row.volume {
  font-weight: 600;
  opacity: 0.7;
  cursor: default;
}
</style>
