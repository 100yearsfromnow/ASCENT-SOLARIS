// The destination is already rendered at its climbing camera. Work in units
// of screen height so circles stay round on portrait and landscape displays.
uniform int entryMode;
uniform float entryProgress;
uniform vec2 lamp;

float streak(float d,float width){return exp(-abs(d)/width);}
float wave(vec2 q){
  return .5+.25*sin(q.x+sin(q.y))+.25*cos(q.y*1.7+sin(q.x*1.3));
}

vec3 worldEntry(vec3 scene,float t){
  if(entryMode<0) return scene*smoothstep(0.,1.,t);
  vec2 scale=vec2(aspect,1.);
  vec2 q=(vUv-.5)*scale;
  float x=q.x, y=q.y, r=length(q), a=atan(y,x);
  vec3 night=vec3(.002,.004,.019), cream=vec3(1.,.89,.67);
  vec3 A=ink[0], B=ink[1], C=ink[2], D=ink[3];
  vec3 film=night;
  if(entryMode==1){
    // An undulating hem descends, then the two curtains open from the ridge.
    float fold=wave(vec2(34.*x+5.*t,4.*y-3.*t));
    float hem=.58-1.25*smoothstep(0.,.49,t)+.17*fold;
    float seam=abs(x+.033*sin(8.*y+4.*t))-(aspect*.62+.1)*smoothstep(.39,.95,t);
    float threads=.5+.5*sin(x*360.+fold*13.+y*3.);
    vec3 silk=mix(mix(C,A,fold),D,fold*fold)*(.48+threads*.52);
    silk+=B*streak(y-hem,.045)+D*.6*streak(seam,.025);
    film=mix(night,silk,smoothstep(-.03,.02,y-hem));
    film=mix(film,scene,1.-smoothstep(-.025,.02,seam+.05*(1.-smoothstep(.4,.6,t))));
  }else if(entryMode==2){
    // Earthrise and one negative exposure, slowly developing in the emulsion.
    vec2 d=(q-vec2(-.06,-.7+.88*smoothstep(.04,.53,t)))/.124;
    float z=sqrt(max(0.,1.-dot(d,d)));
    float cloud=smoothstep(.42,.73,wave(d*vec2(6.,16.)+t*3.));
    vec3 globe=mix(vec3(.02,.15,.56),A,cloud)*max(.01,.7*z-.55*d.x+.3*d.y);
    film=globe*step(length(d),1.)+vec3(.26,.58,1.)*streak(length(d)-1.,.06);
    vec3 negative=1.-clamp(scene,0.,1.);
    film=mix(film,negative,smoothstep(.39,.5,t));
    film=mix(film,scene,smoothstep(.52,.95,t));
  }else if(entryMode==3){
    float cloud=wave(vec2(x*13.-17.*t,y*24.+3.*t));
    float dust=x+.17*cloud+.46-1.1*t;
    vec2 sun=q-vec2(-.09,.07);
    vec3 sunset=scene+vec3(.09,.28,1.)*exp(-10.*length(sun))+cream*(1.-smoothstep(.029,.033,length(sun)));
    film=mix(sunset,mix(A,vec3(.94,.21,.055),cloud)*(.5+.5*wave(vec2(x*7.-26.*t,y*92.))),smoothstep(-.09,.05,dust));
  }else if(entryMode==4){
    float rise=sin(3.141593*t);
    vec2 d=q-vec2(0.,-.3+.42*rise);
    float limb=length(d)-.21;
    float petal=.5+.5*cos(12.*atan(d.y,d.x)+3.*sin(length(d)*18.-rise*5.));
    film=mix(C,scene,smoothstep(.55,.94,t));
    film+=mix(B,D,petal)*streak(limb,.03+.18*petal)*rise;
    film=mix(film,mix(A,cream,petal*.6),1.-smoothstep(-.003,.003,limb));
    film=mix(film,night,1.-smoothstep(-.1,-.094,y));
    film+=A*streak(y+.1,.009);
  }else if(entryMode==5){
    vec2 flow=vec2(15.*x+3.*t,9.*y-4.*t);
    float oil=wave(flow);
    float edge=abs(x)+.12*oil-(aspect*.6+.18)*smoothstep(.09,.97,t);
    vec3 glass=.46+.44*cos(18.*oil+vec3(1.,3.,5.)+3.*t);
    vec3 lens=texture2D(current,vUv+.055*sin(flow+oil*5.)).rgb;
    film=mix(scene,mix(lens,mix(glass,mix(D,B,oil),.56),.77),smoothstep(-.025,.025,edge));
    film+=cream*.8*streak(edge,.009);
  }else if(entryMode==6){
    // Staggered triangular rock plates fly in from opposite sides. At lock
    // their source coordinates coincide exactly with the cliff underneath.
    float row=floor(vUv.y*10.);
    float side=mod(row,2.)*2.-1.;
    float delay=.31*hash(row+7.);
    float fly=1.-smoothstep(delay,.61+delay,t);
    vec2 uv=vUv+vec2(side*fly,0.);
    // Each fractured row slides in on its own axis, then settles flush.
    uv.x+=fly*.38*(fract(uv.y*10.)-.5);
    vec2 tile=fract(uv*vec2(4.,10.));
    float diagonal=tile.x+tile.y-1.;
    float gap=min(min(tile.x,1.-tile.x),min(tile.y,1.-tile.y));
    gap=min(gap,abs(diagonal)*.7)-.14*fly;
    vec3 plate=texture2D(current,clamp(uv,0.,1.)).rgb;
    plate=mix(plate,diagonal>0.?C:B,fly*.68)+A*streak(gap,.012)*fly;
    film=mix(night,plate,step(0.,gap)*step(0.,uv.x)*step(uv.x,1.));
  }else if(entryMode==7){
    float h=y+.27;
    float jet=.74*sin(3.14159*t)-h-6.*x*x;
    float fountain=streak(jet,.028)+streak(x,.016+.06*max(h,0.))*step(0.,jet);
    float wavefront=r-.68*t+.024*cos(12.*a+t*2.);
    // Two luminous fronts, each passing a pixel only once.
    float petals=streak(wavefront,.015)+.65*streak(wavefront+.135,.012);
    film=mix(scene,C,smoothstep(-.15,.04,wavefront));
    film+=mix(B,A,petals)*petals+mix(B,D,t)*fountain*smoothstep(0.,.05,h);
  }else if(entryMode==8){
    float mist=wave(vec2(x*12.,y*17.-26.*t));
    vec2 uv=vUv+vec2(0.,.28*(1.-t)*(1.-t));
    film=mix(texture2D(current,uv).rgb,mix(C,A,mist),1.-smoothstep(.12,.98,t));
    float col=floor((x+.13*y)*230.);
    float rain=fract(y*6.+t*(3.+hash(col)*3.)+hash(col)*12.);
    film+=D*.48*step(.78,hash(col))*smoothstep(.76,1.,rain);
  }else if(entryMode==9){
    float side=sign(x+.012*floor(4.*sin(y*22.)));
    float slide=1.-smoothstep(.04,.67,t);
    vec2 uv=vUv-vec2(side*slide*.5,side*slide*.23);
    vec3 halfImage=texture2D(current,clamp(uv,0.,1.)).rgb;
    film=mix(halfImage,side<0.?B:A,.88*(1.-smoothstep(.56,.92,t)));
    if(abs(x)<slide*aspect*.5) film=night;
    film+=C*streak(x,.006)*streak(t-.67,.085);
  }else if(entryMode==10){
    vec2 grid=vec2(5.,10.), cell=floor(vUv*grid), f=fract(vUv*grid)-.5;
    float flip=smoothstep(0.,.46,t-.035*cell.y-.16*hash(cell.x+9.*cell.y));
    float width=-cos(3.14159*flip);
    f.x/=max(.001,abs(width));
    f.y*=1.+.34*f.x*sin(3.14159*flip);
    vec3 face=texture2D(current,(cell+f+.5)/grid).rgb;
    vec3 back=mix(D,A,.3+.24*cos(14.*(f.x+f.y)+cell.y));
    film=mix(night,width>0.?face:back,step(max(abs(f.x),abs(f.y)),.5));
  }else if(entryMode==11){
    vec2 d=q+vec2(.04,.19);
    float angle=atan(d.y,d.x);
    float sector=floor(angle*3.5);
    float split=smoothstep(.32,.94,t)*(.39+.52*hash(sector));
    float crack=min(abs(fract(angle*3.5)-.5)*length(d),abs(length(d)-.23-.05*sin(sector)));
    float gap=length(d)-split;
    vec3 ice=mix(C,B,wave((d-normalize(d+.0001)*split)*19.))*.66+D*streak(crack,.004);
    film=mix(scene,ice,smoothstep(-.01,.01,gap)*smoothstep(split*.04,split*.04+.002,crack));
    float jet=abs(mod(x+.07,.14)-.07);
    film+=D*streak(jet,.005+.023*max(d.y,0.))*smoothstep(-.02,.05,d.y)*(1.-smoothstep(.0,.13,d.y-.52*sin(t*4.)));
  }else if(entryMode==12){
    vec2 d=(vUv-lamp)*scale;
    float radius=length(d);
    float on=smoothstep(.19,.225,t);
    float front=.98*smoothstep(.23,1.,t);
    float vein=abs(sin(d.x*46.+sin(d.y*32.)+d.y*17.)+sin(d.y*29.+sin(d.x*17.)));
    float beam=exp(-radius*10.)+smoothstep(.89,.98,dot(normalize(d+.0001),vec2(.32,.947)))*exp(-radius*2.);
    film=on*(scene*max(beam,1.-smoothstep(front,front+.09,radius))+cream*streak(radius,.02));
    film+=on*(B*exp(-vein*9.)+C*.33)*streak(radius-front,.092);
  }
  return mix(film,scene,smoothstep(.78,1.,t));
}
