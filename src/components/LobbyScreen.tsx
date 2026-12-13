import { useEffect, useState } from 'react'
import type { SessionUser } from './LoginScreen'

export type LobbyMatch = { id: string; code: string; host: string; players: number; status: string; isPublic: boolean }
export type ChatLine = { name: string; text: string }

export function LobbyScreen({
  user,
  onGuide,
  onSolo,
  onHotseat,
  onEnterRoom,
}: {
  user: SessionUser
  onGuide: () => void
  onSolo: () => void
  onHotseat: () => void
  onEnterRoom: (roomId: string, code: string) => void
}) {
  const [players, setPlayers] = useState<string[]>([])
  const [matches, setMatches] = useState<LobbyMatch[]>([])
  const [chat, setChat] = useState<ChatLine[]>([])
  const [draft, setDraft] = useState('')
  const [code, setCode] = useState('')
  const [socket, setSocket] = useState<WebSocket | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('cipherforge-token')
    const next = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
    next.addEventListener('open', () => next.send(JSON.stringify({ type: 'hello', token })))
    next.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as {
        type: string
        players?: string[]
        matches?: LobbyMatch[]
        chat?: ChatLine[]
        roomId?: string
        code?: string
      }
      if (message.type === 'lobby') {
        setPlayers(message.players ?? [])
        setMatches(message.matches ?? [])
        setChat(message.chat ?? [])
      }
      if (message.type === 'joined' && message.roomId) onEnterRoom(message.roomId, message.code ?? '')
    })
    setSocket(next)
    return () => next.close()
  }, [onEnterRoom])

  function send(payload: object) {
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload))
  }

  return (
    <div className="lobby" data-testid="lobby">
      <header className="topbar">
        <div>
          <p className="eyebrow">Cipherforge</p>
          <strong>{user.name}</strong>
          <p className="fine" data-testid="record">
            {user.wins} wins · {user.losses} losses
          </p>
        </div>
        <div className="top-actions">
          <button type="button" data-testid="open-guide" onClick={onGuide}>? Guide</button>
        </div>
      </header>
      <div className="lobby-grid">
        <section className="plate">
          <h2>Play</h2>
          <button type="button" className="primary" data-testid="play-ai" onClick={onSolo}>Play vs AI</button>
          <button type="button" data-testid="play-hotseat" onClick={onHotseat}>Local 2-Player</button>
          <button type="button" data-testid="create-match" onClick={() => send({ type: 'create', isPublic: true })}>Create Match</button>
          <div className="row-buttons">
            <input data-testid="room-code-input" placeholder="Room code" value={code} onChange={(event) => setCode(event.target.value)} />
            <button type="button" onClick={() => send({ type: 'join', code })}>Join</button>
          </div>
        </section>
        <section className="plate">
          <h2>Open Matches</h2>
          <ul data-testid="match-list">
            {matches.map((match) => (
              <li key={match.id}>
                <span>{match.host} · {match.players}/2 · {match.code}</span>
                <button type="button" data-testid="join-match" onClick={() => send({ type: 'join', id: match.id })}>Join</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="plate">
          <h2>Online Players</h2>
          <ul data-testid="online-players">
            {players.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </section>
        <section className="plate lobby-chat">
          <h2>Lobby Chat</h2>
          <div data-testid="lobby-chat">
            {chat.map((line, index) => (
              <p key={`${line.name}-${index}`}>
                <b>{line.name}:</b> {line.text}
              </p>
            ))}
          </div>
          <div className="row-buttons">
            <input data-testid="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Say something" />
            <button
              type="button"
              onClick={() => {
                send({ type: 'chat', text: draft })
                setDraft('')
              }}
            >
              Send
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
