import { useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Backpack,
  BatteryCharging,
  Flame,
  LayoutGrid,
  PackageOpen,
  FileBox,
  X,
} from 'lucide-react'
import { cells, columns, items, type Stack } from './game/inventory'
import { heatSeconds } from './game/mission'
import type { GameApi, Hud } from './game/createGame'

type Side = 'box' | 'bag'
type Selection = { side: Side; cell: number }

export function BackpackPanel({ data, game }: { data: Hud; game: GameApi }) {
  const { container } = data
  const [selected, select] = useState<Selection>()
  const dragging = useRef<Selection | null>(null)
  const touch = useRef<{ id: number; x: number; y: number } | null>(null)
  const [error, setError] = useState('')
  const active =
    selected &&
    (selected.side === 'bag' ? data.slots : container?.slots)?.find((s) => s.cell === selected.cell)
  const close = () => void game.enter(data.operation)
  function choose(selection?: Selection) {
    select(selection)
    setError('')
  }
  function move(source: Selection, side: Side, cell?: number) {
    if (!game.transfer(source.side, source.cell, side, cell))
      return setError('空间不足或位置已占用，电池需要横向相邻的两格')
    choose(source.side === side && cell !== undefined ? { side, cell } : undefined)
  }

  function grid(side: Side, slots: Stack[]) {
    const used = slots.reduce((sum, s) => sum + items[s.item].width, 0)
    const label = side === 'box' ? '补给箱' : '行动背包'
    return (
      <section className="storage-side" aria-label={label}>
        <h2>
          {side === 'box' ? <PackageOpen /> : <Backpack />} {label}
          <small>
            {used} / {cells} 格
          </small>
        </h2>
        <div className="storage" style={{ gridTemplateColumns: 'repeat(' + columns + ', 1fr)' }}>
          {Array.from({ length: cells }, (_, cell) => {
            const slot = slots.find((s) => s.cell === cell)
            if (!slot && slots.some((s) => s.cell < cell && cell < s.cell + items[s.item].width))
              return null
            const chosen = selected?.side === side && selected.cell === cell
            return (
              <button
                key={cell}
                className={slot?.item}
                style={{ gridColumn: 'span ' + (slot ? items[slot.item].width : 1) }}
                aria-label={slot ? items[slot.item].label : '空格 ' + (cell + 1)}
                aria-pressed={slot ? chosen : undefined}
                data-side={side}
                data-cell={cell}
                draggable={!!slot && !navigator.maxTouchPoints}
                onPointerDown={(e) => {
                  if (!slot || e.pointerType !== 'touch') return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
                }}
                onPointerMove={(e) => {
                  const t = touch.current
                  if (t?.id !== e.pointerId) return
                  if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 7) {
                    e.currentTarget.style.transform =
                      'translate(' + (e.clientX - t.x) + 'px,' + (e.clientY - t.y) + 'px)'
                    e.currentTarget.style.zIndex = '3'
                    e.currentTarget.style.pointerEvents = 'none'
                  }
                }}
                onPointerUp={(e) => {
                  if (touch.current?.id !== e.pointerId) return
                  if (e.currentTarget.style.transform) {
                    const drop = document
                      .elementFromPoint(e.clientX, e.clientY)
                      ?.closest<HTMLElement>('[data-cell]')
                    if (drop)
                      move({ cell, side }, drop.dataset.side as Side, Number(drop.dataset.cell))
                  }
                }}
                onLostPointerCapture={(e) => {
                  if (touch.current?.id !== e.pointerId) return
                  touch.current = null
                  Object.assign(e.currentTarget.style, {
                    transform: '',
                    zIndex: '',
                    pointerEvents: '',
                  })
                }}
                onDragStart={(e) => {
                  if (!slot) return
                  dragging.current = { side, cell }
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', items[slot.item].label)
                  choose(dragging.current)
                }}
                onDragOver={(e) => {
                  if (!dragging.current) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  e.currentTarget.classList.add('drop-target')
                }}
                onDragLeave={(e) => e.currentTarget.classList.remove('drop-target')}
                onDrop={(e) => {
                  e.preventDefault()
                  e.currentTarget.classList.remove('drop-target')
                  if (dragging.current) move(dragging.current, side, cell)
                  dragging.current = null
                }}
                onDragEnd={() => {
                  dragging.current = null
                }}
                onClick={() => {
                  if (slot) choose(chosen ? undefined : { side, cell })
                  else if (selected) move(selected, side, cell)
                }}
              >
                {slot ? (
                  <>
                    {slot.item === 'record' ? (
                      <FileBox />
                    ) : slot.item === 'battery' ? (
                      <BatteryCharging />
                    ) : (
                      <Flame />
                    )}
                    {items[slot.item].label}
                  </>
                ) : (
                  String(cell + 1).padStart(2, '0')
                )}
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <div className="bag-overlay">
      <article
        className={container ? 'bag looting' : 'bag'}
        role="dialog"
        aria-label={container ? '搜查补给箱' : '行动背包'}
        aria-modal="true"
      >
        <button autoFocus className="square close" aria-label="关闭背包" onClick={close}>
          <X />
        </button>
        <div className="kicker">
          <i /> 行动暂停　/　
          {container
            ? data.opened.length > 2
              ? '扩展区补给　0' + (container.index + 1)
              : container.index === 0
                ? '西侧补给站　C–01'
                : '东侧补给站　C–02'
            : 'FIELD KIT'}
        </div>
        <div className="storage-grids">
          {container && grid('box', container.slots)}
          {grid('bag', data.slots)}
        </div>
        <p aria-live="polite">
          {error ||
            (active
              ? items[active.item].hint
              : container
                ? container.slots.length
                  ? '将物品拖到另一侧空格，或选中后点击空格。未取走的物资会留在箱中。'
                  : '补给箱已空。可将背包物品拖回箱中，或继续行动。'
                : data.slots.length
                  ? '选择物品，再点空格移动。电池占两格，暖包占一格。'
                  : '背包为空。靠近蓝标补给箱，按住 E 搜查。')}
        </p>
        <div className="bag-actions">
          {container && (
            <button
              className="collect"
              disabled={!container.slots.length}
              onClick={() => {
                if (!game.takeAll()) return setError('连续空间不足，请先整理背包或逐个移动。')
                choose()
              }}
            >
              全部获取
            </button>
          )}
          {container && selected && (
            <button onClick={() => move(selected, selected.side === 'box' ? 'bag' : 'box')}>
              <ArrowLeftRight size={16} />
              {selected.side === 'box' ? '移入背包' : '放回箱子'}
            </button>
          )}
          <button
            onClick={() => {
              game.organize()
              choose()
            }}
          >
            <LayoutGrid size={16} />
            一键整理
          </button>
          {selected?.side === 'bag' && active?.item === 'packs' && data.operation !== 'survey' && (
            <button
              disabled={data.heat > heatSeconds - 1}
              onClick={() => {
                game.organize(active.cell)
                choose()
              }}
            >
              使用暖包
            </button>
          )}
          {container ? (
            <button className="leave" onClick={close}>
              继续行动　Esc
            </button>
          ) : (
            <span>按 B 继续</span>
          )}
        </div>
      </article>
    </div>
  )
}
