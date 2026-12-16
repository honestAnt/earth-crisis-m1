import { oceanCaches, seaRoute } from './ocean'
import { Navigation } from './navigation'
import { Encounter } from './encounter'
import { Inventory } from './inventory'

import {
  expanded,
  drops,
  expandedCaches,
  hub,
  initialIntegrity,
  outpost,
  towers,
  type Operation,
} from './yard'
import { destination, extraRoutes, closest, interactExtra } from './expedition'
export type { Operation } from './yard'
export type Cargo = { battery: number; packs: number }
export const generators = [
  { x: -11, z: -6 },
  { x: 11, z: -6 },
]
export const spawn = { x: 0, z: 22 }
export const entrance = { x: 0, z: -10 }
export const relay = { x: 0, z: -36 }
export const exit = { x: 0, z: 15 }
export const caches = [
  { x: -8, z: 5 },
  { x: 8, z: 5 },
]
export const radius = 3
export const holdSeconds = 1.5
export const exitSeconds = 3
export const heatSeconds = 90
export const packSeconds = 30

const gate = { ...entrance, title: '进入 07 号基地', hint: '穿过绿色灯光标记的入口' }
const extraction = { ...exit, title: '返回地表撤离', hint: '在绿色信标范围内停留 3 秒' }
export const routes = {
  ...extraRoutes,
  ocean: seaRoute,
  survey: [
    gate,
    { ...relay, title: '读取中继站数据', hint: '靠近发光终端，按住 E 读取' },
    extraction,
  ],
  rescue: [
    { ...caches[0], title: '搜寻备用电池', hint: '靠近任一蓝标补给箱，按住 E' },
    gate,
    { ...relay, title: '重启救援无人机', hint: '靠近停机台，按住 E 安装电池' },
    { ...exit, title: '护送「风筝」撤离', hint: '跟随无人机，留在绿圈内 3 秒' },
  ],
  storm: [
    { ...generators[0], title: '启动第一台发电机', hint: '靠近任一红标发电机，按住 E 供电' },
    { ...generators[1], title: '启动另一台发电机', hint: '前往另一处红标，按住 E 供电' },
    gate,
    { ...relay, title: '恢复主电网', hint: '靠近中继站，按住 E 并网' },
    extraction,
  ],
}

type Point = { x: number; z: number }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export class Mission {
  step = 0
  elapsed = 0
  progress = 0
  readonly operation: Operation
  searching: number | null = null
  readonly containers: Inventory[]
  readonly locations: typeof caches
  readonly integrity = initialIntegrity(outpost)
  closed = ''
  get extra() {
    return expanded(this.operation)
  }
  get container() {
    return this.searching === null ? undefined : this.containers[this.searching]
  }

  readonly opened: boolean[]
  readonly online: boolean[]
  readonly encounter: Encounter
  readonly bag = new Inventory()
  get battery() {
    return this.bag.count('battery')
  }
  get packs() {
    return this.bag.count('packs')
  }
  heat = heatSeconds
  droneZ = relay.z
  flight = 0
  notice = ''
  private until = 0
  private action = ''
  private position = spawn

  constructor(
    operation: Operation = 'survey',
    cargo: Cargo = { battery: 0, packs: 0 },
    ammo?: number,
  ) {
    this.operation = operation
    this.encounter = this.extra
      ? new Encounter(
          operation === 'cargo' ? 8 : operation === 'wind' ? 12 : 16,
          new Navigation(this.integrity),
          ammo,
        )
      : new Encounter(operation === 'arena' || operation === 'ocean' ? 0 : 5, undefined, ammo)
    this.locations = operation === 'ocean' ? oceanCaches : this.extra ? expandedCaches : caches
    this.opened = this.locations.map(() => false)
    this.online = (operation === 'wind' ? towers : generators).map(() => false)
    this.containers = this.locations.map((_, i) => {
      const box = new Inventory()
      if (operation === 'cargo' && i < 2) box.add('record')
      box.add('battery', 'packs')
      return box
    })
    if (operation === 'coolant') this.droneZ = hub.z
    if (operation !== 'survey') {
      for (let i = 0; i < cargo.battery; i++) this.bag.add('battery')
      for (let i = 0; i < cargo.packs; i++) this.bag.add('packs')
      if (this.night && this.battery) this.step = 1
    }
  }

  get cold() {
    return this.night || this.operation === 'storm'
  }
  get repairing() {
    return this.operation === 'storm' && this.step < 2
  }
  get needsCell() {
    return this.repairing && this.battery === 0
  }
  get task() {
    return this.needsCell ? routes.rescue[0] : this.route[this.step]
  }
  get night() {
    return this.operation === 'rescue'
  }
  get route() {
    return routes[this.operation]
  }
  get complete() {
    return this.step === this.route.length
  }
  get failed() {
    return this.operation !== 'arena' && (this.heat <= 0 || this.encounter.shield <= 0)
  }
  get extracting() {
    return this.step === this.route.length - 1
  }
  get flying() {
    return (this.night || this.operation === 'coolant') && this.step >= 3
  }
  get arrived() {
    return this.operation === 'coolant'
      ? Math.abs(this.droneZ - this.target.z) < 0.05
      : this.droneZ >= exit.z
  }
  private nearest(points: Point[], done: boolean[]) {
    return points.indexOf(
      closest(
        points.filter((_, i) => !done[i]),
        this.position,
      ) ?? points[0],
    )
  }
  get target(): Point {
    if (this.extra) return destination(this, this.position)
    if ((this.night && this.step === 0) || this.needsCell)
      return caches[
        this.nearest(
          caches,
          this.containers.map((box) => !box.count('battery')),
        )
      ]
    if (this.repairing) return generators[this.nearest(generators, this.online)]
    return this.route[this.step]
  }
  get nearCache() {
    return this.locations.findIndex((point) => distance(this.position, point) <= radius)
  }
  get prompt() {
    if (this.failed || this.complete || this.riding) return ''
    if (this.nearCache >= 0) return '搜查补给箱'
    if (distance(this.position, this.target) > radius) return ''
    if (this.extra && !this.extracting) {
      if (this.step === 2)
        return this.operation === 'cargo'
          ? '归档模块'
          : this.operation === 'wind'
            ? '发送信标'
            : '重启风筝'
      if (
        this.operation === 'wind' &&
        this.height < 0.18 * (4 + 3 * towers.indexOf(this.target)) + 0.85
      )
        return ''
      return this.operation === 'wind' ? '激活风塔' : '解除过载'
    }
    if (this.operation === 'ocean' && !this.extracting) return '重启灯塔'
    if (this.repairing) return '启动发电机'
    if (this.extracting) return this.flying && !this.arrived ? '等待无人机抵达' : '正在撤离'
    if (this.step === this.route.length - 2)
      return this.night ? '安装电池' : this.operation === 'storm' ? '恢复供电' : '读取数据'
    return ''
  }

  distance(x: number, z: number) {
    return this.complete ? 0 : distance({ x, z }, this.target)
  }

  takeAll() {
    const box = this.container
    if (!box?.slots.length || !this.bag.add(...box.slots.map((s) => s.item))) return false
    box.slots = []
    return true
  }

  closeContainer() {
    if (!this.container) return
    this.searching = null
    if (this.operation === 'cargo' && this.step < 3)
      this.step = Math.min(2, this.bag.count('record'))
    // A battery may have been put back after crossing the gate.
    if (this.night && !this.flying) {
      if (!this.battery) this.step = 0
      else if (!this.step) this.step = 1
    }
  }

  private message(text: string) {
    this.notice = text
    this.until = this.elapsed + 2.6
  }

  warm(cell?: number) {
    if (!this.cold || this.failed || this.complete) return
    if (!this.packs) return this.message('没有暖包，前往蓝标补给箱搜寻')
    if (this.heat > heatSeconds - 1) return this.message('保暖装置已充满')
    if (!this.bag.consume('packs', cell)) return
    this.heat = Math.min(heatSeconds, this.heat + packSeconds)
    this.message('已使用暖包')
  }

  readonly taken = drops.map(() => false)
  private collect(x: number, z: number, feet: number) {
    for (const [i, drop] of drops.entries()) {
      if (
        this.taken[i] ||
        Math.abs(drop.y - feet) > 0.85 ||
        Math.hypot(drop.x - x, drop.z - z) > 1.5
      )
        continue
      const kit = this.encounter
      if (drop.kind === 'shield') {
        if (kit.shield >= 100) continue
        kit.shield = Math.min(100, kit.shield + 45)
        this.message('护盾已修复')
      } else if (drop.kind === 'ammo') {
        kit.resupply()
        this.message('全套弹药已补充')
      } else {
        kit.barrier = 12
        this.message('防护力场已启动')
      }
      this.taken[i] = true
    }
  }

  riding = false
  height = 0
  tick(dt: number, x: number, z: number, interact: boolean, height = 0.93) {
    this.height = height
    if (this.complete || this.failed || this.container) return
    this.position = { x, z }
    this.elapsed += dt
    if (this.elapsed >= this.until) this.notice = ''
    if (this.extra) this.collect(x, z, height - 0.93)
    if (this.cold) {
      this.heat = Math.max(0, this.heat - dt)
      if (this.failed) return
      // The drone follows the clear centre aisle, leading by up to six metres.
      if (this.flying) {
        this.flight += dt
        const ahead = Math.min(exit.z, z + 6)
        const speed = Math.min(
          6.5,
          Math.max(0, this.flight - 0.65) * 6,
          Math.max(0, ahead - this.droneZ) * 2 + 0.25,
        )
        this.droneZ = Math.max(this.droneZ, Math.min(ahead, this.droneZ + speed * dt))
      }
    }
    if (this.operation === 'coolant' && this.flying) {
      this.flight += dt
      const sign = this.closed === 'south' ? -1 : 1
      const dest = this.target.z * sign
      const advance = Math.min(dest, this.droneZ * sign + dt * 6.5, z * sign + 5)
      this.droneZ = sign * Math.max(sign * this.droneZ, advance)
    }
    if (this.riding) {
      this.progress = 0
      this.action = ''
      return
    }
    const cache = this.nearCache
    const gateStep = this.route.length - 3
    if (!this.extra && this.step === gateStep && z < entrance.z && Math.abs(x) < 5) {
      this.step++
      return
    }
    const near = distance(this.position, this.target) <= radius
    const leaving = this.extracting && near && (!this.flying || this.arrived)
    const terminal = this.step === this.route.length - 2 && near
    const generator =
      this.repairing && this.battery > 0 && near ? this.nearest(generators, this.online) : -1
    let action = ''
    if (leaving) action = 'exit'
    else if (interact && cache >= 0) action = 'cache' + cache
    else if (this.extra && interact && !this.extracting && near && this.prompt)
      action = 'site' + this.target.x
    else if (interact && generator >= 0) action = 'generator' + generator
    else if (!this.extra && interact && terminal) action = 'terminal'
    if (action !== this.action) this.progress = 0
    this.action = action
    if (!action) return
    this.progress += dt / (leaving ? exitSeconds : cache >= 0 ? 1 : holdSeconds)
    if (this.progress < 1 - 1e-8) return
    this.progress = 0
    this.action = ''
    if (cache >= 0) {
      this.searching = cache
      this.opened[cache] = true
      this.notice = ''
      return
    }
    if (this.extra) {
      interactExtra(this)
      if (this.operation === 'coolant' && this.step === 2)
        this.message(this.closed === 'south' ? '南侧封闭，改走北侧' : '北侧封闭，改走南侧')
      return
    }
    if (generator >= 0) {
      this.bag.consume('battery')
      this.online[generator] = true
      this.message((generator === 0 ? '西' : '东') + '侧发电机已上线')
    }
    if (this.operation === 'storm' && terminal) {
      this.encounter.shield = 100
      this.message('主电网已恢复，护盾已充满')
    }
    if (this.night && terminal) {
      this.bag.consume('battery')
      this.message('风筝已上线，正在引导返航')
    }
    this.step++
  }
}
