import { join } from 'node:path'
import { Library, readiness } from './library.mjs'
import { folder, outputs, outputPattern } from './media.mjs'
import { localServer, sendJSON, sendFile, servePage, routeFor } from './http.mjs'
import { compile, exportSite, sitePages } from './site.mjs'
import { deploy, releasePlan } from './deploy.mjs'
import { brand } from './settings.mjs'

const db = new Library()
await folder(db.root)
const site = await compile()
const studio = await compile(true)
const originals = new Map()
let snapshot
let writes = Promise.resolve()

async function json(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2_000_000) throw new Error('项目记录过大')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function inspect(project) {
  const data = await db.inspect(project)
  for (const [file, m] of Object.entries(data.media)) {
    if (m.error) continue
    for (const key of outputs(m))
      originals.set(
        key,
        m.kind === 'pdf' ? join(db.root, project.slug, 'assets', file) : join(db.root, '.cache', key),
      )
  }
  return { ...data, issues: readiness(project), layoutIssues: readiness(project, false) }
}

async function update(req, { pathname, searchParams: q }) {
  switch (pathname) {
    case '/api/avatar':
      return { avatar: await db.importAvatar(q.get('name') || '', req) }
    case '/api/info': {
      const info = await db.saveInfo(await json(req))
      snapshot = null
      return { info }
    }
    case '/api/save': {
      const saved = await db.save(await json(req))
      snapshot = null
      return { project: await inspect(saved) }
    }
    case '/api/import': {
      const name = q.get('name') || ''
      if (!name || name.length > 255 || /[\\/\x00]/.test(name)) throw new Error('文件名无效')
      const { project, file, duplicate } = await db.import(
        q.get('slug'),
        q.get('revision'),
        name,
        req,
        q.get('role'),
      )
      snapshot = null
      return { project: await inspect(project), file, duplicate }
    }
    case '/api/check':
      return releasePlan(db)
    case '/api/deploy': {
      const { fingerprint } = await json(req)
      return deploy(db, fingerprint)
    }
    case '/api/build':
      return exportSite(db, q.get('scope') !== 'site')
    default:
      throw new Error('操作不存在')
  }
}

const port = Number(process.env.STUDIO_PORT || 5173)
localServer(port, async (req, res, url) => {
  const path = url.pathname
  if (req.method === 'POST') {
    const job = writes.then(() => update(req, url))
    writes = job.catch(() => {})
    return sendJSON(res, await job)
  }
  await writes
  if (path === '/api/avatar') {
    const avatar = await db.avatar(url.searchParams.get('file') || '')
    return sendFile(req, res, avatar.path)
  }
  if (path === '/api/projects') {
    const projects = []
    for (const record of await db.list()) projects.push(await inspect(record))
    return sendJSON(res, { root: db.root, projects, info: await db.readInfo(), brand })
  }
  if (path.startsWith('/media/')) {
    const key = path.slice(7)
    const file = originals.get(key) || (await snapshot)?.files.get(key)
    if (file && outputPattern.test(key)) return sendFile(req, res, file)
    res.writeHead(404)
    res.end()
    return
  }
  if (path === '/studio' || path === '/studio/' || studio.files.has(path))
    return servePage(res, studio.files, path)
  snapshot ??= sitePages(db, site, { review: true, live: true }).catch((err) => {
    snapshot = null
    throw err
  })
  const current = await snapshot
  await current.ensurePage(routeFor(path))
  servePage(res, current.pages, path)
})
console.log('本地素材库', db.root)
console.log('项目管理 http://127.0.0.1:' + port + '/studio/')
