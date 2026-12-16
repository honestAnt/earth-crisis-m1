import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { defaultAmmo, maxAmmo, rifle, validAmmo } from './game/devices'

const key = 'northern07.ammo.v1'
export function useStartingAmmo() {
  const [amount, setAmount] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(key))
      if (validAmmo(saved)) return saved
    } catch {
      /* Storage is optional. */
    }
    return defaultAmmo
  })
  return [
    amount,
    (n: number) => {
      setAmount(n)
      try {
        localStorage.setItem(key, String(n))
      } catch {
        /* Keep the selection for this session. */
      }
    },
  ] as const
}

export function AmmoSetting({ value, change }: { value: number; change?: (n: number) => void }) {
  const [draft, setDraft] = useState<string>()
  function commit(n: number) {
    setDraft(undefined)
    if (validAmmo(n) && n !== value) change?.(n)
  }
  return (
    <div className="ammo-setting">
      <strong>M4 自动步枪</strong>
      <span>初始弹药</span>
      {change ? (
        <div>
          <button
            aria-label="减少弹药"
            disabled={value <= 1}
            onClick={() => commit(Math.max(1, value - rifle.capacity))}
          >
            <Minus size={15} />
          </button>
          <input
            aria-label="初始弹药"
            type="number"
            min={1}
            max={maxAmmo}
            inputMode="numeric"
            value={draft ?? value}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => commit(e.target.valueAsNumber)}
          />
          <button
            aria-label="增加弹药"
            disabled={value >= maxAmmo}
            onClick={() => commit(Math.min(maxAmmo, value + rifle.capacity))}
          >
            <Plus size={15} />
          </button>
        </div>
      ) : (
        <b>{value}</b>
      )}
      <span>发</span>
    </div>
  )
}
