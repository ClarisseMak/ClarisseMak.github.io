<script setup>
import { computed } from 'vue'
import { preview, roles, size, locationOf } from './model.js'
const props = defineProps({ p: Object, id: String, images: Array })
defineEmits(['shift', 'move'])
const asset = computed(() => props.p.assets[props.id])
const media = computed(() => props.p.media[props.id])
const group = computed(() => locationOf(props.p, props.id))
const position = computed(() => props.p[group.value]?.indexOf(props.id))
</script>

<template>
  <aside class="inspector">
    <div class="bar">
      <h2>素材详情</h2>
      <small>{{ size(media.size) }}</small>
    </div>
    <video
      v-if="media.kind === 'video'"
      :src="'/media/' + media.src"
      :poster="'/media/' + media.poster"
      preload="none"
      controls
    ></video>
    <img
      v-else-if="media.kind === 'image'"
      class="inspect-img"
      :src="preview(media, true)"
      :alt="asset.alt"
    />
    <a v-else-if="media.kind === 'pdf'" :href="'/media/' + media.src" :download="asset.name" class="link"
      >下载 PDF</a
    >
    <p class="error" v-else>{{ media.error }}</p>
    <div class="file">
      {{ asset.name }}<small v-if="media.width">{{ media.width }} × {{ media.height }} px · 网页版</small>
    </div>
    <div v-if="media.kind === 'image'" class="bar">
      <button class="link" @click="p.cover = p.cover === id ? '' : id">
        {{ p.cover === id ? '恢复首项封面' : '设为项目封面' }}
      </button>
    </div>
    <label v-if="media.kind === 'video'"
      >播放前静帧
      <select v-model="asset.poster">
        <option value="">自动取帧</option>
        <option v-for="k in images" :key="k" :value="k">{{ p.assets[k].name }}</option>
      </select>
    </label>
    <label
      >归属
      <select :value="group" @change="$emit('move', $event.target.value)">
        <template v-for="(label, key) in roles" :key="key">
          <option v-if="key === 'shelf' || (key === 'documents') === (media.kind === 'pdf')" :value="key">
            {{ label }}
          </option>
        </template>
      </select>
    </label>
    <div class="bar" v-if="group !== 'shelf'">
      <button class="link" :disabled="position === 0" @click="$emit('shift', -1)">前移</button>
      <small>{{ position + 1 }} / {{ p[group].length }}</small>
      <button class="link" :disabled="position === p[group].length - 1" @click="$emit('shift', 1)">
        后移
      </button>
    </div>
    <label v-if="group === 'primary' && position >= (p.heroPair ? 2 : 1)"
      >主序列排版
      <select v-model="asset.layout">
        <option value="single">单幅</option>
        <option value="pair">与下一项并排</option>
        <option value="icons">连续图标组</option>
      </select>
    </label>
    <label v-if="['video', 'image'].includes(media.kind)"
      >YouTube 视频链接
      <input
        type="url"
        v-model.trim="asset.youtube"
        placeholder="https://youtu.be/…"
        @input="asset.approved = false"
      />
      <small v-if="group === 'shelf'">移到主要作品或过程栏即可播放。单独用作封面时只展示图片。</small>
      <small v-else
        >{{
          media.kind === 'image' ? '以这张图为播放前静帧。' : '填写后构建时省略本地视频。'
        }}点击播放后才连接 YouTube。更换链接并保存后需重新确认公开范围。</small
      >
    </label>
    <label
      >{{ media.kind === 'pdf' ? '下载标题' : '图注' }}<input v-model="asset.caption" placeholder="可选"
    /></label>
    <label v-if="media.kind !== 'pdf'">
      素材说明
      <textarea v-model="asset.description" rows="5" placeholder="展示在图注下方，可分段填写"></textarea>
    </label>
    <label v-if="media.kind !== 'pdf'"
      >替代文本<textarea rows="2" v-model="asset.alt" placeholder="描述画面内容"></textarea>
    </label>
    <label class="check"><input type="checkbox" v-model="asset.approved" />允许公开展示此版本</label>
  </aside>
</template>
