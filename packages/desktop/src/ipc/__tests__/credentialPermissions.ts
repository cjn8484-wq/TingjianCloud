import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { expect } from 'vitest'

/** Windows 的 stat.mode 不反映 NTFS ACL，检查实际密文文件上的授权主体。 */
export function expectPrivateCredential(file: string) {
  if (process.platform !== 'win32') {
    expect(statSync(file).mode & 0o777).toBe(0o600)
    return
  }
  const result = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
    $acl = [IO.File]::GetAccessControl($env:TEST_CREDENTIAL_PATH)
    $user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $allowed = $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]) |
        Where-Object { $_.AccessControlType -eq 'Allow' } |
        ForEach-Object { $_.IdentityReference.Value }
    if (($allowed -contains $user) -and !($allowed | Where-Object { $_ -ne $user })) { 'private' }
  `], { windowsHide: true, encoding: 'utf8', env: { ...process.env, TEST_CREDENTIAL_PATH: file } })
  expect(result.trim()).toBe('private')
}
