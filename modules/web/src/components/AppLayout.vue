<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand" @click="go('/')">
        <span class="brand-mark">阅</span>
        <span class="brand-text">
          <b>阅读</b>
          <i>legado web</i>
        </span>
      </div>

      <nav class="nav">
        <router-link
          v-for="item in navItems"
          :key="item.name"
          :to="item.to"
          class="nav-item"
          :class="{ active: activeName === item.name }"
        >
          <el-icon :size="18"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="sidebar-footer">
        <button class="theme-btn" :title="`界面主题：${themeLabel}`" @click="cycleMode">
          <el-icon :size="16"><component :is="themeIcon" /></el-icon>
          <span>{{ themeLabel }}</span>
        </button>
        <div class="connect" :class="connectType">
          <i></i>
          <span class="ellipsis">{{ connectStatus }}</span>
        </div>
      </div>
    </aside>

    <main class="main">
      <router-view />
    </main>

    <nav class="bottom-nav">
      <router-link
        v-for="item in navItems"
        :key="item.name"
        :to="item.to"
        class="bottom-item"
        :class="{ active: activeName === item.name }"
      >
        <el-icon :size="20"><component :is="item.icon" /></el-icon>
        <span>{{ item.label }}</span>
      </router-link>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import {
  Cloudy,
  Document,
  Moon,
  Notebook,
  Reading,
  Setting,
  Sunny,
  Tools,
} from '@element-plus/icons-vue'
import { useConnectionStore } from '@/store/connectionStore'
import { uiThemeLabel, useUiTheme } from '@/composables/useUiTheme'

const route = useRoute()
const router = useRouter()

const { mode, cycleMode } = useUiTheme()
const themeLabel = computed(() => uiThemeLabel(mode.value))
const themeIcon = computed(() =>
  mode.value === 'auto' ? Cloudy : mode.value === 'dark' ? Moon : Sunny,
)

const navItems = [
  { name: 'shelf', label: '书架', to: '/', icon: Reading },
  { name: 'book-home', label: '书源', to: '/bookSource', icon: Document },
  { name: 'rss-home', label: '订阅', to: '/rssSource', icon: Notebook },
  { name: 'rules', label: '规则', to: '/rules', icon: Tools },
  { name: 'settings', label: '我的', to: '/settings', icon: Setting },
] as const

const activeName = computed(() => {
  const name = String(route.name ?? '')
  if (name === 'book' || name === 'chapter') return 'shelf'
  return name
})

const connection = useConnectionStore()
const { connectStatus, connectType } = storeToRefs(connection)

const go = (path: string) => router.push(path)
</script>

<style scoped>
.layout {
  display: flex;
  min-height: 100vh;
  background: var(--app-bg);
  color: var(--app-text);
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  width: var(--app-sidebar-width);
  height: 100vh;
  flex: 0 0 var(--app-sidebar-width);
  padding: 18px 12px 12px;
  border-right: 1px solid var(--app-border);
  background: var(--app-bg);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 18px;
  cursor: pointer;
}

.brand-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--app-accent);
  color: #fff;
  font-family: var(--app-font-serif);
  font-size: 19px;
  font-weight: 600;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.brand-text b {
  font-size: 16px;
  font-weight: 600;
}

.brand-text i {
  font-style: normal;
  font-size: 11px;
  color: var(--app-text-3);
}

.nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  color: var(--app-text-2);
  font-size: 14px;
  transition: background 0.15s ease, color 0.15s ease;
}

.nav-item:hover {
  background: var(--app-surface-2);
  color: var(--app-text);
}

.nav-item.active {
  background: var(--app-accent-soft);
  color: var(--app-accent);
  font-weight: 600;
}

.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--app-border);
}

.theme-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--app-border);
  border-radius: 10px;
  background: var(--app-surface);
  color: var(--app-text-2);
  font-size: 12px;
  cursor: pointer;
}

.theme-btn:hover {
  color: var(--app-text);
}

.connect {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px;
  font-size: 11px;
  color: var(--app-text-3);
  min-width: 0;
}

.connect i {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--app-text-3);
}

.connect.success i {
  background: #4c9a5a;
}

.connect.danger i {
  background: var(--app-danger);
}

.main {
  flex: 1;
  min-width: 0;
}

.bottom-nav {
  display: none;
}

@media (max-width: 767px) {
  .sidebar {
    display: none;
  }

  .main {
    padding-bottom: calc(60px + env(safe-area-inset-bottom));
  }

  .bottom-nav {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 20;
    display: flex;
    height: calc(56px + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--app-surface);
    border-top: 1px solid var(--app-border);
  }

  .bottom-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    font-size: 11px;
    color: var(--app-text-2);
  }

  .bottom-item.active {
    color: var(--app-accent);
    font-weight: 600;
  }
}
</style>
