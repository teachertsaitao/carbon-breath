// 咳嗽頁籤（檔名沿用 LongCough.tsx）。由上往下：
// 1. 長咳嗽：一晚一頁（晚上 22:00 到隔天晚上 22:00），六個時段各一列，咳一次就按一下＋，按錯了按－，
//    有次數的時段可以勾「有因為進食」。
// 2. 今天整天大約咳幾次：跟每日紀錄裡的咳嗽是同一個欄位。
// 3. 趨勢：長咳嗽、咳嗽的圖表（7／14／30 天）。
// 4. 前幾晚的長咳嗽：點一晚可以補記或修改。

import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { CoughChart } from '../components/charts/CoughChart'
import { LongCoughChart } from '../components/charts/LongCoughChart'
import { Page } from '../components/Layout'
import { Button, CheckRow, ChipGroup, ChoiceGroup, Notice } from '../components/ui'
import { coughComparison } from '../lib/alerts'
import { addDays, isDateKey, toDateKey } from '../lib/dates'
import { changeNightCough, confirmNoLongCough, saveDailyLog, useDailyLogs, useNightCoughs } from '../lib/db'
import { usePref, vibrate } from '../lib/device'
import { useNow } from '../lib/hooks'
import { COUGH_CONTEXT_LABEL, COUGH_CONTEXTS, COUGH_LABEL, COUGH_LEVELS, TREND_RANGES } from '../lib/labels'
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

export function CoughScreen({ night: nightParam }: { night: string | null }) {
  const now = useNow()
  const nights = useNightCoughs()
  const logs = useDailyLogs()
  const [range, setRange] = usePref('trendRange', '7')
  const current = currentNight(now)
  const night = nightParam && isDateKey(nightParam) && nightParam <= current ? nightParam : current
  const isCurrent = night === current
  const nowPeriod = periodAt(now).period

  if (!nights || !logs) return <Page title="咳嗽">{null}</Page>

  const record = nights.find((n) => n.night === night)
  const total = record ? nightTotal(record) : 0
  const eating = record ? eatingPeriods(record) : []
  const go = (target: string) => navigate(target === current ? '/cough' : `/cough/${target}`, { replace: true })

  // 今天整天大約咳幾次：跟每日紀錄裡的是同一個欄位
  const today = toDateKey(now)
  const todayLog = logs.find((l) => l.date === today)
  const todayCough = todayLog?.cough ?? null
  const coughMore = coughComparison(logs, today).more
  const days = range === '14' ? 14 : range === '30' ? 30 : 7

  // 前幾晚：從前一晚往回算
  const byNight = new Map(nights.map((n) => [n.night, n]))
  const recent = Array.from({ length: RECENT_NIGHTS }, (_, i) => addDays(current, -(i + 1)))

  return (
    <Page
      title="咳嗽"
      aside={
        <button
          type="button"
          onClick={() => navigate('/report/cough')}
          className="h-10 rounded-xl bg-surface-2 px-3.5 text-[15px] font-bold text-fg"
        >
          回診報告
        </button>
      }
    >
      <section>
        <h2 className="text-xl leading-snug font-bold">長咳嗽</h2>
        <p className="mt-1 text-[15px] leading-relaxed text-fg-2">咳一次就按一下＋，馬上存起來；按錯了按－。</p>

        {/* 換一晚 */}
        <div className="mt-4 flex items-center gap-2">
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
      </section>

      <section className="mt-9" data-testid="today-cough">
        <h2 className="text-xl leading-snug font-bold">今天整天大約咳幾次</h2>
        <p className="mt-1 mb-3 text-[15px] leading-relaxed text-fg-2">跟「每日紀錄」裡的咳嗽是同一個，填哪邊都可以。</p>
        <ChoiceGroup
          label="咳嗽次數"
          columns={2}
          clearable
          options={COUGH_LEVELS.map((v) => ({ value: v, label: COUGH_LABEL[v] }))}
          value={todayCough}
          onChange={(cough) =>
            void saveDailyLog(today, { cough, ...(cough === 'none' || cough === null ? { coughContexts: [] } : {}) })
          }
        />
        {todayCough != null && todayCough !== 'none' && (
          <div className="mt-4">
            <p className="mb-2 text-[15px] font-medium text-fg-2">常在什麼時候咳（可複選）</p>
            <ChipGroup
              label="咳嗽的情境"
              options={COUGH_CONTEXTS.map((v) => ({ value: v, label: COUGH_CONTEXT_LABEL[v] }))}
              values={todayLog?.coughContexts ?? []}
              onChange={(coughContexts) => void saveDailyLog(today, { coughContexts })}
            />
          </div>
        )}
        {coughMore && (
          <div className="mt-4">
            <Notice tone="warn">今天咳嗽比過去 7 天平均多，請同時留意睡眠呼吸次數。</Notice>
          </div>
        )}
      </section>

      <section className="mt-9">
        <h2 className="mb-3 text-xl leading-snug font-bold">趨勢</h2>
        <ChoiceGroup label="顯示期間" options={TREND_RANGES} value={String(days)} onChange={(v) => v && setRange(v)} />
        <div className="mt-4 flex flex-col gap-4">
          <LongCoughChart nights={nights} days={days} current={current} />
          <CoughChart logs={logs} days={days} today={today} />
        </div>
      </section>

      <section className="mt-9">
        <h2 className="text-xl leading-snug font-bold">前幾晚的長咳嗽</h2>
        <div className="mt-2 border-b border-line">
          {recent.map((n) => {
            const r = byNight.get(n)
            const t = r ? nightTotal(r) : null
            return (
              <button
                key={n}
                type="button"
                onClick={() => {
                  go(n)
                  window.scrollTo(0, 0)
                }}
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
        <p className="mt-3 text-sm leading-relaxed text-fg-2">點一晚可以補記或修改。每晚各時段的次數也會放進回診報告。</p>
      </section>
    </Page>
  )
}
