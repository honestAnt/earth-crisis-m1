import { specs } from './game/ocean'
import { AmmoSetting, useStartingAmmo } from './AmmoSetting'
import { Lobby } from './Lobby'
import { MatchChat } from './MatchChat'
import { Touch, touchDevice } from './Touch'
import { chapters, solo, expanded } from './game/yard'
import { useEffect, useRef, useState } from 'react'
import {
  Backpack,
  BatteryCharging,
  Flame,
  ArrowUp,
  Check,
  ChevronsRight,
  Keyboard,
  MapPin,
  Settings,
  Shield,
  Signal,
  Snowflake,
  Timer,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import type { GameApi, Hud, Mode } from './game/createGame'
import { BackpackPanel } from './Backpack'
import { rifle, devices } from './game/devices'
import { RescueHud } from './RescueHud'
import { entrance, exitSeconds, routes, type Cargo, type Operation } from './game/mission'
import { capacity, emptyCargo } from './game/stash'

function selectedOperation(): Operation {
  return solo.find((c) => '#' + c === location.hash) ?? 'survey'
}

const bindings = [
  ['W A S D', '移动'],
  ['鼠标', '观察方向'],
  ['Shift', '加速跑'],
  ['Space', '跳跃 / 靠近黄色梯子攀爬'],
  ['V', '海港乘坐 / 离开载具，W/S 进退，A/D 转向'],
  ['Space / C', '飞机升高 / 降落'],
  ['C / Z', '蹲伏 / 趴下，再按起身'],
  ['按住 E', '搜查、安装或读取'],
  ['左键 / F', '按住连续射击'],
  ['右键', '瞄准（设置中可改为切换）'],
  ['1 — 4', 'M4 自动步枪、星镜、风暴阵列、萤火'],
  ['5 — 7', 'G36、DP28、加特林'],
  ['8 / 9 / 0', '霰弹枪、RPG 导弹、手榴弹'],
  ['滚轮 / R', '切换装备 / 换弹或充能'],
  ['按住 Tab', '实时地图与物资'],
  ['B', '整理背包，行动暂停'],
  ['Q', '极夜或风暴使用暖包（+30 秒）'],
  ['Esc', '暂停行动'],
]
function clock(t: number) {
  return [Math.floor(t / 60), Math.floor(t % 60)].map((n) => String(n).padStart(2, '0')).join(':')
}

function supplyHint(data: Hud) {
  if (devices[data.slot].capacity) {
    if (devices[data.slot].effect === 'lob') return data.energy ? '抛投' : '弹药耗尽'
    if (data.reloading) return '换弹中'
    if (!data.reserve) return data.energy ? '就绪' : '弹药耗尽'
    return 'R 换弹'
  }
  if (data.slot === 3) return '应急 ∞'
  if (data.slot === 2 && data.cooling) return '冷却中'
  if (data.reloading) return '充能中'
  return !data.energy && !data.reserve ? '应急充能' : 'R 充能'
}

function Field({ data }: { data: Hud }) {
  const vehicle = data.driving
  const duel = data.duel
  const route = routes[data.operation]
  const task = data.task
  const warning = data.bots.some((b) => b.charge > 0)
  const synced = data.bots.filter((b) => b.synced).length
  const leaving = data.prompt === '正在撤离'
  const cold = ['storm', 'rescue'].includes(data.operation)
  return (
    <section className={duel ? 'field duel' : 'field'} data-height={data.height.toFixed(2)}>
      {duel && (
        <>
          <div className="scoreboard">
            <div>
              <b className="side0">蓝 {duel.score[0]}</b>
              <strong>{duel.seconds <= 0 ? '加赛' : clock(duel.seconds)}</strong>
              <b className="side1">{duel.score[1]} 红</b>
            </div>
            <small>
              {duel.team ? '红队' : '蓝队'}　·　
              {['信标空闲', '蓝队占领', '红队占领', '争夺中'][duel.control + 1]}　·　{duel.ping} ms
            </small>
          </div>
          {data.drag && <div className="lock-tip">拖动观察　·　M 锁定鼠标</div>}
          {(!duel.online || duel.delay > 0) && (
            <div className="respawn">
              {duel.online ? duel.delay + ' 秒后重生' : '正在重新连接…'}
            </div>
          )}
        </>
      )}
      <aside>
        <div className="kicker">
          <i /> 当前目标　0{data.step + 1} / 0{route.length}
        </div>
        <h2>{task.title}</h2>
        <p>{task.hint}</p>
      </aside>
      <div className="compass">
        <span>
          {
            ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][
              Math.round(data.heading / 45) % 8
            ]
          }
          　{Math.round(data.heading) % 360}°
        </span>
        <div>
          <ArrowUp size={18} style={{ transform: 'rotate(' + data.bearing + 'deg)' }} />{' '}
          {Math.round(data.distance)} m
        </div>
      </div>
      <div className="time">
        <Timer size={17} />
        {clock(data.elapsed)}
      </div>
      {data.aiming && (
        <div className={'focus-ring ' + (data.slot === 1 ? 'prism' : '')}>
          <small>{devices[data.slot].zoom}×</small>
        </div>
      )}
      {!vehicle && <div className={'reticle' + (data.hit ? ' contact' : '')} />}
      {data.feedback && <div className="hit-feedback">{data.feedback}</div>}
      {data.damage > 0 && <div className="impact" style={{ opacity: data.damage * 2 }} />}
      {warning && (
        <div className="warning">
          敌机蓄能中　·　{!data.energy ? '拉开距离' : '拉开距离或按 F 射击'}
        </div>
      )}
      {vehicle ? (
        <div className="drive-panel">
          <b>
            {specs[vehicle.kind].name}　{Math.round(Math.abs(vehicle.speed) * 3.6)} km/h
          </b>
          {vehicle.kind === 'plane' && (
            <span>
              高度 {Math.round(vehicle.y)} m <small>· Space 升 / C 降</small>
            </span>
          )}
          <span>W/S 进退　A/D 转向　V 离开</span>
        </div>
      ) : (
        <div className="equipment">
          <div className="kit-label">
            {(data.slot + 1) % 10}　{devices[data.slot].name}　
            <small>{duel ? '1 – 4' : '1 – 0'} / 滚轮</small>
          </div>
          {data.slot === 2 && <progress value={data.thermal} max={1} />}
          <div className="charge">
            <strong>{String(data.energy).padStart(2, '0')}</strong> /{' '}
            {String(data.reserve).padStart(2, '0')}
            <span>{supplyHint(data)}</span>
          </div>
          {data.reloading > 0 && (
            <progress max={rifle.reload} value={rifle.reload - data.reloading} />
          )}
          <small>
            {data.vehicles
              ? 'V 驾驶 / 离开'
              : synced === data.bots.length
                ? '区域已安全'
                : '左键 / F 射击'}
            {!data.vehicles && (
              <span>
                {synced} / {data.bots.length}
              </span>
            )}
          </small>
        </div>
      )}
      <div className={'shield' + (data.shield <= 40 ? ' critical' : '')}>
        <Shield size={17} />
        <progress value={data.shield} max={100} />
        {data.shield}%
      </div>
      {data.nearby && !data.prompt && !data.canClimb && (
        <div className="prompt embark">
          <kbd>V</kbd> 驾驶{specs[data.nearby].name}
        </div>
      )}
      {!vehicle && (data.climbing || data.canClimb) && !data.prompt && (
        <div className="prompt">{data.climbing ? '攀爬中' : 'Space · 攀爬'}</div>
      )}
      {data.prompt && (
        <div className="prompt">
          {data.prompt === '等待无人机抵达' ? (
            data.prompt
          ) : !leaving ? (
            <>
              <kbd>E</kbd> 按住{data.prompt}
            </>
          ) : (
            '正在撤离　' + Math.ceil((1 - data.progress) * exitSeconds) + ' s'
          )}
          <progress value={data.progress} max={1} />
        </div>
      )}
      <div className="endurance">
        <Zap size={17} />
        <progress value={data.stamina} max={100} />
        {data.stamina}%
      </div>
      <div className="location">
        {vehicle
          ? ''
          : data.stance === 'crouch'
            ? '蹲伏　'
            : data.stance === 'prone'
              ? '趴下　'
              : ''}
        {data.vehicles
          ? '海港'
          : expanded(data.operation)
            ? '扩展区'
            : data.z < entrance.z
              ? '中继站'
              : '地表'}
        　N {Math.round(-data.z)}　E {Math.round(data.x)}
      </div>
      {!vehicle && (
        <div className="tips">
          {data.drag && '拖动鼠标观察　'}
          Tab 地图　B 背包　{cold ? 'Q 暖包' : 'Shift 加速　Space 跳跃/攀爬'}　
          {!duel && 'C 蹲伏　Z 趴下　'}Esc 暂停
        </div>
      )}
      {!duel && <RescueHud data={data} />}
    </section>
  )
}

type Panel = '操作指南' | '行动设置' | '物资仓库'
function Dialog({
  title,
  close,
  sound,
  toggle,
  speed,
  changeSpeed,
  toggleAim,
  changeAim,
  children,
}: {
  title: Panel
  close: () => void
  sound: boolean
  toggle: () => void
  speed: number
  changeSpeed: (v: number) => void
  toggleAim: boolean
  changeAim: () => void
  children?: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <article>
        <button className="square close" aria-label="关闭" onClick={close}>
          <X />
        </button>
        <div className="kicker">
          <i /> NORTHERN-07
        </div>
        <h2>{title}</h2>
        {title === '物资仓库' ? (
          children
        ) : title === '操作指南' ? (
          <>
            {bindings.map(([key, name]) => (
              <div className="row" key={key}>
                {name}
                <kbd>{key}</kbd>
              </div>
            ))}
            <p>
              单人行动可用 5–0 切换重火力。M4 初始弹药包含弹匣内的子弹，可在菜单直接输入 1–9999
              发。打空自动换弹，耗尽后可切换其他装备。未锁定鼠标时，左键点击射击、拖动观察。
            </p>
          </>
        ) : (
          <>
            <label className="row">
              鼠标灵敏度
              <input
                type="range"
                min=".3"
                max="2"
                step=".1"
                value={speed}
                onChange={(e) => changeSpeed(+e.target.value)}
              />
              {speed.toFixed(1)}×
            </label>
            <div className="row">
              右键瞄准<button onClick={changeAim}>{toggleAim ? '点击切换' : '按住瞄准'}</button>
            </div>
            <div className="row">
              环境音与提示音<button onClick={toggle}>{sound ? '开启' : '关闭'}</button>
            </div>
            {children}
          </>
        )}
      </article>
    </dialog>
  )
}

export default function App() {
  const mount = useRef<HTMLDivElement>(null)
  const game = useRef<GameApi | null>(null)
  const [room, setRoom] = useState(() => new URLSearchParams(location.search).has('room'))
  function closeRoom() {
    setRoom(false)
    history.replaceState(null, '', location.pathname + location.hash)
  }
  const [ammo, setAmmo] = useStartingAmmo()
  const [mobile] = useState(touchDevice)
  const [left, setLeft] = useState(false)
  const [size, setSize] = useState(14)
  const [mode, setMode] = useState<Mode>('menu')
  const [hud, setHud] = useState<Hud>()
  const [panel, setPanel] = useState<Panel>()
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  const [sound, setSound] = useState(true)
  const [toggleAim, setToggleAim] = useState(false)
  const [speed, setSpeed] = useState(1)
  const toggle = () => setSound((v) => !v)
  const [operation, setOperation] = useState<Operation>(selectedOperation)
  const [stock, setStock] = useState({ ...emptyCargo, temporary: false })
  const [loadout, setLoadout] = useState<Cargo>(emptyCargo)
  const [draft, setDraft] = useState<Cargo>(emptyCargo)
  function choose(next: Operation) {
    setListing(false)
    setOperation(next)
    if (next !== operation) setLoadout(emptyCargo)
    history.replaceState(
      null,
      '',
      next !== 'survey' ? '#' + next : location.pathname + location.search,
    )
  }
  const rescue = operation === 'rescue'
  const storm = operation === 'storm'
  const cold = storm || rescue
  const extra = expanded(operation) || operation === 'ocean'
  const next = solo[solo.indexOf(operation) + 1] as Operation | undefined
  const [listing, setListing] = useState(false)
  const failed = mode === 'failed'
  const menu = mode === 'menu'
  const paused = mode === 'paused'
  useEffect(() => {
    if (!menu) return
    const select = () => {
      setOperation(selectedOperation())
      setLoadout(emptyCargo)
    }
    window.addEventListener('hashchange', select)
    return () => window.removeEventListener('hashchange', select)
  }, [menu])

  useEffect(() => {
    let cancelled = false
    async function start() {
      const { loadStation, createGame } = await import('./game/createGame')
      if (cancelled) return
      const assets = await loadStation()
      if (cancelled) return
      game.current = createGame(mount.current!, assets, {
        mode: setMode,
        hud: setHud,
        stock: setStock,
      })
      setReady(true)
    }
    start().catch((reason) => {
      if (!cancelled) {
        console.error(reason)
        setError(true)
      }
    })
    return () => {
      cancelled = true
      game.current?.dispose()
      game.current = null
    }
  }, [])
  useEffect(() => {
    game.current?.settings(speed, sound, toggleAim)
  }, [speed, sound, ready, toggleAim])

  return (
    <main className={mobile ? 'mobile' : ''}>
      {mobile && <div className="rotate">请横屏体验北境基地</div>}
      <div className="scene" ref={mount} />
      {room && ready && <Lobby game={game.current!} close={closeRoom} />}
      {mode === 'bag' ? (
        <BackpackPanel game={game.current!} data={hud!} />
      ) : mode === 'playing' ? (
        hud && (
          <>
            <Field data={hud} />
            {hud.duel && <MatchChat game={game.current!} duel={hud.duel} />}
            {mobile && !hud.duel?.chatting && (
              <Touch game={game.current!} data={hud} left={left} size={size} duel={!!hud.duel} />
            )}
          </>
        )
      ) : (
        <div
          inert={room && menu && ready}
          className={
            menu
              ? operation === 'ocean'
                ? 'cover ocean'
                : rescue || operation === 'coolant'
                  ? 'cover polar'
                  : storm || operation === 'wind'
                    ? 'cover storm'
                    : 'cover'
              : 'cover resume'
          }
        >
          <header>
            <div className="brand">
              <svg
                width="49"
                height="45"
                viewBox="0 0 52 45"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M26 0 52 44H38L26 24 18 37H27L31 44H5L26 10 44 40H45L26 7 4 44H0Z" />
              </svg>
              <div>
                地球危机<small>EARTH CRISIS</small>
              </div>
            </div>
            {menu && (
              <nav className="missions" aria-label="选择行动">
                {solo.slice(0, 3).map((op, i) => (
                  <button key={op} aria-pressed={op === operation} onClick={() => choose(op)}>
                    <span>0{i + 1}</span>
                    {chapters[op][0]}
                  </button>
                ))}
                <button
                  aria-pressed={extra}
                  aria-expanded={listing}
                  onClick={() => setListing(!listing)}
                >
                  {extra ? chapters[operation][0] : '扩展区'} ▾
                </button>
                {listing && (
                  <div className="exp-list">
                    {solo.slice(3).map((op, i) => (
                      <button key={op} onClick={() => choose(op)}>
                        <span>0{i + 4}</span>
                        {chapters[op][0]}
                      </button>
                    ))}
                  </div>
                )}
              </nav>
            )}
            <button
              className="square"
              onClick={toggle}
              aria-label={sound ? '关闭声音' : '开启声音'}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button className="square" onClick={() => setPanel('行动设置')} aria-label="行动设置">
              <Settings />
            </button>
          </header>
          <section className="briefing">
            <div className="kicker">
              <i /> {hud?.duel ? '信标争夺' : '行动 0' + (solo.indexOf(operation) + 1)}
              <b /> {operation === 'ocean' ? '北境海港' : '北境能源基地'}
            </div>
            {menu ? (
              <>
                <h1>{operation === 'survey' ? '最后撤离' : chapters[operation][0]}</h1>
                <div className="subtitle">{chapters[operation][1]}</div>
                <p>
                  {extra ? (
                    <>
                      {chapters[operation][2]}
                      <br />
                      {chapters[operation][3]}
                    </>
                  ) : storm ? (
                    <>
                      风暴切断了基地供电，机房只剩应急照明。
                      <br />
                      启动东西两台发电机，进站并网补满护盾后撤离。
                    </>
                  ) : rescue ? (
                    <>
                      极夜降临，救援无人机「风筝」被困机房。
                      <br />
                      搜寻备用电池，在保暖耗尽前带它撤离。
                    </>
                  ) : (
                    <>
                      侦察小队失联，北境能源基地信号中断。
                      <br />
                      独自进入设施，读取中继站数据并安全撤离。
                    </>
                  )}
                </p>
              </>
            ) : (
              <>
                <h1>
                  {hud?.duel ? '对战菜单' : paused ? '行动暂停' : failed ? '行动失败' : '撤离成功'}
                </h1>
                <p>
                  {hud!.duel ? (
                    '房间仍在计时，继续后同步最新状态'
                  ) : (
                    <>
                      {paused ? (
                        hud!.task.hint
                      ) : failed ? (
                        hud!.shield === 0 ? (
                          '护盾耗尽，行动中断'
                        ) : (
                          '保暖耗尽，行动中断'
                        )
                      ) : (
                        <>
                          <Check size={18} />{' '}
                          {extra
                            ? chapters[operation][0] + '已完成'
                            : storm
                              ? '北境基地供电已恢复'
                              : rescue
                                ? '风筝已安全回收'
                                : '中继站数据已回收'}
                        </>
                      )}
                      　 /　行动用时 {clock(hud!.elapsed)}
                      <br />
                      {operation === 'ocean' ? (
                        '北境海港'
                      ) : (
                        <>
                          解除威胁 {hud!.bots.filter((b) => b.synced).length} / {hud!.bots.length}
                        </>
                      )}
                      　·　护盾 {hud!.shield}%
                      {cold && (
                        <>
                          <br />
                          补给箱 {hud!.opened.filter(Boolean).length} / 2　·　
                          {failed && hud!.shield > 0
                            ? '按 Q 使用暖包可延长保暖时间'
                            : '剩余保暖 ' + Math.ceil(hud!.heat) + ' 秒'}
                        </>
                      )}
                      {mode === 'complete' && (
                        <>
                          <br />
                          已入库　电池 ×{hud!.battery}　暖包 ×{hud!.packs}
                          {stock.temporary ? '（仅本次会话）' : ''}
                        </>
                      )}
                    </>
                  )}
                </p>
              </>
            )}
            {error && <p role="alert">场景加载失败，请检查 WebGL 2 支持及本地资源。</p>}
            {menu && <AmmoSetting value={ammo} change={setAmmo} />}
            <div className="actions">
              <button
                className="primary"
                disabled={!ready && !error}
                onClick={() => {
                  if (error) return location.reload()
                  void game.current?.enter(operation, loadout, ammo)
                  setLoadout(emptyCargo)
                }}
              >
                {error
                  ? '重新加载'
                  : !ready
                    ? '载入场景'
                    : menu
                      ? '进入行动'
                      : paused
                        ? '继续行动'
                        : '再次行动'}
                <ChevronsRight />
              </button>
              {mode === 'complete' && next ? (
                <button
                  className="guide"
                  onClick={() => {
                    choose(next)
                    game.current?.menu()
                  }}
                >
                  下一行动 · {chapters[next][0]}
                </button>
              ) : (
                <button className="guide" onClick={() => setPanel('操作指南')}>
                  <Keyboard />
                  操作指南
                </button>
              )}
            </div>
            {menu && (
              <button
                className="stock"
                onClick={() => {
                  setDraft(loadout)
                  setPanel('物资仓库')
                }}
              >
                <Backpack size={17} />
                物资仓库
                <span>{loadout.battery || loadout.packs ? '已选' : '库存'}</span>
                <BatteryCharging size={18} />
                {loadout.battery || loadout.packs ? loadout.battery : stock.battery}
                <Flame size={16} />
                {loadout.battery || loadout.packs ? loadout.packs : stock.packs}
              </button>
            )}
            {menu && (
              <button className="lan" disabled={!ready} onClick={() => setRoom(true)}>
                <Signal size={16} />
                局域网对战
              </button>
            )}
            {!menu && (
              <button
                className="back"
                onClick={() => {
                  if (room) closeRoom()
                  game.current?.menu()
                }}
              >
                {hud?.duel
                  ? '退出房间并返回主菜单'
                  : paused
                    ? '结束本次行动并返回主菜单'
                    : '返回主菜单'}
              </button>
            )}
          </section>
          <footer>
            <span>
              <MapPin />
              NORTHERN-07
            </span>
            <b />
            <span>
              <Snowflake />
              {storm ? '−41°C' : rescue ? '−48°C' : '−32°C'}
            </span>
            <b />
            <span>
              <Wind />
              {storm ? '34' : '18'} M/S
            </span>
            <span className="signal">
              <Signal />
              单人行动
            </span>
          </footer>
          {panel && (
            <Dialog
              title={panel}
              close={() => setPanel(undefined)}
              {...{
                sound,
                toggle,
                speed,
                changeSpeed: setSpeed,
                toggleAim,
                changeAim: () => setToggleAim(!toggleAim),
              }}
            >
              {panel === '行动设置' && mobile && (
                <>
                  <div className="row">
                    触控布局<button onClick={() => setLeft(!left)}>{left ? '左手' : '右手'}</button>
                  </div>
                  <label className="row">
                    按键大小
                    <input
                      type="range"
                      min="13"
                      max="17"
                      value={size}
                      onChange={(e) => setSize(+e.target.value)}
                    />
                  </label>
                </>
              )}
              {panel === '物资仓库' && (
                <>
                  {(['battery', 'packs'] as const).map((item) => {
                    const label = item === 'battery' ? '电池' : '暖包'
                    return (
                      <div className="row supply" key={item}>
                        {item === 'battery' ? <BatteryCharging /> : <Flame />}
                        <span>
                          {label}
                          <small>库存 {stock[item]}</small>
                        </span>
                        {cold && (
                          <>
                            <button
                              aria-label={'减少' + label}
                              disabled={!draft[item]}
                              onClick={() => setDraft({ ...draft, [item]: draft[item] - 1 })}
                            >
                              −
                            </button>
                            <strong>{draft[item]}</strong>
                            <button
                              aria-label={'携带' + label}
                              disabled={
                                draft[item] >= Math.min(stock[item], capacity[operation][item])
                              }
                              onClick={() => setDraft({ ...draft, [item]: draft[item] + 1 })}
                            >
                              ＋
                            </button>
                          </>
                        )}
                      </div>
                    )
                  })}
                  <p>
                    {cold
                      ? '出发时扣除所选物资。成功撤离后，剩余物资存回仓库。失败、退出或刷新会失去随身物资。'
                      : '侦察行动无需携带物资。搜查蓝标补给箱，撤离后可在极夜或风暴行动中取用。'}
                  </p>
                  {stock.temporary && <p role="alert">浏览器存储不可用，物资仅在当前页面保留。</p>}
                  <button
                    className="confirm"
                    onClick={() => {
                      setLoadout(draft)
                      setPanel(undefined)
                    }}
                  >
                    {cold ? '确认携带' : '返回'}
                  </button>
                </>
              )}{' '}
            </Dialog>
          )}
        </div>
      )}
    </main>
  )
}
