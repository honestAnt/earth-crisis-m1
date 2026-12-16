import RAPIER from '@dimforge/rapier3d-compat'
import { createPlayer } from '../src/game/physics'
import { depotLadders, yardLadders } from '../src/game/ladders'
import { outpost, outpostFloor } from '../src/game/yard'

import { test, expect } from '@playwright/test'
import { Scene, Vector3 } from 'three'
import { Encounter } from '../src/game/encounter'
import { tracers } from '../src/game/world/tracers'

test('world trails advance to the first obstruction and expire independently', () => {
  const scene = new Scene()
  const trails = tracers(scene)
  const kit = new Encounter(0)
  kit.switchTo(7)
  const origin = new Vector3()
  kit.pulse(origin, new Vector3(0, 0, -1), () => 8)
  expect(kit.spreadEnds).toHaveLength(8)
  for (const end of kit.spreadEnds) {
    expect(end.length()).toBeCloseTo(8)
    trails.emit(origin, end, 1, 0xffffff)
  }
  origin.x = 99
  trails.update(1.12)
  expect(scene.children.filter((m) => m.visible)).toHaveLength(8)
  expect(scene.children[0].position.z).toBeLessThan(-2)
  expect(scene.children[0].position.length() + scene.children[0].scale.z).toBeCloseTo(8)
  trails.update(1.2)
  expect(scene.children.some((m) => m.visible)).toBe(false)
  trails.reset()
  trails.update(1.12)
  expect(scene.children.some((m) => m.visible)).toBe(false)
})

test('low poses slow movement, preserve floor contact and block standing under cover', async () => {
  await RAPIER.init()
  const p = createPlayer([
    [0, -1, 0, 60, 2, 60],
    [0, 1.2, 18, 4, 0.6, 4],
  ])
  p.changeStance('crouch')
  let pos = p.move(0, -1, true, false)
  expect(pos.y + p.eyeOffset).toBeCloseTo(1.14)
  expect(22 - pos.z).toBeCloseTo(3.1 / 60)
  p.changeStance('prone')
  for (let n = 0; n < 145; n++) pos = p.move(0, -1, true, false)
  expect(pos.y + p.eyeOffset).toBeCloseTo(0.52)
  expect(pos.z).toBeCloseTo(18.25, 1)
  expect(p.changeStance('stand')).toBe(false)
  expect(p.changeStance('crouch')).toBe(false)
  expect(p.stamina).toBe(100)
  for (let n = 0; n < 130; n++) p.move(0, -1, false, false)
  expect(p.changeStance('stand')).toBe(true)
  p.dispose()
})

test('climb onto the depot and yard decks using physical movement', async () => {
  await RAPIER.init()
  for (const l of [depotLadders[0], yardLadders[0]]) {
    const p =
      l.height === 4
        ? createPlayer(outpostFloor, outpost, yardLadders)
        : createPlayer(
            [
              [0, -1, 0, 80, 2, 80],
              [l.x, 1.4, l.z - 2, 5, 2.8, 4],
            ],
            [],
            depotLadders,
          )
    p.reset({ x: l.x, y: 0.93, z: l.z + 1 })
    expect(p.canClimb).toBe(true)
    p.move(0, 0, false, true)
    expect(p.climbing).toBe(true)
    for (let i = 0; i < 150; i++) p.move(0, 0, false, false)
    const pos = p.move(0, 0, false, false)
    expect(pos.y).toBeCloseTo(l.height + 0.93, 1)
    expect(pos.z).toBeLessThan(l.z)
    expect(p.climbing).toBe(false)
    p.dispose()
  }
})

test('solo stance toggles with keys', async ({ page }) => {
  await page.goto('/')
  await page.locator('.primary').click()
  const location = page.locator('.location')
  await expect(location).toBeVisible()
  for (const [key, label] of [
    ['c', '蹲伏'],
    ['z', '趴下'],
  ]) {
    await page.keyboard.press(key)
    await expect(location).toContainText(label)
    await page.keyboard.press(key)
    await expect(location).not.toContainText(label)
  }
})

test('a burst produces short and delayed Web Audio layers through a compressor', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const events: number[] = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      if (duration !== undefined) events.push(duration)
      return start.call(this, when, offset, duration)
    }
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value: function (...args: unknown[]) {
        if (this instanceof DynamicsCompressorNode)
          document.documentElement.dataset.compressed = 'yes'
        return Reflect.apply(connect, this, args)
      },
    })
    Object.assign(window, { effects: events })
  })
  await page.goto('/#ocean')
  await page.locator('.primary').click()
  await expect(page.locator('.field')).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.locator('.charge')).toContainText('29 / 270')
  await expect(page.locator('html')).toHaveAttribute('data-compressed', 'yes')
  const lengths = await page.evaluate(() => Reflect.get(window, 'effects'))
  expect(lengths).toEqual(expect.arrayContaining([0.048, 0.14, 0.31, 0.58]))
})
