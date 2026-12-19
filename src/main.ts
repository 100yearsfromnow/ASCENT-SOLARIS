import { Game } from './game/Game';
import earth from './worlds/earth.json';
import moon from './worlds/moon.json';
import type { World } from './worlds/World';

new Game(document.body, [earth, moon] as World[]).start();
