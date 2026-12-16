export const items = {
  record: { label: '记录模块', width: 1, hint: '集齐两枚后，到 07 廊桥归档。' },
  battery: { label: '备用电池', width: 2, hint: '靠近机组或停机台，按住 E 安装。' },
  packs: { label: '暖包', width: 1, hint: '极夜或风暴中使用，最多恢复 30 秒保暖。' },
} as const
export type Item = keyof typeof items
export type Stack = { item: Item; cell: number }
export const columns = 4
export const cells = columns * 3

// The grid is the source of truth for all mission cargo, including settlement.
export class Inventory {
  slots: Stack[] = []

  count(item: Item) {
    return this.slots.filter((s) => s.item === item).length
  }

  private fits(item: Item, cell: number, moving?: Stack) {
    const end = cell + items[item].width
    if (
      !Number.isInteger(cell) ||
      cell < 0 ||
      end > cells ||
      (cell % columns) + items[item].width > columns
    )
      return false
    return this.slots.every(
      (s) => s === moving || end <= s.cell || cell >= s.cell + items[s.item].width,
    )
  }

  move(from: number, to: number) {
    const slot = this.slots.find((s) => s.cell === from)
    if (!slot || !this.fits(slot.item, to, slot)) return false
    slot.cell = to
    return true
  }

  transfer(from: number, destination: Inventory, to?: number) {
    if (this === destination) return to !== undefined && this.move(from, to)
    const slot = this.slots.find((s) => s.cell === from)
    if (!slot) return false
    if (to === undefined) {
      if (!destination.add(slot.item)) return false
    } else {
      if (!destination.fits(slot.item, to)) return false
      destination.slots.push({ item: slot.item, cell: to })
    }
    this.slots.splice(this.slots.indexOf(slot), 1)
    return true
  }

  add(...loot: Item[]) {
    // A cache either fits in full or remains available for another attempt.
    const initial = this.slots.length
    for (const item of loot) {
      let cell = 0
      while (cell < cells && !this.fits(item, cell)) cell++
      if (cell === cells) {
        this.slots.length = initial
        return false
      }
      this.slots.push({ item, cell })
    }
    return true
  }

  sort() {
    const ordered = this.slots.map((s) => s.item).sort((a, b) => items[b].width - items[a].width)
    this.slots = []
    this.add(...ordered)
  }

  consume(item: Item, cell?: number) {
    const index = this.slots.findIndex(
      (s) => s.item === item && (cell === undefined || s.cell === cell),
    )
    if (index === -1) return false
    this.slots.splice(index, 1)
    return true
  }
}
