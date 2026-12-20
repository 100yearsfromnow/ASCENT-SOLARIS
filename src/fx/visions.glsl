// Fictional apparitions. Coordinates are measured in short screen edges.
// No source sampling here: the world shader supplies the underlying relief.
uniform vec2 viewport;
uniform float vision;

float stroke(vec2 p,vec2 a,vec2 b){
  vec2 d=b-a;
  return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}

// Signed silhouette of a helmet, pack, rope and alternating reaches.
float wanderer(vec2 p,float phase){
  float stride=sin(phase);
  p.y-=.08*cos(phase*2.);
  float d=length(p-vec2(0.,.59))-.235;
  d=min(d,stroke(p,vec2(0.,.26),vec2(.06,-.24))-.24);
  d=min(d,stroke(p,vec2(-.24,.26),vec2(-.24,-.19))-.105);
  float side=sign(p.x);
  vec2 q=vec2(abs(p.x),p.y);
  vec2 knee=vec2(.42,-.53-.18*side*stride);
  vec2 elbow=vec2(.47,.33+.24*side*stride);
  d=min(d,stroke(q,vec2(.12,-.25),knee)-.1);
  d=min(d,stroke(q,knee,vec2(.29,-.88-.23*side*stride))-.085);
  d=min(d,stroke(q,vec2(.15,.25),elbow)-.085);
  d=min(d,stroke(q,elbow,vec2(.37,.72+.32*side*stride))-.074);
  return min(d,abs(p.x-.14*sin(4.*p.y+phase))-.014+max(0.,p.y+.26));
}

vec3 apparition(vec3 ink,vec2 uv){
  if(vision<=0.) return ink;
  float t=time;
  vec2 p=(uv-vec2(.5,.735))*viewport/min(viewport.x,viewport.y);
  vec3 A=palette[0],B=palette[1],C=palette[2],D=palette[3];
  if(mode==12){
    // Pluto: the last stars retreat towards the lamp, then go out.
    vec2 v=(uv-vec2(.5,.43))*viewport/min(viewport.x,viewport.y);
    float night=smoothstep(.15,.74,length(v)+.09*sin(.52*t));
    vec2 cell=floor(v*26.);
    float seed=fract(sin(dot(cell,vec2(47.1,31.7)))*4181.);
    float star=step(.91,seed)*(1.-smoothstep(.015,.105,length(fract(v*26.)-.5)));
    float fade=smoothstep(.1,.9,.5+.5*cos(t*.47+seed*5.));
    return mix(ink,A+D*star*fade*(1.-.98*vision*(.5+.5*sin(.47*t))),night*vision*.78*farMix);
  }
  float sky=smoothstep(.53,.63,uv.y)*(1.-smoothstep(.86,.96,uv.y));
  if(sky<=0.) return ink;
  vec3 scene=ink;
  if(mode==1){
    // Everest: a roped party appears between curtains of spindrift.
    float lane=clamp(floor((p.x+.45)/.3),0.,2.);
    vec2 q=vec2(p.x-.3*(lane-1.),p.y-.065*(lane-1.));
    q.y-=.034*sin(t*.91+lane);
    float d=wanderer(q/(.078+.012*lane),t*2.+lane);
    float snow=.56+.44*sin(p.y*25.+p.x*8.+t*1.38);
    scene=mix(ink,mix(C,D,smoothstep(-.08,.02,d)),(1.-smoothstep(.02,.08,d))*snow);
  }else if(mode==2){
    // Moon: an unattached shadow climbs at its own pace.
    p.x-=.24*sin(t*.43);
    p.y-=.085*sin(.73*t);
    float d=wanderer(p/.154,t*3.1);
    scene=mix(ink,mix(B,A,smoothstep(-.04,.0,d)),1.-smoothstep(.015,.055,d));
  }else if(mode==3){
    // Mars: stepped towers and lit windows rise from a dust front.
    float u=p.x*17.+.6*sin(t*.32);
    float x=abs(fract(u)-.5);
    float h=.075+.21*fract(sin(floor(u)*24.3)*275.);
    float y=p.y+.16+.042*sin(p.x*7.+t);
    float roof=h-.032*floor(x*6.);
    float city=step(x,.46)*step(y,roof)*smoothstep(-.01,.1,y);
    float windows=step(.69,fract(y*54.))*step(.62,fract(x*7.));
    scene=mix(ink,mix(A,D,max(windows,step(roof-.009,y))),city);
  }else if(mode==4){
    // Mercury: a corona of staring suns around a larger, blinking iris.
    float r=length(p);
    float angle=atan(p.y,p.x+.00001)+.24*sin(t);
    vec2 q=r<.141 ? p/.14 : vec2(fract(angle*1.909859+.5)-.5,r-.204)*vec2(2.,16.);
    float lid=.08+.57*smoothstep(.0,.24,abs(sin(t*.83)));
    float shape=abs(q.y)/lid+q.x*q.x;
    float pupil=length(q-vec2(.21*sin(t),0.));
    scene=mix(ink,mix(C,mix(D,A,smoothstep(.24,.36,pupil)),smoothstep(.12,.17,pupil)),1.-smoothstep(.91,1.,shape));
  }else if(mode==5){
    // Venus: the mountain inflates, slumps and runs into molten rivulets.
    float x=p.x+.017*sin(p.y*25.+t);
    float ridge=.14+.073*breath-abs(x)*.72+.026*sin(x*45.+t);
    float melt=pow(.5+.5*cos(x*63.+2.*sin(x*17.+t)),5.);
    float y=p.y-ridge+.17*melt*(.5+.5*sin(t*1.6));
    scene=mix(ink,D,.64*(1.-smoothstep(-.18,.0,y)));
    scene=mix(scene,mix(A,B,breath),1.-smoothstep(.004,.024,abs(y)));
  }else if(mode==6){
    // Vesta: fragments fly apart and weld themselves into a broken sphere.
    float phase=.5+.5*cos(.96*t);
    vec2 q=p/(.21+.16*phase);
    vec2 tile=floor(q*4.+.5);
    float seed=fract(sin(dot(tile,vec2(4.2,33.)))*176.);
    vec2 chip=abs(q*4.-tile);
    float edge=max(max(chip.x,chip.y),.63*(chip.x+chip.y));
    float size=.495-phase*(.18+.21*seed);
    float body=step(edge,size)*step(length(q),1.+.07*seed);
    scene=mix(ink,mix(mix(B,C,seed),A,step(size-.045,edge)),body);
  }else if(mode==7){
    // Io: ballistic sulphur fountains launched on the suit pulse.
    float x=abs(p.x);
    float hot=breath*breath;
    float arc=.19+.14*hot-7.*(x-.17)*(x-.17);
    float plume=abs(p.y+.14-arc+.018*sin(x*82.-t*6.));
    float fire=1.-smoothstep(.004,.022+.05*hot,plume);
    float smoke=1.-smoothstep(.02,.11,plume);
    scene=mix(ink,C,.89*smoke);
    scene=mix(scene,mix(D,A,hot),fire);
    float ejecta=abs(p.y+.102-arc+.03*sin(28.*x-t*2.));
    scene=mix(scene,D,step(ejecta,.008)*step(.54,fract(x*49.-t*1.4)));
  }else if(mode==8){
    // Titan: a vast body and a trailing fluke beneath a liquid surface.
    p.y+=.016*sin(31.*p.x-t*2.);
    float surface=p.y-.12;
    p.x-=.32*sin(t*.48);
    p.y+=.045*sin(p.x*10.+t*2.);
    float body=length(p*vec2(3.3,10.));
    float tail=abs(p.y)-.86*(-p.x-.26);
    float animal=min(body-1.,max(tail,-p.x-.41));
    scene=mix(ink,B,.36*step(surface,0.));
    scene=mix(scene,C,1.-smoothstep(.0,.009,animal));
    scene=mix(scene,D,1.-smoothstep(.006,.014,length(p-vec2(.19,.024))));
    scene=mix(scene,D,1.-smoothstep(.002,.009,abs(surface)));
  }else if(mode==9){
    // Iapetus: paired eclipses exchange their illuminated halves.
    float side=sign(p.x);
    p.x=abs(p.x)-.173;
    float r=length(p);
    float terminator=side*(p.x+.15*sin(t)*sqrt(max(0.,1.-r*r/.021)));
    vec3 face=mix(A,B,smoothstep(-.003,.003,terminator));
    scene=mix(ink,mix(face,side>0.?C:D,step(.139,r)),1.-smoothstep(.144,.15,r));
  }else if(mode==10){
    // Miranda: four stair flights climb endlessly around an empty centre.
    float a=atan(p.y,p.x+.00001)+.13*sin(t*.57);
    float sector=mod(a+.785398,1.570796)-.785398;
    vec2 q=length(p)*vec2(cos(sector),sin(sector));
    float tread=fract(q.y*33.-t*1.6);
    float edge=abs(q.x-.167-.025*tread);
    vec3 stair=mix(B,D,.75*tread);
    scene=mix(ink,mix(stair,C,step(.85,tread)),1.-smoothstep(.046,.05,edge));
  }else if(mode==11){
    // Triton: ice doubles descend through the shards in reverse.
    p.x=abs(p.x)-.214;
    p.y+=.13*sin(.87*t)+.016*floor(p.x*32.+t);
    float d=wanderer(p/.123,-t*3.);
    scene=mix(ink,mix(C,D,smoothstep(-.15,.01,d)),1.-smoothstep(.02,.07,d));
  }
  // Visions live in the sky and far background only, never over the wall.
  return mix(ink,scene,sky*vision*farMix);
}
