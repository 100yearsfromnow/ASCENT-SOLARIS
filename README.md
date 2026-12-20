# ASCENT // SOLARIS

An astronaut has climbed every peak on Earth except Everest. When the last summit leaves him empty, he looks up. His next mission is to plant a flag on the mightiest peak of each world in the solar system.

[Play in portrait](https://100yearsfromnow.github.io/ASCENT-SOLARIS/) · [Preview the Solar Atlas and launch](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#atlas)

[Practise Everest hazards above 6,000 m](https://100yearsfromnow.github.io/ASCENT-SOLARIS/#practice) without changing the expedition save.

Tap anywhere while the breath ring is cyan or gold and the climber steps up: both hands, then both boots. Gold means perfect timing and saves energy. Hold anywhere to brace against wind and tremors, swipe up to leap a marked gap, and tap during a fall to catch the wall.

Take any limb yourself by dragging a hand or a boot onto a stone. Rings light every stone that limb can reach from where the body is, and the circle shows the one it will take. Release on cyan or gold. Stones differ: jugs are deep and cheap to hang on, edges are standard, crimps and slopers cost more, ice holds only on gold (so do slopers in the heat, and any stone with numb hands), and a red stone you choose crumbles a few seconds after you load it. A missed slick stone slips back without a fall: try again on the gold. A far hand is a dyno, timed like a leap. Where the body stands matters: boots on solid stones under the hips carry the weight and you recover faster hanging still; stretched out, leaning or hanging on crimps, you recover slowly. A boot placed high lets the next tap press the whole body up to it, even across a gap without leaping. The next tap never pulls a placed limb back down, and boots stop at the next rest ledge.

With a mouse, the cursor shows which limbs can be taken. On a keyboard: Space or Enter climbs, W or ↑ leaps, hold Shift, S or ↓ to brace, Q, E, A and D move the left hand, right hand, left boot and right boot to their best stone, and Esc pauses. `?controls=classic` keeps the original one-limb-per-tap mode.

Stones differ: jugs are easy, edges are standard, crimps and slopers tire the hands, ice holds only on gold, and red stones crumble three seconds after you load them. A stretched body costs more. Some stones are only reachable with a dyno: they light up on gold, the only moment the jump can be made, and a mistimed dyno is a fall. Low gravity makes dynos far longer on the Moon.

Each world is built from altitude zones in its JSON: rock colour and banding, snow or dust, the mix of stones, temperature, wind and, on Earth, the sky. Everest climbs from wet mossy gneiss through a cloud layer, Rongbuk gneiss, North Col schist and the Yellow Band to the summit limestone. Temperature falls and the wind rises as you climb. Wind chill and gusts make it feel colder. Standing still lets the cold soak in; climbing warms the hands; ledges reset the suit. Numb hands hold only on gold. On the Moon, there is no air: sunlit rock is hot, shadowed gullies are frozen, and the change is sudden.

Radiation builds up over a climb as real dose, on a compressed clock: each second of play is a quarter of an hour on the mountain. Each zone has a background rate from its JSON: cosmic rays rise from 0.1 µSv/h low on Everest to 1.5 µSv/h at the summit, harmless; the airless Moon gets about 57 µSv/h, half that in the shadowed gully. On the Moon, solar flares come every 48 seconds with a 5 second alarm. During a flare, hold still and the suit's shield stops most of it, sit on a ledge and you are sheltered, or keep climbing and take the full dose. Dose fills the ring in green from the bottom; light flashes on the visor and Geiger clicks follow the dose rate. Past the suit's 250 mSv budget, moves cost more and the summit is worth two stars at most. The summit shows the dose taken.

Blue shelves are mandatory stops every 12 rows of stones on Earth and 10 on the Moon. Rest takes 2.5 seconds on Earth and 2.2 on the Moon. Completed moves, rests, timing stats and flags are saved in this browser when local storage is available.

Everest starts gently. Above 2,000 m, ordinary moves cost more energy. Above 4,000 m, get off red stones within three seconds. Above 6,000 m, pause for wind warnings and gusts. Above 8,000 m, gusts come more often and moves cost more. During a recoverable fall, tap anywhere within 1.25 seconds to catch a lower stone. Exhaustion and missed recoveries send the climber back to the previous ledge.

Reach the flag for one star, finish without falling for two, or finish without falling and time at least 90% of successful moves perfectly for three. Save a PNG postcard at the summit. The original MP3 soundtrack loops from the title screen through the expedition, with volume ducking for hazards and rest ledges. If the browser blocks audible autoplay, the first interaction starts sound (including the speaker itself). The speaker remembers the mute setting; the recording pauses when the game is paused or backgrounded. The synthesised score is a fallback, and the suit's pulse and climbing cues remain independent of the recording.

| Playable peak | Height in game | Rows of stones | Zones |
| --- | ---: | ---: | ---: |
| Mount Everest, Earth | 8,849 m | 195 | 7 |
| Mons Huygens, Moon | 5,500 m | 117 | 4 |

Route length uses summit height divided by metres per row, multiplied by each world's exposure factor and rounded up. A row usually takes two moves. Altitudes are compressed for play. Gravity sets jump duration. The atlas shows the planned campaign order, with ten future destinations dimmed. Tap after the summit story to see the atlas, then tap to fly. Tap during flight to skip it. After the Moon the return flight starts a new Everest climb.

Run locally with Node 22.12+ and `npm ci`, then `npm run dev`. Run `npm run build` to type-check and bundle.


The sky events are stylised. Satellites, meteors and storms appear on Earth. The Moon has a passing orbiter and silent surface impacts. Apparent sizes and event rates are adjusted for the game.

Run the gameplay checks with `node --experimental-strip-types --test tests/ascent.test.mjs` on Node 22.12+.

### World entry previews

Open `?entry=earth` to replay the three-second reveal at the foot of Everest without changing the expedition save. Replace `earth` with `moon`, `mars`, `mercury`, `venus`, `vesta`, `io`, `titan`, `iapetus`, `miranda`, `triton` or `pluto`. Tap to skip. With Reduce Motion enabled the scene fades in.

**Begin Ascent** plays the full reveal. Selecting a planet in the Atlas plays a one-second reveal at the saved position. Tapping below the map still launches the rover trip to the next peak. Gameplay timers wait until the reveal finishes.

The [390×844 browser captures](docs/world-entries) show each world around 70% of its route and the Earth entry in progress.
