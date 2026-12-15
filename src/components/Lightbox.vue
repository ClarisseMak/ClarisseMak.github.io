<script setup>
import { ref, nextTick } from 'vue'
const dialog = ref(),
  image = ref(),
  large = ref(false),
  area = ref()
async function show(item) {
  image.value = item
  await nextTick()
  dialog.value.showModal()
  area.value.scrollTo(0, 0)
}
async function zoom(event) {
  const box = area.value.firstElementChild.getBoundingClientRect()
  const x = event ? (event.clientX - box.left) / box.width : 0.5
  const y = event ? (event.clientY - box.top) / box.height : 0.5
  large.value = !large.value
  await nextTick()
  const el = area.value.firstElementChild
  area.value.scrollTo(el.clientWidth * x - innerWidth / 2, el.clientHeight * y - innerHeight / 2)
}
defineExpose({ show })
</script>
<template>
  <dialog ref="dialog" id="lightbox" aria-label="View image" :class="{ large }" @close="large = false">
    <div ref="area" id="zoomarea" @click.self="dialog.close()">
      <img
        v-if="image"
        :src="image.src"
        :alt="image.alt"
        :style="{ '--zooms': 'max(145vw, ' + image.width + 'px)' }"
        @click="zoom"
      />
    </div>
    <div id="zoomnav">
      <button @click="zoom()">{{ large ? 'Fit' : 'Enlarge' }}</button
      ><button @click="dialog.close()">Close</button>
    </div>
  </dialog>
</template>
