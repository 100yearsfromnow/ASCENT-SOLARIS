import './ui/session.css';
import { CREAM, NIGHT, markUrl } from './ui/brand';
import { Game } from './game/Game';
import { trips } from './worlds/tripPresets';
import type { World } from './worlds/World';

document.documentElement.style.setProperty("--cream",CREAM);
document.documentElement.style.setProperty("--night",NIGHT);
document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content=NIGHT;
document.querySelector<HTMLLinkElement>("link[rel=icon]")!.href=markUrl();
const files=import.meta.glob<World>('./worlds/*.json',{eager:true,import:'default'});
const worlds=Object.keys(trips).map(id=>files['./worlds/'+id+'.json']);
new Game(document.body,worlds).start();
