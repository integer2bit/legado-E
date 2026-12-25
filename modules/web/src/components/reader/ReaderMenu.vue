<template>
  <transition name="slide-down">
    <header v-if="visible" class="topbar">
      <button title="返回" aria-label="返回" @click="$emit('back')"><el-icon><Back /></el-icon></button>
      <div class="titles">
        <div class="ellipsis">{{ book }}</div>
        <div class="sub ellipsis">{{ title }}<template v-if="source"> · {{ source }}</template></div>
      </div>
      <button title="刷新本章" aria-label="刷新本章" :disabled="reloading" @click="$emit('reload')">
        <el-icon :class="{ spinning: reloading }"><Refresh /></el-icon>
      </button>
      <button title="书籍详情" aria-label="书籍详情" @click="$emit('info')"><el-icon><InfoFilled /></el-icon></button>
    </header>
  </transition>
  <transition name="slide-up">
    <footer v-if="visible" class="bottombar">
      <div class="progress-row">
        <button :disabled="index <= 0" @click="$emit('previous')">上一章</button>
        <el-slider
          :model-value="paged ? page : Math.round(pos)"
          :min="0" :max="paged ? Math.max(1, pages - 1) : 10000"
          :disabled="paged && pages <= 1" :step="1"
          :aria-label="paged ? '本章页码' : '本章进度'"
          :format-tooltip="v => paged ? `${v + 1} / ${pages}` : `${Math.round(v / 100)}%`"
          @update:model-value="v => $emit('seek', Number(v))"
        />
        <button :disabled="index + 1 >= total" @click="$emit('next')">下一章</button>
      </div>
      <div class="tool-row">
        <button @click="$emit('toc')"><el-icon><List /></el-icon>目录</button>
        <button @click="$emit('settings')"><el-icon><Setting /></el-icon>设置</button>
        <button v-if="!comic" @click="$emit('speech')"><el-icon><Headset /></el-icon>朗读</button>
        <button @click="$emit('fullscreen')"><el-icon><FullScreen /></el-icon>{{ fullscreen ? '退出全屏' : '全屏' }}</button>
        <button @click="$emit('night')"><span class="theme-dot" />{{ night ? '日间' : '夜间' }}</button>
      </div>
      <div class="progress-text">
        {{ percent }}% · 第 {{ index + 1 }} / {{ total }} 章<template v-if="paged"> · 第 {{ page + 1 }} / {{ pages }} 页</template>
      </div>
    </footer>
  </transition>
</template>

<script setup lang="ts">
import { Back, FullScreen, Headset, InfoFilled, List, Refresh, Setting } from '@element-plus/icons-vue'

defineProps<{
  visible: boolean
  book: string
  title: string
  source: string
  index: number
  total: number
  paged: boolean
  pos: number
  page: number
  pages: number
  percent: number
  reloading: boolean
  fullscreen: boolean
  night: boolean
  comic: boolean
}>()
defineEmits<{
  back: []
  reload: []
  info: []
  next: []
  previous: []
  seek: [value: number]
  toc: []
  settings: []
  speech: []
  fullscreen: []
  night: []
}>()
</script>

<style scoped>
.topbar, .bottombar {
  position: fixed; left: 0; right: 0; z-index: 20;
  background: var(--r-panel); color: var(--r-text);
  box-shadow: 0 0 12px rgba(0, 0, 0, .12);
}
.topbar {
  top: 0; display: flex; align-items: center; gap: 4px;
  padding: calc(8px + env(safe-area-inset-top)) 10px 8px;
}
button {
  display: inline-flex; align-items: center; justify-content: center;
  border: 0; background: none; color: inherit; cursor: pointer;
  border-radius: 8px;
}
button:hover { background: rgba(128, 128, 128, .12); }
button:disabled { opacity: .35; cursor: default; }
.topbar button { width: 36px; height: 36px; font-size: 20px; }
.titles { flex: 1; min-width: 0; padding: 0 4px; font-weight: 600; }
.sub { font-size: 12px; font-weight: 400; opacity: .72; }
.bottombar { bottom: 0; padding: 8px 16px calc(10px + env(safe-area-inset-bottom)); }
.progress-row { display: flex; align-items: center; gap: 16px; max-width: 720px; margin: auto; }
.progress-row button { flex: none; padding: 6px 0; font-size: 14px; }
.progress-row .el-slider { flex: 1; min-width: 0; }
.tool-row { display: flex; justify-content: space-around; max-width: 520px; margin: 6px auto 4px; }
.tool-row button { flex-direction: column; gap: 3px; padding: 4px 8px; font-size: 12px; }
.tool-row .el-icon { font-size: 22px; }
.theme-dot { width: 22px; height: 22px; border-radius: 50%; border: 1px solid currentColor; background: var(--r-bg); }
.progress-text { text-align: center; font-size: 12px; opacity: .65; }
.spinning { animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.slide-down-enter-active, .slide-down-leave-active, .slide-up-enter-active, .slide-up-leave-active {
  transition: transform .2s ease, opacity .2s;
}
.slide-down-enter-from, .slide-down-leave-to { transform: translateY(-100%); opacity: 0; }
.slide-up-enter-from, .slide-up-leave-to { transform: translateY(100%); opacity: 0; }
</style>
