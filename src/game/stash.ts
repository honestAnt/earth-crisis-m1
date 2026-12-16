import type { Cargo, Operation } from './mission'

const key = 'northern07.stash.v1'
export const emptyCargo: Cargo = { battery: 0, packs: 0 }
export const capacity: Record<Operation, Cargo> = {
  survey: emptyCargo,
  cargo: emptyCargo,
  wind: emptyCargo,
  coolant: emptyCargo,
  arena: emptyCargo,
  ocean: emptyCargo,
  rescue: { battery: 1, packs: 1 },
  storm: { battery: 2, packs: 1 },
}

function count(n: unknown) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0
}

export function createStash(storage: () => Storage = () => window.localStorage) {
  let stock = emptyCargo
  let temporary = false
  function read() {
    if (!temporary) {
      try {
        const saved = JSON.parse(storage().getItem(key) ?? '{}')
        stock = { battery: count(saved?.battery), packs: count(saved?.packs) }
      } catch (error) {
        if (error instanceof SyntaxError) stock = emptyCargo
        else temporary = true
      }
    }
    return { ...stock, temporary }
  }
  function save(next: Cargo) {
    stock = next
    if (!temporary) {
      try {
        storage().setItem(key, JSON.stringify(next))
      } catch {
        temporary = true
      }
    }
    return { ...stock, temporary }
  }
  function take(operation: Operation, requested: Cargo) {
    const current = read()
    const limit = capacity[operation]
    const battery = Math.min(count(requested.battery), current.battery, limit.battery)
    const packs = Math.min(count(requested.packs), current.packs, limit.packs)
    if (battery || packs) save({ battery: current.battery - battery, packs: current.packs - packs })
    return { battery, packs }
  }
  function deposit(cargo: Cargo) {
    const current = read()
    return save({
      battery: current.battery + count(cargo.battery),
      packs: current.packs + count(cargo.packs),
    })
  }
  return { read, take, deposit }
}
