export type CropId = 'lettuce' | 'tomato' | 'mushroom' | 'chili'
export type GardenRewardId = 'coupon10' | 'coupon25' | 'platter'
export type GardenTaskId = 'water' | 'harvest' | 'redeem'

export interface CropDef {
  id: CropId
  emoji: string
  nameKey: string
  /** 基础成熟时长（秒） */
  growSeconds: number
  /** 每次浇水加速时长（秒） */
  waterBoostSeconds: number
  /** 单块地最多浇水次数 */
  maxWater: number
  /** 收获获得的鲜蔬积分 */
  rewardPoints: number
}

export const crops: CropDef[] = [
  { id: 'lettuce', emoji: '🥬', nameKey: 'garden.crop_lettuce', growSeconds: 60, waterBoostSeconds: 15, maxWater: 2, rewardPoints: 10 },
  { id: 'tomato', emoji: '🍅', nameKey: 'garden.crop_tomato', growSeconds: 120, waterBoostSeconds: 20, maxWater: 3, rewardPoints: 20 },
  { id: 'mushroom', emoji: '🍄', nameKey: 'garden.crop_mushroom', growSeconds: 180, waterBoostSeconds: 30, maxWater: 3, rewardPoints: 30 },
  { id: 'chili', emoji: '🌶️', nameKey: 'garden.crop_chili', growSeconds: 240, waterBoostSeconds: 30, maxWater: 3, rewardPoints: 40 },
]

export const cropById = (id: CropId): CropDef => crops.find((crop) => crop.id === id) ?? crops[0]

export interface GardenRewardDef {
  id: GardenRewardId
  emoji: string
  nameKey: string
  descKey: string
  /** 兑换所需鲜蔬积分 */
  cost: number
  /** 结算可抵扣金额（元） */
  value: number
}

export const gardenRewards: GardenRewardDef[] = [
  { id: 'coupon10', emoji: '🎟️', nameKey: 'garden.reward_coupon10', descKey: 'garden.reward_coupon10_desc', cost: 60, value: 10 },
  { id: 'coupon25', emoji: '🎫', nameKey: 'garden.reward_coupon25', descKey: 'garden.reward_coupon25_desc', cost: 150, value: 25 },
  { id: 'platter', emoji: '🥗', nameKey: 'garden.reward_platter', descKey: 'garden.reward_platter_desc', cost: 260, value: 28 },
]

export const rewardById = (id: GardenRewardId): GardenRewardDef => gardenRewards.find((reward) => reward.id === id) ?? gardenRewards[0]

export interface GardenTaskDef {
  id: GardenTaskId
  labelKey: string
  target: number
  reward: number
}

export const gardenTasks: GardenTaskDef[] = [
  { id: 'water', labelKey: 'garden.task_water', target: 3, reward: 10 },
  { id: 'harvest', labelKey: 'garden.task_harvest', target: 2, reward: 20 },
  { id: 'redeem', labelKey: 'garden.task_redeem', target: 1, reward: 10 },
]
