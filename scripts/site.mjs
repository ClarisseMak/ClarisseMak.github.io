import { build } from 'vite'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile, writeFile, mkdir, copyFile, stat, rename, readdir, lstat, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { readiness } from './library.mjs'
import { outputPattern } from './media.mjs'
import { siteName, origin, description, brand } from './settings.mjs'

export const snapshots = resolve(process.env.PORTFOLIO_BUILDS || 'builds.local')
const escape = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const directory = (route) => (route.endsWith('/') ? route + 'index.html' : route)

export async function compile(studio = false) {
  let render
  if (!studio) {
    const ssr = await build({
      logLevel: 'warn',
      build: { ssr: 'src/entry-server.js', outDir: 'dist-ssr/render', emptyOutDir: false },
    })
    const entry = ssr.output.find((o) => o.isEntry)
    render = (await import(pathToFileURL(resolve('dist-ssr/render', entry.fileName)))).render
  }
  const client = await build({
    logLevel: 'warn',
    build: {
      write: false,
      rollupOptions: {
        input: resolve(studio ? 'studio/index.html' : 'index.html'),
      },
    },
  })
  const files = new Map(
    client.output.map((asset) => ['/' + asset.fileName, asset.type === 'asset' ? asset.source : asset.code]),
  )
  if (!studio) {
    const license = new URL(import.meta.resolve('@fontsource/montserrat/LICENSE'))
    files.set('/assets/montserrat-license.txt', await readFile(license, 'utf8'))
  }
  return { files, render }
}

// Only the intentionally selected fields of the cover index travel between pages.
export async function sitePages(library, compiled, { review = false, live = false } = {}) {
  const records = await library.list()
  const files = new Map()
  const projects = [],
    aliases = []
  if (!live) {
    const report = await library.audit(records, review)
    const errors = report.flatMap((p) => p.errors.map((e) => p.title + ' · ' + e))
    if (errors.length) throw new Error(errors.join('\n'))
    if (!report.length) throw new Error('没有可构建的项目。请在本地管理页选择项目范围并检查授权。')
  }
  for (const p of records) {
    if (!review && p.status !== 'published') continue
    if (live && readiness(p, false).length) continue
    try {
      const projectFiles = new Map()
      const project = await library.project(p, projectFiles)
      projects.push(project)
      for (const [key, path] of projectFiles) files.set(key, path)
      for (const n of p.aliases) aliases.push([n, p.slug])
    } catch (error) {
      if (!live) throw error
      console.warn(p.slug, error.message)
    }
  }
  const catalog = projects.map(({ slug, title, cover, meta }) => {
    const { src, width, height, alt, variants } = cover
    return { slug, title, cover: { src, width, height, alt, variants }, meta }
  })
  const { statement, email, education, links, hiddenPublications, avatar } = await library.readInfo()
  let portrait
  if (avatar) {
    try {
      const { src, path } = await library.avatar(avatar)
      files.set(src, path)
      portrait = { src: '/media/' + src, alt: siteName }
    } catch (error) {
      if (!live) throw new Error('Info 头像无法读取，请重新上传或移除头像后保存。', { cause: error })
      console.warn('Info 头像无法读取', error.message)
    }
  }
  const publications = projects
    .filter((p) => p.citation && !hiddenPublications.includes(p.slug))
    .map(({ slug, citation }) => {
      const [title, , , source] = citation.split(/\r?\n/)
      return { slug, title, source }
    })
  const pages = new Map(compiled.files)
  const template = String(pages.get('/index.html'))
  const paths = ['/', '/index/', '/info/', ...projects.map((p) => '/work/' + p.slug + '/')]
  const routes = new Map([...paths, '/404.html'].map((path) => [directory(path), path]))
  async function renderPage(path) {
    const project = projects.find((p) => path === '/work/' + p.slug + '/')
    const data = { path, catalog, project, brand }
    if (path === '/info/') data.info = { statement, email, education, links, publications, avatar: portrait }
    const pageTitle =
      project?.title || { '/index/': 'Index', '/info/': 'Info', '/404.html': 'Page not found' }[path]
    const title = pageTitle ? pageTitle + ' — ' + siteName : siteName
    const summary = data.info?.statement || project?.summary || description
    const cover = project?.cover || catalog[0]?.cover
    const hidden = review || path === '/404.html'
    const head = [
      `<title>${escape(title)}</title>`,
      `<meta name="description" content="${escape(summary)}">`,
      `<meta property="og:title" content="${escape(title)}">`,
      hidden
        ? '<meta name="robots" content="noindex,nofollow">'
        : `<link rel="canonical" href="${origin}${path}">`,
      cover ? `<meta property="og:image" content="${review ? '' : origin}${cover.src}">` : '',
    ].join('\n')
    const json = JSON.stringify(data).replaceAll('<', '\\u003c')
    const markup = await compiled.render(data)
    const html = template
      .replace('<title>Portfolio</title>', () => head)
      .replace(
        '<div id="app"></div>',
        () => `<div id="app">${markup}</div><script id="portfolio" type="application/json">${json}</script>`,
      )
    if (!html.includes('id="portfolio"')) throw new Error('静态页面模板缺少挂载点')
    pages.set(directory(path), html)
  }
  // The local server renders only requested routes, keeping the result in
  // memory until the next save. Static export materializes the complete set.
  async function ensurePage(key) {
    if (pages.has(key) && !routes.has(key)) return
    const path = routes.get(key) || '/404.html'
    if (!routes.has(directory(path))) return
    await renderPage(path)
    routes.delete(directory(path))
  }
  if (!live) for (const key of routes.keys()) await ensurePage(key)
  for (const [n, slug] of aliases) {
    const dest = '/work/' + slug + '/'
    const metadata = review
      ? '<meta name="robots" content="noindex,nofollow">'
      : '<link rel="canonical" href="' + origin + dest + '">'
    pages.set(
      '/project/' + n + '/index.html',
      `<!doctype html><meta charset="utf-8">${metadata}<meta http-equiv="refresh" content="0;url=${dest}"><a href="${dest}">View project</a>`,
    )
  }
  if (!review)
    pages.set(
      '/sitemap.xml',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        paths.map((p) => '<url><loc>' + origin + p + '</loc></url>').join('') +
        '</urlset>',
    )
  pages.set('/.nojekyll', '')
  return { pages, files, count: projects.length, ensurePage }
}

async function completedBuilds(base, mode) {
  const pattern = new RegExp('^' + mode + '-[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}-[0-9]{2}-[0-9]{2}-[0-9]{3}Z-[a-f0-9]{6}$')
  const builds = []
  for (const entry of await readdir(base, { withFileTypes: true })) {
    if (!entry.isDirectory() || !pattern.test(entry.name)) continue
    const dir = join(base, entry.name)
    try {
      if ((await lstat(join(dir, '.nojekyll'))).isFile() &&
          (await lstat(join(dir, 'index.html'))).isFile() &&
          (await lstat(join(dir, 'media'))).isDirectory()) builds.push(entry.name)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return builds.sort().reverse()
}

export async function exportSite(library, review = false, base = snapshots) {
  const { pages, files, count } = await sitePages(library, await compile(), { review })
  const mode = review ? 'review' : 'site'
  const name = mode + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 6)
  const out = join(base, name)
  const staging = out + '.partial'
  const tmp = out + '.tmp'
  const latest = join(base, 'latest-' + mode + '.json')
  await mkdir(base, { recursive: true })
  await mkdir(staging)
  try {
    const result = await writeSnapshot(staging, pages, files, review)
    const older = await completedBuilds(base, mode)
    let previous = older[0]
    try {
      const last = JSON.parse(await readFile(latest, 'utf8'))
      if (older.includes(last.name)) previous = last.name
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
    }
    const record = { mode, name, previous, count, ...result }
    await writeFile(tmp, JSON.stringify(record), { flag: 'wx' })
    await rename(staging, out)
    try {
      await rename(tmp, latest)
    } catch (error) {
      await rm(out, { recursive: true, force: true })
      throw error
    }
    // Only retire completed snapshots after publishing the new local pointer.
    for (const old of older) {
      if (old === previous) continue
      try {
        await rm(join(base, old), { recursive: true, force: true, maxRetries: 2 })
      } catch {
        record.warnings.push('无法清理旧构建 · ' + old)
      }
    }
    return { ...record, out }
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    await rm(tmp, { force: true })
    throw error
  }
}

async function writeSnapshot(out, pages, files, review) {
  await mkdir(join(out, 'media'))
  let bytes = 0
  const warnings = []
  for (const [url, body] of pages) {
    const file = join(out, url)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, body)
    bytes += Buffer.byteLength(body)
  }
  for (const [key, file] of files) {
    if (!outputPattern.test(key)) throw new Error('非法导出路径')
    const { size } = await stat(file)
    if (!review && size > 100 * 1024 ** 2) throw new Error('文件超过 100 MiB · ' + key)
    if (size > 25e6) warnings.push('建议外置大文件 · ' + key)
    bytes += size
    await copyFile(file, join(out, 'media', key))
  }
  if (!review && bytes > 1e9) throw new Error('成品已超过 Pages 容量')
  if (bytes > 5e8) warnings.push('成品已超过 500 MB，请评估外置视频')
  return { bytes, warnings }
}
