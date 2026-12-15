<script setup>
import { useRoute } from 'vue-router'
import { inject } from 'vue'
const { brand } = inject('portfolio')
const route = useRoute()
const tabs = { Work: '/', Index: '/index/', Info: '/info/' }
function current(path) {
  if (route.path === path) return 'page'
  if (path === '/' && route.params.slug) return 'location'
}
</script>

<template>
  <div id="paper">
    <header id="mast">
      <a class="name" href="/">{{ brand.first }} <i v-if="brand.last">{{ brand.last }}</i></a>
      <nav aria-label="Browse">
        <a v-for="(path, name) in tabs" :key="name" :href="path" :aria-current="current(path)">{{ name }}</a>
      </nav>
    </header>
    <main id="page"><router-view /></main>
  </div>
</template>
