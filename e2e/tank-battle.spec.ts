import { expect, test } from '@playwright/test'

test.describe('钢铁前线坦克对战', () => {
  test('REQ-001: 玩家可以开始并暂停战斗', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: /进入钢铁前线/ })).toBeVisible()
    await expect(page.getByRole('button', { name: '开始战斗' })).toBeVisible()
    await expect(page.getByLabel('坦克战场')).toBeVisible()

    await page.getByRole('button', { name: '开始战斗' }).click()
    await expect(page.getByRole('heading', { name: /进入钢铁前线/ })).not.toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: '战斗已暂停' })).toBeVisible()
    await page.getByRole('button', { name: '继续战斗' }).click()
    await expect(page.getByRole('heading', { name: '战斗已暂停' })).not.toBeVisible()
  })

  test('REQ-002: 桌面端状态面板与操作说明完整', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByText('当前任务')).toBeVisible()
    await expect(page.getByText('清扫废弃工业区')).toBeVisible()
    await expect(page.getByText('装甲完整度')).toBeVisible()
    await expect(page.getByText('剩余敌军')).toBeVisible()
    await expect(page.getByText('WASD')).toBeVisible()
    await expect(page.getByText('点击 / 空格')).toBeVisible()
  })

  test('REQ-003: 移动端展示虚拟摇杆与开火键', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: '开始战斗' }).click()

    await expect(page.locator('.joystick')).toBeVisible()
    await expect(page.getByRole('button', { name: '开火' })).toBeVisible()
    await page.getByRole('button', { name: '开火' }).dispatchEvent('pointerdown')
    await page.getByRole('button', { name: '开火' }).dispatchEvent('pointerup')
  })
})
