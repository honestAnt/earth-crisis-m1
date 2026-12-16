import * as T from 'three'
import { addLadders } from './ladders'
import {
  containers,
  type Fleet,
  homePort,
  oceanCaches,
  portLadders,
  ports,
  type Kind,
} from '../ocean'
import type { Mission } from '../mission'
import { surface } from './landscape'

export function harbor(fleet: Fleet) {
  const group = new T.Group()

  const cube = new T.BoxGeometry()
  const materials = new Map<number, T.Material>()
  const ivory = 0xe6edf2,
    orange = 0xf45120,
    gold = 0xffb420,
    rubber = 0x131e2a
  const slate = 0x35475b,
    glass = 0x144668,
    teal = 0x008e95
  const deck = 0x697b83
  const texture = surface(false)
  texture.repeat.set(16, 9)
  materials.set(deck, new T.MeshStandardMaterial({ map: texture, color: deck }))
  for (const color of [0x72ffb6, 0x67eaff, 0xfff6ab, 0xff4031]) {
    materials.set(color, new T.MeshBasicMaterial({ color, toneMapped: false }))
  }
  function mesh(
    parent: T.Group,
    color: number,
    geometry: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
  ) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          roughness: color === glass ? 0.18 : 0.7,
          metalness: color === glass ? 0.42 : 0.12,
        }),
      )
    const m = new T.Mesh(geometry, materials.get(color))
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }
  function box(
    parent: T.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const m = mesh(parent, color, cube, x, y, z)
    m.scale.set(w, h, d)
    return m
  }
  const part = box.bind(null, group)
  for (const [x, y, z, w, h, d] of ports) {
    part(deck, x, y, z, w, h, d)
    for (const s of [-1, 1]) {
      part(gold, x, 0.014, z + s * (d / 2 - 0.55), w, 0.028, 0.22)
      part(gold, x + s * (w / 2 - 0.55), 0.014, z, 0.22, 0.028, d)
      for (let dx = -w / 2 + 3; dx < w / 2; dx += 6) {
        part(rubber, x + dx, -0.44, z + (s * d) / 2, 0.65, 1.1, 0.36)
        part(ivory, x + dx, -0.22, z + (s * d) / 2, 0.67, 0.2, 0.4)
      }
    }
    // Runway thresholds and dotted centre line.
    part(slate, -17, 0.012, z, 13, 0.024, d - 2)
    for (const dx of [-5.9, 5.9]) part(ivory, -17 + dx, 0.03, z, 0.18, 0.02, d - 3)
    for (let dz = -d / 2 + 3; dz < d / 2 - 1; dz += 5)
      part(ivory, -17, 0.03, z + dz, 0.23, 0.02, 2.4)
    for (let i = -4; i <= 4; i++) if (i) part(ivory, -17 + i, 0.03, z - d / 2 + 4, 0.55, 0.02, 4)
  }
  for (let z = 13; z < 65; z += 5) part(ivory, 1.5, 0.015, z, 0.2, 0.03, 2.6)
  for (const x of [-7, 10]) part(ivory, x, 0.015, 37, 0.16, 0.03, 54)
  for (const [i, [x, y, z, w, h, d]] of containers.entries()) {
    const c = [teal, orange, slate, gold][i % 4]
    part(c, x, y, z, w, h, d)
    for (let k = -10; k <= 10; k++) part(c, x + k * 0.46, y, z, 0.16, h - 0.25, d + 0.14)
    for (const s of [-1, 1]) part(slate, x + s * (w / 2 - 0.1), y, z, 0.22, h, d + 0.16)
  }
  for (const x of [-43, 42]) {
    const s = Math.sign(x)
    part(slate, x, 0.55, 12, 5, 1.1, 5)
    part(gold, x, 8, 12, 3, 15, 3)
    part(slate, x, 14, 12, 5, 1, 5)
    part(gold, x, 16, 6, 2, 1.3, 26)
    part(orange, x, 17, 15, 3, 2, 5)
    part(rubber, x, 18.8, 12, 0.28, 7, 0.28)
    part(slate, x, 19, -2, 0.1, 0.1, 17).rotation.x = 0.31
    part(slate, x, 12, -5, 0.09, 7, 0.09)
    part(gold, x, 8.6, -5, 0.9, 1.2, 0.8)
    part(glass, x - s * 2, 15, 10, 2.3, 1.9, 3)
  }
  addLadders(group, portLadders)
  for (let i = 0; i < 5; i++)
    mesh(
      group,
      i % 2 ? orange : ivory,
      new T.CylinderGeometry(3 - (i + 1) * 0.27, 3 - i * 0.27, 3, 20),
      0,
      1.5 + 3 * i,
      -72,
    )
  for (const h of [15, 18])
    mesh(group, slate, new T.CylinderGeometry(2.6, 2.6, 0.45, 20), 0, h, -72)
  const lamp = mesh(group, 0xfff6ab, new T.CylinderGeometry(1.55, 1.55, 2.7, 16), 0, 16.5, -72)
  mesh(group, orange, new T.ConeGeometry(2.7, 2, 20), 0, 19, -72)
  for (let i = 0; i < 8; i++)
    part(
      slate,
      1.6 * Math.sin((i * Math.PI) / 4),
      16.5,
      -72 + 1.6 * Math.cos((i * Math.PI) / 4),
      0.15,
      3,
      0.15,
    )
  part(slate, 0, 1.2, -64, 1.6, 2.4, 1.6)
  part(0x72ffb6, 0, 1.5, -63.17, 1.28, 0.72, 0.06)
  const loot = oceanCaches.map(({ x, z }) => {
    part(slate, x, 0.55, z, 1.9, 1.1, 1.3)
    part(0x67eaff, x, 0.84, z, 1.94, 0.12, 1.34)
    return mesh(group, 0x67eaff, new T.OctahedronGeometry(0.35), x, 2, z)
  })
  for (const x of [-7, 7])
    for (let z = -43; z < 0; z += 13) {
      part(orange, x, -0.2, z, 0.9, 0.8, 0.9)
      part(ivory, x, 0.45, z, 0.22, 1.2, 0.22)
      part(x > 0 ? 0x72ffb6 : 0xff4031, x, 1.14, z, 0.26, 0.3, 0.26)
    }
  // Batch static port details by material.
  const batches = new Map<T.Material, T.Matrix4[]>()
  for (const m of [...group.children]) {
    if (!(m instanceof T.Mesh) || m.geometry !== cube) continue
    if (!batches.has(m.material)) batches.set(m.material, [])
    m.updateMatrix()
    batches.get(m.material)!.push(m.matrix)
    group.remove(m)
  }
  for (const [mat, matrices] of batches) {
    const batch = new T.InstancedMesh(cube, mat, matrices.length)
    matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix))
    batch.receiveShadow = batch.castShadow = true
    group.add(batch)
  }
  const goal = mesh(group, 0x72ffb6, new T.OctahedronGeometry(0.85), 0, 4, -64)
  const ring = mesh(group, 0x72ffb6, new T.RingGeometry(2.8, 3, 64), homePort.x, 0.06, homePort.z)
  ring.rotation.x = -Math.PI / 2
  const time = { value: 0 }
  const water = new T.Mesh(
    new T.PlaneGeometry(480, 480, 160, 160).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { time },
      vertexShader: `uniform float time; varying vec3 p;
      void main(){
        p=position;
        p.y=-.64+.11*sin(p.x*.7+p.z*.5+time*1.5)+.07*sin(p.z*1.2-time);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `uniform float time; varying vec3 p;
      void main(){
        vec2 q=p.xz;
        float w=sin(q.x*.76+q.y*.51+time*1.5)+.6*sin(q.y*1.3-time);
        float r=sin(q.y*6.+time*2.4+w*2.+sin(q.x*2.))+.6*cos(q.x*3.-q.y*8.+time);
        vec3 n=normalize(vec3(.07*w,1.,.11*r+.08*w));
        vec3 eye=normalize(cameraPosition-p);
        float f=pow(1.-max(dot(n,eye),0.),3.);
        vec3 c=mix(vec3(.008,.14,.21),vec3(.025,.38,.47),.53+.22*w+.09*r);
        c=mix(c,vec3(.44,.7,.85),f);
        c+=vec3(.9,.83,.67)*pow(max(dot(reflect(-eye,n),normalize(vec3(-.52,.43,-1.))),0.),96.);
        c+=.28*smoothstep(1.4,1.6,r)*smoothstep(.6,1.4,w);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  group.add(water)

  function vehicle(kind: Kind) {
    const root = new T.Group()
    group.add(root)
    const build = box.bind(null, root)
    const prop = new T.Group()
    root.add(prop)
    const wake: T.Mesh[] = []
    if (kind === 'ship') {
      const hull = new T.Shape()
      hull.moveTo(-1.5, -3.7)
      hull.lineTo(1.5, -3.7)
      hull.lineTo(1.5, 1.7)
      hull.lineTo(0, 4)
      hull.lineTo(-1.5, 1.7)
      hull.closePath()
      mesh(
        root,
        orange,
        new T.ExtrudeGeometry(hull, { depth: 1.45, bevelEnabled: false }).rotateX(-Math.PI / 2),
        0,
        -1.1,
        0,
      )
      build(ivory, 0, 0.46, 0.95, 2.92, 0.24, 5)
      build(ivory, 0, 1.05, 0.15, 2.25, 1.2, 2.35)
      build(glass, 0, 1.98, 0.15, 2.16, 0.82, 2.26)
      build(ivory, 0, 2.45, 0.15, 2.5, 0.2, 2.65)
      build(slate, 0, 1.14, 1.34, 0.75, 1.17, 0.06)
      build(glass, 0, 1.42, 1.38, 0.53, 0.44, 0.04)
      build(slate, 0, 1.99, 1.29, 0.09, 0.84, 0.08)
      build(slate, 0, 0.41, 3.72, 2.96, 0.15, 0.12)
      build(rubber, 0, -0.25, 3.72, 2.94, 0.19, 0.1)
      build(orange, 0, 2.88, 0.45, 1.32, 0.1, 0.12)
      for (const s of [-1, 1]) {
        build(s < 0 ? 0xff4031 : 0x72ffb6, s * 1.1, 2.61, 0.8, 0.2, 0.19, 0.26)
        build(ivory, s * 0.76, 0.05, 3.71, 0.6, 0.15, 0.06)
        build(slate, s * 1.04, 0.69, 3.16, 0.28, 0.24, 0.36)
        build(rubber, s * 1.04, 0.82, 3.16, 0.34, 0.06, 0.48)
        const ring = mesh(
          root,
          orange,
          new T.TorusGeometry(0.27, 0.085, 8, 24),
          s * 0.77,
          1.16,
          1.41,
        )
        for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
          build(
            ivory,
            ring.position.x + 0.27 * Math.cos(angle),
            1.16 + 0.27 * Math.sin(angle),
            1.41,
            0.18,
            0.09,
            0.18,
          ).rotation.z = angle
        }
      }
      build(slate, 0, 2.94, 0.5, 0.1, 1, 0.1)
      build(0xfff6ab, 0, 3.46, 0.5, 0.23, 0.23, 0.23)
      for (const s of [-1, 1]) {
        build(slate, 1.36 * s, 1, 2, 0.075, 0.08, 3.1)
        for (const z of [0.5, 2, 3.5]) build(slate, 1.36 * s, 0.77, z, 0.08, 0.5, 0.08)
        const foam = build(ivory, 2 * s, -0.52, 4, 0.43, 0.05, 6)
        foam.rotation.y = s * 0.32
        wake.push(foam)
      }
    } else if (kind === 'plane') {
      mesh(
        root,
        ivory,
        new T.CylinderGeometry(0.76, 0.3, 6.6, 12).rotateX(-Math.PI / 2),
        0,
        1.38,
        0.3,
      )
      mesh(root, glass, new T.SphereGeometry(1, 12, 8), 0, 1.78, -0.95).scale.set(0.72, 0.7, 1.45)
      build(orange, 0, 2.34, -0.52, 10, 0.2, 1.68)
      build(orange, 0, 1.54, 3, 4, 0.16, 0.92)
      build(orange, 0, 2.15, 3.1, 0.16, 1.6, 1).rotation.x = 0.28
      for (const s of [-1, 1]) {
        build(ivory, 4.25 * s, 2.34, -0.52, 0.45, 0.23, 1.7)
        build(slate, s * 1.7, 1.78, -0.42, 0.09, 2.65, 0.1).rotation.z = -s * 1.13
        build(slate, s * 0.98, 0.76, -0.83, 0.12, 1.2, 0.18).rotation.z = s * 0.62
        mesh(
          root,
          rubber,
          new T.CylinderGeometry(0.35, 0.35, 0.24, 12).rotateZ(Math.PI / 2),
          s * 1.29,
          0.35,
          -0.83,
        )
      }
      build(rubber, 0, 0.65, 2.82, 0.18, 1.3, 0.27)
      prop.position.set(0, 1.38, -3.1)
      box(prop, rubber, 0, 0, 0, 0.16, 2.65, 0.1)
      box(prop, gold, 0, 0, 0, 0.44, 0.44, 0.4)
    } else {
      const big = kind === 'truck'
      const w = big ? 2.52 : 1.96,
        d = big ? 6.4 : 4.15,
        c = big ? teal : gold
      const y = big ? 1.12 : 0.7,
        cab = big ? -2.08 : 0.18
      build(slate, 0, y - 0.24, 0, w - 0.04, 0.36, d - 0.04)
      build(c, 0, y, 0, w, 0.63, d)
      build(glass, 0, 1.54 * y + 0.15, cab, w - 0.27, big ? 1.05 : 0.62, 2)
      build(c, 0, big ? 2.5 : 1.56, cab, w - 0.23, 0.18, 2.08)
      if (big) {
        build(slate, 0, 2.1, 1.2, w - 0.04, 1.92, 3.98)
        for (let i = 0; i < 6; i++) build(teal, 0, 2.1, -0.74 + i * 0.76, w + 0.05, 1.97, 0.085)
      }
      build(slate, 0, y - 0.24, d / 2, w + 0.04, 0.18, 0.2)
      build(ivory, 0, y, d / 2 + 0.03, 0.46, 0.17, 0.05)
      build(rubber, 0, y - 0.08, -d / 2, 0.9, 0.34, 0.08)
      for (const s of [-1, 1]) {
        build(
          slate,
          s * (w / 2 + 0.04),
          big ? 1.85 : 1.16,
          cab - 0.85,
          0.26,
          big ? 0.42 : 0.17,
          0.19,
        )
        build(rubber, s * w * 0.34, y - 0.39, d / 2, 0.26, 0.15, 0.1)
        if (big) {
          build(teal, s * 0.58, 2.05, 3.21, 1.1, 1.64, 0.06)
          build(ivory, s * 0.61, 2.05, 3.26, 0.07, 1.57, 0.055)
        } else {
          build(slate, s * 0.3, 1.66, 0.18, 0.18, 0.024, 2.04)
          build(slate, s * 0.3, 1.024, 1.62, 0.18, 0.024, 0.91)
          build(slate, s * 0.3, 1.024, -1.45, 0.18, 0.024, 1.25)
          build(gold, s * 0.85, 1.29, 1.14, 0.13, 0.59, 0.14)
          build(rubber, s * 0.97, 0.82, 0.52, 0.05, 0.07, 0.26)
        }
        build(0xfff6ab, s * w * 0.36, y, -d / 2, 0.4, 0.2, 0.08)
        build(0xff4031, s * w * 0.36, y, d / 2, 0.38, 0.17, 0.08)
        build(c, s * (w / 2 - 0.14), 1.5 * y, cab, 0.105, y, 0.14)
        for (const z of big ? [-2.1, 1, 2.32] : [-1.34, 1.34]) {
          const r = big ? 0.59 : 0.4
          mesh(
            root,
            rubber,
            new T.CylinderGeometry(r, r, 0.37, 16).rotateZ(Math.PI / 2),
            s * (w / 2 - 0.1),
            r,
            z,
          )
          mesh(
            root,
            slate,
            new T.CylinderGeometry(r * 0.56, r * 0.56, 0.4, 12).rotateZ(Math.PI / 2),
            s * (w / 2 - 0.1),
            r,
            z,
          )
        }
      }
    }
    root.traverse((m) => {
      m.castShadow = false
    })
    const shadow = new T.Mesh(
      new T.CircleGeometry(1, 24),
      new T.MeshBasicMaterial({
        color: 0x08121a,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(kind === 'plane' ? 3 : 1.55, kind === 'car' ? 2.5 : 3.9, 1)
    group.add(shadow)
    return { root, prop, wake, shadow }
  }
  const models = fleet.all.map((v) => vehicle(v.kind))
  function update(m: Mission, vehicles: Fleet) {
    const t = (time.value = m.elapsed)
    goal.visible = !m.extracting
    goal.position.y = 4 + Math.sin(t * 2) * 0.35
    goal.rotation.y = t
    ring.visible = m.extracting
    lamp.material = materials.get(m.extracting || Math.sin(t * 3) > 0 ? 0xfff6ab : glass)!
    loot.forEach((obj, i) => {
      obj.visible = !!m.containers[i].slots.length
      obj.rotation.y = t
    })
    models.forEach(({ root, prop, wake, shadow }, i) => {
      const v = vehicles.all[i]
      const ship = v.kind === 'ship'
      root.position.set(v.x, ship ? Math.sin(t * 2) * 0.1 : v.y, v.z)
      root.rotation.set(
        ship ? 0.024 * Math.sin(t * 2) : 0,
        v.yaw,
        ship ? 0.035 * Math.cos(t) : 0,
        'YXZ',
      )
      if (v === vehicles.active) prop.rotation.z = t * 42
      for (const strip of wake) strip.visible = Math.abs(v.speed) > 2
      shadow.position.set(v.x, 0.065, v.z)
      shadow.rotation.z = v.yaw
      shadow.visible = !ship && !v.y
    })
  }
  return { group, update }
}
