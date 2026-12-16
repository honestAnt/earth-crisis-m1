import type { Solid } from './physics'

export const chapters = {
  survey: ['基地侦察', 'LAST EXTRACTION'],
  rescue: ['极夜搜救', 'POLAR RESCUE'],
  storm: ['风暴复电', 'STORM RELAY'],
  cargo: [
    '冰封货场',
    'FROZEN FREIGHT',
    '从西侧两只货柜带回记录模块。',
    '穿过检修廊道，在中继站归档后南撤。',
  ],
  wind: [
    '追风信标',
    'WIND SIGNAL',
    '登上东区平台，恢复任意两座风塔。',
    '返回备用电站发送信标，再向南撤离。',
  ],
  coolant: [
    '冷却站转移',
    'COLD CIRCUIT',
    '解除两处过载，最后修复的一侧决定出口。',
    '回到 07 接应风筝，一同前往开放的撤离点。',
  ],
  ocean: [
    '远海灯塔',
    'OFFSHORE BEACON',
    '从南港乘船或驾驶飞机前往北岸，重启灯塔。',
    '返航后可换乘汽车或卡车，前往南港撤离。',
  ],
  arena: ['信标争夺', 'BEACON CONTROL'],
}
export type Operation = keyof typeof chapters
export const solo: Operation[] = (Object.keys(chapters) as Operation[]).filter((c) => c !== 'arena')
export const expanded = (op: Operation) => ['cargo', 'wind', 'coolant'].includes(op)
export type Point = { x: number; z: number }
export const freight = [
  { x: -40, z: 16 },
  { x: -55, z: -14 },
]
export const towers = [
  { x: 34, z: 16 },
  { x: 55, z: -28 },
  { x: 32, z: -46 },
]
export const switches = [
  { x: -25, z: -25 },
  { x: 25, z: -25 },
]
export const south = { x: 0, z: 52 },
  north = { x: 0, z: -61 },
  hub = { x: 0, z: -10 },
  power = { x: 48, z: 39 }
export const expandedCaches = [...freight, { x: 18, z: 20 }, { x: -23, z: -43 }, { x: 35, z: -5 }]
export const cabins = [
  { x: -23, z: 21 },
  { x: 45, z: -4 },
]
export const lookout = { x: 14.6, z: 11, height: 4.32 }
export const tunnel = { x: -14, width: 4.8, north: -18, south: 14, depth: 2.88 }
export const tread = 0.72
const run = 16 * tread
const left = tunnel.x - tunnel.width / 2,
  right = tunnel.x + tunnel.width / 2
const northLip = tunnel.north - run,
  southLip = tunnel.south + run
// The deck spans a real cut through the snow. Render and collide with the same slabs.
export const outpostFloor: Solid[] = [
  [(-82 + left) / 2, -2, 0, left + 82, 4, 154],
  [(82 + right) / 2, -2, 0, 82 - right, 4, 154],
  [tunnel.x, -2, (-77 + northLip) / 2, tunnel.width, 4, northLip + 77],
  [tunnel.x, -2, (77 + southLip) / 2, tunnel.width, 4, 77 - southLip],
  [tunnel.x, -0.2, -2, tunnel.width, 0.4, tunnel.south - tunnel.north],
  [tunnel.x, -tunnel.depth - 0.5, -2, tunnel.width, 1, southLip - northLip],
]
export const drops = [
  { x: tunnel.x, z: -4, y: -tunnel.depth, kind: 'barrier' },
  { x: lookout.x, z: lookout.z, y: lookout.height, kind: 'ammo' },
  { ...cabins[0], y: 0, kind: 'shield' },
  { ...cabins[1], y: 0, kind: 'ammo' },
  { x: -52, z: -21, y: 0, kind: 'shield' },
  { x: 49, z: 21, y: 0, kind: 'barrier' },
] as const
export const dropColors = { ammo: '#ffbc56', shield: '#5bfff1', barrier: '#c592ff' }
export type Kind =
  | 'cabin'
  | 'rail'
  | 'stairs'
  | 'wall'
  | 'depot'
  | 'cargo'
  | 'step'
  | 'ice'
  | 'crate'
  | 'panel'
  | 'door'
  | 'roof'
  | 'supply'
  | 'console'
export type Block = { kind: Kind; shape: Solid; hp: number; id: string }
export const isDoorClosed = (id: string, closed: string) => id === closed

export function layout(arena = false) {
  const blocks: Block[] = []
  const add = (
    kind: Kind,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    id = kind + '-' + blocks.length,
    y = 0,
  ) => {
    blocks.push({
      kind,
      id,
      shape: [x, y + h / 2, z, w, h, d],
      hp: kind === 'ice' ? 3 : kind === 'crate' ? 1 : kind === 'panel' ? 2 : 0,
    })
  }
  const width = arena ? 32 : 80,
    depth = arena ? 28 : 75
  for (const side of [-1, 1]) {
    add('wall', side * (width + 1), 0, 2, 8, 2 * depth + 4)
    add('wall', 0, side * (depth + 1), 2 * width, 8, 2)
    if (arena) {
      add('depot', side * 20, 0, 9, 6, 15)
      add('cargo', side * 11, side * 12, 10, 3.6, 4)
      add('cargo', side * 13, -side * 13, 4, 3.6, 10)
      add('ice', side * 7, 0, 2, 3, 7)
      add('panel', side * 5, side * 16, 5, 2.5, 0.45)
      add('crate', side * 2, side * 9, 2, 2, 2)
      continue
    }
    for (const x of [-68, -47, -21, 21, 47, 68]) add('depot', x, side * 64, 14, 8, 12)
    for (const z of [-50, -26, 3, 32, 50]) add('depot', side * 72, z, 9, 6, 14)
    add('depot', side * 15, -10, 16, 9, 15)
    for (const z of [-40, 2, 40]) add('cargo', side * 14, z, 12, 4, 4)
    for (const z of [-34, 36]) add('wall', side * 11, z, 14, 4, 1)
    add('cargo', side * 28, 30, 5, 4, 9)
    add('panel', side * 22, 7, 9, 2.8, 0.55)
    add('crate', side * 10, 14, 2, 2, 2)
  }
  if (!arena) {
    for (let i = 0; i < 16; i++) {
      const h = 0.18 * (i + 1)
      for (const z of [tunnel.south + (i + 0.5) * tread, tunnel.north - (i + 0.5) * tread])
        add('stairs', tunnel.x, z, tunnel.width, h, tread, undefined, -tunnel.depth)
    }
    const { x, z, height } = lookout
    add('step', x, z, 6.4, 0.32, 6.4, 'lookout', height - 0.32)
    for (let i = 1; i < 24; i++) add('step', x, z + 3.2 + (23.5 - i) * tread, 3.6, i * 0.18, tread)
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) add('rail', x + side * 2.85, z + end * 2.85, 0.42, height, 0.42)
      add('rail', x + side * 3.1, z, 0.2, 1, 6.4, undefined, height)
      add('rail', x + side * 2.5, z + 3.1, 1.4, 1, 0.2, undefined, height)
    }
    add('rail', x, z - 3.1, 6.4, 1, 0.2, undefined, height)
    for (const c of cabins) {
      // Open east and south entrances, with low sills on the other two walls.
      for (const side of [-1, 1]) {
        add('cabin', c.x + side * 3.2, c.z + 5, 3.6, 3.8, 0.36)
        add('cabin', c.x + 5, c.z + side * 3.2, 0.36, 3.8, 3.6)
        add('cabin', c.x + side * 3.6, c.z - 5, 2.8, 3.8, 0.36)
        add('cabin', c.x - 5, c.z + side * 3.6, 0.36, 3.8, 2.8)
      }
      for (const y of [0, 2.6]) {
        add('cabin', c.x, c.z - 5, 4.4, 1.2, 0.36, undefined, y)
        add('cabin', c.x - 5, c.z, 0.36, 1.2, 4.4, undefined, y)
      }
      add('roof', c.x, c.z, 11.3, 0.42, 11.3, undefined, 3.8)
      add('crate', c.x - 3, c.z - 3, 1.75, 1.35, 1.75)
    }
    for (const x of [-5.5, 5.5]) add('wall', x, -10, 1, 6, 3)
    add('roof', 0, -10, 14, 1, 15, '07', 7)
    add('door', 0, -34, 8, 5, 1, 'north')
    add('door', 0, 36, 8, 5, 1, 'south')
    for (const [x, z] of [
      [-34, 5],
      [-45, -6],
      [-35, -29],
      [-57, 5],
      [-50, 31],
      [-60, -41],
      [-31, 48],
      [41, -21],
      [52, 10],
      [59, 34],
      [18, -52],
    ])
      add('cargo', x, z, 12, 3.8, 4)
    add('ice', -30, 16, 1, 3.2, 9)
    add('ice', 0, 6, 8, 3.1, 1)
    add('ice', 45, -34, 1, 3, 8)
    add('roof', -43, -19, 7, 1, 21, 'gallery', 5)
    for (const side of [-1, 1]) add('wall', -43 + side * 3.5, -19, 0.6, 5, 21)
    for (const [i, t] of towers.entries()) {
      const count = 4 + i * 3
      add('step', t.x, t.z, 8, 0.18 * count, 7)
      for (let k = 1; k < count; k++)
        add('step', t.x, t.z + 3.5 + (count - k - 0.5) * 0.85, 6, 0.18 * k, 0.85)
      add('console', t.x, t.z, 1.1, 1.6, 1.1, 'tower' + i, 0.18 * count)
    }
    for (const p of [...switches, power]) add('console', p.x, p.z, 1.5, 2.2, 1.5)
    for (const c of expandedCaches) add('supply', c.x, c.z, 1.86, 1.12, 1.31)
  }
  return blocks
}
export const outpost = layout()
export const court = layout(true)
export function initialIntegrity(blocks: Block[]) {
  return Object.fromEntries(blocks.filter((b) => b.hp).map((b) => [b.id, b.hp])) as Record<
    string,
    number
  >
}
export function present(b: Block, hp: Record<string, number>, closed = '') {
  return b.kind === 'door' ? isDoorClosed(b.id, closed) : !b.hp || hp[b.id] > 0
}
export function hitBlock(
  blocks: Block[],
  hp: Record<string, number>,
  p: { x: number; y: number; z: number },
  amount: number,
) {
  const block = blocks.find(
    ({ id, shape: [x, y, z, w, h, d] }) =>
      hp[id] > 0 &&
      Math.abs(x - p.x) < w * 0.5 + 0.015 &&
      Math.abs(p.y - y) < h * 0.5 + 0.015 &&
      Math.abs(p.z - z) < d * 0.5 + 0.015,
  )
  if (block) hp[block.id] = Math.max(0, hp[block.id] - amount)
  return block
}
