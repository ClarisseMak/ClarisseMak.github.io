<script setup>
import { ref } from 'vue'
import ArtImage from './ArtImage.vue'
const props = defineProps({ item: Object, hero: Boolean, sizes: String, hideCaption: Boolean })
const emit = defineEmits(['zoom'])
const playing = ref(false)
</script>
<template>
  <figure :class="{ film: item.kind !== 'image' }">
    <button
      v-if="item.kind === 'image'"
      class="figure-link"
      :aria-label="'Enlarge ' + item.alt"
      @click="emit('zoom', item)"
    >
      <ArtImage :image="item" :eager="hero" :sizes="sizes" />
    </button>
    <div v-else-if="!playing && item.kind === 'youtube'" class="youtube-preview">
      <ArtImage :image="item.poster" :eager="hero" :sizes="sizes" />
      <button type="button" class="play youtube-play" @click="playing = true">
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
          <path d="M3 1.5 14 8 3 14.5Z" />
        </svg>
        Play Video on YouTube
      </button>
    </div>
    <button v-else-if="!playing" class="play local-play" :aria-label="'Play ' + item.alt" @click="playing = true">
      <ArtImage :image="item.poster" :eager="hero" :sizes="sizes" />
      <span>Play</span>
    </button>
    <template v-else-if="item.kind === 'youtube'">
      <iframe
        class="youtube"
        :title="item.alt"
        :src="'https://www.youtube-nocookie.com/embed/' + item.videoId + '?autoplay=1&playsinline=1'"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowfullscreen
      ></iframe>
      <a class="external-video" :href="item.src" target="_blank" rel="noopener">Open in YouTube ↗</a>
    </template>
    <video
      v-else
      controls
      playsinline
      autoplay
      :src="props.item.src"
      :poster="item.poster.src"
      :aria-label="item.alt"
    ></video>
    <figcaption v-if="!hideCaption && (item.caption || item.description)">
      <span v-if="item.caption">{{ item.caption }}</span>
      <p v-if="item.description">{{ item.description }}</p>
    </figcaption>
  </figure>
</template>
