<template>
  <div class="settings">
    <div class="row">
      <span class="label">阅读主题</span>
      <div class="themes">
        <button
          v-for="(item, index) in themes"
          :key="item.key"
          class="theme-dot"
          :class="{ active: themeIndex === index }"
          :style="{ background: item.body, color: item.text }"
          :title="item.name"
          @click="setTheme(index)"
        >
          <span v-if="themeIndex === index">✓</span>
        </button>
      </div>
    </div>

    <div class="row">
      <span class="label">正文字体</span>
      <div class="fonts">
        <button
          v-for="(name, index) in fontNames"
          :key="name"
          class="chip"
          :class="{ active: fontIndex === index }"
          @click="setFont(index)"
        >
          {{ name }}
        </button>
        <button
          class="chip"
          :class="{ active: fontIndex === -1 }"
          @click="setFont(-1)"
        >
          自定义
        </button>
      </div>
    </div>

    <div v-if="fontIndex === -1" class="row">
      <span class="label">字体名称</span>
      <el-input
        v-model="customFontName"
        size="small"
        placeholder="已安装字体的名称，或从网络下载"
        class="font-input"
      />
      <el-button size="small" @click="setCustomFont">应用</el-button>
      <el-button size="small" @click="loadFontFromURL">网络下载</el-button>
    </div>

    <div class="row">
      <span class="label">字号</span>
      <el-slider v-model="fontSize" :min="12" :max="40" :step="1" :show-tooltip="false" />
      <span class="value">{{ fontSize }}</span>
    </div>

    <div class="row">
      <span class="label">行距</span>
      <el-slider v-model="lineSpacing" :min="0.4" :max="1.8" :step="0.1" :show-tooltip="false" />
      <span class="value">{{ lineSpacing.toFixed(1) }}</span>
    </div>

    <div class="row">
      <span class="label">段距</span>
      <el-slider v-model="paragraphSpacing" :min="0" :max="2" :step="0.1" :show-tooltip="false" />
      <span class="value">{{ paragraphSpacing.toFixed(1) }}</span>
    </div>

    <div class="row">
      <span class="label">字距</span>
      <el-slider v-model="letterSpacing" :min="0" :max="0.1" :step="0.01" :show-tooltip="false" />
      <span class="value">{{ letterSpacing.toFixed(2) }}</span>
    </div>

    <div v-if="!store.miniInterface" class="row">
      <span class="label">页面宽度</span>
      <el-slider v-model="readWidth" :min="640" :max="maxReadWidth" :step="40" :show-tooltip="false" />
      <span class="value">{{ readWidth }}</span>
    </div>

    <div class="row">
      <span class="label">翻页速度</span>
      <el-slider v-model="jumpDuration" :min="0" :max="3000" :step="100" :show-tooltip="false" />
      <span class="value">{{ jumpDuration }}</span>
    </div>

    <div class="row">
      <span class="label">无限加载</span>
      <el-switch v-model="infiniteLoading" />
      <span class="hint">开启后滚动到底部自动加载下一章</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDebounceFn } from '@vueuse/shared'
import API from '@api'
import settings from '@/config/themeConfig'
import { useBookStore } from '@/store/bookStore'

const store = useBookStore()

// 设置改变后自动保存到 App
const saveConfigDebounce = useDebounceFn(
  () => API.saveReadConfig(store.config),
  500,
)
watch(
  () => store.config,
  () => saveConfigDebounce(),
  { deep: 2 },
)

const themes = settings.themes
const themeIndex = computed(() => {
  const i = store.theme
  return i >= 0 && i < themes.length ? i : 0
})

const setTheme = (index: number) => {
  store.config.theme = index
}

const fontNames = ['雅黑', '宋体', '楷书']

const fontIndex = computed(() => store.config.font)

const setFont = (index: number) => {
  store.config.font = index
}

// 自定义字体
const customFontName = ref(store.config.customFontName)

const setCustomFont = () => {
  if (!customFontName.value.trim()) {
    ElMessage.warning('请先填写字体名称')
    return
  }
  store.config.font = -1
  store.config.customFontName = customFontName.value.trim()
  ElMessage.success('已应用自定义字体')
}

const loadFontFromURL = () => {
  ElMessageBox.prompt('请输入字体文件的网络链接（woff / woff2 / ttf）', '网络下载字体', {
    confirmButtonText: '下载',
    cancelButtonText: '取消',
    inputPattern: /^https?:.+/,
    inputErrorMessage: '链接格式不正确',
    beforeClose: (action, instance, done) => {
      if (action !== 'confirm') return done()
      const name = customFontName.value.trim()
      if (!name) {
        ElMessage.warning('请先填写字体名称')
        return done()
      }
      if (typeof FontFace !== 'function') {
        ElMessage.error('当前浏览器不支持 FontFace')
        return done()
      }
      instance.confirmButtonLoading = true
      instance.confirmButtonText = '下载中…'
      const fontface = new FontFace(name, `url("${instance.inputValue}")`)
      document.fonts.add(fontface)
      fontface
        .load()
        .then(() => {
          setCustomFont()
          ElMessage.success('字体加载成功')
        })
        .catch(() => {
          ElMessage.error('下载失败，请检查链接')
        })
        .finally(() => {
          instance.confirmButtonLoading = false
          done()
        })
    },
  })
}

// 数值配置：直接读写 store.config，改动会被上面的 watch 自动保存
const fontSize = computed({
  get: () => store.config.fontSize,
  set: v => (store.config.fontSize = v),
})

const lineSpacing = computed({
  get: () => store.config.spacing.line,
  set: v => (store.config.spacing.line = v),
})

const paragraphSpacing = computed({
  get: () => store.config.spacing.paragraph,
  set: v => (store.config.spacing.paragraph = v),
})

const letterSpacing = computed({
  get: () => store.config.spacing.letter,
  set: v => (store.config.spacing.letter = v),
})

const maxReadWidth = Math.max(640, Math.min(1400, window.innerWidth - 48))

const readWidth = computed({
  get: () => store.config.readWidth,
  set: v => (store.config.readWidth = v),
})

const jumpDuration = computed({
  get: () => store.config.jumpDuration,
  set: v => (store.config.jumpDuration = v),
})

const infiniteLoading = computed({
  get: () => store.config.infiniteLoading,
  set: v => (store.config.infiniteLoading = v),
})
</script>

<style scoped>
.settings {
  padding: 4px 4px 20px;
  color: var(--app-text);
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
  padding: 4px 0;
}

.label {
  width: 64px;
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--app-text);
  opacity: 0.7;
}

.value {
  width: 48px;
  flex: 0 0 auto;
  text-align: right;
  font-size: 12px;
  color: var(--app-text);
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}

.hint {
  font-size: 12px;
  color: var(--app-text);
  opacity: 0.55;
}

.themes {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.theme-dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid var(--app-border-strong);
  font-size: 13px;
  cursor: pointer;
  padding: 0;
}

.theme-dot.active {
  outline: 2px solid var(--app-accent);
  outline-offset: 2px;
}

.fonts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.chip {
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--app-border);
  background: transparent;
  color: var(--app-text);
  opacity: 0.75;
  font-size: 12px;
  cursor: pointer;
}

.chip.active {
  border-color: var(--app-accent);
  color: var(--app-accent);
  background: var(--app-accent-soft);
}

.font-input {
  max-width: 260px;
}

.row :deep(.el-slider) {
  flex: 1;
  margin-right: 4px;
}
</style>
