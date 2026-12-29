import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'

function listening(): Promise<boolean> {
  return new Promise(resolve => {
    const socket = net.connect(19545, '127.0.0.1')
    const done = (ok: boolean) => { socket.destroy(); resolve(ok) }
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
    socket.setTimeout(500, () => done(false))
  })
}

// 仅复用本机已初始化的独立配置。禁止自动启动监听局域网的旧实例。
export async function ensureGateway() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return
  const cwd = path.join(process.env.LOCALAPPDATA, 'TingjianCloud', 'BaiduGateway')
  const config = path.join(cwd, 'data', 'config.json')
  const exe = 'D:\\音乐播放器\\openlist\\openlist.exe'
  if (!fs.existsSync(config) || !fs.existsSync(exe) || await listening()) return
  const {scheme} = JSON.parse(fs.readFileSync(config, 'utf8').replace(/^\uFEFF/, ''))
  if (scheme?.address !== '127.0.0.1' || scheme.http_port !== 19545) return
  const child = spawn(exe, ['server'], {cwd, detached:true, windowsHide:true, stdio:'ignore'})
  let failed = false
  child.on('error', () => { failed = true })
  child.unref()
  for (let i = 0; i < 25 && !failed && child.exitCode === null; i++) {
    await new Promise(resolve => setTimeout(resolve, 200))
    if (await listening()) return
  }
  console.warn('[Cloud] OpenList unavailable')
}
