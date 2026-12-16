import * as T from 'three'
import type { UnitKind, Watcher } from '../encounter'

// Local +Z is forward. Reuse the station's articulated rig and its sensor optics.
export function unit(scene: T.Scene, model: (name: string) => T.Object3D, kind: UnitKind) {
  const walker = kind === 'walker'
  const body = walker ? model('Sentinel') : new T.Group()
  const signal = new T.MeshBasicMaterial({ color: 0xff2547, toneMapped: false })
  const steel = new T.MeshStandardMaterial({ color: 0x293849, metalness: 0.36 })
  const shell = new T.MeshStandardMaterial({ color: 0xb2c7cf })
  const trim = new T.MeshStandardMaterial({ color: 0xaf2037 })
  const cube = new T.BoxGeometry()
  function part(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new T.Mesh(cube, mat)
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const joints = walker
    ? ['L', 'R'].map((side) => ({
        hip: body.getObjectByName('Hip' + side)!,
        knee: body.getObjectByName('Knee' + side)!,
        ankle: body.getObjectByName('Ankle' + side)!,
        arm: body.getObjectByName('Arm' + side)!,
      }))
    : []
  const rotors: T.Mesh[] = []
  const muzzle = new T.Object3D()
  if (walker) {
    const arm = joints[0].arm
    part(arm, steel, -0.05, -0.93, 0.09, 0.34, 0.77, 0.33)
    part(arm, trim, -0.05, -1.16, 0.09, 0.37, 0.14, 0.36)
    part(arm, signal, -0.05, -1.33, 0.09, 0.21, 0.07, 0.21)
    arm.add(muzzle)
    muzzle.position.set(-0.05, -1.37, 0.09)
  } else {
    const sensor = model('Watcher')
    sensor.position.setScalar(0)
    body.add(sensor, muzzle)
    muzzle.position.z = 0.48
    if (kind === 'drone') {
      for (const s of [-1, 1])
        for (const end of [-1, 1]) {
          part(body, steel, s * 0.52, 0.1, end * 0.31, 0.95, 0.11, 0.14).rotation.y =
            -s * end * 0.56
          part(body, trim, s * 0.91, 0.19, end * 0.58, 0.21, 0.26, 0.21)
          rotors.push(part(body, steel, s * 0.91, 0.35, end * 0.58, 1.02, 0.036, 0.12))
        }
    } else if (kind === 'turret') {
      part(body, steel, 0, -0.78, 0, 0.94, 1.33, 0.94)
      part(body, shell, 0, -1.27, 0, 1.54, 0.36, 1.54)
      part(body, trim, 0, -0.49, 0, 1.21, 0.23, 1.21)
      for (const s of [-1, 1]) {
        part(body, steel, s * 0.64, 0, 0.71, 0.31, 0.32, 1.19)
        part(body, signal, s * 0.64, 0, 1.33, 0.2, 0.2, 0.08)
      }
      muzzle.position.set(0.64, 0, 1.4)
    } else if (kind === 'fighter') {
      sensor.position.z = 1
      const hull = new T.Mesh(new T.ConeGeometry(0.83, 4.8, 6), steel)
      hull.rotation.x = Math.PI / 2
      body.add(hull)
      for (const s of [-1, 1]) {
        part(body, shell, s * 1.64, 0, -0.67, 3.3, 0.18, 1.36).rotation.y = s * 0.54
        part(body, trim, s * 0.7, 0.55, -1.89, 0.16, 1.35, 0.86).rotation.z = -s * 0.36
        part(body, signal, s * 0.44, 0, -2.39, 0.36, 0.37, 0.5)
      }
      muzzle.position.set(0, -0.43, 0.4)
    }
  }
  body.traverse((child) => {
    if (child instanceof T.Mesh && child.material.name === 'Fault') child.material = signal
  })
  const halo = new T.Mesh(new T.TorusGeometry(0.86, 0.023, 6, 40), signal)
  const beam = new T.Mesh(new T.BoxGeometry(0.047, 0.047, 1).translate(0, 0, 0.5), signal)
  const contact = new T.Mesh(
    new T.CircleGeometry(0.66, 20),
    new T.MeshBasicMaterial({
      color: 0x071320,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  )
  contact.rotation.x = -Math.PI / 2
  scene.add(body, contact, halo, beam)
  const target = new T.Vector3()

  return (bot: Watcher | undefined, t: number, camera: T.Camera, index: number) => {
    beam.visible = halo.visible = contact.visible = false
    body.visible = !!bot && Math.hypot(camera.position.x - bot.x, camera.position.z - bot.z) < 75
    if (!body.visible || !bot) return
    const fall = T.MathUtils.smoothstep(bot.down, 0, 1)
    const alive = bot.remaining > 0
    signal.color.setHex(bot.stagger > 0.12 ? 0xffffff : alive ? 0xff2441 : 0x59efa3)
    body.position.copy(bot)
    body.rotation.set(0, bot.yaw, 0, 'YXZ')
    if (walker) {
      const gait = bot.speed * (1 - fall)
      const idle = Math.sin(t * 2.6 + index) * (1 - fall)
      const aim = alive ? Math.min(1, bot.charge * 5 + bot.cooldown * 2) : 0
      const buckle = Math.sin(fall * Math.PI)
      const sway = Math.sin(bot.stride) * gait
      let height = 0
      joints.forEach(({ hip, knee, ankle, arm }, i) => {
        const phase = bot.stride + i * Math.PI
        const swing = Math.sin(phase) * gait * 0.46
        const bend =
          Math.max(0, Math.cos(phase)) * gait * 0.69 + buckle * 1.52 + fall * (i ? 0.56 : 0.24)
        hip.rotation.x = -swing - bend * 0.56
        hip.rotation.z =
          (i ? 1 : -1) *
          (fall * 0.18 + (bot.state === 'cooldown' ? gait * (0.14 + swing * 0.24) : 0))
        knee.rotation.x = bend
        ankle.rotation.x = -hip.rotation.x - bend
        arm.rotation.x =
          (swing - 0.18 + idle * 0.07) * (1 - aim) -
          aim * (i ? 0.76 : 1.55) -
          bot.flash -
          bot.stagger -
          fall * 0.25
        arm.rotation.z = (i ? 1 : -1) * (0.11 + aim * 0.09 + buckle + fall * 0.53)
        height = Math.max(
          height,
          0.46 * Math.cos(hip.rotation.x) + 0.44 * Math.cos(ankle.rotation.x),
        )
      })
      // Buckle at the knees, tip onto the backpack, then settle at its depth.
      body.rotation.x =
        (0.09 * gait - bot.stagger + 0.025 * idle) * (1 - fall) - (Math.PI / 2) * fall
      body.rotation.z = (sway * 0.05 + idle * 0.018) * (1 - fall)
      body.position.y = T.MathUtils.lerp(height - 0.9, 0.4, fall) + 0.08 * buckle
      body.translateX(sway * 0.055)
      contact.position.set(
        bot.x - Math.sin(bot.yaw) * fall,
        0.035,
        bot.z - Math.cos(bot.yaw) * fall,
      )
      contact.scale.y = 1 + fall
      contact.rotation.z = bot.yaw
      contact.visible = true
    } else {
      if (kind === 'pod' && alive) body.lookAt(camera.position)
      if (kind === 'fighter') body.rotation.z = 0.34
      if (kind === 'turret') body.position.y -= fall * 0.94
      else body.rotation.z += fall * Math.PI + (alive ? Math.sin(t * 3 + index) * 0.09 : 0)
      if (alive) rotors.forEach((r, i) => (r.rotation.y = t * (i % 2 ? 41 : -41)))
    }
    halo.visible = bot.state === 'charging' || bot.remaining === 1
    if (halo.visible) {
      halo.position.copy(bot)
      halo.quaternion.copy(camera.quaternion)
      halo.scale.setScalar((kind === 'fighter' ? 2.6 : 1) * (1 - bot.charge * 0.55))
    }
    if (alive && bot.flash && bot.shot) {
      beam.visible = true
      muzzle.getWorldPosition(beam.position)
      target.copy(bot.shot)
      beam.scale.z = beam.position.distanceTo(target)
      beam.lookAt(target)
    }
  }
}
