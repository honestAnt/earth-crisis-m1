// Shared by local simulation and the room host. Colours and sounds are cosmetic.
export const arenaSlots = 4
export type Device = {
  name: string
  model: string
  cycle: number
  range: number
  power: number
  zoom: number
  color: number
  pitch: number
  capacity?: number
  total?: number
  effect?: 'spread' | 'rocket' | 'lob'
}
export const devices: Device[] = [
  {
    name: 'M4 自动步枪',
    model: 'M4',
    capacity: 30,
    cycle: 0.1,
    range: 64,
    power: 1,
    zoom: 1.6,
    color: 0xfff9d6,
    pitch: 180,
  },
  {
    name: '星镜',
    model: 'Prism',
    cycle: 1.08,
    range: 105,
    power: 3,
    zoom: 4,
    color: 0x8adfff,
    pitch: 760,
  },
  {
    name: '风暴阵列',
    model: 'Orbit',
    cycle: 0.13,
    range: 26,
    power: 1,
    zoom: 1.35,
    color: 0xd89cff,
    pitch: 1050,
  },
  {
    name: '萤火',
    model: 'Spark',
    cycle: 0.45,
    range: 18,
    power: 1,
    zoom: 1.25,
    color: 0xcfefa2,
    pitch: 1980,
  },
  {
    name: 'G36',
    model: 'G36',
    cycle: 0.16,
    range: 82,
    power: 2,
    zoom: 2.4,
    color: 0x7affd4,
    pitch: 220,
    capacity: 24,
    total: 120,
  },
  {
    name: 'DP28',
    model: 'DP28',
    cycle: 0.22,
    range: 67,
    power: 2,
    zoom: 1.6,
    color: 0xffcd73,
    pitch: 136,
    capacity: 48,
    total: 192,
  },
  {
    name: '加特林',
    model: 'Gatling',
    cycle: 0.05,
    range: 48,
    power: 1,
    zoom: 1.2,
    color: 0xff8a37,
    pitch: 115,
    capacity: 100,
    total: 300,
  },
  {
    name: '霰弹枪',
    model: 'Scatter',
    cycle: 0.74,
    range: 19,
    power: 1,
    zoom: 1.3,
    color: 0xffbbaa,
    pitch: 92,
    capacity: 6,
    total: 36,
    effect: 'spread',
  },
  {
    name: 'RPG 导弹',
    model: 'Rocket',
    cycle: 1.25,
    range: 93,
    power: 5,
    zoom: 1.4,
    color: 0xff753d,
    pitch: 85,
    capacity: 1,
    total: 5,
    effect: 'rocket',
  },
  {
    name: '手榴弹',
    model: 'Grenade',
    cycle: 0.9,
    range: 32,
    power: 4,
    zoom: 1,
    color: 0xbfff73,
    pitch: 570,
    capacity: 6,
    total: 6,
    effect: 'lob',
  },
]
export const defaultAmmo = 300
export const maxAmmo = 9999
export const rifle = { ...devices[0], capacity: devices[0].capacity!, reload: 1.25 }
export function validAmmo(n: number) {
  return Number.isInteger(n) && n >= 1 && n <= maxAmmo
}
export function magazine(total = defaultAmmo, capacity = rifle.capacity) {
  if (!validAmmo(total)) total = defaultAmmo
  const energy = Math.min(capacity, total)
  return { energy, reserve: total - energy, reloading: 0 }
}

export class PulseBank {
  slot = 0
  private ammo: (ReturnType<typeof magazine> | undefined)[]
  private cell = { energy: 4, reserve: 12, reloading: 0 }
  lastShotSlot = -1
  cooldown = 0
  thermal = 0
  cooling = false
  private backup = 0
  constructor(total = defaultAmmo) {
    this.ammo = devices.map((d, i) =>
      d.capacity ? magazine(i ? d.total : total, d.capacity) : undefined,
    )
  }
  private get supply() {
    return this.ammo[this.slot] ?? this.cell
  }
  get energy() {
    return this.supply.energy
  }
  get reserve() {
    return this.supply.reserve
  }
  get reloading() {
    return this.supply.reloading
  }
  get device() {
    return devices[this.slot]
  }
  syncSupply(data: { energy: number; reserve: number; reloading: number }) {
    const { energy, reserve, reloading } = data
    Object.assign(this.supply, { energy, reserve, reloading })
  }
  switchTo(slot: number) {
    if (Number.isInteger(slot) && devices[slot]) this.slot = slot
  }
  resupply() {
    for (const [i, supply] of this.ammo.entries()) {
      if (!supply) continue
      const amount = devices[i].capacity!
      supply.reserve += devices[i].effect === 'lob' ? 2 : amount
    }
  }
  reload() {
    if (
      this.slot !== 3 &&
      this.energy < (this.device.capacity ?? 4) &&
      this.reserve &&
      !this.reloading
    )
      this.supply.reloading = rifle.reload
  }
  discharge() {
    if (this.cooldown > 0) return false
    if (this.slot !== 3) {
      if (this.reloading || !this.energy || (this.slot === 2 && this.cooling)) return false
      this.supply.energy--
      if (this.slot === 2) {
        this.thermal = Math.min(1, this.thermal + 0.32)
        if (this.thermal >= 1) this.cooling = true
      }
    }
    this.lastShotSlot = this.slot
    this.cooldown = this.device.cycle
    return true
  }
  private refill(supply: ReturnType<typeof magazine>, capacity: number, dt: number) {
    if (!supply.energy && supply.reserve && !supply.reloading) supply.reloading = rifle.reload
    if (!supply.reloading) return
    supply.reloading = Math.max(0, supply.reloading - dt)
    if (!supply.reloading) {
      const count = Math.min(supply.reserve, capacity - supply.energy)
      supply.energy += count
      supply.reserve -= count
    }
  }
  updateBank(dt: number) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (this.cooldown < 1e-8) this.cooldown = 0
    this.thermal = Math.max(0, this.thermal - dt * 0.46)
    if (this.thermal < 0.2) this.cooling = false
    this.ammo.forEach((supply, i) => {
      if (supply) this.refill(supply, devices[i].capacity!, dt)
    })
    this.refill(this.cell, 4, dt)
    if (!this.cell.energy && !this.cell.reserve) {
      this.backup += dt
      if (this.backup >= 3) {
        this.cell.energy = 4
        this.backup = 0
      }
    }
  }
}
