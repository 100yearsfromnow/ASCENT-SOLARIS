import { Game } from './game/Game';
import earth from './worlds/earth.json';
import type { World } from './worlds/World';

new Game(document.body, earth as World).start();
