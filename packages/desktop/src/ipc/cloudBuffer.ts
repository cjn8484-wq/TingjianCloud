import { createHash } from 'node:crypto'

export function cloudStem(key: string, size: number, endpoint: string) {
  return createHash('sha256').update(JSON.stringify([endpoint, key, size])).digest('hex')
}

type Read = (start: number, end: number) => Promise<Response>
export interface BlockSink {
  write(offset: number, data: Uint8Array): Promise<void>
  finish(): Promise<void>
  discard(): void
}
const BLOCK = 128 * 1024
type Session = {
  blocks: Map<number, Promise<Uint8Array>>
  saved: Set<number>
  width: number
  sink?: BlockSink
}
const sessions = new Map<string, Session>()

function forget(id: string) {
  sessions.get(id)?.sink?.discard()
  sessions.delete(id)
}
export function resetBuffers() {
  for (const id of sessions.keys()) forget(id)
}

async function readGroup(read: Read, start: number, end: number, size: number, state: Session) {
  for (let attempt = 0; ; attempt++) {
    try {
      const then = Date.now()
      const r = await read(start, end)
      if (r.status !== 206 || r.headers.get('content-range') !== `bytes ${start}-${end}/${size}`) {
        await r.body?.cancel()
        throw Error('Invalid audio range')
      }
      const data = new Uint8Array(await r.arrayBuffer())
      if (data.length !== end - start + 1) throw Error('Incomplete audio block')
      const elapsed = Date.now() - then
      if (elapsed < 650) state.width = Math.min(8, state.width * 2)
      if (elapsed > 1800) state.width = Math.max(1, state.width / 2)
      return data
    } catch (err) {
      state.width = 1
      if (attempt) throw err
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  }
}

// 以固定块为坐标，按实测速率合并相邻请求。乱序写盘，不在内存拼接整首。
function fetchBlock(id: string, state: Session, offset: number, limit: number, size: number, read: Read) {
  const { blocks } = state
  const hit = blocks.get(offset)
  if (hit) return hit
  let stop = offset + BLOCK
  while (stop <= limit && stop < offset + state.width * BLOCK && !blocks.has(stop)) stop += BLOCK
  const end = Math.min(stop, size) - 1
  const request = readGroup(read, offset, end, size, state).then(async data => {
    if (state.sink && sessions.get(id) === state) {
      try {
        await state.sink.write(offset, data)
        if (sessions.get(id) !== state) return data
        for (let i = offset; i < stop; i += BLOCK) state.saved.add(i)
        if (state.saved.size === Math.ceil(size / BLOCK)) {
          const sink = state.sink
          state.sink = undefined
          sessions.delete(id)
          await sink.finish()
        }
      } catch {
        state.sink?.discard()
        state.sink = undefined
        console.warn('[Cloud] 写入缓存失败，继续在线播放')
      }
    }
    return data
  })
  for (let i = offset; i < stop; i += BLOCK) {
    const part = request.then(data => data.subarray(i - offset, i - offset + BLOCK))
    blocks.set(i, part)
    void part.catch(() => { if (blocks.get(i) === part) blocks.delete(i) })
  }
  while (blocks.size > 16) blocks.delete(blocks.keys().next().value!)
  return blocks.get(offset)!
}

export function bufferedAudio(id: string, size: number, range: string | undefined, mime: string,
  read: Read, createSink: () => BlockSink | undefined): Response {
  const match = range?.match(/^bytes=(\d*)-(\d*)$/i)
  const start = !range ? 0 : match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]))
  const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (!Number.isSafeInteger(start) || start > end || size <= 0)
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } })
  const state: Session = sessions.get(id) ?? { blocks: new Map(), saved: new Set(), sink: createSink(), width: 1 }
  sessions.delete(id)
  sessions.set(id, state)
  if (sessions.size > 3) forget(sessions.keys().next().value!)
  let pos = start
  let cancelled = false
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const offset = Math.floor(pos / BLOCK) * BLOCK
      const data = await fetchBlock(id, state, offset, end, size, read)
      if (cancelled) return
      const next = Math.min(end + 1, offset + data.length)
      controller.enqueue(data.slice(pos - offset, next - offset))
      pos = next
      if (pos > end) controller.close()
    },
    cancel() { cancelled = true },
  })
  return new Response(stream, {status: range ? 206 : 200, headers: {
    'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1),
    ...(range ? {'Content-Range': `bytes ${start}-${end}/${size}`} : {}),
  }})
}
