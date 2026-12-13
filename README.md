# Cipherforge

A browser tactics game in a cypherpunk steampunk register: riveted brass, steam shrouds, and phosphor readouts on an 11×11 grid. The turn order is a recovery clock. Facing decides block chance and flank damage.

```bash
npm install
npm run dev
npm run build
```

## Rules, short version

- Each cycle is move (optional), action (optional), then a facing: North, East, South, or West.
- Wait recovers at the unit’s speed. Move adds 2. An action adds 4. Both add 8. Lower due time acts next.
- Front hits face the full block chance. Side hits face half. Back hits have no block and add +2 flank damage (+5 breach for the Phantom Infiltrator).
- Kinetic damage is `power − armor − bastion + back bonus`. Pierce ignores armor. A block negates the hit. The preview shows the exact line before you commit.
- Cipher Bastions reduce incoming damage by 2 for allies within 2 tiles. Seal adds 2 more, capped at 6.
- Fog Bastions hide class, plate, HP, and facing inside a 3×3 shroud. Deepen spends the action and grows it to 5×5 until that bastion’s next cycle. Stand adjacent to spot a tile. Unspotted contacts cannot be targeted, and canister blasts do not strike them.
- Tesla Relays, Cipher Bastions, and Fog Bastions do not keep a crew alive by themselves.

Squads spend at most 24 points and field at most 6 units. Presets: Brass & Cipher, Clockwork Blitz, Signal & Coil, Iron Foundry. Play the machine on Casual or Tactical, or pass a hotseat console.

The machine is a deterministic scorer in the browser. It does not call a model.
