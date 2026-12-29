/** 网盘名称是 OpenList 的挂载建议，协议仍为 WebDAV。 */
export const driveTypes = ['aliyun', 'baidu', 'quark', 'openlist', 'webdav'] as const
export type DriveType = (typeof driveTypes)[number]

export function driveEndpoint(input: string, type: DriveType): string | null {
  const raw = input.trim()
  if (!/^https?:\/\//i.test(raw) || /[?#\\]/.test(raw)) return null
  try {
    const url = new URL(raw)
    if (url.username || url.password) return null
    const path = url.pathname.replace(/\/+$/, '')
    if (type === 'webdav') return url.origin + path
    // 不把用户误贴的 /dav/目录 变成 /dav/目录/dav。
    if (/\/dav\//.test(path)) return null
    return url.origin + path + (path.endsWith('/dav') ? '' : '/dav')
  } catch {
    return null
  }
}

export function validMusicRoot(input: string, type: DriveType): boolean {
  const parts = input.trim().split('/').filter(Boolean)
  // 网关根目录可能包含其它网盘，要求用户指定要扫描的挂载点。
  return (type === 'webdav' || parts.length > 0) &&
    !input.includes('\\') && !parts.some((part) => part === '.' || part === '..')
}
