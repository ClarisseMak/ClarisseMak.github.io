export function toggleCreditBold(text, start, end) {
  const original = { text, start, end }
  if (start === end) {
    start = text.slice(0, start).lastIndexOf('\n') + 1
    end = text.indexOf('\n', end)
    if (end < 0) end = text.length
  }
  const selection = text.slice(start, end)
  if (!selection.trim()) return original
  start += selection.length - selection.trimStart().length
  end -= selection.length - selection.trimEnd().length

  // Extend partial selections to the enclosing marker pair to avoid nesting.
  for (const match of text.matchAll(/\*\*([\s\S]+?)\*\*/g)) {
    const right = match.index + match[0].length
    if (match.index < end && right > start) {
      start = Math.min(start, match.index)
      end = Math.max(end, right)
    }
  }
  const part = text.slice(start, end)
  const plain = part.replace(/\*\*([\s\S]+?)\*\*/g, '$1')
  const remove = part === '**' + plain + '**'
  const replacement = remove ? plain : '**' + plain + '**'
  const offset = remove ? start : start + 2
  return { text: text.slice(0, start) + replacement + text.slice(end), start: offset, end: offset + plain.length }
}

export const roles = { primary: '主要作品', process: '过程', documents: '文档', shelf: '未编排' }
export function size(n) {
  if (!Number.isFinite(n)) return '—'
  return n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB'
}
export function preview(media, wide = false) {
  if (!media || media.error || media.kind === 'pdf') return ''
  const file = media.poster || media.variants.find((v) => v.width >= (wide ? 480 : 144))?.src || media.src
  return '/media/' + file
}
export function cover(p) {
  const first = p.cover || p.primary[0]
  return preview(p.media[p.assets[first]?.poster || first])
}
export async function api(url, body) {
  const response = await fetch(
    '/api/' + url,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'X-Portfolio': 'studio' },
          body: body instanceof File ? body : JSON.stringify(body),
        },
  )
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || '操作失败')
  return data
}
export function assigned(p) {
  const files = new Set([...p.primary, ...p.process, ...p.documents])
  if (p.cover) files.add(p.cover)
  for (const id of [...p.primary, ...p.process])
    if (p.media[id]?.kind === 'video' && p.assets[id].poster) files.add(p.assets[id].poster)
  return [...files]
}
export function locationOf(p, id) {
  return Object.keys(roles).find((k) => p[k]?.includes(id)) || 'shelf'
}
export function move(p, id, target, before) {
  if (!id || !p.assets[id] || id === before) return
  const kind = p.media[id]?.kind
  if (target !== 'shelf' && (target === 'documents') !== (kind === 'pdf'))
    throw new Error('文档和图像请分栏编排')
  const current = locationOf(p, id)
  if (current !== 'shelf') p[current].splice(p[current].indexOf(id), 1)
  if (target !== 'shelf') {
    const at = p[target].indexOf(before)
    p[target].splice(at < 0 ? p[target].length : at, 0, id)
  }
}
export function fromDraft(p, draft) {
  if (draft.status !== 'draft' || draft.version !== 1) throw new Error('仅支持试排页导出的草稿')
  const missing = []
  const find = (name) => {
    const id = Object.keys(p.assets).find((k) => p.assets[k].name === name)
    if (!id) missing.push(name)
    return id
  }
  p.status = 'draft'
  for (const key of ['title', 'meta', 'summary']) if (typeof draft[key] === 'string') p[key] = draft[key]
  for (const key of ['primary', 'process', 'documents']) {
    for (const ref of draft[key] || []) {
      const id = find(ref.file)
      if (id) move(p, id, key)
    }
  }
  if (draft.cover) p.cover = find(draft.cover) || ''
  return missing
}
