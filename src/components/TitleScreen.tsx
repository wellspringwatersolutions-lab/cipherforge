import type { Dispatch } from 'react'
import type { Action, Difficulty } from '../game/types'

export function TitleScreen({
  difficulty,
  dispatch,
  onGuide,
}: {
  difficulty: Difficulty
  dispatch: Dispatch<Action>
  onGuide: () => void
}) {
  return (
    <div className="title-screen" data-testid="title-screen">
      <div className="plate title-plate">
        <p className="eyebrow">Model 11×11 · recovery drive</p>
        <h1>Cipherforge</h1>
        <p className="lede">Cypherpunk steampunk tactics. Brass, steam, and cipher on a grid where facing is the whole fight.</p>
        <div className="diff-row" role="group" aria-label="Machine difficulty">
          <button
            type="button"
            className={difficulty === 'casual' ? 'on' : ''}
            data-testid="diff-casual"
            onClick={() => dispatch({ type: 'SET_DIFFICULTY', difficulty: 'casual' })}
          >
            Casual
          </button>
          <button
            type="button"
            className={difficulty === 'tactical' ? 'on' : ''}
            data-testid="diff-tactical"
            onClick={() => dispatch({ type: 'SET_DIFFICULTY', difficulty: 'tactical' })}
          >
            Tactical
          </button>
        </div>
        <div className="title-actions">
          <button
            type="button"
            className="primary"
            data-testid="mode-ai"
            onClick={() => dispatch({ type: 'SET_MODE', mode: 'ai', difficulty })}
          >
            Engage the machine
          </button>
          <button
            type="button"
            data-testid="mode-hotseat"
            onClick={() => dispatch({ type: 'SET_MODE', mode: 'hotseat', difficulty })}
          >
            Hotseat console
          </button>
        </div>
        <button type="button" className="textish" onClick={onGuide}>
          Unit guide / how to play
        </button>
        <ul className="title-points">
          <li>Move, then act, then face. Wait cycles faster than a shot.</li>
          <li>Front block is full, side is half, back is zero and pays flank damage.</li>
          <li>Fog Bastions hide class, plate, and facing until a unit steps adjacent.</li>
        </ul>
      </div>
    </div>
  )
}
