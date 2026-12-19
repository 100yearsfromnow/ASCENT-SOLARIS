# ASCENT // SOLARIS

An astronaut has climbed every peak on Earth except Everest. When that last summit leaves the climber empty, the Moon rises, with mountains along its edge, and the next mission is clear: a flag on the mightiest peak of every world in the solar system. Twelve worlds, no rope. The story is told in the climber's own words, a few lines at each summit, from Everest to the edge of the solar system on Pluto, and home again.

[Play in portrait](https://100yearsfromnow.github.io/ASCENT-SOLARIS/) · [Today's Daily Summit](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#daily) · [The passport](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#passport)

## How to climb

Tap a lit stone above your hands while the breath ring is cyan. The hand on that side takes it, the other hand follows, and the boots step up underneath. A climb takes about 25 to 35 taps. Gold, the peak of the breath, is perfect: it costs less stamina and counts towards three stars. Rings mark every stone in reach, and the circled one is a good suggestion.

- **Far stones are leaps.** Stones past two rows only light up as leaps, and a leap must be on gold. Low gravity makes leaps far longer.
- **Stones differ.** Jugs are easy, edges are standard, and crimps and slopers cost more. Ice holds only on gold, and so do wet stones and numb or overheated hands. Red stones crumble a few seconds after you load them.
- **Rest ledges are mandatory.** You can't climb past a ledge. The ledge refills stamina, and a fall takes you back to it.
- **Falls can be caught.** You slide down row by row. Tap anywhere while the breath is open to grab the wall. Exhaustion, the Mercury dawn, or a fall from just above a ledge take you straight back to the ledge.

The suit ring around the climber carries all status: breath, stamina, cold and heat, radiation dose, and an icon for the world's danger, which blinks while it warns and turns solid red when it strikes. The tape on the right shows the route: the ledges, the summit, and you in orange.

## The twelve worlds

Each world is one JSON file in `src/worlds`, with that world's gravity, temperature, zones, sky, danger, story and route. The walls alternate sides from world to world, and the Sun's size follows the distance: huge over Mercury, a bright star from Pluto.

| | Peak | Height | Gravity (Earth = 1) | Rows | Danger |
| --- | --- | ---: | ---: | ---: | --- |
| I | Mount Everest, Earth | 8,849 m | 1.00 | 55 | Jet-stream gusts: hold still when the wind rises |
| II | Mons Huygens, Moon | 5,500 m | 0.17 | 48 | Long leaps; shadow freezes your grip; solar flares |
| III | Olympus Mons, Mars | 21,900 m | 0.38 | 60 | Dust storms hide every stone but the next one |
| IV | Southern high point, Mercury | 4,480 m | 0.38 | 48 | Dawn climbs the face behind you |
| V | Maxwell Montes, Venus | 11,000 m | 0.90 | 55 | The suit overheats and stones crumble |
| VI | Rheasilvia central peak, Vesta | 22,000 m | 0.03 | 50 | A hard push off the gold launches you |
| VII | Boösaule Montes, Io | 17,500 m | 0.18 | 55 | Lava bursts on one side to a rhythm; radiation |
| VIII | Mithrim Montes, Titan | 3,337 m | 0.14 | 50 | Methane rain: grip only on gold while it falls |
| IX | Equatorial ridge, Iapetus | 20,000 m | 0.02 | 50 | Near-zero gravity, drifting leaps |
| X | Verona Rupes, Miranda | 10,000 m | 0.008 | 55 | Crumbling ice; falls last long enough to grab |
| XI | Cantaloupe ridges, Triton | 1,000 m | 0.08 | 44 | Geysers erupt under the stones |
| XII | Tenzing Montes, Pluto | 6,200 m | 0.06 | 55 | Darkness: only the suit light shows the stones |

Altitudes are compressed for play: a row of stones stands for many metres. Temperatures, gravity and dose rates are real or close to it. Sky events, apparent sizes and storm rates are adjusted for the game.

## Progress

The menu continues the expedition. Each summit stamps the passport and unlocks the next world, and every world can be replayed. The Daily Summit is one short climb, the same for everyone that day. Moves, rests, flags and stars are saved in this browser when local storage is available. Reach the flag for one star, finish without falling for two, or also time 90% of moves on gold for three. Save a PNG postcard at the summit.

## Development

Run locally with Node 22.12+ and `npm ci`, then:

- `npm run dev` – dev server, also on your LAN for testing on a phone
- `npm test` – gameplay and world-data checks (Node's test runner, no extra dependencies)
- `npm run build` – type-check and bundle to `dist/`

The interface font is Pixelify Sans (SIL Open Font License, `public/fonts`). The music and effects are synthesised in the browser.
