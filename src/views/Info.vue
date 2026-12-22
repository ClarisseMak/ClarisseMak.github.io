<script setup>
import { inject } from 'vue'
const { info } = inject('portfolio')
</script>
<template>
  <article class="profile">
    <div class="small" :class="{ 'with-avatar': info.avatar }">
      <img v-if="info.avatar" class="avatar" :src="info.avatar.src" :alt="info.avatar.alt" />
      <a v-if="info.email" :href="'mailto:' + info.email">{{ info.email }}</a>
      <a v-for="(link, i) in info.links" :key="i" :href="link.url" target="_blank" rel="noopener">{{
        link.label
      }}</a>
    </div>
    <div>
      <h1 class="word">{{ info.statement }}</h1>
      <div v-if="info.education" class="line">
        <span class="meta">Education</span>
        <div class="education">{{ info.education }}</div>
      </div>
      <div v-for="p in info.publications" :key="p.slug" class="line">
        <span class="meta">Publication</span>
        <div>
          <a :href="'/work/' + p.slug + '/'">{{ p.title }}</a>
          <span v-if="p.source" class="meta">{{ p.source }}</span>
        </div>
      </div>
    </div>
  </article>
</template>
