import type { Point } from './yard'
import type { Navigation } from './navigation'
import { Vector3 } from 'three'
import { PulseBank } from './devices'
export type Point3 = { x: number; y: number; z: number }
type Trace = (origin: Point3, unit: Point3, range: number) => number
type State = 'search' | 'patrol' | 'pursue' | 'charging' | 'cooldown' | 'synced'
export const patrols = [
  { walking: false, start: 10, end: -3, x: 0, left: -4, right: 4 },
  { walking: false, start: -21, end: -29, x: 0, left: -4, right: 4 },
  { walking: true, start: 14, end: 2, x: -3.35, left: -4, right: -3 },
  { walking: true, start: 8, end: -3, x: 3.4, left: 3, right: 4 },
  { walking: true, start: -18, end: -29, x: 3.2, left: 3, right: 4 },
]
export const unitNames = {
  pod: '巡检机',
  walker: '机器人',
  drone: '突击无人机',
  turret: '炮台',
  fighter: '战斗机',
}
export type UnitKind = keyof typeof unitNames
const variants: Partial<Record<number, UnitKind>> = {
  5: 'turret',
  6: 'fighter',
  7: 'drone',
  8: 'turret',
  10: 'drone',
  12: 'fighter',
  14: 'turret',
}
export const expansionPatrols = [
  [-28, 14],
  [28, -21],
  [-45, 25],
  [-48, -14],
  [36, 31],
  [-35, 10],
  [-35, -19],
  [52, 5],
  [34, -32],
  [-54, -32],
  [47, 47],
  [21, 20],
  [18, -30],
  [8, -54],
  [-17, 31],
  [13, -21],
].map(([x, z], i) => ({
  x,
  start: z,
  end: z - 7,
  left: x - 5,
  right: x + 5,
  walking: i >= 2 && !variants[i],
  kind: variants[i] ?? (i >= 2 ? 'walker' : 'pod'),
}))
const pod = { sight: 10, forget: 14, speed: 2.8, reach: 5, charge: 1.3, damage: 20 }
const worker = { sight: 7, forget: 10, speed: 1.9, reach: 5.4, charge: 1.65, damage: 12 }
const profiles = {
  pod,
  walker: worker,
  turret: { sight: 18, forget: 18, speed: 0, reach: 18, charge: 2.1, damage: 18 },
  drone: { sight: 16, forget: 20, speed: 4.3, reach: 8, charge: 1.15, damage: 10 },
  fighter: { sight: 23, forget: 23, speed: 0, reach: 23, charge: 1.6, damage: 16 },
}
const health = { pod: 2, walker: 3, drone: 2, turret: 5, fighter: 4 }
const hoverBounds = [[0, 0.59]]
const walkerBounds = [
  [0, 0.63],
  [0.55, 0.32],
  [-0.66, 0.42],
  [-1.25, 0.39],
]
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))

const bounds = {
  pod: hoverBounds,
  walker: walkerBounds,
  drone: [[0, 0.81]],
  turret: [
    [0, 0.85],
    [-0.85, 0.65],
  ],
  fighter: [[0, 1.65]],
}

export class Watcher {
  readonly kind: UnitKind
  shot?: Point3
  flash = 0
  private orbit = 0
  private sidestep = 1
  private ground = 0
  x = 0
  y = 1.72
  z: number
  state: State = 'patrol'
  readonly walking: boolean
  readonly stats: typeof pod
  remaining: number
  stride = 0
  speed = 0
  stagger = 0
  down = 0
  charge = 0
  cooldown = 0
  private path: Point[] = []
  private revision = -1
  private planTime = 0
  private lastSeen?: Point
  private memory = 0
  private wait = 0
  private turn = 0
  yaw = 0
  private outbound = true
  private zone: (typeof patrols)[number]

  constructor(zone: (typeof patrols)[number] & { kind?: UnitKind }) {
    this.zone = zone
    this.walking = zone.walking
    this.x = zone.x
    this.kind = zone.kind ?? (zone.walking ? 'walker' : 'pod')
    this.stats =
      this.walking && !zone.kind ? { ...worker, reach: 3, charge: 2.05 } : profiles[this.kind]
    this.remaining = health[this.kind]
    this.y = { walker: 1.65, pod: 1.72, drone: 3.6, fighter: 11, turret: 1.45 }[this.kind]
    this.z = zone.start
  }

  private turnTo(dx: number, dz: number, dt: number) {
    if (Math.hypot(dx, dz) < 0.001) return
    const angle = Math.atan2(dx, dz) - this.yaw
    this.yaw += clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -dt * 5, dt * 5)
  }

  // Reposition between bursts without walking out of the lane or through a teammate.
  private sidestepAfterShot(dt: number, nav: Navigation | undefined, peers: Watcher[]) {
    if ((!this.walking && this.kind !== 'drone') || this.stagger || this.flash) return
    const distance = dt * (this.walking ? 0.92 : 2.4)
    const dx = Math.cos(this.yaw) * distance * this.sidestep
    const dz = -Math.sin(this.yaw) * distance * this.sidestep
    const x = this.x + dx,
      z = this.z + dz
    const clear = nav
      ? nav.free(x, z)
      : x >= this.zone.left &&
        x <= this.zone.right &&
        z >= this.zone.end - 3 &&
        z <= this.zone.start + 4
    if (
      !clear ||
      peers.some((p) => p !== this && p.remaining && Math.hypot(p.x - x, p.z - z) < 1.2)
    ) {
      this.sidestep *= -1
      return
    }
    this.x = x
    this.z = z
    this.stride += distance * 5
    this.speed = Math.min(1, this.speed + dt * 12)
    this.planTime = 0
    this.path.length = 0
  }

  advance(
    dt: number,
    t: number,
    eye: Point3,
    trace: Trace,
    nav?: Navigation,
    peers: Watcher[] = [],
  ) {
    this.flash = Math.max(0, this.flash - dt)
    this.stagger = Math.max(0, this.stagger - dt)
    this.speed = Math.max(0, this.speed - dt * 6)
    if (this.state === 'synced') {
      if (!this.down && !this.walking && this.kind !== 'turret') {
        const floor = trace(this, { x: 0, y: -1, z: 0 }, this.y + 5)
        this.ground = (floor < this.y + 5 ? this.y - floor : 0) + 0.46
      }
      this.down = Math.min(1, this.down + dt * 1.45)
      if (!this.walking && this.kind !== 'turret')
        this.y = Math.max(this.ground, this.y - 23 * dt * this.down)
      return false
    }
    if (this.kind === 'fighter') {
      // Keep flying through the attack and bank around a wide circuit above the roofs.
      this.orbit += dt * 0.58
      this.x = this.zone.x + 13 * Math.sin(this.orbit)
      this.z = this.zone.start + 13 * (1 - Math.cos(this.orbit))
      this.yaw = Math.PI / 2 - this.orbit
      this.y = 11 + Math.sin(this.orbit * 2)
    }
    const dx = eye.x - this.x,
      dz = eye.z - this.z
    // Make room overhead when the player runs straight through the patrol.
    if (this.kind === 'drone') {
      const ceiling = trace({ x: this.x, y: 1, z: this.z }, { x: 0, y: 1, z: 0 }, 4)
      this.y = Math.min(ceiling + 0.4, 3.6 + Math.sin(t * 2 + this.x) * 0.6)
    }
    if (this.kind === 'pod')
      this.y = 1.72 + 0.1 * Math.sin(t * 2.5) + clamp(2.5 - Math.hypot(dx, dz), 0, 1.6)
    const dy = eye.y - this.y
    const d = Math.max(0.001, Math.hypot(dx, dy, dz))
    const visible =
      d < (this.state === 'patrol' ? this.stats.sight : this.stats.forget) &&
      trace(this, { x: dx / d, y: dy / d, z: dz / d }, d) >= d
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (visible) {
      this.lastSeen = { x: eye.x, z: eye.z }
      if (!this.memory) this.planTime = 0
      this.memory = 3.8
      this.wait = 0
      if (this.kind !== 'fighter') this.turnTo(dx, dz, dt)
    } else this.memory = Math.max(0, this.memory - dt)
    if (visible && d <= this.stats.reach) {
      this.state = this.cooldown ? 'cooldown' : 'charging'
      if (this.cooldown) {
        this.sidestepAfterShot(dt, nav, peers)
        return false
      }
      if (this.stagger) return false
      this.charge += dt / this.stats.charge
      if (this.charge < 1) return false
      this.charge = 0
      this.sidestep *= -1
      this.shot = { x: eye.x, y: eye.y - 0.24, z: eye.z }
      this.flash = 0.18
      this.cooldown = this.kind === 'fighter' ? 4 : 1.8
      this.state = 'cooldown'
      return true
    }
    this.charge = 0
    this.state = visible ? 'pursue' : 'patrol'
    if (this.kind === 'turret') this.yaw += dt * 0.72
    if (!this.stats.speed || this.stagger) return false
    const zone = this.zone
    // The central lanes stay clear of generators, the relay and the narrow gate posts.
    if (nav) {
      this.planTime -= dt
      if (this.revision !== nav.revision) {
        this.path = []
        this.planTime = 0
        this.revision = nav.revision
      }
      if (this.memory && !visible) this.state = 'search'
      if (this.wait > 0 && !this.memory) {
        this.wait -= dt
        this.yaw += dt * 0.85
        return false
      }
      if (this.planTime <= 0) {
        if (this.memory && this.lastSeen) this.path = nav.route(this, this.lastSeen)
        else if (!this.path.length) {
          const a = ++this.turn * 2.399 + zone.x + zone.start
          this.path = nav.route(this, {
            x: zone.x + Math.sin(a) * 8,
            z: zone.start + Math.cos(a) * 8,
          })
        }
        this.planTime = this.memory ? 0.65 : 2
      }
      const node = this.path[0]
      if (!node) return false
      const vx = node.x - this.x,
        vz = node.z - this.z,
        len = Math.hypot(vx, vz)
      const spacing = peers.some(
        (other) =>
          other !== this &&
          other.remaining > 0 &&
          Math.hypot(other.x - node.x, other.z - node.z) < 0.75,
      )
      if (spacing) {
        this.path = []
        this.memory = 0
        this.wait = 0.3
        this.planTime = 0
        return false
      }
      const step = Math.min(len, dt * (visible ? this.stats.speed : 1.28))
      if (!visible) this.turnTo(vx, vz, dt)
      this.x += (vx * step) / Math.max(len, 0.001)
      this.z += (vz * step) / Math.max(len, 0.001)
      this.stride += step * 4.6
      this.speed = Math.min(1, this.speed + dt * 15)
      if (len <= step + 0.01) {
        this.path.shift()
        if (!this.path.length) this.wait = 0.45 + Math.abs(Math.sin(this.turn))
      }
      return false
    }
    const x = visible ? clamp(eye.x, zone.left, zone.right) : zone.x
    const z = visible
      ? clamp(eye.z, zone.end - 3, zone.start + 4)
      : this.outbound
        ? zone.end
        : zone.start
    const length = Math.hypot(x - this.x, z - this.z)
    if (!visible && length < 0.05) this.outbound = !this.outbound
    const fraction = Math.min(1, (dt * (visible ? this.stats.speed : 1)) / Math.max(length, 0.001))
    if (!visible) this.turnTo(x - this.x, z - this.z, dt)
    const travel = length * fraction
    this.stride += travel * 4.6
    if (travel > 0.001) this.speed = Math.min(1, this.speed + dt * 14)
    this.x += (x - this.x) * fraction
    this.z += (z - this.z) * fraction
    return false
  }
}

export class Encounter extends PulseBank {
  readonly bots: Watcher[]
  readonly nav?: Navigation
  constructor(count = 5, nav?: Navigation, ammo?: number) {
    super(ammo)
    this.nav = nav
    this.bots = (nav ? expansionPatrols : patrols).slice(0, count).map((zone) => new Watcher(zone))
  }
  shield = 100
  barrier = 0
  hit = 0
  damage = 0
  beamLength = 0
  readonly spreadEnds: Vector3[] = []
  feedback = ''
  feedbackTime = 0
  private recovery = 0

  advance(dt: number, t: number, eye: Point3, trace: Trace) {
    if (!this.shield) return
    this.updateBank(dt)
    this.barrier = Math.max(0, this.barrier - dt)
    this.feedbackTime = Math.max(0, this.feedbackTime - dt)
    if (!this.feedbackTime) this.feedback = ''
    this.hit = Math.max(0, this.hit - dt)
    this.damage = Math.max(0, this.damage - dt)
    this.recovery = Math.max(0, this.recovery - dt)
    if (!this.recovery) this.shield = Math.min(100, this.shield + dt * 5)
    this.fly(dt, trace)
    let active = 0
    const ordered = this.nav
      ? [...this.bots].sort(
          (a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z),
        )
      : this.bots
    for (const bot of ordered) {
      if (
        this.nav &&
        bot.remaining &&
        bot.kind !== 'fighter' &&
        (Math.hypot(bot.x - eye.x, bot.z - eye.z) > 32 || ++active > 5)
      ) {
        bot.charge = bot.speed = bot.flash = 0
        bot.state = 'patrol'
        continue
      }

      if (!bot.advance(dt, t, eye, trace, this.nav, this.bots)) continue
      if (this.barrier) continue
      this.damage = 0.5
      this.recovery = 7
      this.shield = Math.max(0, this.shield - bot.stats.damage)
    }
  }

  readonly projectiles: {
    pos: Vector3
    velocity: Vector3
    gravity: number
    power: number
    range: number
  }[] = []
  readonly impacts: { point: Vector3; power: number }[] = []
  blast?: { point: Vector3; radius: number; time: number }

  private cast(eye: Point3, aim: Point3, trace: Trace, range: number) {
    let length = trace(eye, aim, range)
    // Ray / sphere intersection, limited by the first solid in the Rapier world.
    let nearest: Watcher | undefined
    for (const bot of this.bots) {
      if (bot.state === 'synced') continue
      // The walker has a tall silhouette, unlike the hovering inspection pod.
      for (const [height, radius] of bounds[bot.kind]) {
        const x = bot.x - eye.x,
          y = bot.y + height - eye.y,
          z = bot.z - eye.z
        const projection = x * aim.x + y * aim.y + z * aim.z
        const offset = radius ** 2 - (x * x + y * y + z * z - projection ** 2)
        if (offset < 0 || projection + Math.sqrt(offset) < 0) continue
        const distance = Math.max(0, projection - Math.sqrt(offset))
        if (distance < length) {
          length = distance
          nearest = bot
        }
      }
    }
    return { nearest, length }
  }

  pulse(eye: Point3, aim: Point3, trace: Trace) {
    if (!this.shield || !this.discharge()) return
    this.spreadEnds.length = 0
    const { range, power, effect } = this.device
    if (effect === 'rocket' || effect === 'lob') {
      const gravity = effect === 'lob' ? 19 : 0
      const velocity = new Vector3().copy(aim).multiplyScalar(gravity ? 14 : 41)
      if (gravity) velocity.y += 5
      this.projectiles.push({ pos: new Vector3().copy(eye), velocity, gravity, power, range })
      this.beamLength = 0
      return 'launch'
    }
    const { nearest, length } = this.cast(eye, aim, trace, range)
    this.beamLength = length
    if (!nearest && length < range && this.nav)
      this.impacts.push({
        point: new Vector3().copy(eye).addScaledVector(aim, length),
        power: effect === 'spread' ? 3 : power,
      })
    if (effect !== 'spread') return nearest ? this.damageBot(nearest, power) : 'miss'

    // Sample a cone in camera space, accumulating pellets before changing any target.
    const hits = new Map<Watcher, number>()
    if (nearest) hits.set(nearest, 1)
    const axis = new Vector3().copy(aim)
    const right = new Vector3(-aim.z, 0, aim.x).normalize()
    const up = new Vector3().crossVectors(right, axis)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const ray = axis
        .clone()
        .addScaledVector(right, Math.cos(a) * 0.1)
        .addScaledVector(up, Math.sin(a) * 0.1)
        .normalize()
      const { nearest: target, length } = this.cast(eye, ray, trace, range)
      this.spreadEnds.push(new Vector3().copy(eye).addScaledVector(ray, length))
      if (target) hits.set(target, (hits.get(target) ?? 0) + 1)
    }
    let synced = false
    for (const [bot, count] of hits) if (this.damageBot(bot, count) === 'synced') synced = true
    return synced ? 'synced' : hits.size ? 'hit' : 'miss'
  }

  private fly(dt: number, trace: Trace) {
    if (this.blast && (this.blast.time -= dt) <= 0) this.blast = undefined
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      p.velocity.y -= p.gravity * dt
      const step = Math.min(p.range, p.velocity.length() * dt)
      const dir = p.velocity.clone().normalize()
      const { nearest, length } = this.cast(p.pos, dir, trace, step)
      p.pos.addScaledVector(dir, length)
      p.range -= length
      if (!nearest && length >= step && p.range > 0) continue
      this.projectiles.splice(i, 1)
      if (!nearest && length < step && this.nav)
        this.impacts.push({ point: p.pos.clone(), power: p.power })
      // Offset the blast from the contact surface so a wall only shields its far side.
      p.pos.addScaledVector(dir, -Math.min(0.035, length))
      const radius = p.gravity ? 4.6 : 5.6
      this.blast = { point: p.pos, radius, time: 0.46 }
      for (const bot of this.bots) {
        if (!bot.remaining) continue
        const delta = new Vector3().copy(bot).sub(p.pos)
        const d = delta.length()
        if (bot === nearest || (d < radius && trace(p.pos, delta.normalize(), d) >= d))
          this.damageBot(bot, p.power)
      }
    }
  }

  private damageBot(nearest: Watcher, power: number) {
    this.hit = 0.25
    nearest.charge = 0
    nearest.stagger = 0.26
    nearest.remaining = Math.max(0, nearest.remaining - power)
    this.feedbackTime = 0.85
    this.feedback =
      unitNames[nearest.kind] +
      (nearest.remaining ? '命中　剩余 ' + nearest.remaining + ' 格' : '已停机')
    if (nearest.remaining) return 'hit'
    nearest.state = 'synced'
    return 'synced'
  }
}
