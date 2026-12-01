import { describe, expect, it, vi } from 'vitest'

// 只測純邏輯，不需要真的資料庫
vi.mock('./db', () => ({ db: {} }))

import { mergeRow, parseBackup } from './backup'
import {
  busiestPeriods,
  currentNight,
  eatingPeriods,
  emptyPeriods,
  mergeNightPeriods,
  nightShort,
  nightTitle,
  nightTotal,
  normalizePeriod,
  periodAt,
  summarizeNights,
} from './longCough'
import { sanitizeNightCough } from './sanitize'
import type { CoughPeriod, NightCough, PeriodCough } from './types'

const T1 = '2026-12-01T10:00:00.000Z'
const T2 = '2026-12-02T10:00:00.000Z'

function night(id: string, periods: Partial<Record<CoughPeriod, PeriodCough>>, updatedAt = T1, deviceId = 'phone-a'): NightCough {
  return {
    id,
    night: id,
    createdAt: T1,
    updatedAt,
    deletedAt: null,
    deviceId,
    periods: { ...emptyPeriods(), ...periods },
  }
}

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi)

describe('長咳嗽：某個時間屬於哪一晚、哪個時段', () => {
  it('晚上 22:00 開始算新的一晚', () => {
    expect(periodAt(at(2026, 12, 1, 22, 0))).toEqual({ night: '2026-12-01', period: 'evening' })
    expect(periodAt(at(2026, 12, 1, 23, 59))).toEqual({ night: '2026-12-01', period: 'evening' })
    // 21:59 還是前一晚的「其他時間」
    expect(periodAt(at(2026, 12, 1, 21, 59))).toEqual({ night: '2026-11-30', period: 'other' })
  })

  it('過了午夜還是同一晚', () => {
    expect(periodAt(at(2026, 12, 2, 0, 12))).toEqual({ night: '2026-12-01', period: 'evening' })
    expect(periodAt(at(2026, 12, 2, 1, 59))).toEqual({ night: '2026-12-01', period: 'evening' })
    expect(periodAt(at(2026, 12, 2, 2, 0))).toEqual({ night: '2026-12-01', period: 'midnight' })
    expect(periodAt(at(2026, 12, 2, 3, 59))).toEqual({ night: '2026-12-01', period: 'midnight' })
  })

  it('清晨、早晨、上午，以及沒列到的時間算「其他時間」', () => {
    const cases: [number, number, CoughPeriod][] = [
      [4, 0, 'dawn'],
      [6, 59, 'dawn'],
      [7, 0, 'morning'],
      [8, 59, 'morning'],
      [9, 0, 'other'],
      [9, 59, 'other'],
      [10, 0, 'forenoon'],
      [11, 59, 'forenoon'],
      [12, 0, 'other'],
      [15, 30, 'other'],
    ]
    for (const [h, mi, period] of cases) {
      expect(periodAt(at(2026, 12, 2, h, mi)), `${h}:${mi}`).toEqual({ night: '2026-12-01', period })
    }
  })

  it('跨月、跨年也算得對', () => {
    expect(periodAt(at(2026, 12, 1, 1, 0)).night).toBe('2026-11-30')
    expect(periodAt(at(2027, 1, 1, 3, 0)).night).toBe('2026-12-31')
    expect(currentNight(at(2027, 1, 1, 22, 30))).toBe('2027-01-01')
  })

  it('一晚的標題', () => {
    expect(nightTitle('2026-12-01')).toBe('12/1（二）晚上 → 12/2（三）')
    expect(nightTitle('2026-12-31')).toBe('12/31（四）晚上 → 1/1（五）')
    expect(nightShort('2026-12-01')).toBe('12/1（二）晚')
  })
})

describe('長咳嗽：次數和統計', () => {
  it('次數只能是 0 以上的整數；0 次就不會有「因為進食」', () => {
    expect(normalizePeriod({ count: -1, eating: true })).toEqual({ count: 0, eating: false })
    expect(normalizePeriod({ count: 0, eating: true })).toEqual({ count: 0, eating: false })
    expect(normalizePeriod({ count: 2.6, eating: true })).toEqual({ count: 3, eating: true })
    expect(normalizePeriod({ count: Number.NaN, eating: false })).toEqual({ count: 0, eating: false })
  })

  it('一晚的總次數、哪些時段有因為進食', () => {
    const n = night('2026-12-01', {
      evening: { count: 2, eating: true },
      midnight: { count: 1, eating: false },
      morning: { count: 3, eating: true },
    })
    expect(nightTotal(n)).toBe(6)
    expect(eatingPeriods(n)).toEqual(['evening', 'morning'])
  })

  it('好幾晚加總，找出最常咳的時段', () => {
    const s = summarizeNights([
      night('2026-11-30', { midnight: { count: 2, eating: false }, morning: { count: 1, eating: true } }),
      night('2026-12-01', { midnight: { count: 1, eating: false }, evening: { count: 1, eating: true } }),
      night('2026-12-02', {}),
    ])
    expect(s.recordedNights).toBe(3)
    expect(s.total).toBe(5)
    expect(s.byPeriod).toEqual({ evening: 1, midnight: 3, dawn: 0, morning: 1, forenoon: 0, other: 0 })
    expect(s.eatingCount).toBe(2)
    expect(busiestPeriods(s.byPeriod)).toEqual(['midnight'])
    expect(busiestPeriods({ evening: 2, midnight: 2, dawn: 0, morning: 0, forenoon: 0, other: 0 })).toEqual([
      'evening',
      'midnight',
    ])
    expect(busiestPeriods(emptyPeriodsCount())).toEqual([])
  })
})

function emptyPeriodsCount(): Record<CoughPeriod, number> {
  return { evening: 0, midnight: 0, dawn: 0, morning: 0, forenoon: 0, other: 0 }
}

describe('長咳嗽：兩支手機合併', () => {
  it('以比較新的為主；比較新的那邊是 0、另一邊有次數的時段，用有次數的那邊', () => {
    const newer = night('2026-12-01', { evening: { count: 2, eating: false } }, T2).periods
    const older = night('2026-12-01', { evening: { count: 5, eating: true }, dawn: { count: 1, eating: true } }).periods
    const merged = mergeNightPeriods(newer, older)
    expect(merged.evening).toEqual({ count: 2, eating: false })
    expect(merged.dawn).toEqual({ count: 1, eating: true })
    expect(merged.midnight).toEqual({ count: 0, eating: false })
  })

  it('匯入：手機裡沒有這一晚 → 新增', () => {
    const incoming = night('2026-12-01', { evening: { count: 1, eating: false } })
    expect(mergeRow(undefined, incoming, 'night')).toEqual({ action: 'add', row: incoming })
  })

  it('匯入：另一支手機記了別的時段 → 合併進來，以比較新的那筆的時間為準', () => {
    const existing = night('2026-12-01', { evening: { count: 1, eating: false } }, T2, 'phone-a')
    const incoming = night('2026-12-01', { morning: { count: 2, eating: true } }, T1, 'phone-b')
    const { action, row } = mergeRow(existing, incoming, 'night')
    expect(action).toBe('update')
    expect(row.periods.evening).toEqual({ count: 1, eating: false })
    expect(row.periods.morning).toEqual({ count: 2, eating: true })
    expect(row.updatedAt).toBe(T2)
    expect(row.deviceId).toBe('phone-a')
  })

  it('匯入：內容一樣 → 不用動', () => {
    const existing = night('2026-12-01', { evening: { count: 1, eating: false } }, T2)
    const incoming = night('2026-12-01', { evening: { count: 1, eating: false } }, T1)
    expect(mergeRow(existing, incoming, 'night').action).toBe('skip')
  })

  it('匯入：比較新的那邊刪掉了這一晚 → 跟著刪', () => {
    const existing = night('2026-12-01', { evening: { count: 1, eating: false } }, T1)
    const incoming = { ...night('2026-12-01', {}, T2), deletedAt: T2 }
    const { action, row } = mergeRow(existing, incoming, 'night')
    expect(action).toBe('update')
    expect(row.deletedAt).toBe(T2)
  })
})

describe('長咳嗽：匯入時檢查資料', () => {
  it('正常的紀錄照收', () => {
    const raw = night('2026-12-01', { evening: { count: 2, eating: true } })
    expect(sanitizeNightCough(raw)).toEqual(raw)
  })

  it('日期不對就丟掉', () => {
    expect(sanitizeNightCough({ ...night('2026-12-01', {}), id: 'x', night: 'x' })).toBeNull()
    expect(sanitizeNightCough({ ...night('2026-12-01', {}), updatedAt: 'bad' })).toBeNull()
    expect(sanitizeNightCough('nope')).toBeNull()
  })

  it('時段的次數不對就當成 0；沒有的時段補 0', () => {
    const raw = {
      ...night('2026-12-01', {}),
      periods: { evening: { count: -3, eating: true }, midnight: { count: 'x' }, dawn: { count: 2, eating: 'yes' } },
    }
    const clean = sanitizeNightCough(raw)!
    expect(clean.periods.evening).toEqual({ count: 0, eating: false })
    expect(clean.periods.midnight).toEqual({ count: 0, eating: false })
    expect(clean.periods.dawn).toEqual({ count: 2, eating: false })
    expect(clean.periods.other).toEqual({ count: 0, eating: false })
  })

  it('比較舊的備份檔（沒有長咳嗽）也能匯入', () => {
    const old = {
      app: 'carbon-breath',
      formatVersion: 1,
      exportedAt: T1,
      deviceId: 'phone-a',
      data: { breaths: [], dailyLogs: [], settings: [], weights: [], medications: [], medLogs: [] },
    }
    const { backup, dropped } = parseBackup(JSON.stringify(old))
    expect(dropped).toBe(0)
    expect(backup.data.nightCoughs).toEqual([])
  })

  it('新的備份檔裡的長咳嗽會被讀進來，壞掉的列會略過', () => {
    const file = {
      app: 'carbon-breath',
      formatVersion: 1,
      exportedAt: T1,
      deviceId: 'phone-a',
      data: {
        nightCoughs: [night('2026-12-01', { evening: { count: 1, eating: false } }), { id: 'bad' }],
      },
    }
    const { backup, dropped } = parseBackup(JSON.stringify(file))
    expect(backup.data.nightCoughs).toHaveLength(1)
    expect(dropped).toBe(1)
  })
})

describe('更新日誌', () => {
  it('最上面那一條的版本號跟 App 版本一樣，版本由新到舊', async () => {
    const { CHANGELOG } = await import('./changelog')
    const { APP_VERSION } = await import('./version')
    expect(CHANGELOG[0].version).toBe(APP_VERSION)
    const nums = CHANGELOG.map((e) => e.version.split('.').map(Number))
    for (let i = 1; i < nums.length; i++) {
      const a = nums[i - 1]
      const b = nums[i]
      const newer = a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
      expect(newer, `${CHANGELOG[i - 1].version} 要比 ${CHANGELOG[i].version} 新`).toBeGreaterThan(0)
    }
    for (const e of CHANGELOG) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(e.items.length).toBeGreaterThan(0)
    }
  })
})
