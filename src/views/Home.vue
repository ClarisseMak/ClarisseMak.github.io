<script setup>
import { computed, inject, onMounted, onUnmounted, ref } from 'vue'
import Arrow from '../components/Arrow.vue'
import ArtImage from '../components/ArtImage.vue'
import WorkTitle from '../components/WorkTitle.vue'

const props = defineProps({ list: Boolean })
const { catalog } = inject('portfolio')
const selected = ref(0)
const spread = ref(false)
const current = computed(() => catalog[selected.value])
const strip = ref(null)
const ratio = (p) => p.cover.width / p.cover.height
const path = (p) => '/work/' + p.slug + '/'
const rows = computed(() => {
  const groups = []
  for (let i = 0; i < catalog.length; ) {
    const left = catalog[i++],
      right = catalog[i]
    const pair = right && Math.min(ratio(left), ratio(right)) / (ratio(left) + ratio(right)) > 0.26
    groups.push(pair ? [left, catalog[i++]] : [left])
  }
  return groups
})
function choose(i) {
  if (!catalog.length) return
  selected.value = (i + catalog.length) % catalog.length
  strip.value?.children[selected.value]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  sessionStorage.setItem('last-work', current.value.slug)
}
function changeLayout() {
  spread.value = !spread.value
  sessionStorage.setItem('layout', spread.value ? 'spread' : 'single')
  window.scrollTo(0, 0)
}
function key(e) {
  if (e.altKey || e.ctrlKey || e.metaKey || props.list) return
  if (e.key.toLowerCase() === 'l') changeLayout()
  if (!spread.value && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    choose(selected.value + (e.key === 'ArrowLeft' ? -1 : 1))
  }
}
onMounted(() => {
  window.addEventListener('keydown', key)
  spread.value = sessionStorage.getItem('layout') === 'spread'
  const i = catalog.findIndex((p) => p.slug === sessionStorage.getItem('last-work'))
  if (i >= 0) choose(i)
})
onUnmounted(() => window.removeEventListener('keydown', key))
</script>

<template>
  <div v-if="!current" class="writing">No work to display.</div>
  <div v-else-if="list" class="catalogue">
    <div class="entries">
      <a
        v-for="(p, i) in catalog"
        :key="p.slug"
        :href="path(p)"
        class="row"
        :class="{ hot: i === selected }"
        @mouseenter="choose(i)"
        @focus="choose(i)"
      >
        <WorkTitle class="list-title" :title="p.title" />
        <span class="kind">{{ p.meta }}</span>
      </a>
    </div>
    <a class="peek" :href="path(current)" tabindex="-1" aria-hidden="true"
      ><ArtImage :image="current.cover" sizes="42vw" eager
    /></a>
  </div>
  <div v-else-if="spread" class="sheet">
    <div
      v-for="row in rows"
      :key="row[0].slug"
      class="spread"
      :class="{ one: row.length === 1 }"
      :style="{ '--split': row.map((p) => ratio(p) + 'fr').join(' ') }"
    >
      <a v-for="p in row" :key="p.slug" class="print" :href="path(p)">
        <ArtImage :image="p.cover" sizes="65vw" />
        <div class="label">
          <WorkTitle class="underline" :title="p.title" />
        </div>
      </a>
    </div>
  </div>
  <section v-else class="focus" aria-label="Selected works">
    <div class="frame">
      <div class="canvas">
        <a
          class="lead"
          :href="path(current)"
          :style="{ width: 'min(100%, calc(var(--picture) * ' + ratio(current) + '))' }"
          :aria-label="'View ' + current.title"
        >
          <ArtImage :key="current.slug" :image="current.cover" eager />
        </a>
      </div>
      <div class="under">
        <a class="label" :href="path(current)" aria-live="polite">
          <WorkTitle :title="current.title" />
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true">
            <path d="M2 18 18 2M2 2H18V18" />
          </svg>
        </a>
        <div v-if="catalog.length > 1" ref="strip" class="strip" role="group" aria-label="Choose a project">
          <button
            v-for="(p, i) in catalog"
            :key="p.slug"
            class="thumb"
            :aria-label="p.title"
            :aria-pressed="i === selected"
            @click="choose(i)"
          >
            <ArtImage :image="p.cover" sizes="90px" decorative />
          </button>
        </div>
      </div>
    </div>
    <template v-if="catalog.length > 1">
      <button aria-label="Previous project" class="prev step" @click="choose(selected - 1)"><Arrow /></button>
      <button aria-label="Next project" class="next step" @click="choose(selected + 1)"><Arrow /></button>
      <button
        class="layout-toggle"
        @click="changeLayout"
        aria-label="Show all projects"
        title="Show all projects (L)"
      >
        <svg width="22" height="15" viewBox="0 0 22 15" fill="none" stroke="currentColor">
          <path d="M1 1h12v13H1zM17 1h4v13h-4z" />
        </svg>
      </button>
    </template>
  </section>
  <button
    v-if="spread && !list && current"
    class="layout-toggle"
    @click="changeLayout"
    aria-label="Show single project"
    title="Show single project (L)"
  >
    <svg width="22" height="15" viewBox="0 0 22 15" fill="none" stroke="currentColor">
      <path d="M1 1h20v13H1z" />
    </svg>
  </button>
</template>
