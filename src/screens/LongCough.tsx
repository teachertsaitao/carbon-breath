// 長咳嗽：一晚一頁（晚上 22:00 到隔天晚上 22:00）。
// 晚上、半夜、清晨、早晨、上午、其他時間各一列，咳一次就按一下＋，馬上存起來；按錯了按－。
// 有次數的時段可以勾「有因為進食」。

import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { Page } from '../components/Layout'
import { Button, CheckRow, Notice } from '../components/ui'
import { addDays, isDateKey } from '../lib/dates'
import { changeNightCough, confirmNoLongCough, useNightCoughs } from '../lib/db'
import { vibrate } from '../lib/device'
import { useNow } from '../lib/hooks'
import {
  COUGH_PERIODS,
  PERIOD_LABEL,
  PERIOD_RANGE,
  currentNight,
  eatingPeriods,
  emptyPeriods,
  nightShort,
  nightTitle,
  nightTotal,
  periodAt,
} from '../lib/longCough'
import { navigate } from '../lib/router'
import type { CoughPeriod, NightCough } from '../lib/types'

/** 「前幾晚」列出幾晚 */
const RECENT_NIGHTS = 7

function PeriodRow({
  night,
  period,
  record,
  isNow,
}: {
  night: string
  period: CoughPeriod
  record: NightCough | undefined
  isNow: boolean
}) {
  const { count, eating } = (record?.periods ?? emptyPeriods())[period]
  const label = PERIOD_LABEL[period]

  const change = (delta: number) => {
    vibrate(12)
    void changeNightCough(night, period, { delta })
  }

  return (
    <div
      data-period={period}
      className={`rounded-2xl border bg-surface p-3 min-[360px]:p-4 ${isNow ? 'border-fg' : 'border-transparent'}`}
    >
      {/* 很窄的手機（360px 以下）按鈕和間距小一點，時段名稱才不會被擠成直的 */}
      <div className="flex items-center gap-2 min-[360px]:gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[17px] leading-snug font-bold">
            {label}
            {isNow && <span className="rounded-full bg-fg px-2 py-0.5 text-xs font-bold text-bg">現在</span>}
          </p>
          <p className="mt-0.5 text-sm text-fg-2 tabular-nums">{PERIOD_RANGE[period]}</p>
        </div>
        <button
          type="button"
          aria-label={`${label}少一次`}
          disabled={count === 0}
          onClick={() => change(-1)}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-fg transition-transform active:scale-95 disabled:opacity-30 disabled:active:scale-100 min-[360px]:size-14"
        >
          <Minus size={24} strokeWidth={2.5} aria-hidden />
        </button>
        <span
          className="w-10 shrink-0 text-center text-[26px] leading-none font-bold tabular-nums min-[360px]:w-11 min-[360px]:text-[30px]"
          aria-label={`${label} ${count} 次`}
          data-testid={`count-${period}`}
        >
          {count}
        </span>
        <button
          type="button"
          aria-label={`${label}多一次`}
          onClick={() => change(1)}
          className={`flex size-12 shrink-0 items-center justify-center rounded-2xl transition-transform active:scale-95 min-[360px]:size-14 ${
            isNow ? 'bg-primary text-on-primary' : 'bg-surface-2 text-fg'
          }`}
        >
          <Plus size={26} strokeWidth={2.75} aria-hidden />
        </button>
      </div>
      {count > 0 && (
        <div className="mt-3">
          <CheckRow
            label="其中有因為進食（吃東西、喝水）"
            checked={eating}
            onChange={(checked) => void changeNightCough(night, period, { eating: checked })}
          />
        </div>
      )}
    </div>
  )
}

export function LongCoughScreen({ night: nightParam }: { night: string | null }) {
  const now = useNow()
  const nights = useNightCoughs()
  const current = currentNight(now)
  const night = nightParam && isDateKey(nightParam) && nightParam <= current ? nightParam : current
  const isCurrent = night === current
  const nowPeriod = periodAt(now).period

  if (!nights) return <Page title="長咳嗽">{null}</Page>

  const record = nights.find((n) => n.night === night)
  const total = record ? nightTotal(record) : 0
  const eating = record ? eatingPeriods(record) : []
  const go = (target: string) => navigate(target === current ? '/cough' : `/cough/${target}`, { replace: true })

  // 前幾晚：從前一晚往回算
  const byNight = new Map(nights.map((n) => [n.night, n]))
  const recent = Array.from({ length: RECENT_NIGHTS }, (_, i) => addDays(current, -(i + 1)))

  return (
    <main
      className="mx-auto w-full max-w-[480px] px-5"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 10px)',
        paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)',
      }}
    >
      <button
        type="button"
        onClick={() => navigate('/')}
        className="-ml-2 flex h-11 items-center gap-0.5 pr-3 text-[15px] font-medium text-fg-2"
      >
        <ChevronLeft size={20} aria-hidden />
        首頁
      </button>
      <h1 className="text-[28px] leading-tight font-bold">長咳嗽</h1>
      <p className="mt-1 text-[15px] leading-relaxed text-fg-2">咳一次就按一下＋，馬上存起來；按錯了按－。</p>

      {/* 換一晚 */}
      <div className="mt-5 flex items-center gap-2">
        <button
          type="button"
          aria-label="前一晚"
          onClick={() => go(addDays(night, -1))}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-fg"
        >
          <ChevronLeft size={24} aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-[17px] leading-snug font-bold" data-testid="night-title">
            {nightTitle(night)}
          </p>
          <p className="mt-0.5 text-sm text-fg-2">
            {isCurrent ? '現在這一晚（晚上 10 點換下一晚）' : '晚上 10 點起算的 24 小時'}
          </p>
        </div>
        <button
          type="button"
          aria-label="後一晚"
          disabled={isCurrent}
          onClick={() => go(addDays(night, 1))}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-fg disabled:opacity-30"
        >
          <ChevronRight size={24} aria-hidden />
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2.5">
        {COUGH_PERIODS.map((period) => (
          <PeriodRow
            key={`${night}-${period}`}
            night={night}
            period={period}
            record={record}
            isNow={isCurrent && period === nowPeriod}
          />
        ))}
      </div>

      <div className="mt-4" role="status" data-testid="night-summary">
        {!record ? (
          <Notice>
            <p>這一晚還沒有紀錄。咳一次就按一下＋；整晚都沒有長咳嗽的話，按下面的按鈕記下來，回診報告才分得出「沒有咳」和「沒有記」。</p>
          </Notice>
        ) : total === 0 ? (
          <Notice tone="ok">
            <p className="font-medium">已記錄：這一晚沒有長咳嗽。</p>
          </Notice>
        ) : (
          <Notice>
            <p className="font-bold">這一晚共 {total} 次</p>
            {eating.length > 0 && (
              <p className="mt-0.5">有因為進食：{eating.map((p) => PERIOD_LABEL[p]).join('、')}</p>
            )}
          </Notice>
        )}
      </div>
      {!record && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => void confirmNoLongCough(night)}>
          這一晚沒有長咳嗽
        </Button>
      )}

      <section className="mt-7">
        <h2 className="text-[17px] font-bold">前幾晚</h2>
        <div className="mt-2 border-b border-line">
          {recent.map((n) => {
            const r = byNight.get(n)
            const t = r ? nightTotal(r) : null
            return (
              <button
                key={n}
                type="button"
                onClick={() => go(n)}
                aria-current={n === night ? 'true' : undefined}
                className={`flex min-h-14 w-full items-center gap-3 border-t border-line py-2 text-left ${
                  n === night ? 'font-bold' : ''
                }`}
              >
                <span className="min-w-0 flex-1 text-base">{nightShort(n)}</span>
                <span className={`text-base tabular-nums ${t == null ? 'text-fg-3' : 'font-bold'}`}>
                  {t == null ? '沒有紀錄' : `${t} 次`}
                </span>
                <ChevronRight size={20} className="shrink-0 text-fg-3" aria-hidden />
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-fg-2">每晚各時段的次數會放進回診報告，趨勢頁也看得到。</p>
      </section>
    </main>
  )
}
