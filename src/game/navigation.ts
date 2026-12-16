import { outpost, present, type Point } from './yard'

// One metre cells shared by all robots in the expansion. Rebuild only on layout changes.
const width = 161,
  size = width * 151
const cell = (x: number, z: number) => (Math.round(z) + 75) * width + Math.round(x) + 80
const point = (id: number) => ({ x: (id % width) - 80, z: Math.floor(id / width) - 75 })
export class Navigation {
  private grid = new Uint8Array(size)
  private parent = new Int32Array(size)
  private queue = new Int32Array(size)
  revision = 0
  constructor(hp: Record<string, number>, closed = '') {
    this.refresh(hp, closed)
  }
  refresh(hp: Record<string, number>, closed: string) {
    this.grid.fill(0)
    this.revision++
    for (const b of outpost) {
      if (!present(b, hp, closed) || b.kind === 'roof') continue
      const [x, , z, w, , d] = b.shape
      for (
        let i = Math.max(-80, Math.ceil(x - w / 2 - 0.62));
        i <= Math.min(80, x + w / 2 + 0.62);
        i++
      )
        for (
          let j = Math.max(-75, Math.ceil(z - d / 2 - 0.62));
          j <= Math.min(75, z + d / 2 + 0.62);
          j++
        )
          this.grid[cell(i, j)] = 1
    }
  }
  free(x: number, z: number) {
    return Math.abs(x) < 80 && Math.abs(z) < 75 && !this.grid[cell(x, z)]
  }
  route(start: Point, end: Point) {
    const root = cell(start.x, start.z),
      dest = cell(end.x, end.z)
    this.parent.fill(-1)
    this.parent[root] = root
    this.queue[0] = root
    let best = root,
      dist = Infinity
    for (let head = 0, tail = 1; head < tail; head++) {
      const id = this.queue[head]
      if (id === dest) {
        best = id
        break
      }
      const p = point(id),
        d = (p.x - end.x) ** 2 + (p.z - end.z) ** 2
      if (d < dist) {
        dist = d
        best = id
      }
      for (const delta of [1, -1, width, -width]) {
        const n = id + delta
        if (this.grid[n] || this.parent[n] !== -1) continue
        this.parent[n] = id
        this.queue[tail++] = n
      }
    }
    const path: Point[] = []
    for (let n = best; n !== root; n = this.parent[n]) path.push(point(n))
    return path.reverse()
  }
}
