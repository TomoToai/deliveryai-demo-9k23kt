import { describe, expect, it } from 'vitest'
import type { GardenRewardId } from '@/data/garden'
import {
  GARDEN_STORAGE_KEY,
  INITIAL_POINTS,
  PLOT_COUNT,
  createInitialGarden,
  dateKey,
  gardenReducer,
  isPlotMature,
  parseGarden,
  plotReadyAt,
  serializeGarden,
  taskProgress,
  type GardenState,
  type PlotRecord,
} from '@/state/gardenReducer'

// 固定本地时间，避免用例依赖运行时的真实日期与时钟。
const NOW = new Date(2026, 11, 2, 10, 0, 0).getTime()
const YESTERDAY = new Date(2026, 11, 1, 10, 0, 0).getTime()

const makePlot = (overrides: Partial<PlotRecord> = {}): PlotRecord => ({
  cropId: 'lettuce',
  plantedAt: NOW,
  waterCount: 0,
  ...overrides,
})

const makeState = (overrides: Partial<GardenState> = {}): GardenState => ({
  ...createInitialGarden(NOW),
  ...overrides,
})

/** 构造带一块指定地块的状态。 */
const withPlot = (plot: PlotRecord | null, overrides: Partial<GardenState> = {}): GardenState => {
  const state = makeState(overrides)
  const plots = [...state.plots]
  plots[0] = plot
  return { ...state, plots }
}

describe('dateKey / createInitialGarden', () => {
  it('按本地日期生成 YYYY-MM-DD 并补零', () => {
    expect(dateKey(NOW)).toBe('2026-12-02')
    expect(dateKey(new Date(2026, 0, 5).getTime())).toBe('2026-01-05')
  })

  it('初始状态包含 60 积分、6 块空地、空图鉴与今日任务', () => {
    const state = createInitialGarden(NOW)
    expect(GARDEN_STORAGE_KEY).toBe('garden-state-v1')
    expect(state.points).toBe(INITIAL_POINTS)
    expect(state.points).toBe(60)
    expect(state.plots).toHaveLength(PLOT_COUNT)
    expect(state.plots.every((plot) => plot === null)).toBe(true)
    expect(state.harvestCounts).toEqual({ lettuce: 0, tomato: 0, mushroom: 0, chili: 0 })
    expect(state.daily).toEqual({ date: '2026-12-02', water: 0, harvest: 0, redeem: 0, claimed: [] })
    expect(state.benefits).toEqual([])
  })
})

describe('plotReadyAt', () => {
  it('按作物基础成熟时长计算', () => {
    expect(plotReadyAt(makePlot({ cropId: 'lettuce' }))).toBe(NOW + 60_000)
    expect(plotReadyAt(makePlot({ cropId: 'tomato' }))).toBe(NOW + 120_000)
    expect(plotReadyAt(makePlot({ cropId: 'mushroom' }))).toBe(NOW + 180_000)
    expect(plotReadyAt(makePlot({ cropId: 'chili' }))).toBe(NOW + 240_000)
  })

  it('每次浇水按配置提前成熟', () => {
    expect(plotReadyAt(makePlot({ waterCount: 1 }))).toBe(NOW + 45_000)
    expect(plotReadyAt(makePlot({ waterCount: 2 }))).toBe(NOW + 30_000)
    expect(plotReadyAt(makePlot({ cropId: 'tomato', waterCount: 2 }))).toBe(NOW + 80_000)
  })

  it('超过最大浇水次数后不再加速', () => {
    expect(plotReadyAt(makePlot({ waterCount: 99 }))).toBe(NOW + 30_000)
    expect(plotReadyAt(makePlot({ cropId: 'chili', waterCount: 99 }))).toBe(NOW + 150_000)
  })
})

describe('isPlotMature', () => {
  it('到达成熟时间点即成熟，早 1ms 未成熟', () => {
    const plot = makePlot()
    const readyAt = plotReadyAt(plot)
    expect(isPlotMature(plot, readyAt)).toBe(true)
    expect(isPlotMature(plot, readyAt - 1)).toBe(false)
  })

  it('系统时间回拨时不产生负向生长', () => {
    const plot = makePlot()
    expect(isPlotMature(plot, plot.plantedAt - 1)).toBe(false)
  })
})

describe('taskProgress', () => {
  it('按任务类型读取当日进度', () => {
    const state = makeState({ daily: { date: dateKey(NOW), water: 1, harvest: 2, redeem: 3, claimed: [] } })
    expect(taskProgress(state, 'water')).toBe(1)
    expect(taskProgress(state, 'harvest')).toBe(2)
    expect(taskProgress(state, 'redeem')).toBe(3)
  })
})

describe('gardenReducer - PLANT', () => {
  it('空地块播种写入作物、时间戳与初始浇水次数', () => {
    const state = makeState()
    const next = gardenReducer(state, { type: 'PLANT', plotIndex: 0, cropId: 'tomato', now: NOW })
    expect(next.plots[0]).toEqual({ cropId: 'tomato', plantedAt: NOW, waterCount: 0 })
    expect(next.plots.slice(1)).toEqual([null, null, null, null, null])
    expect(next.daily).toEqual(state.daily)
  })

  it('已占用地块不可重复播种', () => {
    const plot = makePlot({ cropId: 'lettuce' })
    const state = withPlot(plot)
    const next = gardenReducer(state, { type: 'PLANT', plotIndex: 0, cropId: 'chili', now: NOW })
    expect(next).toBe(state)
  })

  it('非法地块索引不生效', () => {
    const state = makeState()
    expect(gardenReducer(state, { type: 'PLANT', plotIndex: -1, cropId: 'lettuce', now: NOW })).toBe(state)
    expect(gardenReducer(state, { type: 'PLANT', plotIndex: PLOT_COUNT, cropId: 'lettuce', now: NOW })).toBe(state)
  })
})

describe('gardenReducer - WATER', () => {
  it('浇水增加浇水次数并累计当日任务进度', () => {
    const state = withPlot(makePlot())
    const next = gardenReducer(state, { type: 'WATER', plotIndex: 0, now: NOW })
    expect(next.plots[0]).toEqual({ cropId: 'lettuce', plantedAt: NOW, waterCount: 1 })
    expect(next.daily.water).toBe(1)
    expect(plotReadyAt(next.plots[0] as PlotRecord)).toBe(NOW + 45_000)
  })

  it('达到最大浇水次数后不可继续浇水', () => {
    const state = withPlot(makePlot({ waterCount: 2 }))
    expect(gardenReducer(state, { type: 'WATER', plotIndex: 0, now: NOW })).toBe(state)
  })

  it('成熟后不可浇水', () => {
    const state = withPlot(makePlot({ plantedAt: NOW - 60_000 }))
    expect(gardenReducer(state, { type: 'WATER', plotIndex: 0, now: NOW })).toBe(state)
  })

  it('空闲地块不可浇水', () => {
    const state = makeState()
    expect(gardenReducer(state, { type: 'WATER', plotIndex: 0, now: NOW })).toBe(state)
  })

  it('跨天后的动作先重置每日任务再累计', () => {
    const state = withPlot(makePlot(), {
      daily: { date: dateKey(YESTERDAY), water: 3, harvest: 2, redeem: 1, claimed: ['water'] },
    })
    const next = gardenReducer(state, { type: 'WATER', plotIndex: 0, now: NOW })
    expect(next.daily).toEqual({ date: dateKey(NOW), water: 1, harvest: 0, redeem: 0, claimed: [] })
  })
})

describe('gardenReducer - HARVEST', () => {
  it('成熟收获清空地块并增加积分、图鉴次数与当日进度', () => {
    const state = withPlot(makePlot({ plantedAt: NOW - 60_000 }))
    const next = gardenReducer(state, { type: 'HARVEST', plotIndex: 0, now: NOW })
    expect(next.plots[0]).toBeNull()
    expect(next.points).toBe(INITIAL_POINTS + 10)
    expect(next.harvestCounts.lettuce).toBe(1)
    expect(next.daily.harvest).toBe(1)
  })

  it('未成熟作物不可收获', () => {
    const state = withPlot(makePlot())
    expect(gardenReducer(state, { type: 'HARVEST', plotIndex: 0, now: NOW })).toBe(state)
  })

  it('空闲地块不可收获', () => {
    const state = makeState()
    expect(gardenReducer(state, { type: 'HARVEST', plotIndex: 0, now: NOW })).toBe(state)
  })
})

describe('gardenReducer - REDEEM', () => {
  it('积分足够时扣减积分、追加权益并累计当日进度', () => {
    const state = makeState()
    const next = gardenReducer(state, { type: 'REDEEM', rewardId: 'coupon10', now: NOW })
    expect(next.points).toBe(0)
    expect(next.daily.redeem).toBe(1)
    expect(next.benefits).toHaveLength(1)
    expect(next.benefits[0]).toMatchObject({ rewardId: 'coupon10', redeemedAt: NOW })
    expect(typeof next.benefits[0].id).toBe('string')
    expect(next.benefits[0].id.length).toBeGreaterThan(0)
  })

  it('积分不足时不可兑换', () => {
    const state = makeState({ points: 59 })
    expect(gardenReducer(state, { type: 'REDEEM', rewardId: 'coupon10', now: NOW })).toBe(state)
  })

  it('未知权益不可兑换', () => {
    const state = makeState()
    const rewardId = 'unknown' as GardenRewardId
    expect(gardenReducer(state, { type: 'REDEEM', rewardId, now: NOW })).toBe(state)
  })
})

describe('gardenReducer - CLAIM_TASK', () => {
  it('任务达标且未领取时发放奖励并记录领取', () => {
    const state = makeState({ daily: { date: dateKey(NOW), water: 3, harvest: 0, redeem: 0, claimed: [] } })
    const next = gardenReducer(state, { type: 'CLAIM_TASK', taskId: 'water', now: NOW })
    expect(next.points).toBe(INITIAL_POINTS + 10)
    expect(next.daily.claimed).toEqual(['water'])
  })

  it('任务未达标时不可领取', () => {
    const state = makeState()
    expect(gardenReducer(state, { type: 'CLAIM_TASK', taskId: 'water', now: NOW })).toBe(state)
  })

  it('已领取的任务不可重复领取', () => {
    const state = makeState({ daily: { date: dateKey(NOW), water: 3, harvest: 0, redeem: 0, claimed: ['water'] } })
    expect(gardenReducer(state, { type: 'CLAIM_TASK', taskId: 'water', now: NOW })).toBe(state)
  })
})

describe('gardenReducer - ROLL_DAY', () => {
  it('同日派发不改变状态', () => {
    const state = makeState()
    expect(gardenReducer(state, { type: 'ROLL_DAY', now: NOW })).toBe(state)
  })

  it('跨天仅重置每日任务，积分/地块/图鉴/权益保留', () => {
    const plot = makePlot({ cropId: 'tomato', waterCount: 1 })
    const state = withPlot(plot, {
      points: 120,
      harvestCounts: { lettuce: 2, tomato: 1, mushroom: 0, chili: 0 },
      benefits: [{ id: 'benefit-1', rewardId: 'coupon25', redeemedAt: YESTERDAY }],
      daily: { date: dateKey(YESTERDAY), water: 3, harvest: 2, redeem: 1, claimed: ['water', 'harvest', 'redeem'] },
    })
    const next = gardenReducer(state, { type: 'ROLL_DAY', now: NOW })
    expect(next.daily).toEqual({ date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] })
    expect(next.points).toBe(120)
    expect(next.plots[0]).toEqual(plot)
    expect(next.harvestCounts).toEqual(state.harvestCounts)
    expect(next.benefits).toEqual(state.benefits)
  })
})

describe('parseGarden', () => {
  it('空值、坏 JSON、非对象或缺少 plots 均回退初始状态', () => {
    expect(parseGarden(null, NOW)).toEqual(createInitialGarden(NOW))
    expect(parseGarden('{broken-json', NOW)).toEqual(createInitialGarden(NOW))
    expect(parseGarden('[]', NOW)).toEqual(createInitialGarden(NOW))
    expect(parseGarden(JSON.stringify({ points: 100 }), NOW)).toEqual(createInitialGarden(NOW))
  })

  it('强制重建 6 块地：不足补齐、超出截断', () => {
    const onePlot = JSON.stringify({
      version: 1,
      points: 10,
      plots: [{ cropId: 'lettuce', plantedAt: NOW, waterCount: 1 }],
      harvestCounts: {},
      daily: { date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] },
      benefits: [],
    })
    const parsed = parseGarden(onePlot, NOW)
    expect(parsed.plots).toHaveLength(PLOT_COUNT)
    expect(parsed.plots[0]).toEqual({ cropId: 'lettuce', plantedAt: NOW, waterCount: 1 })
    expect(parsed.plots.slice(1)).toEqual([null, null, null, null, null])

    const manyPlots = Array.from({ length: 8 }, () => ({ cropId: 'tomato', plantedAt: NOW, waterCount: 0 }))
    const truncated = parseGarden(JSON.stringify({
      plots: manyPlots,
      daily: { date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] },
    }), NOW)
    expect(truncated.plots).toHaveLength(PLOT_COUNT)
    expect(truncated.plots.every((plot) => plot?.cropId === 'tomato')).toBe(true)
  })

  it('非法地块记录置空，浇水次数按作物上限截断', () => {
    const plots = [
      { cropId: 'unknown', plantedAt: NOW, waterCount: 0 },
      { cropId: 'lettuce', plantedAt: 'yesterday', waterCount: 0 },
      { cropId: 'lettuce', plantedAt: NOW, waterCount: 99 },
      { cropId: 'lettuce', plantedAt: NOW, waterCount: -3 },
      { cropId: 'lettuce', plantedAt: NOW, waterCount: 1.9 },
      null,
    ]
    const parsed = parseGarden(JSON.stringify({
      plots,
      daily: { date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] },
    }), NOW)
    expect(parsed.plots[0]).toBeNull()
    expect(parsed.plots[1]).toBeNull()
    expect(parsed.plots[2]).toEqual({ cropId: 'lettuce', plantedAt: NOW, waterCount: 2 })
    expect(parsed.plots[3]).toEqual({ cropId: 'lettuce', plantedAt: NOW, waterCount: 0 })
    expect(parsed.plots[4]).toEqual({ cropId: 'lettuce', plantedAt: NOW, waterCount: 1 })
    expect(parsed.plots[5]).toBeNull()
  })

  it('非法积分/图鉴/每日任务字段回退为安全值', () => {
    const parsed = parseGarden(JSON.stringify({
      points: -5,
      plots: [],
      harvestCounts: { lettuce: 2.9, tomato: -1, mushroom: 'x', chili: 3 },
      daily: { date: dateKey(NOW), water: -1, harvest: 'x', redeem: 2, claimed: ['water', 'unknown'] },
    }), NOW)
    expect(parsed.points).toBe(INITIAL_POINTS)
    expect(parsed.harvestCounts).toEqual({ lettuce: 2, tomato: 0, mushroom: 0, chili: 3 })
    expect(parsed.daily).toEqual({ date: dateKey(NOW), water: 0, harvest: 0, redeem: 2, claimed: ['water'] })
  })

  it('非法权益记录被过滤，合法记录保留', () => {
    const benefits = [
      { id: 'ok', rewardId: 'coupon10', redeemedAt: NOW },
      { id: 42, rewardId: 'coupon10', redeemedAt: NOW },
      { id: 'unknown-reward', rewardId: 'vip', redeemedAt: NOW },
      { id: 'bad-time', rewardId: 'coupon10', redeemedAt: 'now' },
      null,
    ]
    const parsed = parseGarden(JSON.stringify({
      plots: [],
      daily: { date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] },
      benefits,
    }), NOW)
    expect(parsed.benefits).toEqual([{ id: 'ok', rewardId: 'coupon10', redeemedAt: NOW }])
  })

  it('读取跨天数据时重置每日任务但保留资产', () => {
    const parsed = parseGarden(JSON.stringify({
      version: 1,
      points: 88,
      plots: [],
      harvestCounts: { lettuce: 1 },
      daily: { date: dateKey(YESTERDAY), water: 3, harvest: 2, redeem: 1, claimed: ['water'] },
      benefits: [{ id: 'benefit-1', rewardId: 'coupon10', redeemedAt: YESTERDAY }],
    }), NOW)
    expect(parsed.daily).toEqual({ date: dateKey(NOW), water: 0, harvest: 0, redeem: 0, claimed: [] })
    expect(parsed.points).toBe(88)
    expect(parsed.harvestCounts.lettuce).toBe(1)
    expect(parsed.benefits).toHaveLength(1)
  })
})

describe('serializeGarden', () => {
  it('写入 version 1 且可被 parseGarden 无损往返', () => {
    const state = makeState({ points: 42 })
    const raw = serializeGarden(state)
    expect(JSON.parse(raw).version).toBe(1)
    expect(parseGarden(raw, NOW)).toEqual(state)
  })
})
