# Cipherforge — notes for agents

Cipherforge is a Tactics Arena Online-style tactics game with a steampunk / cypherpunk roster. The reference for feel is https://www.youtube.com/watch?v=qdneZDw1nm8.

## Owner rules

- No unit name may contain "golem". Do not restore grovewright or aegis art or code paths.
- Team color is only a base ring and a faint rim light. Class identity comes from the sprite.
- No facing arrows. Facing is the sprite (ne, nw, se, sw). Do not mirror one image for two directions.
- Default facing looks at the enemy: team A (bottom) faces N, drawn as `ne`; team B (top) faces S, drawn as `sw`.
- A move sets facing to the last step. An attack turns the sprite toward the target. After the action, the player clicks an adjacent tile to face, or clicks the unit / presses Space to keep the current facing.
- No Attack button. One click paints the bright red damage area. A second click, or a double-click, commits.
- No A–K labels. The battle board is fullscreen, sandstone, with stepped corners. Chat stays a small box at the bottom left.
- Only physical attacks can be blocked. Front = full block, side = half, back = 0. Magic, area, poison, frost, and lightning marked unblockable are never blocked.
- Units should read at about 1.3–1.5 tiles tall.

## Art

v3 art lives in `public/assets/` (from the `assets-v3` branch). See `public/assets/README.md` and `manifest.json`.

- Moving classes have four facings: `se` (toward the camera, screen-right), `sw` (toward the camera, screen-left), `ne` (away, screen-right), `nw` (away, screen-left).
- Feet sit at y=300 on a 256×320 canvas. `src/game/sprites.ts` maps N→ne, E→se, S→sw, W→nw.
- Stationary pieces are `relay`, `bastion`, and `fog`. The thorn tree is `public/assets/props/clocktree.png`.
- The downloadable pack is `public/downloads/cipherforge-art-pack.zip`.

### Adding a unit

1. Add the slug under `public/assets/characters/<slug>/` with `ne`, `nw`, `se`, `sw` PNGs, and a row in `manifest.json`.
2. Add the id to `ClassId` in `src/game/types.ts` and a full `ClassDef` in `src/game/catalog.ts` (HP, power, armor %, block %, move, range, recovery, cost, and whether the attack is unblockable).
3. Teach `previewAction` in `src/game/combat.ts` what tiles it hits. The reducer applies that preview.
4. Add a WebAudio recipe under the class id in `src/game/audio.ts`.
5. Put the class in `MOVING_UNITS` or `IMMOVABLE_PIECES`. Keep squad costs inside the 24-point, 6-unit budget.

## Run, test, build

```bash
npm install
npm run dev          # Vite on 0.0.0.0:5173
npm run build        # client dist/ plus dist-server/index.js
npm start            # Express + WebSocket on 0.0.0.0:$PORT (default 8787)
npx tsx tests/rules.test.ts
npm run export:web   # dist-web/ and cipherforge-web.zip
```

`GET /healthz` returns `ok`. Single-player vs AI in the web zip does not need the server. Online matches do.

## Deploy

Production is the Render web service `cipherforge` at https://cipherforge-anvx.onrender.com. It is built from GitHub `wellspringwatersolutions-lab/cipherforge`, branch `main`. Render does not auto-deploy this repo. After the commit you want is on `main`, trigger a manual deploy in the Render dashboard.

`render.yaml` uses `npm install --include=dev && npm run build` and `npm start`, health check `/healthz`.

## Where the rules live

- Stats and presets: `src/game/catalog.ts`
- Hit preview, block, armor: `src/game/combat.ts`
- Turns, trees, bubbles, freeze, poison: `src/game/reducer.ts`
- Board drawing: `src/components/Board.tsx`
- Battle HUD, click-to-attack, sounds: `src/components/BattleScreen.tsx`

The longer spec is `docs/PROJECT_BRIEF.md`.
