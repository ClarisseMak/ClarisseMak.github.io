import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { branch, repository } from './settings.mjs'
import { outputPattern } from './media.mjs'
import { exportSite, snapshots } from './site.mjs'

const exec = promisify(execFile)
const ref = 'refs/heads/' + branch
const hash = (value) => createHash('sha256').update(value).digest('hex')

async function selection(db) {
  const records = (await db.list()).filter((p) => p.status === 'published')
  const info = await db.readInfo()
  return { records, fingerprint: hash(JSON.stringify({ repository, branch, records, info })) }
}

export async function releasePlan(db) {
  const { records, fingerprint } = await selection(db)
  return {
    report: await db.audit(records),
    fingerprint,
    repository,
    branch,
  }
}

function allowed(path) {
  if (path.startsWith('media/')) return outputPattern.test(path.slice(6))
  return /^(?:\.nojekyll|404\.html|sitemap\.xml|(?:(?:index|info|work\/[a-z0-9-]+|project\/\d+)\/)?index\.html|assets\/(?:montserrat-license\.txt|[\w.-]+\.(?:js|css|woff2)))$/.test(
    path,
  )
}

// Keep all objects and the index outside the export. Never check out, reset
// or push a branch of the source repository. Only the server selects the URL.
export async function pushSnapshot(result, remote, base = snapshots) {
  if (result.mode !== 'site' || !result.count) throw new Error('只能推送已核准的公开构建')
  const cwd = resolve(result.out)
  const store = resolve(base, 'deploy-' + hash(remote).slice(0, 16) + '.git')
  await mkdir(store, { recursive: true })
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' }
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  ])
    delete env[key]
  if (env.PORTFOLIO_GIT_PROXY) env.HTTPS_PROXY = env.PORTFOLIO_GIT_PROXY
  // Keep the computer's configured author and email out of public commits.
  for (const role of ['AUTHOR', 'COMMITTER']) {
    env['GIT_' + role + '_NAME'] = 'Portfolio Studio'
    env['GIT_' + role + '_EMAIL'] = 'studio@portfolio.invalid'
  }
  async function git(...args) {
    const flags = args[0] === 'init' ? [] : ['--git-dir=' + store, '--work-tree=' + cwd]
    // Some local HTTPS proxies reject chunked Git uploads.
    if (args[0] === 'push' && env.PORTFOLIO_GIT_PROXY) flags.push('-c', 'http.postBuffer=67108864')
    try {
      const { stdout } = await exec('git', [...flags, '-c', 'core.autocrlf=false', ...args], {
        cwd,
        env,
        windowsHide: true,
        timeout: 300000,
        maxBuffer: 16 * 1024 ** 2,
      })
      return stdout.trim()
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error('请安装 Git 并重启 Studio')
      if (/rejected|non-fast-forward|stale info/i.test(error.stderr))
        throw new Error('远端已有新提交，未覆盖。请核对分支后重试。')
      if (/permission|authentication|credentials|403|not found|username/i.test(error.stderr))
        throw new Error('Git 无法访问目标仓库，请核对仓库名、本机 Git 登录及写入权限。')
      throw new Error('Git ' + args[0] + ' 失败，请检查网络、代理和 Git 配置后重试。')
    }
  }
  await git('init', '--bare', '--quiet', store)
  await git('read-tree', '--empty')
  await git('add', '--force', '--all', '--', '.')
  const staged = (await git('ls-files', '--stage', '-z')).split('\0').filter(Boolean)
  const paths = new Set()
  for (const entry of staged) {
    const [meta, path] = entry.split('\t')
    if (!/^100(644|755) /.test(meta) || !path || !allowed(path) || entry.split('\t').length !== 2)
      throw new Error('发布目录包含非网站文件，已取消推送')
    paths.add(path)
  }
  if (
    !['.nojekyll', 'index.html', '404.html', 'info/index.html', 'sitemap.xml'].every((path) =>
      paths.has(path),
    ) ||
    [...paths].filter((path) => path.startsWith('work/')).length !== result.count
  )
    throw new Error('站点文件不完整，已取消推送')
  const tree = await git('write-tree')
  const tip = async () => (await git('ls-remote', '--refs', remote, ref)).split(/\s/)[0]
  const parent = await tip()
  if (parent) {
    await git('fetch', '--quiet', '--no-tags', '--depth=1', remote, ref)
    if ((await git('rev-parse', 'FETCH_HEAD')) !== parent) throw new Error('远端提交已变化，请重新检查')
    if ((await git('rev-parse', parent + '^{tree}')) === tree) return { commit: parent, changed: false }
  }
  const commit = await git('commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Publish portfolio')
  await git('push', '--porcelain', remote, commit + ':' + ref)
  if ((await tip()) !== commit) throw new Error('推送后未能确认远端版本，请检查目标分支')
  await git('update-ref', ref, commit)
  return { commit, changed: true }
}

export async function deploy(db, fingerprint) {
  if (!repository) throw new Error('请在 .env.local 设置 PORTFOLIO_REPOSITORY 并重启 Studio')
  const verify = async () => {
    if (fingerprint !== (await selection(db)).fingerprint)
      throw new Error('公开内容已变更，请关闭窗口并重新检查')
  }
  await verify()
  const result = await exportSite(db, false)
  await verify()
  const url = 'https://github.com/' + repository
  const pushed = await pushSnapshot(result, url + '.git')
  return { ...result, ...pushed, url: url + '/commit/' + pushed.commit, branch }
}
