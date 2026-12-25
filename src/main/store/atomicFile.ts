import { open, rename, rm } from 'node:fs/promises'

/**
 * 先写入同目录临时文件并 fsync，再原子替换目标文件。
 * 写入失败时会清理临时文件，保留旧文件不变。
 */
export async function writeFileAtomic(filePath: string, contents: string): Promise<void> {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2)}.tmp`
  let handle: Awaited<ReturnType<typeof open>> | undefined

  try {
    handle = await open(tempPath, 'w')
    await handle.writeFile(contents, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(tempPath, filePath)
  } catch (error) {
    if (handle) {
      await handle.close().catch(() => undefined)
    }
    await rm(tempPath, { force: true }).catch(() => undefined)
    throw error
  }
}
