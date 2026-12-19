import { CREAM, NIGHT, markUrl } from './ui/brand';
import { Game } from './game/Game';
import earth from './worlds/earth.json';
import moon from './worlds/moon.json';
import type { World } from './worlds/World';

document.documentElement.style.setProperty("--cream",CREAM);
document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content=NIGHT;
document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href=markUrl();
new Game(document.body, [earth, moon] as World[]).start();
