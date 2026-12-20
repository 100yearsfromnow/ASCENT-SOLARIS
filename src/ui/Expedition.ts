import { paths, notes, journalStats, routes } from '../game/Branches';
import {read,store,type Difficulty} from '../game/Session';
import { drawMark } from './brand';
import { stickers } from './Sticker';
import { Wipe, type WipeKind } from './Wipe';
import { QUALITIES, type QualitySetting } from '../fx/Quality';

type Screen='fork'|'journal'|'home'|'intro'|'settings'|'pause'|'confirm'|'report'|'training'|'play';
const lines=[
  'I spent my life climbing mountains.',
  'I thought the highest point on Earth would be enough.',
  'I was wrong.',
  'There are mountains beyond our sky.'
];

export class Expedition {
  screen:Screen='home';
  difficulty:Difficulty='Standard';
  assist=read('assist')==='yes';
  /** Pro: drag a hand or boot onto a stone; stone kinds and balance matter. Off by default. */
  pro=read('pro')==='yes';
  intro=0;
  private panel=document.createElement('section');
  private controls=document.createElement('aside');
  private status=document.createElement('div');
  private line=-1;
  private back:Screen='home';
  /** The logo mark above the home title: it breathes, orbited by its ring. */
  private readonly mark=document.createElement('canvas');
  private turn=0;
  private send:(action:string)=>void;
  /** Every change of screen peels away in a trip wipe. */
  readonly wipe:Wipe;
  /**
   * A change of 3D view (atlas, rover, briefing, climb): both screens are rendered
   * and blended in one shader by the renderer; this hands it the wipe to use.
   */
  onView?:(kind:WipeKind)=>void;
  /** Internal resolution: Auto (a 2-second benchmark), Low 270, Medium 480 or High. */
  quality:QualitySetting=(QUALITIES as readonly string[]).includes(read('quality')??'')?read('quality') as QualitySetting:'auto';
  constructor(container:HTMLElement,send:(action:string)=>void){
    this.wipe=new Wipe(container);
    this.send=send;
    const d=read('difficulty');
    if(d==='Relaxed'||d==='Extreme') this.difficulty=d;
    this.panel.className='expedition';
    this.controls.className='session-controls';
    this.status.className='streak';
    for(const node of [this.panel,this.controls]){
      node.onclick=e=>{
        const action=(e.target as HTMLElement).closest('button')?.dataset.action;
        if(action) this.send(action);
      };
    }
    container.append(this.panel,this.controls,this.status);
    stickers(this.panel,this.controls);
  }
  private button(action:string,text:string){
    const b=document.createElement('button');
    b.dataset.action=action;
    const span=document.createElement('span');
    span.textContent=text;
    b.append(span);
    return b;
  }
  private page(screen:Screen,kicker:string,title:string,copy:string,actions:string[][]){
    if(screen!==this.screen || this.panel.hidden) this.wipe.play();
    this.screen=screen;
    this.controls.replaceChildren();
    this.status.hidden=true;
    this.panel.hidden=false;
    this.panel.dataset.page=screen;
    const tag=document.createElement('small'), heading=document.createElement('h1'), body=document.createElement('p');
    tag.textContent=kicker;heading.textContent=title;body.textContent=copy;
    const nav=document.createElement('nav');
    for(const [key,label] of actions) nav.append(this.button(key,label));
    this.panel.replaceChildren(tag,heading,body,nav);
  }
  home(){
    const saved=read('active');
    const actions=[['start','Start expedition']];
    if(saved) actions.push(['continue','Continue · '+saved]);
    actions.push(['journal','Expedition journal'],['atlas','Solar atlas'],['daily','Daily summit'],['train','Training'],['settings','Settings']);
    this.page('home','MISSION LOG   /   04:17 UTC','ASCENT // SOLARIS','Six years after the expedition disappeared, a signal came from Pluto. I recognised my own voice.',actions);
    this.mark.className='home-mark';
    this.mark.width=this.mark.height=96;
    this.mark.setAttribute('aria-hidden','true');
    this.panel.querySelector('h1')!.before(this.mark);
    this.tick(0,false);
  }
  /** Each frame: turn the home mark's ring. */
  tick(dt:number,vivid:boolean){
    if(this.screen!=='home' || this.panel.hidden) return;
    if(vivid) this.turn+=dt*1.3;
    const c=this.mark.getContext('2d')!;
    c.clearRect(0,0,96,96);
    drawMark(c,48,48,96,vivid?this.turn:0);
  }
  /** Three big icon buttons: one, two or three gap symbols, the line's name, its stamina cost as pips. */
  fork(index:number,metres:number,found:Set<string>,id:string){
    this.page('fork','ROUTE '+index+' / 3   ·   '+metres.toLocaleString('en-GB')+' M','',
      '',[['home','Save and return to menu']]);
    this.panel.querySelector('h1')!.remove();
    this.panel.querySelector('p')!.remove();
    const lines=document.createElement('div');
    lines.className='lines';
    const svg='http://www.w3.org/2000/svg';
    paths.forEach((path,i)=>{
      const b=document.createElement('button');
      b.dataset.action=path;
      const cost=Math.round(routes[path].cost*3);
      const note=found.has(id+'/'+path);
      b.setAttribute('aria-label',path+', stamina cost '+cost+' of 4'+(note?', note found':''));
      const icon=document.createElementNS(svg,'svg');
      icon.setAttribute('viewBox','0 0 '+(i+1)*22+' 16');
      icon.setAttribute('aria-hidden','true');
      for(let g=0;g<=i;g++){ // a gap: two slabs and the leap over it
        const x=g*22;
        icon.insertAdjacentHTML('beforeend','<rect x="'+(x+1)+'" y="8" width="7" height="8"/><rect x="'+(x+14)+'" y="8" width="7" height="8"/>'+
          '<path d="M'+(x+5)+' 7 Q'+(x+11)+' -1 '+(x+17)+' 7" fill="none" stroke-width="1.6"/>');
      }
      const name=document.createElement('b');
      name.textContent=path.toUpperCase();
      const pips=document.createElement('i');
      pips.setAttribute('aria-hidden','true');
      for(let k=0;k<4;k++){ const pip=document.createElement('u'); if(k<cost) pip.className='on'; pips.append(pip); }
      const face=document.createElement('span');
      face.append(icon,name,pips);
      if(note){ const tick=document.createElement('small'); tick.textContent='✓'; face.append(tick); }
      b.append(face);
      lines.append(b);
    });
    this.panel.querySelector('nav')!.before(lines);
  }
  journal(id:string,world:string,found:Set<string>){
    const {rank,points}=journalStats(found);
    const entries=paths.map((path,i)=>path.toUpperCase()+'   /   '+(found.has(id+'/'+path)?'+'+(i+1)+'\n'+notes[id][i]:'Undiscovered'));
    this.page('journal',rank+'  ·  '+points+' / 72 PTS  ·  '+found.size+' / 36',world,
      entries.join('\n\n'),[['previous','‹ Previous'],['next','Next ›'],['home','Main menu']]);
  }
  film(){
    this.intro=0;this.line=-1;
    this.page('intro','TRANSMISSION    /    01','','',[['skip','Skip intro']]);
    this.advance(0);
  }
  advance(dt:number){
    this.intro=Math.min(1,this.intro+dt/11);
    const i=Math.min(3,Math.floor(this.intro*4));
    if(i!==this.line){
      this.line=i;
      const p=this.panel.querySelector('p')!;
      p.textContent=lines[i];
      if(!document.body.classList.contains('quiet')) p.animate([{opacity:0},{opacity:1}],550);
    }
    if(this.intro>=1) this.send('skip');
  }
  settings(){
    if(this.screen!=='settings') this.back=this.screen;
    this.page('settings','PREFERENCES','Settings',
      'Use the speaker above to mute sound.\n'+
      (this.assist?'Assistance braces and clears gaps with a tap.':
      this.difficulty==='Extreme'?'Missed leaps can cause falls.':this.difficulty==='Relaxed'?'Leap at any time. Longer catches.':'Wide leap timing. Misses allow a retry.'),
      [['difficulty','Difficulty · '+this.difficulty],['assist','Assistance · '+(this.assist?'On':'Off')],
        ['pro','Pro: place limbs · '+(this.pro?'On':'Off')],
        ['quality','Resolution · '+{auto:'Auto',low:'Low 270',medium:'Medium 480',high:'High'}[this.quality]],['back','Done']]);
    store('difficulty',this.difficulty);store('assist',this.assist?'yes':'no');store('pro',this.pro?'yes':'no');store('quality',this.quality);
  }
  get fromPause(){return this.back==='pause';}
  pause(daily:boolean,training:boolean){
    const actions=[['resume','Resume']];
    if(!daily && !training) actions.push(['restart','Restart at checkpoint']);
    if(!daily) actions.push(['settings','Settings']);
    actions.push(['home','Return to menu']);
    if(!daily && !training) actions.push(['confirm','Abandon climb']);
    this.page('pause','SESSION PAUSED','Take a breath',daily?'Daily summit · Standard rules':training?'Training · No penalties':'Your last settled move is saved.',actions);
  }
  confirm(){
    this.page('confirm','RESET ROUTE','Abandon climb?','This clears progress on this mountain. Your flags and records stay safe.',[['resume','Keep climbing'],['abandon','Clear this climb']]);
  }
  training(){
    this.page('training','TRAINING COMPLETE','Ready to climb','You climbed, braced, leapt and caught a fall.',[['start','Start expedition'],['home','Return to menu']]);
  }
  report(name:string,text:string,postcard:string,filename:string){
    this.page('report','EXPEDITION REPORT',name,text,[['atlas','Solar atlas'],['home','Main menu']]);
    if(postcard){
      const a=document.createElement('a');
      a.href=postcard;a.download=filename;a.textContent='Save summit postcard ↓';
      this.panel.append(a);
    }
  }
  play(view:'brief'|'atlas'|'climb'|'none',details='',wipe=true){
    const was=this.screen==='play'?this.controls.dataset.view:this.screen;
    // Briefing to climb is a fractal zoom into the plinth mountain.
    if(wipe && was!==view && !(was==='climb' && view==='none')){
      const kind=was==='brief' && view==='climb'?'zoom':this.wipe.nextKind();
      if(this.onView){ if(!this.wipe.still) this.onView(kind); }
      else this.wipe.play(kind);
    }
    this.screen='play';
    this.panel.hidden=true;
    this.panel.replaceChildren(); // its words stop wobbling off screen
    this.status.hidden=view!=='climb';
    this.controls.dataset.view=view;
    this.controls.replaceChildren();
    if(view==='none') return;
    this.controls.append(view==='climb'?this.button('pause','Ⅱ Pause'):this.button('home','‹ Menu'));
    if(view==='brief'){
      const info=document.createElement('div');
      info.textContent=details;
      this.controls.append(info,this.button('begin','Begin ascent ↑'));
    }
  }
  badge(text:string){
    if(this.status.textContent!==text) this.status.textContent=text;
  }
}
