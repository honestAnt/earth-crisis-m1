import * as T from 'three'
import type { Avatar } from '../arena'

export function rivals(parent: T.Group, kit: T.Group) {
  const target = new T.Vector3()
  const actors = Array.from({ length: 3 }, () => {
    const body = kit.getObjectByName('Sentinel')!.clone()
    const team = new T.MeshBasicMaterial({ toneMapped: false })
    body.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'Fault') o.material = team
    })
    const badge = new T.Mesh(new T.OctahedronGeometry(0.22), team)
    const bar = new T.Mesh(new T.BoxGeometry(1.4, 0.08, 0.08), team)
    const beam = new T.Mesh(new T.BoxGeometry(0.035, 0.035, 1).translate(0, 0, -0.5), team)
    badge.position.y = 2.86
    body.add(badge)
    parent.add(body, bar, beam)
    const legs = ['L', 'R'].map((side) =>
      ['Hip', 'Knee', 'Ankle', 'Arm'].map((name) => body.getObjectByName(name + side)!),
    )
    return { body, team, bar, beam, legs, id: '', stride: 0, flash: 0, until: 0 }
  })
  return (players: Avatar[], camera: T.Camera, t: number, onFlash: (p: Avatar) => void) => {
    actors.forEach((actor, i) => {
      const p = players[i],
        { body, team, bar, beam, legs } = actor
      body.visible = bar.visible = !!p && p.connected && !p.delay
      beam.visible = false
      if (!body.visible) {
        actor.id = ''
        return
      }
      team.color.setHex(p.team ? 0xff3457 : 0x50ceff)
      target.set(p.x, 0, p.z)
      if (p.id !== actor.id || target.distanceTo(body.position) > 4) {
        body.position.copy(target)
        actor.id = p.id
        actor.flash = p.flash
        actor.until = 0
      }
      const moving = target.distanceTo(body.position) > 0.05
      actor.stride += target.distanceTo(body.position) * 0.82
      body.position.lerp(target, 0.32)
      body.rotation.y = p.yaw + Math.PI
      bar.position.copy(body.position)
      bar.position.y = 2.48
      bar.quaternion.copy(camera.quaternion)
      bar.scale.x = p.shield / 100
      legs.forEach(([hip, knee, ankle, arm], j) => {
        const phase = actor.stride + j * Math.PI
        hip.rotation.x = moving ? Math.sin(phase) * 0.42 : 0
        knee.rotation.x = moving ? Math.max(0, Math.cos(phase)) * 0.56 : 0
        ankle.rotation.x = -hip.rotation.x - knee.rotation.x
        arm.rotation.x = -0.7 - hip.rotation.x * 0.5
      })
      if (actor.flash !== p.flash) {
        onFlash(p)
        actor.flash = p.flash
        actor.until = t + (p.slot === 0 ? 0.045 : 0.11)
        beam.position.set(p.x, 1.72, p.z)
        beam.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
        beam.scale.z = p.slot === 0 ? 0.85 : p.distance
      }
      beam.visible = t < actor.until
    })
  }
}
