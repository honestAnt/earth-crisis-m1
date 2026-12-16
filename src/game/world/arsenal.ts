import * as T from 'three'
import type { Device } from '../devices'
import type { Encounter } from '../encounter'

// Stylised Northern-07 props. The luminous bands match the HUD and impact colours.
export function prop(device: Device) {
  const root = new T.Group()
  const dark = new T.MeshStandardMaterial({ color: 0x172431, metalness: 0.48, roughness: 0.42 })
  const steel = new T.MeshStandardMaterial({ color: 0x586e7f, metalness: 0.55, roughness: 0.36 })
  const enamel = new T.MeshStandardMaterial({ color: device.color, roughness: 0.34 })
  const glow = new T.MeshBasicMaterial({ color: device.color, toneMapped: false })
  const box = new T.BoxGeometry()
  const drum = new T.CylinderGeometry(1, 1, 1, 16)
  const tube = drum.clone().rotateX(Math.PI / 2)
  function part(
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    parent = root,
  ) {
    const m = new T.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    parent.add(m)
    return m
  }
  const name = device.model
  if (name === 'Grenade') {
    part(new T.DodecahedronGeometry(1, 1), dark, 0, 0, 0.09, 0.092, 0.115, 0.092)
    for (const s of [-1, 1]) part(drum, steel, 0, s * 0.071, 0.09, 0.079, 0.022, 0.079)
    part(drum, glow, 0, 0, 0.09, 0.094, 0.014, 0.094)
    part(drum, enamel, 0, 0.105, 0.09, 0.046, 0.037, 0.046)
    part(box, steel, 0.036, 0.132, 0.09, 0.16, 0.018, 0.055)
    part(box, steel, 0.113, 0.06, 0.09, 0.018, 0.15, 0.055).rotation.z = 0.22
    part(new T.TorusGeometry(0.033, 0.006), steel, -0.055, 0.113, 0.13, 1, 1, 1)
    return root
  }
  const heavy = name === 'Gatling' || name === 'Rocket'
  if (heavy) {
    part(tube, dark, 0, 0, 0.05, 0.129, 0.129, 0.51)
    for (const z of [-0.18, 0.12, 0.25]) {
      part(tube, steel, 0, 0, z, 0.14, 0.14, 0.038)
      part(tube, glow, 0, 0, z - 0.028, 0.132, 0.132, 0.012)
    }
    if (name === 'Gatling') {
      const spin = new T.Group()
      spin.name = 'Spin'
      root.add(spin)
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        part(tube, steel, 0.076 * Math.cos(a), 0.076 * Math.sin(a), -0.43, 0.032, 0.032, 0.49, spin)
      }
      for (const z of [-0.58, -0.33]) part(tube, dark, 0, 0, z, 0.113, 0.113, 0.045, spin)
    } else {
      part(tube, enamel, 0, 0, -0.37, 0.104, 0.104, 0.36)
      part(new T.ConeGeometry(0.12, 0.29, 12).rotateX(-Math.PI / 2), dark, 0, 0, -0.66, 1, 1, 1)
      part(box, steel, -0.13, 0.08, 0, 0.09, 0.13, 0.24)
      part(box, glow, -0.13, 0.08, 0.121, 0.06, 0.08, 0.006)
    }
    return root
  }
  part(box, dark, 0, -0.024, 0.015, 0.113, 0.14, 0.5)
  part(box, steel, 0, 0.04, 0.025, 0.12, 0.035, 0.49)
  for (const s of [-1, 1]) {
    part(box, enamel, s * 0.059, -0.017, 0.062, 0.012, 0.061, 0.26)
    for (let i = 0; i < 7; i++)
      part(box, dark, s * 0.066, -0.012, i * 0.028, 0.008, 0.038, 0.012).rotation.x = 0.25
  }
  if (name === 'Scatter') {
    for (const s of [-1, 1]) part(tube, steel, 0.037 * s, 0.012, -0.36, 0.036, 0.036, 0.55)
    for (let i = 0; i < 7; i++) part(box, enamel, 0, -0.045, -0.44 + i * 0.03, 0.15, 0.065, 0.024)
    part(box, glow, 0, 0.067, -0.2, 0.016, 0.022, 0.035)
  } else {
    part(tube, steel, 0, 0, -0.41, 0.026, 0.026, 0.44)
    if (name === 'DP28') {
      for (const [height, r, mat] of [
        [0.06, 0.163, dark],
        [0.08, 0.152, enamel],
        [0.09, 0.149, steel],
        [0.1, 0.11, dark],
        [0.11, 0.032, glow],
      ] as const)
        part(drum, mat, 0, height, -0.045, r, 0.019, r)
    } else {
      for (const z of [-0.19, 0.065]) part(box, steel, 0, 0.1, z, 0.049, 0.11, 0.04)
      part(box, dark, 0, 0.15, -0.055, 0.069, 0.033, 0.37)
      part(box, glow, 0, 0.15, 0.133, 0.036, 0.01, 0.009)
      part(box, dark, 0, 0, -0.32, 0.091, 0.096, 0.28)
    }
  }
  return root
}

export function flightEffects(scene: T.Scene) {
  const sparks = Array.from({ length: 4 }, () => {
    const dot = new T.Mesh(
      new T.IcosahedronGeometry(0.12, 1),
      new T.MeshBasicMaterial({ toneMapped: false }),
    )
    scene.add(dot)
    return dot
  })
  const wave = new T.Mesh(
    new T.IcosahedronGeometry(1, 2),
    new T.MeshBasicMaterial({
      color: 0xff8f36,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
  )
  const ring = new T.Mesh(new T.TorusGeometry(1, 0.021, 6, 48), wave.material)
  ring.rotation.x = Math.PI / 2
  wave.add(ring)
  scene.add(wave)
  return (state: Encounter) => {
    sparks.forEach((dot, i) => {
      const projectile = state.projectiles[i]
      dot.visible = !!projectile
      if (!projectile) return
      dot.position.copy(projectile.pos)
      dot.material.color.setHex(projectile.gravity ? 0xbfff73 : 0xff8a37)
    })
    const blast = state.blast
    wave.visible = !!blast
    if (blast) {
      wave.position.copy(blast.point)
      const fade = blast.time / 0.46
      wave.scale.setScalar(blast.radius * (1 - fade ** 3))
      wave.material.opacity = fade * 0.62
    }
  }
}
