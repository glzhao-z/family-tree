import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from 'playwright-core'

const require = createRequire(import.meta.url)
const electronPath = require('electron')
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const artifactsDir = join(projectRoot, 'artifacts')
await mkdir(artifactsDir, { recursive: true })

const dataDir = await mkdtemp(join(tmpdir(), 'zongpu-smoke-'))
const rendererErrors = []
let activeApp = null

function launchApp(dataDirectory = dataDir) {
  const env = { ...process.env, FAMILY_TREE_USER_DATA: dataDirectory }
  delete env.ELECTRON_RUN_AS_NODE
  return electron.launch({
    executablePath: electronPath,
    args: [projectRoot],
    cwd: projectRoot,
    env,
  })
}

async function prepareWindow(app) {
  const window = await app.firstWindow({ timeout: 30000 })
  window.on('pageerror', (error) => rendererErrors.push(`pageerror: ${error.message}`))
  window.on('console', (message) => {
    if (message.type() === 'error') rendererErrors.push(`console: ${message.text()}`)
  })
  await window.waitForLoadState('domcontentloaded')
  await window.waitForSelector('.gate-cover', { timeout: 20000 })
  return window
}

async function enterGateByKeyboard(window) {
  await window.keyboard.press('Enter')
  await window.waitForSelector('.person-node', { timeout: 20000 })
}

async function enterGateByDoor(window) {
  await window.getByTestId('gate-door-left').click()
  await window.waitForSelector('.person-node', { timeout: 20000 })
}

try {
  activeApp = await launchApp()
  let window = await prepareWindow(activeApp)

  assert.equal(await window.locator('.gate-plaque__name').innerText(), '陈氏宗谱')
  assert.equal(await window.getByTestId('topbar-home-tab').getAttribute('aria-current'), 'page')
  assert.equal(await window.getByTestId('add-member-button').count(), 0)
  await window.waitForTimeout(900)
  await window.screenshot({ path: join(artifactsDir, 'smoke-home.png') })
  console.log('[smoke] gate home loaded as the startup cover with the current family name')

  await enterGateByKeyboard(window)

  const title = await window.title()
  assert.match(title, /陈氏宗谱 · 宗谱/)
  assert.equal(await window.getByTestId('topbar-tree-tab').getAttribute('aria-current'), 'page')
  assert.equal(await window.getByTestId('add-member-button').count(), 1)
  assert.equal(await window.locator('.person-node').count(), 14)
  assert.equal(await window.locator('.person-node.is-selected').count(), 1)
  assert.equal(await window.locator('.profile__name').innerText(), '陈守仁')
  await window.waitForFunction(() => {
    const style = document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? ''
    const match = /scale\(([0-9.]+)\)/.exec(style)
    return Boolean(match) && Number(match[1]) !== 1
  })
  await window.waitForTimeout(500)
  await window.screenshot({ path: join(artifactsDir, 'smoke-tree.png') })
  console.log('[smoke] pushing the gate open by keyboard loaded the tree with 14 demo members')

  // 搜索聚焦（顶部栏全局搜索）
  const treeSearch = window.getByRole('combobox', { name: '搜索族谱成员' })
  await treeSearch.fill('知行')
  await treeSearch.press('Enter')
  await window.waitForFunction(
    () => document.querySelector('.profile__name')?.textContent === '陈知行',
  )
  await window.locator('.relation-chip', { hasText: '陈明哲' }).click()
  await window.waitForFunction(
    () => document.querySelector('.profile__name')?.textContent === '陈明哲',
  )
  console.log('[smoke] top-bar search focused the matching person and relation chips navigate')

  // 新增带父母的成员
  await window.getByTestId('add-member-button').click()
  await window.waitForSelector('dialog.modal--form[open]')
  await window.locator('#member-name').fill('陈知远')
  await window.locator('#member-father').selectOption('p-mingzhe')
  await window.locator('#member-mother').selectOption('p-jingyi')
  await window.getByTestId('save-member-button').click()
  await window.waitForSelector('dialog.modal--form', { state: 'detached' })
  await window.waitForFunction(() => document.querySelectorAll('.person-node').length === 15)
  await window.waitForFunction(
    () => document.querySelector('.profile__name')?.textContent === '陈知远',
  )
  await window.waitForTimeout(500)
  await window.screenshot({ path: join(artifactsDir, 'smoke-tree-added.png') })
  console.log('[smoke] added 陈知远 with parents and the tree updated to 15 members')

  await activeApp.close()
  activeApp = null

  // 重新打开：大门首页再次出现；用门扇进入并验证新增内容已持久化
  activeApp = await launchApp()
  window = await prepareWindow(activeApp)
  assert.equal(await window.locator('.gate-plaque__name').innerText(), '陈氏宗谱')
  await enterGateByDoor(window)
  await window.waitForFunction(() => document.querySelectorAll('.person-node').length === 15)
  console.log('[smoke] relaunched, opened the gate by clicking its door, and found 15 members')

  await window.getByTestId('topbar-members-tab').click()
  await window.waitForSelector('.members-card')
  assert.equal(await window.locator('[data-testid="member-row"]').count(), 15)
  assert.equal(await window.getByText('陈知远', { exact: true }).count(), 1)

  const membersSearch = window.getByRole('searchbox', { name: '筛选成员名录' })
  await membersSearch.fill('知远')
  await window.waitForFunction(
    () => document.querySelectorAll('[data-testid="member-row"]').length === 1,
  )
  await window.getByRole('button', { name: '清除筛选' }).click()
  await window.waitForFunction(
    () => document.querySelectorAll('[data-testid="member-row"]').length === 15,
  )
  await window.screenshot({ path: join(artifactsDir, 'smoke-members.png') })
  console.log('[smoke] reloaded, filtered the member list from the top bar, and cleared filters')

  await window.getByRole('button', { name: '在世系图中查看 陈知远' }).click()
  await window.waitForSelector('.tree-layout')
  await window.waitForFunction(
    () => document.querySelector('.profile__name')?.textContent === '陈知远',
  )
  await window.waitForFunction(() => {
    const style = document.querySelector('.react-flow__viewport')?.getAttribute('style') ?? ''
    const match = /scale\(([0-9.]+)\)/.exec(style)
    return Boolean(match) && Number(match[1]) >= 0.8
  })
  await window.waitForTimeout(400)
  await window.screenshot({ path: join(artifactsDir, 'smoke-tree-focus.png') })
  console.log('[smoke] opened the member in the tree and centered the viewport')

  await window.getByTestId('topbar-members-tab').click()
  await window.waitForSelector('.members-card')

  await window.getByRole('button', { name: '编辑 陈知远' }).click()
  await window.waitForSelector('dialog.modal--form[open]')
  await window.locator('#member-occupation').fill('建筑设计师')
  await window.getByTestId('save-member-button').click()
  await window.waitForSelector('dialog.modal--form', { state: 'detached' })
  await window.waitForFunction(() =>
    Array.from(document.querySelectorAll('.members-table tbody tr')).some(
      (row) => row.textContent?.includes('陈知远') && row.textContent?.includes('建筑设计师'),
    ),
  )
  console.log('[smoke] edited the new member')

  await window.getByRole('button', { name: '移出 陈知远' }).click()
  await window.waitForSelector('dialog.modal--confirm[open]')
  await window.getByTestId('confirm-delete-button').click()
  await window.waitForSelector('dialog.modal--confirm', { state: 'detached' })
  await window.waitForFunction(
    () => document.querySelectorAll('[data-testid="member-row"]').length === 14,
  )
  assert.equal(await window.getByText('陈知远', { exact: true }).count(), 0)
  console.log('[smoke] removed the new member and restored 14 members')

  // 首页可随时返回，也可用顶部导航直接进入工作区
  await window.getByTestId('topbar-home-tab').click()
  await window.waitForSelector('.gate-cover')
  assert.equal(await window.locator('.gate-plaque__name').innerText(), '陈氏宗谱')
  assert.equal(await window.getByTestId('add-member-button').count(), 0)
  await window.getByTestId('topbar-tree-tab').click()
  await window.waitForSelector('.person-node')
  assert.equal(await window.getByTestId('topbar-tree-tab').getAttribute('aria-current'), 'page')
  console.log('[smoke] returned to the gate home from the workspace and re-entered via top-bar nav')

  await activeApp.close()
  activeApp = null

  // 损坏的数据文件：应用应给出阻塞错误页，不显示大门，且不能覆盖原文件
  const corruptDir = await mkdtemp(join(tmpdir(), 'zongpu-corrupt-'))
  const corruptFileDirectory = join(corruptDir, 'data')
  await mkdir(corruptFileDirectory, { recursive: true })
  const corruptFile = join(corruptFileDirectory, 'family-tree.json')
  const brokenContent = '{ this is not valid json'
  await writeFile(corruptFile, brokenContent, 'utf8')
  activeApp = await launchApp(corruptDir)
  const corruptWindow = await activeApp.firstWindow({ timeout: 30000 })
  corruptWindow.on('pageerror', (error) => rendererErrors.push(`pageerror: ${error.message}`))
  corruptWindow.on('console', (message) => {
    if (message.type() === 'error') rendererErrors.push(`console: ${message.text()}`)
  })
  await corruptWindow.waitForSelector('.fatal-card', { timeout: 20000 })
  assert.match(
    await corruptWindow.locator('.fatal-card__title').innerText(),
    /无法打开本机族谱数据/,
  )
  assert.equal(await corruptWindow.locator('.gate-cover').count(), 0)
  assert.equal(await corruptWindow.locator('.person-node').count(), 0)
  assert.equal(await readFile(corruptFile, 'utf8'), brokenContent)
  await corruptWindow.screenshot({ path: join(artifactsDir, 'smoke-data-error.png') })
  await activeApp.close()
  activeApp = null
  await rm(corruptDir, { recursive: true, force: true })
  console.log('[smoke] corrupt data shows a blocking error screen without overwriting the file')

  assert.deepEqual(rendererErrors, [], `Unexpected renderer errors:\n${rendererErrors.join('\n')}`)
  console.log(
    '[smoke] PASS — gate home, top-bar navigation, data persistence, and error handling verified',
  )
  await rm(dataDir, { recursive: true, force: true })
} catch (error) {
  if (activeApp) {
    try {
      const window = activeApp.windows()[0]
      if (window) await window.screenshot({ path: join(artifactsDir, 'smoke-failure.png') })
    } catch {
      // ignore screenshot failures
    }
    await activeApp.close().catch(() => undefined)
  }
  console.error(error)
  if (rendererErrors.length > 0) {
    console.error('Renderer errors:', rendererErrors)
  }
  console.error(`[smoke] data directory kept for inspection: ${dataDir}`)
  process.exitCode = 1
}
