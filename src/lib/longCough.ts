// 長咳嗽：時段、「一晚」的算法、統計（純計算）。
//
// 一晚從晚上 22:00 開始，到隔天晚上 22:00 換下一晚：
//   晚上 22–02、半夜 02–04、清晨 04–07、早晨 07–09、上午 10–12，
//   其他時間（隔天 09–10、12–22）也算在同一晚。
// 所以半夜當下記、或是隔天早上補記前一晚，都是同一筆。

import { addDays, parseDateKey, toDateKey } from './dates'
import type { CoughPeriod, NightCough, PeriodCough } from './types'

export const COUGH_PERIODS: CoughPeriod[] = ['evening', 'midnight', 'dawn', 'morning', 'forenoon', 'other']

export const PERIOD_LABEL: Record<CoughPeriod, string> = {
  evening: '晚上',
  midnight: '半夜',
  dawn: '清晨',
  morning: '早晨',
  forenoon: '上午',
  other: '其他時間',
}

export const PERIOD_RANGE: Record<CoughPeriod, string> = {
  evening: '22:00–02:00',
  midnight: '02:00–04:00',
  dawn: '04:00–07:00',
  morning: '07:00–09:00',
  forenoon: '10:00–12:00',
  other: '09:00–10:00、12:00–22:00',
}

/** 報告表格欄位用的短寫法 */
export const PERIOD_RANGE_SHORT: Record<CoughPeriod, string> = {
  evening: '22–02',
  midnight: '02–04',
  dawn: '04–07',
  morning: '07–09',
  forenoon: '10–12',
  other: '09–10、12–22',
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

/** 某個時間點屬於哪一晚（那一晚開始的日期）、哪個時段 */
export function periodAt(d: Date): { night: string; period: CoughPeriod } {
  const h = d.getHours()
  const today = toDateKey(d)
  if (h >= 22) return { night: today, period: 'evening' }
  const night = addDays(today, -1)
  if (h < 2) return { night, period: 'evening' }
  if (h < 4) return { night, period: 'midnight' }
  if (h < 7) return { night, period: 'dawn' }
  if (h < 9) return { night, period: 'morning' }
  if (h >= 10 && h < 12) return { night, period: 'forenoon' }
  return { night, period: 'other' }
}

/** 現在是哪一晚 */
export function currentNight(now: Date = new Date()): string {
  return periodAt(now).night
}

/** 「12/1（一）晚上 → 12/2（二）」 */
export function nightTitle(night: string): string {
  const a = parseDateKey(night)
  const b = parseDateKey(addDays(night, 1))
  return `${a.getMonth() + 1}/${a.getDate()}（${WEEKDAYS[a.getDay()]}）晚上 → ${b.getMonth() + 1}/${b.getDate()}（${WEEKDAYS[b.getDay()]}）`
}

/** 報告裡每一晚的簡短寫法：「12/1（一）晚」 */
export function nightShort(night: string): string {
  const a = parseDateKey(night)
  return `${a.getMonth() + 1}/${a.getDate()}（${WEEKDAYS[a.getDay()]}）晚`
}

export function emptyPeriods(): Record<CoughPeriod, PeriodCough> {
  return {
    evening: { count: 0, eating: false },
    midnight: { count: 0, eating: false },
    dawn: { count: 0, eating: false },
    morning: { count: 0, eating: false },
    forenoon: { count: 0, eating: false },
    other: { count: 0, eating: false },
  }
}

/** 次數只能是 0 以上的整數；次數是 0 就不會有「因為進食」 */
export function normalizePeriod(p: PeriodCough): PeriodCough {
  const count = Math.max(0, Math.min(999, Math.round(Number.isFinite(p.count) ? p.count : 0)))
  return { count, eating: count > 0 && p.eating === true }
}

/** 這一晚總共幾次 */
export function nightTotal(n: Pick<NightCough, 'periods'>): number {
  return COUGH_PERIODS.reduce((sum, p) => sum + n.periods[p].count, 0)
}

/** 這一晚哪些時段有因為進食而咳 */
export function eatingPeriods(n: Pick<NightCough, 'periods'>): CoughPeriod[] {
  return COUGH_PERIODS.filter((p) => n.periods[p].count > 0 && n.periods[p].eating)
}

/**
 * 兩支手機都有同一晚時怎麼合併：以比較新的那一筆為主；
 * 某個時段比較新的那邊是 0、另一邊有次數，就用有次數的那邊（可能是另一個人記的）。
 */
export function mergeNightPeriods(
  newer: Record<CoughPeriod, PeriodCough>,
  older: Record<CoughPeriod, PeriodCough>,
): Record<CoughPeriod, PeriodCough> {
  const out = emptyPeriods()
  for (const p of COUGH_PERIODS) {
    const n = normalizePeriod(newer[p])
    const o = normalizePeriod(older[p])
    out[p] = n.count > 0 ? n : o
  }
  return out
}

export interface LongCoughSummary {
  /** 這段期間有幾晚有紀錄 */
  recordedNights: number
  /** 總共幾次 */
  total: number
  /** 各時段加總 */
  byPeriod: Record<CoughPeriod, number>
  /** 有「因為進食」的時段數（同一晚不同時段分開算） */
  eatingCount: number
}

/** 把好幾晚的紀錄加總 */
export function summarizeNights(nights: NightCough[]): LongCoughSummary {
  const byPeriod = Object.fromEntries(COUGH_PERIODS.map((p) => [p, 0])) as Record<CoughPeriod, number>
  let total = 0
  let eatingCount = 0
  for (const n of nights) {
    for (const p of COUGH_PERIODS) {
      byPeriod[p] += n.periods[p].count
      total += n.periods[p].count
      if (n.periods[p].count > 0 && n.periods[p].eating) eatingCount++
    }
  }
  return { recordedNights: nights.length, total, byPeriod, eatingCount }
}

/** 次數最多的時段（並列就全部列出）；總共 0 次回傳空陣列 */
export function busiestPeriods(byPeriod: Record<CoughPeriod, number>): CoughPeriod[] {
  const max = Math.max(...COUGH_PERIODS.map((p) => byPeriod[p]))
  if (max <= 0) return []
  return COUGH_PERIODS.filter((p) => byPeriod[p] === max)
}
