import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import { networkInterfaces } from 'node:os'
import { randomInt, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'
import QRCode from 'qrcode'
import { Arena, chatText, protocol, type ChatMessage } from '../src/game/arena'

const types: Record<string, string> = {
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
}
export async function host(port = 4178, address = '127.0.0.1') {
  const root = resolve('dist')
  const code = String(randomInt(100000, 1000000))
  let game = new Arena()
  const peers = new Map<string, {
    token: string
    socket: WebSocket
    expiry?: NodeJS.Timeout
    recent: number[]
  }>()
  const paths = Object.values(networkInterfaces())
    .flat()
    .filter((n) => n?.family === 'IPv4' && !n.internal)
    .map((n) => n!.address)
  const lan = paths.find((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip))
  const ip = address === '0.0.0.0' ? lan || paths[0] || '127.0.0.1' : address
  let url = '',
    qr = ''
  const server = createServer(async (req, res) => {
    try {
      const parsed = new URL(req.url ?? '/', 'http://localhost')
      if (parsed.pathname === '/room.json') {
        const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
          req.socket.remoteAddress ?? '',
        )
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify(local ? { protocol, url, qr, code } : { protocol }))
        return
      }
      const file = resolve(
        root,
        '.' + (parsed.pathname === '/' ? '/index.html' : decodeURIComponent(parsed.pathname)),
      )
      if (!file.startsWith(root + sep) || !types[extname(file)]) throw Error()
      const bytes = await readFile(file)
      res.writeHead(200, { 'Content-Type': types[extname(file)] })
      res.end(bytes)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  const hub = new WebSocketServer({ server, path: '/play', maxPayload: 4096 })
  function send(ws: WebSocket, data: unknown) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 256000)
      ws.send(JSON.stringify(data))
  }
  function broadcast() {
    for (const { socket } of peers.values()) send(socket, game.state)
  }
  function leave(id: string) {
    const owner = id === game.state.owner
    clearTimeout(peers.get(id)?.expiry)
    peers.delete(id)
    game.drop(id)
    if (owner) {
      for (const peer of peers.values()) {
        clearTimeout(peer.expiry)
        peer.socket.close(4001, '房主已退出')
      }
      peers.clear()
      game = new Arena()
    } else broadcast()
  }
  hub.on('connection', (ws, req) => {
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
      ws.close(4001, '地址不匹配')
      return
    }
    let id = ''
    let lastPong = performance.now()
    ws.on('pong', () => {
      lastPong = performance.now()
    })
    const heartbeat = setInterval(() => {
      if (performance.now() - lastPong > 8000) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) ws.ping()
    }, 3000)
    const timeout = setTimeout(() => {
      if (!id) ws.close(4001, '加入超时')
    }, 8000)
    ws.on('error', () => ws.terminate())
    ws.on('message', (raw) => {
      let m
      try {
        m = JSON.parse(raw.toString())
      } catch {
        return
      }
      if (!m || typeof m !== 'object') return
      const state = game.state
      if (!id) {
        if (m.type !== 'join' || m.protocol !== protocol) return ws.close(4001, '版本不匹配')
        if (m.code !== code) return ws.close(4001, '房间码不正确')
        const previous = [...peers.entries()].find(([, peer]) => peer.token === m.token)
        if (previous) {
          id = previous[0]
          const peer = previous[1]
          clearTimeout(peer.expiry)
          const old = peer.socket
          peer.socket = ws
          old.close(4001, '已在其他页面连接')
          state.players.find((p) => p.id === id)!.connected = true
        } else {
          const key = randomUUID()
          if (!game.add(key, String(m.name || '访客').slice(0, 12)))
            return ws.close(4001, state.phase === 'lobby' ? '房间已满' : '比赛已开始或重连超时')
          id = key
          peers.set(id, { socket: ws, token: randomUUID(), recent: [] })
        }
        clearTimeout(timeout)
        send(ws, { type: 'hello', id, token: peers.get(id)!.token })
        broadcast()
        return
      }
      const peer = peers.get(id)
      if (peer?.socket !== ws) return
      const player = state.players.find((p) => p.id === id)!
      if (m.type === 'chat') {
        const text = chatText(m.text)
        if (state.phase !== 'play' || !text || (m.channel !== 'all' && m.channel !== 'team')) return
        const now = performance.now()
        peer.recent = peer.recent.filter((at) => now - at < 2000)
        if (peer.recent.length >= 3) return send(ws, { type: 'chatLimit' })
        peer.recent.push(now)
        const message: ChatMessage = {
          type: 'chat', channel: m.channel, id, name: player.name, team: player.team, text,
        }
        for (const p of state.players) {
          if (message.channel === 'team' && p.team !== player.team) continue
          const recipient = peers.get(p.id)
          if (recipient) send(recipient.socket, message)
        }
        return
      }
      if (m.type === 'input' && state.phase === 'play') {
        game.accept(id, m)
        return
      }
      if (m.type === 'ping') {
        send(ws, { type: 'pong', at: m.at })
        return
      }
      if (m.type === 'leave') {
        leave(id)
        ws.close()
        return
      }
      if (!['ready', 'team', 'start', 'again', 'ammo'].includes(m.type)) return
      if (m.type === 'ammo') game.setAmmo(id, m.amount)
      if (m.type === 'ready' && state.phase === 'lobby') player.ready = !player.ready
      if (m.type === 'team') game.setTeam(id, m.id, m.team)
      if (m.type === 'start' && id === state.owner) game.start()
      if (m.type === 'again' && id === state.owner && state.phase === 'end') game.reset()
      broadcast()
    })
    ws.on('close', () => {
      clearTimeout(timeout)
      clearInterval(heartbeat)
      const peer = peers.get(id)
      if (peer?.socket !== ws) return
      const p = game.state.players.find((p) => p.id === id)!
      p.connected = false
      p.ready = false
      peer.expiry = setTimeout(() => leave(id), 15000)
      broadcast()
    })
  })
  await new Promise<void>((done, reject) => {
    server.once('error', reject)
    server.listen(port, address, done)
  })
  let last = performance.now(),
    acc = 0
  const timer = setInterval(() => {
    const now = performance.now()
    acc += Math.min(250, now - last)
    last = now
    while (acc >= 1000 / 60) {
      acc -= 1000 / 60
      if (game.state.phase === 'play') {
        game.tick()
        if (game.state.ticks % 3 === 0 || String(game.state.phase) === 'end') broadcast()
      }
    }
  }, 8)
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error('服务没有端口')
  url = 'http://' + ip + ':' + addr.port + '/?room=' + code
  qr = await QRCode.toDataURL(url)
  return {
    url,
    code,
    port: addr.port,
    get game() {
      return game
    },
    close() {
      clearInterval(timer)
      for (const peer of peers.values()) clearTimeout(peer.expiry)
      peers.clear()
      for (const client of hub.clients) client.terminate()
      hub.close()
      server.close()
    },
  }
}
async function main() {
  const room = await host(Number(process.env.PORT || 4178), '0.0.0.0')
  console.log(
    '北境局域网对战　房间码 ' +
      room.code +
      '\n本机 http://127.0.0.1:' +
      room.port +
      '/?room=' +
      room.code +
      '\n同网设备 ' +
      room.url,
  )
  console.log(await QRCode.toString(room.url, { type: 'terminal', small: true }))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) void main()
