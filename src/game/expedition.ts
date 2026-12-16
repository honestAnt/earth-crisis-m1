import { freight, towers, switches, north, south, hub, power, type Point } from './yard'
import type { Mission } from './mission'

const home = { ...south, title: '撤至南侧集结地', hint: '在绿色撤离圈内停留 3 秒' }
const record = { ...freight[0], title: '收集记录模块', hint: '西侧两只货柜各有一枚模块' }
const tower = { ...towers[0], title: '恢复风塔信标', hint: '沿南侧台阶登上平台，按住 E 激活' }
const restore = { ...switches[0], title: '解除冷却站过载', hint: '靠近控制台，按住 E 复位' }
export const extraRoutes = {
  cargo: [
    record,
    record,
    { ...hub, title: '上传记录模块', hint: '在 07 号廊桥下按住 E 归档' },
    home,
  ],
  wind: [
    tower,
    tower,
    { ...power, title: '发送信标', hint: '前往东南备用电站，按住 E 发送' },
    home,
  ],
  coolant: [
    restore,
    restore,
    { ...hub, title: '接应风筝', hint: '回到 07 号廊桥，按住 E 重启' },
    { ...home, title: '护送风筝', hint: '与风筝一起抵达绿色撤离点' },
  ],
  arena: [{ x: 0, z: 0, title: '争夺信标', hint: '独占中心区域得分' }],
}

export function candidates(m: Mission) {
  if (m.operation === 'cargo') return m.locations.filter((_, i) => m.containers[i].count('record'))
  const sites = m.operation === 'wind' ? towers : switches
  return sites.filter((_, i) => !m.online[i])
}
export function destination(m: Mission, position: Point) {
  if (m.step < 2 && m.operation !== 'arena') {
    return closest(candidates(m), position) ?? m.task
  }
  if (m.operation === 'coolant' && m.extracting) return m.closed === 'south' ? north : south
  return m.task
}
export function closest(points: Point[], p: Point) {
  return points.reduce<Point | undefined>(
    (a, b) => (!a || Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a),
    undefined,
  )
}
export function interactExtra(m: Mission) {
  if (m.extracting) {
    m.step++
    return
  }
  if (m.step < 2) {
    const sites = m.operation === 'wind' ? towers : switches
    const index = sites.findIndex((site) => site === m.target)
    if (index < 0) return
    m.online[index] = true
    if (m.operation === 'coolant' && m.step === 1) m.closed = index === 0 ? 'south' : 'north'
  } else if (m.operation === 'cargo') {
    if (m.bag.count('record') < 2) return
    m.bag.consume('record')
    m.bag.consume('record')
  }
  m.step++
}
