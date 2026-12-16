import * as T from 'three'
import type { Ladder } from '../ladders'
import type { Solid } from '../physics'

export function addLadders(parent: T.Group, ladders: Ladder[], platforms?: Solid[]) {
  const cube = new T.BoxGeometry()
  const safety = new T.MeshStandardMaterial({ color: 0xffb41f, emissive: 0x5a2a00 })
  const steel = new T.MeshStandardMaterial({ color: 0x243b4c })
  const rib = new T.MeshStandardMaterial({ color: 0x486477 })
  for (const { x, z, height } of ladders) {
    function part(
      mat: T.Material,
      dx: number,
      y: number,
      dz: number,
      w: number,
      h: number,
      d: number,
    ) {
      const mesh = new T.Mesh(cube, mat)
      mesh.position.set(x + dx, y, z + dz)
      mesh.scale.set(w, h, d)
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
    }
    if (platforms) {
      platforms.push([x, height / 2, z - 2, 5, height, 4])
      part(steel, 0, height / 2, -2, 5, height, 4)
      for (let i = -5; i <= 5; i++) part(rib, i * 0.45, height / 2, 0, 0.22, height - 0.2, 0.06)
      part(rib, 0, height - 0.08, -2, 5.04, 0.16, 4.06)
    }
    for (const sign of [-1, 1]) {
      part(safety, sign * 0.55, height / 2 + 0.35, 0.15, 0.09, height + 0.7, 0.12)
      part(safety, sign * 0.55, height + 0.7, -0.1, 0.09, 0.09, 0.62)
      part(safety, sign * 0.55, height + 0.35, -0.36, 0.09, 0.7, 0.09)
    }
    for (let y = 0.25; y < height; y += 0.34) part(safety, 0, y, 0.14, 1.1, 0.064, 0.1)
  }
}
