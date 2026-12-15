<script setup>
import { inject, ref, onMounted } from 'vue'
import Arrow from '../components/Arrow.vue'
import Lightbox from '../components/Lightbox.vue'
import MediaBlock from '../components/MediaBlock.vue'
import Statement from '../components/Statement.js'
import CreditText from '../components/CreditText.js'

const { project: p, catalog } = inject('portfolio')
const next = catalog[(catalog.findIndex((c) => c.slug === p.slug) + 1) % catalog.length]
const lightbox = ref(),
  expanded = ref(false)
const visible = p.primary.length ? p.primary : [p.cover]
const head = visible.slice(0, p.heroPair ? 2 : 1)
const rest = visible.slice(head.length)
const groups = []
for (let i = 0; i < rest.length; ) {
  const item = rest[i++],
    items = [item]
  if (item.layout === 'icons') {
    while (rest[i]?.layout === 'icons') items.push(rest[i++])
  } else if (item.layout === 'pair' && i < rest.length) items.push(rest[i++])
  groups.push({
    items,
    style:
      item.layout === 'icons'
        ? 'symbols'
        : items.length === 1
          ? 'alone'
          : items.every((a) => a.width < a.height)
            ? 'duet tall'
            : 'duet',
  })
}
function zoom(item) {
  lightbox.value.show(item)
}
onMounted(() => sessionStorage.setItem('last-work', p.slug))
</script>
<template>
  <article class="project">
    <div class="opening">
      <div class="text">
        <h1>{{ p.title }}</h1>
        <div v-if="p.meta" class="meta">{{ p.meta }}</div>
        <Statement v-if="p.summary" :text="p.summary" />
        <a v-if="p.link" class="caption-link" :href="p.link" target="_blank" rel="noopener">{{
          p.linkLabel || 'View project'
        }}</a>
        <div v-if="p.citation" class="cite aux">{{ p.citation }}</div>
        <a v-for="doc in p.documents" :key="doc.src" :href="doc.src" download class="caption-link"
          >{{ doc.caption || 'Download' }} · PDF · {{ Math.ceil(doc.size / 1024) }} KB</a
        >
      </div>
      <div class="leadart">
        <div
          v-if="p.heroPair"
          class="comparison"
          :style="{ gridTemplateColumns: head.map((a) => a.width / a.height + 'fr').join(' ') }"
        >
          <MediaBlock v-for="item in head" :key="item.src" :item="item" hero sizes="44vw" @zoom="zoom" />
        </div>
        <MediaBlock v-else :item="head[0]" hero sizes="58vw" @zoom="zoom" />
      </div>
    </div>
    <div v-if="groups.length" class="sequence">
      <div v-for="group in groups" :key="group.items[0].src" :class="group.style">
        <MediaBlock
          v-for="item in group.items"
          :key="item.src"
          :item="item"
          :sizes="group.style === 'symbols' ? '10vw' : group.style === 'alone' ? '68vw' : '46vw'"
          @zoom="zoom"
        />
      </div>
    </div>
    <details v-if="p.process.length" class="traces" @toggle="expanded = $event.target.open">
      <summary>Process</summary>
      <div v-if="expanded" class="studies">
        <MediaBlock v-for="item in p.process" :key="item.src" :item="item" sizes="30vw" @zoom="zoom" />
      </div>
    </details>
    <p v-if="p.credits" class="aux credits"><CreditText :text="p.credits" /></p>
    <footer class="end">
      <a href="/index/">Index</a>
      <a v-if="catalog.length > 1" :href="'/work/' + next.slug + '/'">{{ next.title }}<Arrow /></a>
    </footer>
  </article>
  <Lightbox ref="lightbox" />
</template>
