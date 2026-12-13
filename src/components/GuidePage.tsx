import { CLASSES, CLASS_ORDER, IMMOVABLE_PIECES, MOVING_UNITS } from '../game/catalog'
import { UnitPortrait } from './icons'

export function GuidePage({ onBack }: { onBack: () => void }) {
  return (
    <div className="guide-page" data-testid="guide-page">
      <header className="topbar">
        <div>
          <p className="eyebrow">Cipherforge</p>
          <strong>Game Guide</strong>
        </div>
        <button type="button" onClick={onBack}>Back</button>
      </header>
      <div className="guide-body plate">
        <section>
          <h2>How a turn works</h2>
          <p>On your turn the board lights up immediately. Blue tiles are where you can walk. Red tiles are enemies you can hit. Green tiles are allies you can help.</p>
          <p>Click a blue tile and the unit walks there one tile at a time. Click a red or green tile to use the attack or ability. Then press End Turn. Four big arrows appear around the unit. Click one to choose which way they guard, and the turn ends.</p>
          <p>Waiting is faster than moving. Moving is faster than attacking. Doing both takes the longest, so that unit acts again later.</p>
        </section>
        <section>
          <h2>Facing, block, and flanking</h2>
          <p>Attacks from the front can be blocked. Side attacks are half as likely to be blocked. Attacks from behind are never blocked and deal extra flank damage. The Phantom Infiltrator’s back hit is even bigger. The preview shows the exact damage and block chance before you click.</p>
        </section>
        <section>
          <h2>Fog</h2>
          <p>A Fog Bastion hides nearby enemies. You see a question mark, not their name, armor, health, or facing, until one of your units stands next to that tile. Hidden units cannot be targeted.</p>
        </section>
        <section>
          <h2>Moving units</h2>
          <ul className="roster">
            {MOVING_UNITS.map((id) => (
              <GuideCard key={id} id={id} />
            ))}
          </ul>
        </section>
        <section>
          <h2>Immovable pieces</h2>
          <p>These pieces stay on the tile where you placed them. They never walk and never show blue movement tiles.</p>
          <ul className="roster">
            {IMMOVABLE_PIECES.map((id) => (
              <GuideCard key={id} id={id} />
            ))}
          </ul>
        </section>
        <section>
          <h2>Everyone</h2>
          <ul className="roster">
            {CLASS_ORDER.map((id) => (
              <li key={id}>
                <UnitPortrait id={id} className="portrait guide-portrait" />
                <div>
                  <strong>{CLASSES[id].name}</strong>
                  <p>{CLASSES[id].blurb}</p>
                  <p className="fine">
                    HP {CLASSES[id].hp} · Armor {CLASSES[id].armor} · Move {CLASSES[id].move} · Range {CLASSES[id].range} · Power {CLASSES[id].power} · Block {CLASSES[id].block}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function GuideCard({ id }: { id: keyof typeof CLASSES }) {
  const stats = CLASSES[id]
  return (
    <li>
      <UnitPortrait id={id} className="portrait guide-portrait" />
      <div>
        <strong>{stats.name}</strong>
        <p>{stats.blurb}</p>
      </div>
    </li>
  )
}
