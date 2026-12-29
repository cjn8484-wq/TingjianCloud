import { beforeEach, expect, it, vi } from 'vitest'
import { bufferedAudio, resetBuffers } from '../cloudBuffer'

const data = Uint8Array.from({length: 131077}, (_, i) => i % 251)
const read = async (start: number, end: number) => new Response(data.slice(start, end+1), {
  status: 206, headers: {'Content-Range': `bytes ${start}-${end}/${data.length}`},
})
beforeEach(resetBuffers)

it('shares concurrent ranges and saves once in byte order after seeking', async () => {
  const fetch = vi.fn(read)
  const output = Buffer.alloc(data.length)
  const save = vi.fn(async () => {})
  const sink = () => ({ async write(offset: number, bytes: Uint8Array) { output.set(bytes, offset) }, finish: save, discard() {} })
  const get = (range: string) => bufferedAudio('a', data.length, range, 'audio/mpeg', fetch, sink)
  const [a,b] = await Promise.all([get('bytes=-3').arrayBuffer(), get('bytes=131072-').arrayBuffer()])
  expect(new Uint8Array(a)).toEqual(data.slice(-3))
  expect(new Uint8Array(b)).toEqual(data.slice(-5))
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(save).not.toHaveBeenCalled()
  const r = get('bytes=131071-131073')
  expect(r.status).toBe(206)
  expect(new Uint8Array(await r.arrayBuffer())).toEqual(data.slice(131071,131074))
  await vi.waitFor(()=>expect(save).toHaveBeenCalledTimes(1))
  expect(output.equals(data)).toBe(true)
})

it('rejects invalid ranges before reading', () => {
  const fetch = vi.fn(read)
  for (const range of ['bytes=8-4','bytes=-0','bytes=131077-', 'bytes=1-3,7-9'])
    expect(bufferedAudio('a',data.length,range,'audio/mpeg',fetch,vi.fn()).status).toBe(416)
  expect(fetch).not.toHaveBeenCalled()
})

it('retries malformed blocks once and never stores them', async () => {
  const fetch = vi.fn(async () => new Response('error'))
  const save = vi.fn()
  await expect(bufferedAudio('a',5,undefined,'audio/mpeg',fetch,() => ({ write: vi.fn(), finish: save, discard() {} })).arrayBuffer()).rejects.toThrow()
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(save).not.toHaveBeenCalled()
})

it('writes files above 32 MiB in bounded groups and adapts to fast reads', async () => {
  const size = 35 * 1048576 + 47
  const widths: number[] = []
  let saved = 0
  const finish = vi.fn(async () => {})
  const response = bufferedAudio('big',size,undefined,'audio/flac', async (start,end) => {
    widths.push(end-start+1)
    return new Response(new Uint8Array(end-start+1), { status:206, headers:{'Content-Range':'bytes '+start+'-'+end+'/'+size} })
  }, () => ({async write(offset,data) { expect(offset).toBe(saved); saved += data.length }, finish, discard() {} }))
  const reader = response.body!.getReader()
  while (!(await reader.read()).done) { /* drain */ }
  expect(saved).toBe(size)
  expect(finish).toHaveBeenCalledOnce()
  expect(widths[0]).toBe(131072)
  expect(Math.max(...widths)).toBe(1048576)
})

it('clearing while loading discards partial data', async () => {
  const sink = { write:vi.fn(), finish:vi.fn(), discard:vi.fn() }
  const r = bufferedAudio('clear', data.length, undefined, 'audio/wav', read, () => sink)
  resetBuffers()
  await r.arrayBuffer()
  expect(sink.discard).toHaveBeenCalledOnce()
  expect(sink.finish).not.toHaveBeenCalled()
})
