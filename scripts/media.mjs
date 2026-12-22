import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, lstat, open, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import sharp from 'sharp'

// Cached file handles can prevent replacing images and cleaning test directories on Windows.
if (process.platform === 'win32') sharp.cache({ files: 0 })

const exec = promisify(execFile)
const recipe = 'v1'
const formats = {
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  webp: 'webp',
  avif: 'heif',
  tif: 'tiff',
  tiff: 'tiff',
  mp4: 'mov',
  mov: 'mov',
  webm: 'matroska',
  pdf: 'pdf',
}
export const filePattern = /^[a-f0-9]{64}\.(jpg|jpeg|png|webp|avif|tif|tiff|mp4|mov|webm|pdf)$/
export const outputPattern = /^[a-f0-9]{64}-v\d+(?:-avatar\.webp|(?:-\d+|-poster)?\.(?:webp|mp4|pdf))$/
// A reserved directory outside the project slug namespace.
export const infoFolder = '.info'
export const imageExtension = /\.(?:jpe?g|png|webp|avif|tiff?)$/i

export async function checkPath(path, directory = false) {
  const s = await lstat(path)
  if (s.isSymbolicLink() || !(directory ? s.isDirectory() : s.isFile()))
    throw new Error('素材路径类型不正确或包含链接')
  return s
}

export async function folder(path) {
  await mkdir(path, { recursive: true })
  await checkPath(path, true)
  return path
}

export async function digest(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

async function movie(command, args) {
  try {
    return (await exec(command, args, { windowsHide: true, timeout: 1800000 })).stdout
  } catch (err) {
    throw new Error(
      err.code === 'ENOENT' ? '需要在本机安装 FFmpeg 和 ffprobe' : '视频解码失败，请检查视频或编码格式',
    )
  }
}

async function derive(file, ext, key, cache, avatar) {
  const format = formats[ext]
  if (format === 'pdf') {
    const handle = await open(file, 'r')
    const header = Buffer.alloc(5)
    try {
      await handle.read(header, 0, 5, 0)
    } finally {
      await handle.close()
    }
    if (header.toString() !== '%PDF-') throw new Error('PDF 文件头不正确')
    return { kind: 'pdf', src: key + '.pdf' }
  }
  if (format === 'mov' || format === 'matroska') {
    const input = ['-v', 'error', '-protocol_whitelist', 'file', '-f', format, '-i', file]
    const info = JSON.parse(
      await movie('ffprobe', [...input, '-show_streams', '-show_format', '-of', 'json']),
    )
    if (!info.streams.some((s) => s.codec_type === 'video' && !s.disposition?.attached_pic))
      throw new Error('没有有效视频轨道')
    const src = key + '.mp4',
      poster = key + '-poster.webp'
    await movie('ffmpeg', [
      '-nostdin',
      '-y',
      ...input,
      '-map',
      '0:V:0',
      '-map',
      '0:a:0?',
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-vf',
      "scale=w='min(1920,iw)':h='min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      '-c:v',
      'libx264',
      '-threads',
      '4',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      join(cache, src),
    ])
    await movie('ffmpeg', [
      '-nostdin',
      '-v',
      'error',
      '-y',
      '-i',
      join(cache, src),
      '-frames:v',
      '1',
      '-c:v',
      'libwebp',
      join(cache, poster),
    ])
    const { width, height } = await sharp(join(cache, poster)).metadata()
    return { kind: 'video', src, poster, width, height, duration: Number(info.format.duration) || 0 }
  }
  const picture = sharp(file, { limitInputPixels: 100_000_000, failOn: 'error' })
  const meta = await picture.metadata()
  if (meta.format !== format || (meta.pages || 1) > 1) throw new Error('图像格式与扩展名不相符，或包含多页')
  if (avatar) {
    const side = Math.min(640, meta.width, meta.height)
    const src = key + '.webp'
    await picture
      .rotate()
      .resize(side, side, { fit: 'cover', position: 'centre' })
      .toColourspace('srgb')
      .webp({ quality: 88 })
      .toFile(join(cache, src))
    return { kind: 'image', src, width: side, height: side }
  }
  const rotate = meta.orientation >= 5
  const w = rotate ? meta.height : meta.width,
    h = rotate ? meta.width : meta.height
  const max = Math.max(1, Math.round(w * Math.min(1, 2400 / Math.max(w, h))))
  const sizes = [...new Set([144, 480, 960, 1600, max].filter((n) => n <= max))]
  const variants = []
  for (const width of sizes) {
    const src = `${key}-${width}.webp`
    const out = await picture
      .clone()
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .toColourspace('srgb')
      .webp({ quality: 86, lossless: format === 'png' && width === max })
      .toFile(join(cache, src))
    variants.push({ src, width: out.width, height: out.height })
  }
  return { kind: 'image', ...variants.at(-1), variants }
}

export function outputs(media) {
  return [...new Set([media.src, media.poster, ...(media.variants || []).map((v) => v.src)].filter(Boolean))]
}

export async function prepare(root, slug, file, { verify = false } = {}) {
  if (!filePattern.test(file)) throw new Error('素材文件名无效')
  const avatar = slug === infoFolder
  if (avatar) {
    if (!imageExtension.test(file)) throw new Error('头像只能使用图片')
    await checkPath(join(root, infoFolder), true)
  }
  const dir = join(root, slug, 'assets')
  await checkPath(dir, true)
  const source = join(dir, file)
  const size = (await checkPath(source)).size
  const [id, ext] = file.split('.')
  if (verify && (await digest(source)) !== id) throw new Error('原件已更改，请重新导入并检查授权')
  // Keep the square crop separate even when the same original is a project image.
  const key = id + '-' + recipe + (avatar ? '-avatar' : '')
  const cache = await folder(join(root, '.cache'))
  const index = join(cache, key + '.json')
  try {
    await checkPath(index)
    const media = JSON.parse(await readFile(index, 'utf8'))
    if (avatar && media.src !== key + '.webp') throw new Error('头像缓存无效')
    if (!['pdf', 'image', 'video'].includes(media.kind) || !media.src) throw new Error('缓存无效')
    for (const name of outputs(media)) {
      if (!outputPattern.test(name) || !name.startsWith(key)) throw new Error('缓存失效')
      if (media.kind !== 'pdf') await checkPath(join(cache, name))
    }
    return { ...media, size }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  const media = await derive(source, ext, key, cache, avatar)
  const tmp = index + '.' + randomUUID()
  await writeFile(tmp, JSON.stringify(media))
  await rename(tmp, index)
  return { ...media, size }
}

// Original names are labels only. Paths are always derived from the bytes.
export async function ingest(root, slug, name, stream) {
  const ext = name.split('.').at(-1).toLowerCase()
  if (slug === infoFolder) {
    if (!imageExtension.test(name)) throw new Error('头像只能使用图片')
    await folder(join(root, infoFolder))
  }
  if (!Object.hasOwn(formats, ext) || !name.includes('.')) throw new Error('不支持的文件格式')
  const assets = await folder(join(root, slug, 'assets'))
  const temp = join(assets, '.' + randomUUID() + '.part')
  const hash = createHash('sha256')
  let bytes = 0
  try {
    await pipeline(
      stream,
      async function* (input) {
        for await (const chunk of input) {
          bytes += chunk.length
          if (bytes > 4 * 1024 ** 3) throw new Error('单个原件超过 4 GiB')
          hash.update(chunk)
          yield chunk
        }
      },
      createWriteStream(temp, { flags: 'wx' }),
    )
    // Check every import before consulting the content cache. A renamed
    // duplicate must not inherit a previous successful decode.
    // Keep libvips away from the temporary path. Its open handles can
    // prevent rename on Windows. Full decoding happens at the final path.
    const header = Buffer.alloc(32)
    const handle = await open(temp, 'r')
    try {
      await handle.read(header, 0, header.length, 0)
    } finally {
      await handle.close()
    }
    const magic = header.readUInt32BE(0)
    const fourCC = header.toString('latin1', 4, 8)
    const avif = fourCC === 'ftyp' && /^(avif|avis|mif1|msf1)$/.test(header.toString('latin1', 8, 12))
    const valid = {
      jpeg: magic >>> 8 === 0xffd8ff,
      png: magic === 0x89504e47,
      webp: magic === 0x52494646 && header.toString('latin1', 8, 12) === 'WEBP',
      tiff: magic === 0x49492a00 || magic === 0x4d4d002a,
      heif: avif,
      pdf: header.toString('latin1', 0, 5) === '%PDF-',
      mov: !avif && ['ftyp', 'moov', 'mdat', 'wide', 'free'].includes(fourCC),
      matroska: magic === 0x1a45dfa3,
    }
    if (!valid[formats[ext]]) throw new Error('文件格式与扩展名不匹配')
    const file = hash.digest('hex') + '.' + ext
    const dest = join(assets, file)
    let fresh = false
    try {
      await checkPath(dest)
      if ((await digest(dest)) !== file.split('.')[0]) throw new Error('本地同名原件已被修改，请先检查素材库')
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      await rename(temp, dest)
      fresh = true
    }
    try {
      return { file, media: await prepare(root, slug, file) }
    } catch (e) {
      if (fresh) await unlink(dest)
      throw e
    }
  } finally {
    await unlink(temp).catch((err) => {
      if (err.code !== 'ENOENT') throw err
    })
  }
}
