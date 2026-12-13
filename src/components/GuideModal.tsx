import { CLASSES, CLASS_ORDER } from '../game/catalog'
import { UnitPortrait } from './icons'

export function GuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div
        className="modal guide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <h2 id="guide-title">Unit guide / how to play</h2>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="guide-body">
          <section>
            <h3>Cycle tempo</h3>
            <p>
              The unit with the lowest due time acts. Wait adds its speed. A move adds speed + 2. An action adds speed + 4.
              Move and action together add speed + 8. Faster recovery means the next cycle comes sooner.
            </p>
          </section>
          <section>
            <h3>Facing and block</h3>
            <p>
              End every cycle facing North, East, South, or West. A hit on the front uses the full block chance. A side hit uses half.
              A back hit has 0% block and adds +2 flank damage. The Phantom Infiltrator adds +5 breach instead. Diagonal hits count as side.
              A block negates the hit. Jam sets block to 0.
            </p>
          </section>
          <section>
            <h3>Damage, in one line</h3>
            <p>
              Kinetic: power − armor − bastion + back bonus. Pierce ignores armor: power − bastion + back bonus. Minimum 0.
              Each living Cipher Bastion within 2 tiles reduces damage by 2. A Seal adds 2 more. The total reduction caps at 6.
            </p>
          </section>
          <section>
            <h3>Fog Bastion</h3>
            <p>
              An immobile steam shroud. Enemies inside it show as contacts: you see that a unit is there, not its class, plate, HP, or facing.
              Radius 1 is a 3×3. Deepen spends the action and grows it to 5×5 until that bastion’s next cycle.
              Stand adjacent, even diagonally, and your whole crew spots that tile — the preview becomes exact. You cannot target a contact you have not spotted.
              Canister blasts do not strike unspotted contacts. Your own units stay readable to you inside your shroud.
              Relays and bastions never keep a defeated crew alive.
            </p>
          </section>
          <section>
            <h3>Roster</h3>
            <ul className="roster">
              {CLASS_ORDER.map((id) => {
                const stats = CLASSES[id]
                return (
                  <li key={id}>
                    <UnitPortrait id={id} className="portrait guide-portrait" />
                    <div>
                      <strong>
                        {stats.name} · {stats.cost} pts
                      </strong>
                      <p>{stats.blurb}</p>
                      <p className="fine">
                        HP {stats.hp} · plate {stats.armor} · move {stats.move} · range {stats.minRange === stats.range ? stats.range : `${stats.minRange}–${stats.range}`} · power {stats.power} · block {stats.block}% · speed {stats.speed}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}
