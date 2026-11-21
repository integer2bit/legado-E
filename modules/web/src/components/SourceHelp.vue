<template>
  <div class="source-help">
    <div class="group-title">文档</div>
    <div class="link-list">
      <a class="link-item" href="/help/#appHelp" target="_blank">APP 帮助文档</a>
      <a class="link-item" :href="`/help/#${sourcePath}`" target="_blank">
        {{ sourceTitle }}制作教程
      </a>
      <a class="link-item" href="/help/#jsHelp" target="_blank">JS 变量和函数</a>
      <a class="link-item" href="/help/#xpathHelp" target="_blank">XPath 语法教程</a>
      <a class="link-item" href="/help/#regexHelp" target="_blank">正则表达式教程</a>
      <a class="link-item" href="/help/#txtTocRuleHelp" target="_blank">TXT 目录正则说明</a>
      <a class="link-item" href="/help/#debugHelp" target="_blank">书源调试说明</a>
      <a class="link-item" href="/help/#httpTTSHelp" target="_blank">在线朗读规则</a>
      <a class="link-item" href="/help/#webDavBookHelp" target="_blank">WebDav 书籍使用教程</a>
      <a class="link-item" href="/help/#webDavHelp" target="_blank">WebDav 备份教程</a>
      <a class="link-item" href="https://regexr-cn.com/" target="_blank">
        正则表达式在线验证工具
      </a>
    </div>

    <div class="group-title">正则小抄</div>
    <div class="tips">
      <div class="tip">
        <code>^$()[]{}.?+*|</code>
        <span>这些是 Java 正则特殊符号，匹配需转义</span>
      </div>
      <div class="tip"><code>(?s)</code><span>前缀表示跨行解析</span></div>
      <div class="tip"><code>(?m)</code><span>前缀表示逐行匹配</span></div>
      <div class="tip"><code>(?i)</code><span>前缀表示忽略大小写</span></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref } from 'vue'

const isBookSource = inject<Ref<boolean>>('isBookSource', ref(true))
const sourceTitle = computed(() => (isBookSource.value ? '书源' : '订阅源'))
const sourcePath = computed(() =>
  isBookSource.value ? 'ruleHelp' : 'rssRuleHelp',
)
</script>

<style scoped>
.source-help {
  padding-bottom: 24px;
}

.group-title {
  margin: 12px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--app-text-3);
}

.link-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  overflow: hidden;
}

.link-item {
  padding: 9px 12px;
  border-bottom: 1px solid var(--app-border);
  font-size: 13px;
  color: var(--app-text);
  background: var(--app-surface);
}

.link-item:last-child {
  border-bottom: 0;
}

.link-item:hover {
  color: var(--app-accent);
  background: var(--app-surface-2);
}

.tips {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.tip {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 12px;
  color: var(--app-text-2);
}

.tip code {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--app-surface-2);
  font-size: 11px;
}
</style>
