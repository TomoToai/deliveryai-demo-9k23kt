import { test, expect, type Page } from '@playwright/test'

const GARDEN_STORAGE_KEY = 'garden-state-v1'

/** 本地日期 key（YYYY-MM-DD），offsetDays 用于构造跨天场景。 */
const dayKey = (offsetDays = 0) => {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** 预置菜园本地状态，覆盖成长中/成熟/已兑换权益等场景，避免用例等待真实生长时间。 */
async function seedGarden(page: Page, overrides: Record<string, unknown> = {}) {
  const state = {
    version: 1,
    points: 60,
    plots: [null, null, null, null, null, null],
    harvestCounts: { lettuce: 0, tomato: 0, mushroom: 0, chili: 0 },
    daily: { date: dayKey(), water: 0, harvest: 0, redeem: 0, claimed: [] },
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

/** 从预览菜单提交订单并进入结算页（预览态已绑定 A08 桌台并预置购物车）。 */
async function goToCheckout(page: Page) {
  await page.goto('/?preview=menu')
  await page.getByRole('button', { name: '确认并提交订单' }).click()
  await page.getByRole('button', { name: '去结账' }).click()
}

/** 结算页「应付合计」行，用于在多个同额金额中唯一定位最终应付。 */
const payableRow = (page: Page) => page.getByText('应付合计', { exact: true }).locator('xpath=..')

/** 菜园头图（鲜蔬积分/图鉴概览），页内第一个 section。 */
const gardenHero = (page: Page) => page.locator('section').first()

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
    await goToCheckout(page)

    await expect(page.getByText('菜园权益')).toBeVisible()
    await expect(page.getByText('-¥10.00')).toBeVisible()
    await expect(page.getByText('¥32.00', { exact: true })).toBeVisible()
  })

  test('GARDEN-005: 积分足够可兑换权益，积分不足时按钮禁用', async ({ page }) => {
    await page.goto('/#/garden')

    // 初始 60 积分：仅 ¥10 券（60 积分）可兑换，其余两档置灰
    await expect(page.getByRole('button', { name: '兑换' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: '积分不足' })).toHaveCount(2)

    await page.getByRole('button', { name: '兑换' }).click()

    await expect(page.getByText('兑换成功：¥10 菜品券')).toBeVisible()
    await expect(page.getByRole('button', { name: '积分不足' })).toHaveCount(3)
    // 权益进入「我的权益」：出现抵扣说明
    await expect(page.getByText('结算时将自动展示抵扣')).toBeVisible()
  })

  test('GARDEN-006: 每日任务达成可领取且不可重复领取', async ({ page }) => {
    await seedGarden(page, {
      daily: { date: dayKey(), water: 3, harvest: 0, redeem: 0, claimed: [] },
    })
    await page.goto('/#/garden')

    await page.getByRole('button', { name: '领取' }).click()

    await expect(page.getByText('任务奖励已领取，+10 积分')).toBeVisible()
    await expect(page.getByText('已领取', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '领取' })).toHaveCount(0)
    // 任务奖励发放：60 + 10
    await expect(gardenHero(page).getByText('70', { exact: true })).toBeVisible()
  })

  test('GARDEN-007: 播种进度刷新后保留，坏数据回退初始状态', async ({ page }) => {
    await page.goto('/#/garden')
    await page.getByRole('button', { name: '播种' }).first().click()
    await page.getByRole('button', { name: /生菜/ }).click()
    await expect(page.getByText('生长中').first()).toBeVisible()

    // 刷新后地块与作物保留
    await page.reload()
    await expect(page.getByText('生长中').first()).toBeVisible()
    await expect(page.getByText('已浇水 0/2')).toBeVisible()

    // 坏数据回退初始状态：6 块空地、60 积分、无生长中地块，页面不报错
    await page.evaluate((key) => localStorage.setItem(key, '{broken-json'), GARDEN_STORAGE_KEY)
    await page.reload()
    await expect(page.getByRole('button', { name: '播种' })).toHaveCount(6)
    await expect(gardenHero(page).getByText('60', { exact: true })).toBeVisible()
    await expect(page.getByText('生长中')).toHaveCount(0)
  })

  test('GARDEN-008: 跨天后每日任务重置且积分/图鉴/权益保留', async ({ page }) => {
    await seedGarden(page, {
      points: 90,
      harvestCounts: { lettuce: 1, tomato: 0, mushroom: 0, chili: 0 },
      daily: { date: dayKey(-1), water: 3, harvest: 2, redeem: 1, claimed: ['water', 'harvest', 'redeem'] },
      benefits: [{ id: 'benefit-cross-day', rewardId: 'coupon10', redeemedAt: Date.now() - 24 * 60 * 60 * 1000 }],
    })
    await page.goto('/#/garden')

    // 每日任务归零、领取状态清空
    await expect(page.getByText('0/3')).toBeVisible()
    await expect(page.getByText('0/2')).toBeVisible()
    await expect(page.getByText('0/1')).toBeVisible()
    await expect(page.getByText('已领取', { exact: true })).toHaveCount(0)

    // 积分、图鉴与已兑换权益保留
    await expect(gardenHero(page).getByText('90', { exact: true })).toBeVisible()
    await expect(page.getByText('已解锁 1/4')).toBeVisible()
    await expect(page.getByText('结算时将自动展示抵扣')).toBeVisible()
  })

  test('GARDEN-009: 中英文切换后菜园文案同步', async ({ page }) => {
    await page.goto('/#/garden')
    await expect(page.getByRole('heading', { name: '等锅的时候，种点鲜蔬。' })).toBeVisible()

    await page.getByRole('button', { name: '切换语言' }).click()
    await expect(page.getByRole('heading', { name: 'Plant something while the pot heats up.' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Plant' })).toHaveCount(6)
    await expect(page.getByRole('heading', { name: 'Daily Tasks' })).toBeVisible()

    await page.getByRole('button', { name: 'Switch language' }).click()
    await expect(page.getByRole('heading', { name: '等锅的时候，种点鲜蔬。' })).toBeVisible()
  })

  test('GARDEN-010: 未绑定桌台访问菜园地址回落首页', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/#\/home$/)

    // 首页态无桌台，手动切换到 #/garden 应被纠正回 #/home
    await page.evaluate(() => { window.location.hash = '#/garden' })
    await expect(page).toHaveURL(/#\/home$/)
    await expect(page.getByRole('button', { name: /A08/ }).first()).toBeVisible()
    await expect(page.getByRole('heading', { name: '等锅的时候，种点鲜蔬。' })).toHaveCount(0)
  })

  test('GARDEN-011: 无权益不展示抵扣行，权益超额时封顶且应付不低于 0', async ({ page }) => {
    // 无权益：结算金额与旧版一致，不出现「菜园权益」行
    await goToCheckout(page)
    await expect(page.getByText('菜园权益')).toHaveCount(0)
    await expect(payableRow(page).getByText('¥42.00', { exact: true })).toBeVisible()

    // 两张 ¥25 券面值合计 ¥50 超过小计 ¥42：抵扣封顶为 ¥42，应付 ¥0
    await seedGarden(page, {
      benefits: [
        { id: 'benefit-cap-1', rewardId: 'coupon25', redeemedAt: Date.now() },
        { id: 'benefit-cap-2', rewardId: 'coupon25', redeemedAt: Date.now() },
      ],
    })
    await goToCheckout(page)
    await expect(page.getByText('菜园权益')).toBeVisible()
    await expect(page.getByText('-¥42.00')).toBeVisible()
    await expect(payableRow(page).getByText('¥0.00', { exact: true })).toBeVisible()
  })

  test('GARDEN-012: 老人模式下菜园关键按钮可读可点击', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('elderly-mode', 'true')
      } catch {
        // localStorage 不可用时忽略，用例按常规模式执行
      }
    })
    await page.goto('/#/garden')

    await expect(page.locator('html')).toHaveClass(/elderly/)
    await expect(page.getByRole('button', { name: '播种' })).toHaveCount(6)

    await page.getByRole('button', { name: '播种' }).first().click()
    await expect(page.getByRole('heading', { name: '选择要种的作物' })).toBeVisible()
    await page.getByRole('button', { name: /生菜/ }).click()

    await expect(page.getByText('生长中').first()).toBeVisible()
    await expect(page.getByRole('button', { name: '浇水' }).first()).toBeVisible()
  })
})
