import { describe, expect, it } from 'vitest'
import {
  cropById,
  crops,
  gardenRewards,
  gardenTasks,
  rewardById,
  type CropId,
  type GardenRewardId,
} from '@/data/garden'

describe('菜园静态配置', () => {
  it('作物数值与产品规则一致', () => {
    const values = crops.map(({ id, growSeconds, waterBoostSeconds, maxWater, rewardPoints }) => ({
      id, growSeconds, waterBoostSeconds, maxWater, rewardPoints,
    }))
    expect(values).toEqual([
      { id: 'lettuce', growSeconds: 60, waterBoostSeconds: 15, maxWater: 2, rewardPoints: 10 },
      { id: 'tomato', growSeconds: 120, waterBoostSeconds: 20, maxWater: 3, rewardPoints: 20 },
      { id: 'mushroom', growSeconds: 180, waterBoostSeconds: 30, maxWater: 3, rewardPoints: 30 },
      { id: 'chili', growSeconds: 240, waterBoostSeconds: 30, maxWater: 3, rewardPoints: 40 },
    ])
  })

  it('作物名称通过 i18n key 渲染且带图标', () => {
    for (const crop of crops) {
      expect(crop.nameKey.startsWith('garden.')).toBe(true)
      expect(crop.emoji.length).toBeGreaterThan(0)
    }
  })

  it('权益成本与结算面值与产品规则一致', () => {
    const values = gardenRewards.map(({ id, cost, value }) => ({ id, cost, value }))
    expect(values).toEqual([
      { id: 'coupon10', cost: 60, value: 10 },
      { id: 'coupon25', cost: 150, value: 25 },
      { id: 'platter', cost: 260, value: 28 },
    ])
    for (const reward of gardenRewards) {
      expect(reward.nameKey.startsWith('garden.')).toBe(true)
      expect(reward.descKey.startsWith('garden.')).toBe(true)
    }
  })

  it('每日任务目标与奖励与产品规则一致', () => {
    const values = gardenTasks.map(({ id, target, reward }) => ({ id, target, reward }))
    expect(values).toEqual([
      { id: 'water', target: 3, reward: 10 },
      { id: 'harvest', target: 2, reward: 20 },
      { id: 'redeem', target: 1, reward: 10 },
    ])
  })

  it('cropById / rewardById 命中配置，未知 id 回退首项', () => {
    expect(cropById('tomato').id).toBe('tomato')
    expect(cropById('unknown' as CropId).id).toBe('lettuce')
    expect(rewardById('platter').value).toBe(28)
    expect(rewardById('unknown' as GardenRewardId).id).toBe('coupon10')
  })
})
