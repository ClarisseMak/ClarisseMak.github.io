<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { api, size, preview, cover, roles, assigned, locationOf, move, fromDraft } from './model.js'
import Inspector from './Inspector.vue'
import InfoEditor from './InfoEditor.vue'
import CreditEditor from './CreditEditor.vue'

const projects = ref([]),
  root = ref(''),
  p = ref(),
  info = ref(),
  savedInfo = ref(),
  snapshot = ref('')
const selected = ref(''),
  tab = ref('assets'),
  busy = ref(''),
  message = ref(''),
  failure = ref('')
const creator = ref(),
  checker = ref(),
  brand = ref({}),
  plan = ref({}),
  files = ref(),
  draftInput = ref(),
  report = ref([]),
  output = ref()
const draft = ref({ title: '', slug: '' }),
  over = ref(''),
  dragged = ref('')
const dirty = computed(() => {
  const current = info.value || p.value
  return !!current && snapshot.value !== JSON.stringify(current)
})
const sorted = computed(() =>
  [...projects.value].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug)),
)
const used = computed(() => assigned(p.value))
const pending = computed(() => used.value.filter((id) => !p.value.assets[id].approved))
const shelf = computed(() => Object.keys(p.value.assets).filter((id) => locationOf(p.value, id) === 'shelf'))
const images = computed(() => Object.keys(p.value.assets).filter((k) => p.value.media[k]?.kind === 'image'))
const handle = computed(
  () =>
    draft.value.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project-' + (projects.value.length + 1),
)
const tabs = { assets: '作品编排', details: '项目信息', rights: '公开范围' }
const counts = computed(() => report.value.reduce((sum, item) => sum + item.errors.length, 0))
let noticeTimer
function notify(text) {
  message.value = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (message.value = ''), 4500)
}
async function run(label, op) {
  if (busy.value) return
  failure.value = ''
  busy.value = label
  try {
    await op()
  } catch (error) {
    failure.value = error.message
  } finally {
    busy.value = ''
  }
}
function select(record, force = false, section = 'assets') {
  if (!force && dirty.value && !confirm('当前更改尚未保存。放弃修改并继续？')) return
  snapshot.value = JSON.stringify(record || savedInfo.value)
  info.value = record ? null : JSON.parse(snapshot.value)
  p.value = record ? JSON.parse(snapshot.value) : null
  selected.value = record ? record.primary[0] || record.cover || Object.keys(record.assets)[0] || '' : ''
  tab.value = section
  failure.value = ''
  sessionStorage.setItem('studio-slug', record?.slug || '@info')
  window.scrollTo(0, 0)
}
function accept(record) {
  const i = projects.value.findIndex((r) => r.slug === record.slug)
  if (i >= 0) projects.value[i] = record
  else projects.value.push(record)
  p.value = JSON.parse(JSON.stringify(record))
  snapshot.value = JSON.stringify(p.value)
}
async function load() {
  const data = await api('projects')
  projects.value = data.projects
  brand.value = data.brand
  document.title = '项目管理 · ' + [data.brand.first, data.brand.last].join(' ').trim()
  root.value = data.root
  savedInfo.value = data.info
  const last = sessionStorage.getItem('studio-slug')
  if (last === '@info') select(null)
  else if (projects.value.length) select(projects.value.find((r) => r.slug === last) || projects.value[0])
}
onMounted(() => run('正在读取素材库', load))
window.addEventListener('beforeunload', (e) => {
  if (dirty.value || busy.value) {
    e.preventDefault()
    e.returnValue = true
  }
})
function newProject() {
  if (dirty.value) {
    failure.value = '请先保存当前更改，或重新选择当前页面以放弃修改。'
    return
  }
  draft.value = { title: '', slug: '' }
  failure.value = ''
  creator.value.showModal()
}
async function create() {
  await run('正在建立项目', async () => {
    const { project } = await api('save', {
      ...draft.value,
      slug: draft.value.slug || handle.value,
      order: Math.max(0, ...projects.value.map((x) => x.order)) + 10,
    })
    accept(project)
    select(project, true)
    creator.value.close()
    notify('草稿已建立，可以拖入一批素材。')
  })
}
async function persist() {
  if (!dirty.value) return
  if (info.value) {
    const saved = await api('info', info.value)
    savedInfo.value = saved.info
    snapshot.value = JSON.stringify(saved.info)
    info.value = JSON.parse(snapshot.value)
    return
  }
  const { media, issues, layoutIssues, ...record } = p.value
  const saved = await api('save', record)
  accept(saved.project)
}
function save() {
  return run('正在保存', async () => {
    await persist()
    notify('已保存到本机')
  })
}
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    if (dirty.value) save()
  }
})
function change(id, target, before) {
  try {
    move(p.value, id, target, before)
    selected.value = id
    failure.value = ''
  } catch (e) {
    failure.value = e.message
  }
}
function shift(delta) {
  const id = selected.value
  const list = p.value[locationOf(p.value, id)]
  const index = list.indexOf(id)
  if (index + delta < 0 || index + delta >= list.length) return
  list.splice(index, 1)
  list.splice(index + delta, 0, id)
}
function approveGroup() {
  const allow = pending.value.length > 0
  for (const id of used.value) p.value.assets[id].approved = allow
}
function uploadAvatar(file) {
  if (!file || !info.value) return
  run('正在处理头像', async () => {
    const { avatar } = await api('avatar?' + new URLSearchParams({ name: file.name }), file)
    info.value.avatar = avatar
  })
}
function upload(list, target = 'primary') {
  const batch = Array.from(list)
  if (!batch.length) return
  run('准备素材', async () => {
    await persist()
    tab.value = 'assets'
    let duplicates = 0,
      success = 0
    const errors = []
    for (const [i, file] of batch.entries()) {
      busy.value = `正在处理 ${i + 1} / ${batch.length}　${file.name}`
      try {
        const params = new URLSearchParams({
          name: file.name,
          slug: p.value.slug,
          role: target,
          revision: p.value.revision,
        })
        const result = await api('import?' + params, file)
        accept(result.project)
        selected.value = result.file
        result.duplicate ? duplicates++ : success++
      } catch (e) {
        errors.push(file.name + ' · ' + e.message)
      }
    }
    failure.value = errors.join('\n')
    notify(`已导入 ${success} 个文件${duplicates ? '，复用 ' + duplicates + ' 个重复文件' : ''}`)
  })
}
function chooseFiles(event, isDraft = false) {
  const input = event.target
  if (isDraft) loadDraft(input.files[0])
  else upload(input.files)
  input.value = ''
}
function startDrag(event, id) {
  dragged.value = id
  event.dataTransfer.setData('text/plain', id)
}
function endDrag() {
  dragged.value = ''
  over.value = ''
}
function drop(e, role, before) {
  over.value = ''
  if (e.dataTransfer.files.length) upload(e.dataTransfer.files, role)
  else if (dragged.value) change(dragged.value, role, before)
  dragged.value = ''
}
function loadDraft(file) {
  if (!file) return
  run('匹配草稿', async () => {
    const next = JSON.parse(JSON.stringify(p.value))
    const missing = fromDraft(next, JSON.parse(await file.text()))
    p.value = next
    tab.value = 'assets'
    if (missing.length) failure.value = '没有找到这些原件，请检查后再保存\n' + missing.join('、')
    else notify('已按文件名匹配草稿，请检查并保存。')
  })
}
function check() {
  if (dirty.value) {
    failure.value = '当前更改尚未保存，请先保存再检查。'
    return
  }
  run('正在核验原件', async () => {
    output.value = null
    plan.value = await api('check', {})
    report.value = plan.value.report
    checker.value.showModal()
  })
}
function build(scope) {
  run('正在生成独立网页', async () => {
    output.value = null
    output.value = await api('build?scope=' + scope, {})
  })
}
function publish() {
  const { repository, branch, fingerprint } = plan.value
  if (
    !confirm(
      `将重新构建并公开推送 ${report.value.length} 个项目和 Info 到 ${repository} 的 ${branch} 分支。继续？`,
    )
  )
    return
  run('正在构建并推送公开网页', async () => {
    output.value = null
    output.value = await api('deploy', { fingerprint })
  })
}
watch(tab, () => {
  failure.value = ''
})
</script>

<template>
  <header class="top">
    <a class="brand" href="/" target="_blank"
      >{{ brand.first }} <i>{{ brand.last }}</i></a
    >
    <span class="studio-title">本地作品管理</span>
    <span class="top-status" role="status">{{ busy || message }}</span>
    <a class="link" href="/" target="_blank">预览整站 ↗</a>
    <button class="outline" :disabled="!!busy" @click="check">构建与发布</button>
  </header>
  <div class="workspace">
    <aside class="library">
      <button class="info-nav" :aria-current="!!info" :disabled="!!busy || !savedInfo" @click="select(null)">
        <span>Info</span> 个人资料
      </button>
      <div class="bar">
        <h2>
          项目 <small>{{ projects.length }}</small>
        </h2>
        <button class="link" :disabled="!!busy" @click="newProject">新建项目</button>
      </div>
      <div class="project-list">
        <button
          v-for="item in sorted"
          :key="item.slug"
          :aria-current="p?.slug === item.slug"
          :disabled="!!busy"
          @click="select(item)"
        >
          <span class="mini"><img v-if="cover(item)" :src="cover(item)" alt="" /></span>
          <span
            >{{ item.title
            }}<small>{{
              item.status === 'draft' ? '草稿' : item.issues.length ? '待核验' : '已选入构建'
            }}</small></span
          >
        </button>
      </div>
      <div class="root">
        素材库位置<span>{{ root }}</span
        >仅保存在本机
      </div>
    </aside>

    <main v-if="info">
      <div class="project-head">
        <div>
          <h1>Info</h1>
          <div class="slug">/info/　{{ dirty ? '有未保存更改' : '保存后随整站构建' }}</div>
        </div>
        <a v-if="!dirty" class="link" href="/info/" target="_blank">预览 Info ↗</a>
        <button id="save" class="dark" :disabled="!!busy || !dirty" @click="save">保存更改</button>
      </div>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <InfoEditor
        :info="info"
        :projects="sorted"
        :disabled="!!busy"
        @upload-avatar="uploadAvatar"
        @edit="select($event, false, 'details')"
      />
    </main>
    <main v-else-if="p">
      <div class="project-head">
        <div>
          <h1>{{ p.title || '未命名' }}</h1>
          <div class="slug">
            /work/{{ p.slug }}/　{{
              dirty ? '有未保存更改' : p.status === 'draft' ? '本地草稿' : '已选入公开构建'
            }}
          </div>
        </div>
        <a
          v-if="!dirty && !p.layoutIssues.length"
          class="link"
          target="_blank"
          :href="'/work/' + p.slug + '/'"
          >预览项目 ↗</a
        >
        <button id="save" class="dark" :disabled="!!busy || !dirty" @click="save">保存更改</button>
      </div>
      <div class="tabs">
        <button v-for="(label, id) in tabs" :key="id" :aria-pressed="tab === id" @click="tab = id">
          {{ label }}
        </button>
      </div>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <p v-else-if="!dirty && p.layoutIssues.length" class="hint">
        {{ p.layoutIssues.join('，') }}，完成后即可预览。
      </p>

      <fieldset :disabled="!!busy">
        <div class="arrange" v-if="tab === 'assets'">
          <div class="canvas">
            <input
              id="upload"
              ref="files"
              type="file"
              hidden
              multiple
              accept=".jpeg,.jpg,.png,.webp,.avif,.tif,.tiff,.mov,.webm,.mp4,.pdf"
              @change="chooseFiles($event)"
            />
            <button
              class="drop"
              :class="{ over: over === 'import' }"
              @click="files.click()"
              @dragover.prevent="over = 'import'"
              @dragleave="over = ''"
              @drop.prevent="drop($event, 'primary')"
            >
              <span>＋　导入素材</span
              ><small
                >图片、视频和 PDF 可批量拖入并自动保存。YouTube 视频只需导入静帧，在右侧填写链接。</small
              >
            </button>
            <section
              v-for="(label, role) in roles"
              :key="role"
              class="group"
              :class="{ over: over === role }"
              @dragover.prevent="over = role"
              @dragleave="over = ''"
              @drop.prevent="drop($event, role)"
            >
              <div class="bar">
                <h2>
                  {{ label }} <small>{{ (p[role] || shelf).length }}</small>
                </h2>
                <small>{{
                  {
                    primary: '首项在项目首屏展示',
                    process: '默认折叠',
                    documents: '仅 PDF',
                    shelf: '封面和静帧可单独引用',
                  }[role]
                }}</small>
              </div>
              <div class="grid" v-if="(p[role] || shelf).length">
                <button
                  v-for="id in p[role] || shelf"
                  :key="id"
                  class="tile"
                  :aria-pressed="id === selected"
                  draggable="true"
                  @dragstart="startDrag($event, id)"
                  @dragend="endDrag"
                  @drop.stop.prevent="drop($event, role, id)"
                  @click="selected = id"
                >
                  <span class="thumb">
                    <img
                      v-if="preview(p.media[id])"
                      :src="preview(p.media[id], true)"
                      draggable="false"
                      alt=""
                    />
                    <b v-else>{{ p.media[id].error ? '缺件' : 'PDF' }}</b>
                    <span v-if="(p.cover || p.primary[0]) === id" class="tag">封面</span>
                    <span v-if="p.assets[id].youtube" class="movie">YouTube</span>
                    <span v-else-if="p.media[id].kind === 'video'" class="movie">影片</span>
                  </span>
                  <span class="name">{{ p.assets[id].caption || p.assets[id].name }}</span>
                </button>
              </div>
              <div v-else class="empty">拖入素材，或在右侧调整归属</div>
            </section>
            <small>拖到另一张图前方即可排序，拖到栏内空白处可移到末尾。</small>
          </div>
          <Inspector
            v-if="selected"
            :key="selected"
            :p="p"
            :id="selected"
            :images="images"
            @move="change(selected, $event)"
            @shift="shift"
          />
          <div v-else class="inspector">
            <h2>素材详情</h2>
            <p>选中素材后可设置封面、图注和使用范围。</p>
          </div>
        </div>

        <div v-else-if="tab === 'details'" class="form">
          <label>项目名称<input v-model="p.title" /></label>
          <div class="cols">
            <label>媒介或年份<input v-model="p.meta" placeholder="Collection" /></label
            ><label>排列顺序 · 数值小的在前<input v-model.number="p.order" type="number" /></label>
          </div>
          <label
            >项目简述<textarea rows="4" v-model="p.summary"></textarea
            ><small>支持换行、*斜体*、**加粗** 和 [链接文字](https://…)</small></label
          >
          <label class="check"><input type="checkbox" v-model="p.heroPair" />将前两张主图等高并排展示</label>
          <small v-if="p.heroPair && p.primary.length < 2">当前按单幅显示，添加第二张主图后自动并排。</small>
          <CreditEditor v-model="p.credits" />
          <div class="cols">
            <label>外部链接<input v-model="p.link" placeholder="https://doi.org/…" /></label
            ><label>链接文字<input v-model="p.linkLabel" placeholder="Read paper" /></label>
          </div>
          <label
            >论文引用<textarea
              v-model="p.citation"
              rows="4"
              placeholder="第一行用于 Info 的出版物标题"
            ></textarea>
          </label>
          <input ref="draftInput" type="file" accept=".json" hidden @change="chooseFiles($event, true)" />
          <button class="link" @click="draftInput.click()">导入试排页的 JSON 草稿</button
          ><small>先导入对应原件，按文件名匹配。导入后恢复为草稿。</small>
        </div>

        <div v-else class="form">
          <label
            >构建范围<select v-model="p.status">
              <option value="draft">仅本地预览</option>
              <option value="published">纳入公开构建</option>
            </select></label
          >
          <p>
            公开构建只收录已选项目中获准展示的文件。折叠区也会公开。勾选前请确认委托、肖像和文档内容适合展示。
          </p>
          <div class="bar">
            <h2>
              使用中 {{ used.length }}　<small>待确认 {{ pending.length }}</small>
            </h2>
            <button class="link" @click="approveGroup" v-if="used.length">
              {{ pending.length ? '全部允许' : '全部取消' }}
            </button>
          </div>
          <label v-for="id in used" :key="id" class="rights-row">
            <span class="mini"><img v-if="preview(p.media[id])" :src="preview(p.media[id])" alt="" /></span>
            <span
              >{{ p.assets[id].name
              }}<small
                >{{ roles[locationOf(p, id)] }}{{ id === p.cover ? ' · 封面' : '' }}
                {{ p.assets[id].youtube }}</small
              ></span
            >
            <span>{{ p.assets[id].approved ? '已允许' : '待确认' }}</span>
            <input type="checkbox" v-model="p.assets[id].approved" />
          </label>
        </div>
      </fieldset>
    </main>
    <main v-else-if="!busy" class="blank">
      <h1>新建第一件作品</h1>
      <p class="error">{{ failure }}</p>
      <button class="dark" @click="newProject">新建项目</button>
    </main>
  </div>
  <dialog ref="creator">
    <form @submit.prevent="create">
      <div class="bar">
        <h2>新建项目</h2>
        <button type="button" @click="creator.close()">取消</button>
      </div>
      <label>项目名称<input required v-model="draft.title" autofocus /></label>
      <label
        >固定地址<input pattern="[a-z0-9]+(-[a-z0-9]+)*" v-model="draft.slug" :placeholder="handle"
      /></label>
      <small>保存后可改标题。项目地址保持不变。</small>
      <p v-if="failure" class="error">{{ failure }}</p>
      <button class="dark" :disabled="!!busy">建立草稿</button>
    </form>
  </dialog>
  <dialog ref="checker" class="release" @cancel="busy && $event.preventDefault()">
    <div class="bar">
      <h2>构建与发布</h2>
      <button :disabled="!!busy" @click="checker.close()">关闭</button>
    </div>
    <p>共 {{ projects.length }} 个项目，公开构建 {{ report.length }} 个。仅发布已授权的作品和 Info。</p>
    <div class="checks">
      <div v-for="row in report" :key="row.slug" class="report">
        {{ row.title }} <small>{{ row.errors.length ? row.errors.join('，') : '检查通过' }}</small>
      </div>
    </div>
    <p class="error" v-if="failure">{{ failure }}</p>
    <p v-if="busy">{{ busy }}</p>
    <p v-if="output" class="result">
      {{ output.mode === 'review' ? '含草稿的预览' : '公开范围成品' }} · {{ output.count }} 个项目 ·
      {{ size(output.bytes) }}<br />{{ output.out }}<br />{{ output.warnings.join('，') }}
      <a v-if="output.commit" :href="output.url" target="_blank" rel="noopener">
        {{ output.changed ? '已推送' : '远端内容相同，无需推送' }} · {{ output.branch }} ·
        {{ output.commit.slice(0, 8) }} ↗
      </a>
    </p>
    <div class="bar">
      <button class="outline" :disabled="!!busy || !projects.length" @click="build('review')">
        本地预览（含草稿）
      </button>
      <button class="outline" :disabled="!!busy || !!counts || !report.length" @click="build('site')">
        本地构建公开版
      </button>
    </div>
    <div class="publish">
      <small v-if="plan.repository">GitHub · {{ plan.repository }} / {{ plan.branch }}</small>
      <small v-else>请在 .env.local 设置 PORTFOLIO_REPOSITORY 后重启 Studio。</small>
      <button
        class="dark"
        :disabled="!!busy || !!counts || !report.length || !plan.repository"
        @click="publish"
      >
        构建并推送到 {{ plan.branch }}
      </button>
    </div>
  </dialog>
</template>
