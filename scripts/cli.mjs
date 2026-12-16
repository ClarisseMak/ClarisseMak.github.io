import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { Library } from './library.mjs'
import { snapshots, exportSite } from './site.mjs'
import { localServer, routeFor, sendFile } from './http.mjs'

const action = process.argv[2]
const lib = new Library()
if (action === 'preview') {
  const mode = process.argv.includes('--site') ? 'site' : 'review'
  const record = JSON.parse(await readFile(join(snapshots, 'latest-' + mode + '.json'), 'utf8'))
  const name = process.argv.includes('--previous') ? record.previous : record.name
  if (!name) throw new Error('尚无可预览的上一版')
  if (!name.startsWith(mode + '-') || !/^(site|review)-[0-9TZ-]+-[0-9a-f]{6}$/.test(name)) throw new Error('构建记录无效')
  const root = join(snapshots, name)
  const files = new Set((await readdir(root, { recursive: true })).map((f) => '/' + f.replaceAll('\\', '/')))
  localServer(4173, (req, res, { pathname }) => {
    const path = routeFor(pathname)
    return files.has(path)
      ? sendFile(req, res, join(root, path))
      : sendFile(req, res, join(root, '404.html'), 404)
  })
} else if (action === 'check') {
  const records = await lib.list()
  const report = await lib.audit(records)
  console.log('公开范围', report.length, '草稿', records.length - report.length)
  for (const { title, errors } of report) console.log(title, errors.length ? errors : '通过')
  if (report.some((p) => p.errors.length)) process.exitCode = 1
} else {
  console.log(await exportSite(lib, action === 'review'))
}
