import { test, expect } from '@playwright/test'
import { Mission } from '../src/game/mission'
import { Fleet, homePort, lighthouse, onDeck } from '../src/game/ocean'
import { tick } from '../src/game/physics'

test('each vehicle accelerates, steers, stops, and can park safely', () => {
  for (const i of [0, 1, 2, 3]) {
    const fleet = new Fleet()
    const v = fleet.all[i]
    const start = { ...v }
    expect(fleet.board(v)).toBe(v)
    for (let k = 0; k < 34; k++) fleet.drive(tick, 0.25, 1, i === 2 ? 1 : 0)
    expect(v.yaw).not.toEqual(start.yaw)
    expect(v.speed).toBeGreaterThan(2)
    expect(Math.abs(v.z - start.z)).toBeGreaterThan(1)
    expect(fleet.disembark()).toBeUndefined()
    for (let k = 0; k < 90; k++) fleet.drive(tick, 0, 0, 0)
    if (i === 2) {
      expect(v.y).toBeGreaterThan(4)
      expect(fleet.disembark()).toBeUndefined()
      for (let k = 0; k < 90; k++) fleet.drive(tick, 0, 0, -1)
    }
    if (i === 3) {
      for (let k = 0; k < 90; k++) fleet.drive(tick, 0, -1, 0)
    }
    expect(v.speed).toBe(0)
    expect(onDeck(fleet.disembark()!)).toBe(true)
  }
})

test('ships cannot cross land, cars stay on the deck, planes can cross the channel but must land', () => {
  const fleet = new Fleet()
  const car = fleet.board({ x: 0, z: 22 })!
  for (let i = 0; i < 360; i++) fleet.drive(tick, 0, 1, 0)
  expect(car.z).toBeGreaterThan(62)
  expect(car.z).toBeLessThan(66)
  expect(fleet.disembark()).toBeTruthy()
  const plane = fleet.board({ x: -17, z: 25 })!
  for (let i = 0; i < 60; i++) fleet.drive(tick, 0, 0, 1)
  for (let i = 0; i < 110; i++) fleet.drive(tick, 0, 1, 0)
  for (let i = 0; i < 85; i++) fleet.drive(tick, 0, 0, -1)
  expect(plane.z).toBeLessThan(0)
  expect(plane.y).toBeGreaterThanOrEqual(2)
  expect(fleet.disembark()).toBeUndefined()
  for (let i = 0; i < 150 && plane.z > -56; i++) fleet.drive(tick, 0, 1, 0)
  for (let i = 0; i < 70; i++) fleet.drive(tick, 0, 0, -1)
  expect(plane.y).toBe(0)
  expect(fleet.disembark()!.z).toBeLessThan(-52)
  const ship = fleet.board({ x: 0, z: 8.5 })!
  for (let i = 0; i < 400; i++) fleet.drive(tick, 0, 1, 0)
  expect(ship.z).toBeCloseTo(-48, 0)
  expect(fleet.disembark()!.z).toBeLessThan(-52)
})

test('ocean route requires on-foot interaction and extraction', () => {
  const m = new Mission('ocean')
  m.riding = true
  m.tick(2, lighthouse.x, lighthouse.z, true)
  expect(m.step).toBe(0)
  m.riding = false
  m.tick(2, lighthouse.x, lighthouse.z, true)
  expect(m.step).toBe(1)
  m.riding = true
  m.tick(4, homePort.x, homePort.z, false)
  expect(m.complete).toBe(false)
  m.riding = false
  m.tick(3, homePort.x, homePort.z, false)
  expect(m.complete).toBe(true)
})

test('ocean menu, live map, road driving and boat to lighthouse', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  await page.goto('/')
  await page.getByRole('button', { name: /扩展区/ }).click()
  await page.getByRole('button', { name: /远海灯塔/ }).click()
  await page.locator('.primary').click()
  await expect(page.locator('.embark')).toContainText('汽车')
  await page.keyboard.down('Tab')
  await expect(page.locator('.ocean-plan')).toContainText('飞机')
  await page.keyboard.up('Tab')
  await page.keyboard.press('v')
  await expect(page.locator('.drive-panel')).toContainText('汽车')
  await page.keyboard.press('Escape')
  await page.locator('.primary').click()
  await expect(page.locator('.drive-panel')).toContainText('汽车')
  await page.keyboard.press('v')
  await expect(page.locator('.equipment')).toBeVisible()
  await page.reload()
  await page.locator('.primary').click()
  await expect(page.locator('.field')).toBeVisible()
  await page.keyboard.down('w')
  await expect(page.locator('.embark')).toContainText('轮船')
  await page.keyboard.up('w')
  await page.keyboard.press('v')
  await expect(page.locator('.drive-panel')).toContainText('轮船')
  await page.keyboard.down('w')
  await expect(page.locator('.location')).toContainText(/N (1|2)\d/)
  await expect(page.locator('.notice')).toContainText('已靠岸')
  await page.keyboard.up('w')
  await page.keyboard.press('v')
  await expect(page.locator('.equipment')).toBeVisible()
  await page.keyboard.down('w')
  await expect(page.locator('.prompt')).toContainText('重启灯塔')
  await page.keyboard.up('w')
  await page.keyboard.down('e')
  await expect(page.locator('aside')).toContainText('返回南港')
  await page.keyboard.up('e')
  await page.keyboard.down('s')
  await expect(page.locator('.embark')).toContainText('轮船')
  await page.keyboard.up('s')
  await page.keyboard.press('v')
  await expect(page.locator('.drive-panel')).toContainText('轮船')
  await page.keyboard.down('s')
  await expect(page.locator('.notice')).toContainText('已靠岸', { timeout: 25000 })
  await page.keyboard.up('s')
  await page.keyboard.press('v')
  await expect(page.locator('.equipment')).toBeVisible()
  await page.keyboard.down('s')
  await expect(page.locator('.location')).toContainText(/N -4[4-6]/)
  await page.keyboard.up('s')
  await page.keyboard.down('d')
  await expect(page.locator('.prompt')).toContainText('正在撤离')
  await page.keyboard.up('d')
  await expect(page.locator('h1')).toHaveText('撤离成功')
  expect(errors).toEqual([])
})

test('walk to the aircraft, take off, descend, then leave the cockpit', async ({ page }) => {
  await page.goto('/#ocean')
  await page.locator('.primary').click()
  await expect(page.locator('.field')).toBeVisible()
  await page.keyboard.down('s')
  await expect(page.locator('.location')).toContainText(/N -2[6-9]/)
  await page.keyboard.up('s')
  await page.keyboard.down('a')
  await expect(page.locator('.embark')).toContainText('飞机')
  await page.keyboard.up('a')
  await page.keyboard.press('v')
  const panel = page.locator('.drive-panel')
  await expect(panel).toContainText('飞机')
  await page.keyboard.down('Space')
  await expect(panel).toContainText(/高度 1\d/)
  await page.keyboard.up('Space')
  await page.keyboard.press('v')
  await expect(page.locator('.notice')).toContainText('降落')
  await page.keyboard.down('c')
  await expect(panel).toContainText('高度 0')
  await expect(page.locator('.field')).toHaveAttribute('data-height', '0.00')
  await page.keyboard.up('c')
  await page.keyboard.press('v')
  await expect(page.locator('.equipment')).toBeVisible()
})

test.describe('mobile port', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })
  test('touch stance and vehicle controls', async ({ page }) => {
    await page.goto('/#ocean')
    await page.locator('.primary').tap()
    for (const name of ['蹲伏', '趴下']) {
      const button = page.getByRole('button', { name, exact: true })
      await button.tap()
      await expect(button).toHaveAttribute('aria-pressed', 'true')
    }
    await page.getByRole('button', { name: '驾驶' }).tap()
    await expect(page.locator('.drive-panel')).toContainText('汽车')
    await page.getByRole('button', { name: '离开' }).tap()
    await expect(page.locator('.equipment')).toBeVisible()
  })
})
