import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { BattleScreen } from './components/BattleScreen'
import { GuidePage } from './components/GuidePage'
import { LobbyScreen } from './components/LobbyScreen'
import type { ChatLine, LobbyMatch } from './components/LobbyScreen'
import { LoginScreen } from './components/LoginScreen'
import type { SessionUser } from './components/LoginScreen'
import { OnlineRoom } from './components/OnlineRoom'
import { SetupScreen } from './components/SetupScreen'
import { initialState, reducer } from './game/reducer'
import type { Action, GameState, Placement, TeamId } from './game/types'

const offline = import.meta.env.VITE_OFFLINE === '1'

type Route = 'login' | 'lobby' | 'guide' | 'local' | 'room'

type RoomView = {
  id: string
  code: string
  status: 'waiting' | 'setup' | 'battle' | 'over'
  seat: TeamId
  you: string
  opponent: string | null
  game: GameState | null
  chat: ChatLine[]
  note: string
  record: { wins: number; losses: number } | null
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const [route, setRoute] = useState<Route>(offline ? 'lobby' : 'login')
  const [user, setUser] = useState<SessionUser | null>(offline ? { name: 'You', wins: 0, losses: 0, guest: true } : null)
  const [returnTo, setReturnTo] = useState<Route>('lobby')
  const [room, setRoom] = useState<RoomView | null>(null)
  const [players, setPlayers] = useState<string[]>([])
  const [matches, setMatches] = useState<LobbyMatch[]>([])
  const [chat, setChat] = useState<ChatLine[]>([])
  const [joinError, setJoinError] = useState('')
  const socketRef = useRef<WebSocket | null>(null)

  const send = useCallback((payload: object) => {
    const socket = socketRef.current
    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload))
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('cipherforge-token')
    if (!token) return
    let cancel = false
    void fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (cancel || localStorage.getItem('cipherforge-token') !== token) return
        if (!response.ok) {
          localStorage.removeItem('cipherforge-token')
          return
        }
        const body = (await response.json()) as { user?: SessionUser; layout?: Placement[] }
        if (Array.isArray(body.layout) && body.layout.length > 0) {
          localStorage.setItem('cipherforge-layout', JSON.stringify(body.layout))
        }
        if (body.user) {
          setUser(body.user)
          setRoute((current) => (current === 'login' ? 'lobby' : current))
        }
      })
      .catch(() => undefined)
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!user || offline) return
    const token = localStorage.getItem('cipherforge-token')
    const next = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
    socketRef.current = next
    next.addEventListener('open', () => next.send(JSON.stringify({ type: 'hello', token })))
    next.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as {
        type?: string
        players?: string[]
        matches?: LobbyMatch[]
        chat?: ChatLine[]
        error?: string
      } & Partial<RoomView>
      if (message.type === 'lobby') {
        setPlayers(message.players ?? [])
        setMatches(message.matches ?? [])
        setChat(message.chat ?? [])
      }
      if (message.type === 'error') setJoinError(message.error ?? 'That room code is not open.')
      if (message.type === 'room' && message.id && message.code && message.seat && message.status) {
        setJoinError('')
        setRoom({
          id: message.id,
          code: message.code,
          status: message.status,
          seat: message.seat,
          you: message.you ?? user.name,
          opponent: message.opponent ?? null,
          game: message.game ?? null,
          chat: message.chat ?? [],
          note: message.note ?? '',
          record: message.record ?? null,
        })
        if (message.record) setUser((current) => (current ? { ...current, ...message.record } : current))
        setRoute('room')
      }
      if (message.type === 'left') {
        setRoom(null)
        setRoute('lobby')
      }
    })
    return () => {
      next.close()
      if (socketRef.current === next) socketRef.current = null
    }
  }, [user?.name])

  const openGuide = useCallback(() => {
    setReturnTo(route)
    setRoute('guide')
  }, [route])

  function enter(token: string, nextUser: SessionUser, layout?: Placement[] | null) {
    localStorage.setItem('cipherforge-token', token)
    if (Array.isArray(layout) && layout.length > 0) localStorage.setItem('cipherforge-layout', JSON.stringify(layout))
    setUser(nextUser)
    setRoute('lobby')
  }

  function quickPlay() {
    dispatch({ type: 'SET_MODE', mode: 'ai', difficulty: 'tactical' })
    try {
      const saved = JSON.parse(localStorage.getItem('cipherforge-layout') ?? 'null') as Placement[] | null
      if (Array.isArray(saved) && saved.length > 0) dispatch({ type: 'LOAD_LAYOUT', placements: saved })
    } catch {
      /* keep the default squad */
    }
    dispatch({ type: 'LOCK_SQUAD' })
    setRoute('local')
  }

  function leaveLocal() {
    dispatch({ type: 'TITLE' })
    setRoute(user ? 'lobby' : 'login')
  }

  return (
    <div className="app">
      <div className="vignette" />
      <div className="scanlines" />
      {route === 'login' && <LoginScreen onAuth={(token, nextUser, layout) => enter(token, nextUser, layout as Placement[] | null)} />}
      {route === 'lobby' && user && (
        <LobbyScreen
          user={user}
          players={players}
          matches={matches}
          chat={chat}
          joinError={joinError}
          offline={offline}
          onGuide={openGuide}
          onQuick={quickPlay}
          onSolo={() => {
            dispatch({ type: 'SET_MODE', mode: 'ai', difficulty: 'tactical' })
            setRoute('local')
          }}
          onHotseat={() => {
            dispatch({ type: 'SET_MODE', mode: 'hotseat', difficulty: 'tactical' })
            setRoute('local')
          }}
          onCreate={() => send({ type: 'create', isPublic: true })}
          onJoin={(code) => {
            setJoinError('')
            send({ type: 'join', code })
          }}
          onJoinId={(id) => {
            setJoinError('')
            send({ type: 'join', id })
          }}
          onChat={(text) => send({ type: 'chat', text })}
        />
      )}
      {route === 'room' && room && (
        <OnlineRoom
          code={room.code}
          seat={room.seat}
          status={room.status}
          opponent={room.opponent}
          game={room.game}
          note={room.note}
          youName={user?.name ?? room.you}
          record={{ wins: user?.wins ?? 0, losses: user?.losses ?? 0 }}
          chat={room.chat}
          onReady={(placements) => send({ type: 'ready', placements })}
          onAction={(action: Action) => send({ type: 'action', action })}
          onChat={(text) => send({ type: 'chat', text })}
          onGuide={openGuide}
          onLeave={() => send({ type: 'leave' })}
          onRecord={setUser}
        />
      )}
      {route === 'guide' && (
        <GuidePage
          onBack={() => {
            if (returnTo === 'local' || returnTo === 'room') setRoute(returnTo)
            else setRoute(user ? 'lobby' : 'login')
          }}
        />
      )}
      {route === 'local' && state.screen === 'setup' && (
        <SetupScreen state={state} dispatch={dispatch} onGuide={openGuide} onLeave={leaveLocal} />
      )}
      {route === 'local' && state.screen === 'battle' && user && (
        <BattleScreen
          state={state}
          dispatch={dispatch}
          onGuide={openGuide}
          onLeave={leaveLocal}
          youName={user.name}
          foeName={state.mode === 'hotseat' ? 'Player 2' : 'Machine'}
          youRecord={{ wins: user.wins, losses: user.losses }}
          onRecord={setUser}
        />
      )}
    </div>
  )
}
