import { useCallback, useEffect, useReducer } from 'react'
import { cropById, gardenRewards, gardenTasks, type CropId, type GardenRewardId, type GardenTaskId } from '@/data/garden'
import {
  GARDEN_STORAGE_KEY,
  gardenReducer,
  isPlotMature,
  parseGarden,
  serializeGarden,
  taskProgress,
  type GardenState,
} from '@/state/gardenReducer'

export type WaterResult = 'watered' | 'maxed' | 'mature' | null
export type HarvestResult = 'harvested' | null
export type RedeemResult = 'redeemed' | 'insufficient' | null
export type ClaimResult = 'claimed' | null

function loadGarden(): GardenState {
  try {
    return parseGarden(localStorage.getItem(GARDEN_STORAGE_KEY))
  } catch {
    // localStorage 不可用时降级为内存态
    return parseGarden(null)
  }
}

/**
 * 菜园游戏状态：播种/浇水/收获/兑换/每日任务。
 * 生长进度基于时间戳差值计算，关闭页面后仍会继续生长；
 * 状态持久化到 localStorage，不可用时静默降级为内存态。
 */
export function useGardenGame() {
  const [state, dispatch] = useReducer(gardenReducer, undefined, loadGarden)

  useEffect(() => {
    try {
      localStorage.setItem(GARDEN_STORAGE_KEY, serializeGarden(state))
    } catch {
      // localStorage 不可用时仅保留内存态
    }
  }, [state])

  // 跨天时重置每日任务；由菜园页面的秒级时钟调用。
  const syncDay = useCallback(() => {
    dispatch({ type: 'ROLL_DAY', now: Date.now() })
  }, [])

  const plant = (plotIndex: number, cropId: CropId): boolean => {
    if (state.plots[plotIndex]) return false
    dispatch({ type: 'PLANT', plotIndex, cropId, now: Date.now() })
    return true
  }

  const water = (plotIndex: number): WaterResult => {
    const plot = state.plots[plotIndex]
    if (!plot) return null
    if (isPlotMature(plot, Date.now())) return 'mature'
    if (plot.waterCount >= cropById(plot.cropId).maxWater) return 'maxed'
    dispatch({ type: 'WATER', plotIndex, now: Date.now() })
    return 'watered'
  }

  const harvest = (plotIndex: number): HarvestResult => {
    const plot = state.plots[plotIndex]
    if (!plot || !isPlotMature(plot, Date.now())) return null
    dispatch({ type: 'HARVEST', plotIndex, now: Date.now() })
    return 'harvested'
  }

  const redeem = (rewardId: GardenRewardId): RedeemResult => {
    const reward = gardenRewards.find((item) => item.id === rewardId)
    if (!reward) return null
    if (state.points < reward.cost) return 'insufficient'
    dispatch({ type: 'REDEEM', rewardId, now: Date.now() })
    return 'redeemed'
  }

  const claimTask = (taskId: GardenTaskId): ClaimResult => {
    const task = gardenTasks.find((item) => item.id === taskId)
    if (!task || state.daily.claimed.includes(taskId)) return null
    if (taskProgress(state, taskId) < task.target) return null
    dispatch({ type: 'CLAIM_TASK', taskId, now: Date.now() })
    return 'claimed'
  }

  return { state, plant, water, harvest, redeem, claimTask, syncDay }
}

export type GardenGame = ReturnType<typeof useGardenGame>
