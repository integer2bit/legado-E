<template>
  <h2 class="chapter-title">{{ seg.title }}</h2>

  <div v-if="seg.loading" class="center small-pad">
    <span class="spinner"></span>
  </div>

  <div v-else-if="seg.error" class="error">
    <p>加载失败：{{ seg.error }}</p>
    <el-button size="small" @click.stop="$emit('reload')">重试</el-button>
  </div>

  <template v-else>
    <template v-for="(p, i) in seg.paras" :key="i">
      <img
        v-if="isImagePara(p)"
        class="para-img full"
        :src="imgSrc(extractImgSrc(p)!)"
        :loading="scrollMode ? 'lazy' : undefined"
        alt=""
        @load="$emit('imgLoad')"
        @error.once="onImgError"
      />
      <p
        v-else
        class="para"
        v-html="renderPara(p)"
      ></p>
    </template>
  </template>
</template>

<script setup lang="ts">
import type { Segment } from '@/components/reader/types'

const props = withDefaults(
  defineProps<{
    seg: Segment
    imgSrc: (src: string) => string
    scrollMode?: boolean
  }>(),
  { scrollMode: false },
)

defineEmits<{ imgLoad: []; reload: [] }>()

const imgPattern = /<img[^>]*src=['"]([^'"]+)['"][^>]*>/i
const imgPatternAll = /<img[^>]*src=['"]([^'"]+)['"][^>]*>/g

const isImagePara = (p: string) => /^\s*<img[^>]*src[^>]+>\s*$/i.test(String(p))

const extractImgSrc = (p: string) => p.match(imgPattern)?.[1] ?? null

const renderPara = (p: string) =>
  String(p).replace(imgPatternAll, (match, src: string) => {
    if (/^data:image/i.test(src)) return match
    return match.replace(src, props.imgSrc(src))
  })

const onImgError = (evt: Event) => {
  const target = evt.target as HTMLImageElement
  const raw = target.getAttribute('src')
  if (!raw) return
  const proxied = props.imgSrc(raw)
  if (target.src !== proxied) target.src = proxied
}
</script>

<style scoped>
.chapter-title {
  display: var(--r-title-display, block);
  text-align: var(--r-title-align, left);
  font-size: var(--r-title-size, 1.4em);
  font-weight: 700;
  margin: var(--r-title-top, 0.4em) 0 var(--r-title-bottom, 1.2em);
  line-height: 1.4;
  letter-spacing: 0.02em;
}

.center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.small-pad {
  height: 120px;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.para {
  margin: 0 0 var(--r-para-gap);
  text-indent: var(--r-indent);
  text-align: justify;
  word-break: break-word;
}

.para-img {
  display: block;
  max-width: 100%;
  margin: 0.5em auto;
  border-radius: 4px;
}

.para-img.full {
  width: 100%;
}

.error {
  padding: 24px 0;
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 15px;
}
</style>
