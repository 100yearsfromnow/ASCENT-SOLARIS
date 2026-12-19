# ASCENT // SOLARIS

An astronaut has climbed every peak on Earth except Everest. When the last summit leaves him empty, he looks up. His next mission is to plant a flag on the mightiest peak of each world in the solar system.

[Play in portrait](https://100yearsfromnow.github.io/ASCENT-SOLARIS/) · [Preview the Solar Atlas and launch](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#atlas)

[Practise Everest hazards above 6,000 m](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#practice) without changing the expedition save.

Tap the circled hold when its ring is cyan or gold. Gold means perfect timing and saves energy. Perfect leaps restore stamina. A missed tap costs energy on ordinary rock once the climb is underway. Pause on stable rock to recover. The larger ring around the astronaut shows remaining stamina.

Blue shelves are mandatory stops every 25 moves on Earth and 20 on the Moon. Rest takes 2.5 seconds on Earth and 2.2 on the Moon. Completed moves, rests, timing stats and flags are saved in this browser when local storage is available.

Everest starts gently. Above 2,000 m, ordinary moves cost more energy. Above 4,000 m, leave red holds within three seconds. Above 6,000 m, pause for wind warnings and gusts. Above 8,000 m, gusts come more often and moves cost more. During a recoverable fall, tap anywhere within 1.25 seconds to catch a lower hold. Exhaustion and missed recoveries send the climber back to the previous ledge.

Reach the flag for one star, finish without falling for two, or finish without falling and time at least 90% of successful moves perfectly for three. Save a PNG postcard at the summit. The first tap starts the original synthesised score and effects. The speaker button remembers the mute setting.

| Playable peak | Height in game | Moves | Long jumps |
| --- | ---: | ---: | ---: |
| Mount Everest, Earth | 8,849 m | 390 | 29 |
| Mons Huygens, Moon | 5,500 m | 209 | 21 |

Route length uses summit height divided by metres per move, multiplied by each world's exposure factor and rounded up. Altitudes are compressed for play. Gravity sets jump duration. The atlas shows the planned campaign order, with ten future destinations dimmed. Tap after the summit story to see the atlas, then tap to fly. Tap during flight to skip it. After the Moon the return flight starts a new Everest climb.

Run locally with Node 22.12+ and `npm ci`, then `npm run dev`. Run `npm run build` to type-check and bundle.


The sky events are stylised. Satellites, meteors and storms appear on Earth. The Moon has a passing orbiter and silent surface impacts. Apparent sizes and event rates are adjusted for the game.

Run the gameplay checks with `node --experimental-strip-types --test tests/ascent.test.mjs` on Node 22.12+.
