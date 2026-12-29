import { useMemo } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useLibraryStore } from '@/stores/libraryStore'
import { chooseVersion, groupVersions } from '@/lib/audioVersions'
import type { Track } from '@/types'

export const useVersions = create<{ choices: Record<string,string>, select: (key: string, id: string) => void }>()(
  persist(set => ({
    choices: {},
    select: (key, id) => set(s => ({ choices: { ...s.choices, [key]: id } })),
  }), { name: 'tingjian-format-choice' })
)

const memo = new WeakMap<Track[], ReturnType<typeof groupVersions>>()
function grouped(tracks: Track[]) {
  const cached = memo.get(tracks)
  if (cached) return cached
  const result = groupVersions(tracks)
  memo.set(tracks, result)
  return result
}

export function useTrackVersions(id: string) {
  return useLibraryStore(s => grouped(s.tracks).byId.get(id))
}

export function useDisplayTracks() {
  const tracks = useLibraryStore(s => s.tracks)
  const choices = useVersions(s => s.choices)
  return useMemo(() => {
    const { groups, copies } = grouped(tracks)
    return { ...copies, tracks: groups.map(list => chooseVersion(list, choices)) }
  }, [tracks, choices])
}
