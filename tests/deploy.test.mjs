import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { Readable } from 'node:stream'
import sharp from 'sharp'
import { Library } from '../scripts/library.mjs'
import { pushSnapshot, releasePlan } from '../scripts/deploy.mjs'
import { exportSite } from '../scripts/site.mjs'

test('isolated release publishes only approved output, advances by fast-forward and skips unchanged builds', async () => {
  await mkdir('dist-ssr', { recursive: true })
  const base = await mkdtemp(resolve('dist-ssr', 'test-release-'))
  const repo = join(base, 'remote.git')
  const git = (...args) =>
    execFileSync('git', args, { cwd: base, windowsHide: true, encoding: 'utf8' }).trim()
  git('init', '--bare', '--quiet', repo)
  const db = new Library(base)
  const seed = await db.save({ slug: 'demo', order: 1, title: 'Sample', status: 'published' })
  const picture = await sharp({ create: { width: 30, height: 20, channels: 3, background: 'blue' } })
    .png()
    .toBuffer()
  const { file, project } = await db.import(
    seed.slug,
    seed.revision,
    'original.png',
    Readable.from([picture]),
    'primary',
  )
  const blocked = await releasePlan(db)
  assert.equal(blocked.report[0].errors.length, 1)
  project.assets[file].approved = true
  const saved = await db.save(project)
  const plan = await releasePlan(db)
  assert.notEqual(plan.fingerprint, blocked.fingerprint)
  assert.equal(plan.report[0].errors.length, 0)
  const avatar = await db.importAvatar('portrait.png', Readable.from([picture]))
  await db.saveInfo({ ...(await db.readInfo()), avatar })
  assert.notEqual((await releasePlan(db)).fingerprint, plan.fingerprint)
  const out = join(base, 'builds.local')
  const build = await exportSite(db, false, out)
  await assert.rejects(pushSnapshot({ ...build, mode: 'review' }, repo, out), /只能推送/)
  const first = await pushSnapshot(build, repo, out)
  assert.equal(first.changed, true)
  assert.equal(git('-C', repo, 'branch', '--format=%(refname:short)'), 'portfolio')
  const files = git('-C', repo, 'ls-tree', '-r', '--name-only', 'portfolio')
  assert.match(files, /work\/demo\/index\.html/)
  assert.match(files, /media\/[a-f0-9]{64}-v\d+-avatar\.webp/)
  assert.doesNotMatch(files, /\.info\/|portrait\.png|info\.json/)
  assert.doesNotMatch(files, /\.bat|\.git|\.local|studio|project\.json|original\.png/)
  assert.ok(!(await readdir(build.out)).includes('.git'))
  assert.deepEqual(await pushSnapshot(build, repo, out), { ...first, changed: false })
  await db.save({ ...saved, title: 'Updated' })
  const next = await exportSite(db, false, out)
  const second = await pushSnapshot(next, repo, out)
  assert.notEqual(second.commit, first.commit)
  assert.equal(git('-C', repo, 'rev-parse', 'portfolio^'), first.commit)
  assert.equal(
    git('-C', repo, 'show', 'portfolio:work/demo/index.html'),
    (await readFile(join(next.out, 'work/demo/index.html'), 'utf8')).trim(),
  )
  await writeFile(join(next.out, 'studio.bat'), 'echo local')
  await assert.rejects(pushSnapshot(next, repo, out), /非网站文件/)
  assert.equal(git('-C', repo, 'rev-parse', 'portfolio'), second.commit)
})
