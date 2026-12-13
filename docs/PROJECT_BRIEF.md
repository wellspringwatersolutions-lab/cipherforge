# Cipherforge project brief

Cipherforge is a browser tactics game in the shape of Tactics Arena Online, dressed as steampunk and cypherpunk brass, cipher, and steam. The feel to match is the gameplay in [I Rebuilt Tactics Arena Online](https://www.youtube.com/watch?v=qdneZDw1nm8).

Players draft up to six units on a 24-point budget, then take recovery turns on an 11×11 stepped sandstone board. Move, then act, then face. The board has no file or rank letters. One click shows the bright red damage area. A second click attacks. There is no Attack button.

## Owner rules

- Units are large enough to tell apart, about 1.3–1.5 tiles tall. Team color is only the ring under the feet and a faint rim light.
- No facing arrows. The four-direction sprite is the facing.
- At the start, every piece faces the enemy. Team A (bottom) uses the `ne` sprite. Team B (top) uses the `sw` sprite.
- Moving faces the last step. Attacking faces the target. Afterward the player clicks an adjacent tile to turn, or clicks the unit to keep the facing.
- Attack effects are big and different per class: projectiles, flashes, shake on heavy hits, large red damage numbers, a death fade with sparks.
- Each attack, plus block, heal, freeze, poison, move, and death, has its own WebAudio sound. A mute toggle remembers the choice.
- Quick Play vs AI, a fullscreen board, a small bottom chat, and WebSocket multiplayer stay.
- No unit is named with "golem".

## Block

Only physical attacks can be blocked. Front uses the full block chance, side uses half, and back uses none. An adjacent Fog Bastion adds 20 to that chance. Magic, area, poison, frost, and lightning attacks that are marked unblockable never roll block.

Armor is a percent reduction: damage = round(power × (100 − armor) / 100). The Tesla Relay ignores armor.

## Unit spec

Numbers are HP / Power / Armor% / Block% / Move / Range / Recovery.

| Unit | Spec | Attack |
| --- | --- | --- |
| Ironclad Enforcer | 50 / 20 / 25 / 80 / 3 / 1 / 1 | Physical melee, knockback 1 |
| Rail-Rifle Marksman | 30 / 18 / 5 / 40 / 4 / 2–5 / 2 | Physical, needs line of sight |
| Steam-Mortar Artillerist | 32 / 16 / 10 / 20 / 2 / 2–4 / 3 | 5-square cross, friendly fire, unblockable |
| Aether Medic | 28 / heals 20 / 0 / 0 / 3 / 3 / 4 | Cleanses poison, freeze, and jam. Cannot attack |
| Phantom Infiltrator | 34 / 12×2 / 0 / 70 / 5 / 1 / 1 | Physical. +50% damage from behind |
| Cryptomancer | 28 / 18 / 0 / 15 / 3 / 4-square line / 3 | Jam adds +1 wait. Unblockable |
| Automaton Colossus | 60 / 24 plus 12 adjacent / 30 / 30 / 2 / 1 / 2 | Physical |
| Ironstone Mason | 55 / 22 melee or 16 at range 2–3 / 35 / 50 / 2 / 1 or 2–3 / 2 | Both physical |
| Thornsmith | 30 / 14 / 10 / 25 / 3 / up to 6 / 3 | 5-square unblockable cross. Empty squares grow thorn trees (20 HP) that block movement and sight |
| Bulwark Projector | 42 / 10 shove / 25 / 50 / 3 / 1 / 3 | Physical shove. Also a 2×2 bubble on adjacent squares until its next turn. Outside attacks cannot hit units inside |
| Glycerine Shade | 26 / Frost Lock / 0 / 0 / 4 / 3 / 3 | Freezes one enemy, no damage, unblockable. The freeze lasts while the Shade keeps focus and breaks if the Shade is hurt, jammed, poisoned, frozen, or destroyed. Floats over trees |
| Venom Censer | 24 / 8 per turn for 3 turns on a 2×2 / 0 / 30 / 4 / 3 / 2 | Unblockable. Floats |
| Tesla Relay | 30 / 14 / 20 / 0 / 0 / 3 / 2 | Stationary. Ignores armor. Unblockable |
| Cipher Bastion | 40 / — / 30 / 0 / 0 / 3 / 3 | Stationary. Shield on an ally absorbs 20 |
| Fog Bastion | 36 / — / 20 / 0 / 0 / self / 4 | Stationary. +20 block for adjacent allies. Steam cloud on the 5×5 gives enemies −1 range until the bastion's next turn |

Point costs are in `src/game/catalog.ts`. Every class is a real draft choice inside a 24-point squad of at most six. Relays and bastions cannot be the only pieces. The squad picker and the unit card show HP, power, armor, block, move, range, recovery, and the ability text.

Devices (relay, bastion, fog) do not count as a living army. Thorn trees can be attacked and do not count either.

## Art

`public/assets/manifest.json` lists every slug. Sprites are 256×320 with feet at y=300. Facings are se, sw, ne, and nw, as described in `public/assets/README.md`. The clocktree prop is the thorn tree. How to add a class is in `AGENTS.md`.

## Run and ship

```bash
npm install
npm run dev
npm run build && npm start
npx tsx tests/rules.test.ts
npm run export:web
```

The server binds `0.0.0.0:$PORT`, serves the Vite build, and speaks WebSocket at `/ws`. `GET /healthz` is the health check.

`npm run export:web` writes a static build to `dist-web/` and zips it as `cipherforge-web.zip` with relative paths and `index.html` at the root. That zip is what you upload to itch.io or CrazyGames. Quick Play vs AI works with no server. Online play needs this server.

Production is the Render service `cipherforge`: https://cipherforge-anvx.onrender.com. It builds from GitHub `wellspringwatersolutions-lab/cipherforge` branch `main`. It does not auto-deploy. Push the commit, then start a manual deploy in Render.

## Roadmap

- Idle breathing on the sprites, and a short hit-stop on heavy blows.
- Sampled CC0 impacts in place of the synthesized colossus and mortar hits, if a pack is cleared for the store page.
- A lobby list that survives a refresh while you are still seated in a room.

## Known issues

- The synthesized sounds are short cues, not recorded foley.
- A Shade's freeze breaks when that Shade loses HP, not when a shield soaks the entire hit.
- Thorn trees block line of sight for the rail rifle. Area attacks do not need a clear line.
- The web export hides online match buttons because there is no server in that build.
