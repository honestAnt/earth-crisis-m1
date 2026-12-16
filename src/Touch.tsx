import { useRef, useState, type PointerEvent } from 'react'
import { Backpack, Map, Pause, Scan, Orbit, ChevronsUp } from 'lucide-react'
import type { GameApi, Hud } from './game/createGame'
import { arenaSlots, devices } from './game/devices'

export const touchDevice = () =>
  matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
export function Touch({
  game,
  data,
  left,
  size,
  duel = false,
}: {
  game: GameApi
  data: Hud
  left: boolean
  size: number
  duel?: boolean
}) {
  const [page, setPage] = useState(() => Math.floor(data.slot / arenaSlots))
  const first = duel ? 0 : page * arenaSlots
  const finger = useRef<{ id: number; x: number; y: number } | null>(null)
  const stick = useRef<number | null>(null)
  function hold(key: string) {
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        game.action(key, true)
      },
      onLostPointerCapture: () => game.action(key, false),
    }
  }
  function steer(e: PointerEvent<HTMLDivElement>) {
    if (stick.current !== e.pointerId) return
    const b = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - b.left - b.width / 2,
      z = e.clientY - b.top - b.height / 2
    const scale = Math.max(b.width * 0.33, Math.hypot(x, z))
    game.stick(x / scale, z / scale)
    e.currentTarget.style.setProperty('--tx', (x / scale) * 32 + '%')
    e.currentTarget.style.setProperty('--tz', (z / scale) * 32 + '%')
  }
  return (
    <div className={'touch ' + (left ? 'left-hand' : '')} style={{ fontSize: size + 'px' }}>
      <div
        className="view-pad"
        aria-label="滑动观察"
        onPointerDown={(e) => {
          if (finger.current) return
          e.currentTarget.setPointerCapture(e.pointerId)
          finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const f = finger.current
          if (f?.id !== e.pointerId) return
          game.swipe((e.clientX - f.x) * 3, (e.clientY - f.y) * 3)
          f.x = e.clientX
          f.y = e.clientY
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerId === finger.current?.id) finger.current = null
        }}
      />
      <div
        className="stick"
        aria-label="移动摇杆"
        onPointerDown={(e) => {
          if (stick.current !== null) return
          stick.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          steer(e)
        }}
        onPointerMove={steer}
        onLostPointerCapture={(e) => {
          if (stick.current !== e.pointerId) return
          game.stick(0, 0)
          stick.current = null
          e.currentTarget.removeAttribute('style')
        }}
      >
        <i />
      </div>
      <div className="touch-top">
        <button aria-label="暂停" onClick={() => game.action('Escape', true)}>
          <Pause />
        </button>
        {!duel && (
          <>
            <button
              aria-label="地图"
              aria-pressed={data.map}
              onClick={() => game.action('Tab', !data.map)}
            >
              <Map />
            </button>
            {!data.driving && (
              <button aria-label="背包" onClick={() => game.action('KeyB', true)}>
                <Backpack />
              </button>
            )}
          </>
        )}
      </div>
      {data.driving ? (
        <div className="touch-actions">
          <button onClick={() => game.action('KeyV', true)}>离开</button>
          {data.driving.kind === 'plane' && (
            <>
              <button {...hold('Space')}>上升</button>
              <button {...hold('KeyC')}>下降</button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="touch-actions">
            {data.nearby && <button onClick={() => game.action('KeyV', true)}>驾驶</button>}
            {!duel && (
              <button {...hold('KeyE')} className="interact">
                交互
              </button>
            )}
            <button
              aria-label="瞄准"
              aria-pressed={data.aiming}
              onClick={() => game.action('Aim', true)}
            >
              <Scan />
            </button>
            <button
              className="touch-fire"
              aria-label={devices[data.slot].capacity ? '射击' : '脉冲'}
              {...hold('KeyF')}
            >
              <Orbit />
            </button>
            <button aria-label="加速" {...hold('ShiftLeft')}>
              <ChevronsUp />
            </button>
            {!duel && (
              <button {...hold('Space')}>{data.canClimb || data.climbing ? '攀爬' : '跳跃'}</button>
            )}
            <button onClick={() => game.action('KeyR', true)}>
              {devices[data.slot].capacity ? '换弹' : '充能'}
            </button>
            {!duel && (
              <>
                <button
                  aria-pressed={data.stance === 'crouch'}
                  onClick={() => game.action('KeyC', true)}
                >
                  蹲伏
                </button>
                <button
                  aria-pressed={data.stance === 'prone'}
                  onClick={() => game.action('KeyZ', true)}
                >
                  趴下
                </button>
              </>
            )}
            {['rescue', 'storm'].includes(data.operation) && (
              <button onClick={() => game.action('KeyQ', true)}>暖包</button>
            )}
          </div>
          <div className="touch-slots">
            {devices.slice(first, first + arenaSlots).map((device, offset) => {
              const index = first + offset
              return (
                <button
                  key={index}
                  aria-label={device.name}
                  aria-pressed={data.slot === index}
                  onClick={() => game.action('Digit' + ((index + 1) % 10), true)}
                >
                  {(index + 1) % 10}
                </button>
              )
            })}
            {!duel && (
              <button
                aria-label="下一组装备"
                onClick={() => setPage((page + 1) % Math.ceil(devices.length / arenaSlots))}
              >
                ›
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
