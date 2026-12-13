# Cipherforge art pack v1.0

15 characters + 1 prop for the isometric tactics game Cipherforge. All game sprites, atlases and props are standard non-interlaced RGBA PNG with transparency; the turnaround sheets are non-interlaced RGB PNG on a plain light background (#F1EDE4). Max 1280px per side.

## Layout (paths relative to this folder)
- manifest.json - every character slug, display name, type, accent color and file paths
- characters/<slug>/ - <slug>-ne|nw|se|sw.png (4 isometric facings), <slug>-front.png, <slug>-back.png (moving classes), <slug>-turnaround.png (8-angle model sheet, 1280x720, light background)
- props/clocktree.png - clockwork thorn-tree obstacle (front view only)
- atlases/<slug>.png + .json - one texture atlas per character (1024x1024) in TexturePacker JSON-hash format (Phaser, PixiJS, Unity, Godot importers); atlases/props.* holds the prop

## Sprite format
256x320 px per sprite, feet bottom-center at y=300 (anchor 0.5, 0.9375), no base ring (the game draws its own team-colored ring).
Facings: se = faces camera toward screen-right, sw = faces camera toward screen-left, ne = faces away toward screen-right, nw = faces away toward screen-left. Stationary pieces (relay, bastion, fog) have no back view.

## Characters
- enforcer: Ironclad Enforcer (moving)
- marksman: Rail-Rifle Marksman (moving)
- artillerist: Steam-Mortar Artillerist (moving)
- medic: Aether Medic (moving)
- infiltrator: Phantom Infiltrator (moving)
- cryptomancer: Cryptomancer (moving)
- colossus: Automaton Colossus (moving)
- relay: Tesla Relay (stationary)
- bastion: Cipher Bastion (stationary)
- fog: Fog Bastion (stationary)
- mason: Ironstone Mason (moving)
- thornsmith: Thornsmith (moving)
- projector: Bulwark Projector (moving)
- shade: Glycerine Shade (moving)
- censer: Venom Censer (moving)

## Notes
Art was generated with AI image tools and cut out from flat chroma backgrounds. Check the license terms of the platform you publish to for AI-generated assets before release.
