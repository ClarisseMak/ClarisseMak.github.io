import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname } from 'node:path'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml',
}
export function sendJSON(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

export async function sendFile(req, res, file, status = 200) {
  const size = (await stat(file)).size
  const headers = {
    'Content-Type': mime[extname(file)] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
  }
  if (extname(file) === '.pdf') headers['Content-Disposition'] = 'attachment'
  let start = 0,
    end = size - 1
  if (req.headers.range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
    start = m?.[1] ? Number(m[1]) : Math.max(0, size - Number(m?.[2]))
    end = m?.[1] && m[2] ? Math.min(end, Number(m[2])) : end
    if (!m || start > end || !Number.isInteger(start)) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size })
      res.end()
      return
    }
    status = 206
    headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  }
  headers['Content-Length'] = end - start + 1
  res.writeHead(status, headers)
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = createReadStream(file, { start, end })
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}

export function routeFor(path) {
  if (path.endsWith('/')) return path + 'index.html'
  return extname(path) ? path : path + '/index.html'
}
export function servePage(res, pages, path) {
  const key = routeFor(path)
  const body = pages.get(key)
  if (body === undefined) res.writeHead(404, { 'Content-Type': mime['.html'] })
  else res.writeHead(200, { 'Content-Type': mime[extname(key)] || 'text/plain' })
  res.end(body ?? pages.get('/404.html') ?? 'Not found')
}
export function localServer(port, handler) {
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port
    const origin = 'http://' + host
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      !['GET', 'HEAD', 'POST'].includes(req.method) ||
      (req.method === 'POST' && (req.headers.origin !== origin || req.headers['x-portfolio'] !== 'studio'))
    ) {
      res.writeHead(403)
      res.end()
      return
    }
    try {
      await handler(req, res, new URL(req.url, origin))
    } catch (error) {
      if (res.headersSent) res.destroy()
      else sendJSON(res, { error: error.message }, 400)
    }
  })
  server.requestTimeout = 0
  server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port + '/'))
  return server
}
