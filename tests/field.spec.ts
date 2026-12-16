import { test, expect } from '@playwright/test'
import { Encounter, type Point3 } from '../src/game/encounter'
import { rifle } from '../src/game/devices'
import { Inventory } from '../src/game/inventory'
import { Mission } from '../src/game/mission'
import { createPlayer, tick } from '../src/game/physics'
import RAPIER from '@dimforge/rapier3d-compat'

const eye = { x: 0, y: 1.72, z: 22 }
const aim = { x: 0, y: 0, z: -1 }
const clear = (_: Point3, __: Point3, range: number) => range

test('solid occlusion blocks calibration and perception, including shots from the player capsule', async () => {
  await RAPIER.init()
  const player = createPlayer([[0, 2, 17, 8, 4, 1]])
  try {
    const state = new Encounter()
    expect(state.pulse(eye, aim, player.trace)).toBe('miss')
    expect(state.beamLength).toBeCloseTo(4.5)
    state.advance(tick, 0, { ...eye, z: 18 }, player.trace)
    expect(state.bots[0].state).toBe('patrol')
    state.advance(0.5, 1, { ...eye, z: 16 }, player.trace)
    expect(state.bots[0].state).toBe('pursue')
    expect(state.bots[0].z).toBeGreaterThan(10)
  } finally {
    player.dispose()
  }
})

test('nearest pod only, cooldown, partial reload, depletion and no duplicate sync', () => {
  const state = new Encounter(5, undefined, 3)
  state.bots[1].z = 0
  expect(state.pulse(eye, aim, clear)).toBe('hit')
  expect(state.pulse(eye, aim, clear)).toBeUndefined()
  expect(state.bots[1].remaining).toBe(2)
  state.advance(rifle.cycle, 0, eye, clear)
  expect(state.pulse(eye, aim, clear)).toBe('synced')
  expect(state.bots[0].state).toBe('synced')
  state.syncSupply({ energy: 2, reserve: 1, reloading: 0 })
  state.reload()
  state.advance(0.6, 0, eye, clear)
  state.reload()
  expect(state.pulse(eye, aim, clear)).toBeUndefined()
  state.advance(0.7, 1, eye, clear)
  expect([state.energy, state.reserve]).toEqual([3, 0])
  for (let i = 0; i < 3; i++) {
    state.advance(0.4, i, eye, clear)
    expect(state.pulse(eye, { ...aim, z: 1 }, clear)).toBe('miss')
  }
  state.reload()
  expect(state.reloading).toBe(0)
  expect(state.energy).toBe(0)
})

test('breaking contact cancels charge, sustained interference ends a mission', () => {
  const m = new Mission()
  const state = m.encounter
  const near = { ...eye, z: 14 }
  const wait = (frames: number, pos: Point3) => {
    for (let i = 0; i < frames; i++) state.advance(tick, i * tick, pos, clear)
  }
  wait(50, near)
  expect(state.bots[0].state).toBe('charging')
  wait(1, { ...eye, z: 30 })
  expect(state.bots[0].charge).toBe(0)
  wait(100, near)
  expect(state.shield).toBe(80)
  wait(550, { ...eye, z: 30 })
  expect(state.shield).toBeGreaterThan(80)
  wait(1600, near)
  expect(m.failed).toBe(true)
  wait(600, eye)
  expect(state.shield).toBe(0)
  m.tick(2, 8, 6, true)
  expect(m.battery).toBe(0)
})

test('inventory prevents row wrap, collisions and partial looting, then repacks without duplicating', () => {
  const bag = new Inventory()
  bag.add('battery', 'packs')
  expect(bag.move(0, 3)).toBe(false)
  expect(bag.move(0, 1)).toBe(false)
  expect(bag.move(0, 10)).toBe(true)
  expect(bag.move(2, -1)).toBe(false)
  expect(bag.add('battery', 'battery', 'battery', 'battery', 'packs', 'packs')).toBe(false)
  expect(bag.count('battery')).toBe(1)
  const m = new Mission('storm', { battery: 2, packs: 1 })
  m.tick(1, 8, 5, true)
  expect(m.takeAll()).toBe(true)
  m.closeContainer()
  m.bag.sort()
  expect(m.bag.move(6, 9)).toBe(true)
  expect(m.bag.move(7, 10)).toBe(true)
  // Four cells free, but no horizontal pair available until the user sorts.
  expect(m.bag.move(4, 5)).toBe(true)
  m.tick(1, -8, 5, true)
  expect(m.takeAll()).toBe(false)
  expect(m.container?.slots).toHaveLength(2)
  m.bag.sort()
  expect(m.takeAll()).toBe(true)
  m.closeContainer()
  expect([m.battery, m.packs]).toEqual([4, 3])
})

test('pulse, resupply, pause with grid, move and consume selected cargo, resume without a second withdrawal', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/#storm')
  await page.evaluate(() =>
    localStorage.setItem('northern07.stash.v1', JSON.stringify({ battery: 2, packs: 2 })),
  )
  await page.reload()
  const button = (name: string) =>
    page.getByRole('button', { name, exact: name.startsWith('空格') })
  await expect(button('进入行动')).toBeEnabled()
  await button('物资仓库').click()
  await button('携带电池').click()
  await button('携带暖包').click()
  await button('确认携带').click()
  await button('进入行动').click()
  const equipment = page.locator('.equipment')
  await expect(equipment).toContainText('30 / 270')
  // Click without moving the locked view away from the starting target.
  await page.mouse.down()
  await page.mouse.up()
  await expect(equipment).toContainText('29 / 270')
  await page.waitForTimeout(550)
  await page.keyboard.press('f')
  await expect(equipment).toContainText('1 / 5')
  await page.keyboard.press('r')
  await expect(equipment).toContainText('换弹中')
  await expect(equipment).toContainText('30 / 268')
  await page.keyboard.press('b')
  await expect(page.getByRole('dialog')).toContainText('3 / 12 格')
  await button('备用电池').click()
  await button('空格 4').click()
  await expect(page.getByRole('dialog')).toContainText('空间不足')
  await button('空格 5').click()
  await expect(button('空格 1')).toBeVisible()
  await button('一键整理').click()
  await expect(button('空格 1')).toHaveCount(0)
  await button('暖包').click()
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/backpack.jpg', quality: 92 })
  await button('使用暖包').click()
  await expect(page.getByRole('dialog')).toContainText('2 / 12 格')
  await page.keyboard.press('b')
  await expect(page.locator('.heat')).toContainText('90 s')
  await expect(equipment).toContainText('30 / 268')
  await expect(equipment).toContainText('1 / 5')
  await page.keyboard.press('Escape')
  await page.getByText('结束本次行动并返回主菜单').click()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('northern07.stash.v1')!)),
  ).toEqual({ battery: 1, packs: 1 })
  expect(errors).toEqual([])
})

test('shield depletion presents its own failure, then retry starts fresh', async ({ page }) => {
  await page.goto('/')
  await page.locator('.primary').click()
  await expect(page.locator('.field')).toBeVisible()
  await page.keyboard.down('w')
  await expect(page.locator('.warning')).toBeVisible()
  await page.keyboard.up('w')
  await expect(page.locator('.shield')).toContainText('80%')
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/interference.jpg', quality: 92 })
  await expect(page.locator('h1')).toHaveText('行动失败', { timeout: 40000 })
  await expect(page.locator('.briefing')).toContainText('护盾耗尽')
  await page.locator('.primary').click()
  await expect(page.locator('.shield')).toContainText('100%')
})

test('small windows show the correct low-temperature result at 90 seconds', async ({ page }) => {
  const start = new Date('2026-12-15T20:00:00+08:00')
  await page.setViewportSize({ width: 540, height: 360 })
  await page.clock.install({ time: start })
  await page.goto('/#rescue')
  await page.locator('.primary').click()
  await expect(page.locator('.heat')).toBeVisible()
  await page.clock.pauseAt(new Date(start.getTime() + 60000))
  // The simulation accepts at most 150 ms of elapsed time per render.
  for (let frame = 0; frame < 610; frame++) await page.clock.fastForward(150)
  await page.clock.resume()
  const reason = page.getByText(/保暖耗尽，行动中断/)
  await expect(reason).toBeVisible()
  await expect(reason).toContainText('01:30')
  await expect(reason).toContainText('护盾 100%')
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 960, height: 600 })
    await expect(page.locator('canvas')).toHaveJSProperty('width', 960)
    await page.screenshot({ path: 'docs/timeout.jpg', quality: 92 })
  }
})

test('walker moves, takes three pulses, shuts down, and no longer drains shields', () => {
  const state = new Encounter()
  const walker = state.bots.find((b) => b.walking)!
  const initial = walker.z
  state.advance(0.3, 0, eye, clear)
  expect(walker.z).not.toBe(initial)
  const origin = { x: walker.x, y: eye.y, z: walker.z + 2 }
  for (const result of ['hit', 'hit', 'synced']) {
    expect(state.pulse(origin, aim, clear)).toBe(result)
    state.advance(0.4, 1, origin, clear)
  }
  expect(walker.state).toBe('synced')
  expect(walker.down).toBeGreaterThan(0)
  expect(state.feedback).toContain('机器人已停机')
  expect(state.shield).toBe(100)
  state.switchTo(2)
  state.syncSupply({ energy: 0, reserve: 0, reloading: 0 })
  state.advance(3, 5, eye, clear)
  expect(state.energy).toBe(4)
})

test('returning the last task battery restores guidance, leaving the other cache intact', () => {
  const m = new Mission('rescue', { battery: 1, packs: 0 })
  m.tick(1, 0, -11, false)
  m.tick(1, 8, 6, true)
  const box = m.container!
  expect(m.bag.transfer(0, box, 4)).toBe(true)
  m.closeContainer()
  expect(m.step).toBe(0)
  expect(m.target.x).toBe(8)
  m.tick(1, 8, 6, true)
  expect(m.container?.count('battery')).toBe(2)
  expect(m.containers[0].count('battery')).toBe(1)
  expect(box.transfer(4, m.bag)).toBe(true)
  m.closeContainer()
  expect(m.step).toBe(1)
})
