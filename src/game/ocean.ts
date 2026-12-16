import type { Solid } from './physics'
import type { Point } from './yard'

export const ports: Solid[] = [
  [0, -1, 37, 110, 2, 58],
  [0, -1, -67, 52, 2, 30],
]
export const lighthouse = { x: 0, z: -64 }
export const homePort = { x: 18, z: 45 }
export const oceanCaches = [
  { x: 12, z: 13 },
  { x: 9, z: -59 },
]
export const containers: Solid[] = [
  [24, 1.6, 23, 10, 3.2, 4],
  [35, 1.6, 23, 10, 3.2, 4],
  [35, 1.6, 28, 10, 3.2, 4],
  [35, 4.8, 23, 10, 3.2, 4],
  [-43, 1.6, 50, 10, 3.2, 4],
  [-43, 1.6, 55, 10, 3.2, 4],
  [16, 1.6, -74, 10, 3.2, 4],
]
export const portLadders = [
  { x: 24, z: 25, height: 3.2 },
  { x: 16, z: -72, height: 3.2 },
]
export const obstacles: Solid[] = [
  ...containers,
  [0, 1.2, -64, 1.6, 2.4, 1.6],
  [0, 8.5, -72, 6, 17, 6],
  [42, 8, 12, 5, 16, 5],
  [-43, 8, 12, 5, 16, 5],
  ...oceanCaches.map(({ x, z }): Solid => [x, 0.55, z, 1.9, 1.1, 1.3]),
]
export const seaRoute = [
  { ...lighthouse, title: '重启灯塔信标', hint: '乘船或驾驶飞机到北岸，下船或降落后到塔前按住 E' },
  { ...homePort, title: '返回南港撤离', hint: '回到南港，步行进入绿圈停留 3 秒' },
]

export const specs = {
  car: { name: '汽车', speed: 21, turn: 2.1, radius: 2.3, width: 2, height: 1.65 },
  truck: { name: '卡车', speed: 14, turn: 1.4, radius: 3.5, width: 2.6, height: 3.1 },
  plane: { name: '飞机', speed: 31, turn: 1.1, radius: 5, width: 2, height: 3 },
  ship: { name: '轮船', speed: 16, turn: 1.25, radius: 4, width: 3, height: 3.3 },
}
export type Kind = keyof typeof specs
export type Vehicle = Point & { kind: Kind; y: number; yaw: number; speed: number }
function parked(kind: Kind, x: number, z: number, yaw = 0): Vehicle {
  return { kind, x, z, yaw, y: 0, speed: 0 }
}

const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))
export function onDeck(p: Point, margin = 0) {
  return ports.some(
    ([x, , z, w, , d]) =>
      Math.abs(p.x - x) <= w / 2 - margin && Math.abs(p.z - z) <= d / 2 - margin,
  )
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
function clear(p: Point, margin: number, y = 0) {
  return obstacles.every(
    ([x, h, z, w, t, d]) =>
      y > h + t / 2 || Math.abs(p.x - x) > w / 2 + margin || Math.abs(p.z - z) > d / 2 + margin,
  )
}

export class Fleet {
  readonly all = [
    parked('car', -3, 20, Math.PI),
    parked('truck', 6, 20, Math.PI),
    parked('plane', -17, 25),
    parked('ship', 0, 3.8),
  ]
  active?: Vehicle
  notice = ''
  nearest(p: Point) {
    return this.all
      .filter((v) => distance(v, p) < specs[v.kind].radius + 2.7)
      .sort((a, b) => distance(a, p) - distance(b, p))[0]
  }
  private separated(p: Point, radius: number, y: number) {
    return this.all.every(
      (v) =>
        v === this.active ||
        y > specs[v.kind].height ||
        distance(p, v) > radius + specs[v.kind].radius,
    )
  }
  board(p: Point) {
    if (!this.active) this.active = this.nearest(p)
    return this.active
  }
  // Find a clear place on a deck, including across the gap between ship and quay.
  disembark() {
    const v = this.active
    if (!v) return
    if (v.y > 0 || Math.abs(v.speed) > 2) {
      this.notice = v.y > 0 ? '请先在港区降落' : '请先停车'
      return
    }
    for (let r = specs[v.kind].width / 2 + 1; r <= specs[v.kind].radius + 2.5; r += 0.25) {
      for (let i = 0; i < 16; i++) {
        const angle = v.yaw + (i * Math.PI) / 8
        const p = { x: v.x + Math.cos(angle) * r, z: v.z - Math.sin(angle) * r }
        if (
          Math.abs(Math.cos(angle - v.yaw)) * r < specs[v.kind].width / 2 + 0.6 &&
          Math.abs(Math.sin(angle - v.yaw)) * r < specs[v.kind].radius + 0.6
        )
          continue
        if (onDeck(p, 0.65) && clear(p, 0.6) && this.separated(p, 0.65, 0)) {
          v.speed = 0
          this.active = undefined
          this.notice = ''
          return p
        }
      }
    }
    this.notice = v.kind === 'ship' ? '请靠近码头再下船' : '请移至空旷处'
  }
  drive(dt: number, steer: number, throttle: number, lift: number) {
    const v = this.active!
    const { speed, turn, radius } = specs[v.kind]
    const flying = v.kind === 'plane'
    const ship = v.kind === 'ship'
    if (steer || throttle || lift) this.notice = ''
    const target = speed * throttle * (throttle < 0 ? 0.48 : 1)
    v.speed += clamp(target - v.speed, dt * (throttle ? speed * 0.85 : speed * 1.5))
    v.yaw -=
      steer *
      turn *
      dt *
      (ship || flying ? 1 : Math.min(1, Math.abs(v.speed) / 3) * Math.sign(v.speed))
    const next = {
      x: v.x - Math.sin(v.yaw) * v.speed * dt,
      z: v.z - Math.cos(v.yaw) * v.speed * dt,
    }
    if (flying) {
      const y = Math.min(42, Math.max(0, v.y + lift * dt * 10))
      if ((y >= 2 || onDeck(v, radius)) && clear(v, radius, y) && this.separated(v, radius, y))
        v.y = y
      else if (lift < 0) this.notice = '请移至港区空地降落'
    }
    const allowed = ship ? !onDeck(next, -radius) : (flying && v.y >= 2) || onDeck(next, radius)
    if (
      allowed &&
      Math.abs(next.x) < 96 &&
      Math.abs(next.z) < 98 &&
      clear(next, radius, v.y) &&
      this.separated(next, radius, v.y)
    )
      Object.assign(v, next)
    else {
      v.speed = 0
      if (throttle) this.notice = ship && !allowed ? '已靠岸 · V 下船' : '前方受限，请转向'
    }
  }
}
