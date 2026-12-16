import { AmmoSetting } from './AmmoSetting'
import { useEffect, useState } from 'react'
import { RoomLink } from './game/link'
import { canStart, needsBot, protocol, teamChange } from './game/arena'
import type { GameApi } from './game/createGame'
import './room.css'

type Info = { code?: string; qr?: string; url?: string; protocol: number }
const names = ['蓝队', '红队']
export function Lobby({ game, close }: { game: GameApi; close: () => void }) {
  const [room] = useState(() => new RoomLink())
  const [, update] = useState(0)
  const [info, setInfo] = useState<Info>()
  const [name, setName] = useState('')
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room') ?? '')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/room.json', { signal: controller.signal, cache: 'no-store' })
      .then((r) => r.json())
      .then((data: Info) => {
        setInfo(data)
        if (data.code) setCode((prev) => prev || data.code!)
      })
      .catch(() => {
        if (!controller.signal.aborted) setInfo({ protocol: 0 })
      })
    let playing = false
    room.changed = () => {
      const next = room.state?.phase === 'play'
      if (next !== playing) {
        playing = next
        if (next) game.join(room)
        else game.menu()
      }
      if (!playing || !room.online) update((n) => n + 1)
    }
    return () => {
      controller.abort()
      room.leave()
    }
  }, [game, room])
  const s = room.state,
    me = room.me,
    owner = s?.owner === room.id
  if (s?.phase === 'play') return null
  const hostTeam = s?.players.find((p) => p.id === s.owner)?.team ?? 0
  return (
    <div className="room-shade">
      <section className="room" aria-label="信标争夺">
        <div className="room-head">
          <span className="kicker">
            <i /> NORTHERN-07　/　LAN
          </span>
          <button onClick={close}>{s ? '退出房间' : '返回单人'}</button>
        </div>
        <div className="room-body">
          <div>
            <h2>{s?.phase === 'end' ? names[s.winner] + '获胜' : '信标争夺'}</h2>
            <p>
              {s?.phase === 'end'
                ? '蓝队 ' + s.score[0] + '　/　红队 ' + s.score[1] + '　·　' + s.reason
                : '2–4 人　·　5 分钟　·　独占中心每秒得 1 分，先到 100 分获胜'}
            </p>
            {!info ? (
              <p>正在读取房间…</p>
            ) : info.protocol !== protocol ? (
              <p>
                {info.protocol ? (
                  '房间版本不匹配，请刷新页面。'
                ) : (
                  <>
                    请在房主电脑的项目目录运行 <code>npm run lan</code>
                    ，然后打开终端显示的本机地址。其他设备连入同一网络后扫码加入。
                  </>
                )}
              </p>
            ) : !s ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  room.join(name.trim(), code)
                }}
              >
                <label>
                  昵称
                  <input
                    placeholder="输入昵称"
                    required
                    maxLength={12}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  房间码
                  <input
                    inputMode="numeric"
                    placeholder="六位数字"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
                <button
                  className="accept"
                  disabled={!name.trim() || !/^\d{6}$/.test(code) || room.status === '正在连接…'}
                >
                  加入房间
                </button>
              </form>
            ) : (
              <>
                <div className="room-code">
                  房间码　{code}　　 {s.players.filter((p) => !p.bot).length} / 4
                </div>
                {s.phase === 'lobby' && (
                  <>
                    <AmmoSetting
                      value={s.ammo}
                      change={owner ? (amount) => room.send({ type: 'ammo', amount }) : undefined}
                    />
                    <p className="team-hint">
                      {owner ? '选择与房主的关系' : '选择与房主同队或敌对'} · 每队最多 2 人，换队后全员重新准备
                      {needsBot(s) && <strong>两人同队，开局将由电脑「信标守卫」担任对手</strong>}
                    </p>
                  </>
                )}
                {s.players.map((p) => (
                  <div key={p.id} className="member">
                    <b className={'side' + p.team}>{names[p.team]}</b>
                    <strong>
                      {p.name}
                      {p.id === room.id ? '（我）' : ''}
                      {p.bot ? '（电脑）' : ''}
                    </strong>
                    {s.phase === 'lobby' && p.id !== s.owner && (owner || me === p) && (
                      <div className="team-select" role="group" aria-label={p.name + '与房主的关系'}>
                        {([hostTeam, hostTeam === 0 ? 1 : 0] as const).map((team) => {
                          const change = teamChange(s, room.id, p, team)
                          return (
                            <button
                              key={team}
                              className={'side' + team}
                              aria-pressed={p.team === team}
                              disabled={!change}
                              title={change?.swap ? '与' + change.swap.name + '交换队伍' : undefined}
                              onClick={() => room.send({ type: 'team', id: p.id, team })}
                            >
                              {team === hostTeam ? '同队' : '敌对'}
                            </button>
                          )
                        })}
                      </div>
                    )}
                    <span>
                      {p.id === s.owner ? '房主　' : ''}
                      {!p.connected
                        ? '离线'
                        : s.phase === 'end'
                          ? '已结束'
                          : p.ready
                            ? '已准备'
                            : '待准备'}
                    </span>
                  </div>
                ))}
                <div className="room-choices">
                  {s.phase === 'end' ? (
                    owner ? (
                      <button className="accept" onClick={() => room.send({ type: 'again' })}>
                        再来一局
                      </button>
                    ) : (
                      <p>等待房主返回大厅</p>
                    )
                  ) : (
                    <>
                      <button
                        className={owner ? '' : 'accept'}
                        onClick={() => room.send({ type: 'ready' })}
                      >
                        {me?.ready ? '取消准备' : '准备'}
                      </button>
                      {owner && (
                        <button
                          className="accept"
                          disabled={!canStart(s)}
                          onClick={() => room.send({ type: 'start' })}
                        >
                          开始对战
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
            {room.status && <p role="status">{room.status}</p>}
          </div>
          {info?.qr && (
            <div className="qr">
              <img src={info.qr} alt="加入房间二维码" />
              同网扫码加入<small>{info.url?.split('/?')[0]}</small>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
