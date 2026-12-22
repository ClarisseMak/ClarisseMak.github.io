import { randomUUID } from 'node:crypto'
import { libraryRoot } from './settings.mjs'
import { join, resolve } from 'node:path'
import { readdir, readFile, rename, writeFile } from 'node:fs/promises'
import {
  filePattern,
  checkPath,
  folder,
  prepare,
  ingest,
  digest,
  outputs,
  infoFolder,
  imageExtension,
} from './media.mjs'

export { libraryRoot }
export const roles = ['primary', 'process', 'documents']
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export function validSlug(slug) {
  return (
    typeof slug === 'string' &&
    slug.length <= 80 &&
    slugPattern.test(slug) &&
    !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(slug)
  )
}
const str = (x) => (typeof x === 'string' ? x.trim() : '')
const textFields = ['title', 'summary', 'meta', 'credits', 'link', 'linkLabel', 'citation']
const safeList = (value) => (Array.isArray(value) ? value : [])

const defaultInfo = {
  revision: '',
  avatar: '',
  statement: 'Your introduction',
  email: '',
  links: [],
  education: '',
  hiddenPublications: [],
}

function normalizeInfo(input) {
  const avatar = str(input.avatar)
  if (avatar && (!filePattern.test(avatar) || !imageExtension.test(avatar))) throw new Error('头像文件无效')
  const statement = str(input.statement)
  if (!statement) throw new Error('请填写个人简介')
  const email = str(input.email)
  if (email && !/^[^\s@?#&%]+@[^\s@?#&%]+\.[^\s@?#&%]+$/.test(email)) throw new Error('请检查邮箱地址')
  const links = safeList(input.links).map((item) => {
    const label = str(item.label)
    const url = str(item.url)
    if (!label || !URL.canParse(url) || new URL(url).protocol !== 'https:')
      throw new Error('请为每个链接填写名称和 HTTPS 网址')
    return { label, url }
  })
  return {
    revision: str(input.revision),
    avatar,
    statement,
    email,
    links,
    education: str(input.education),
    hiddenPublications: [...new Set(safeList(input.hiddenPublications).filter(validSlug))],
  }
}

// Do not pass arbitrary iframe URLs, tracking parameters or embed code to the site.
export function youtubeLink(input) {
  const value = str(input)
  if (!value) return ''
  const link = URL.canParse(value) ? new URL(value) : null
  let id = ''
  if (link?.protocol === 'https:' && !link.username && !link.password && !link.port) {
    const host = link.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') id = link.pathname.slice(1)
    if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
      id =
        link.pathname === '/watch'
          ? link.searchParams.get('v')
          : link.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1]
    }
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error('请粘贴有效的 YouTube 视频分享链接')
  return 'https://youtu.be/' + id
}

export function normalize(input, slug) {
  if (!validSlug(slug) || input.slug !== slug) throw new Error('项目地址只能用小写字母、数字和连字符')
  const p = {
    version: 1,
    slug,
    revision: str(input.revision),
    order: Number(input.order),
    status: input.status === 'published' ? 'published' : 'draft',
    cover: str(input.cover),
    aliases: safeList(input.aliases).filter((n) => Number.isSafeInteger(n) && n > 0),
    assets: {},
    heroPair: input.heroPair === true,
  }
  for (const k of textFields) p[k] = str(input[k])
  if (!p.title || !Number.isFinite(p.order)) throw new Error('请填写标题和排序数值')
  if (p.link && (!URL.canParse(p.link) || new URL(p.link).protocol !== 'https:'))
    throw new Error('项目链接必须是 HTTPS 地址')
  for (const [key, a] of Object.entries(input.assets || {})) {
    if (!filePattern.test(key)) throw new Error('无效的原件标识')
    if (key.endsWith('.pdf') && str(a.youtube)) throw new Error('请将视频链接绑定到图片或影片')
    p.assets[key] = {
      name: str(a.name),
      alt: str(a.alt),
      caption: str(a.caption),
      description: str(a.description),
      poster: str(a.poster),
      youtube: youtubeLink(a.youtube),
      approved: a.approved === true,
      layout: ['pair', 'icons'].includes(a.layout) ? a.layout : 'single',
    }
  }
  const seen = new Set()
  for (const key of roles) {
    p[key] = safeList(input[key])
    for (const id of p[key]) {
      if (typeof id !== 'string' || !Object.hasOwn(p.assets, id) || seen.has(id))
        throw new Error('素材缺失或重复编排')
      if (id.endsWith('.pdf') !== (key === 'documents')) throw new Error('PDF 只能放在文档栏')
      seen.add(id)
    }
  }
  for (const k of [p.cover, ...Object.values(p.assets).map((a) => a.poster)]) {
    if (k && (!p.assets[k] || !/\.(png|jpg|jpeg|webp|avif|tiff?)$/.test(k)))
      throw new Error('封面和静帧只能使用库中图片')
  }
  return p
}

export function activeFiles(p) {
  const files = new Set(roles.flatMap((k) => p[k]))
  if (p.cover) files.add(p.cover)
  for (const id of [...p.primary, ...p.process]) {
    if (/\.(mp4|webm|mov)$/.test(id) && p.assets[id].poster) files.add(p.assets[id].poster)
  }
  return files
}

function useHeroPair(p) {
  return p.heroPair && p.primary.length >= 2
}

export function readiness(p, approval = true) {
  const issues = []
  if (!p.primary.length && !p.cover) issues.push('请添加主要作品或封面')
  if (
    useHeroPair(p) &&
    p.primary.slice(0, 2).some((id) => p.assets[id].youtube || /\.(mp4|mov|webm)$/.test(id))
  )
    issues.push('双图首屏需要前两项均为图片')
  if ([...p.primary, ...p.process].some((id) => p.assets[id].youtube && p.assets[id].layout === 'icons'))
    issues.push('请将 YouTube 视频改为单幅或并排展示')
  if (approval)
    for (const id of activeFiles(p)) if (!p.assets[id].approved) issues.push('待授权 · ' + p.assets[id].name)
  return issues
}

export class Library {
  constructor(root = libraryRoot) {
    this.root = resolve(root)
  }
  async readInfo() {
    await checkPath(this.root, true)
    const file = join(this.root, 'info.json')
    try {
      await checkPath(file)
      return normalizeInfo(JSON.parse(await readFile(file, 'utf8')))
    } catch (err) {
      if (err.code === 'ENOENT') return structuredClone(defaultInfo)
      throw err
    }
  }
  async importAvatar(name, stream) {
    const { file } = await ingest(this.root, infoFolder, name, stream)
    return file
  }
  async avatar(file) {
    const { src } = await prepare(this.root, infoFolder, file, { verify: true })
    return { src, path: join(this.root, '.cache', src) }
  }
  async saveInfo(input) {
    const info = normalizeInfo(input)
    if ((await this.readInfo()).revision !== info.revision)
      throw new Error('Info 已在其他窗口更新，请刷新后重试')
    if (info.avatar) await this.avatar(info.avatar)
    info.revision = randomUUID()
    const temp = join(this.root, '.' + info.revision + '.tmp')
    await writeFile(temp, JSON.stringify(info, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, join(this.root, 'info.json'))
    return info
  }
  async list() {
    await checkPath(this.root, true)
    const dirs = await readdir(this.root, { withFileTypes: true })
    const records = []
    for (const dir of dirs) {
      if (!validSlug(dir.name) || !(dir.isDirectory() || dir.isSymbolicLink())) continue
      const p = await this.read(dir.name)
      if (p) records.push(p)
    }
    return records.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug))
  }
  async read(slug) {
    if (!validSlug(slug)) throw new Error('项目地址无效')
    const dir = join(this.root, slug),
      file = join(dir, 'project.json')
    try {
      await checkPath(dir, true)
      await checkPath(file)
      return normalize(JSON.parse(await readFile(file, 'utf8')), slug)
    } catch (err) {
      if (err.code === 'ENOENT') return null
      throw err
    }
  }
  async save(input, { importing = false } = {}) {
    const p = normalize(input, input.slug)
    const old = await this.read(p.slug)
    if ((old?.revision || '') !== p.revision) throw new Error('项目已存在或已在其他窗口更新，请刷新后重试')
    for (const [id, asset] of Object.entries(p.assets)) {
      if (asset.youtube !== (old?.assets[id]?.youtube || '')) asset.approved = false
    }
    if (!importing) {
      p.aliases = old?.aliases || []
      if (Object.keys(p.assets).some((id) => !old?.assets[id])) throw new Error('请先导入原件')
      if (Object.keys(old?.assets || {}).some((id) => !p.assets[id]))
        throw new Error('不可移除已有原件，改为放回素材库')
    }
    const dir = await folder(join(this.root, p.slug))
    p.revision = randomUUID()
    const temp = join(dir, '.' + p.revision + '.tmp')
    await writeFile(temp, JSON.stringify(p, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, join(dir, 'project.json'))
    return p
  }
  async import(slug, revision, name, stream, role) {
    const p = await this.read(slug)
    if (!p || p.revision !== revision) throw new Error('项目已更新，请刷新后再导入')
    const { file, media } = await ingest(this.root, slug, name, stream)
    const duplicate = !!p.assets[file]
    if (!duplicate) p.assets[file] = { name }
    const previous = roles.find((k) => p[k].includes(file))
    const target = media.kind === 'pdf' ? 'documents' : role
    if (
      !previous &&
      ['primary', 'process', 'documents'].includes(target) &&
      (media.kind === 'pdf' || target !== 'documents')
    )
      p[target].push(file)
    if (role === 'cover' && media.kind === 'image') p.cover = file
    return { project: await this.save(p, { importing: true }), file, media, duplicate }
  }
  async inspect(p) {
    const media = {}
    for (const id of Object.keys(p.assets)) {
      try {
        media[id] = await prepare(this.root, p.slug, id)
      } catch (e) {
        media[id] = { error: e.message }
      }
    }
    return { ...p, media }
  }
  async audit(records, review = false) {
    const report = [],
      aliases = new Set()
    for (const p of records) {
      if (!review && p.status !== 'published') continue
      const errors = readiness(p, !review)
      for (const n of p.aliases) {
        if (aliases.has(n)) errors.push('重复的旧链接 ' + n)
        aliases.add(n)
      }
      for (const file of activeFiles(p)) {
        try {
          const folder = join(this.root, p.slug, 'assets')
          await checkPath(folder, true)
          const path = join(folder, file)
          await checkPath(path)
          if ((await digest(path)) !== file.split('.')[0]) errors.push(p.assets[file].name + ' 原件已改变')
        } catch {
          errors.push(p.assets[file].name + ' 原件无法读取')
        }
      }
      report.push({ slug: p.slug, title: p.title, errors })
    }
    return report
  }
  async project(p, files, verify = false) {
    const items = {}
    for (const file of activeFiles(p)) {
      const media = await prepare(this.root, p.slug, file, { verify })
      const a = p.assets[file],
        url = (key) => '/media/' + key
      for (const key of outputs(media)) {
        if (
          media.kind === 'video' &&
          ((a.youtube && key === media.src) || (a.poster && key === media.poster))
        )
          continue
        files.set(
          key,
          media.kind === 'pdf' ? join(this.root, p.slug, 'assets', file) : join(this.root, '.cache', key),
        )
      }
      items[file] = {
        kind: media.kind,
        src: url(media.src),
        width: media.width,
        height: media.height,
        alt: a.alt || a.caption || p.title,
        caption: a.caption,
        description: a.description,
        layout: a.layout,
        variants: media.variants?.map((v) => ({ width: v.width, src: url(v.src) })),
      }
      if (media.kind === 'video')
        items[file].poster = {
          src: url(media.poster),
          width: media.width,
          height: media.height,
          alt: items[file].alt,
        }
      if (media.kind === 'pdf') items[file].size = media.size
    }
    const group = (k) =>
      p[k].map((id) => {
        const item = items[id],
          asset = p.assets[id]
        if (item.kind === 'video' && p.assets[id].poster) item.poster = items[p.assets[id].poster]
        if (asset.youtube) {
          const videoId = asset.youtube.split('/').at(-1)
          return {
            kind: 'youtube',
            src: asset.youtube,
            videoId,
            poster: item.poster || item,
            width: item.width,
            height: item.height,
            alt: item.alt,
            caption: item.caption,
            description: item.description,
            layout: item.layout,
          }
        }
        return item
      })
    const primary = group('primary')
    const first = items[p.cover] || primary[0]
    const cover = first?.poster || first
    return {
      slug: p.slug,
      title: p.title,
      summary: p.summary,
      meta: p.meta,
      credits: p.credits,
      link: p.link,
      linkLabel: p.linkLabel,
      citation: p.citation,
      heroPair: useHeroPair(p),
      cover,
      primary,
      process: group('process'),
      documents: group('documents'),
    }
  }
}
