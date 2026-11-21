<template>
  <div class="auto-bar" @click.stop>
    <div v-if="progress !== null" class="auto-progress" :style="{ width: `${progress}%` }" />
    <button :title="paused ? '继续' : '暂停'" @click="$emit('togglePause')">
      <el-icon :size="18">
        <component :is="paused ? VideoPlay : VideoPause" />
      </el-icon>
    </button>
    <button title="慢一点" @click="$emit('slower')">
      <el-icon :size="18"><Minus /></el-icon>
    </button>
    <span class="auto-speed">{{ label }}</span>
    <button title="快一点" @click="$emit('faster')">
      <el-icon :size="18"><Plus /></el-icon>
    </button>
    <button title="停止自动阅读" @click="$emit('stop')">
      <el-icon :size="18"><Close /></el-icon>
    </button>
  </div>
</template>

<script setup lang="ts">
import { Close, Minus, Plus, VideoPause, VideoPlay } from '@element-plus/icons-vue'

defineProps<{
  paused: boolean
  label: string
  progress: number | null
}>()

defineEmits<{ togglePause: []; slower: []; faster: []; stop: [] }>()
</script>

<style scoped>
.auto-bar {
  position: fixed;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  overflow: hidden;
  transform: translateX(-50%);
  border-radius: 20px;
  background: rgba(32, 32, 32, 0.82);
  color: #fff;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  user-select: none;
  -webkit-user-select: none;
}

.auto-bar button {
  display: flex;
  padding: 6px;
  border: none;
  border-radius: 50%;
  background: none;
  color: inherit;
  cursor: pointer;
}

.auto-bar button:hover {
  background: rgba(255, 255, 255, 0.15);
}

.auto-speed {
  min-width: 76px;
  font-size: 12px;
  text-align: center;
  white-space: nowrap;
}

.auto-progress {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 2px;
  background: rgba(255, 255, 255, 0.6);
}
</style>
