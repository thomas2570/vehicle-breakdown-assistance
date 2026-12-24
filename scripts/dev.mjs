import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import net from 'node:net'

const rootDir = process.cwd()
const backendDir = path.join(rootDir, 'backend')
const venvPythonWin = path.join(backendDir, '.venv', 'Scripts', 'python.exe')
const venvPythonPosix = path.join(backendDir, '.venv', 'bin', 'python')
const pythonBin = fs.existsSync(venvPythonWin)
  ? venvPythonWin
  : fs.existsSync(venvPythonPosix)
    ? venvPythonPosix
    : 'python'

const children = []

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(500)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, host)
  })
}

async function start() {
  const backendAlreadyRunning = await isPortOpen(8000)

  if (!backendAlreadyRunning) {
    console.log('[dev] Starting FastAPI backend on http://127.0.0.1:8000 ...')
    const backend = spawn(pythonBin, ['run.py'], {
      cwd: backendDir,
      stdio: 'inherit',
    })
    children.push(backend)
    backend.on('exit', (code) => {
      if (code && code !== 0) {
        console.error(`[dev] FastAPI backend exited with code ${code}`)
      }
    })
  } else {
    console.log('[dev] FastAPI backend already running on http://127.0.0.1:8000')
  }

  console.log('[dev] Starting Next.js frontend on http://localhost:3000 ...')
  const nextBin = path.join(rootDir, 'node_modules', 'next', 'dist', 'bin', 'next')
  const frontend = spawn(process.execPath, [nextBin, 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
  })
  children.push(frontend)

  frontend.on('exit', (code) => {
    shutdown(code ?? 0)
  })
}

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) {
      child.kill()
    }
  }
  process.exit(code)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

start()
