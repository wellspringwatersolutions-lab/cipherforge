import { useState } from 'react'
import type { SessionUser } from './LoginScreen'

export type LobbyMatch = { id: string; code: string; host: string; players: number; status: string; isPublic: boolean }
export type ChatLine = { name: string; text: string }

export function LobbyScreen({
  user,
  players,
  matches,
  chat,
  joinError,
  offline = false,
  onGuide,
  onQuick,
  onSolo,
  onHotseat,
  onCreate,
  onJoin,
  onJoinId,
  onChat,
}: {
  user: SessionUser
  players: string[]
  matches: LobbyMatch[]
  chat: ChatLine[]
  joinError: string
  offline?: boolean
  onGuide: () => void
  onQuick: () => void
  onSolo: () => void
  onHotseat: () => void
  onCreate: () => void
  onJoin: (code: string) => void
  onJoinId: (id: string) => void
  onChat: (text: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [code, setCode] = useState('')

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
          <button type="button" data-testid="open-guide" onClick={onGuide}>Guide</button>
        </div>
      </header>
      <div className="lobby-grid">
        <section className="plate">
          <h2>Play</h2>
          <button type="button" className="primary" data-testid="quick-play" onClick={onQuick}>Quick Play vs AI</button>
          <button type="button" data-testid="play-ai" onClick={onSolo}>Custom Setup vs AI</button>
          {!offline && <button type="button" data-testid="create-match" onClick={onCreate}>Create Online Match</button>}
          <button type="button" data-testid="play-hotseat" onClick={onHotseat}>Local 2-Player</button>
          {!offline && (
            <div className="row-buttons">
              <input data-testid="room-code-input" placeholder="Room code" value={code} onChange={(event) => setCode(event.target.value)} />
              <button type="button" data-testid="join-code" onClick={() => onJoin(code)}>Join Match</button>
            </div>
          )}
          {joinError && <p className="note warn" data-testid="join-error">{joinError}</p>}
        </section>
        <section className="plate">
          <h2>Open Matches</h2>
          <ul data-testid="match-list">
            {matches.map((match) => (
              <li key={match.id}>
                <span>{match.host} · {match.players}/2 · {match.code}</span>
                <button type="button" data-testid="join-match" onClick={() => onJoinId(match.id)}>Join</button>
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
          <form
            className="row-buttons"
            onSubmit={(event) => {
              event.preventDefault()
              if (!draft.trim()) return
              onChat(draft.trim())
              setDraft('')
            }}
          >
            <input data-testid="chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Say something" />
            <button type="submit">Send</button>
          </form>
        </section>
      </div>
    </div>
  )
}
