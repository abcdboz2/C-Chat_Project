import { DurableObject } from 'cloudflare:workers'
import { randomBytes, createHash, timingSafeEqual, scryptSync } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { readChart } from './books.js'

const initialRooms = [
  ['lounge', 'The Hangout', 'A little bit of everything', 'cloud'],
  ['study', 'Study Buddies', 'Focus sessions and homework help', 'study'],
  ['music', 'Music Corner', 'Share your current favorite songs', 'music'],
  ['games', 'Game Night', 'Find someone to play with', 'game'],
  ['books', 'Book Club', 'Talk about your latest read', 'book'],
  ['art', 'Creative Corner', 'Sketches, stories and ideas', 'flower']
]
const topics = new Set([...initialRooms.map(room => room[3]), 'planet', 'fruit'])
const digest = value => createHash('sha256').update(value).digest('hex')
const derive = (password, salt) => scryptSync(password, salt, 32, { N: 16384, r: 8, p: 5 })
function clean(s, limit) {
  if (typeof s !== 'string') return ''
  const text = s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
  return text.length <= limit ? text : ''
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url)
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (request.method !== 'GET') return new Response(null, { status: 405 })
    if (pathname === '/api/chat') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return new Response(null, { status: 426 })
      if (request.headers.get('Origin') !== origin)
        return new Response(null, { status: 403 })
    } else if (pathname !== '/api/books') return new Response(null, { status: 404 })
    return env.HUB.getByName('c-chat-v1').fetch(request)
  }
}

// One small community per deployment. Room membership lives in server-side socket
// attachments and survives hibernation. Only metadata is broadcast to the lobby.
export class ChatHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, title TEXT UNIQUE COLLATE NOCASE, description TEXT, topic TEXT, owner TEXT, salt TEXT, verifier TEXT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room TEXT, author TEXT, nickname TEXT, avatar INTEGER, body TEXT, sent INTEGER)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS by_room ON messages(room,id)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, hits INTEGER, expires INTEGER)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS by_expiry ON limits(expires)')
    if (!this.rows('SELECT id FROM rooms LIMIT 1').length) {
      for (const room of initialRooms) this.sql.exec('INSERT INTO rooms VALUES (?,?,?,?,NULL,NULL,NULL)', ...room)
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  rows(query, ...params) {
    return this.sql.exec(query, ...params).toArray()
  }

  async fetch(req) {
    if (new URL(req.url).pathname === '/api/books') return readChart(this)
    const [client, socket] = Object.values(new WebSocketPair())
    const ip = req.headers.get('cf-connecting-ip') || 'local'
    // Store a short-lived, per-day fingerprint instead of a raw address.
    const key = digest(ip + ':' + Math.floor(Date.now() / 86400000))
    if (!this.allow('open:' + key, 90, 60000)) return new Response('Please wait', { status: 429 })
    this.ctx.acceptWebSocket(socket)
    socket.serializeAttachment({ key, room: null, author: null, window: 0, hits: 0 })
    return new Response(null, { status: 101, webSocket: client })
  }

  allow(key, limit, duration) {
    const now = Date.now()
    this.sql.exec('DELETE FROM limits WHERE expires <= ?', now)
    const [hit] = this.rows('SELECT hits FROM limits WHERE key=?', key)
    if (hit && hit.hits >= limit) return false
    this.sql.exec('INSERT INTO limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1', key, now + duration)
    return true
  }

  send(socket, data) {
    try { socket.send(JSON.stringify(data)) } catch { /* already disconnected */ }
  }

  broadcast(room, payload) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.deserializeAttachment()?.room === room) this.send(ws, payload)
    }
  }

  directory(target = null, excluding = null) {
    const sockets = this.ctx.getWebSockets().filter(s => s !== excluding && s.readyState === 1)
    const counts = new Map()
    for (const ws of sockets) {
      const member = ws.deserializeAttachment()
      if (!member?.room) continue
      if (!counts.has(member.room)) counts.set(member.room, new Set())
      counts.get(member.room).add(member.author)
    }
    const rooms = this.rows('SELECT id,title,description,topic,salt IS NOT NULL AS locked FROM rooms ORDER BY owner IS NOT NULL DESC, CASE WHEN owner IS NOT NULL THEN -rowid ELSE rowid END')
    for (const room of rooms) room.online = counts.get(room.id)?.size ?? 0
    for (const ws of target ? [target] : sockets) {
      if (ws.deserializeAttachment()?.author) this.send(ws, { type: 'rooms', rooms })
    }
  }

  join(ws, state, room) {
    state.room = room.id
    ws.serializeAttachment(state)
    const messages = this.rows('SELECT id,author,nickname,avatar,body,sent FROM messages WHERE room=? ORDER BY id DESC LIMIT 200', room.id).reverse()
    this.send(ws, { type: 'joined', id: room.id, owner: state.author === room.owner, messages })
    this.directory()
  }

  webSocketMessage(ws, raw) {
    const fail = message => this.send(ws, { type: 'error', message })
    if (typeof raw !== 'string' || raw.length > 6000) return ws.close(1009, 'Packet too large')
    const state = ws.deserializeAttachment()
    if (Date.now() - state.window > 10000) { state.window = Date.now(); state.hits = 0 }
    if (++state.hits > 35) return ws.close(1008, 'Too many requests')
    ws.serializeAttachment(state)
    let data
    try { data = JSON.parse(raw) } catch { return fail('Invalid request.') }
    if (!data || typeof data.type !== 'string') return fail('Invalid request.')
    if (data.type === 'hello') {
      if (state.author || typeof data.token !== 'string' || !/^[a-f0-9]{64}$/.test(data.token))
        return fail('Invalid profile.')
      state.author = digest(data.token)
      ws.serializeAttachment(state)
      this.send(ws, { type: 'ready', me: state.author })
      return this.directory(ws)
    }
    if (!state.author) return fail('Connect first.')
    switch (data.type) {
      case 'create': {
        if (!this.allow('create:' + state.key, 8, 600000)) return fail('Room creation limit reached. Try again in 10 minutes.')
        const title = clean(data.title, 40)
        const description = clean(data.description, 90)
        if (!title || !topics.has(data.topic) || typeof data.locked !== 'boolean') return fail('Choose an icon and a room name of 1–40 characters.')
        if (this.rows('SELECT id FROM rooms WHERE title=?', title).length) return fail('That name is taken. Try another one.')
        if (this.rows('SELECT COUNT(*) AS total FROM rooms')[0].total >= 250) return fail('The room directory is full.')
        let salt = null, verifier = null
        if (data.locked) {
          if (typeof data.password !== 'string' || data.password.trim().length < 10 || data.password.length > 128)
            return fail('Use a passphrase with 10–128 characters.')
          salt = randomBytes(16).toString('hex')
          verifier = derive(data.password, salt).toString('hex')
        }
        const id = crypto.randomUUID()
        this.sql.exec('INSERT INTO rooms VALUES (?,?,?,?,?,?,?)', id, title, description, data.topic, state.author, salt, verifier)
        return this.join(ws, state, { id, owner: state.author })
      }
      case 'join': {
        const [room] = this.rows('SELECT * FROM rooms WHERE id=?', clean(data.id, 64))
        if (!room) return fail('Room unavailable.')
        if (room.salt) {
          if (!this.allow('unlock:' + state.key, 10, 60000)) return fail('Too many attempts. Try again in a minute.')
          if (typeof data.password !== 'string' || data.password.length > 128 ||
              !timingSafeEqual(derive(data.password, room.salt), Buffer.from(room.verifier, 'hex')))
            return fail('Incorrect password. Try again.')
        }
        return this.join(ws, state, room)
      }
      case 'leave':
        if (!state.room) return
        state.room = null
        ws.serializeAttachment(state)
        return this.directory()
    }

    // Never accept a client-supplied room ID as authorization for a message.
    if (!state.room || data.id !== state.room) return fail('Join this room first.')
    if (data.type === 'post') {
      const body = clean(data.body, 1000)
      const nickname = clean(data.nickname, 22)
      const avatar = data.avatar
      if (!body || !nickname || !Number.isInteger(avatar) || avatar < 0 || avatar > 5)
        return fail('Choose a nickname and write 1–1,000 characters.')
      if (!this.allow('send:' + state.key, 35, 10000)) return fail('Please slow down for a moment.')
      const sent = Date.now()
      const [msg] = this.rows('INSERT INTO messages (room,author,nickname,avatar,body,sent) VALUES (?,?,?,?,?,?) RETURNING id,author,nickname,avatar,body,sent', state.room, state.author, nickname, avatar, body, sent)
      this.sql.exec('DELETE FROM messages WHERE room=? AND id <= (SELECT id FROM messages WHERE room=? ORDER BY id DESC LIMIT 1 OFFSET 200)', state.room, state.room)
      return this.broadcast(state.room, { type: 'message', id: state.room, msg })
    }
    const isOwner = this.rows('SELECT id FROM rooms WHERE id=? AND owner=?', state.room, state.author).length > 0
    if (data.type === 'remove' && Number.isSafeInteger(data.messageId)) {
      const [item] = this.rows('SELECT author FROM messages WHERE room=? AND id=?', state.room, data.messageId)
      if (!item || (!isOwner && item.author !== state.author)) return fail('You cannot delete this message.')
      this.sql.exec('DELETE FROM messages WHERE room=? AND id=?', state.room, data.messageId)
      return this.broadcast(state.room, { type: 'removed', id: state.room, messageId: data.messageId })
    }
    if (data.type === 'deleteRoom' && isOwner) {
      const id = state.room
      this.sql.exec('DELETE FROM messages WHERE room=?', id)
      this.sql.exec('DELETE FROM rooms WHERE id=?', id)
      for (const socket of this.ctx.getWebSockets()) {
        const member = socket.deserializeAttachment()
        if (member?.room !== id) continue
        member.room = null
        socket.serializeAttachment(member)
        this.send(socket, { type: 'deleted', id })
      }
      return this.directory()
    }
    fail('Action unavailable.')
  }

  webSocketClose(ws, code, reason) {
    if (ws.readyState < 2) ws.close(code === 1000 ? code : 1000, reason)
    if (ws.deserializeAttachment()?.room) this.directory(null, ws)
  }

  webSocketError(ws) {
    ws.close(1011, 'Connection interrupted')
    this.directory(null, ws)
  }
}
