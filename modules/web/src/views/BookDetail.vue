<template>
  <div class="detail page">
    <div class="back" @click="goBack">
      <el-icon><ArrowLeft /></el-icon>
      <span>书架</span>
    </div>

    <div v-if="loading" class="detail-card card">
      <div class="skeleton-cover"></div>
      <div class="skeleton-lines">
        <div class="skeleton-line w60"></div>
        <div class="skeleton-line w40"></div>
        <div class="skeleton-line"></div>
      </div>
    </div>

    <div v-else-if="!book" class="empty">
      <el-empty description="没有找到这本书，可能已从书架删除">
        <el-button type="primary" @click="goBack">返回书架</el-button>
      </el-empty>
    </div>

    <template v-else>
      <div class="detail-card card">
        <div class="cover">
          <img :src="cover" alt="" @error.once="onCoverError" />
        </div>

        <div class="info">
          <h1 class="name">{{ book.name }}</h1>
          <div class="meta">
            <span>{{ book.author || '佚名' }}</span>
            <span v-if="book.originName" class="dot">·</span>
            <span v-if="book.originName">{{ book.originName }}</span>
            <span v-if="book.wordCount" class="dot">·</span>
            <span v-if="book.wordCount">{{ book.wordCount }}</span>
          </div>

          <div class="tags">
            <el-tag v-if="isLocal" size="small" type="info">本地</el-tag>
            <el-tag v-for="tag in tags" :key="tag" size="small">{{ tag }}</el-tag>
          </div>

          <div class="progress" v-if="percent > 0">
            <div class="progress-text">
              已读 {{ percent }}%
              <span v-if="book.durChapterTitle">· {{ book.durChapterTitle }}</span>
            </div>
            <div class="progress-bar"><i :style="{ width: percent + '%' }"></i></div>
          </div>

          <div class="latest">
            <span class="label">最新</span>
            <span class="ellipsis">{{ book.latestChapterTitle || '暂无' }}</span>
          </div>

          <div class="buttons">
            <el-button type="primary" @click="continueReading">
              {{ percent > 0 ? '继续阅读' : '开始阅读' }}
            </el-button>
            <el-button v-if="percent > 0" @click="readFromStart">从头阅读</el-button>
            <el-button :loading="refreshing" @click="refreshToc">刷新目录</el-button>
            <el-button type="danger" plain @click="removeBook">删除</el-button>
          </div>
        </div>
      </div>

      <div class="intro card">
        <div class="intro-title">简介</div>
        <div class="intro-body" :class="{ collapsed: !expanded }">
          {{ intro }}
        </div>
        <el-button v-if="intro.length > 120" link type="primary" @click="expanded = !expanded">
          {{ expanded ? '收起' : '展开' }}
        </el-button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'
import API from '@api'
import { useBookStore } from '@/store/bookStore'
import { openBook } from '@/utils/openBook'

const route = useRoute()
const router = useRouter()
const store = useBookStore()

const loading = ref(true)
const refreshing = ref(false)
const expanded = ref(false)

const bookUrl = computed(() => String(route.query.url ?? ''))
const book = computed(
  () => store.shelf.find(b => b.bookUrl === bookUrl.value) ?? null,
)

const intro = computed(() => {
  const b = book.value
  if (!b) return ''
  return (b.customIntro || b.intro || '暂无简介').trim()
})

const tags = computed(() => {
  const b = book.value
  if (!b) return []
  return (b.customTag || b.kind || '')
    .split(/[,，]/)
    .map(t => t.trim())
    .filter(Boolean)
    .slice(0, 4)
})

const isLocal = computed(() => {
  const origin = book.value?.origin ?? ''
  return origin.startsWith('loc_book') || origin === 'local'
})

const percent = computed(() => {
  const b = book.value
  if (!b || !b.totalChapterNum) return 0
  return Math.min(
    100,
    Math.round(((b.durChapterIndex + 1) / b.totalChapterNum) * 100),
  )
})

const cover = computed(() => {
  const b = book.value
  if (!b) return ''
  const url = b.customCoverUrl || b.coverUrl
  return url ? API.getProxyCoverUrl(url) : API.getProxyCoverUrl(b.bookUrl)
})

const onCoverError = (evt: Event) => {
  const target = evt.target as HTMLImageElement
  const fallback = API.getProxyCoverUrl(book.value?.bookUrl ?? '')
  if (target.src !== fallback) target.src = fallback
}

const continueReading = () => {
  const b = book.value
  if (!b) return
  openBook(b, b.durChapterIndex || 0, b.durChapterPos || 0)
}

const readFromStart = () => {
  const b = book.value
  if (!b) return
  openBook(b, 0, 0)
}

const refreshToc = async () => {
  const b = book.value
  if (!b || refreshing.value) return
  refreshing.value = true
  try {
    const resp = await API.refreshToc(b.bookUrl)
    if (resp.data.isSuccess) {
      await store.reloadBookShelf()
      ElMessage.success('目录已刷新')
    } else {
      ElMessage.error(resp.data.errorMsg || '刷新失败')
    }
  } catch {
    ElMessage.error('刷新失败')
  } finally {
    refreshing.value = false
  }
}

const removeBook = async () => {
  const b = book.value
  if (!b) return
  try {
    await ElMessageBox.confirm(`确定从书架删除《${b.name}》吗？`, '删除书籍', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  await API.deleteBook(b)
  store.shelf = store.shelf.filter(item => item.bookUrl !== b.bookUrl)
  ElMessage.success('已删除')
  router.replace('/')
}

const goBack = () => {
  if (window.history.length > 1) router.back()
  else router.replace('/')
}

const load = async () => {
  loading.value = true
  try {
    if (store.shelf.length === 0) await store.loadBookShelf()
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(bookUrl, load)
</script>

<style scoped>
.detail {
  padding-bottom: 96px;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
  padding: 4px 8px 4px 4px;
  border-radius: 8px;
  color: var(--app-text-2);
  font-size: 13px;
  cursor: pointer;
}

.back:hover {
  background: var(--app-surface-2);
  color: var(--app-text);
}

.detail-card {
  display: flex;
  gap: 20px;
  padding: 20px;
}

.cover {
  width: 132px;
  height: 176px;
  flex: 0 0 auto;
  border-radius: var(--app-radius-sm);
  overflow: hidden;
  background: var(--app-surface-2);
  box-shadow: var(--app-shadow);
}

.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.name {
  margin: 0;
  font-size: 22px;
  line-height: 1.3;
  font-weight: 600;
}

.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--app-text-2);
}

.meta .dot {
  color: var(--app-text-3);
}

.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.progress {
  margin-top: 4px;
}

.progress-text {
  font-size: 12px;
  color: var(--app-text-2);
}

.progress-bar {
  height: 4px;
  margin-top: 6px;
  border-radius: 999px;
  background: var(--app-surface-2);
  overflow: hidden;
}

.progress-bar i {
  display: block;
  height: 100%;
  background: var(--app-accent);
}

.latest {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--app-text-2);
  min-width: 0;
}

.latest .label {
  flex: 0 0 auto;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--app-surface-2);
  color: var(--app-text-3);
  font-size: 11px;
}

.buttons {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 8px;
}

.intro {
  margin-top: 16px;
  padding: 16px 20px;
}

.intro-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}

.intro-body {
  font-size: 14px;
  line-height: 1.8;
  color: var(--app-text-2);
  white-space: pre-wrap;
  word-break: break-word;
}

.intro-body.collapsed {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
}

.empty {
  padding: 48px 0;
}

.skeleton-cover {
  width: 132px;
  height: 176px;
  border-radius: var(--app-radius-sm);
  background: var(--app-surface-2);
  animation: pulse 1.2s infinite alternate;
}

.skeleton-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.skeleton-line {
  height: 12px;
  border-radius: 4px;
  background: var(--app-surface-2);
  animation: pulse 1.2s infinite alternate;
}

.skeleton-line.w60 {
  width: 60%;
  height: 20px;
}

.skeleton-line.w40 {
  width: 40%;
}

@keyframes pulse {
  from {
    opacity: 0.5;
  }
  to {
    opacity: 1;
  }
}

@media (max-width: 767px) {
  .detail {
    padding-bottom: 110px;
  }

  .detail-card {
    gap: 14px;
    padding: 14px;
  }

  .cover {
    width: 96px;
    height: 128px;
  }

  .name {
    font-size: 18px;
  }
}
</style>
