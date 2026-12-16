import { MessageSquare, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { chatLimit, chatText, type Channel } from './game/arena'
import type { GameApi, Hud } from './game/createGame'

const labels = { all: '全场', team: '队伍' }

export function MatchChat({ game, duel }: { game: GameApi; duel: NonNullable<Hud['duel']> }) {
  const [channel, setChannel] = useState<Channel>('all')
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const { messages, chatting, online, limited, hasTeammate } = duel
  const visible = chatting
    ? messages
    : messages.slice(-3).filter((m) => performance.now() - m.received < 8000)
  const canSend = online && !limited && (channel === 'all' || hasTeammate) && !!chatText(draft)
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages, chatting])
  useLayoutEffect(() => {
    if (!chatting) setDraft('')
  }, [chatting])

  return (
    <section
      className={chatting ? 'match-chat writing' : 'match-chat'}
      aria-label="对局聊天"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {chatting ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (canSend) game.sendChat(channel, draft)
          }}
        >
          <div className="channels">
            {(['all', 'team'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={channel === key}
                disabled={key === 'team' && !hasTeammate}
                title={key === 'team' && !hasTeammate ? '暂无在线队友' : undefined}
                onClick={() => {
                  setChannel(key)
                  input.current?.focus()
                }}
              >
                {labels[key]}
              </button>
            ))}
            <button type="button" aria-label="关闭聊天" onClick={() => game.chat(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="composer">
            <input
              ref={input}
              autoFocus
              aria-label="对局消息"
              autoComplete="off"
              enterKeyHint="send"
              maxLength={chatLimit}
              placeholder={channel === 'team' ? '仅队友可见' : '所有玩家可见'}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
              }}
            />
            <button disabled={!canSend}>发送</button>
          </div>
        </form>
      ) : (
        <button className="chat-open" onClick={() => game.chat(true)} aria-label="打开聊天">
          <MessageSquare size={16} /> 消息 <kbd>Enter</kbd>
        </button>
      )}
      {limited && <p role="status">发送过快，消息未发出</p>}
      <div ref={log} role="log" aria-label="本局消息">
        {visible.map((m, i) => (
          <p key={m.received + '-' + i}>
            <b className={'side' + m.team}>[{labels[m.channel]}] <bdi>{m.name}</bdi></b>　{m.text}
          </p>
        ))}
      </div>
    </section>
  )
}
