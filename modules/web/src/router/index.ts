import { createWebHashHistory, createRouter } from 'vue-router'

const router = createRouter({
  // 保持 hash 模式：静态资源由 App 的 NanoHTTPD 提供，不需要服务端路由回退
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: () => import('@/components/AppLayout.vue'),
      children: [
        {
          path: '',
          name: 'shelf',
          component: () => import('@/views/BookShelf.vue'),
          meta: { title: '书架' },
        },
        {
          path: 'book',
          name: 'book',
          component: () => import('@/views/BookDetail.vue'),
          meta: { title: '书籍详情' },
        },
        {
          path: 'rules',
          name: 'rules',
          component: () => import('@/views/RulesView.vue'),
          meta: { title: '替换规则' },
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
          meta: { title: '我的' },
        },
      ],
    },
    {
      path: '/chapter',
      name: 'chapter',
      component: () => import('@/views/BookChapter.vue'),
    },
    {
      path: '/bookSource',
      name: 'book-home',
      component: () => import('@/views/SourceEditor.vue'),
      meta: { title: '书源管理' },
    },
    {
      path: '/rssSource',
      name: 'rss-home',
      component: () => import('@/views/SourceEditor.vue'),
      meta: { title: '订阅源管理' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.afterEach(to => {
  const title = to.meta.title
  if (typeof title === 'string' && title) document.title = title
})

export default router
