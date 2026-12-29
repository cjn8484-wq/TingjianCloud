import { expect, it } from 'vitest'
import type { Track } from '@/types'
import { chooseVersion, groupVersions } from '../audioVersions'
import { nextForCache } from '@/services/cloudPlayback'

const mp3 = { id:'m', path:'a.mp3', title:'a', artist:'b', duration:259.2 } as Track
const wav = { ...mp3, id:'w', path:'webdav:1/a.WAV', duration:259.1, sourceId:'1', fileSize:45819290 }
it('groups two formats but counts only same-format copies as duplicates', () => {
  const r = groupVersions([mp3, wav, {...mp3, id:'c', sourceId:'2'}])
  expect(r.groups).toHaveLength(1)
  expect(r.copies.hidden).toBe(1)
  expect(chooseVersion(r.groups[0], {m:'w'})).toBe(wav)
  expect(chooseVersion(r.groups[0], {m:'removed'})).toBe(mp3)
})
it('handles old truncated WAV headers and excludes other performances', () => {
  expect(groupVersions([mp3,{...wav,duration:0.371}]).groups).toHaveLength(1)
  expect(groupVersions([mp3,{...wav,duration:300}]).groups).toHaveLength(2)
  expect(groupVersions([mp3,{...wav,artist:'other'}]).groups).toHaveLength(2)
})
it('only warms a predictable next song', () => {
  const state = { queue:[mp3,wav], currentIndex:0, repeatMode:'off', shuffleMode:'off' }
  expect(nextForCache(state)).toBe(wav)
  expect(nextForCache({...state,shuffleMode:'on'})).toBeUndefined()
  expect(nextForCache({...state,repeatMode:'one'})).toBeUndefined()
  expect(nextForCache({...state,currentIndex:1,repeatMode:'all'})).toBe(mp3)
})
