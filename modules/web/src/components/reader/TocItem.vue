<template>
  <div
    class="toc-row"
    :class="{ active: source.pos === curIndex, volume: source.chapter.isVolume }"
    @click="!source.chapter.isVolume && goto(source.pos)"
  >
    <span class="ellipsis">{{ source.chapter.title }}</span>
  </div>
</template>

<script setup lang="ts">
import type { TocEntry } from '@/components/reader/tocTypes'

defineProps<{
  source: TocEntry
  curIndex: number
  goto: (pos: number) => void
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
