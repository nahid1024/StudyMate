import { app, BrowserWindow } from 'electron'
//import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import http from 'node:http'
import fs from 'node:fs'

//const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

let rendererServer: http.Server | null = null

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
}

function startRendererStaticServer(rootDir: string): Promise<{ url: string; server: http.Server }> {
  const server = http.createServer((req, res) => {
    try {
      const requestUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
      const decodedPath = decodeURIComponent(requestUrl.pathname)

      // Basic path traversal protection
      const relativePath = decodedPath.replace(/^\/+/, '')
      const safePath = path.normalize(relativePath).replace(/^\.\.(\/|\\)/, '')

      const candidate = safePath.length === 0 ? 'index.html' : safePath
      const filePath = path.join(rootDir, candidate)

      // SPA fallback: unknown routes -> index.html
      let finalPath = filePath
      if (!fs.existsSync(finalPath) || fs.statSync(finalPath).isDirectory()) {
        finalPath = path.join(rootDir, 'index.html')
      }

      res.statusCode = 200
      res.setHeader('Content-Type', MIME_BY_EXT[path.extname(finalPath).toLowerCase()] ?? 'application/octet-stream')
      res.setHeader('Cache-Control', 'no-store')
      fs.createReadStream(finalPath).pipe(res)
    } catch {
      res.statusCode = 500
      res.end('Internal Server Error')
    }
  })

  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new Error('Failed to bind local server'))
        return
      }

      resolve({
        url: `http://127.0.0.1:${address.port}`,
        server,
      })
    })
  })
}

async function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // In production, avoid `file://` origin because some embeds (e.g., YouTube) reject it.
    if (rendererServer) {
      rendererServer.close()
      rendererServer = null
    }

    const { url, server } = await startRendererStaticServer(RENDERER_DIST)
    rendererServer = server
    win.loadURL(url)
  }
}

app.on('before-quit', async () => {
  if (rendererServer) {
    rendererServer.close()
    rendererServer = null
  }
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(() => createWindow())
