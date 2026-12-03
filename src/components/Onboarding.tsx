import { useEffect, useState } from 'react'
import { getMeta, saveDoc, setMeta, useDoc } from '../lib/db'
import { addDays, dayKeyOf, formatKDate, mondayOf, todayISO } from '../lib/dates'
import type { SettingsDoc } from '../lib/types'
import { Button, Chip, Field, NumInput, Sheet } from './ui'

/** 처음 실행할 때 한 번: 시작일·체중 정하고 설치 안내 */
export function Onboarding() {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const settings = useDoc<SettingsDoc>('settings')
  const [start, setStart] = useState<string>(settings.startDate)
  const [bw, setBw] = useState<number | undefined>(settings.bodyweight)

  useEffect(() => {
    void getMeta<boolean>('onboarded', false).then((v) => setOpen(!v))
  }, [])
  useEffect(() => {
    setStart(settings.startDate)
    setBw(settings.bodyweight)
  }, [settings.startDate, settings.bodyweight])

  const today = todayISO()
  const thisMon = mondayOf(today)
  const options = [
    { label: dayKeyOf(today) === 'mon' ? '오늘부터' : '이번 주부터', value: thisMon },
    { label: '다음 주부터', value: addDays(thisMon, 7) },
    { label: '2주 뒤부터', value: addDays(thisMon, 14) },
  ]
  const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone)

  async function done() {
    await saveDoc({ ...settings, startDate: start, bodyweight: bw ?? settings.bodyweight })
    await setMeta('onboarded', true)
    setOpen(false)
  }

  if (!open) return null
  const steps = [
    {
      title: '하이브리드 루틴에 오신 걸 환영해요 👋',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <p>맨몸 기술, 근비대 운동, 자세 교정, 식단·영양제를 한 곳에서 보고 기록하는 앱이에요.</p>
          <ul className="space-y-2">
            <li>📅 <b>오늘</b> — 오늘 할 운동과 식단·영양제를 체크</li>
            <li>📝 <b>기록 시작</b> — 세트마다 무게·횟수·RPE, 지난번 기록과 휴식 타이머</li>
            <li>🤸 <b>기술</b> — 프론트레버·핸드스탠드 등 단계별 성장 그래프</li>
            <li>📏 <b>측정</b> — 측정 주 기준값, 체중 추세, 추정 1RM, 러닝 상한</li>
            <li>✏️ 루틴·식단·영양제는 언제든 앱에서 바로 수정</li>
          </ul>
        </div>
      ),
    },
    {
      title: '언제 시작할까요?',
      body: (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">첫 주는 <b>측정 주</b>예요. 기준값을 재고, 그다음 주부터 1주차 루틴이 시작돼요.</p>
          <Field label="측정 주 시작 (월요일)">
            <div className="flex flex-wrap gap-1.5">
              {options.map((o) => (
                <Chip key={o.value} active={start === o.value} onClick={() => setStart(o.value)}>
                  {o.label}
                </Chip>
              ))}
            </div>
          </Field>
          <p className="rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">측정 주: {formatKDate(start, true)} 시작</p>
          <Field label="지금 체중 (kg)" hint="중량 풀업·딥스의 추정 1RM 계산에 써요">
            <NumInput value={bw} onChange={setBw} />
          </Field>
        </div>
      ),
    },
    {
      title: standalone ? '준비 완료! 💪' : '홈 화면에 추가하세요 📲',
      body: standalone ? (
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">홈 화면 앱으로 실행 중이에요. 기록은 이 폰에 저장되고, 설정에서 백업하거나 클라우드 동기화를 켤 수 있어요.</p>
      ) : (
        <div className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>사파리 아래 가운데 <b>공유 버튼</b>(네모에 화살표)</li>
            <li><b>홈 화면에 추가</b> → <b>추가</b></li>
            <li>홈 화면의 <b>루틴</b> 아이콘으로 실행</li>
          </ol>
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">사파리 탭에서 쓰면 오래 안 열었을 때 기록이 지워질 수 있어요. 꼭 홈 화면 앱으로 쓰세요.</p>
        </div>
      ),
    },
  ]
  const cur = steps[step]
  return (
    <Sheet
      open
      onClose={done}
      title={cur.title}
      footer={
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-1.5">
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 w-6 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
            ))}
          </div>
          {step > 0 && (
            <Button variant="soft" onClick={() => setStep(step - 1)}>
              이전
            </Button>
          )}
          {step < steps.length - 1 ? <Button onClick={() => setStep(step + 1)}>다음</Button> : <Button onClick={done}>시작하기</Button>}
        </div>
      }
    >
      {cur.body}
    </Sheet>
  )
}
