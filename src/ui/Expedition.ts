import { paths, notes, journalStats } from '../game/Branches';
import {read,store,type Difficulty} from '../game/Session';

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
  private send:(action:string)=>void;
  constructor(container:HTMLElement,send:(action:string)=>void){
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
    this.page('home','01 — 12   /   SOLAR EXPEDITION','ASCENT // SOLARIS','One climber. Twelve summits.',actions);
  }
  fork(index:number,metres:number,found:Set<string>,id:string){
    const labels=['Safe · No gaps · Less effort','Technical · 1 gap per ledge','Extreme · 2 gaps per ledge'];
    this.page('fork','ROUTE '+index+' / 3   ·   '+metres.toLocaleString('en-GB')+' M','Choose your line',
      'Reach the next ledge to find a note. More gaps mean fewer moves and higher stamina costs.',
      paths.map((path,i)=>[path,labels[i]+(found.has(id+'/'+path)?'  ✓':'  +'+(i+1))]).concat([['home','Save and return to menu']]));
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
        ['pro','Pro: place limbs · '+(this.pro?'On':'Off')],['back','Done']]);
    store('difficulty',this.difficulty);store('assist',this.assist?'yes':'no');store('pro',this.pro?'yes':'no');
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
  play(view:'brief'|'atlas'|'climb'|'none',details=''){
    this.screen='play';
    this.panel.hidden=true;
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
