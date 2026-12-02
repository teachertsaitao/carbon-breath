import { describe, expect, it } from 'vitest'
import { parseRoute } from './router'

describe('parseRoute', () => {
  it('沒有 # 或不認得的網址：首頁', () => {
    expect(parseRoute('')).toEqual({ name: 'home' })
    expect(parseRoute('#/')).toEqual({ name: 'home' })
    expect(parseRoute('#/不認得')).toEqual({ name: 'home' })
  })

  it('呼吸頁；舊版「趨勢」的網址也到呼吸頁', () => {
    expect(parseRoute('#/breath')).toEqual({ name: 'breath' })
    expect(parseRoute('#/trends')).toEqual({ name: 'breath' })
  })

  it('咳嗽頁：可以指定哪一晚，日期格式不對就是現在這一晚', () => {
    expect(parseRoute('#/cough')).toEqual({ name: 'cough', night: null })
    expect(parseRoute('#/cough/2026-12-01')).toEqual({ name: 'cough', night: '2026-12-01' })
    expect(parseRoute('#/cough/12-01')).toEqual({ name: 'cough', night: null })
  })

  it('回診報告：記得從哪一頁進來，返回時回到那裡', () => {
    expect(parseRoute('#/report')).toEqual({ name: 'report', back: 'breath' })
    expect(parseRoute('#/report/cough')).toEqual({ name: 'report', back: 'cough' })
    expect(parseRoute('#/report/其他')).toEqual({ name: 'report', back: 'breath' })
  })

  it('每日紀錄、其他頁', () => {
    expect(parseRoute('#/daily')).toEqual({ name: 'daily', date: null })
    expect(parseRoute('#/daily/2026-12-02')).toEqual({ name: 'daily', date: '2026-12-02' })
    expect(parseRoute('#/measure')).toEqual({ name: 'measure' })
    expect(parseRoute('#/manual')).toEqual({ name: 'manual' })
    expect(parseRoute('#/settings')).toEqual({ name: 'settings' })
    expect(parseRoute('#/guide')).toEqual({ name: 'guide' })
  })
})
