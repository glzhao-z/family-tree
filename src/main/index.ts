import { app, BrowserWindow, Menu, screen, type MenuItemConstructorOptions } from 'electron'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { registerIpcHandlers } from './ipc'
import { configureSessionSecurity, hardenWebContents } from './security'
import { FamilyStore } from './store/familyStore'

const devServerUrl = process.env.ELECTRON_RENDERER_URL?.trim() || undefined
const testDataDirectory = process.env.FAMILY_TREE_USER_DATA
const isTestMode = Boolean(testDataDirectory) && !app.isPackaged

app.setName('宗谱')
if (process.platform === 'win32') app.setAppUserModelId('com.glzhaoz.familytree')

// 开发环境与安装包使用同一个稳定的数据目录；测试时允许隔离到临时目录。
const userDataPath = isTestMode
  ? resolve(testDataDirectory as string)
  : join(app.getPath('appData'), 'Zongpu')
app.setPath('userData', userDataPath)

let mainWindow: BrowserWindow | null = null
let store: FamilyStore | null = null

const gotSingleInstanceLock = isTestMode ? true : app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && store) {
      createWindow()
    }
  })

  void app
    .whenReady()
    .then(async () => {
      configureSessionSecurity(devServerUrl)
      configureApplicationMenu()

      const familyStore = new FamilyStore(join(app.getPath('userData'), 'data'))
      await familyStore.init()
      store = familyStore
      registerIpcHandlers(familyStore, devServerUrl)
      createWindow()
    })
    .catch((error: unknown) => {
      console.error('[main] 启动失败', error)
      app.quit()
    })
}

function configureApplicationMenu(): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
    return
  }

  const template: MenuItemConstructorOptions[] = [
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ]
  if (!app.isPackaged) template.push({ role: 'viewMenu' })
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function resolveIconPath(): string | undefined {
  const fileName = process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  const baseDirectory = app.isPackaged ? process.resourcesPath : join(__dirname, '../../resources')
  const candidate = join(baseDirectory, fileName)
  return existsSync(candidate) ? candidate : undefined
}

function createWindow(): void {
  const isMac = process.platform === 'darwin'
  const icon = resolveIconPath()
  const workArea = screen.getPrimaryDisplay().workAreaSize
  const preferredWidth = 1480
  const preferredHeight = 930
  const minimumWidth = 1120
  const minimumHeight = 680
  const windowMargin = 24
  const width = Math.max(
    Math.min(minimumWidth, workArea.width),
    Math.min(preferredWidth, workArea.width - windowMargin),
  )
  const height = Math.max(
    Math.min(minimumHeight, workArea.height),
    Math.min(preferredHeight, workArea.height - windowMargin),
  )

  const window = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(minimumWidth, width),
    minHeight: Math.min(minimumHeight, height),
    center: true,
    show: false,
    backgroundColor: '#f3ecdf',
    title: '宗谱',
    ...(icon ? { icon } : {}),
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 18, y: 22 } }
      : {
          titleBarOverlay: {
            color: '#12211c',
            symbolColor: '#f1e6d4',
            height: 58,
          },
        }),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
      spellcheck: false,
    },
  })

  mainWindow = window

  window.once('ready-to-show', () => window.show())
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  hardenWebContents(window.webContents)

  window.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[main] 页面加载失败 (${code}) ${description} ${url}`)
  })

  if (!app.isPackaged) {
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') {
        window.webContents.toggleDevTools()
        event.preventDefault()
      }
    })
  }

  if (devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
