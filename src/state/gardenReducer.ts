import { crops, cropById, gardenRewards, gardenTasks, type CropId, type GardenRewardId, type GardenTaskId } from '@/data/garden'
import { uid } from '@/lib/utils'

/** localStorage 持久化 key；读取失败时降级为内存态。 */
export const GARDEN_STORAGE_KEY = 'garden-state-v1'
export const PLOT_COUNT = 6
/** 新客赠送积分，保证首次进入即可体验一次权益兑换。 */
export const INITIAL_POINTS = 60

export interface PlotRecord {
  cropId: CropId
  plantedAt: number
  waterCount: number
}

export interface DailyProgress {
  date: string
  water: number
  harvest: number
  redeem: number
  claimed: GardenTaskId[]
}

export interface RedeemedBenefit {
  id: string
  rewardId: GardenRewardId
  redeemedAt: number
}

export interface GardenState {
  points: number
  plots: (PlotRecord | null)[]
  harvestCounts: Record<CropId, number>
  daily: DailyProgress
  benefits: RedeemedBenefit[]
}

export type GardenAction =
  | { type: 'PLANT'; plotIndex: number; cropId: CropId; now: number }
  | { type: 'WATER'; plotIndex: number; now: number }
  | { type: 'HARVEST'; plotIndex: number; now: number }
  | { type: 'REDEEM'; rewardId: GardenRewardId; now: number }
  | { type: 'CLAIM_TASK'; taskId: GardenTaskId; now: number }
  | { type: 'ROLL_DAY'; now: number }

export const dateKey = (timestamp: number): string => {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const emptyHarvestCounts = (): Record<CropId, number> => ({ lettuce: 0, tomato: 0, mushroom: 0, chili: 0 })

export function createInitialGarden(now = Date.now()): GardenState {
  return {
    points: INITIAL_POINTS,
    plots: Array.from({ length: PLOT_COUNT }, () => null),
    harvestCounts: emptyHarvestCounts(),
    daily: { date: dateKey(now), water: 0, harvest: 0, redeem: 0, claimed: [] },
    benefits: [],
  }
}

/** 成熟时间 = 播种时间 + 基础时长 - 浇水加速；浇水次数按作物上限截断。 */
export function plotReadyAt(plot: PlotRecord): number {
  const crop = cropById(plot.cropId)
  const boostSeconds = Math.min(plot.waterCount, crop.maxWater) * crop.waterBoostSeconds
  return plot.plantedAt + (crop.growSeconds - boostSeconds) * 1000
}

export function isPlotMature(plot: PlotRecord, now: number): boolean {
  return now >= plotReadyAt(plot)
}

export function taskProgress(state: GardenState, taskId: GardenTaskId): number {
  if (taskId === 'water') return state.daily.water
  if (taskId === 'harvest') return state.daily.harvest
  return state.daily.redeem
}

function normalizeDaily(state: GardenState, now: number): GardenState {
  const today = dateKey(now)
  if (state.daily.date === today) return state
  return { ...state, daily: { date: today, water: 0, harvest: 0, redeem: 0, claimed: [] } }
}

export function gardenReducer(state: GardenState, action: GardenAction): GardenState {
  const current = normalizeDaily(state, action.now)

  switch (action.type) {
    case 'PLANT': {
      if (action.plotIndex < 0 || action.plotIndex >= PLOT_COUNT) return current
      if (current.plots[action.plotIndex]) return current
      const plots = [...current.plots]
      plots[action.plotIndex] = { cropId: action.cropId, plantedAt: action.now, waterCount: 0 }
      return { ...current, plots }
    }
    case 'WATER': {
      const plot = current.plots[action.plotIndex]
      if (!plot || isPlotMature(plot, action.now)) return current
      const crop = cropById(plot.cropId)
      if (plot.waterCount >= crop.maxWater) return current
      const plots = [...current.plots]
      plots[action.plotIndex] = { ...plot, waterCount: plot.waterCount + 1 }
      return { ...current, plots, daily: { ...current.daily, water: current.daily.water + 1 } }
    }
    case 'HARVEST': {
      const plot = current.plots[action.plotIndex]
      if (!plot || !isPlotMature(plot, action.now)) return current
      const crop = cropById(plot.cropId)
      const plots = [...current.plots]
      plots[action.plotIndex] = null
      return {
        ...current,
        points: current.points + crop.rewardPoints,
        plots,
        harvestCounts: { ...current.harvestCounts, [plot.cropId]: current.harvestCounts[plot.cropId] + 1 },
        daily: { ...current.daily, harvest: current.daily.harvest + 1 },
      }
    }
    case 'REDEEM': {
      const reward = gardenRewards.find((item) => item.id === action.rewardId)
      if (!reward || current.points < reward.cost) return current
      return {
        ...current,
        points: current.points - reward.cost,
        benefits: [...current.benefits, { id: uid(), rewardId: reward.id, redeemedAt: action.now }],
        daily: { ...current.daily, redeem: current.daily.redeem + 1 },
      }
    }
    case 'CLAIM_TASK': {
      const task = gardenTasks.find((item) => item.id === action.taskId)
      if (!task || current.daily.claimed.includes(task.id)) return current
      if (taskProgress(current, task.id) < task.target) return current
      return {
        ...current,
        points: current.points + task.reward,
        daily: { ...current.daily, claimed: [...current.daily.claimed, task.id] },
      }
    }
    case 'ROLL_DAY':
      return current
    default:
      return state
  }
}

function sanitizePlot(value: unknown): PlotRecord | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Partial<PlotRecord>
  const crop = crops.find((item) => item.id === record.cropId)
  if (!crop) return null
  if (typeof record.plantedAt !== 'number' || !Number.isFinite(record.plantedAt)) return null
  const waterCount = typeof record.waterCount === 'number' && Number.isFinite(record.waterCount)
    ? Math.max(0, Math.min(crop.maxWater, Math.floor(record.waterCount)))
    : 0
  return { cropId: crop.id, plantedAt: record.plantedAt, waterCount }
}

/** 反序列化并做最小校验；任何异常都回退为初始状态，避免坏数据阻塞页面。 */
export function parseGarden(raw: string | null, now = Date.now()): GardenState {
  if (!raw) return createInitialGarden(now)
  try {
    const parsed = JSON.parse(raw) as Partial<GardenState> | null
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.plots)) return createInitialGarden(now)

    const fallback = createInitialGarden(now)
    const plots = Array.from({ length: PLOT_COUNT }, (_, index) => sanitizePlot(parsed.plots?.[index]))
    const harvestCounts = emptyHarvestCounts()
    if (parsed.harvestCounts && typeof parsed.harvestCounts === 'object') {
      for (const crop of crops) {
        const count = (parsed.harvestCounts as Record<string, unknown>)[crop.id]
        harvestCounts[crop.id] = typeof count === 'number' && Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0
      }
    }
    const points = typeof parsed.points === 'number' && Number.isFinite(parsed.points) && parsed.points >= 0
      ? Math.floor(parsed.points)
      : INITIAL_POINTS
    const dailySource = parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : fallback.daily
    const daily: DailyProgress = {
      date: typeof dailySource.date === 'string' ? dailySource.date : fallback.daily.date,
      water: typeof dailySource.water === 'number' && dailySource.water >= 0 ? Math.floor(dailySource.water) : 0,
      harvest: typeof dailySource.harvest === 'number' && dailySource.harvest >= 0 ? Math.floor(dailySource.harvest) : 0,
      redeem: typeof dailySource.redeem === 'number' && dailySource.redeem >= 0 ? Math.floor(dailySource.redeem) : 0,
      claimed: Array.isArray(dailySource.claimed)
        ? dailySource.claimed.filter((id): id is GardenTaskId => gardenTasks.some((task) => task.id === id))
        : [],
    }
    const benefits: RedeemedBenefit[] = Array.isArray(parsed.benefits)
      ? parsed.benefits.filter((benefit): benefit is RedeemedBenefit =>
        !!benefit && typeof benefit === 'object'
        && typeof benefit.id === 'string'
        && gardenRewards.some((reward) => reward.id === benefit.rewardId)
        && typeof benefit.redeemedAt === 'number')
      : []

    return normalizeDaily({ points, plots, harvestCounts, daily, benefits }, now)
  } catch {
    return createInitialGarden(now)
  }
}

export function serializeGarden(state: GardenState): string {
  return JSON.stringify({ version: 1, ...state })
}
