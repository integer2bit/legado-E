import { createApp } from 'vue'
import App from './App.vue'
import store from '@/store'
import router from '@/router'
import 'element-plus/theme-chalk/dark/css-vars.css'
import './assets/theme.css'
import { useUiTheme } from '@/composables/useUiTheme'

// 界面主题（浅色/深色/跟随系统）由 UI 自己管理，
// 阅读页的正文主题仍然使用 webReadConfig.theme，两者互不影响
useUiTheme()

createApp(App).use(store).use(router).mount('#app')

window.addEventListener('vite:preloadError', event => {
  event.preventDefault()
})
