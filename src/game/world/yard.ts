import * as T from 'three'
import {
  court,
  tread,
  outpostFloor,
  tunnel,
  lookout,
  cabins,
  drops,
  dropColors,
  outpost,
  present,
  hub,
  towers,
  power,
  switches,
  expandedCaches,
  type Block,
} from '../yard'
import type { Mission } from '../mission'
import { surface } from './landscape'

export function yardScene(assets: T.Group, kite: T.Group, arena = false) {
  const group = new T.Group()
  const blocks = arena ? court : outpost
  const shapes = new T.BoxGeometry()
  const paint = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.63 })
  const neon = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false })
  const blue = neon(0x71eaff),
    mint = neon(0x42ffac),
    red = neon(0xff3f61)
  const steel = paint(0x557285),
    dark = paint(0x203445),
    green = paint(0x078361),
    white = paint(0xbbd1d9)
  const batches = new Map<T.Material, T.Matrix4[]>()
  function box(m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m)!.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  }
  const snow = new T.MeshStandardMaterial({ color: 0xc7daef, map: surface(true) })
  const amber = neon(0xffbd52)
  const pickups: T.Group[] = []
  if (arena) box(snow, 0, -0.5, 0, 164, 1, 154)
  else {
    for (const [x, y, z, w, h, d] of outpostFloor) box(y < -3 ? steel : snow, x, y, z, w, h, d)
    for (const side of [-1, 1]) {
      const wall = tunnel.x + side * (tunnel.width / 2 - 0.04)
      box(dark, wall, -1.65, -2, 0.1, 2.46, 32)
      box(amber, wall - side * 0.06, -2.6, -2, 0.06, 0.05, 32)
      for (const mouth of [tunnel.south, tunnel.north]) {
        const sign = mouth > 0 ? 1 : -1
        box(amber, wall, 0.03, mouth + sign * 5.76, 0.12, 0.05, 11.52)
        box(steel, wall, 0.88, mouth, 0.24, 1.76, 0.24)
        box(amber, wall, 1.85, mouth, 0.25, 0.2, 0.25)
      }
    }
    for (let z = tunnel.north; z <= tunnel.south; z += 4) {
      box(dark, tunnel.x, -0.48, z, 4.8, 0.16, 0.44)
      box(blue, tunnel.x, -0.58, z, 2.4, 0.06, 0.21)
      for (const side of [-1, 1]) box(steel, tunnel.x + side * 2.21, -1.69, z, 0.26, 2.38, 0.32)
    }
    for (const c of cabins) {
      for (const side of [-1, 1]) {
        box(amber, c.x + side * 1.41, 1.85, c.z + 5.2, 0.085, 3.7, 0.08)
        box(amber, c.x + 5.2, 1.85, c.z + side * 1.41, 0.08, 3.7, 0.085)
        box(steel, c.x, 0.015, c.z + side * 3, 9.6, 0.026, 0.08)
        box(blue, c.x + side * 2, 3.73, c.z, 0.15, 0.06, 6)
      }
      box(steel, c.x, 4.53, c.z, 2.6, 0.68, 1.8)
      box(amber, c.x, 4.78, c.z, 2.68, 0.12, 1.88)
    }
    // Highlight the stair edges on both approaches to the deck.
    for (const side of [-1, 1]) {
      const edge = lookout.x + side * 1.77
      for (let i = 0; i < 23; i++) {
        const top = (23 - i) * 0.18
        const z = lookout.z + 3.2 + (i + 0.5) * tread
        box(dark, edge, top - 0.12, z, 0.14, 0.24, tread)
        box(amber, edge, top + 0.02, z, 0.115, 0.04, 0.7)
        if (i % 4 === 0) {
          box(steel, edge, top * 0.5, z, 0.19, top, 0.22)
          box(white, edge, top * 0.5, z, 0.2, 0.16, 0.23)
        }
      }
      box(steel, lookout.x + side * 3.08, 3.75, lookout.z, 0.3, 0.56, 6.4)
      for (let i = -2; i <= 2; i++)
        box(white, lookout.x + side * 3.08, 3.72, lookout.z + i * 0.72, 0.33, 0.26, 0.36)
    }
    const post = lookout.x + 3
    box(steel, post, 6.15, lookout.z - 3, 0.18, 4.6, 0.18)
    box(red, post, 8.5, lookout.z - 3, 0.33, 0.35, 0.33)
    for (const drop of drops) {
      const pickup = new T.Group()
      const color = neon(new T.Color(dropColors[drop.kind]).getHex())
      const core = new T.Mesh(shapes, dark)
      core.scale.set(0.8, 0.55, 0.53)
      const ring = new T.Mesh(new T.TorusGeometry(0.59, 0.022, 6, 32), color)
      ring.rotation.x = Math.PI / 2
      pickup.add(core, ring)
      for (const side of [-1, 1]) {
        const strip = new T.Mesh(shapes, color)
        strip.scale.set(0.083, 0.59, 0.57)
        strip.position.x = side * 0.3
        pickup.add(strip)
      }
      const badge = new T.Mesh(new T.OctahedronGeometry(0.18), color)
      badge.position.y = 0.63
      pickup.add(badge)
      pickup.position.set(drop.x, drop.y + 0.65, drop.z)
      pickups.push(pickup)
      group.add(pickup)
    }
  }
  const movable: { b: Block; mesh: T.Mesh; cracks: T.Group; brokenAt: number }[] = []

  for (const b of blocks) {
    const [x, y, z, w, h, d] = b.shape
    if (b.kind === 'stairs' || b.kind === 'rail' || b.kind === 'cabin') {
      box(b.kind === 'stairs' ? steel : dark, x, y, z, w, h, d)
      if (b.kind === 'stairs') box(amber, x, y + h / 2 + 0.008, z, w, 0.018, 0.045)
      else {
        box(steel, x, y + h / 2 - 0.07, z, w + 0.03, 0.14, d + 0.03)
        box(b.kind === 'rail' ? amber : white, x, y + h * 0.22, z, w + 0.04, 0.12, d + 0.04)
      }
      continue
    }
    if (b.hp || b.kind === 'door') {
      const mesh = new T.Mesh(
        shapes,
        b.kind === 'ice' ? paint(0x61bedb) : b.kind === 'door' ? red : green,
      )
      mesh.position.set(x, y, z)
      mesh.scale.set(w, h, d)
      const border = new T.LineSegments(
        new T.EdgesGeometry(shapes),
        new T.LineBasicMaterial({ color: 0xbafffb }),
      )
      mesh.add(border)
      const cracks = new T.Group()
      for (let i = 0; i < 9; i++) {
        const piece = new T.Mesh(shapes, white)
        piece.scale.set(0.017, 0.21, 1.02)
        piece.position.set(Math.sin(i) * 0.16, (i % 5) * 0.17 - 0.35, 0)
        piece.rotation.z = Math.cos(i) * 1.1
        if (w < d) {
          piece.scale.set(1.02, 0.21, 0.015)
          piece.rotation.set(Math.cos(i), 0, 0)
          piece.position.z = piece.position.x
          piece.position.x = 0
        }
        cracks.add(piece)
      }
      mesh.add(cracks)
      group.add(mesh)
      movable.push({ b, mesh, cracks, brokenAt: -1 })
      continue
    }
    if (b.kind === 'supply') {
      const lod = new T.LOD()
      for (const name of ['Cargo', 'CargoFar']) {
        const m = assets.getObjectByName(name)!.clone()
        m.position.setScalar(0)
        lod.addLevel(m, name === 'Cargo' ? 0 : 24, 0.1)
      }
      lod.position.set(x, 0, z)
      group.add(lod)

      continue
    }
    box(
      b.kind === 'cargo' ? green : b.kind === 'console' ? dark : b.kind === 'step' ? steel : dark,
      x,
      y,
      z,
      w,
      h,
      d,
    )
    if (b.kind === 'step') {
      box(blue, x, y + h / 2 + 0.01, z + d / 2 - 0.04, w, 0.028, 0.06)
      continue
    }
    box(white, x, y + h * 0.5, z, w + 0.15, 0.16, d + 0.15)
    for (const s of [-1, 1]) {
      box(steel, x + s * (w / 2 - 0.14), y, z, 0.33, h, d + 0.15)
      box(
        b.kind === 'console' ? blue : mint,
        x,
        y + h * 0.26,
        z + s * (d / 2 + 0.045),
        w * 0.88,
        0.12,
        0.08,
      )
      box(steel, x + s * (w / 2 + 0.03), y + h * 0.24, z, 0.1, 0.5, d)
      if (b.kind === 'depot' || b.kind === 'cargo' || b.kind === 'wall') {
        for (let i = 1; i < w; i += 1.6)
          box(steel, x - w * 0.5 + i, y, z + s * d * 0.5, 0.11, h, 0.13)
      }
    }
  }
  const blades: T.Group[] = []
  if (!arena) {
    for (const [i, t] of towers.entries()) {
      const top = 13 + i * 3
      const z = t.z - 2.6
      box(white, t.x, top / 2, z, 0.8, top, 0.8)
      box(red, t.x, top + 0.53, z, 0.4, 0.18, 0.4)
      const fan = new T.Group()
      for (let j = 0; j < 3; j++) {
        const arm = new T.Mesh(new T.BoxGeometry(0.54, 6, 0.29).translate(0, 3, 0), white)
        arm.rotation.z = (j * 2 * Math.PI) / 3
        fan.add(arm)
      }
      fan.position.set(t.x, top, z + 0.6)
      group.add(fan)
      blades.push(fan)
    }
    for (const s of [-1, 1]) {
      box(mint, s * 4.4, 0.022, 0, 0.12, 0.02, 126)
      for (let i = 0; i < 11; i++) box(steel, s * 5.1, 0.012, 50 - i * 10, 0.33, 0.022, 5)
      for (let i = 0; i < 4; i++) {
        box(steel, s * 6.9, 3.5, -4 - i * 4, 0.16, 7, 0.18)
        box(mint, s * 6.75, 3.5, -4 - i * 4, 0.07, 6, 0.14)
      }
    }
    const gate = assets.getObjectByName('Airlock')!.clone()
    gate.position.set(0, 0, -10)
    group.add(gate)
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#102534'
    ctx.fillRect(0, 0, 1024, 128)
    ctx.fillStyle = '#abffda'
    ctx.font = 'bold 85px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('NORTH   /   07', 512, 95)
    const sign = new T.Mesh(
      new T.PlaneGeometry(11, 1.35),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas) }),
    )
    sign.position.set(0, 7.1, -2.43)
    group.add(sign)
    for (const c of expandedCaches) box(blue, c.x, 1.03, c.z, 1.96, 0.06, 1.36)
    for (const p of [...switches, power]) box(blue, p.x, 2.05, p.z, 1.58, 0.14, 1.58)
  } else {
    for (const s of [-1, 1]) {
      box(s < 0 ? red : blue, 0, 0.02, 22 * s, 14, 0.02, 0.25)
      box(s < 0 ? red : blue, 0, 4.5, 27.95 * s, 24, 0.25, 0.12)
    }
  }
  for (const [material, transforms] of batches) {
    const batch = new T.InstancedMesh(shapes, material, transforms.length)
    transforms.forEach((m, i) => batch.setMatrixAt(i, m))
    batch.receiveShadow = true
    group.add(batch)
  }
  const marker = new T.Mesh(new T.OctahedronGeometry(0.68), mint)
  const ring = new T.Mesh(new T.RingGeometry(arena ? 4.8 : 2.82, arena ? 5 : 3, 64), mint)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.06
  const aircraft = kite.clone()
  const rotors = Array.from({ length: 4 }, (_, i) => aircraft.getObjectByName('Fan' + i)!)
  group.add(marker, ring, aircraft)
  const debris = Array.from(
    { length: 12 },
    () => new T.Mesh(new T.BoxGeometry(0.24, 0.27, 0.16), white),
  )
  group.add(...debris)
  return {
    group,
    update(m: Mission, hp = m.integrity) {
      const t = m.elapsed
      pickups.forEach((mesh, i) => {
        mesh.visible = !m.taken[i]
        mesh.position.y = drops[i].y + 0.65 + Math.sin(t * 2.5 + i) * 0.1
        mesh.rotation.y = t * 1.4
      })
      blades.forEach(
        (b, i) => (b.rotation.z = t * (m.operation === 'wind' && m.online[i] ? 2.2 : 0.52) + i),
      )
      const goal = m.target
      marker.visible = !arena && !!goal && !m.extracting
      ring.visible = arena || m.extracting
      if (goal && !arena) {
        marker.position.set(goal.x, 4.4 + Math.sin(t * 2) * 0.32, goal.z)
        marker.rotation.y = t
        ring.position.set(goal.x, 0.06, goal.z)
      }
      aircraft.visible = m.operation === 'coolant'
      if (aircraft.visible) {
        // Clear the remaining ice even if the escort takes a side route.
        const rise = 1.65 * (1 - T.MathUtils.smoothstep(Math.abs(m.droneZ - 6), 2, 9))
        aircraft.position.set(hub.x, 2.6 + rise + Math.sin(t * 2) * 0.09, m.droneZ)
        rotors.forEach((r, i) => (r.rotation.y = t * (i % 2 ? 30 : -30)))
      }
      let burst: (typeof movable)[number] | undefined
      for (const part of movable) {
        const { b, mesh, cracks } = part
        const visible = present(b, hp, m.closed)
        if (mesh.visible && !visible && b.hp) part.brokenAt = t
        if (visible) part.brokenAt = -1
        mesh.visible = visible
        cracks.visible = b.hp > 0 && hp[b.id] < b.hp
        if (!visible && part.brokenAt >= 0 && t - part.brokenAt < 0.74) burst = part
      }
      debris.forEach((d, i) => {
        d.visible = !!burst
        if (!burst) return
        const a = t - burst.brokenAt
        d.position.copy(burst.mesh.position)
        d.position.x += Math.sin(i * 17) * a * 3
        d.position.z += Math.cos(i * 17) * a * 3
        d.position.y += a * (2 + (i % 4)) - 9 * a * a
        d.rotation.set(i * a, a * i * 2, a * 3)
      })
    },
  }
}
