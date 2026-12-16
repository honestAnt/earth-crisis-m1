import { Fleet, obstacles, ports, portLadders, specs, type Vehicle, type Kind } from './ocean'
import { harbor } from './world/harbor'
import { depotLadders, yardLadders } from './ladders'
import { addLadders } from './world/ladders'
import type { UnitKind } from './encounter'
import { arenaSlots, devices } from './devices'
import { Duel } from './duel'
import { chatText, type Channel } from './arena'
import type { RoomLink } from './link'
import { rivals } from './world/rivals'
import { yardScene } from './world/yard'
import { landscape } from './world/landscape'
import { hitBlock, outpost, outpostFloor } from './yard'
import { Controls } from './input'
import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Mission, spawn, type Operation, type Cargo } from './mission'
import { createStash, emptyCargo } from './stash'
import { createPlayer, tick, type Stance } from './physics'
import { rescueScene } from './world/rescue'
import { station } from './world/station'
import { fieldScene } from './world/field'
import type { Stack } from './inventory'
import { createAudio } from './audio'

export type Mode = 'menu' | 'playing' | 'bag' | 'paused' | 'complete' | 'failed'
export type Hud = {
  duel?: Duel['hud']
  vehicles?: Vehicle[]
  driving?: Vehicle
  nearby?: Kind
  x: number
  z: number
  height: number
  heading: number
  bearing: number
  stance: Stance
  climbing: boolean
  canClimb: boolean
  stamina: number
  elapsed: number
  distance: number
  progress: number
  step: number
  drag: boolean
  operation: Operation
  prompt: string
  notice: string
  goal: { x: number; z: number }
  integrity: Record<string, number>
  closed: string
  records: number
  opened: boolean[]
  stocked: boolean[]
  container?: { index: number; slots: Stack[] }
  packs: number
  battery: number
  heat: number
  map: boolean
  droneZ: number
  online: boolean[]
  slots: Stack[]
  shield: number
  energy: number
  reserve: number
  reloading: number
  slot: number
  aiming: boolean
  thermal: number
  cooling: boolean
  hit: boolean
  feedback: string
  damage: number
  taken: boolean[]
  barrier: number
  bots: {
    kind: UnitKind
    x: number
    z: number
    walking: boolean
    synced: boolean
    charge: number
  }[]
  task: { title: string; hint: string }
}
type Hooks = {
  mode: (mode: Mode) => void
  hud: (data: Hud) => void
  stock: (data: Cargo & { temporary: boolean }) => void
}
export type GameApi = ReturnType<typeof createGame>

export async function loadStation() {
  const loader = new GLTFLoader()
  const [station, kite, field] = await Promise.all([
    loader.loadAsync('/assets/station.glb'),
    loader.loadAsync('/assets/kite.glb'),
    loader.loadAsync('/assets/field.glb'),
    RAPIER.init(),
  ])
  return { base: station.scene, drone: kite.scene, field: field.scene }
}

export function createGame(
  host: HTMLElement,
  assets: Awaited<ReturnType<typeof loadStation>>,
  hooks: Hooks,
) {
  const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(70, 1, 0.06, 420)
  camera.rotation.order = 'YXZ'
  const renderer = new T.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1 : 1.5))
  renderer.shadowMap.enabled = !mobile
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.toneMapping = T.ACESFilmicToneMapping
  host.appendChild(canvas)

  const fog = new T.FogExp2(0xabc4d9, 0.012)
  scene.fog = fog
  const hemi = new T.HemisphereLight(0xc8e1ff, 0x6a8399, 1.75)
  const sun = new T.DirectionalLight(0xffedd9, 2.6)
  sun.position.set(-35, 48, 20)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -54,
    right: 54,
    top: 54,
    bottom: -54,
    near: 0.1,
    far: 155,
  })
  sun.shadow.normalBias = 0.028
  scene.add(hemi, sun)
  const base = new T.Group()
  const { time, night, storm, snow } = landscape(scene)
  if (mobile) snow.geometry.setDrawRange(0, 1750)
  const { solids, beacon, terminal, guideLight } = station(base, assets.base)
  const yard = yardScene(assets.base, assets.drone)
  addLadders(base, depotLadders, solids)
  addLadders(yard.group, yardLadders)
  const court = yardScene(assets.base, assets.drone, true)
  const opponents = rivals(court.group, assets.field)
  let duel: Duel | undefined
  let restoreLock = false
  court.group.visible = false
  scene.add(base, yard.group, court.group)
  yard.group.visible = false
  let port: ReturnType<typeof harbor> | undefined
  let fleet: Fleet | undefined
  const field = fieldScene(scene, assets.field)
  const aim = new T.Vector3()
  let clickStart: number | null = null
  let dragTravel = 0
  const stash = createStash()
  hooks.stock(stash.read())
  const updateRescue = rescueScene(base, assets.drone)
  let map = false
  let player = createPlayer(solids)
  const audio = createAudio()
  const input = new Controls()
  const keys = input.keys
  let mission = new Mission()
  let mode: Mode = 'menu'
  let last = 0,
    accumulator = 0,
    nextHud = 0,
    frame = 0
  let sensitivity = 0.0014,
    sound = true,
    drag = false,
    jump = false,
    disposed = false
  const direction = new T.Vector3()

  function land(x: number, z: number) {
    const walker = createPlayer([...ports, ...obstacles], [], portLadders)
    walker.confine(ports[z < 0 ? 1 : 0])
    for (const v of fleet!.all) {
      const { width, height, radius } = specs[v.kind]
      walker.addObstacle([v.x, height / 2, v.z, width, height, radius * 2], v.yaw)
    }
    walker.reset({ x, y: 0.93, z })
    return walker
  }
  function hud() {
    const vehicle = fleet?.active
    const { x, y, z } = vehicle ?? camera.position
    if (mode === 'playing' && sound && vehicle)
      audio.flight(0.3 + Math.abs(vehicle.speed) / specs[vehicle.kind].speed, 0)
    if (mode === 'playing' && sound && mission.flying)
      audio.flight(mission.flight, Math.hypot(x, z - mission.droneZ))
    const heading = (-camera.rotation.y * 180) / Math.PI
    const target = mission.target
    const bearing = target ? (Math.atan2(target.x - x, z - target.z) * 180) / Math.PI - heading : 0
    const state = mission.encounter
    hooks.hud({
      duel: duel?.hud,
      vehicles: fleet?.all.map((v) => ({ ...v })),
      driving: vehicle && { ...vehicle },
      nearby:
        !vehicle && !player.climbing && y < 2.2 ? fleet?.nearest(camera.position)?.kind : undefined,
      slots: mission.bag.slots.map((s) => ({ ...s })),
      slot: state.slot,
      aiming: input.aiming,
      thermal: state.thermal,
      cooling: state.cooling,
      energy: state.energy,
      reserve: state.reserve,
      reloading: state.reloading,
      shield: Math.ceil(state.shield),
      damage: state.damage,
      hit: state.hit > 0,
      feedback: state.feedback,
      taken: mission.taken.slice(),
      barrier: state.barrier,
      bots: state.bots.map((b) => ({
        kind: b.kind,
        x: b.x,
        z: b.z,
        walking: b.walking,
        synced: b.state === 'synced',
        charge: b.charge,
      })),
      x,
      z,
      height: y,
      heading: ((heading % 360) + 360) % 360,
      bearing,
      stance: player.stance,
      climbing: player.climbing,
      canClimb: player.canClimb,
      stamina: Math.round(player.stamina),
      elapsed: mission.elapsed,
      distance: mission.distance(x, z),
      progress: mission.progress,
      step: mission.step,
      drag,
      operation: mission.operation,
      prompt: duel ? '' : mission.prompt,
      notice: fleet?.notice || mission.notice,
      goal: target ?? spawn,
      integrity: { ...mission.integrity },
      closed: mission.closed,
      records: mission.bag.count('record'),
      opened: mission.opened.slice(),
      stocked: mission.containers.map((box) => box.slots.length > 0),
      container: mission.container
        ? {
            index: mission.searching!,
            slots: mission.container.slots.map((s) => ({ ...s })),
          }
        : undefined,
      packs: mission.packs,
      battery: mission.battery,
      heat: mission.heat,
      map,
      droneZ: mission.droneZ,
      online: mission.online.slice(),
      task: mission.task ?? { title: '', hint: '' },
    })
  }

  function change(next: Mode) {
    if (next === 'complete' && mode === 'playing') hooks.stock(stash.deposit(mission))
    if (duel && next === 'paused') {
      duel.chatting = false
      duel.stop(camera, mission.encounter.slot)
    }
    if (next === 'menu') duel = undefined
    mode = next
    input.reset()
    clickStart = null
    map = false
    jump = false
    cancelAnimationFrame(frame)
    if (mode === 'playing') {
      last = performance.now()
      accumulator = nextHud = 0
      audio.enable(sound)
      frame = requestAnimationFrame(animate)
    } else {
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      audio.enable(false)
    }
    hud()
    hooks.mode(next)
  }

  function pause() {
    if (mode === 'playing') change('paused')
  }

  let entering = false
  async function enter(operation: Operation, loadout: Cargo = emptyCargo, ammo?: number) {
    if (mode === 'playing' || entering) return
    entering = true
    if (mode === 'bag') mission.closeContainer()
    if (mode !== 'paused' && mode !== 'bag') {
      mission = new Mission(
        operation,
        duel ? emptyCargo : stash.take(operation, loadout),
        duel?.link.state?.ammo ?? ammo,
      )
      court.group.visible = !!duel
      hooks.stock(stash.read())
      fleet = operation === 'ocean' ? new Fleet() : undefined
      if (fleet && !port) {
        port = harbor(fleet)
        scene.add(port.group)
      }
      if (port) port.group.visible = !!fleet
      snow.visible = !fleet
      base.visible = !mission.extra && !duel && !fleet
      yard.group.visible = mission.extra
      player.dispose()
      player = fleet
        ? land(spawn.x, spawn.z)
        : mission.extra
          ? createPlayer(outpostFloor, outpost, yardLadders)
          : createPlayer(solids, [], depotLadders)
      if (mission.extra) player.sync(mission.integrity, mission.closed)
      night.value = mission.night
      storm.value = operation === 'storm'
      terminal.visible = !mission.night
      updateRescue(mission)
      sun.intensity = mission.night ? 1.05 : storm.value ? 0.95 : 2.6
      sun.color.setHex(mission.cold ? 0x73beff : 0xffedd9)
      fog.color.setHex(mission.night ? 0x183e5d : storm.value ? 0x829bb6 : 0xabc4d9)
      renderer.shadowMap.needsUpdate = true
      field.reset()
      player.reset()
      camera.position.set(spawn.x, 1.72, spawn.z)
      camera.rotation.set(0, 0, 0)
      duel?.simulate(camera, mission.encounter, 0, 0, false, false)
      beacon.visible = false
      time.value = 0
    }
    audio.enable(sound)
    drag = false
    try {
      if (!mobile && (!duel || mode === 'paused')) await canvas.requestPointerLock()
      else drag = !mobile
    } catch {
      // Embedded previews and rapid re-entry after Esc may reject pointer lock.
      drag = true
    }
    entering = false
    if (!disposed && (mission.operation !== 'arena' || duel)) change('playing')
  }

  function simulate(tickTime: number) {
    const movement = input.move()
    direction.set(movement.x, 0, movement.z)
    direction.applyAxisAngle(T.Object3D.DEFAULT_UP, camera.rotation.y)
    if (clickStart !== null && tickTime - clickStart >= 175) {
      input.beginFire(clickStart + 175)
      keys.add('Mouse0')
      clickStart = null
    }
    const fire = !map && input.consumeFire(tickTime)
    if (duel) {
      const kit = mission.encounter
      const { emitted, damaged } = duel.simulate(
        camera,
        kit,
        direction.x,
        direction.z,
        keys.has('ShiftLeft') || keys.has('ShiftRight'),
        fire,
      )
      if (duel.link.me?.delay) input.aiming = false
      if (emitted) {
        field.fire(camera, camera.getWorldDirection(aim), kit, mission.elapsed, input.aiming)
        if (sound) audio.shot(kit.slot, false)
      }
      if (sound && damaged) audio.cue(110)
      time.value += tick
      mission.elapsed += tick
      return
    }
    if (fleet?.active) {
      const v = fleet.active
      fleet.drive(
        tick,
        movement.x,
        -movement.z,
        Number(keys.has('Space')) - Number(keys.has('KeyC')),
      )
      const behind = v.kind === 'plane' ? 12 : v.kind === 'car' ? 7 : 9
      camera.position.set(
        v.x + Math.sin(v.yaw) * behind,
        v.y + behind * 0.61,
        v.z + Math.cos(v.yaw) * behind,
      )
      camera.rotation.set(-0.39, v.yaw, 0)
      mission.encounter.advance(tick, mission.elapsed, camera.position, player.trace)
      mission.tick(tick, v.x, v.z, false, v.y)
      time.value += tick
      return
    }
    const p = player.move(
      direction.x,
      direction.z,
      keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump,
    )
    jump = false
    camera.position.set(p.x, p.y + player.eyeOffset, p.z)
    const state = mission.encounter
    const shield = state.shield
    if (fire && !player.climbing) {
      const result = state.pulse(camera.position, camera.getWorldDirection(aim), player.trace)
      if (result) {
        nextHud = 0
        field.fire(camera, aim, state, mission.elapsed, input.aiming)
        if (sound) {
          audio.shot(
            state.slot,
            mission.extra
              ? (Math.abs(camera.position.x + 43) < 3.5 &&
                  Math.abs(camera.position.z + 19) < 10.5) ||
                  (Math.abs(camera.position.x) < 7 && Math.abs(camera.position.z + 10) < 7.5)
              : !fleet && camera.position.z < -10,
          )
          if (result === 'hit' || result === 'synced') audio.cue(result === 'synced' ? 860 : 620)
        }
      }
    }
    const previousBlast = state.blast
    state.advance(tick, mission.elapsed, camera.position, player.trace)
    if (state.blast && state.blast !== previousBlast && sound) audio.cue(74)
    for (const impact of state.impacts) {
      const b = hitBlock(outpost, mission.integrity, impact.point, impact.power)
      if (!b) continue
      state.feedbackTime = 0.85
      state.feedback = mission.integrity[b.id] ? '障碍受损' : '通路已打开'
      if (!mission.integrity[b.id]) {
        player.sync(mission.integrity, mission.closed)
        state.nav?.refresh(mission.integrity, mission.closed)
      }
    }
    state.impacts.length = 0
    if (state.shield < shield && sound) audio.cue(110)
    const previous = mission.step
    const packs = mission.packs
    const closed = mission.closed
    mission.tick(tick, p.x, p.z, keys.has('KeyE'), p.y + player.centerOffset)
    if (closed !== mission.closed) {
      player.sync(mission.integrity, mission.closed)
      state.nav?.refresh(mission.integrity, mission.closed)
    }
    if (previous !== mission.step || packs !== mission.packs) {
      beacon.visible = mission.extracting
      nextHud = 0
      if (sound && !mission.complete) audio.cue()
    }
    time.value += tick
  }

  function render() {
    const zoom = input.aiming ? mission.encounter.device.zoom : 1
    if (camera.zoom !== zoom) {
      camera.zoom = field.lens.zoom = zoom
      camera.updateProjectionMatrix()
      field.lens.updateProjectionMatrix()
    }
    if (fleet) port!.update(mission, fleet)
    if (mission.extra) yard.update(mission)
    if (duel) {
      const s = duel.link.state!
      court.update(mission, s.hp)
      opponents(
        s.players.filter((p) => p.id !== duel!.link.id),
        camera,
        mission.elapsed,
        (p) => {
          if (!sound) return
          const dx = p.x - camera.position.x,
            dz = p.z - camera.position.z
          const distance = Math.hypot(dx, dz)
          const pan =
            (dx * Math.cos(camera.rotation.y) - dz * Math.sin(camera.rotation.y)) /
            Math.max(1, distance)
          audio.shot(p.slot, false, Math.max(-1, Math.min(1, pan)), distance)
        },
      )
    }
    const inside =
      mission.extra || duel || fleet ? 0 : T.MathUtils.smoothstep(-camera.position.z, 8, 16)
    updateRescue(mission)
    const outage = storm.value && mission.step < 4
    guideLight.color.setHex(outage ? 0x40655a : 0x76ffb4)
    hemi.intensity = mission.night ? 0.49 : outage ? 0.73 - inside * 0.36 : 1.75 - inside * 1.2
    const gust = (Math.sin(mission.elapsed * 0.65) + 1) * 0.5
    fog.density = storm.value
      ? T.MathUtils.lerp(0.029 + gust * 0.024, 0.009, inside)
      : 0.012 - inside * 0.007
    field.update(
      mission.encounter,
      mission.elapsed,
      camera,
      direction.lengthSq() > 0,
      mission.night,
      input.aiming,
    )
    if (mission.operation === 'wind') fog.density = 0.012 + Math.pow(gust, 4) * 0.038
    if (fleet) fog.density = 0.006
    renderer.render(scene, camera)
    if (fleet?.active || player.climbing) return
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(field.overlay, field.lens)
    renderer.autoClear = true
  }

  function animate(now: number) {
    accumulator += Math.min(0.15, (now - last) / 1000)
    last = now
    while (accumulator >= tick && !mission.complete && !mission.failed && !mission.container) {
      accumulator -= tick
      simulate(now - accumulator * 1000)
    }
    render()
    if (mission.container) return change('bag')
    if (mission.failed) return change('failed')
    if (mission.complete) return change('complete')
    if (now >= nextHud) {
      hud()
      nextHud = now + 80
    }
    frame = requestAnimationFrame(animate)
  }

  function equip(slot: number) {
    input.aiming = false
    mission.encounter.switchTo(slot)
    nextHud = 0
  }
  async function lockMouse() {
    try {
      await canvas.requestPointerLock()
      drag = false
    } catch {
      drag = true
    }
  }
  function chat(open: boolean) {
    if (mode !== 'playing' || !duel || open === duel.chatting) return
    duel.chatting = open
    input.reset()
    clickStart = null
    if (open) {
      duel.stop(camera, mission.encounter.slot)
      restoreLock = document.pointerLockElement === canvas
      if (restoreLock) {
        drag = true
        document.exitPointerLock()
      }
    } else if (restoreLock) void lockMouse()
    hud()
  }
  function look(dx: number, dy: number) {
    if (fleet?.active) return
    const speed = sensitivity / camera.zoom
    camera.rotation.y -= dx * speed
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - dy * speed, -1.54, 1.54)
  }
  const controller = new AbortController()
  const options = { signal: controller.signal }
  window.addEventListener(
    'keydown',
    (e) => {
      if (duel?.chatting) {
        if (e.code === 'Escape' && !e.isComposing) chat(false)
        return
      }
      if (duel && mode === 'playing' && e.key === 'Enter' && !e.repeat) {
        e.preventDefault()
        return chat(true)
      }
      if (mode === 'playing' && (e.code === 'Tab' || e.code === 'Space')) e.preventDefault()
      if (!e.repeat) action(e.code, true)
    },
    options,
  )
  window.addEventListener('keyup', (e) => action(e.code, false), options)
  function action(code: string, down: boolean) {
    if (!down) keys.delete(code)
    if (mode === 'bag' && down && (code === 'KeyB' || code === 'Escape')) {
      void enter(mission.operation)
      return
    }
    if (mode !== 'playing' || duel?.chatting) return
    if (duel && ['Tab', 'KeyE', 'KeyQ', 'KeyB', 'Space'].includes(code)) return
    if (duel && down && code === 'KeyR') {
      duel.reload = true
      return
    }
    if (code === 'Tab') {
      map = down
      input.aiming = false
      input.cancelFire()
      clickStart = null
      keys.delete('Mouse0')
      nextHud = 0
      return
    }
    if (!down) return
    if (code === 'Escape') return pause()
    if (duel && drag && code === 'KeyM' && !mobile) {
      void lockMouse()
      return
    }
    if (fleet && code === 'KeyV' && !map && !player.climbing) {
      if (fleet.active) {
        const p = fleet.disembark()
        if (!p) return
        player.dispose()
        player = land(p.x, p.z)
        camera.position.set(p.x, 1.72, p.z)
        camera.rotation.x = 0
        if (sound) audio.flight(0, 0)
      } else if (camera.position.y >= 2.2 || !fleet.board(camera.position)) return
      mission.riding = !!fleet.active
      input.reset()
      jump = false
      clickStart = null
      nextHud = 0
      return
    }
    if (fleet?.active) {
      if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'KeyC'].includes(code)) keys.add(code)
      return
    }
    if (!duel && (code === 'KeyC' || code === 'KeyZ')) {
      const stance = code === 'KeyC' ? 'crouch' : 'prone'
      player.changeStance(stance === player.stance ? 'stand' : stance)
      nextHud = 0
      return
    }
    if (code === 'KeyB') return change('bag')
    if (code === 'Aim') return input.focus(true, true)
    if (/^Digit[0-9]$/.test(code)) {
      const slot = (Number(code.slice(-1)) + 9) % 10
      if (!duel || slot < arenaSlots) equip(slot)
      return
    }
    if (code === 'KeyR') return mission.encounter.reload()
    if (code === 'KeyQ') return mission.warm()
    if (code === 'KeyF' && !map) input.beginFire(performance.now())
    if (code === 'Space') jump = true
    keys.add(code)
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (mode !== 'playing' || duel?.chatting || map || fleet?.active || !e.deltaY) return
      const count = duel ? arenaSlots : devices.length
      equip((mission.encounter.slot + Math.sign(e.deltaY) + count) % count)
    },
    options,
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  document.addEventListener(
    'mousedown',
    (e) => {
      if (mode !== 'playing' || duel?.chatting || map || fleet?.active || mobile) return
      if (e.button === 2) return input.focus(true)
      if (e.button !== 0) return
      if (drag) {
        // Allow a short left drag to rotate without starting a pulse.
        clickStart = performance.now()
        dragTravel = 0
      } else {
        input.beginFire(performance.now())
        keys.add('Mouse0')
      }
    },
    options,
  )
  document.addEventListener(
    'mouseup',
    (e) => {
      if (e.button === 2) return input.focus(false)
      if (e.button !== 0) return
      if (clickStart !== null) input.beginFire(performance.now())
      clickStart = null
      keys.delete('Mouse0')
    },
    options,
  )
  document.addEventListener(
    'mousemove',
    (e) => {
      if (mobile || duel?.chatting || mode !== 'playing' || (drag && !(e.buttons & 1))) return
      if (clickStart !== null) {
        dragTravel += Math.hypot(e.movementX, e.movementY)
        if (dragTravel > 4) clickStart = null
      }
      look(e.movementX, e.movementY)
    },
    options,
  )
  document.addEventListener(
    'pointerlockchange',
    () => {
      if (!mobile && !drag && document.pointerLockElement !== canvas) pause()
    },
    options,
  )
  document.addEventListener(
    'pointerlockerror',
    () => {
      drag = true
    },
    options,
  )
  window.addEventListener('blur', pause, options)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause()
    },
    options,
  )
  function resize() {
    camera.aspect = host.clientWidth / host.clientHeight
    camera.updateProjectionMatrix()
    field.lens.aspect = camera.aspect
    field.lens.updateProjectionMatrix()
    renderer.setSize(host.clientWidth, host.clientHeight)
    if (mode !== 'menu' && mode !== 'playing') render()
  }
  window.addEventListener('resize', resize, options)
  resize()
  return {
    action,
    chat,
    sendChat(channel: Channel, value: string) {
      const text = chatText(value)
      if (!text || !duel?.chatting || !duel.link.online) return
      duel.link.send({ type: 'chat', channel, text })
      chat(false)
    },
    swipe(dx: number, dy: number) {
      if (mode === 'playing' && !duel?.chatting) look(dx, dy)
    },
    stick(x: number, z: number) {
      if (duel?.chatting) return
      input.x = x
      input.z = z
    },
    enter,
    join(link: RoomLink) {
      duel = new Duel(link)
      void enter('arena')
    },
    transfer(source: 'box' | 'bag', from: number, destination: 'box' | 'bag', to?: number) {
      if (mode !== 'bag') return false
      const grids = { box: mission.container, bag: mission.bag }
      const target = grids[destination]
      if (!target || !grids[source]?.transfer(from, target, to)) return false
      hud()
      return true
    },
    takeAll() {
      if (mode !== 'bag' || !mission.takeAll()) return false
      hud()
      return true
    },
    organize(from?: number) {
      if (mode !== 'bag') return false
      if (from === undefined) mission.bag.sort()
      else mission.warm(from)
      hud()
      return true
    },
    menu: () => change('menu'),
    settings(speed: number, enabled: boolean, toggleAim = false) {
      input.toggleAim = toggleAim
      sensitivity = speed * 0.0014
      sound = enabled
      if (mode === 'playing') audio.enable(enabled)
    },
    dispose() {
      disposed = true
      controller.abort()
      cancelAnimationFrame(frame)
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      player.dispose()
      audio.dispose()
      const materials = new Set<T.Material>()
      const geometry = new Set<T.BufferGeometry>()
      for (const root of [scene, field.overlay])
        root.traverse((o) => {
          if (o instanceof T.InstancedMesh) o.dispose()
          if (o instanceof T.Mesh || o instanceof T.Points) {
            geometry.add(o.geometry)
            for (const mat of [o.material].flat()) materials.add(mat)
          }
        })
      for (const g of geometry) g.dispose()
      for (const m of materials) {
        if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
        m.dispose()
      }
      sun.shadow.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
