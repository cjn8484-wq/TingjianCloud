import { audioFormat, dedupeTracksForDisplay } from '@aurora/shared'
import type { Track } from '@/types'

const norm = (text: string) => (text || '').trim().replace(/\s+/g, ' ').toLowerCase()
const stem = (t: Track) => norm(t.path?.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || '')
function durationOf(t: Track) {
  // 旧版把 64 KiB WAV 文件头的长度错记为整首时长。
  if (audioFormat(t.path) === 'WAV' && t.duration < 1 && (t.fileSize || 0) > 1048576) return 0
  return t.duration
}

export function groupVersions(tracks: Track[]) {
  const copies = dedupeTracksForDisplay(tracks)
  const groups: Track[][] = []
  const index = new Map<string, Track[][]>()
  const byId = new Map<string, Track[]>()
  for (const t of copies.tracks) {
    const format = audioFormat(t.path)
    const name = stem(t)
    const keys = ['meta:' + JSON.stringify([norm(t.title), norm(t.artist)])]
    if (name) keys.push('file:' + name)
    const group = format && keys.flatMap(k => index.get(k) || []).find(list =>
      list.every(other => {
        const f = audioFormat(other.path)
        if (!f || f === format) return false
        const a = durationOf(t), b = durationOf(other)
        if (a && b && Math.abs(a - b) > 2) return false
        const artistsMatch = norm(t.artist) === norm(other.artist)
        const missingArtist = [t.artist, other.artist].some(v => !v || v === '未知艺术家')
        return (artistsMatch && norm(t.title) === norm(other.title) && !!norm(t.title)) ||
          (name && stem(other) === name && (artistsMatch || missingArtist))
      }))
    const list = group || []
    if (!group) groups.push(list)
    list.push(t)
    byId.set(t.id, list)
    for (const key of keys) {
      const matches = index.get(key) || []
      if (!matches.includes(list)) matches.push(list)
      index.set(key, matches)
    }
  }
  for (const g of copies.groups) {
    for (const t of g.hiddenCopies) byId.set(t.id, byId.get(g.kept.id)!)
  }
  return { groups, byId, copies }
}

export function chooseVersion(list: Track[], choices: Record<string, string>) {
  return list.find(t => t.id === choices[list[0].id]) || list[0]
}
