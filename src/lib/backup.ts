import { SYNC_TABLES, setMeta, tableOf, type SyncTable } from './db'
import type { Syncable } from './types'

export interface BackupFile {
  app: 'hybrid-training'
  version: 1
  exportedAt: string
  tables: Partial<Record<SyncTable, Syncable[]>>
}

export async function buildBackup(): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {}
  for (const name of SYNC_TABLES) tables[name] = await tableOf(name).toArray()
  return { app: 'hybrid-training', version: 1, exportedAt: new Date().toISOString(), tables }
}

export async function downloadBackup(): Promise<void> {
  const data = await buildBackup()
  await setMeta('lastBackupAt', Date.now())
  const date = data.exportedAt.slice(0, 10)
  await shareFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), `루틴-백업-${date}.json`)
}

/** 아이폰은 공유 시트(파일 앱·에어드롭), 안 되면 다운로드 */
export async function shareFile(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: blob.type })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name })
      return
    } catch (e) {
      // 사용자가 닫은 경우는 그대로 끝
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** 병합 가져오기: 같은 id면 더 최근(updatedAt)이 이김 */
export async function importBackup(text: string): Promise<number> {
  const data = JSON.parse(text) as BackupFile
  if (data.app !== 'hybrid-training' || !data.tables) throw new Error('이 앱의 백업 파일이 아니에요')
  let n = 0
  for (const name of SYNC_TABLES) {
    const rows = data.tables[name] ?? []
    const t = tableOf(name)
    for (const r of rows) {
      const cur = await t.get(r.id)
      if (!cur || cur.updatedAt < r.updatedAt) {
        await t.put(r)
        n++
      }
    }
  }
  return n
}
