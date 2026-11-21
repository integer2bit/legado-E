<template>
  <div class="settings page">
    <header class="page-header">
      <h2>我的</h2>
    </header>

    <section class="card block">
      <div class="block-title">界面主题</div>
      <div class="theme-row">
        <el-radio-group v-model="mode">
          <el-radio-button value="auto">跟随系统</el-radio-button>
          <el-radio-button value="light">浅色</el-radio-button>
          <el-radio-button value="dark">深色</el-radio-button>
        </el-radio-group>
        <span class="hint">阅读页的正文主题在阅读界面里单独设置</span>
      </div>
    </section>

    <section class="card block">
      <div class="block-title">书源与规则</div>
      <div class="link-list">
        <a class="link-item" href="#/bookSource">
          <span>书源管理</span>
          <el-icon><ArrowRight /></el-icon>
        </a>
        <a class="link-item" href="#/rssSource">
          <span>订阅源管理</span>
          <el-icon><ArrowRight /></el-icon>
        </a>
        <a class="link-item" href="/uploadBook/index.html" target="_blank">
          <span>上传本地书籍</span>
          <el-icon><ArrowRight /></el-icon>
        </a>
      </div>
    </section>

    <section class="card block">
      <div class="block-title">服务连接</div>
      <div class="row">
        <span class="label">当前服务</span>
        <span class="value mono">{{ origin }}</span>
      </div>
      <div class="row">
        <span class="label">后端地址</span>
        <el-input v-model="backend" class="backend-input" placeholder="http://192.168.1.2:1122" />
      </div>
      <div class="row actions">
        <el-button type="primary" size="small" @click="saveBackend">保存并重连</el-button>
        <el-button size="small" @click="resetBackend">恢复当前服务</el-button>
      </div>
      <div class="hint">
        默认使用打开本页面的地址；也可以填写同一局域网内另一台设备的阅读 Web 服务地址。
      </div>
    </section>

    <section class="card block">
      <div class="block-title">关于</div>
      <div class="row">
        <span class="label">版本</span>
        <span class="value">{{ version }}</span>
      </div>
      <div class="row">
        <span class="label">项目</span>
        <span class="value">legado-E 内置 Web（界面参考 kukume/legado-web）</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ArrowRight } from '@element-plus/icons-vue'
import { legado_http_entry_point } from '@api'
import { useUiTheme } from '@/composables/useUiTheme'
import { validatorHttpUrl } from '@/utils/utils'

const { mode } = useUiTheme()

const origin = location.origin
const version = `web ${new Date(__BUILD_TIME__).toLocaleDateString()}`

const backend = ref(legado_http_entry_point.replace(/\/+$/, ''))

const saveBackend = () => {
  const url = backend.value.trim()
  if (!url) return resetBackend()
  if (!validatorHttpUrl(url)) {
    ElMessage.error('地址格式不正确，需要以 http:// 或 https:// 开头')
    return
  }
  localStorage.setItem('remoteUrl', new URL(url).toString())
  location.reload()
}

const resetBackend = () => {
  localStorage.removeItem('remoteUrl')
  location.reload()
}
</script>

<style scoped>
.settings {
  padding-bottom: 96px;
}

.block {
  margin-bottom: 16px;
  padding: 16px 20px;
}

.block-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
}

.theme-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.hint {
  font-size: 12px;
  color: var(--app-text-3);
  line-height: 1.6;
}

.link-list {
  display: flex;
  flex-direction: column;
}

.link-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid var(--app-border);
  font-size: 14px;
  color: var(--app-text);
}

.link-item:last-child {
  border-bottom: 0;
}

.link-item .el-icon {
  color: var(--app-text-3);
}

.row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.row .label {
  width: 72px;
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--app-text-2);
}

.row .value {
  font-size: 13px;
  color: var(--app-text);
  word-break: break-all;
}

.backend-input {
  max-width: 360px;
}

.actions {
  margin-top: 4px;
}

@media (max-width: 767px) {
  .settings {
    padding-bottom: 110px;
  }

  .block {
    padding: 14px;
  }

  .backend-input {
    max-width: none;
  }
}
</style>
