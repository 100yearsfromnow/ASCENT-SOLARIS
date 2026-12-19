# ASCENT // SOLARIS

A 3D mobile web game: a futuristic free solo climber scales the highest peak on
every world in the solar system, under each world's real gravity, temperature,
weather and radiation.

Stack: Three.js + TypeScript + Vite. Portrait, phone-first, touch only.
Deployed to GitHub Pages from `main` (Vite `base` is `/ASCENT-SOLARIS/`; Pages paths are case-sensitive).

## Rules

- **One world = one JSON file in `src/worlds`.** Each file holds that world's
  gravity, temperature, sky, hazard and hold route. No world data in code.
  The file's shape is `src/worlds/World.ts`; `earth.json` is the example.
  Its `zones` set rock colour, stones, temperature, wind and sky by altitude.
- **One control: tap a stone.** A tap during the bright interval on a stone
  above the hands moves the whole body: the hand on that side takes it, the
  other hand follows and the boots step up beneath. Rings mark stones in reach;
  the circled one is a suggestion. Stones past two rows are leaps and need gold.
  A rescue tap during a fall can land anywhere.
- **Breathing.** Cyan accepts a move. Gold rewards precision. Mandatory rest ledges fully recharge stamina.
- **Almost no text on screen.** The suit is a single ring around the climber;
  it carries all status (breath, grip, heat, radiation).
- **Pixel-3D look.** Render at low resolution, upscale with sharp pixels
  (nearest neighbour, no smoothing), limited palette per world.
- **Assets can come from any 3D tool** (Tripo, Blender or another advanced
  modeler/renderer). Export models as `.glb` into `public/models`, low poly and
  phone-friendly; the pixel renderer and world palette give them the final look.
- **Keep code simple and in these folders.** Only change what each prompt asks.
- **Must run smoothly on a phone browser.** Low poly counts, few draw calls,
  no post-processing chains, no per-frame allocations.

## Folders

| Folder          | Holds                                              |
| --------------- | -------------------------------------------------- |
| `src/game`      | Game loop, scene setup, state                      |
| `src/climber`   | Climber model, limbs, movement                     |
| `src/suit`      | Suit ring, breathing pulse, suit status            |
| `src/worlds`    | One JSON per world, terrain/height-map building    |
| `src/hazards`   | Weather, cold/heat, radiation, falling rock        |
| `src/fx`        | Pixel renderer, sky, particles                     |
| `src/input`     | Touch: timed holds                                |
| `src/ui`        | The few on-screen elements                         |
| `public/models` | 3D models                                          |
| `public/skies`  | Sky textures                                       |
| `public/audio`  | Sound and music                                    |
| `docs`          | Design notes                                       |
| `tests`         | Gameplay and world-data checks (`node:test`)       |

## Commands

- `npm run dev` – dev server (also on LAN, for testing on a phone)
- `npm test` – gameplay and world-data checks
- `npm run build` – type-check and build to `dist/`
- `npm run preview` – serve the build

