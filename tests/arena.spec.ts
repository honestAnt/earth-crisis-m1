import { test, expect } from '@playwright/test'
import WebSocket from 'ws'
import { once } from 'node:events'
import { host } from '../server/host'
import { Arena, idle, protocol, type ChatMessage, type Snapshot } from '../src/game/arena'
import { court } from '../src/game/yard'

test('team changes require permission and fresh readiness, with owner swaps at capacity', () => {
  const game = new Arena()
  for (const id of ['owner', 'a', 'b', 'c']) game.add(id, id)
  const { players } = game.state
  const teams = () => players.map((p) => p.team)
  players.forEach((p) => (p.ready = true))
  game.setTeam('a', 'b', 1)
  game.setTeam('a', 'a', 0)
  game.setTeam('owner', 'owner', 1)
  expect(teams()).toEqual([0, 1, 0, 1])
  expect(players.every((p) => p.ready)).toBe(true)
  game.setTeam('owner', 'c', 0)
  expect(teams()).toEqual([0, 1, 1, 0])
  expect(players.every((p) => !p.ready)).toBe(true)
  players.forEach((p) => (p.ready = true))
  expect(game.start()).toBe(true)
  game.setTeam('owner', 'a', 0)
  expect(teams()).toEqual([0, 1, 1, 0])
})

test('a duo can cooperate against a guard and then play against one another', () => {
  const game = new Arena()
  const s = game.state
  game.add('owner', '白夜')
  s.players[0].ready = true
  expect(game.start()).toBe(false)
  game.add('guest', '北极星')
  game.setTeam('guest', 'guest', 0)
  s.players.forEach((p) => (p.ready = true))
  expect(game.start()).toBe(true)
  const [a, b, guard] = s.players
  expect(guard.bot).toBe(true)
  expect(a.team).toBe(b.team)
  expect(a.x).not.toBe(b.x)
  for (let i = 0; i < 360; i++) game.tick()
  expect(s.score[1]).toBeGreaterThan(0)
  a.z = 0
  for (let i = 0; i < 60; i++) game.tick()
  expect(s.control).toBe(2)
  expect(a.shield).toBeLessThan(100)
  guard.delay = 180
  s.score[0] = 99
  for (let i = 0; i < 60; i++) game.tick()
  expect(s.winner).toBe(0)
  game.reset()
  expect(s.players).toHaveLength(2)
  game.setTeam('owner', 'guest', 1)
  s.players.forEach((p) => (p.ready = true))
  expect(game.start()).toBe(true)
  expect(s.players.map((p) => p.team)).toEqual([0, 1])
})

test('authoritative arena resolves cover, shield, respawn, contention, overtime and stale movement', () => {
  const game = new Arena()
  const s = game.state
  game.add('blue', 'A')
  game.add('red', 'B')
  expect(game.start()).toBe(false)
  game.setAmmo('red', 1)
  game.setAmmo('blue', -1)
  expect(s.ammo).toBe(300)
  game.setAmmo('blue', 45)
  s.players.forEach((p) => (p.ready = true))
  expect(game.start()).toBe(true)
  const [blue, red] = s.players
  game.setAmmo('blue', 100)
  expect([blue.energy, blue.reserve]).toEqual([30, 15])
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.tick()
  }
  const fire = (seq: number) => {
    game.accept(blue.id, { ...idle, seq, slot: 1, fire: true })
    game.tick()
  }
  game.accept(red.id, { ...idle, seq: 1, slot: 8 })
  game.tick()
  expect(red.slot).toBe(0)
  blue.x = 2
  fire(1)
  expect(s.hp[court.find((b) => b.kind === 'crate' && b.shape[0] === 2)!.id]).toBe(0)
  blue.x = 0
  run(70)
  fire(2)
  expect(red.shield).toBe(40)
  run(70)
  fire(3)
  expect(red.shield).toBe(0)
  run(180)
  expect(red.shield).toBe(100)
  expect([red.energy, red.reserve]).toEqual([30, 15])
  game.accept(red.id, { ...idle, seq: 20, z: 1 })
  game.accept(red.id, { ...idle, seq: 18, z: -1 })
  run(120)
  expect(red.z).toBeCloseTo(-22 + (23 * 5.5) / 60)
  blue.z = red.z = 0
  run(18000 - s.ticks)
  expect(s.phase).toBe('play')
  expect(s.control).toBe(2)
  red.z = -20
  run(60)
  expect(s.score).toEqual([1, 0])
  expect(s.reason).toBe('加赛决胜')
})

test('four sockets run three rounds with rejoin, team caps, rejected joins and owner exit', async () => {
  const h = await host(0)
  function open(token?: string, code = h.code, v = protocol) {
    const ws = new WebSocket('ws://127.0.0.1:' + h.port + '/play')
    const peer = {
      ws,
      id: '',
      token: '',
      messages: [] as ChatMessage[],
      limits: 0,
      chat: (text: unknown, channel = 'all') =>
        ws.send(JSON.stringify({ type: 'chat', text, channel, name: '其他人', id: 'fake', team: 1 })),
      send: (type: string) => ws.send(JSON.stringify({ type })),
      state: undefined as Snapshot | undefined,
    }
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'join', code, protocol: v, token, name: '北境' })),
    )
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString())
      if (m.type === 'hello') {
        peer.id = m.id
        peer.token = m.token
      } else if (m.type === 'state') peer.state = m
      else if (m.type === 'chat') peer.messages.push(m)
      else if (m.type === 'chatLimit') peer.limits++
    })
    return peer
  }
  try {
    for (const [connect, reason] of [
      [() => open('', h.code, 0), '版本不匹配'],
      [() => open('', 'bad'), '房间码不正确'],
    ] as const) {
      const peer = connect()
      expect((await once(peer.ws, 'close'))[1].toString()).toBe(reason)
    }
    const peers: ReturnType<typeof open>[] = []
    for (let i = 0; i < 4; i++) {
      const p = open()
      await expect.poll(() => p.id).toBeTruthy()
      peers.push(p)
    }
    const owner = peers[0]
    owner.chat('大厅消息')
    expect((await once(open().ws, 'close'))[1].toString()).toBe('房间已满')
    peers[1].ws.send(JSON.stringify({ type: 'team', id: peers[1].id, team: 0 }))
    for (let round = 1; round <= 3; round++) {
      for (const p of peers) p.send('ready')
      await expect.poll(() => owner.state?.players.filter((p) => p.ready).length).toBe(4)
      expect(owner.state?.players.map((p) => p.team)).toEqual([0, 1, 0, 1])
      owner.send('start')
      await expect.poll(() => peers.every((p) => p.state?.phase === 'play')).toBe(true)
      expect(owner.state?.score).toEqual([0, 0])
      if (round === 1) {
        owner.chat('   ')
        owner.chat(null)
        owner.chat('a'.repeat(121))
        owner.chat('未知频道', 'other')
        owner.chat('  一起\n集合  ', 'team')
        owner.chat('大家好')
        owner.chat('出发')
        owner.chat('超出频率')
        await expect.poll(() => owner.limits).toBe(1)
        await expect.poll(() => peers.every((p) => p.messages.at(-1)?.text === '出发')).toBe(true)
        expect(peers.map((p) => p.messages.length)).toEqual([3, 2, 3, 2])
        expect(peers[2].messages[0]).toMatchObject({
          name: '北境', id: owner.id, team: 0, channel: 'team', text: '一起 集合',
        })
        expect(peers[1].messages.map((m) => m.text)).toEqual(['大家好', '出发'])
        expect(peers[3].messages).toEqual(peers[1].messages)
      }
      const state = h.game.state
      const guest = peers[1]
      const block = Object.keys(state.hp)[0]
      expect(state.hp[block]).toBeGreaterThan(0)
      state.hp[block] = 0
      guest.ws.terminate()
      await expect.poll(() => state.players[1].connected).toBe(false)
      peers[1] = open(guest.token)
      await expect.poll(() => peers[1].id).toBe(guest.id)
      expect(peers[1].state?.hp[block]).toBe(0)
      expect(state.players).toHaveLength(4)
      state.players[0].z = 0
      state.score[0] = 99
      await expect
        .poll(() =>
          peers.every(
            (p) => p.state?.phase === 'end' && p.state.winner === 0 && p.state.round === round,
          ),
        )
        .toBe(true)
      owner.send('again')
      await expect.poll(() => peers.every((p) => p.state?.phase === 'lobby')).toBe(true)
    }
    owner.send('leave')
    expect((await once(peers[2].ws, 'close'))[1].toString()).toBe('房主已退出')
  } finally {
    h.close()
  }
})

test('two Chrome sessions play, pause locally, finish and return without modifying solo storage', async ({
  browser,
}) => {
  const h = await host(0)
  const pc = await browser.newPage({ viewport: { width: 960, height: 600 } })
  const phone = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  })
  const pages = [pc, phone]
  const errors: string[] = []
  try {
    // Delay guest inputs and skip each fifth update. Other traffic stays ordered.
    await phone.addInitScript(() => {
      const Native = window.WebSocket
      window.WebSocket = class extends Native {
        count = 0
        constructor(url: string | URL) {
          super(url)
          window.addEventListener('interrupt', () => this.close(), { once: true })
        }
        send(data: string) {
          if (JSON.parse(data).type !== 'input') return super.send(data)
          if (++this.count % 5 !== 0)
            setTimeout(() => {
              if (this.readyState === Native.OPEN) super.send(data)
            }, 90)
        }
      }
    })
    for (const [i, page] of pages.entries()) {
      page.on('pageerror', (e) => {
        errors.push(e.message)
        console.log(e.message)
      })
      await page.goto(h.url)
      await page.evaluate(() =>
        localStorage.setItem('northern07.stash.v1', '{"battery":6,"packs":3}'),
      )
      await page.getByPlaceholder('输入昵称').fill(i ? '北极星' : '白夜')
      await page.getByText('加入房间', { exact: true }).click()
      if (i === 0) {
        const ammo = page.locator('.room').getByLabel('初始弹药')
        await expect(ammo).toHaveValue('300')
        await ammo.fill('77')
        await ammo.press('Enter')
        await expect.poll(() => h.game.state.ammo).toBe(77)
      } else {
        await expect(page.locator('.room .ammo-setting')).toContainText('77')
        await expect(page.locator('.room .ammo-setting input')).toHaveCount(0)
      }
      await page.getByRole('button', { name: '准备', exact: true }).click()
    }
    await phone.getByRole('button', { name: '同队' }).tap()
    await expect(pc.getByText(/开局将由电脑/)).toBeVisible()
    await expect(pc.getByText('开始对战')).toBeDisabled()
    await pc.getByRole('button', { name: '敌对' }).click()
    await expect(phone.getByRole('button', { name: '敌对' })).toHaveAttribute('aria-pressed', 'true')
    for (const page of pages) await page.getByRole('button', { name: '准备', exact: true }).click()
    if (process.env.CAPTURE) await pc.screenshot({ path: 'docs/lobby.jpg' })
    await pc.getByText('开始对战').click()
    for (const page of pages) {
      await expect(page.locator('.scoreboard')).toBeVisible()
      await expect(page.locator('.equipment')).toContainText('30 / 47')
    }
    const input = pc.getByLabel('对局消息')
    await pc.keyboard.press('Enter')
    await expect(input).toBeFocused()
    await expect(pc.getByRole('button', { name: '队伍' })).toBeDisabled()
    await pc.keyboard.type('wf 2mr')
    await expect(input).toHaveValue('wf 2mr')
    await input.fill('信标附近集合！')
    await pc.keyboard.press('Enter')
    await expect(phone.getByRole('log')).toContainText('[全场] 白夜　信标附近集合！')
    await phone.getByLabel('打开聊天').tap()
    await phone.getByLabel('对局消息').fill('收到，马上到')
    await phone.getByRole('button', { name: '发送' }).tap()
    await expect(pc.getByRole('log')).toContainText('收到，马上到')
    await pc.getByLabel('打开聊天').click()
    await input.fill('取消')
    await pc.keyboard.press('Escape')
    await expect(input).toHaveCount(0)
    await expect(pc.locator('.scoreboard')).toBeVisible()
    expect(h.game.state.players[0]).toMatchObject({ z: 22, slot: 0, flash: 0 })
    expect(h.game.state.players[1].flash).toBe(0)
    await phone.getByLabel('暂停').tap()
    await expect(phone.locator('h1')).toHaveText('对战菜单')
    const time = h.game.state.ticks
    await pc.keyboard.press('2')
    await pc.keyboard.press('f')
    await expect.poll(() => h.game.state.players[1].shield).toBe(40)
    expect(h.game.state.ticks).toBeGreaterThan(time)
    await phone.locator('.primary').tap()
    await expect(phone.locator('.shield')).toContainText('40%')
    const id = h.game.state.players[1].id
    await phone.evaluate(() => window.dispatchEvent(new Event('interrupt')))
    await expect(phone.locator('.respawn')).toContainText('重新连接')
    await expect(phone.locator('.respawn')).toHaveCount(0)
    await phone.getByLabel('风暴阵列').tap()
    await expect.poll(() => h.game.state.players[1]?.slot).toBe(2)
    expect(h.game.state.players[1].id).toBe(id)
    expect(h.game.state.players[1].shield).toBe(40)
    await pc.keyboard.press('b')
    await pc.keyboard.down('w')
    await expect.poll(() => h.game.state.players[0].z).toBeLessThan(4)
    await pc.keyboard.up('w')
    await expect.poll(() => h.game.state.score[0]).toBeGreaterThan(0)
    if (process.env.CAPTURE) await pc.screenshot({ path: 'docs/arena.jpg' })
    h.game.state.score[0] = 99
    for (const page of pages) await expect(page.locator('.room h2')).toHaveText('蓝队获胜')
    await pc.getByText('再来一局').click()
    await expect(phone.locator('.room h2')).toHaveText('信标争夺')
    await pc.getByRole('button', { name: '同队' }).click()
    await expect(phone.getByText(/开局将由电脑/)).toBeVisible()
    for (const page of pages) await page.getByRole('button', { name: '准备', exact: true }).click()
    await pc.getByText('开始对战').click()
    await phone.getByLabel('打开聊天').tap()
    await expect(phone.getByRole('log')).toBeEmpty()
    await pc.keyboard.press('Enter')
    await input.fill('我来守住中心')
    await pc.keyboard.press('Enter')
    await expect(phone.getByRole('log')).toContainText('我来守住中心')
    await phone.getByRole('button', { name: '队伍' }).tap()
    await phone.getByLabel('对局消息').fill('一起去信标')
    await expect(phone.getByRole('button', { name: '队伍' })).toHaveAttribute('aria-pressed', 'true')
    const panel = (await phone.locator('.match-chat').boundingBox())!
    expect(panel.x + panel.width).toBeLessThan((await phone.locator('.scoreboard').boundingBox())!.x)
    if (process.env.CAPTURE) await phone.screenshot({ path: 'docs/team-chat.jpg' })
    await phone.getByRole('button', { name: '发送' }).tap()
    await expect(pc.getByRole('log')).toContainText('[队伍] 北极星　一起去信标')
    const guard = h.game.state.players.find((p) => p.bot)!
    guard.z = 0
    h.game.state.score[1] = 99
    await expect(pc.locator('.room h2')).toHaveText('红队获胜')
    await expect(pc.locator('.member')).toHaveCount(3)
    await pc.getByText('再来一局').click()
    await expect(pc.locator('.member')).toHaveCount(2)
    await pc.getByText('退出房间', { exact: true }).click()
    await expect(phone.getByRole('status')).toHaveText('房主已退出')
    for (const page of pages)
      expect(await page.evaluate(() => localStorage.getItem('northern07.stash.v1'))).toBe(
        '{"battery":6,"packs":3}',
      )
    expect(errors).toEqual([])
  } finally {
    await Promise.all(pages.map((page) => page.close()))
    h.close()
  }
})

test('host ammo changes reset readiness and held M4 fire cannot replenish after depletion', () => {
  const game = new Arena()
  game.add('a', '房主')
  game.add('b', '访客')
  const s = game.state
  s.players.forEach((p) => (p.ready = true))
  game.setAmmo('a', 5)
  expect(s.players.every((p) => !p.ready)).toBeTruthy()
  s.players.forEach((p) => (p.ready = true))
  expect(game.start()).toBeTruthy()
  const [player] = s.players
  for (let i = 0; i < 300; i++) {
    if (i % 3 === 0) game.accept(player.id, { ...idle, seq: i + 1, fire: true, yaw: Math.PI / 2 })
    game.tick()
  }
  expect([player.flash, player.energy, player.reserve]).toEqual([5, 0, 0])
})
