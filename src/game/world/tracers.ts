import * as T from 'three'

// Short, independent world-space trails stay on the original ray when the camera moves.
export function tracers(scene: T.Scene) {
  const tube = new T.CylinderGeometry(1, 0.16, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5)
  const pool = Array.from({ length: 16 }, () => {
    const core = new T.Mesh(
      tube,
      new T.MeshBasicMaterial({
        color: 0xfff6c2,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    const glow = new T.Mesh(
      tube,
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
      }),
    )
    glow.scale.set(3, 3, 1)
    core.add(glow)
    core.visible = false
    scene.add(core)
    return { core, glow, start: new T.Vector3(), end: new T.Vector3(), born: -1, length: 0 }
  })
  let cursor = 0
  function emit(start: T.Vector3, end: T.Vector3, time: number, color: number) {
    const trail = pool[cursor++ % pool.length]
    trail.born = time
    trail.start.copy(start)
    trail.end.copy(end)
    trail.length = start.distanceTo(end)
    trail.glow.material.color.setHex(color)
    trail.core.position.copy(start)
    trail.core.lookAt(end)
  }
  function update(time: number) {
    for (const { core, glow, start, end, length, born } of pool) {
      const age = time - born
      const phase = age / (0.095 + length * 0.0015)
      core.visible = born >= 0 && age >= 0 && phase < 1.6
      if (!core.visible) continue
      const tail = Math.max(0, phase - 0.6)
      core.position.lerpVectors(start, end, tail)
      const width = 0.012 + length * phase * 0.0009
      core.scale.set(width, width, length * (Math.min(1, phase) - tail))
      core.material.opacity = Math.min(1, (1.6 - phase) * 1.5)
      glow.material.opacity = core.material.opacity * 0.42
    }
  }
  function reset() {
    for (const trail of pool) trail.born = -1
    update(0)
  }
  return { emit, update, reset }
}
