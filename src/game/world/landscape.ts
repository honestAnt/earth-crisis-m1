import * as T from 'three'

export function surface(snow: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#ddd'
  c.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 32000; i++) {
    c.fillStyle = Math.random() < 0.5 ? '#1112' : '#fff6'
    const size = Math.random() ** 6
    c.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      1 + size * (snow ? 14 : 3),
      1 + size * (snow ? 3 : 20),
    )
  }
  if (!snow) {
    c.strokeStyle = '#1116'
    c.strokeRect(0, 0, 512, 512)
    for (const x of [9, 503]) for (const y of [9, 503]) c.fillRect(x, y, 4, 4)
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.repeat.setScalar(snow ? 14 : 1)
  texture.anisotropy = 4
  return texture
}

export function landscape(scene: T.Scene) {
  const time = { value: 0 }
  const night = { value: false }
  const storm = { value: false }
  const sky = new T.Mesh(
    new T.SphereGeometry(310, 32, 16),
    new T.ShaderMaterial({
      uniforms: { time, night, storm },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v;
      void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec3 v;
      uniform float time;
      uniform bool night;
      uniform bool storm;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float curtain(vec3 d,float shift){
        float a = d.x*3.7+d.z*1.8+shift+time*.07;
        float base = .48+.075*sin(a*2.)+.04*cos(a*5.)+.018*sin(a*11.);
        float h = d.y-base;
        float ribbons = .67+.14*sin(a*84.)+.12*cos(a*177.)+.07*sin(a*344.);
        return smoothstep(-.04,.01,h)*exp(-max(h,0.)*10.)*ribbons;
      }
      void main(){
        vec3 dir = normalize(v);
        float light = pow(max(0.,dot(dir,normalize(vec3(-.52,.43,-1.)))),14.);
        vec3 sky = mix(vec3(.58,.74,.89), vec3(.035,.09,.18), smoothstep(.0,.8,dir.y));
        gl_FragColor = vec4(sky + vec3(1.,.84,.7)*light*.8,1.);
        if(night){
          vec3 dark = mix(vec3(.018,.087,.16),vec3(.001,.006,.026),smoothstep(.25,.72,dir.y));
          float stars = step(.996,hash(floor(dir.xz*570.)))*.48;
          vec3 arc = vec3(.012,.58,.41)*curtain(dir,0.) + vec3(.03,.21,.31)*curtain(dir,2.);
          gl_FragColor=vec4(dark+stars+arc,1.);
        }
        if(storm){
          float drift=sin(13.*dir.x+8.*dir.z+time*.28)*.05+sin(32.*dir.y+time*.36)*.03;
          gl_FragColor=vec4(mix(vec3(.28,.38,.51),vec3(.024,.05,.10),smoothstep(.1,.78,dir.y+drift)),1.);
        }
        #include <colorspace_fragment>
      }`,
    }),
  )
  scene.add(sky)
  // A continuous ring of ridges with snow accumulating on shallow faces.
  const ridge = new T.PlaneGeometry(1, 1, 384, 48)
  const p = ridge.attributes.position
  for (let i = 0; i < p.count; i++) {
    const angle = p.getX(i) * Math.PI * 2,
      t = p.getY(i) + 0.5
    const r = 125 + t * 54 + Math.sin(13 * angle + t) * 4
    const h = 49 + 12 * Math.cos(6 * angle) + 9 * Math.sin(11 * angle) + 5 * Math.cos(25 * angle)
    const noise =
      Math.sin(51 * angle + t * 4) * 3 + Math.cos(97 * angle - t * 8) * 2 + Math.random() * 2.2
    p.setXYZ(i, r * Math.sin(angle), t * h + noise - 7, r * Math.cos(angle) - 8)
  }
  ridge.computeVertexNormals()
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const ice = Math.abs(ridge.attributes.normal.getY(i)) > 0.57
    colors.push(...new T.Color(ice ? 0xdcecff : 0x46576b).toArray())
  }
  ridge.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  scene.add(
    new T.Mesh(
      ridge,
      new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, flatShading: true }),
    ),
  )

  // Animate outside the doorway on the GPU. The roofed section stays dry.
  const flakes = new T.BufferGeometry()
  const points = new Float32Array(5600 * 3)
  for (let i = 0; i < points.length; i++) points[i] = Math.random()
  flakes.setAttribute('position', new T.BufferAttribute(points, 3))
  const snow = new T.Points(
    flakes,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time, storm },
      vertexShader: `uniform float time;
      uniform bool storm;
      void main(){
        float wind=storm ? time*.13+.035*sin(time*.65) : time*.026;
        vec3 p = vec3(fract(position.x + wind)*76.-38.,
          fract(position.y-time*(.13+position.z*.08))*22., position.z*44.-9.);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(34./-mv.z,1.,6.);
      }`,
      fragmentShader: `void main(){
      gl_FragColor = vec4(.94,.98,1.,.8*(1.-smoothstep(.1,.5,distance(gl_PointCoord,vec2(.5)))));
    }`,
    }),
  )
  snow.frustumCulled = false
  scene.add(snow)
  return { time, night, storm, snow }
}

// Soft-edged tread impressions over the snow, with transparent gaps between lugs.
export function tracks(scene: T.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const fade = c.createLinearGradient(0, 0, 128, 0)
  for (const [t, a] of [
    [0, 0],
    [0.13, 0.26],
    [0.5, 0.14],
    [0.87, 0.26],
    [1, 0],
  ]) {
    fade.addColorStop(t, 'rgba(36,59,81,' + a + ')')
  }
  c.fillStyle = fade
  c.fillRect(0, 0, 128, 512)
  for (let i = 0; i < 16; i++) {
    c.strokeStyle = fade
    c.lineWidth = 14
    c.beginPath()
    c.moveTo(5, i * 32)
    c.lineTo(64, i * 32 + 16)
    c.lineTo(123, i * 32)
    c.stroke()
  }
  for (let i = 0; i < 4600; i++) c.clearRect(Math.random() * 128, Math.random() * 512, 2, 2)
  const map = new T.CanvasTexture(canvas)
  map.wrapT = T.RepeatWrapping
  map.repeat.y = 15
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  const rubber = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  for (const x of [-1.4, 1.4]) {
    const trail = new T.Mesh(new T.PlaneGeometry(0.67, 42), rubber)
    trail.rotation.x = -Math.PI / 2
    trail.position.set(x, 0.012, 11)
    scene.add(trail)
  }
}
