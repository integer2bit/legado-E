<template>
  <div class="rules page">
    <header class="page-header">
      <h2>
        替换规则
        <span class="count">{{ rules.length }}</span>
      </h2>
      <div class="actions">
        <el-input
          v-model="keyword"
          class="search"
          placeholder="搜索名称 / 正则 / 分组"
          clearable
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreate">新增</el-button>
      </div>
    </header>

    <div v-if="loading && rules.length === 0" class="empty">
      <el-empty description="正在加载…" />
    </div>

    <div v-else-if="filtered.length === 0" class="empty">
      <el-empty :description="keyword ? '没有匹配的规则' : '还没有替换规则'">
        <el-button type="primary" @click="openCreate">新增规则</el-button>
      </el-empty>
    </div>

    <div v-else class="rule-list">
      <article v-for="rule in filtered" :key="rule.id" class="card rule-item">
        <div class="rule-head">
          <el-switch
            :model-value="rule.isEnabled"
            size="small"
            @update:model-value="v => toggle(rule, Boolean(v))"
          />
          <span class="name ellipsis" @click="openEdit(rule)">{{ rule.name || '未命名规则' }}</span>
          <el-tag v-if="rule.group" size="small" type="info">{{ rule.group }}</el-tag>
          <span class="spacer"></span>
          <el-button link :icon="CaretRight" @click="openTest(rule)">测试</el-button>
          <el-button link :icon="Edit" @click="openEdit(rule)">编辑</el-button>
          <el-button link type="danger" :icon="Delete" @click="remove(rule)">删除</el-button>
        </div>

        <div class="rule-body">
          <div class="pattern mono ellipsis-2">{{ rule.pattern || '（空正则）' }}</div>
          <div class="arrow">→</div>
          <div class="replacement mono ellipsis-2">{{ rule.replacement || '（删除匹配内容）' }}</div>
        </div>

        <div class="rule-tags">
          <el-tag size="small" :type="rule.isRegex ? 'warning' : 'info'">
            {{ rule.isRegex ? '正则' : '文本' }}
          </el-tag>
          <el-tag v-if="rule.scopeTitle" size="small">标题</el-tag>
          <el-tag v-if="rule.scopeContent" size="small">正文</el-tag>
          <el-tag v-if="rule.excludeScope" size="small" type="info">
            排除 {{ rule.excludeScope }}
          </el-tag>
          <el-tag v-if="!rule.isEnabled" size="small" type="info">已停用</el-tag>
        </div>
      </article>
    </div>

    <!-- 编辑 -->
    <el-dialog
      v-model="editVisible"
      :title="editing && editing.id ? '编辑替换规则' : '新增替换规则'"
      width="min(640px, 92vw)"
      destroy-on-close
    >
      <el-form v-if="editing" label-width="84px" label-position="left">
        <el-form-item label="名称" required>
          <el-input v-model="editing.name" placeholder="规则名称" />
        </el-form-item>
        <el-form-item label="分组">
          <el-input v-model="editing.group" placeholder="可选" />
        </el-form-item>
        <el-form-item label="查找" required>
          <el-input
            v-model="editing.pattern"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 6 }"
            placeholder="要查找的文本或正则"
          />
        </el-form-item>
        <el-form-item label="替换为">
          <el-input
            v-model="editing.replacement"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 6 }"
            placeholder="留空表示删除匹配内容"
          />
        </el-form-item>
        <el-form-item label="使用正则">
          <el-switch v-model="editing.isRegex" />
          <span v-if="editing.isRegex" class="inline-field">
            超时
            <el-input-number
              v-model="editing.timeoutMillisecond"
              :min="100"
              :max="60000"
              :step="100"
              size="small"
              controls-position="right"
            />
            ms
          </span>
        </el-form-item>
        <el-form-item label="作用范围">
          <el-checkbox v-model="editing.scopeTitle">标题</el-checkbox>
          <el-checkbox v-model="editing.scopeContent">正文</el-checkbox>
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="editing.isEnabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <!-- 测试 -->
    <el-dialog v-model="testVisible" title="测试替换规则" width="min(640px, 92vw)">
      <div class="test-rule mono ellipsis">{{ testing?.pattern }}</div>
      <el-input
        v-model="testText"
        type="textarea"
        :autosize="{ minRows: 5, maxRows: 10 }"
        placeholder="粘贴一段正文进行测试"
      />
      <div v-if="testResult !== ''" class="test-result">
        <div class="test-result-title">替换结果</div>
        <pre class="mono">{{ testResult }}</pre>
      </div>
      <template #footer>
        <el-button @click="testVisible = false">关闭</el-button>
        <el-button type="primary" :loading="testingRun" @click="runTest">测试</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  CaretRight,
  Delete,
  Edit,
  Plus,
  Refresh,
  Search,
} from '@element-plus/icons-vue'
import API from '@api'

interface ReplaceRule {
  id: number
  name: string
  group?: string | null
  pattern: string
  replacement: string
  scope?: string | null
  scopeTitle: boolean
  scopeContent: boolean
  excludeScope?: string | null
  isEnabled: boolean
  isRegex: boolean
  timeoutMillisecond: number
  order: number
}

const rules = ref<ReplaceRule[]>([])
const keyword = ref('')
const loading = ref(false)

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return rules.value
  return rules.value.filter(
    r =>
      r.name.toLowerCase().includes(k) ||
      r.pattern.toLowerCase().includes(k) ||
      (r.group ?? '').toLowerCase().includes(k),
  )
})

const load = async () => {
  loading.value = true
  try {
    const resp = await API.getReplaceRules()
    if (!resp.data.isSuccess) {
      ElMessage.error(resp.data.errorMsg || '加载失败')
      return
    }
    const raw = resp.data.data
    rules.value = raw ? (JSON.parse(raw) as ReplaceRule[]) : []
  } catch {
    ElMessage.error('替换规则解析失败')
  } finally {
    loading.value = false
  }
}

const emptyRule = (): ReplaceRule => ({
  id: 0,
  name: '',
  group: '',
  pattern: '',
  replacement: '',
  scope: null,
  scopeTitle: false,
  scopeContent: true,
  excludeScope: null,
  isEnabled: true,
  isRegex: true,
  timeoutMillisecond: 3000,
  // Int.MIN_VALUE：App 端会分配一个新的排序号
  order: -2147483648,
})

const editing = ref<ReplaceRule | null>(null)
const editVisible = ref(false)
const saving = ref(false)

const openCreate = () => {
  editing.value = emptyRule()
  editVisible.value = true
}

const openEdit = (rule: ReplaceRule) => {
  editing.value = JSON.parse(JSON.stringify(rule))
  editVisible.value = true
}

const save = async () => {
  const rule = editing.value
  if (!rule) return
  if (!rule.name.trim()) return ElMessage.warning('请填写规则名称')
  if (!rule.pattern.trim()) return ElMessage.warning('请填写查找内容')
  saving.value = true
  try {
    const resp = await API.saveReplaceRule(rule)
    if (resp.data.isSuccess) {
      ElMessage.success('已保存')
      editVisible.value = false
      await load()
    } else {
      ElMessage.error(resp.data.errorMsg || '保存失败')
    }
  } finally {
    saving.value = false
  }
}

const toggle = async (rule: ReplaceRule, enabled: boolean) => {
  const updated = { ...rule, isEnabled: enabled }
  rule.isEnabled = enabled
  const resp = await API.saveReplaceRule(updated)
  if (!resp.data.isSuccess) {
    rule.isEnabled = !enabled
    ElMessage.error(resp.data.errorMsg || '保存失败')
  }
}

const remove = async (rule: ReplaceRule) => {
  try {
    await ElMessageBox.confirm(`确定删除规则「${rule.name}」吗？`, '删除规则', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const resp = await API.deleteReplaceRule(rule)
  if (resp.data.isSuccess) {
    rules.value = rules.value.filter(r => r.id !== rule.id)
    ElMessage.success('已删除')
  } else {
    ElMessage.error(resp.data.errorMsg || '删除失败')
  }
}

const testing = ref<ReplaceRule | null>(null)
const testVisible = ref(false)
const testText = ref('')
const testResult = ref('')
const testingRun = ref(false)

const openTest = (rule: ReplaceRule) => {
  testing.value = rule
  testText.value = ''
  testResult.value = ''
  testVisible.value = true
}

const runTest = async () => {
  if (!testing.value) return
  if (!testText.value.trim()) return ElMessage.warning('请输入测试文本')
  testingRun.value = true
  testResult.value = ''
  try {
    const resp = await API.testReplaceRule({
      rule: testing.value,
      text: testText.value,
    })
    if (resp.data.isSuccess) {
      testResult.value = String(resp.data.data ?? '')
    } else {
      ElMessage.error(resp.data.errorMsg || '测试失败')
    }
  } finally {
    testingRun.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.rules {
  padding-bottom: 96px;
}

.count {
  margin-left: 6px;
  font-size: 13px;
  font-weight: 400;
  color: var(--app-text-3);
}

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.actions .search {
  width: 240px;
}

.rule-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rule-item {
  padding: 12px 16px;
}

.rule-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.rule-head .name {
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  min-width: 0;
}

.rule-head .name:hover {
  color: var(--app-accent);
}

.spacer {
  flex: 1;
}

.rule-body {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--app-text-2);
}

.pattern,
.replacement {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--app-surface-2);
}

.arrow {
  color: var(--app-text-3);
}

.rule-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.empty {
  padding: 48px 0;
}

.inline-field {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 12px;
  font-size: 12px;
  color: var(--app-text-2);
}

.inline-field :deep(.el-input-number) {
  width: 110px;
}

.test-rule {
  margin-bottom: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--app-surface-2);
  font-size: 12px;
  color: var(--app-text-2);
}

.test-result {
  margin-top: 12px;
}

.test-result-title {
  margin-bottom: 4px;
  font-size: 12px;
  color: var(--app-text-2);
}

.test-result pre {
  margin: 0;
  padding: 10px;
  max-height: 240px;
  overflow: auto;
  border-radius: 8px;
  background: var(--app-surface-2);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 767px) {
  .rules {
    padding-bottom: 110px;
  }

  .rule-head {
    flex-wrap: wrap;
  }

  .rule-head .name {
    flex: 1 1 auto;
    max-width: calc(100% - 120px);
  }

  .rule-head .spacer {
    display: none;
  }

  .rule-head :deep(.el-button) {
    margin-left: 0;
  }

  .actions .search {
    width: 100%;
    order: -1;
  }

  .rule-body {
    flex-direction: column;
    align-items: stretch;
  }

  .arrow {
    display: none;
  }
}
</style>
