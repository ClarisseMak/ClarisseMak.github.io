<script setup>
defineProps({ image: Object, sizes: { type: String, default: '76vw' }, eager: Boolean, decorative: Boolean })
</script>
<template>
  <img
    :src="image.src"
    :width="image.width"
    :height="image.height"
    :srcset="image.variants?.map((v) => v.src + ' ' + v.width + 'w').join(', ')"
    :sizes="sizes"
    :alt="decorative ? '' : image.alt"
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
  />
</template>
