import { idle, protocol, type Action, type ChatMessage, type Snapshot } from './arena'

export class RoomLink {
  state?: Snapshot
  id = ''
  ping = 0
  status = ''
  online = false
  messages: (ChatMessage & { received: number })[] = []
  limitedUntil = 0
  changed = () => {}
  private socket?: WebSocket
  private sequence = 0
  private deadline = 0
  private retry?: number
  private heartbeat?: number
  private token = ''
  private key = ''
  get me() {
    return this.state?.players.find((p) => p.id === this.id)
  }
  send(data: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(data))
  }
  input(a: Partial<Action>) {
    if (this.online) this.send({ ...idle, ...a, type: 'input', seq: ++this.sequence })
  }
  join(name: string, code: string) {
    if (this.socket && this.socket.readyState < WebSocket.CLOSING) return
    this.key = 'north-room-' + code
    try {
      this.token = sessionStorage.getItem(this.key) ?? ''
    } catch {
      /* ephemeral session */
    }
    this.status = '正在连接…'
    this.changed()
    const connect = () => {
      const ws = (this.socket = new WebSocket('ws://' + location.host + '/play'))
      ws.onopen = () => this.send({ type: 'join', protocol, name, code, token: this.token })
      let last = performance.now()
      ws.onmessage = (e) => {
        if (this.socket !== ws) return
        last = performance.now()
        const data = JSON.parse(e.data)
        if (data.type === 'hello') {
          this.id = data.id
          this.token = data.token
          try {
            sessionStorage.setItem(this.key, this.token)
          } catch {
            /* ephemeral session */
          }
          this.heartbeat = window.setInterval(() => {
            if (performance.now() - last > 5500) ws.close()
            else this.send({ type: 'ping', at: performance.now() })
          }, 1500)
        } else if (data.type === 'pong') this.ping = Math.round(performance.now() - data.at)
        else if (data.type === 'chat') {
          this.messages = [...this.messages.slice(-29), { ...data, received: performance.now() }]
        } else if (data.type === 'chatLimit') this.limitedUntil = performance.now() + 2500
        else if (data.type === 'state') {
          if (this.state?.round !== data.round || data.phase !== 'play') {
            this.messages = []
            this.limitedUntil = 0
          }
          this.state = data
          this.sequence = Math.max(this.sequence, this.me?.seq ?? 0)
          this.deadline = 0
          this.status = ''
          this.online = true
          this.changed()
        }
      }
      ws.onclose = (e) => {
        if (this.socket !== ws) return
        clearInterval(this.heartbeat)
        this.online = false
        if (!this.deadline) this.deadline = Date.now() + 15000
        if (this.id && e.code !== 4001 && Date.now() < this.deadline) {
          this.status = '连接中断，正在重连…'
          this.retry = window.setTimeout(connect, 650)
        } else {
          this.status =
            e.reason || (this.id ? '重连超时，请重新加入' : '无法连接，请确认房主已启动服务')
          this.state = undefined
          this.id = ''
          this.clearToken()
        }
        this.changed()
      }
    }
    connect()
  }
  private clearToken() {
    this.token = ''
    try {
      sessionStorage.removeItem(this.key)
    } catch {
      /* ephemeral session */
    }
  }
  leave() {
    clearTimeout(this.retry)
    clearInterval(this.heartbeat)
    this.send({ type: 'leave' })
    this.socket?.close()
    this.socket = undefined
    this.online = false
    if (this.id) this.clearToken()
  }
}
