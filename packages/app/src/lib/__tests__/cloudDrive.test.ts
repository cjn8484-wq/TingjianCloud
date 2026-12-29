import { describe, expect, it } from 'vitest'
import { driveEndpoint, validMusicRoot } from '../cloudDrive'

describe('cloud drive settings', () => {
  it('keeps reverse proxy prefixes and adds /dav exactly once', () => {
    expect(driveEndpoint(' http://127.0.0.1:5244/ ', 'aliyun')).toBe('http://127.0.0.1:5244/dav')
    expect(driveEndpoint('https://nas.example/list/dav/', 'baidu')).toBe('https://nas.example/list/dav')
    expect(driveEndpoint('https://nas.example/list', 'openlist')).toBe('https://nas.example/list/dav')
    expect(driveEndpoint('https://nas.example/remote.php/files/a/', 'webdav')).toBe('https://nas.example/remote.php/files/a')
  })
  it.each(['file:///C:/', 'https://', 'http://a:b@nas', 'https://nas/?token=x', 'https://nas/#x', 'https://nas/dav/music'])('rejects %s', input => {
    expect(driveEndpoint(input, 'openlist')).toBeNull()
  })
  it('limits OpenList scans to a mount and allows standard WebDAV roots', () => {
    expect(validMusicRoot('/阿里音乐/专辑 A', 'aliyun')).toBe(true)
    expect(validMusicRoot('/百度音乐/../', 'baidu')).toBe(false)
    expect(validMusicRoot('/', 'openlist')).toBe(false)
    expect(validMusicRoot('', 'webdav')).toBe(true)
  })
})
