// 長咳嗽趨勢圖：每晚一根柱子，高度是那一晚的長咳嗽總次數。
// 有記錄但整晚 0 次的畫一個小點，跟「那一晚沒有紀錄」區分開來。
// 點一下某一晚，上方會列出各時段的次數。

import { useMemo, useState } from 'react'
import { addDays, dateRange, formatDateShort } from '../../lib/dates'
import { useMeasuredWidth } from '../../lib/hooks'
import { COUGH_PERIODS, eatingPeriods, nightShort, nightTotal, PERIOD_LABEL } from '../../lib/longCough'
import type { NightCough } from '../../lib/types'
import { ChartCard, Readout, ReadoutValue, TABLE_CLASS, TD_CLASS, TH_CLASS } from './ChartCard'

interface Props {
  nights: NightCough[]
  /** 顯示幾晚 */
  days: number
  /** 現在這一晚（晚上 22:00 那天的日期） */
  current: string
}

const H = 176
const M = { top: 12, right: 12, bottom: 26, left: 34 }

/** 上方圓角、底部貼齊基線的柱子 */
function columnPath(cx: number, w: number, top: number, bottom: number): string {
  const r = Math.min(4, w / 2, (bottom - top) / 2)
  const l = cx - w / 2
  const rt = cx + w / 2
  return `M${l},${bottom}V${top + r}Q${l},${top} ${l + r},${top}H${rt - r}Q${rt},${top} ${rt},${top + r}V${bottom}Z`
}

/** 這一晚各時段的次數，例如「晚上 2（食）、半夜 1」；都沒有就回傳空字串 */
function breakdown(record: NightCough): string {
  return COUGH_PERIODS.filter((p) => record.periods[p].count > 0)
    .map((p) => `${PERIOD_LABEL[p]} ${record.periods[p].count}${record.periods[p].eating ? '（食）' : ''}`)
    .join('、')
}

export function LongCoughChart({ nights, days, current }: Props) {
  const [ref, width] = useMeasuredWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<string | null>(null)

  const points = useMemo(() => {
    const byNight = new Map(nights.map((n) => [n.night, n]))
    return dateRange(addDays(current, -(days - 1)), current).map((night, i) => ({
      i,
      night,
      record: byNight.get(night) ?? null,
    }))
  }, [nights, days, current])

  const withData = points.filter((p) => p.record)
  const subtitle = '每晚從 22:00 算到隔天 22:00'
  if (withData.length === 0) {
    return <ChartCard title="長咳嗽" subtitle={subtitle} chart={null} table={null} empty={`最近 ${days} 晚還沒有長咳嗽的紀錄。`} />
  }

  const active = points.find((p) => p.night === picked) ?? withData[withData.length - 1]
  const maxTotal = Math.max(...withData.map((p) => nightTotal(p.record!)))
  const yMax = Math.max(4, Math.ceil(maxTotal / 2) * 2)
  const tickStep = yMax <= 6 ? 2 : yMax <= 12 ? 4 : Math.ceil(yMax / 3 / 5) * 5
  const ticks: number[] = []
  for (let v = 0; v <= yMax; v += tickStep) ticks.push(v)

  const plotW = Math.max(width - M.left - M.right, 60)
  const plotH = H - M.top - M.bottom
  const band = plotW / days
  const barW = Math.max(3, Math.min(24, band - 2))
  const baseY = M.top + plotH
  const x = (i: number) => M.left + band * (i + 0.5)
  const y = (v: number) => baseY - (v / yMax) * plotH

  const labelStep = days <= 7 ? 1 : days <= 14 ? 2 : 5
  const xLabels = points.filter((p) => (days - 1 - p.i) % labelStep === 0)

  const pickAt = (clientX: number, el: Element) => {
    const rect = el.getBoundingClientRect()
    const i = Math.floor((clientX - rect.left - M.left) / band)
    setPicked(points[Math.min(days - 1, Math.max(0, i))].night)
  }

  const chart = (
    <div ref={ref}>
      <Readout label={nightShort(active.night)}>
        {active.record ? (
          <>
            <ReadoutValue name="長咳嗽" value={`${nightTotal(active.record)} 次`} />
            {nightTotal(active.record) > 0 && <span>{breakdown(active.record)}</span>}
          </>
        ) : (
          <span>這一晚沒有紀錄</span>
        )}
      </Readout>

      <svg
        width={width}
        height={H}
        viewBox={`0 0 ${width} ${H}`}
        role="img"
        aria-label={`最近 ${days} 晚的長咳嗽次數圖，數字請看表格`}
        tabIndex={0}
        className="block touch-pan-y outline-none select-none focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-fg"
        onPointerDown={(e) => pickAt(e.clientX, e.currentTarget)}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons > 0) pickAt(e.clientX, e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          const next = active.i + (e.key === 'ArrowLeft' ? -1 : 1)
          setPicked(points[Math.min(days - 1, Math.max(0, next))].night)
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={width - M.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={M.left - 8} y={y(v)} dy="0.35em" textAnchor="end" fontSize={12} fill="var(--fg-3)" className="tabular-nums">
              {v}
            </text>
          </g>
        ))}

        {/* 目前選到的那一晚：柱子後面墊一塊淡底 */}
        <rect x={x(active.i) - band / 2} y={M.top} width={band} height={plotH} fill="var(--surface-2)" opacity={0.7} />

        {xLabels.map((p) => (
          <text key={p.night} x={x(p.i)} y={H - 7} textAnchor="middle" fontSize={12} fill="var(--fg-3)" className="tabular-nums">
            {formatDateShort(p.night)}
          </text>
        ))}

        {withData.map((p) => {
          const total = nightTotal(p.record!)
          return total === 0 ? (
            <circle key={p.night} data-night={p.night} cx={x(p.i)} cy={baseY} r={3} fill="var(--fg-3)" />
          ) : (
            <path key={p.night} data-night={p.night} d={columnPath(x(p.i), barW, y(total), baseY)} fill="var(--fg)" />
          )
        })}
      </svg>
    </div>
  )

  const table = (
    <table className={TABLE_CLASS}>
      <thead>
        <tr>
          <th className={TH_CLASS}>哪一晚</th>
          <th className={TH_CLASS}>次數</th>
          <th className={TH_CLASS}>各時段</th>
        </tr>
      </thead>
      <tbody>
        {[...withData].reverse().map((p) => {
          const total = nightTotal(p.record!)
          return (
            <tr key={p.night}>
              <td className={`${TD_CLASS} whitespace-nowrap`}>{nightShort(p.night)}</td>
              <td className={`${TD_CLASS} font-bold`}>{total}</td>
              <td className={TD_CLASS}>{total > 0 ? breakdown(p.record!) : '整晚沒有長咳嗽'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )

  const eatingNights = withData.filter((p) => eatingPeriods(p.record!).length > 0).length
  return (
    <ChartCard
      title="長咳嗽"
      subtitle={eatingNights > 0 ? `${subtitle}；「食」＝有因為進食` : subtitle}
      chart={chart}
      table={table}
    />
  )
}
