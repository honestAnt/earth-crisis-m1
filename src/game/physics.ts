import type { Ladder } from './ladders'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Point3 } from './encounter'
import { present, type Block } from './yard'
import { spawn } from './mission'

export type Solid = [x: number, y: number, z: number, w: number, h: number, d: number]
export const tick = 1 / 60
const initial = { ...spawn, y: 0.93 }

const poses = {
  stand: { half: 0.92, radius: 0.42, speed: 5.5 },
  crouch: { half: 0.63, radius: 0.42, speed: 3.1 },
  prone: { half: 0.32, radius: 0.31, speed: 1.55 },
}
export type Stance = keyof typeof poses

export function createPlayer(solids: Solid[], blocks: Block[] = [], ladders: Ladder[] = []) {
  const world = new RAPIER.World({ x: 0, y: -19, z: 0 })
  world.timestep = tick
  for (const [x, y, z, w, h, d] of solids) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z))
  }
  const dynamic = blocks.map((b) => {
    const [x, y, z, w, h, d] = b.shape
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z),
    )
    return { b, collider }
  })
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
  const shape = world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.42), body)
  const controller = world.createCharacterController(0.01)
  const snap = blocks.length ? 0.25 : 0.08
  if (blocks.length) controller.enableAutostep(0.25, 0.28, false)
  let bounds: Solid | undefined
  let grounded = true,
    vy = 0,
    stamina = 100,
    tired = false

  let stance: Stance = 'stand'
  let climbing: Ladder | undefined
  let climbTicks = 0
  function place(p: Point3) {
    body.setTranslation(p, true)
    body.setNextKinematicTranslation(p)
    world.step()
  }
  function capsule(next: Stance) {
    const { half, radius } = poses[next]
    return new RAPIER.Capsule(half - radius, radius)
  }
  function changeStance(next: Stance) {
    if (climbing) return false
    if (stance === next) return true
    const p = body.translation()
    const diff = poses[next].half - poses[stance].half
    p.y += diff
    const target = capsule(next)
    if (
      diff > 0 &&
      world.intersectionWithShape(p, body.rotation(), target, undefined, undefined, shape)
    )
      return false
    shape.setShape(target)
    stance = next
    place(p)
    return true
  }
  function ladder() {
    if (!grounded || climbing) return
    const p = body.translation()
    return ladders.find(
      (l) =>
        Math.abs(p.x - l.x) < 0.95 &&
        p.z > l.z &&
        p.z < l.z + 1.65 &&
        p.y - poses[stance].half < 0.15,
    )
  }
  function reset(p: Point3 = initial) {
    grounded = true
    vy = 0
    stamina = 100
    tired = false
    stance = 'stand'
    climbing = undefined
    controller.enableSnapToGround(snap)
    shape.setShape(capsule(stance))
    place(p)
  }
  reset()

  function move(x: number, z: number, sprint: boolean, jump: boolean) {
    if (jump && !climbing) {
      const near = ladder()
      if (!changeStance('stand')) jump = false
      else if (near) {
        controller.disableSnapToGround()
        climbing = near
        climbTicks = 0
      }
    }
    if (climbing) {
      const p = body.translation()
      const top = climbing.height + 0.95
      const step = (n: number) => Math.max(-0.065, Math.min(0.065, n))
      const dz = climbing.z + (p.y < top - 0.001 ? 0.61 : -0.84) - p.z
      controller.computeColliderMovement(shape, {
        x: step(climbing.x - p.x),
        y: step(top - p.y),
        z: step(dz),
      })
      const d = controller.computedMovement()
      body.setNextKinematicTranslation({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z })
      world.step()
      grounded = false
      vy = 0
      if (p.z < climbing.z - 0.75 || ++climbTicks > 180) {
        climbing = undefined
        controller.enableSnapToGround(snap)
      }
      return body.translation()
    }
    const running = stance === 'stand' && sprint && !tired && (x !== 0 || z !== 0)
    stamina = Math.max(0, Math.min(100, stamina + (running ? -17 : 12) * tick))
    if (stamina <= 0) tired = true
    if (stamina >= 30) tired = false
    const stride = (running ? 9 : poses[stance].speed) * tick
    if (jump && grounded) vy = 7.2
    vy -= 19 * tick
    controller.computeColliderMovement(shape, { x: x * stride, y: vy * tick, z: z * stride })
    const delta = controller.computedMovement()
    grounded = controller.computedGrounded()
    if ((grounded && vy < 0) || (vy > 0 && delta.y < 0.0001)) vy = 0
    const p = body.translation()
    const next = { x: p.x + delta.x, y: p.y + delta.y, z: p.z + delta.z }
    if (bounds) {
      const [cx, , cz, w, , d] = bounds
      next.x = Math.max(cx - w / 2 + 0.45, Math.min(cx + w / 2 - 0.45, next.x))
      next.z = Math.max(cz - d / 2 + 0.45, Math.min(cz + d / 2 - 0.45, next.z))
    }
    body.setNextKinematicTranslation(next)
    world.step()
    return body.translation()
  }
  return {
    move,
    confine(area: Solid) {
      bounds = area
    },
    addObstacle([x, y, z, w, h, d]: Solid, yaw: number) {
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(x, y, z)
          .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
      )
    },
    changeStance,
    get stance() {
      return stance
    },
    get eyeOffset() {
      return poses[stance].half - 0.13
    },
    get centerOffset() {
      return 0.92 - poses[stance].half
    },
    get climbing() {
      return !!climbing
    },
    get canClimb() {
      return !!ladder()
    },
    sync(hp: Record<string, number>, closed: string) {
      for (const { b, collider } of dynamic) {
        const active = present(b, hp, closed)
        if (active !== collider.isEnabled()) collider.setEnabled(active)
      }
      world.step()
    },
    reset,
    trace(origin: Point3, unit: Point3, range: number) {
      const ray = new RAPIER.Ray(origin, unit)
      return world.castRay(ray, range, true, undefined, undefined, shape)?.timeOfImpact ?? range
    },
    get stamina() {
      return stamina
    },
    dispose: () => world.free(),
  }
}
