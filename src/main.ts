import { Game } from './game/Game';
import { prepare, type World } from './worlds/World';
import earth from './worlds/earth.json';
import moon from './worlds/moon.json';
import mars from './worlds/mars.json';
import mercury from './worlds/mercury.json';
import venus from './worlds/venus.json';
import vesta from './worlds/vesta.json';
import io from './worlds/io.json';
import titan from './worlds/titan.json';
import iapetus from './worlds/iapetus.json';
import miranda from './worlds/miranda.json';
import triton from './worlds/triton.json';
import pluto from './worlds/pluto.json';

// The expedition, in order: home, then sunward, then out to the edge.
const worlds = [earth, moon, mars, mercury, venus, vesta, io, titan, iapetus, miranda, triton, pluto] as World[];
new Game(document.body, worlds.map(prepare)).start();
