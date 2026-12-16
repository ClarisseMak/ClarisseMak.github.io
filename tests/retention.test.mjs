import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { Library } from '../scripts/library.mjs'
import { exportSite } from '../scripts/site.mjs'

test('keep two successful snapshots per mode and preserve unrelated files', async (t) => {
  await mkdir('dist-ssr', { recursive: true })
  const base = await mkdtemp(join('dist-ssr', 'retention-test-'))
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 3 }))
  const db = new Library(base)
  const p = await db.save({ slug: 'sample', title: 'Sample', order: 1, status: 'published' })
  const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).png().toBuffer()
  const { file, project } = await db.import(p.slug, p.revision, 'sample.png', Readable.from([image]), 'primary')
  project.assets[file].approved = true
  await db.save(project)
  const out = join(base, 'builds.local')
  const other = ['site-2000-01-01T00-00-00-000Z-aaaaaa', 'deploy-demo.git', 'template-demo']
  for (const dir of other) await mkdir(join(out, dir), { recursive: true })
  const expected = [...other]
  for (const review of [false, true]) {
    const mode = review ? 'review' : 'site'
    const pointer = 'latest-' + mode + '.json'
    const first = await exportSite(db, review, out)
    const second = await exportSite(db, review, out)
    assert.equal(second.previous, first.name)
    const third = await exportSite(db, review, out)
    const record = JSON.parse(await readFile(join(out, pointer), 'utf8'))
    assert.equal(record.name, third.name)
    assert.equal(record.previous, second.name)
    expected.push(second.name, third.name, pointer)
    assert.deepEqual((await readdir(out)).sort(), expected.sort())
  }
  await writeFile(join(base, p.slug, 'assets', file), 'changed')
  await assert.rejects(exportSite(db, false, out))
  assert.deepEqual((await readdir(out)).sort(), expected)
})
