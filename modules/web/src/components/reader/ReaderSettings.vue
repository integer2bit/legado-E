<template>
  <el-drawer
    v-model="visible"
    class="reader-drawer reader-drawer-settings"
    v-bind="$attrs"
    direction="btt"
    size="min(420px, 80vh)"
    :with-header="false"
    :append-to-body="false"
  >
    <div class="drawer-head">
      <span>阅读设置</span>
      <el-button link size="small" @click="visible = false">关闭</el-button>
    </div>

    <div class="settings">
      <!-- 主题 -->
      <div class="set-row">
        <label>主题</label>
        <div class="themes">
          <button
            v-for="theme in readerThemes"
            :key="theme.key"
            class="theme-btn"
            :class="{ active: cfg.theme === theme.key }"
            :style="{ background: theme.bg, color: theme.text }"
            @click="cfg.theme = theme.key"
          >
            {{ theme.name }}
          </button>
          <button
            v-for="theme in customThemes"
            :key="theme.id"
            class="theme-btn"
            :class="{ active: cfg.theme === customThemeKey(theme.id) }"
            :style="{ background: theme.bg, color: theme.text }"
            :title="cfg.theme === customThemeKey(theme.id) ? '再点一次编辑' : theme.name"
            @click="onCustomThemeClick(theme)"
          >
            {{ theme.name }}
          </button>
          <button
            v-if="customThemes.length < 10"
            class="theme-btn theme-add"
            title="自定义主题"
            @click="$emit('newTheme')"
          >
            ＋ 自定义
          </button>
        </div>
      </div>

      <div class="set-row">
        <label>日夜主题跟随系统</label>
        <el-radio-group v-model="cfg.followSystem" size="small">
          <el-radio-button value="ask">询问</el-radio-button>
          <el-radio-button value="auto">自动切换</el-radio-button>
          <el-radio-button value="off">关闭</el-radio-button>
        </el-radio-group>
      </div>
      <!-- 翻页方式 -->
      <div class="set-row">
        <label>翻页方式</label>
        <span v-if="isComic" class="hint">漫画和 PDF 使用上下滚动</span>
        <el-radio-group v-else v-model="cfg.mode" size="small">
          <el-radio-button value="scroll">上下滚动</el-radio-button>
          <el-radio-button value="page">左右翻页</el-radio-button>
          <el-radio-button value="vpage">上下翻页</el-radio-button>
        </el-radio-group>
      </div>

      <div v-if="cfg.mode === 'page' && !isComic" class="set-row">
        <label>双页显示</label>
        <el-radio-group v-model="cfg.doublePage" size="small">
          <el-radio-button value="auto">宽屏时双页</el-radio-button>
          <el-radio-button value="off">始终单页</el-radio-button>
        </el-radio-group>
      </div>

      <div v-if="isPaged && !isComic" class="set-row">
        <label>翻页动画</label>
        <el-radio-group :model-value="pageAnim" size="small" @update:model-value="setPageAnim">
          <el-radio-button value="slide">平移</el-radio-button>
          <el-radio-button value="cover">覆盖</el-radio-button>
          <el-radio-button value="curl">仿真</el-radio-button>
          <el-radio-button value="fade">淡入淡出</el-radio-button>
          <el-radio-button value="none">无</el-radio-button>
        </el-radio-group>
      </div>

      <template v-if="!isComic">
      <!-- 字体 -->
      <div class="set-row">
        <label>字体</label>
        <el-select v-model="cfg.fontFamily" size="small" class="font-select">
          <el-option
            v-for="option in fontOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
        <el-button size="small" :loading="uploading" @click="fontInput?.click()">
          上传字体
        </el-button>
        <el-button v-if="currentFont" size="small" type="danger" plain @click="removeFont">
          删除
        </el-button>
        <input
          ref="fontInput"
          type="file"
          accept=".ttf,.otf,.woff,.woff2,.ttc,font/*"
          hidden
          @change="onFontFile"
        />
      </div>

      <!-- 自动阅读 -->
      <div class="set-row">
        <label>自动阅读</label>
        <el-button
          size="small"
          :type="autoRunning ? 'warning' : 'primary'"
          @click="autoRunning ? $emit('stopAuto') : $emit('startAuto')"
        >
          {{ autoRunning ? '停止' : '开始' }}
        </el-button>
        <el-slider
          v-if="isPaged"
          v-model="autoPageSeconds"
          :min="3"
          :max="60"
          :step="1"
          :show-tooltip="false"
          class="grow"
        />
        <el-slider
          v-else
          v-model="autoScrollSpeed"
          :min="10"
          :max="200"
          :step="5"
          :show-tooltip="false"
          class="grow"
        />
        <span class="value auto-val">{{ autoLabel }}</span>
      </div>

      <div class="set-row">
        <label>字号 {{ cfg.fontSize }}</label>
        <el-slider aria-label="正文字号" v-model="cfg.fontSize" :min="12" :max="40" :step="1" :show-tooltip="false" class="grow" />
      </div>

      <div class="set-row">
        <label>字重 {{ cfg.fontWeight }}</label>
        <el-slider v-model="cfg.fontWeight" :min="300" :max="700" :step="100" :show-tooltip="false" class="grow" />
      </div>

      <div class="set-row">
        <label>行距 {{ cfg.lineHeight.toFixed(1) }}</label>
        <el-slider v-model="cfg.lineHeight" :min="1.2" :max="3" :step="0.1" :show-tooltip="false" class="grow" />
      </div>

      <div class="set-row">
        <label>段距 {{ cfg.paragraphSpacing.toFixed(1) }}</label>
        <el-slider v-model="cfg.paragraphSpacing" :min="0" :max="2" :step="0.1" :show-tooltip="false" class="grow" />
      </div>

      <div class="set-row">
        <label>字距 {{ cfg.letterSpacing.toFixed(2) }}</label>
        <el-slider v-model="cfg.letterSpacing" :min="0" :max="0.3" :step="0.01" :show-tooltip="false" class="grow" />
      </div>

      </template>
      <div class="set-row">
        <label>页宽 {{ cfg.width }}</label>
        <el-slider v-model="cfg.width" :min="400" :max="1400" :step="10" :show-tooltip="false" class="grow" />
      </div>

      <template v-if="!isComic">
      <div class="set-row">
        <label>首行缩进</label>
        <el-switch v-model="cfg.indent" />
        <label class="inline-label">点击任意位置都向后翻</label>
        <el-switch v-model="cfg.tapNextOnLeft" />
      </div>

      <div class="set-row">
        <label>标题</label>
        <el-radio-group v-model="cfg.titleAlign" size="small">
          <el-radio-button value="left">居左</el-radio-button>
          <el-radio-button value="center">居中</el-radio-button>
          <el-radio-button value="hidden">隐藏</el-radio-button>
        </el-radio-group>
      </div>

      <template v-if="cfg.titleAlign !== 'hidden'">
        <div class="set-row">
          <label>标题字号 {{ (cfg.titleSize ?? 1.4).toFixed(1) }}</label>
          <el-slider v-model="titleSize" :min="1" :max="2.4" :step="0.1" :show-tooltip="false" class="grow" />
        </div>
        <div class="set-row">
          <label>上间距 {{ (cfg.titleTop ?? 0.4).toFixed(1) }}</label>
          <el-slider v-model="titleTop" :min="0" :max="4" :step="0.1" :show-tooltip="false" class="grow" />
        </div>
        <div class="set-row">
          <label>下间距 {{ (cfg.titleBottom ?? 1.2).toFixed(1) }}</label>
          <el-slider v-model="titleBottom" :min="0" :max="4" :step="0.1" :show-tooltip="false" class="grow" />
        </div>
      </template>

      <p class="processing-hint">以下处理仅作用于网页显示的正文，App 返回内容时已执行的处理会保留。</p>
      <div class="set-row">
        <label>简繁转换</label>
        <el-radio-group v-model="cfg.chinese" size="small">
          <el-radio-button :value="0">关闭</el-radio-button>
          <el-radio-button :value="1">转为简体</el-radio-button>
          <el-radio-button :value="2">转为繁体</el-radio-button>
        </el-radio-group>
      </div>
      <ReaderRules :book-url="bookUrl" />
      <div class="set-row">
        <label>标注操作唤起方式</label>
        <el-select v-model="cfg.highlightTrigger" size="small" class="font-select">
          <el-option value="click" label="单击" /><el-option value="dblclick" label="双击" />
          <el-option value="longpress" label="长按" /><el-option value="off" label="关闭" />
        </el-select>
      </div>
      <div class="set-row"><label>删除重复标题</label><el-switch :model-value="processing.removeSameTitle"
        @update:model-value="v => updateProcessing(cfg, bookUrl, { removeSameTitle: !!v })" /></div>
      <div class="set-row"><label>重新分段</label><el-switch :model-value="processing.reSegment"
        @update:model-value="v => updateProcessing(cfg, bookUrl, { reSegment: !!v })" /></div>
      </template>
      <div class="set-row">
        <label>屏幕常亮</label>
        <el-switch v-model="keepScreenOn" :disabled="!wakeLockSupported" />
        <span v-if="!wakeLockSupported" class="hint">
          当前浏览器不支持（需要 HTTPS）
        </span>
      </div>

      <div class="set-row">
        <label>快捷键</label>
        <el-button size="small" @click="$emit('keys')">自定义</el-button>
      </div>

      <div class="set-row">
        <el-button size="small" @click="reset">恢复默认</el-button>
      </div>
    </div>
  </el-drawer>
  <ThemeFollowBar v-if="follow && follow.prompt.value !== null" :dark="follow.prompt.value"
    @switch="follow.switchNow" @always="follow.always" @never="follow.never" @close="follow.dismiss" />
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false })
import { computed, onMounted, ref, watch } from 'vue'
import ThemeFollowBar from './ThemeFollowBar.vue'
import ReaderRules from './ReaderRules.vue'
import { useFollowPrompt } from '@/composables/useThemeFollow'
import { loadChinese } from '@/utils/readerText'
import {
  processingFor,
  updateProcessing,
  customFontId,
  customThemeKey,
  readerFonts,
  readerThemes,
  useReaderConfig,
  type CustomTheme,
  type PageAnim,
} from '@/stores/readerConfig'
import {
  listFonts,
  loadCustomFont,
  removeFont as removeStoredFont,
  uploadFont,
  type UserFont,
} from '@/stores/customFonts'
import { wakeLockSupported } from '@/composables/useWakeLock'

const props = defineProps<{
  show: boolean
  isComic?: boolean
  bookUrl: string
  isPaged: boolean
  pageAnim: PageAnim
  autoRunning: boolean
  autoLabel: string
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  startAuto: []
  stopAuto: []
  keys: []
  newTheme: []
  editTheme: [CustomTheme]
}>()

const visible = computed({
  get: () => props.show,
  set: v => emit('update:show', v),
})

const readerStore = useReaderConfig()
const cfg = readerStore.config
const follow = useFollowPrompt()
watch(() => props.isComic ? 0 : cfg.chinese, mode => {
  loadChinese(mode).catch(() => ElMessage.error('简繁转换词典加载失败，请重新选择转换方式'))
}, { immediate: true })
const customThemes = computed(() => cfg.customThemes ?? [])
const processing = computed(() => processingFor(cfg, props.bookUrl))

const onCustomThemeClick = (theme: CustomTheme) => {
  if (cfg.theme === customThemeKey(theme.id)) emit('editTheme', theme)
  else cfg.theme = customThemeKey(theme.id)
}

const setPageAnim = (v: string | number | boolean | undefined) => {
  cfg.pageAnim = v as PageAnim
}

// ---------- 字体 ----------

const userFonts = ref<UserFont[]>([])
const fontsLoaded = ref(false)
const uploading = ref(false)
const fontInput = ref<HTMLInputElement>()

const fontOptions = computed(() => [
  ...readerFonts,
  ...userFonts.value.map(f => ({ label: f.name, value: `custom:${f.id}` })),
  ...(customFontId(cfg.fontFamily) && !userFonts.value.some(f => `custom:${f.id}` === cfg.fontFamily)
    ? [{ label: '（字体已删除）', value: cfg.fontFamily }]
    : []),
])

const currentFont = computed(
  () => userFonts.value.find(f => `custom:${f.id}` === cfg.fontFamily) ?? null,
)

const ensureFonts = async () => {
  if (fontsLoaded.value) return
  try {
    userFonts.value = await listFonts()
    fontsLoaded.value = true
  } catch {
    /* ignore */
  }
}

onMounted(ensureFonts)

const onFontFile = async (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  uploading.value = true
  try {
    const font = await uploadFont(file)
    userFonts.value.push(font)
    cfg.fontFamily = `custom:${font.id}`
    await loadCustomFont(font.id)
    ElMessage.success(`已添加字体「${font.name}」`)
  } catch {
    ElMessage.error('字体添加失败')
  } finally {
    uploading.value = false
  }
}

const removeFont = () => {
  const font = currentFont.value
  if (!font) return
  ElMessageBox.confirm(`确定删除字体「${font.name}」？`, '删除字体', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
    .then(async () => {
      await removeStoredFont(font.id)
      userFonts.value = userFonts.value.filter(f => f.id !== font.id)
      if (cfg.fontFamily === `custom:${font.id}`) cfg.fontFamily = 'system'
    })
    .catch(() => undefined)
}

// ---------- 自动阅读 ----------

const autoPageSeconds = computed({
  get: () => cfg.autoPageSeconds ?? 15,
  set: v => (cfg.autoPageSeconds = v),
})

const autoScrollSpeed = computed({
  get: () => cfg.autoScrollSpeed ?? 40,
  set: v => (cfg.autoScrollSpeed = v),
})

// ---------- 标题 / 常亮 ----------

const titleSize = computed({
  get: () => cfg.titleSize ?? 1.4,
  set: v => (cfg.titleSize = v),
})

const titleTop = computed({
  get: () => cfg.titleTop ?? 0.4,
  set: v => (cfg.titleTop = v),
})

const titleBottom = computed({
  get: () => cfg.titleBottom ?? 1.2,
  set: v => (cfg.titleBottom = v),
})

const keepScreenOn = computed({
  get: () => cfg.keepScreenOn !== false,
  set: v => (cfg.keepScreenOn = v),
})

const reset = () => {
  readerStore.reset()
  ElMessage.success('已恢复默认设置')
}
</script>

<style scoped>
.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  font-size: 14px;
  font-weight: 600;
  border-bottom: 1px solid var(--app-border);
}

.settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 720px;
  width: 100%;
  min-height: 0;
  flex: 1;
  margin: 0 auto;
  padding: 16px 20px calc(18px + env(safe-area-inset-bottom));
  overflow-y: auto;
}

:global(.reader-drawer-settings .el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.set-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  min-height: 28px;
  flex-shrink: 0;
}

.set-row :deep(.el-radio-group) {
  flex-wrap: wrap;
  row-gap: 6px;
}

.set-row > label {
  width: 96px;
  flex-shrink: 0;
  font-size: 13px;
  color: var(--app-text);
  opacity: 0.75;
}

.inline-label {
  width: auto !important;
  margin-left: 20px;
  opacity: 0.75;
}

.grow {
  flex: 1;
}

.value {
  width: 80px;
  flex-shrink: 0;
  text-align: right;
  font-size: 12px;
  opacity: 0.6;
}

.auto-val {
  width: 86px;
}

.processing-hint { margin: 4px 0 0; font-size: 12px; opacity: .7 }
.hint {
  font-size: 12px;
  opacity: 0.55;
}

.themes {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 8px;
  flex-wrap: wrap;
}

.theme-btn {
  border: 2px solid transparent;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
  box-shadow: 0 0 0 1px rgba(128, 128, 128, 0.3);
}

.theme-btn.active {
  border-color: var(--app-accent);
}

.theme-add {
  background: transparent;
  color: var(--app-text);
  box-shadow: 0 0 0 1px rgba(128, 128, 128, 0.45) inset;
  border-style: dashed;
  border-color: transparent;
}

.font-select {
  width: 160px;
}

@media (max-width: 767px) {
  .settings {
    padding: 12px 14px 24px;
  }

  .set-row > label {
    width: 82px;
  }

  .set-row {
    flex-wrap: wrap;
  }

  .font-select {
    width: 140px;
  }
}
</style>
