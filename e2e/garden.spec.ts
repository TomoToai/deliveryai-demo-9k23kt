import { test, expect, type Page } from '@playwright/test'

const GARDEN_STORAGE_KEY = 'garden-state-v1'

const todayKey = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** 预置菜园本地状态，覆盖成长中/成熟/已兑换权益等场景，避免用例等待真实生长时间。 */
async function seedGarden(page: Page, overrides: Record<string, unknown> = {}) {
  const state = {
    version: 1,
    points: 60,
    plots: [null, null, null, null, null, null],
    harvestCounts: { lettuce: 0, tomato: 0, mushroom: 0, chili: 0 },
    daily: { date: todayKey(), water: 0, harvest: 0, redeem: 0, claimed: [] },
    benefits: [],
    ...overrides,
  }
  await page.addInitScript(({ key, data }) => {
    try {
      localStorage.setItem(key, JSON.stringify(data))
    } catch {
      // localStorage 不可用时忽略，用例将按空状态执行
    }
  }, { key: GARDEN_STORAGE_KEY, data: state })
}

test.describe('种菜小游戏 - 菜园', () => {
  test('GARDEN-001: 深链接直达菜园并展示 6 块地与核心模块', async ({ page }) => {
    await page.goto('/#/garden')
    await expect(page).toHaveURL(/#\/garden$/)
    await expect(page.getByRole('heading', { name: /等锅的时候，种点鲜蔬/ })).toBeVisible()
    await expect(page.getByRole('button', { name: '播种' })).toHaveCount(6)
    await expect(page.getByRole('heading', { name: '每日任务' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '作物图鉴' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '权益兑换' })).toBeVisible()
  })

  test('GARDEN-002: 播种并浇水后进入生长中且任务进度更新', async ({ page }) => {
    await page.goto('/#/garden')
    await page.getByRole('button', { name: '播种' }).first().click()
    await page.getByRole('button', { name: /生菜/ }).click()

    await expect(page.getByText('生长中').first()).toBeVisible()
    await expect(page.getByText('已浇水 0/2')).toBeVisible()

    await page.getByRole('button', { name: '浇水' }).first().click()
    await expect(page.getByText('浇水成功，生菜加速生长')).toBeVisible()
    await expect(page.getByText('已浇水 1/2')).toBeVisible()
    await expect(page.getByText('1/3').first()).toBeVisible()
  })

  test('GARDEN-003: 成熟作物可收获并获得积分与图鉴进度', async ({ page }) => {
    await seedGarden(page, {
      plots: [
        { cropId: 'lettuce', plantedAt: Date.now() - 10 * 60 * 1000, waterCount: 0 },
        null, null, null, null, null,
      ],
    })
    await page.goto('/#/garden')

    await expect(page.getByRole('button', { name: '收获' }).first()).toBeVisible()
    await page.getByRole('button', { name: '收获' }).first().click()

    await expect(page.getByText('收获生菜，获得 10 鲜蔬积分')).toBeVisible()
    await expect(page.getByText('已收获 1 次')).toBeVisible()
    await expect(page.getByText('已解锁 1/4')).toBeVisible()
  })

  test('GARDEN-004: 已兑换权益在结算页展示菜园抵扣', async ({ page }) => {
    await seedGarden(page, {
      benefits: [{ id: 'benefit-preview', rewardId: 'coupon10', redeemedAt: Date.now() }],
    })
    // preview=menu 预置 A08 桌台与购物车，便于直接走到结算
    await page.goto('/?preview=menu')
    await page.getByRole('button', { name: '确认并提交订单' }).click()
    await page.getByRole('button', { name: '去结账' }).click()

    await expect(page.getByText('菜园权益')).toBeVisible()
    await expect(page.getByText('-¥10.00')).toBeVisible()
    await expect(page.getByText('¥32.00', { exact: true })).toBeVisible()
  })
})
