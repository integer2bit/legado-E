<template>
  <el-dialog
    v-model="visible"
    :title="theme ? '编辑主题' : '自定义主题'"
    width="min(460px, 94vw)"
    destroy-on-close
  >
    <div class="preview" :style="{ background: preview.bg, color: preview.text }">
      <div class="preview-title">第一章 预览</div>
      <div>　　这是正文的预览，可以看看文字在这个背景上是否清楚。</div>
    </div>

    <el-form label-width="84px" label-position="left" size="small" class="form">
      <el-form-item label="名称">
        <el-input v-model="name" maxlength="12" placeholder="我的主题" />
      </el-form-item>
      <el-form-item label="背景色">
        <input v-model="bg" type="color" class="color" />
        <el-input v-model="bg" class="hex" />
      </el-form-item>
      <el-form-item label="文字色">
        <input v-model="text" type="color" class="color" />
        <el-input v-model="text" class="hex" />
      </el-form-item>
      <el-form-item label="菜单面板">
        <el-checkbox v-model="autoPanel">自动</el-checkbox>
        <template v-if="!autoPanel">
          <input v-model="panel" type="color" class="color" />
          <el-input v-model="panel" class="hex" />
        </template>
      </el-form-item>
      <el-form-item label="外部底色">
        <el-checkbox v-model="autoDesk">自动</el-checkbox>
        <template v-if="!autoDesk">
          <input v-model="desk" type="color" class="color" />
          <el-input v-model="desk" class="hex" />
        </template>
      </el-form-item>
    </el-form>

    <template #footer>
      <div class="footer">
        <el-button v-if="theme" type="danger" plain @click="remove">删除</el-button>
        <span v-else />
        <div class="footer-right">
          <el-button @click="visible = false">取消</el-button>
          <el-button type="primary" @click="save">保存</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { customToTheme, type CustomTheme } from '@/stores/readerConfig'
import { parseHex } from '@/utils/color'

const props = defineProps<{ show: boolean; theme: CustomTheme | null }>()
const emit = defineEmits<{
  'update:show': [boolean]
  saved: [CustomTheme]
  deleted: [string]
}>()

const visible = computed({
  get: () => props.show,
  set: v => emit('update:show', v),
})

const name = ref('')
const bg = ref('#f3ead7')
const text = ref('#3b3226')
const autoPanel = ref(true)
const panel = ref('#fbf6ea')
const autoDesk = ref(true)
const desk = ref('#e4d9c1')

watch(
  () => props.show,
  v => {
    if (!v) return
    const theme = props.theme
    name.value = theme?.name ?? '我的主题'
    bg.value = theme?.bg ?? '#f3ead7'
    text.value = theme?.text ?? '#3b3226'
    autoPanel.value = !theme?.panel
    autoDesk.value = !theme?.desk
    const derived = customToTheme({ id: '', name: '', bg: bg.value, text: text.value })
    panel.value = theme?.panel || derived.panel
    desk.value = theme?.desk || derived.desk
  },
)

const preview = computed(() =>
  customToTheme({
    id: '',
    name: '',
    bg: bg.value,
    text: text.value,
    panel: autoPanel.value ? undefined : panel.value,
    desk: autoDesk.value ? undefined : desk.value,
  }),
)

const save = () => {
  if (!parseHex(bg.value) || !parseHex(text.value)) {
    ElMessage.warning('请填写有效的颜色（如 #f3ead7）')
    return
  }
  emit('saved', {
    id: props.theme?.id ?? Date.now().toString(36),
    name: name.value.trim() || '我的主题',
    bg: bg.value,
    text: text.value,
    panel: autoPanel.value ? undefined : panel.value,
    desk: autoDesk.value ? undefined : desk.value,
  })
  visible.value = false
}

const remove = () => {
  const theme = props.theme
  if (!theme) return
  ElMessageBox.confirm(`确定删除「${theme.name}」？`, '删除主题', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  })
    .then(() => {
      emit('deleted', theme.id)
      visible.value = false
    })
    .catch(() => undefined)
}
</script>

<style scoped>
.preview {
  padding: 14px 18px;
  border-radius: 8px;
  box-shadow: 0 0 0 1px rgba(128, 128, 128, 0.25);
  font-size: 15px;
  line-height: 1.8;
}

.preview-title {
  margin-bottom: 4px;
  font-size: 17px;
  font-weight: 600;
}

.form {
  margin-top: 12px;
}

.color {
  width: 34px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: none;
  cursor: pointer;
}

.hex {
  width: 110px;
  margin-left: 8px;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.footer-right {
  display: flex;
  gap: 8px;
}
</style>
