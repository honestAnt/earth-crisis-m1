import { expect, test } from '@playwright/test'
import { Mission } from '../src/game/mission'
import { Navigation } from '../src/game/navigation'
import {
  freight,
  expandedCaches,
  hitBlock,
  outpost,
  outpostFloor,
  cabins,
  tunnel,
  lookout,
  drops,
  hub,
  towers,
  switches,
  north,
  south,
  power,
  type Point,
} from '../src/game/yard'
import { createPlayer } from '../src/game/physics'
import RAPIER from '@dimforge/rapier3d-compat'
function act(m: Mission, p: Point) {
  m.tick(1.6, p.x, p.z, true, 3)
}
test('freight can leave and retake records, upload and exit', () => {
  const m = new Mission('cargo')
  for (const c of freight) {
    act(m, c)
    expect(m.takeAll()).toBe(true)
    m.closeContainer()
  }
  expect(m.step).toBe(2)
  act(m, freight[0])
  m.bag.transfer(0, m.container!)
  m.closeContainer()
  expect(m.step).toBe(1)
  act(m, freight[0])
  m.takeAll()
  m.closeContainer()
  act(m, hub)
  expect(m.bag.count('record')).toBe(0)
  m.tick(3, 0, south.z, false)
  expect(m.complete).toBe(true)
})
test('every tower pair, either coolant closure and escort', () => {
  for (let i = 0; i < 3; i++) {
    const m = new Mission('wind')
    act(m, towers[i])
    act(m, towers[(i + 1) % 3])
    act(m, power)
    m.tick(3, 0, south.z, false)
    expect(m.complete).toBe(true)
  }
  for (const i of [0, 1]) {
    const m = new Mission('coolant')
    act(m, switches[i])
    act(m, switches[1 - i])
    act(m, hub)
    const exit = i === 0 ? south : north
    expect(m.target).toEqual(exit)
    for (let k = 0; k < 900; k++) m.tick(1 / 60, 0, exit.z, false)
    expect(m.complete).toBe(true)
  }
})
test('destruction updates player collision and bot navigation, and all sites are reachable', async () => {
  await RAPIER.init()
  const m = new Mission('cargo')
  const p = createPlayer(outpostFloor, outpost)
  try {
    const nav = new Navigation(m.integrity)
    p.sync(m.integrity, '')
    for (const site of [...expandedCaches, ...switches, hub, power, north, south, ...towers]) {
      const path = nav.route({ x: 0, z: 22 }, site)
      const end = path.at(-1)!
      expect(Math.hypot(site.x - end.x, site.z - end.z)).toBeLessThan(6)
    }
    expect(nav.free(0, 6)).toBeFalsy()
    const origin = { x: 0, y: 1.7, z: 22 },
      aim = { x: 0, y: 0, z: -1 }
    expect(p.trace(origin, aim, 25)).toBeCloseTo(15.5)
    hitBlock(outpost, m.integrity, { ...origin, z: 6.5 }, 3)
    p.sync(m.integrity, '')
    nav.refresh(m.integrity, '')
    expect(p.trace(origin, aim, 25)).toBe(25)
    expect(nav.free(0, 6)).toBeTruthy()
  } finally {
    p.dispose()
  }
})
test('new chapter menu, break ice, open route, see regional map', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('button', { name: /扩展区/ }).click()
  await page.getByRole('button', { name: /冰封货场/ }).click()
  await page.locator('.primary').click()
  await expect(page.locator('aside')).toContainText('记录模块')
  await page.keyboard.press('2')
  await page.keyboard.press('f')
  await expect(page.locator('.hit-feedback')).toContainText('通路已打开')
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/expansion.jpg' })
  await page.keyboard.down('Tab')
  await expect(page.locator('.large-plan')).toBeVisible()
  await expect(page.locator('.large-plan')).toContainText('地道')
  await expect(page.locator('.map-key')).toContainText('战斗机')
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/outpost-map.jpg', quality: 92 })
  await page.keyboard.up('Tab')
  expect(errors).toEqual([])
})

test('physical controller can climb each tower without jumping', async () => {
  await RAPIER.init()
  for (const [i, tower] of towers.entries()) {
    const offset = tower.z + 14 - 22
    const translated = outpost.map((b) => {
      const [x, y, z, w, h, d] = b.shape
      return { ...b, shape: [x - tower.x, y, z - offset, w, h, d] as typeof b.shape }
    })
    const player = createPlayer([[0, -0.5, 0, 200, 1, 200]], translated)
    try {
      player.sync(new Mission('wind').integrity, '')
      let p = player.move(0, 0, false, false)
      for (let n = 0; n < 180; n++) p = player.move(0, -1, false, false)
      expect(p.y, 'tower ' + i).toBeGreaterThan(0.18 * (4 + 3 * i) + 0.82)
      expect(Math.abs(p.z + offset - tower.z)).toBeLessThan(3)
    } finally {
      player.dispose()
    }
  }
})

test('all expansion robots spawn in open cells, search last contact and resume patrol', () => {
  const m = new Mission('coolant')
  const { nav, bots } = m.encounter
  expect(bots).toHaveLength(16)
  for (const b of bots) expect(nav!.free(b.x, b.z), [b.x, b.z].join(',')).toBeTruthy()
  const probe = bots[0]
  const eye = { x: probe.x, y: 1.72, z: probe.z + 7 }
  probe.advance(1 / 60, 0, eye, (_, __, range) => range, nav, bots)
  expect(probe.state).toBe('pursue')
  probe.advance(1 / 60, 0, eye, () => 0, nav, bots)
  expect(probe.state).toBe('search')
  for (let frame = 1; frame <= 600; frame++) {
    probe.advance(1 / 60, frame / 60, eye, () => 0, nav, bots)
    if (!nav!.free(probe.x, probe.z)) throw Error('走进障碍')
  }
  expect(probe.state).toBe('patrol')
})

test('Rapier walks 04–06 from spawn to extraction with either gate and intact or broken ice', async () => {
  await RAPIER.init()
  for (const op of ['cargo', 'wind', 'coolant'] as const)
    for (const reverse of [false, true]) {
      const mission = new Mission(op)
      const player = createPlayer(outpostFloor, outpost)
      try {
        if (reverse) hitBlock(outpost, mission.integrity, { x: 0, y: 1.7, z: 6.5 }, 3)
        const nav = mission.encounter.nav!
        function sync() {
          player.sync(mission.integrity, mission.closed)
          nav.refresh(mission.integrity, mission.closed)
        }
        sync()
        let position = player.move(0, 0, false, false)
        function move(x = 0, z = 0, interact = false) {
          position = player.move(x, z, false, false)
          mission.tick(1 / 60, position.x, position.z, interact, position.y)
        }
        function drive(goal: Point) {
          for (let i = 0; i < 210; i++) {
            const x = goal.x - position.x,
              z = goal.z - position.z,
              length = Math.hypot(x, z)
            if (length < 0.11) return
            move(x / length, z / length)
          }
          throw Error(op + ' blocked ' + JSON.stringify({ position, goal }))
        }
        function visit(site: Point, stairs = false) {
          const start = stairs ? { x: site.x, z: site.z + 14 } : site
          for (const waypoint of nav.route(position, start)) drive(waypoint)
          if (stairs) drive({ x: site.x, z: site.z + 1.65 })
          const step = mission.step
          for (let n = 0; n < 100 && mission.step === step && !mission.container; n++)
            move(0, 0, true)
          if (mission.container) {
            expect(mission.takeAll()).toBeTruthy()
            mission.closeContainer()
          }
          expect(mission.step, op + JSON.stringify(position)).toBe(step + 1)
          if (stairs) drive(start)
          sync()
        }
        const sites = op === 'wind' ? towers.slice(0, 2) : op === 'cargo' ? freight : switches
        for (const site of reverse ? [...sites].reverse() : sites) visit(site, op === 'wind')
        visit(op === 'wind' ? power : hub)
        for (const waypoint of nav.route(position, mission.target)) drive(waypoint)
        for (let n = 0; n < 960 && !mission.complete; n++) move()
        expect(mission.complete).toBeTruthy()
      } finally {
        player.dispose()
      }
    }
})

test('Rapier traverses the tunnel in both directions, climbs the lookout and enters both cabins', async () => {
  await RAPIER.init()
  const m = new Mission('cargo')
  const player = createPlayer(outpostFloor, outpost)
  player.sync(m.integrity, '')
  let pos = player.move(0, 0, false, false)
  function walk(x: number, z: number) {
    for (let i = 0; i < 800; i++) {
      const distance = Math.hypot(x - pos.x, z - pos.z)
      if (distance < 0.1) return
      pos = player.move((x - pos.x) / distance, (z - pos.z) / distance, false, false)
      m.tick(1 / 60, pos.x, pos.z, false, pos.y)
    }
    throw Error(JSON.stringify({ pos, x, z }))
  }
  try {
    walk(0, 31)
    walk(tunnel.x, 31)
    walk(tunnel.x, -4)
    expect(pos.y).toBeCloseTo(0.93 - tunnel.depth, 1)
    expect(m.encounter.barrier).toBeGreaterThan(11)
    expect(player.trace(pos, { x: 0, y: 1, z: 0 }, 5)).toBeLessThan(2)
    walk(tunnel.x, -32)
    expect(pos.y).toBeCloseTo(0.93, 1)
    walk(tunnel.x, 31)
    expect(pos.y).toBeCloseTo(0.93, 1)
    walk(cabins[0].x, 31)
    m.encounter.shield = 25
    walk(cabins[0].x, cabins[0].z)
    expect(m.encounter.shield).toBe(70)
    walk(cabins[0].x, 32)
    walk(lookout.x, 32)
    walk(lookout.x, lookout.z)
    expect(pos.y).toBeCloseTo(lookout.height + 0.93, 1)
    expect(m.encounter.reserve).toBe(300)
    walk(lookout.x, 32)
    for (const node of m.encounter.nav!.route(pos, cabins[1])) walk(node.x, node.z)
    expect(m.encounter.reserve).toBe(330)
  } finally {
    player.dispose()
  }
})

test('pickups require the right floor, last for one round and respect shield capacity', () => {
  const m = new Mission('cargo')
  for (const d of drops.slice(0, 3)) m.tick(1, d.x, d.z, false)
  expect(m.taken.some(Boolean)).toBe(false)
  const d = drops[0]
  m.tick(1, d.x, d.z, false, d.y + 0.93)
  const state = m.encounter
  const turret = state.bots.find((bot) => bot.kind === 'turret')!
  const eye = { x: turret.x, y: 1.72, z: turret.z + 2 }
  const clear = (_: unknown, __: unknown, d: number) => d
  state.advance(2.2, 1, eye, clear)
  expect(state.shield).toBe(100)
  state.advance(12, 13, eye, clear)
  expect(state.shield).toBeLessThan(100)
  m.tick(1, d.x, d.z, false, d.y + 0.93)
  expect(state.barrier).toBe(0)
  expect(new Mission('cargo').taken[0]).toBe(false)
})
