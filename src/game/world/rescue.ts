import * as T from 'three'
import { caches, generators, relay, type Mission } from '../mission'

// The charging dock shares the relay's collision footprint. The aircraft
// rises above head height before moving along the central aisle.
export function rescueScene(scene: T.Group, drone: T.Group) {
  const group = new T.Group()
  scene.add(group)
  const lit = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false })
  const frame = new T.MeshStandardMaterial({ color: 0x445664, metalness: 0.32 })
  const blue = lit(0x64eaff)
  const dock = new T.Mesh(new T.BoxGeometry(2.48, 1.28, 1.65), frame)
  dock.position.set(relay.x, 0.64, relay.z)
  group.add(dock, drone)
  const strip = new T.Mesh(new T.BoxGeometry(2.3, 0.065, 1.68), blue)
  strip.position.set(0, 1.18, relay.z)
  group.add(strip)
  const trim = new T.MeshStandardMaterial({ color: 0x1b242e })
  for (const x of [-1, 1]) {
    const panel = new T.Mesh(new T.BoxGeometry(0.28, 1.27, 1.71), trim)
    panel.position.set(x, 0.635, relay.z)
    group.add(panel)
  }
  for (let i = 0; i < 5; i++) {
    const vent = new T.Mesh(new T.BoxGeometry(1.42, 0.07, 0.05), trim)
    vent.position.set(0, 0.31 + i * 0.15, relay.z + 0.82)
    group.add(vent)
  }
  const fans = [0, 1, 2, 3].map((i) => {
    const fan = drone.getObjectByName('Fan' + i)
    if (!fan) throw new Error('Missing rotor ' + i)
    return fan
  })
  const light = new T.PointLight(0x91fff2, 8, 5)
  drone.add(light)
  light.position.set(0, 0.6, 1.4)
  const spots = caches.map(({ x, z }) => {
    const marker = new T.Group()
    scene.add(marker)
    marker.position.set(x, 0, z)
    const rim = new T.Mesh(new T.BoxGeometry(1.94, 0.07, 1.36), blue)
    rim.position.y = 1.04
    const diamond = new T.Mesh(new T.OctahedronGeometry(0.25), blue)
    const glow = new T.PointLight(0x44ddff, 8, 4)
    glow.position.set(0, 1.7, 0.9)
    marker.add(rim, diamond, glow)
    return { rim, diamond, glow }
  })
  const stations = generators.map(({ x, z }) => {
    const marker = new T.Group()
    marker.position.set(x, 0, z)
    const status = lit(0xff2946)
    const bar = new T.Mesh(new T.BoxGeometry(4.02, 0.16, 3.46), status)
    bar.position.y = 3.8
    const lamp = new T.PointLight(0xff2946, 16, 5)
    lamp.position.set(0, 2.6, 2.4)
    const symbol = new T.Shape()
    symbol.moveTo(0.24, 0.68)
    for (const [u, v] of [
      [-0.46, -0.08],
      [-0.06, -0.08],
      [-0.22, -0.68],
      [0.46, 0.1],
      [0.06, 0.1],
    ])
      symbol.lineTo(u, v)
    const bolt = new T.Mesh(new T.ShapeGeometry(symbol), status)
    bolt.position.set(0, 2.2, 1.73)
    marker.add(bar, bolt, lamp)
    scene.add(marker)
    return { marker, status, lamp }
  })
  const glow = new T.PointLight(0x3aff87, 0, 18)
  glow.position.set(0, 4, 10)
  group.add(glow)
  return (mission: Mission) => {
    group.visible = mission.night
    stations.forEach(({ marker, status, lamp }, i) => {
      marker.visible = mission.operation === 'storm'
      status.color.setHex(mission.online[i] ? 0x45ff93 : 0xff2946)
      lamp.color.copy(status.color)
    })
    spots.forEach(({ rim, diamond, glow }, i) => {
      // Keep the same light count when looting to avoid a shader recompile.
      const hasLoot = mission.containers[i].slots.length > 0
      glow.intensity = hasLoot ? 8 : 0
      rim.visible = diamond.visible = hasLoot
      diamond.rotation.y = mission.elapsed * 1.8
      diamond.position.y = 1.95 + Math.sin(mission.elapsed * 3) * 0.09
    })
    if (!group.visible) return
    glow.intensity = 32
    const t = mission.flight
    const lift = T.MathUtils.smoothstep(t, 0, 1.05)
    const hover = Math.sin(t * 2.5) * 0.075
    drone.position.set(0, 1.28 + (2.1 + hover) * lift, mission.droneZ)
    drone.rotation.x = (mission.arrived ? 0 : 0.085) * lift + Math.sin(t * 2) * 0.012
    drone.rotation.z = Math.sin(t * 1.8) * 0.018
    drone.rotation.y = T.MathUtils.smoothstep(mission.droneZ, 10, 15) * Math.PI
    fans.forEach((fan, i) => {
      fan.rotation.y = t * 32 * (i === 0 || i === 3 ? 1 : -1)
    })
    light.intensity = mission.flying ? 6 : 1.2 + Math.sin(mission.elapsed * 4) * 0.6
  }
}
