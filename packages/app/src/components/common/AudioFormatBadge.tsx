import { useEffect, useState } from 'react'
import { audioFormat } from '@aurora/shared'
import { Download, Check, Loader2, AlertCircle } from 'lucide-react'
import { useTrackVersions, useVersions } from '@/hooks/useDisplayTracks'
import { usePlayerStore } from '@/stores/playerStore'
import { cloudAudio } from '@/services/cloudPlayback'
import type { Track } from '@/types'

function CacheButton({ track }: { track: Track }) {
  const [status, setStatus] = useState('idle')
  useEffect(() => {
    let active = true
    const check = () => void cloudAudio(track, 'check').then(hit => {
      if (active) setStatus(prev => hit ? 'ready' : prev === 'ready' ? 'idle' : prev)
    })
    check()
    const refresh = window.setInterval(check, 15000)
    window.addEventListener('cloud-cache-change', check)
    return () => { active = false; window.clearInterval(refresh); window.removeEventListener('cloud-cache-change', check) }
  }, [track])
  const title = status === 'ready' ? '已缓存，可离线播放' : status === 'busy' ? '正在缓存' :
    status === 'failed' ? '缓存失败，请检查网盘连接和缓存容量，点击重试' : '缓存此版本供离线播放'
  const Icon = status === 'ready' ? Check : status === 'busy' ? Loader2 : status === 'failed' ? AlertCircle : Download
  return <button type="button" title={title} aria-label={title} className="inline-flex items-center justify-center h-7 w-6 shrink-0 text-mint-text/90"
    onDoubleClick={e => e.stopPropagation()} onClick={async e => {
      e.stopPropagation()
      if (status === 'busy' || status === 'ready') return
      setStatus('busy')
      setStatus(await cloudAudio(track, 'full') ? 'ready' : 'failed')
    }}><Icon size={14} className={status === 'busy' ? 'animate-spin' : ''} /></button>
}

export function AudioFormatBadge({ track, cache = false, passive = false }: { track: Track, cache?: boolean, passive?: boolean }) {
  const versions = useTrackVersions(track.id)
  const format = audioFormat(track.path)
  if (!format) return null
  const choose = (version: Track) => {
    if (!versions) return
    useVersions.getState().select(versions[0].id, version.id)
    const player = usePlayerStore.getState()
    const index = player.queue.findIndex(t => versions.some(v => v.id === t.id))
    if (index < 0) void player.playTrack(version)
    else void player.playQueue(player.queue.map((t, i) => i === index ? version : t), index)
  }
  return <span className="inline-flex shrink-0 items-center gap-1 align-middle text-[10px] font-semibold">
    {versions && versions.length > 1 && !passive
      ? versions.map(v => {
        const label = audioFormat(v.path)
        return <button type="button" key={v.id} title={'播放 ' + label + (v.fileSize ? ' · ' + (v.fileSize / 1048576).toFixed(1) + ' MB' : '')}
          aria-pressed={label === format} onClick={e => { e.stopPropagation(); choose(v) }}
          onDoubleClick={e => e.stopPropagation()}
          className={'rounded-md border px-1.5 py-1.5 hover:text-white ' + (label === format ? 'text-mint-text border-mint/40 bg-mint/10' : 'text-white/65 border-white/15')}>{label}</button>
      }) : <span className="text-white/55 border border-white/15 rounded px-1">{format}</span>}
    {cache && track.sourceId && <CacheButton key={track.id} track={track} />}
  </span>
}
