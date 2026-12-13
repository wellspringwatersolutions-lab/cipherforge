import { createServer } from 'node:http'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { WebSocketServer, type WebSocket } from 'ws'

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
  host: string
  isPublic: boolean
  players: string[]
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
  response.json({ token: issue(key), user: publicUser(users[key]) })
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
  response.json({ token: issue(username), user: publicUser(record) })
})

app.post('/api/guest', (request, response) => {
  const name = String(request.body.name ?? 'Guest').trim().slice(0, 18) || 'Guest'
  const key = `guest-${randomBytes(4).toString('hex')}`
  users[key] = { name, salt: '', hash: '', wins: 0, losses: 0, guest: true }
  saveUsers(users)
  response.json({ token: issue(key), user: publicUser(users[key]) })
})

app.post('/api/layout', (request, response) => {
  const header = String(request.header('authorization') ?? '')
  const token = header.replace('Bearer ', '')
  const key = sessions.get(token)
  const record = key ? users[key] : undefined
  if (!record) {
    response.status(401).json({ error: 'Sign in first.' })
    return
  }
  record.layout = request.body.placements
  saveUsers(users)
  response.json({ ok: true })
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
    matches: [...rooms.values()].filter((room) => room.isPublic && room.players.length < 2).map((room) => ({
      id: room.id,
      code: room.code,
      host: users[room.host]?.name ?? room.host,
      players: room.players.length,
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

const server = createServer(app)
const sockets = new WebSocketServer({ server, path: '/ws' })

sockets.on('connection', (socket) => {
  const client: Client = { socket, name: '' }
  socket.on('message', (raw) => {
    const message = JSON.parse(String(raw)) as { type: string; token?: string; text?: string; isPublic?: boolean; id?: string; code?: string }
    if (message.type === 'hello') {
      const key = message.token ? sessions.get(message.token) : undefined
      if (!key || !users[key]) return
      client.name = key
      clients.add(client)
      broadcastLobby()
      return
    }
    if (!client.name) return
    if (message.type === 'chat' && message.text?.trim()) {
      chat.push({ name: users[client.name]?.name ?? client.name, text: message.text.trim().slice(0, 180) })
      broadcastLobby()
      return
    }
    if (message.type === 'create') {
      const id = randomBytes(4).toString('hex')
      const code = id.slice(0, 4).toUpperCase()
      const room: Room = { id, code, host: client.name, isPublic: message.isPublic !== false, players: [client.name] }
      rooms.set(id, room)
      socket.send(JSON.stringify({ type: 'joined', roomId: id, code }))
      broadcastLobby()
      return
    }
    if (message.type === 'join') {
      const room = [...rooms.values()].find((entry) => entry.id === message.id || entry.code.toLowerCase() === String(message.code ?? '').toLowerCase())
      if (!room || room.players.length >= 2 || room.players.includes(client.name)) {
        socket.send(JSON.stringify({ type: 'error', error: 'That match is not open.' }))
        return
      }
      room.players.push(client.name)
      socket.send(JSON.stringify({ type: 'joined', roomId: room.id, code: room.code }))
      broadcastLobby()
    }
  })
  socket.on('close', () => {
    clients.delete(client)
    broadcastLobby()
  })
})

const port = Number(process.env.PORT) || 8787
server.listen(port, '0.0.0.0', () => {
  console.log(`Cipherforge listening on ${port}`)
})
