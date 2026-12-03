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
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
  const date = data.exportedAt.slice(0, 10)
  const name = `루틴-백업-${date}.json`
  const file = new File([blob], name, { type: 'application/json' })
  // 아이폰: 공유 시트로 파일 앱·에어드롭에 저장
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name })
      return
    } catch {
      /* 취소하면 다운로드로 */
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
