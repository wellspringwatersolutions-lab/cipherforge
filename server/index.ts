import { createServer } from 'node:http'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer, type WebSocket } from 'ws'
import { draftError } from '../src/game/catalog'
import { deployZone } from '../src/game/geometry'
import { createBattle, initialState, reducer } from '../src/game/reducer'
import type { Action, GameState, Placement, TeamId } from '../src/game/types'

type UserRecord = {
  name: string
  salt: string
  hash: string
  wins: number
  losses: number
  guest: boolean
  layout?: unknown
}

type Client = { socket: WebSocket; name: string }

type Room = {
  id: string
  code: string
  isPublic: boolean
  seats: { a: string | null; b: string | null }
  ready: { a: Placement[] | null; b: Placement[] | null }
  game: GameState | null
  scored: boolean
  chat: { name: string; text: string }[]
  note: string
}

const root = path.dirname(fileURLToPath(import.meta.url))
const dist = path.resolve(root, '../dist')
const dataDir = path.resolve(root, '../data')
const usersFile = path.join(dataDir, 'users.json')
mkdirSync(dataDir, { recursive: true })

function loadUsers(): Record<string, UserRecord> {
  if (!existsSync(usersFile)) return {}
  return JSON.parse(readFileSync(usersFile, 'utf8')) as Record<string, UserRecord>
}

function saveUsers(users: Record<string, UserRecord>) {
  writeFileSync(usersFile, JSON.stringify(users, null, 2))
}

const users = loadUsers()
const sessions = new Map<string, string>()
const clients = new Set<Client>()
const rooms = new Map<string, Room>()
const chat: { name: string; text: string }[] = []

function hashPassword(password: string, salt: Buffer) {
  return scryptSync(password, salt, 32).toString('hex')
}

function publicUser(record: UserRecord) {
  return { name: record.name, wins: record.wins, losses: record.losses, guest: record.guest }
}

function issue(name: string) {
  const token = randomBytes(18).toString('hex')
  sessions.set(token, name)
  return token
}

function userFrom(header: string | undefined) {
  const token = String(header ?? '').replace('Bearer ', '')
  const key = sessions.get(token)
  return key ? users[key] : undefined
}

const app = express()
app.use(express.json())

app.post('/api/register', (request, response) => {
  const username = String(request.body.username ?? '').trim()
  const password = String(request.body.password ?? '')
  if (username.length < 2 || password.length < 4) {
    response.status(400).json({ error: 'Use a name and a password of at least 4 characters.' })
    return
  }
  const key = username.toLowerCase()
  if (users[key] && !users[key].guest) {
    response.status(409).json({ error: 'That name is taken.' })
    return
  }
  const salt = randomBytes(16)
  users[key] = { name: username, salt: salt.toString('hex'), hash: hashPassword(password, salt), wins: 0, losses: 0, guest: false }
  saveUsers(users)
  response.json({ token: issue(key), user: publicUser(users[key]), layout: users[key].layout ?? null })
})

app.post('/api/login', (request, response) => {
  const username = String(request.body.username ?? '').trim().toLowerCase()
  const password = String(request.body.password ?? '')
  const record = users[username]
  if (!record || record.guest) {
    response.status(401).json({ error: 'Unknown player.' })
    return
  }
  const salt = Buffer.from(record.salt, 'hex')
  const actual = Buffer.from(hashPassword(password, salt), 'hex')
  const expected = Buffer.from(record.hash, 'hex')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    response.status(401).json({ error: 'Wrong password.' })
    return
  }
  response.json({ token: issue(username), user: publicUser(record), layout: record.layout ?? null })
})

app.post('/api/guest', (request, response) => {
  const name = String(request.body.name ?? 'Guest').trim().slice(0, 18) || 'Guest'
  const key = `guest-${randomBytes(4).toString('hex')}`
  users[key] = { name, salt: '', hash: '', wins: 0, losses: 0, guest: true }
  saveUsers(users)
  response.json({ token: issue(key), user: publicUser(users[key]), layout: null })
})

app.get('/api/me', (request, response) => {
  const record = userFrom(request.header('authorization'))
  if (!record) {
    response.status(401).json({ error: 'Sign in first.' })
    return
  }
  response.json({ user: publicUser(record), layout: record.layout ?? null })
})

app.post('/api/layout', (request, response) => {
  const record = userFrom(request.header('authorization'))
  if (!record) {
    response.status(401).json({ error: 'Sign in first.' })
    return
  }
  record.layout = request.body.placements
  saveUsers(users)
  response.json({ ok: true })
})

app.post('/api/result', (request, response) => {
  const record = userFrom(request.header('authorization'))
  if (!record) {
    response.status(401).json({ error: 'Sign in first.' })
    return
  }
  if (request.body.won) record.wins += 1
  else record.losses += 1
  saveUsers(users)
  response.json({ user: publicUser(record) })
})

app.get('/healthz', (_request, response) => {
  response.status(200).type('text/plain').send('ok')
})

app.use(express.static(dist))
app.use((request, response, next) => {
  if (request.method !== 'GET' || request.path.startsWith('/api') || request.path.startsWith('/ws')) {
    next()
    return
  }
  response.sendFile(path.join(dist, 'index.html'))
})

function lobbyPayload() {
  return {
    type: 'lobby',
    players: [...clients].map((client) => users[client.name]?.name ?? client.name),
    matches: [...rooms.values()]
      .filter((room) => room.isPublic && room.seats.a && !room.seats.b && !room.game)
      .map((room) => ({
        id: room.id,
        code: room.code,
        host: users[room.seats.a ?? '']?.name ?? room.seats.a,
        players: 1,
        status: 'open',
        isPublic: room.isPublic,
      })),
    chat: chat.slice(-40),
  }
}

function broadcastLobby() {
  const payload = JSON.stringify(lobbyPayload())
  for (const client of clients) {
    if (client.socket.readyState === 1) client.socket.send(payload)
  }
}

function seatOf(room: Room, name: string): TeamId | null {
  if (room.seats.a === name) return 'a'
  if (room.seats.b === name) return 'b'
  return null
}

function roomOf(name: string): Room | undefined {
  return [...rooms.values()].find((room) => room.seats.a === name || room.seats.b === name)
}

function scoreRoom(room: Room) {
  if (room.scored || !room.game || room.game.phase !== 'over' || !room.game.winner || room.game.winner === 'draw') return
  room.scored = true
  const winner = room.seats[room.game.winner]
  const loser = room.seats[room.game.winner === 'a' ? 'b' : 'a']
  if (winner && users[winner]) users[winner].wins += 1
  if (loser && users[loser]) users[loser].losses += 1
  saveUsers(users)
}

function pushRoom(room: Room) {
  for (const seat of ['a', 'b'] as const) {
    const name = room.seats[seat]
    if (!name) continue
    const client = [...clients].find((entry) => entry.name === name && entry.socket.readyState === 1)
    if (!client) continue
    const foe = seat === 'a' ? room.seats.b : room.seats.a
    const record = users[name]
    client.socket.send(JSON.stringify({
      type: 'room',
      id: room.id,
      code: room.code,
      status: room.game ? (room.game.phase === 'over' ? 'over' : 'battle') : room.seats.a && room.seats.b ? 'setup' : 'waiting',
      seat,
      you: record?.name ?? name,
      opponent: foe ? (users[foe]?.name ?? foe) : null,
      game: room.game,
      chat: room.chat.slice(-12),
      note: room.note,
      record: record ? publicUser(record) : null,
    }))
  }
}

function legalSquad(seat: TeamId, list: Placement[]): string {
  if (!Array.isArray(list) || list.length === 0) return 'Place at least one unit.'
  if (list.some((placement) => !deployZone(seat, placement.x, placement.y))) return 'Stay inside your starting rows.'
  return draftError(list) ?? ''
}

function finishSeat(room: Room, seat: TeamId) {
  room.seats[seat] = null
  room.ready[seat] = null
  if (room.game && room.game.phase !== 'over') {
    room.game = { ...room.game, phase: 'over', winner: seat === 'a' ? 'b' : 'a', aiQueue: [] }
    scoreRoom(room)
  }
  if (!room.seats.a && !room.seats.b) rooms.delete(room.id)
  else pushRoom(room)
}

const allowed = new Set(['MOVE', 'ACT', 'FACE', 'END_TURN', 'DEEPEN', 'HOLD', 'SKIP', 'REWIND'])

const server = createServer(app)
const sockets = new WebSocketServer({ server, path: '/ws' })

sockets.on('connection', (socket) => {
  const client: Client = { socket, name: '' }
  socket.on('message', (raw) => {
    let message: { type?: string; token?: string; text?: string; isPublic?: boolean; id?: string; code?: string; placements?: Placement[]; action?: Action }
    try {
      message = JSON.parse(String(raw)) as typeof message
    } catch {
      return
    }
    if (message.type === 'hello') {
      const key = message.token ? sessions.get(message.token) : undefined
      if (!key || !users[key]) return
      client.name = key
      clients.add(client)
      const existing = roomOf(key)
      if (existing) pushRoom(existing)
      broadcastLobby()
      return
    }
    if (!client.name) return
    if (message.type === 'chat' && message.text?.trim()) {
      const room = roomOf(client.name)
      const line = { name: users[client.name]?.name ?? client.name, text: message.text.trim().slice(0, 180) }
      if (room) {
        room.chat.push(line)
        pushRoom(room)
      } else {
        chat.push(line)
        broadcastLobby()
      }
      return
    }
    if (message.type === 'create') {
      if (roomOf(client.name)) return
      const id = randomBytes(4).toString('hex')
      const room: Room = {
        id,
        code: id.slice(0, 4).toUpperCase(),
        isPublic: message.isPublic !== false,
        seats: { a: client.name, b: null },
        ready: { a: null, b: null },
        game: null,
        scored: false,
        chat: [],
        note: '',
      }
      rooms.set(id, room)
      pushRoom(room)
      broadcastLobby()
      return
    }
    if (message.type === 'join') {
      const room = [...rooms.values()].find((entry) => entry.id === message.id || entry.code.toLowerCase() === String(message.code ?? '').trim().toLowerCase())
      if (!room || room.game || !room.seats.a || room.seats.b || room.seats.a === client.name) {
        socket.send(JSON.stringify({ type: 'error', error: 'That room code is not open.' }))
        return
      }
      room.seats.b = client.name
      room.note = ''
      pushRoom(room)
      broadcastLobby()
      return
    }
    if (message.type === 'ready') {
      const room = roomOf(client.name)
      const seat = room ? seatOf(room, client.name) : null
      if (!room || !seat || room.game) return
      const problem = legalSquad(seat, message.placements ?? [])
      if (problem) {
        room.note = problem
        pushRoom(room)
        return
      }
      room.ready[seat] = message.placements ?? []
      room.note = ''
      if (room.ready.a && room.ready.b) {
        room.game = createBattle(
          { ...initialState(), mode: 'online', difficulty: 'tactical', screen: 'battle' },
          room.ready.a,
          room.ready.b,
          (Date.now() >>> 0) || 1,
        )
      }
      pushRoom(room)
      return
    }
    if (message.type === 'action') {
      const room = roomOf(client.name)
      const seat = room ? seatOf(room, client.name) : null
      if (!room || !seat || !room.game || !message.action || !allowed.has(message.action.type)) return
      const active = room.game.units.find((unit) => unit.id === room.game?.activeId && unit.hp > 0)
      if (!active || active.team !== seat || room.game.phase === 'over' || room.game.phase === 'handoff') return
      room.game = reducer(room.game, message.action)
      scoreRoom(room)
      pushRoom(room)
      return
    }
    if (message.type === 'leave') {
      const room = roomOf(client.name)
      const seat = room ? seatOf(room, client.name) : null
      if (room && seat) finishSeat(room, seat)
      socket.send(JSON.stringify({ type: 'left' }))
      broadcastLobby()
    }
  })
  socket.on('close', () => {
    clients.delete(client)
    const stillHere = [...clients].some((entry) => entry.name === client.name && entry.socket.readyState === 1)
    if (client.name && !stillHere) {
      const room = roomOf(client.name)
      const seat = room ? seatOf(room, client.name) : null
      if (room && seat) finishSeat(room, seat)
    }
    broadcastLobby()
  })
})

const port = Number(process.env.PORT) || 8787
server.listen(port, '0.0.0.0', () => {
  console.log(`Cipherforge listening on ${port}`)
})
