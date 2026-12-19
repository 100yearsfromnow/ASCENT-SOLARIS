# ASCENT // SOLARIS

An astronaut has climbed every peak on Earth except Everest. When the last summit leaves him empty, he looks up. His next mission is to plant a flag on the mightiest peak of each world in the solar system.

[Play in portrait](https://100yearsfromnow.github.io/ASCENT-SOLARIS/) · [Preview the Solar Atlas and launch](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#atlas)

Tap anywhere once per move. The climber grips and leaps automatically. Timing a reach with the breathing ring gives a small speed boost. This build has no missed-tap penalty. Completed moves and flags are saved in the current browser when local storage is available.

| Playable peak | Height in game | Moves | Long jumps |
| --- | ---: | ---: | ---: |
| Mount Everest, Earth | 8,849 m | 390 | 29 |
| Mons Huygens, Moon | 5,500 m | 209 | 21 |

Route length uses summit height divided by metres per move, multiplied by each world's exposure factor and rounded up. Altitudes are compressed for play. Gravity sets jump duration. The atlas shows the planned campaign order, with ten future destinations dimmed. Tap after the summit story to see the atlas, then tap to fly. Tap during flight to skip it. After the Moon the return flight starts a new Everest climb.

Run locally with Node 22.12+ and `npm ci`, then `npm run dev`. Run `npm run build` to type-check and bundle.
