import { useReducer } from 'react'
import type { Dispatch } from 'react'
import { initialState, reducer } from '../game/reducer'
import type { Action, GameState, Placement, TeamId } from '../game/types'
import { BattleScreen } from './BattleScreen'
import { SetupScreen } from './SetupScreen'

function boot(seat: TeamId): GameState {
  let next = reducer(initialState(), { type: 'SET_MODE', mode: 'hotseat', difficulty: 'tactical' })
  if (seat === 'b') {
    next = reducer(next, { type: 'LOCK_SQUAD' })
    next = reducer(next, { type: 'ASSUME' })
  }
  return next
}

export function OnlineRoom({
  code,
  seat,
  status,
  opponent,
  game,
  note,
  youName,
  record,
  chat,
  onReady,
  onAction,
  onLeave,
  onGuide,
  onChat,
  onRecord,
}: {
  code: string
  seat: TeamId
  status: 'waiting' | 'setup' | 'battle' | 'over'
  opponent: string | null
  game: GameState | null
  note: string
  youName: string
  record: { wins: number; losses: number }
  chat: { name: string; text: string }[]
  onReady: (placements: Placement[]) => void
  onAction: (action: Action) => void
  onLeave: () => void
  onGuide: () => void
  onChat: (text: string) => void
  onRecord: (user: { name: string; wins: number; losses: number; guest: boolean }) => void
}) {
  const [local, localDispatch] = useReducer(reducer, seat, boot)
  const dispatch: Dispatch<Action> = (action) => onAction(action)

  if ((status === 'battle' || status === 'over') && game) {
    return (
      <BattleScreen
        state={game}
        dispatch={dispatch}
        seat={seat}
        youName={youName}
        foeName={opponent ?? 'Opponent'}
        youRecord={record}
        chat={chat}
        onChat={onChat}
        onGuide={onGuide}
        onLeave={onLeave}
        onRecord={onRecord}
      />
    )
  }

  if (status === 'waiting') {
    return (
      <div className="title-screen" data-testid="match-room">
        <div className="plate title-plate">
          <h1>Match</h1>
          <p data-testid="room-code">Room {code}</p>
          <p data-testid="waiting-opponent">Waiting for opponent...</p>
          <button type="button" data-testid="leave-match" onClick={onLeave}>Leave Match</button>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="match-room">
      <p className="room-banner" data-testid="room-code">Room {code} · {opponent ? `vs ${opponent}` : 'Waiting for opponent...'}</p>
      {opponent && <p data-testid="opponent-name">{opponent}</p>}
      {note && <p className="note warn" data-testid="room-note">{note}</p>}
      <SetupScreen state={local} dispatch={localDispatch} onGuide={onGuide} onLeave={onLeave} onReady={onReady} />
    </div>
  )
}
