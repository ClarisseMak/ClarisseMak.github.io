import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { Library } from '../scripts/library.mjs'
import { compile, exportSite, sitePages } from '../scripts/site.mjs'

test('Info avatar is optional, square, isolated from project images and only exported once saved', async (t) => {
  await mkdir('dist-ssr', { recursive: true })
  const root = await mkdtemp(join('dist-ssr', 'avatar-test-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const db = new Library(root)
  await writeFile(join(root, 'info.json'), JSON.stringify({ statement: 'Existing profile' }))
  const initial = await db.readInfo()
  assert.equal(initial.avatar, '')
  const project = await db.save({ slug: 'paper-study', title: 'Sample', order: 1, status: 'published' })
  const photo = await sharp({ create: { width: 600, height: 400, channels: 3, background: 'blue' } })
    .png()
    .toBuffer()
  const cover = await db.import(
    project.slug,
    project.revision,
    'cover.png',
    Readable.from([photo]),
    'primary',
  )
  cover.project.assets[cover.file].approved = true
  await db.save(cover.project)
  await assert.rejects(db.importAvatar('document.pdf', Readable.from([photo])), /图片/)
  await assert.rejects(db.importAvatar('fake.png', Readable.from([Buffer.from('bad')])), /不匹配/)
  await assert.rejects(db.saveInfo({ ...initial, avatar: '../cover.png' }), /头像/)

  const avatar = await db.importAvatar('private-photo.png', Readable.from([photo]))
  const first = await db.avatar(avatar)
  const meta = await sharp(first.path).metadata()
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 400, 400])
  assert.equal((await db.readInfo()).avatar, '')
  const compiled = await compile()
  const before = await sitePages(db, compiled)
  assert.doesNotMatch(before.pages.get('/info/index.html'), /class="avatar"/)
  assert.ok(!before.files.has(first.src))
  const saved = await db.saveInfo({ ...initial, avatar })
  assert.equal((await new Library(root).readInfo()).avatar, avatar)
  const site = await sitePages(db, compiled)
  assert.equal(site.files.get(first.src), first.path)
  assert.equal(site.files.size, before.files.size + 1)
  const html = site.pages.get('/info/index.html')
  assert.ok(html.includes('src="/media/' + first.src + '"'))
  assert.doesNotMatch(html, /private-photo|\.png|\.info\/assets/)
  assert.ok(!site.pages.get('/index.html').includes(first.src))
  assert.ok(!site.pages.get('/work/paper-study/index.html').includes(first.src))

  const portrait = await sharp({ create: { width: 900, height: 1200, channels: 3, background: 'green' } })
    .jpeg()
    .toBuffer()
  const replacement = await db.importAvatar('new.jpg', Readable.from([portrait]))
  const current = await db.saveInfo({ ...saved, avatar: replacement })
  await assert.rejects(db.saveInfo(saved), /其他窗口/)
  const second = await db.avatar(replacement)
  const out = await exportSite(db, false, join(root, 'builds.local'))
  const files = await readdir(join(out.out, 'media'))
  assert.ok(!files.includes(first.src))
  assert.ok(files.includes(second.src))
  const crop = await sharp(join(out.out, 'media', second.src)).metadata()
  assert.deepEqual([crop.width, crop.height], [640, 640])
  await writeFile(join(root, '.info', 'assets', replacement), 'changed')
  await assert.rejects(sitePages(db, compiled), /头像/)
  await db.saveInfo({ ...current, avatar: '' })
  const removed = await sitePages(db, compiled, { review: true })
  assert.ok(!removed.files.has(second.src))
  assert.doesNotMatch(removed.pages.get('/info/index.html'), /class="avatar"/)
  assert.ok((await stat(join(root, '.info', 'assets', avatar))).isFile())
})
