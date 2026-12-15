<script setup>
import { nextTick, ref } from 'vue'
import CreditText from '../src/components/CreditText.js'
import { toggleCreditBold } from './model.js'

const text = defineModel({ type: String, required: true })
const field = ref()

async function toggle() {
  const el = field.value
  const result = toggleCreditBold(el.value, el.selectionStart, el.selectionEnd)
  text.value = result.text
  await nextTick()
  el.focus()
  el.setSelectionRange(result.start, result.end)
}
</script>

<template>
  <div class="credit-editor">
    <div class="bar">
      <label for="credits">署名与分工</label>
      <button type="button" aria-keyshortcuts="Control+B Meta+B" @mousedown.prevent @click="toggle">
        <b>B</b> 加粗
      </button>
    </div>
    <textarea
      id="credits"
      ref="field"
      v-model="text"
      rows="4"
      aria-describedby="credit-help"
      @keydown.ctrl.b.prevent="toggle"
      @keydown.meta.b.prevent="toggle"
    ></textarea>
    <small id="credit-help">选中文字后点击加粗或按 Ctrl+B，再按一次取消。未选中时作用于当前行。</small>
    <div v-if="text.includes('**')" class="credit-preview">
      <small>署名预览</small>
      <p><CreditText :text="text" /></p>
    </div>
  </div>
</template>

<style scoped>
.credit-editor {
  display: grid;
  gap: 6px;
}
button {
  padding: 2px 9px;
  border: 1px solid var(--line);
}
b {
  margin-right: 4px;
}
.credit-preview {
  margin-top: 6px;
  padding: 12px;
  background: var(--wash);
}
.credit-preview p {
  margin-top: 6px;
  white-space: pre-line;
  overflow-wrap: anywhere;
  color: var(--muted);
}
.credit-preview :deep(strong) {
  color: var(--ink);
  font-weight: 700;
}
</style>
