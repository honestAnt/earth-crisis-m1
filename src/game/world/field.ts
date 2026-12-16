import { tracers } from './tracers'
import { prop, flightEffects } from './arsenal'
import { unit } from './units'
import * as T from 'three'
import { devices, rifle } from '../devices'
import { expansionPatrols, type Encounter } from '../encounter'

export function fieldScene(scene: T.Scene, kit: T.Group) {
  function model(name: string) {
    const obj = kit.getObjectByName(name)?.clone()
    if (!obj) throw new Error('Missing field model ' + name)
    return obj
  }
  const watchers = expansionPatrols.map((zone) => unit(scene, model, zone.kind))
  // Draw the instrument in a separate depth buffer so it cannot intersect a wall.
  const overlay = new T.Scene()
  const lens = new T.PerspectiveCamera(70, 1, 0.01, 125)
  const held = new T.Group()
  const models = devices.map((d) => {
    const mesh = kit.getObjectByName(d.model) ? model(d.model) : prop(d)
    mesh.position.setScalar(0)
    held.add(mesh)
    return mesh
  })
  const fill = new T.HemisphereLight(0xc2e6ff, 0x283a4b, 1.7)
  const key = new T.DirectionalLight(0xffffff, 2)
  key.position.set(-3, 5, 1)
  overlay.add(held, fill, key)
  const flare = new T.Mesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({
      color: rifle.color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  flare.position.set(0, 0.006, -0.65)
  held.add(flare)
  const spin = held.getObjectByName('Spin')!
  const effects = flightEffects(scene)
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.012, 0.006, 1, 8).rotateX(Math.PI / 2).translate(0, 0, -0.5),
    new T.MeshBasicMaterial({ color: 0x6bffbb, transparent: true, toneMapped: false }),
  )
  overlay.add(beam)
  const outer = new T.Mesh(
    beam.geometry,
    new T.MeshBasicMaterial({
      color: 0x26ffab,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  outer.scale.set(3.5, 3.5, 1)
  beam.add(outer)
  const burst = new T.Mesh(
    new T.RingGeometry(0.83, 1, 32),
    new T.MeshBasicMaterial({ color: 0x68ffce, transparent: true, toneMapped: false }),
  )
  overlay.add(burst)
  const target = new T.Vector3()
  const endpoint = new T.Vector3()
  const trails = tracers(scene)
  const start = new T.Vector3()
  function fire(camera: T.Camera, aim: T.Vector3, state: Encounter, time: number, aiming: boolean) {
    endpoint.copy(camera.position).addScaledVector(aim, state.beamLength)
    const { capacity, effect, color } = state.device
    if (!capacity || state.beamLength < 1 || effect === 'rocket' || effect === 'lob') return
    start
      .set(aiming ? 0 : 0.07, aiming ? -0.07 : -0.15, -0.85)
      .applyQuaternion(camera.quaternion)
      .add(camera.position)
    trails.emit(start, endpoint, time, color)
    for (const end of state.spreadEnds) trails.emit(start, end, time, color)
  }

  function update(
    state: Encounter,
    t: number,
    camera: T.Camera,
    moving: boolean,
    night: boolean,
    aiming = false,
  ) {
    models.forEach((m, i) => (m.visible = i === state.slot))
    effects(state)
    trails.update(t)
    const usesAmmo = !!state.device.capacity
    const lob = state.device.effect === 'lob'
    const focused = aiming && !lob
    flare.visible = false
    held.visible = usesAmmo || !aiming
    beam.material.color.setHex(state.device.color)
    outer.material.color.copy(beam.material.color)
    burst.material.color.copy(beam.material.color)
    watchers.forEach((update, i) => update(state.bots[i], t, camera, i))
    fill.intensity = night ? 0.52 : 1.7
    key.intensity = night ? 0.68 : 2
    const swap = Math.sin((Math.PI * state.reloading) / rifle.reload)
    const flash =
      state.lastShotSlot !== state.slot
        ? 0
        : Math.max(
            0,
            1 -
              Math.max(0, state.device.cycle - state.cooldown) / Math.min(0.24, state.device.cycle),
          )
    const sway = moving ? Math.sin(t * 10) * 0.006 : Math.sin(t * 2) * 0.002
    if (usesAmmo) {
      const kick = flash * flash
      if (state.device.model === 'Gatling' && flash > 0) spin.rotation.z = t * 29
      held.position.set(
        focused ? 0 : 0.218,
        (focused ? (state.slot === 0 ? -0.115 : -0.19) : -0.236) +
          sway * (focused ? 0.15 : 1) -
          swap * 0.16 -
          (lob ? flash * 0.33 : 0),
        (focused ? -0.625 : -0.58) + kick * 0.02,
      )
      held.rotation.set(
        (focused ? 0 : 0.125) + kick * (focused ? 0.007 : 0.025),
        focused ? 0 : 0.25,
        (focused ? 0 : -0.085) - swap * 0.82,
      )
      flare.visible = !lob && flash > 0.48
      flare.material.color.setHex(state.device.color)
      flare.scale.set(0.039, 0.033, 0.09).multiplyScalar(kick)
      flare.rotation.z = t * 91
      flare.material.opacity = 0.85 * flash
    } else {
      held.position.set(Math.min(0.29, lens.aspect * 0.19), -0.216 + sway - swap * 0.13, -0.56)
      held.rotation.set(0.12 + flash * 0.065, 0.32, -0.12 - swap * 0.85)
    }
    beam.visible = burst.visible = !usesAmmo && flash > 0 && state.cooldown > 0
    if (beam.visible) {
      beam.material.opacity = Math.sqrt(flash)
      outer.material.opacity = flash * 0.32
      beam.position.set(0, 0.023, -0.165).applyQuaternion(held.quaternion).add(held.position)
      if (aiming) beam.position.set(0, -0.11, -0.38)
      // Keep the impact at its world position when turning between shots.
      camera.worldToLocal(target.copy(endpoint))
      if (target.z >= -0.1) {
        beam.visible = burst.visible = false
        return
      }
      burst.position.copy(target)
      burst.material.opacity = flash
      burst.scale.setScalar((1.15 - flash) * Math.min(0.66, state.beamLength * 0.08))
      beam.scale.z = beam.position.distanceTo(target)
      beam.lookAt(target.multiplyScalar(-1).addScaledVector(beam.position, 2))
    }
  }
  return { update, overlay, lens, fire, reset: trails.reset }
}
