import { useCallback, useReducer, useState } from 'react'
import { BattleScreen } from './components/BattleScreen'
import { GuidePage } from './components/GuidePage'
import { LobbyScreen } from './components/LobbyScreen'
import { LoginScreen } from './components/LoginScreen'
import type { SessionUser } from './components/LoginScreen'
import { SetupScreen } from './components/SetupScreen'
import { initialState, reducer } from './game/reducer'

type Route = 'login' | 'lobby' | 'guide' | 'local' | 'room'

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const [route, setRoute] = useState<Route>('login')
  const [user, setUser] = useState<SessionUser | null>(null)
  const [returnTo, setReturnTo] = useState<Route>('lobby')
  const [room, setRoom] = useState<{ id: string; code: string } | null>(null)

  const enterRoom = useCallback((id: string, code: string) => {
    setRoom({ id, code })
    setRoute('room')
  }, [])

  const openGuide = useCallback(() => {
    setReturnTo(route)
    setRoute('guide')
  }, [route])

  function enter(token: string, nextUser: SessionUser) {
    localStorage.setItem('cipherforge-token', token)
    setUser(nextUser)
    setRoute('lobby')
  }

  return (
    <div className="app">
      <div className="vignette" />
      <div className="scanlines" />
      {route === 'login' && <LoginScreen onAuth={enter} />}
      {route === 'lobby' && user && (
        <LobbyScreen
          user={user}
          onGuide={openGuide}
          onSolo={() => {
            dispatch({ type: 'SET_MODE', mode: 'ai', difficulty: 'tactical' })
            setRoute('local')
          }}
          onHotseat={() => {
            dispatch({ type: 'SET_MODE', mode: 'hotseat', difficulty: 'tactical' })
            setRoute('local')
          }}
          onEnterRoom={enterRoom}
        />
      )}
      {route === 'room' && room && (
        <div className="title-screen" data-testid="match-room">
          <div className="plate title-plate">
            <h1>Match</h1>
            <p data-testid="room-code">Room {room.code}</p>
            <p>Both players are in this room. Set your squad, then start when you are ready.</p>
            <button
              type="button"
              className="primary"
              onClick={() => {
                dispatch({ type: 'SET_MODE', mode: 'hotseat', difficulty: 'tactical' })
                setRoute('local')
              }}
            >
              Ready
            </button>
            <button type="button" onClick={() => setRoute('lobby')}>Back to lobby</button>
          </div>
        </div>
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
        <SetupScreen state={state} dispatch={dispatch} onGuide={openGuide} />
      )}
      {route === 'local' && state.screen === 'battle' && (
        <BattleScreen state={state} dispatch={dispatch} onGuide={openGuide} onLeave={() => setRoute(user ? 'lobby' : 'login')} />
      )}
    </div>
  )
}
