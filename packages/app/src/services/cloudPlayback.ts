import type { Track } from '@/types'

type Mode = 'check' | 'full' | 'preview'
type Bridge = { electronAPI?: { cloudCache?: (url: string, mode: Mode) => Promise<boolean> } }

const pending = new Map<string, Promise<boolean>>()
let serial = Promise.resolve()
let epoch = 0
export function cancelQueuedCache() { epoch++ }
export function cloudAudio(track: Track, mode: Mode): Promise<boolean> {
  if (!track.sourceId || typeof window === 'undefined') return Promise.resolve(false)
  const desktop = (window as Bridge).electronAPI?.cloudCache
  const run = async () => {
    if (desktop && track.remoteUrl) return desktop(track.remoteUrl, mode)
    if (track.remoteUrl) return false
    const { platform } = await import('@/services/platform')
    if (mode === 'check') return !!(await platform.hasStorageAudio?.(track))
    const connection = (navigator as Navigator & { connection?: {type?: string; saveData?: boolean} }).connection
    if (mode === 'preview' && (connection?.type !== 'wifi' || connection.saveData)) return false
    return !!(await platform.resolveStorageAudio?.(track))?.src
  }
  if (mode !== 'full') return run().catch(() => false)
  const prior = pending.get(track.id)
  if (prior) return prior
  const current = epoch
  const task = serial.then(() => current === epoch ? run() : Promise.resolve(false)).catch(() => false).finally(() => {
    pending.delete(track.id)
    window.dispatchEvent(new Event('cloud-cache-change'))
  })
  pending.set(track.id, task)
  serial = task.then(() => {})
  return task
}

export function nextForCache(state: {
  queue: Track[], currentIndex: number, repeatMode: string, shuffleMode: string,
}) {
  if (state.shuffleMode === 'on' || state.repeatMode === 'one' || state.currentIndex < 0 || state.queue.length < 2) return
  return state.queue[state.currentIndex + 1] ?? (state.repeatMode === 'all' ? state.queue[0] : undefined)
}
