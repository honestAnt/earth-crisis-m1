import { court, hitBlock, initialIntegrity, present } from './yard'
import type { Point } from './yard'
import { arenaSlots, PulseBank, defaultAmmo, validAmmo, magazine } from './devices'

export const protocol = 3
export const step = 1 / 60
export type Team = 0 | 1
export const chatLimit = 120
export type Channel = 'all' | 'team'
export type ChatMessage = {
  type: 'chat'
  channel: Channel
  id: string
  name: string
  team: Team
  text: string
}
export function chatText(value: unknown) {
  if (typeof value !== 'string' || value.length > chatLimit) return ''
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g, ' ').trim()
}
export type Action = {
  seq: number
  x: number
  z: number
  yaw: number
  pitch: number
  sprint: boolean
  fire: boolean
  reload: boolean
  slot: number
}
export const idle: Action = {
  seq: 0,
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  sprint: false,
  fire: false,
  reload: false,
  slot: 0,
}
export type Avatar = Point & {
  id: string
  bot?: boolean
  name: string
  team: Team
  ready: boolean
  connected: boolean
  pitch: number
  yaw: number
  shield: number
  delay: number
  seq: number
  slot: number
  energy: number
  reserve: number
  thermal: number
  cooling: boolean
  reloading: number
  flash: number
  distance: number
  hit: boolean
}
export type Snapshot = {
  type: 'state'
  phase: 'lobby' | 'play' | 'end'
  players: Avatar[]
  owner: string
  score: [number, number]
  ticks: number
  control: number
  hp: Record<string, number>
  winner: number
  reason: string
  ammo: number
  round: number
}
export function canStart(s: Snapshot) {
  return (
    s.phase === 'lobby' &&
    s.players.length >= 2 &&
    s.players.every((p) => p.connected && p.ready)
  )
}

export function needsBot(s: Snapshot) {
  return s.players.length === 2 && s.players[0].team === s.players[1].team
}

// Only the owner can swap a guest into an already full home team.
export function teamChange(s: Snapshot, actor: string, target: Avatar, team: Team) {
  if (
    s.phase !== 'lobby' ||
    target.id === s.owner ||
    target.team === team ||
    (actor !== target.id && actor !== s.owner)
  ) return
  const members = s.players.filter((p) => p.team === team)
  if (members.length < 2) return { swap: undefined }
  if (actor === s.owner && members.some((p) => p.id === s.owner))
    return { swap: members.find((p) => p.id !== s.owner)! }
}

export function startPoint(team: Team, lane: number) {
  return { x: lane ? 7 : 0, z: team ? -22 : 22, pitch: 0, yaw: team ? Math.PI : 0 }
}

// The flat arena uses the same footprint checks on both sides of the connection.
export function predict(body: Point, a: Action, hp: Record<string, number>, dt: number) {
  const l = Math.max(1, Math.hypot(a.x, a.z))
  const speed = ((a.sprint ? 8 : 5.5) * dt) / l
  function clear(x: number, z: number) {
    return !court.some((b) => {
      if (!present(b, hp)) return false
      const [u, , v, w, , d] = b.shape
      return Math.abs(x - u) < w / 2 + 0.43 && Math.abs(z - v) < d / 2 + 0.43
    })
  }
  if (clear(body.x + a.x * speed, body.z)) body.x += a.x * speed
  if (clear(body.x, body.z + a.z * speed)) body.z += a.z * speed
}

function span(x: number, s: number, half: number) {
  if (Math.abs(s) < 1e-7) return Math.abs(x) <= half ? [-Infinity, Infinity] : [Infinity, -Infinity]
  const a = (x - half) / s,
    b = (x + half) / s
  return [Math.min(a, b), Math.max(a, b)]
}
export class Arena {
  state: Snapshot = {
    type: 'state',
    phase: 'lobby',
    players: [],
    owner: '',
    score: [0, 0],
    ticks: 0,
    control: -1,
    hp: initialIntegrity(court),
    winner: -1,
    reason: '',
    ammo: defaultAmmo,
    round: 0,
  }
  private controls = new Map<string, Action>()
  private banks = new Map<string, PulseBank>()
  private count = [0, 0]
  private stale = new Map<string, number>()

  add(id: string, name: string, bot = false) {
    const s = this.state
    if (s.phase !== 'lobby' || s.players.length >= 4) return false
    const n = s.players.filter((p) => !p.team).length
    const team: Team = n <= s.players.length - n ? 0 : 1
    s.players.push({
      id,
      name,
      bot,
      team,
      connected: true,
      ready: bot,
      shield: 100,
      delay: 0,
      seq: 0,
      ...startPoint(team, 0),
      slot: 0,
      ...magazine(this.state.ammo),
      thermal: 0,
      cooling: false,
      flash: 0,
      distance: 0,
      hit: false,
    })
    if (!s.owner) s.owner = id
    return true
  }
  setTeam(actor: string, id: string, team: Team) {
    const s = this.state
    const target = s.players.find((p) => p.id === id)
    if (!target || (team !== 0 && team !== 1)) return
    const change = teamChange(s, actor, target, team)
    if (!change) return
    if (change.swap) change.swap.team = target.team
    target.team = team
    for (const player of s.players) player.ready = false
  }
  setAmmo(id: string, amount: number) {
    const s = this.state
    if (s.phase !== 'lobby' || id !== s.owner || !validAmmo(amount) || amount === s.ammo) return
    s.ammo = amount
    for (const p of s.players) p.ready = false
  }
  drop(id: string) {
    const s = this.state
    s.players = s.players.filter((p) => p.id !== id)
    this.controls.delete(id)
    this.banks.delete(id)
    this.stale.delete(id)
    if (!s.players.length || id === s.owner) {
      s.phase = 'end'
      s.reason = '房主已退出'
      s.winner = -1
    } else if (s.phase === 'play' && !s.players.some((p) => p.team !== s.players[0].team)) {
      s.phase = 'end'
      s.reason = '对方离场'
      s.winner = s.players[0].team
    }
  }
  reset() {
    for (const p of this.state.players) if (p.bot) this.drop(p.id)
    this.state.phase = 'lobby'
    for (const p of this.state.players) p.ready = false
  }
  start() {
    const s = this.state
    if (!canStart(s)) return false
    if (needsBot(s)) this.add('bot', '信标守卫', true)
    Object.assign(s, {
      phase: 'play',
      ticks: 0,
      hp: initialIntegrity(court),
      score: [0, 0],
      winner: -1,
      control: -1,
      reason: '',
      round: s.round + 1,
    })
    this.count = [0, 0]
    this.controls.clear()
    this.stale.clear()
    for (const p of s.players) this.respawn(p)
    return true
  }
  private respawn(p: Avatar) {
    const lane = this.state.players.filter((other) => other.team === p.team).indexOf(p)
    Object.assign(p, startPoint(p.team, lane), {
      shield: 100,
      delay: 0,
      hit: false,
      flash: 0,
      distance: 0,
      seq: 0,
      ...magazine(this.state.ammo),
      slot: 0,
      thermal: 0,
      cooling: false,
    })
    this.banks.set(p.id, new PulseBank(this.state.ammo))
    this.controls.delete(p.id)
    this.stale.delete(p.id)
  }
  accept(id: string, a: Action) {
    const prior = this.controls.get(id)
    if (
      !Number.isSafeInteger(a.seq) ||
      a.seq <= (prior?.seq ?? 0) ||
      ![a.x, a.z, a.pitch, a.yaw].every((n) => Number.isFinite(n) && Math.abs(n) < 1e5)
    )
      return
    // Preserve a short tap if the next input arrives before the server tick.
    const pending = this.stale.get(id) === this.state.ticks
    this.controls.set(id, {
      ...a,
      fire: a.fire === true || (pending && prior?.fire === true),
      reload: a.reload === true || (pending && prior?.reload === true),
      sprint: a.sprint === true,
      x: Math.max(-1, Math.min(1, a.x)),
      z: Math.max(-1, Math.min(1, a.z)),
      pitch: Math.max(-1.54, Math.min(1.54, a.pitch)),
    })
    this.stale.set(id, this.state.ticks)
  }
  private emit(p: Avatar, a: Action, bank: PulseBank) {
    const s = this.state
    const dy = Math.sin(a.pitch),
      dx = -Math.sin(a.yaw) * Math.cos(a.pitch),
      dz = -Math.cos(a.yaw) * Math.cos(a.pitch)
    let length = bank.device.range
    for (const block of court) {
      if (!present(block, s.hp)) continue
      const [x, y, z, w, h, d] = block.shape
      const u = span(x - p.x, dx, w / 2),
        v = span(y - 1.72, dy, h / 2),
        r = span(z - p.z, dz, d / 2)
      const enter = Math.max(0, u[0], v[0], r[0])
      if (enter <= Math.min(u[1], v[1], r[1])) length = Math.min(length, enter)
    }
    let other: Avatar | undefined
    for (const q of s.players) {
      if (!q.connected || q.team === p.team || q.delay) continue
      const x = q.x - p.x,
        z = q.z - p.z
      const u = span(x, dx, 0.51),
        v = span(-0.52, dy, 1.2),
        r = span(z, dz, 0.51)
      const distance = Math.max(0, u[0], v[0], r[0])
      if (distance < length && distance <= Math.min(u[1], v[1], r[1])) {
        length = distance
        other = q
      }
    }
    p.distance = length
    p.flash++
    p.hit = !!other
    if (other) {
      other.shield = Math.max(0, other.shield - 20 * bank.device.power)
      if (!other.shield) other.delay = 180
    } else
      hitBlock(
        court,
        s.hp,
        { x: p.x + dx * length, y: 1.72 + dy * length, z: p.z + dz * length },
        bank.device.power,
      )
  }
  private guard(p: Avatar) {
    // The middle lane is clear. Approach the beacon, then patrol inside its ring.
    const s = this.state
    const x = Math.abs(p.z) > 4 ? 0 : 3 * Math.sin(s.ticks / 60)
    const distance = (q: Avatar) => Math.hypot(q.x - p.x, q.z - p.z)
    const target = s.players
      .filter((q) => q.connected && !q.delay && q.team !== p.team)
      .sort((a, b) => distance(a) - distance(b))[0]
    const attack = target && distance(target) < 16
    this.accept(p.id, {
      ...idle,
      seq: s.ticks,
      x: x - p.x,
      z: -p.z,
      yaw: attack ? Math.atan2(p.x - target.x, p.z - target.z) : Math.PI,
      slot: 3,
      fire: !!attack && s.ticks % 54 === 0,
    })
  }
  tick() {
    const s = this.state
    if (s.phase !== 'play') return
    s.ticks++
    for (const p of s.players) {
      if (!p.connected) {
        this.controls.delete(p.id)
        continue
      }
      if (p.delay) {
        if (--p.delay === 0) this.respawn(p)
        continue
      }
      const bank = this.banks.get(p.id)!
      bank.updateBank(step)
      if (p.bot) this.guard(p)
      const a = this.controls.get(p.id)
      if (a && s.ticks - (this.stale.get(p.id) ?? 0) < 24) {
        p.seq = a.seq
        p.yaw = a.yaw
        p.pitch = a.pitch
        predict(p, a, s.hp, step)
        if (a.slot < arenaSlots) bank.switchTo(a.slot)
        if (a.reload) bank.reload()
        if (a.fire && bank.discharge()) this.emit(p, a, bank)
      }
      p.slot = bank.slot
      p.thermal = bank.thermal
      p.cooling = bank.cooling
      p.energy = bank.energy
      p.reserve = bank.reserve
      p.reloading = bank.reloading
    }
    let occupied = 0
    for (const p of s.players)
      if (p.connected && !p.delay && Math.hypot(p.x, p.z) <= 5) occupied |= 1 << p.team
    s.control = occupied === 3 ? 2 : occupied - 1
    if (s.control === 0 || s.control === 1) {
      if (++this.count[s.control] >= 60) {
        this.count[s.control] = 0
        s.score[s.control]++
      }
    }
    const lead = s.score[0] - s.score[1]
    if (lead !== 0 && (s.ticks >= 18000 || Math.max(...s.score) >= 100)) {
      s.phase = 'end'
      s.winner = lead > 0 ? 0 : 1
      s.reason = s.ticks > 18000 ? '加赛决胜' : s.ticks >= 18000 ? '时间结束' : '信标达标'
    }
  }
}
