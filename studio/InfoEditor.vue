<script setup>
import { computed } from 'vue'

const props = defineProps({ info: Object, projects: Array })
defineEmits(['edit'])
const publications = computed(() => props.projects.filter((p) => p.citation))

function toggle(slug, visible) {
  const hidden = new Set(props.info.hiddenPublications)
  if (visible) hidden.delete(slug)
  else hidden.add(slug)
  props.info.hiddenPublications = [...hidden]
}
</script>

<template>
  <fieldset class="info-editor">
    <section class="form">
      <label
        >个人简介
        <textarea v-model="info.statement" class="statement" rows="3" required></textarea>
      </label>
      <label
        >教育经历
        <textarea v-model="info.education" rows="4" placeholder="每行一项，留空隐藏"></textarea>
      </label>
      <label
        >联系邮箱
        <input v-model="info.email" type="email" placeholder="留空隐藏" />
      </label>
      <div class="contacts">
        <div class="bar">
          <h2>外部链接</h2>
          <button class="link" @click="info.links.push({ label: '', url: '' })">添加链接</button>
        </div>
        <div v-for="(link, i) in info.links" :key="i" class="contact">
          <input v-model="link.label" aria-label="链接名称" placeholder="名称" />
          <input v-model="link.url" type="url" aria-label="链接网址" placeholder="https://…" />
          <button @click="info.links.splice(i, 1)">移除</button>
        </div>
      </div>
    </section>
    <section class="form papers">
      <h2>出版物</h2>
      <small>勾选要在 Info 展示的论文。题名和刊名来自项目的论文引用，公开版只显示已纳入构建的项目。</small>
      <div v-for="p in publications" :key="p.slug" class="paper">
        <label class="check">
          <input
            type="checkbox"
            :checked="!info.hiddenPublications.includes(p.slug)"
            @change="toggle(p.slug, $event.target.checked)"
          />
          <span>{{ p.citation.split('\n')[0] }}</span>
        </label>
        <div class="bar">
          <small>{{ p.title }}{{ p.status === 'draft' ? ' · 草稿' : '' }}</small>
          <button class="link" @click="$emit('edit', p)">编辑引用</button>
        </div>
      </div>
      <small v-if="!publications.length">在「项目信息」中填写论文引用后即可选择。</small>
    </section>
  </fieldset>
</template>

<style scoped>
.info-editor {
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(270px, 1fr);
  align-items: start;
  gap: var(--gap);
  border-top: 1px solid var(--line);
}
.form {
  min-width: 0;
}
textarea.statement {
  font: 400 clamp(24px, 2.2vw, 40px)/1.16 var(--serif);
  letter-spacing: -0.025em;
  padding: 14px;
}
.contacts,
.papers {
  display: grid;
  gap: 14px;
}
.contact {
  display: grid;
  grid-template-columns: 1fr 2.4fr auto;
  gap: 12px;
}
.paper {
  border-top: 1px solid var(--line);
  padding-top: 16px;
  overflow-wrap: anywhere;
}
.paper .check {
  align-items: start;
  cursor: pointer;
  font-size: 16px;
}
.paper input {
  flex-shrink: 0;
  margin-top: 5px;
}
.paper .bar {
  margin: 12px 0 0 24px;
}
.paper button {
  flex-shrink: 0;
}
@media (max-width: 1100px) {
  .info-editor {
    grid-template-columns: 1fr;
  }
}
</style>
