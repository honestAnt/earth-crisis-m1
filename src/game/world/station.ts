import * as T from 'three'
import type { Solid } from '../physics'
import { caches, exit, radius, relay } from '../mission'
import { surface, tracks } from './landscape'

export function station(scene: T.Group, assets: T.Group) {
  tracks(scene)
  const solids: Solid[] = []
  const batches = new Map<T.Material, T.Matrix4[]>()
  const metal = (color: number) =>
    new T.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.18 })
  const glow = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false })
  const dark = metal(0x293745),
    steel = metal(0x57697c),
    stripeGreen = metal(0x16bf70)
  const concrete = new T.MeshStandardMaterial({ color: 0x758492, map: surface(false) })
  const snow = new T.MeshStandardMaterial({ color: 0xc1d6ec, map: surface(true) })
  const guideLight = glow(0x76ffb4),
    cold = glow(0xb0f4ff),
    red = glow(0xff3731)

  function box(
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    solid = false,
  ) {
    if (solid) solids.push([x, y, z, w, h, d])
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  }
  function model(name: string, x: number, z: number, w: number, h: number, d: number, y = 0) {
    const obj = assets.getObjectByName(name)?.clone()
    if (!obj) throw new Error('Missing station model ' + name)
    const far = assets.getObjectByName(name + 'Far')?.clone()
    let root: T.Object3D = obj
    if (far) {
      obj.position.setScalar(0)
      far.position.setScalar(0)
      const lod = new T.LOD()
      lod.addLevel(obj, 0)
      lod.addLevel(far, name === 'Cargo' ? 23 : 32, 0.1)
      root = lod
    }
    root.position.set(x, y, z)
    root.traverse((o) => {
      o.castShadow = o.receiveShadow = true
    })
    scene.add(root)
    if (w > 0) solids.push([x, y + h / 2, z, w, h, d])
    return root
  }
  function light(x: number, y: number, z: number, color: number, intensity: number) {
    const lamp = new T.PointLight(color, intensity, 15)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  function sign(text: string, x: number, y: number, z: number, w: number, h: number) {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 256
    const ctx = canvas.getContext('2d')!
    ctx.font = '900 238px Arial'
    ctx.fillStyle = '#e3e9e9'
    ctx.textAlign = 'center'
    ctx.fillText(text, 512, 212, 1000)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const label = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true }),
    )
    label.position.set(x, y, z)
    scene.add(label)
  }

  // Continuous floor and closed perimeter. The airlock has ten metres of clearance.
  box(snow, 0, -0.5, 12, 70, 1, 44, true)
  box(dark, 0, -0.5, -27, 70, 1, 34, true)
  box(concrete, 0, 3, 33, 70, 6, 2, true)
  box(concrete, 0, 5, -43, 70, 10, 2, true)
  box(dark, 0, 9, -27, 70, 1, 34, true)
  box(concrete, 0, 10.5, -11, 12, 9, 3, true)
  // The opening needs two independent jambs, not one solid across the doorway.
  model('Airlock', 0, -10, 0, 0, 0)
  box(guideLight, 0, 5.87, -8.5, 8, 0.09, 0.24)
  sign('07', 0, 10.5, -9.45, 21, 8)
  sign('RELAY   /   07', 0, 5.6, -41.95, 9, 1.5)
  light(0, 4.4, -8, 0x32ff86, 165)
  light(0, 2.5, -34, 0x36dfff, 36)

  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const cable = new T.QuadraticBezierCurve3(
        new T.Vector3(s * 7, 11, -9.5),
        new T.Vector3(s * 13, 4 + i * 2, 2),
        new T.Vector3(s * 16, 7, 15),
      )
      scene.add(new T.Mesh(new T.TubeGeometry(cable, 24, 0.045, 5), dark))
    }
    box(steel, s * 16, 6.6, 15, 0.14, 1.2, 0.14)
    box(concrete, s * 33, 3, 11, 2, 6, 44, true)
    box(concrete, s * 12, 4.5, -27, 1, 9, 34, true)
    box(concrete, s * 20.5, 6, -11, 29, 12, 2, true)
    solids.push([s * 5.5, 3, -10, 1, 6, 3])
    box(snow, s * 20.5, 12.1, -11, 29, 0.24, 2.2)
    for (let n = 0; n < 7; n++) {
      const x = s * (7 + n * 4)
      box(steel, x, 6, -9.88, 0.48, 12, 0.32)
      box(dark, x + 2 * s, 8, -9.91, 3.5, 1.4, 0.28)
      for (let k = 0; k < 5; k++)
        box(guideLight, x + s * (0.7 + k * 0.65), 8.1, -9.74, 0.56, 0.75, 0.1)
      box(steel, x, 12.75, -10, 0.09, 1.5, 0.09)
    }
    box(steel, s * 19, 13.4, -10, 26, 0.08, 0.08)
    box(steel, s * 19, 12.85, -10, 26, 0.08, 0.08)
    for (let k = 0; k < 3; k++) {
      const x = s * (10 + 7 * k),
        h = 14 + ((k + (s + 1)) % 3) * 2
      box(dark, x, h / 2, -19, 6.8, h, 13)
      box(steel, x, h, -19, 7, 0.5, 13)
      box(steel, x, h + 3, -17, 0.27, 6, 0.27)
      box(red, x, h + 6, -17, 0.31, 0.32, 0.31)
      for (let i = 0; i < 4; i++) box(steel, x, h + 2 + i * 0.55, -17, 1.9, 0.1, 0.1)
      for (let i = 0; i < 6; i++)
        box(guideLight, x + i * 0.86 - 2.3, h - 1, -12.45, 0.7, 0.63, 0.12)
    }
    // Snow-covered service depots and cargo flank the approach.
    for (const z of [1, 19]) {
      box(dark, s * 22, 3, z, 13, 6, 12, true)
      box(snow, s * 22, 6.1, z, 13.3, 0.3, 12.3)
      for (let i = 0; i < 10; i++) box(steel, s * 15.47, 3, z - 5.5 + i * 1.22, 0.15, 6, 0.13)
      box(stripeGreen, s * 15.39, 4.8, z, 0.1, 0.6, 12)
      box(steel, s * 22, 2, z + 6.05, 9, 4, 0.1)
      box(guideLight, s * 22, 4.2, z + 6.1, 6, 0.12, 0.15)
    }
    for (const z of [3, 24]) model('Cargo', s * 8, z, 1.86, 1.12, 1.31)
    model('Cargo', s * 8, 3, 1.86, 1.12, 1.31, 1.12)
    model('Generator', s * 11, -6, 4, 4.58, 3.4)
    for (const z of [-16, -24, -32, -39]) {
      model('Generator', s * 8, z, 4, 4.58, 3.4)
      box(steel, s * 11, 4, z, 1, 8, 1, true)
      box(steel, 0, 8, z, 22, 1, 1)
      box(cold, s * 2.4, 7.45, z, 3, 0.1, 0.38)
      if (s === 1) light(0, 6, z, 0x93ceff, 110)
      box(cold, s * 4, 0.03, z, 0.13, 0.04, 6)
    }
    box(stripeGreen, s * 3.5, 0.015, -26, 0.09, 0.025, 32)
    box(steel, s * 4.5, 7, -26, 0.48, 0.48, 32)
    for (let n = 0; n < 16; n++) box(steel, s * 1.6, 0.006, -11 - n * 2, 3.15, 0.01, 1.96)
    for (const z of [-6, 1, 8, 18, 25]) {
      box(dark, s * 5, 0.8, z, 0.24, 1.6, 0.24, true)
      box(stripeGreen, s * 5, 1.17, z, 0.26, 0.46, 0.26)
      box(guideLight, s * 5, 1.52, z, 0.27, 0.18, 0.27)
    }
  }
  const dome = new T.Mesh(
    new T.IcosahedronGeometry(4, 3),
    new T.MeshStandardMaterial({ color: 0xd2dbe1, flatShading: true }),
  )
  dome.position.set(16, 18, -23)
  scene.add(dome)
  const reactor = new T.Mesh(new T.CylinderGeometry(6, 9, 31, 24), steel)
  reactor.position.set(-32, 15.5, -47)
  scene.add(reactor)
  for (const y of [24, 29, 31]) {
    const band = new T.Mesh(
      new T.CylinderGeometry(6.9, 6.9, 0.58, 24),
      y === 29 ? guideLight : dark,
    )
    band.position.set(-32, y, -47)
    scene.add(band)
  }
  for (const cache of caches) model('Cargo', cache.x, cache.z, 1.86, 1.12, 1.31)
  const terminal = model('Relay', relay.x, relay.z, 2.48, 3.24, 1.65)
  for (const [material, matrices] of batches) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), material, matrices.length)
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.receiveShadow = true
    mesh.castShadow = material instanceof T.MeshStandardMaterial
    scene.add(mesh)
  }
  const beacon = new T.Group()
  const green = glow(0x55ffcb)
  const ring = new T.Mesh(new T.RingGeometry(radius - 0.14, radius, 80), green)
  ring.rotation.x = -Math.PI / 2
  beacon.add(ring)
  for (const s of [-1, 1]) {
    const rod = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 3), green)
    rod.position.set(s * radius, 1.5, 0)
    beacon.add(rod)
  }
  beacon.position.set(exit.x, 0.045, exit.z)
  beacon.visible = false
  scene.add(beacon)
  return { solids, beacon, terminal, guideLight }
}
