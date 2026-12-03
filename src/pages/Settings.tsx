import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { SYNC_TABLES, clearSeedUpdate, db, getMeta, pendingSeedUpdates, resetDoc, saveDoc, tableOf, useDoc } from '../lib/db'
import { dayKeyOf, formatKDate, formatTime, mondayOf, toISO, todayISO } from '../lib/dates'
import { weekInfo } from '../lib/calc'
import { downloadBackup, importBackup } from '../lib/backup'
import { CSV_LABEL, exportCsv, type CsvKind } from '../lib/csv'
import { getThemePref, hapticOn, setHapticOn, setSoundOn, setThemePref, soundOn, type ThemePref } from '../lib/prefs'
import { beep, unlockAudio } from '../lib/sound'
import { currentUser, getSyncConfig, onSyncState, resetSyncMarks, setSyncConfig, signIn, signOut, signUp, syncNow, type SyncState } from '../lib/sync'
import type { DocId, SettingsDoc } from '../lib/types'
import { Badge, Button, Card, Chip, Collapse, Field, NumInput, Page, Row, SectionTitle, Segmented, TextInput, Toggle, confirmAsk, toast } from '../components/ui'
import { IconCloud, IconFile, IconPalette, IconSparkle, IconSpeaker, IconVibrate } from '../components/Icons'

export default function SettingsPage() {
  const s = useDoc<SettingsDoc>('settings')
  const wi = weekInfo(todayISO(), s.startDate, s.deloadEvery)
  const set = (p: Partial<SettingsDoc>) => saveDoc({ ...s, ...p })

  return (
    <Page title="설정" back>
      <SeedNotice />
      <Card>
        <SectionTitle right={<Badge tone="green">{wi.label}</Badge>}>프로그램</SectionTitle>
        <div className="space-y-3">
          <Field label="측정 주 시작일 (월요일)" hint={`이 주가 '측정 주', 다음 주부터 1주차예요. 지금: ${formatKDate(s.startDate, true)}`}>
            <TextInput
              type="date"
              value={s.startDate}
              onChange={(e) => {
                const v = e.target.value
                if (!v) return
                const mon = dayKeyOf(v) === 'mon' ? v : mondayOf(v)
                if (mon !== v) toast('그 주 월요일로 맞췄어요')
                void set({ startDate: mon })
              }}
            />
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="디로드 주기 (주)">
              <NumInput value={s.deloadEvery} onChange={(v) => v && v >= 2 && set({ deloadEvery: Math.round(v) })} />
            </Field>
            <Field label="체중 (kg)">
              <NumInput value={s.bodyweight} onChange={(v) => v && set({ bodyweight: v })} />
            </Field>
            <Field label="키 (cm)">
              <NumInput value={s.height} onChange={(v) => v && set({ height: v })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="체중 목표 증가 최소 (kg/주)">
              <NumInput value={s.weightGainMin} onChange={(v) => v != null && set({ weightGainMin: v })} />
            </Field>
            <Field label="최대 (kg/주)">
              <NumInput value={s.weightGainMax} onChange={(v) => v != null && set({ weightGainMax: v })} />
            </Field>
          </div>
          <p className="text-xs text-slate-400">체중은 중량 풀업·딥스의 추정 1RM 계산에도 쓰여요. '디로드 주기 6' = 5주 훈련 + 1주 디로드.</p>
        </div>
      </Card>

      <DisplayCard />
      <InstallGuide />
      <SyncCard />
      <BackupCard />

      <Collapse title="기본값으로 되돌리기">
        <div className="space-y-2">
          {(
            [
              ['routine', '운동 루틴'],
              ['skills', '맨몸 기술 단계'],
              ['measure', '측정 항목'],
              ['nutrition', '식단·영양제'],
            ] as [DocId, string][]
          ).map(([id, label]) => (
            <Button
              key={id}
              variant="soft"
              className="w-full justify-between"
              onClick={async () => {
                if (!confirmAsk(`${label}을(를) 처음 기본값으로 되돌릴까요? 기록은 지워지지 않아요.`)) return
                await resetDoc(id)
                toast(`${label} 기본값 복원`)
              }}
            >
              <span>{label}</span>
              <span className="text-xs text-slate-400">복원</span>
            </Button>
          ))}
        </div>
      </Collapse>

      <Collapse title="모든 기록 지우기">
        <p className="mb-3 text-sm text-slate-500">운동·측정·체중·러닝·기술 기록을 이 폰에서 모두 지워요. 동기화를 켜 둔 경우 서버에서도 지워져요. 먼저 백업하세요.</p>
        <Button
          variant="danger"
          className="w-full"
          onClick={async () => {
            const typed = window.prompt("정말 지우려면 '삭제'라고 입력하세요")
            if (typed !== '삭제') return
            const stamp = Date.now()
            for (const name of SYNC_TABLES) {
              if (name === 'docs') continue
              const t = tableOf(name)
              const rows = await t.toArray()
              await t.bulkPut(rows.map((r, i) => ({ ...r, deleted: true, updatedAt: stamp + i })))
            }
            toast('기록을 지웠어요')
            void syncNow()
          }}
        >
          모든 기록 지우기
        </Button>
      </Collapse>

      <p className="pt-2 text-center text-xs text-slate-400">하이브리드 루틴 · 기록은 이 폰에 저장돼요 · 버전 {toISO(new Date(__BUILD_TIME__))} {formatTime(new Date(__BUILD_TIME__).getTime())}</p>
    </Page>
  )
}

const DOC_LABEL: Record<Exclude<DocId, 'settings'>, string> = {
  routine: '운동 루틴',
  skills: '맨몸 기술 단계',
  measure: '측정 항목',
  nutrition: '식단·영양제',
}

/** 기본 루틴이 새로 나왔는데 내가 고친 문서라 자동으로 못 바꾼 경우 */
function SeedNotice() {
  const ids = useLiveQuery(() => pendingSeedUpdates(), []) ?? []
  const list = ids.filter((id): id is Exclude<DocId, 'settings'> => id !== 'settings')
  if (!list.length) return null
  return (
    <Card tone="sky">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-white">
          <IconSparkle size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">새 기본값이 나왔어요</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">직접 고친 적이 있어서 자동으로 바꾸지 않았어요. 새 기본값을 쓰면 내가 고친 내용은 사라져요 (기록은 그대로).</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {list.map((id) => (
          <li key={id} className="flex items-center gap-2 rounded-2xl bg-white/70 px-3 py-2 dark:bg-white/5">
            <span className="flex-1 text-sm font-semibold">{DOC_LABEL[id]}</span>
            <Button size="sm" variant="ghost" onClick={() => void clearSeedUpdate(id)}>
              그대로 두기
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                if (!confirmAsk(`${DOC_LABEL[id]}을(를) 새 기본값으로 바꿀까요? 내가 고친 내용은 사라져요.`)) return
                await resetDoc(id)
                toast(`${DOC_LABEL[id]} 새 기본값 적용`)
              }}
            >
              적용
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function DisplayCard() {
  const [theme, setTheme] = useState<ThemePref>(getThemePref)
  const [sound, setSound] = useState(soundOn)
  const [hap, setHap] = useState(hapticOn)
  return (
    <Card>
      <SectionTitle>화면 · 소리</SectionTitle>
      <Row
        icon={<IconPalette size={18} />}
        title="테마"
        right={
          <div className="w-[196px]">
            <Segmented
              value={theme}
              onChange={(v) => {
                setTheme(v)
                setThemePref(v)
              }}
              options={[
                { value: 'system', label: '자동' },
                { value: 'light', label: '라이트' },
                { value: 'dark', label: '다크' },
              ]}
            />
          </div>
        }
      />
      <div className="divide-y divide-line border-t border-line">
        <Row
          icon={<IconSpeaker size={18} />}
          title="소리"
          sub="휴식·홀드·인터벌 타이머 알림음"
          right={
            <Toggle
              label="소리"
              checked={sound}
              onChange={(v) => {
                setSound(v)
                setSoundOn(v)
                if (v) {
                  unlockAudio()
                  beep(1)
                }
              }}
            />
          }
        />
        <Row
          icon={<IconVibrate size={18} />}
          title="진동"
          sub="체크할 때 · 타이머 끝날 때"
          right={
            <Toggle
              label="진동"
              checked={hap}
              onChange={(v) => {
                setHap(v)
                setHapticOn(v)
              }}
            />
          }
        />
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">아이폰은 무음 모드면 소리가 안 나요. 진동은 iOS 18 이상에서 짧은 탭으로 울려요.</p>
    </Card>
  )
}

function InstallGuide() {
  const standalone = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone)
  return (
    <Collapse title={standalone ? '✅ 홈 화면 앱으로 실행 중' : '📲 아이폰 홈 화면에 설치하기'} defaultOpen={!standalone}>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>사파리에서 이 페이지를 열어요 (크롬·카톡 브라우저는 안 돼요)</li>
        <li>아래 가운데 공유 버튼(네모에 화살표)을 눌러요</li>
        <li>'홈 화면에 추가'를 누르고 '추가'</li>
        <li>홈 화면의 '루틴' 아이콘으로 실행하면 앱처럼 전체 화면 · 오프라인으로 동작해요</li>
      </ol>
      <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        사파리 탭에서 쓰면 오래 안 열었을 때 기록이 지워질 수 있어요. 꼭 홈 화면 앱으로 쓰고, 가끔 백업하거나 동기화를 켜 두세요.
      </p>
    </Collapse>
  )
}

function SyncCard() {
  const cfg = getSyncConfig()
  const [url, setUrl] = useState(cfg?.url ?? '')
  const [key, setKey] = useState(cfg?.key ?? '')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [user, setUser] = useState<string | null>(null)
  const [state, setState] = useState<SyncState>({ status: 'off' })
  const [busy, setBusy] = useState(false)

  useEffect(() => onSyncState(setState), [])
  useEffect(() => {
    void currentUser().then((u) => setUser(u?.email ?? null))
  }, [state.status])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const statusText: Record<SyncState['status'], string> = {
    off: '꺼짐',
    'signed-out': '로그인 필요',
    syncing: '동기화 중…',
    ok: '동기화됨',
    error: '오류',
  }

  return (
    <Collapse
      title={
        <span className="flex items-center gap-2">
          <IconCloud size={18} /> 클라우드 동기화 (Supabase)
        </span>
      }
      right={<Badge tone={state.status === 'ok' ? 'green' : state.status === 'error' ? 'rose' : 'slate'}>{statusText[state.status]}</Badge>}
    >
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-slate-500">
          켜 두면 기록이 서버에도 저장돼서 폰을 바꿔도 이어서 쓸 수 있어요. Supabase 무료 프로젝트를 만들고, 저장소의 <b>supabase/schema.sql</b>을 SQL Editor에서 한 번 실행한 뒤 아래에 URL과 publishable(anon) 키를 넣으세요.
        </p>
        <Field label="Project URL">
          <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoCapitalize="off" autoCorrect="off" />
        </Field>
        <Field label="Publishable (anon) key">
          <TextInput value={key} onChange={(e) => setKey(e.target.value)} placeholder="sb_publishable_… 또는 eyJ…" autoCapitalize="off" autoCorrect="off" />
        </Field>
        <div className="flex gap-2">
          <Button
            variant="soft"
            className="flex-1"
            onClick={() => {
              if (!url.trim() || !key.trim()) {
                setSyncConfig(null)
                toast('동기화 설정을 지웠어요')
                return
              }
              setSyncConfig({ url: url.trim(), key: key.trim() })
              toast('저장했어요. 이제 로그인하세요')
              void syncNow()
            }}
          >
            연결 정보 저장
          </Button>
        </div>

        {getSyncConfig() && (
          <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
            {user ? (
              <>
                <p className="text-sm">
                  로그인: <b>{user}</b>
                </p>
                {state.at && <p className="text-xs text-slate-500">마지막 동기화 {formatTime(state.at)} · {state.message}</p>}
                {state.status === 'error' && <p className="text-xs text-rose-500">{state.message}</p>}
                <div className="flex gap-2">
                  <Button className="flex-1" disabled={busy} onClick={() => run(async () => { await syncNow() })}>
                    지금 동기화
                  </Button>
                  <Button variant="soft" disabled={busy} onClick={() => run(async () => { await signOut(); setUser(null) })}>
                    로그아웃
                  </Button>
                </div>
                <button
                  type="button"
                  className="text-xs text-slate-400 underline"
                  onClick={() => run(async () => { await resetSyncMarks(); await syncNow(); toast('전체 다시 동기화') })}
                >
                  처음부터 전체 다시 동기화
                </button>
              </>
            ) : (
              <>
                <Field label="이메일">
                  <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="off" />
                </Field>
                <Field label="비밀번호 (6자 이상)">
                  <TextInput type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
                </Field>
                <div className="flex gap-2">
                  <Button className="flex-1" disabled={busy || !email || !pw} onClick={() => run(async () => { await signIn(email, pw); toast('로그인됐어요'); await syncNow() })}>
                    로그인
                  </Button>
                  <Button variant="soft" disabled={busy || !email || pw.length < 6} onClick={() => run(async () => { toast(await signUp(email, pw)); await syncNow() })}>
                    처음 가입
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </Collapse>
  )
}

function BackupCard() {
  const fileRef = useRef<HTMLInputElement>(null)
  const last = useLiveQuery(() => getMeta<number>('lastBackupAt', 0), [])
  const counts = useLiveQuery(async () => {
    const n = async (t: 'sessions' | 'runs' | 'skillLogs' | 'bodyLogs' | 'measures') => (await db[t].toArray()).filter((r) => !r.deleted).length
    return { sessions: await n('sessions'), runs: await n('runs'), skills: await n('skillLogs'), body: await n('bodyLogs'), measure: await n('measures') }
  }, [])
  const [busy, setBusy] = useState<CsvKind | null>(null)
  return (
    <Card>
      <SectionTitle right={<span className="text-[11px] text-slate-400">{last ? `마지막 백업 ${formatKDate(toISO(new Date(last)))}` : '아직 백업 안 함'}</span>}>백업</SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-slate-500">모든 기록과 루틴·식단을 파일 하나로 저장해요. 아이폰에선 공유 시트에서 '파일에 저장'을 고르세요. 가져오기는 기존 기록과 합쳐요 (같은 항목은 최신이 이김).</p>
      {counts && (
        <p className="mb-3 text-xs text-slate-400">
          운동 {counts.sessions} · 러닝 {counts.runs} · 기술 {counts.skills} · 몸 기록 {counts.body} · 측정 {counts.measure}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => downloadBackup()}>
          백업 파일 내보내기
        </Button>
        <Button variant="soft" className="flex-1" onClick={() => fileRef.current?.click()}>
          가져오기
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          if (!f) return
          try {
            const n = await importBackup(await f.text())
            toast(`${n}개 항목을 가져왔어요`)
          } catch (err) {
            toast(err instanceof Error ? err.message : '가져오기 실패')
          }
          e.target.value = ''
        }}
      />
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-2 flex items-center gap-1.5 text-sm font-bold">
          <IconFile size={16} className="text-slate-400" /> 엑셀(CSV)로 내보내기
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CSV_LABEL) as CsvKind[]).map((k) => (
            <Chip
              key={k}
              onClick={async () => {
                if (busy) return
                setBusy(k)
                try {
                  const n = await exportCsv(k)
                  if (n === 0) toast(`${CSV_LABEL[k]} 기록이 아직 없어요`)
                } catch (err) {
                  toast(err instanceof Error ? err.message : '내보내기 실패')
                } finally {
                  setBusy(null)
                }
              }}
            >
              {busy === k ? '만드는 중…' : CSV_LABEL[k]}
            </Chip>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">넘버스·엑셀·구글 시트에서 바로 열려요. 그래프를 직접 그리고 싶을 때.</p>
      </div>
    </Card>
  )
}
