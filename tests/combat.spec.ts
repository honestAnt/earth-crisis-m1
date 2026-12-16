import { test, expect } from '@playwright/test'
import { Mission } from '../src/game/mission'
import { Encounter, type Point3 } from '../src/game/encounter'
import { tick } from '../src/game/physics'

const clear = (_: Point3, __: Point3, d: number) => d
const eye = { x: 0, y: 1.72, z: 22 }
const forward = { x: 0, y: 0, z: -1 }

test('armed walkers turn over time, fire after warning, and stay down after shutdown', () => {
  const state = new Encounter()
  const bot = state.bots[2]
  const origin = { ...eye, x: bot.x + 2.8, z: bot.z }
  bot.advance(tick, 0, origin, clear)
  expect(bot.yaw).toBeGreaterThan(0)
  expect(bot.yaw).toBeLessThan(0.2)
  expect(bot.state).toBe('charging')
  expect(bot.advance(2.1, 2.1, origin, clear)).toBe(true)
  expect(bot.flash).toBeGreaterThan(0)
  const z = bot.z
  for (let n = 0; n < 36; n++) bot.advance(tick, n * tick, origin, clear)
  expect(bot.z).not.toBe(z)
  expect(bot.x).toBeGreaterThanOrEqual(-4)
  origin.z = bot.z
  state.switchTo(1)
  expect(state.pulse(origin, { x: -1, y: 0, z: 0 }, clear)).toBe('synced')
  for (let n = 0; n < 120; n++) {
    if (bot.advance(tick, n * tick, origin, clear)) throw Error('shutdown attack')
  }
  expect([bot.down, bot.charge, bot.flash]).toEqual([1, 0, 0])
})

test('expansion encounters mix stationary, hovering and circling threats with occlusion', () => {
  const { bots } = new Mission('cargo').encounter
  for (const kind of ['turret', 'drone', 'fighter']) {
    const b = bots.find((bot) => bot.kind === kind)!
    const from = { x: b.x, z: b.z }
    const target = { x: b.x, y: 1.72, z: b.z + 4 }
    b.advance(tick, 0, target, clear)
    expect(b.charge, kind).toBeGreaterThan(0)
    b.advance(tick, tick, target, (_, dir) => (dir.y === 1 ? 2.8 : 0))
    expect(b.charge).toBe(0)
    if (kind === 'turret') expect({ x: b.x, z: b.z }).toEqual(from)
    if (kind === 'fighter') expect(b.x).toBeGreaterThan(from.x)
    if (kind === 'drone') expect(b.y).toBeGreaterThan(2)
  }
})

test('new loadouts keep separate magazines and spread can strike several targets', () => {
  const state = new Encounter(2)
  for (const slot of [4, 5, 6, 7, 8, 9]) {
    state.switchTo(slot)
    expect(state.energy + state.reserve).toBe(state.device.total)
    expect(state.discharge()).toBeTruthy()
    state.updateBank(2)
  }
  for (const slot of [4, 5, 6, 7, 8, 9]) {
    state.switchTo(slot)
    expect(state.energy + state.reserve).toBe(state.device.total! - 1)
  }
  state.switchTo(7)
  state.bots.forEach((bot, i) => {
    bot.z = 16
    bot.x = i ? 0.82 : -0.82
  })
  expect(state.pulse(eye, forward, clear)).toBe('synced')
  expect(state.bots.every((b) => !b.remaining)).toBe(true)
})

test('projectiles travel after swapping, hit groups, and respect solid cover', () => {
  for (const slot of [8, 9]) {
    const state = new Encounter(2)
    state.switchTo(slot)
    state.bots[1].x = 2
    state.bots[1].z = 10
    expect(state.pulse(eye, forward, clear)).toBe('launch')
    state.switchTo(0)
    state.advance(tick, 0, eye, clear)
    expect(state.projectiles).toHaveLength(1)
    if (slot === 9) expect(state.projectiles[0].pos.y).toBeGreaterThan(eye.y)
    const floor = (p: Point3, dir: Point3, d: number) => (dir.y < 0 ? Math.min(d, -p.y / dir.y) : d)
    for (let i = 1; i < 100 && !state.blast; i++) state.advance(tick, i * tick, eye, floor)
    expect(state.blast).toBeDefined()
    expect(state.bots.map((b) => b.remaining)).toEqual([0, 0])
  }
  const state = new Encounter(1)
  const wall = (p: Point3, dir: Point3, d: number) =>
    dir.z < 0 ? Math.min(d, (12 - p.z) / dir.z) : d
  state.switchTo(8)
  state.pulse(eye, forward, wall)
  for (let n = 0; n < 20; n++) state.advance(tick, n * tick, eye, wall)
  expect(state.blast?.point.z).toBeCloseTo(12.035)
  expect(state.bots[0].remaining).toBe(2)
})

test('number row and wheel select the new kit, RPG opens the central ice barrier', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#cargo')
  await page.locator('.primary').click()
  await expect(page.locator('.field')).toBeVisible()
  for (const [key, label] of [
    ['5', 'G36'],
    ['6', 'DP28'],
    ['7', '加特林'],
    ['8', '霰弹枪'],
    ['0', '手榴弹'],
    ['9', 'RPG'],
  ]) {
    await page.keyboard.press(key)
    await expect(page.locator('.kit-label')).toContainText(label)
    if (process.env.CAPTURE && key === '7')
      await page.screenshot({ path: 'docs/gatling.jpg', quality: 92 })
  }
  await page.keyboard.press('f')
  await expect(page.locator('.hit-feedback')).toContainText('通路已打开')
  await page.mouse.wheel(0, 100)
  await expect(page.locator('.kit-label')).toContainText('手榴弹')
  expect(errors).toEqual([])
})
