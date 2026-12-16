import type { PerspectiveCamera } from 'three'
import { idle, predict, step, type Snapshot } from './arena'
import type { RoomLink } from './link'
import type { Encounter } from './encounter'

export class Duel {
  link: RoomLink
  chatting = false
  reload = false
  private last?: Snapshot
  private flash = 0
  private frame = 0
  private waiting = false
  constructor(link: RoomLink) {
    this.link = link
  }
  get hud() {
    const s = this.link.state!,
      me = this.link.me!
    return {
      online: this.link.online,
      chatting: this.chatting,
      messages: this.link.messages,
      limited: performance.now() < this.link.limitedUntil,
      hasTeammate: s.players.some((p) => p.team === me.team && p !== me && p.connected && !p.bot),
      score: s.score,
      control: s.control,
      seconds: Math.ceil(300 - s.ticks / 60),
      team: me.team,
      delay: Math.ceil(me.delay / 60),
      ping: this.link.ping,
    }
  }
  stop(camera: PerspectiveCamera, slot: number) {
    this.reload = false
    this.link.input({ yaw: camera.rotation.y, pitch: camera.rotation.x, slot })
  }
  simulate(
    camera: PerspectiveCamera,
    kit: Encounter,
    x: number,
    z: number,
    sprint: boolean,
    fire: boolean,
  ) {
    const s = this.link.state!,
      p = this.link.me!
    const position = camera.position
    let emitted = false,
      damaged = false
    kit.cooldown = Math.max(0, kit.cooldown - step)
    kit.damage = Math.max(0, kit.damage - step)
    kit.hit = Math.max(0, kit.hit - step)
    if (!this.link.online) return { emitted, damaged }
    if (this.last !== s) {
      if (
        !this.last ||
        (this.waiting && !p.delay) ||
        Math.hypot(position.x - p.x, position.z - p.z) > 3
      ) {
        position.set(p.x, 1.72, p.z)
        camera.rotation.set(p.pitch, p.yaw, 0)
        kit.switchTo(p.slot)
        this.flash = p.flash
      } else {
        position.x += (p.x - position.x) * 0.35
        position.z += (p.z - position.z) * 0.35
      }
      this.last = s
      this.waiting = !!p.delay
      if (p.shield < kit.shield) {
        kit.damage = 0.45
        damaged = true
      }
      if (kit.slot === p.slot) kit.syncSupply(p)
      Object.assign(kit, {
        thermal: p.thermal,
        cooling: p.cooling,
        shield: p.shield,
      })
      if (this.flash !== p.flash) {
        emitted = kit.slot === p.slot
        kit.lastShotSlot = p.slot
        this.flash = p.flash
        kit.cooldown = kit.device.cycle
        kit.beamLength = p.distance
        if (p.hit) kit.hit = 0.22
      }
    }
    if (!p.delay) {
      const action = {
        ...idle,
        x,
        z,
        sprint,
        yaw: camera.rotation.y,
        pitch: camera.rotation.x,
        slot: kit.slot,
        fire,
        reload: this.reload,
      }
      if (this.frame++ % 3 === 0 || this.reload || (fire && !kit.cooldown)) {
        this.link.input(action)
        this.reload = false
      }
      predict(position, action, s.hp, step)
    }
    return { emitted, damaged }
  }
}
