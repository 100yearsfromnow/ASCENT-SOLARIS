// Visions in the sky, one per world, each from a real fact about it. No human or
// climber-shaped figures. Coordinates are measured in short screen edges.
// No source sampling here: the world shader supplies the underlying relief.
uniform vec2 viewport;
uniform float vision;

float stroke(vec2 p,vec2 a,vec2 b){
  vec2 d=b-a;
  return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}
float hash1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
mat2 turn(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
// 1 inside a disc of radius r, with a one-step soft edge.
float disc(vec2 p,float r){ return 1.-smoothstep(r-.006,r,length(p)); }
// 1 on a ring (an ellipse when p is squashed) of radius r and half-width w.
float ring(vec2 p,float r,float w){ return 1.-smoothstep(w*.5,w,abs(length(p)-r)); }

// Lit atmosphere, moving cloud filaments and a rolling terminator.
vec3 globe(vec3 skyColor,vec2 d,vec3 dark,vec3 day,vec3 light,float phase){
  float r=length(d), z=sqrt(max(0.,1.-r*r));
  float lat=d.y+.065*sin(7.*d.x+phase)+.035*sin(13.*d.y+phase);
  float cloud=.5+.5*sin(lat*26.+2.*sin(5.*d.x+phase)+sin(lat*49.));
  float sun=smoothstep(-.36,.62,z*.48-d.x*.72+d.y*.35);
  vec3 gas=mix(dark,mix(day,light,cloud*.65),sun);
  return mix(skyColor,gas,1.-smoothstep(.97,1.,r))+light*exp(-10.*abs(r-1.))*(.2+.65*sun);
}
vec3 apparition(vec3 ink,vec2 uv){
  if(vision<=0.) return ink;
  float t=time;
  // Centred in the open sky left of the cliff (the cliff runs up the right).
  vec2 p=(uv-vec2(.31,.72))*viewport/min(viewport.x,viewport.y);
  p+=.006*vec2(sin(p.y*39.+t),sin(p.x*31.-t*.8));
  vec3 A=palette[0],B=palette[1],C=palette[2],D=palette[3];
  float sky=smoothstep(.53,.63,uv.y)*(1.-smoothstep(.9,.98,uv.y));
  if(mode==12){
    // Pluto: the last stars retreat towards the lamp, then go out.
    vec2 v=(uv-vec2(.5,.43))*viewport/min(viewport.x,viewport.y);
    float night=smoothstep(.15,.74,length(v)+.09*sin(.52*t));
    vec2 cell=floor(v*26.);
    float seed=fract(sin(dot(cell,vec2(47.1,31.7)))*4181.);
    float star=step(.91,seed)*(1.-smoothstep(.015,.105,length(fract(v*26.)-.5)));
    float fade=smoothstep(.1,.9,.5+.5*cos(t*.47+seed*5.));
    vec3 scene=mix(ink,A+D*star*fade*(1.-.98*vision*(.5+.5*sin(.47*t))),night*.78);
    // Tombaugh Regio, foreshortened across the limb. Broken shelves and
    // drifting blue convection cells carry light out across Sputnik Planitia.
    vec2 h=(p+vec2(.085,.183))/vec2(.265,.086);
    h.y+=.19*h.x*h.x+.04*sin(12.*h.x);
    float coast=length(vec2(h.x,h.y-.53*sqrt(abs(h.x))))-.76+.04*sin(17.*h.x+6.*h.y);
    float basin=1.-smoothstep(-.08,.04,coast);
    float shelf=1.-smoothstep(.49,.54,h.y+.24*h.x*h.x+.07*sin(h.x*7.));
    float cells=abs(sin(13.*h.x+t*.19)+cos(7.*h.y+sin(9.*h.x)-t*.31));
    float cracks=exp(-6.*cells);
    vec3 ice=mix(C,D,.32+.28*breath+.21*sin(h.y*5.+h.x*4.+t*.48))+B*cracks;
    scene=mix(scene,mix(A,C,.21+.12*sin(19.*h.y)),shelf*.84);
    scene=mix(scene,ice,basin*.91)+B*.54*exp(-5.*abs(coast));
    scene+=C*.36*exp(-3.*abs(h.y-.55+.24*h.x*h.x));
    scene=globe(scene,(p-vec2(.08,.09))/.075,A,C,D,t*.12);
    return mix(ink,scene,sky*vision*farMix);
  }
  if(sky<=0.) return ink;
  vec3 scene=ink;
  if(mode==1){
    // Everest: prayer flags ride the jet stream, then melt into aurora curtains.
    float s=p.x*2.6-t*.22;
    float line=.1+.045*sin(3.1*p.x-t*.9)+.02*sin(7.*p.x+t*1.7);
    float cell=floor(s*7.), f=fract(s*7.);
    float melt=smoothstep(-.25,.45,p.x+.18*sin(t*.21));
    float drop=.04+.34*melt*melt;
    float below=(line-p.y)/drop;
    float flutter=.08*sin(t*5.+cell*1.7+below*4.);
    float flag=step(.12+flutter,f)*step(f,.86+flutter)*step(0.,below)*step(below,1.);
    float k=mod(cell,4.);
    vec3 cloth=k<1.?A:k<2.?B:k<3.?C:D;
    // Melted flags thin into vertical streaks that fade downward, like curtains.
    float streak=mix(1.,.55+.45*sin(f*31.+t*2.),melt)*(1.-below*melt);
    float fold=.6+.4*sin(f*6.+below*4.+t);
    scene=mix(ink,mix(cloth,D,.32*fold),flag*streak);
    scene+=D*exp(-abs(p.y-line)*12.)*(.16+.24*fold);
    scene=mix(scene,D,(1.-smoothstep(.0,.004,abs(p.y-line)))*(1.-melt)*.9);
  }else if(mode==2){
    // Moon: echoes of the Earth drift apart; cosmic-ray sparks strike.
    float drift=fract(t*.07);
    vec3 earths=ink;
    vec2 base=p-vec2(-.05,.06);
    // The Earth and three echoes, spreading out and fading.
    vec2 d0=base, d1=base-vec2(.16,.05)*drift, d2=base+vec2(.13,-.07)*drift, d3=base-vec2(-.04,.15)*drift;
    float e1=disc(d1,.062)*(1.-drift), e2=disc(d2,.062)*(1.-drift), e3=disc(d3,.062)*(1.-drift);
    earths=globe(ink,d0/.087,B,D,C,t*.38);
    earths=mix(earths,C,.6*max(e1*(1.-ring(d1,.062,.01)),0.));
    earths=mix(earths,D,max(ring(d1,.06,.008)*(1.-drift),max(ring(d2,.06,.008)*(1.-drift),ring(d3,.06,.008)*(1.-drift))));
    scene=earths;
    // Sparks: short bright tracks in random cells, a few at a time.
    vec2 cell=floor(p*vec2(9.,7.));
    float when=floor(t*2.5);
    float on=step(.965,hash1(cell+when));
    vec2 f=fract(p*vec2(9.,7.))-.5;
    float track=1.-smoothstep(.0,.06,abs(f.y-.6*f.x));
    scene=mix(scene,D,on*track*step(abs(f.x),.35));
  }else if(mode==3){
    // Mars: rainbow dust devils on the horizon; Phobos and Deimos whip round the sky.
    float ground=-.13;
    vec2 q=p-vec2(-.22+.04*sin(t*.3),ground);
    vec2 r=p-vec2(.26+.05*sin(t*.23+2.),ground);
    float w1=.012+.14*max(0.,q.y), w2=.01+.1*max(0.,r.y);
    float d1=abs(q.x+.03*sin(q.y*18.-t*4.))-w1, d2=abs(r.x+.025*sin(r.y*16.-t*3.6))-w2;
    float devil=max(step(d1,0.)*step(q.y,.34),step(d2,0.)*step(r.y,.26))*step(-.01,p.y-ground);
    float band=fract((p.y*16.+p.x*9.)-t*2.);
    vec3 rainbow=band<.25?A:band<.5?B:band<.75?C:D;
    float vortex=.5+.5*sin(q.y*95.-t*4.+sin(q.x*65.));
    scene=mix(ink,mix(rainbow,D,vortex*.55),devil*.78);
    scene+=B*exp(-35.*abs(min(d1,d2)))*smoothstep(0.,.08,q.y);
    // The moons: Phobos fast and low, Deimos slow and high, each with a trail.
    float ap=t*1.6, ad=t*.62;
    vec2 phobos=vec2(.38*cos(ap),.05+.12*sin(ap)), deimos=vec2(.33*cos(ad+1.),.17+.07*sin(ad+1.));
    float trail=0.;
    vec2 back=vec2(.38*cos(ap-.22),.05+.12*sin(ap-.22));
    trail=max(trail,(1.-smoothstep(.0,.006,stroke(p,phobos,back))));
    scene=mix(scene,C,trail*.7);
    scene=mix(scene,D,max(disc(p-phobos,.016),disc(p-deimos,.01)));
  }else if(mode==4){
    // Mercury: solar prominence loops arc over the cliff.
    float base=-.08;
    vec3 loops=ink;
    float glow=0.;
    vec2 q1=(p-vec2(-.18,base))*vec2(1.,1.35), q2=(p-vec2(.12,base))*vec2(1.,1.1), q3=(p-vec2(.3,base))*vec2(1.,1.6);
    float rise=.5+.5*sin(t*.4);
    float l1=ring(q1,.12+.03*rise,.012), l2=ring(q2,.17+.04*rise,.014), l3=ring(q3,.08+.02*rise,.01);
    float above=step(base,p.y);
    float flow=.6+.4*sin(atan(p.y-base,p.x)*14.-t*4.);
    glow=max(l1,max(l2,l3))*above;
    loops=mix(ink,mix(A,D,flow),glow);
    // The bright limb they rise from.
    loops=mix(loops,D,(1.-smoothstep(.0,.006,abs(p.y-base)))*.8);
    float field=min(abs(length(q1)-.12-.03*rise),abs(length(q2)-.17-.04*rise));
    scene=loops+above*(A*.48+D*flow)*exp(-42.*field)+D*.45*exp(-25.*abs(p.y-base));
  }else if(mode==5){
    // Venus: sulphuric acid rain falls in curtains and evaporates before it lands.
    float curtain=smoothstep(.1,.5,sin(p.x*5.+t*.25)+.35*sin(p.x*13.-t*.4));
    float col=floor(p.x*90.);
    float seed=hash1(vec2(col,3.));
    float drop=step(.55,seed)*step(.62,fract(p.y*7.+t*(1.4+seed)+seed*9.));
    float lands=-.08+.05*sin(p.x*3.+t*.5); // the drops are gone by here
    float fade=smoothstep(lands,lands+.16,p.y);
    scene=mix(ink,mix(C,D,seed),drop*curtain*fade*.85);
    float vapour=exp(-18.*abs(p.y-lands-.04*sin(p.x*23.-t)));
    scene+=curtain*(B*.3*fade+A*vapour*(.4+.2*sin(p.x*46.+t)));
  }else if(mode==6){
    // Vesta: rock fragments orbit a slowly rotating crater ring.
    vec2 q=turn(t*.16)*p;
    vec2 e=q*vec2(1.,2.6);
    e*=1.+.046*sin(atan(e.y,e.x)*9.+t);
    float crater=ring(e,.2,.014);
    float rim=ring(e,.2,.03)*step(0.,q.y);
    scene=mix(ink,C,rim*.5);
    scene=mix(scene,A,crater)+C*exp(-29.*abs(length(e)-.2))*.6;
    float a=atan(e.y,e.x), r=length(e);
    float speed=.6;
    float slot=(a+t*speed)/(6.2832/14.);
    float id=floor(slot), f=fract(slot)-.5;
    float rad=.27+.05*hash1(vec2(id,1.));
    float chip=step(abs(f),.11+.05*hash1(vec2(id,2.)))*step(abs(r-rad),.016);
    scene=mix(scene,mix(A,B,smoothstep(-.09,.09,f)),chip);
  }else if(mode==7){
    // Io: Jupiter's Great Red Spot opens and closes like an eye; umbrella plumes rise.
    vec2 j=p-vec2(.14,.2);
    float body=disc(j*vec2(1.,1.08),.32);
    vec3 jupiter=globe(ink,j*vec2(1.,1.08)/.32,C,A,D,t*.4);
    vec2 s=(j-vec2(-.07,-.12))*vec2(1.,1.8);
    float storm=length(s);
    float eddy=.5+.5*sin(120.*storm+atan(s.y,s.x)*2.-t*1.7);
    scene=mix(jupiter,mix(B,A,eddy*.64),body*(1.-smoothstep(.022,.105,storm)));
    // Umbrella plumes: a stem and a canopy that rains back down.
    float x=p.x+.22, h=.1+.04*breath;
    float stem=step(abs(x),.006)*step(-.14,p.y)*step(p.y,-.14+h);
    float canopy=1.-smoothstep(.0,.008,abs(p.y-(-.14+h-9.*x*x)));
    float fall=step(abs(x),.11)*step(p.y,-.14+h-9.*x*x)*step(-.14,p.y)*step(.7,fract(x*60.+t*2.));
    scene=mix(scene,D,max(stem,canopy*step(abs(x),.12))*.9);
    scene=mix(scene,B,fall*.5);
  }else if(mode==8){
    // Titan: Saturn's rings ghost through the haze; the sky is mirrored in methane lakes.
    float lake=-.11;
    vec2 q=p;
    float mirrored=step(q.y,lake);
    if(mirrored>.5){ q.y=2.*lake-q.y; q.x+=.01*sin(q.y*70.+t*2.); }
    vec2 s=q-vec2(.08,.13);
    float ghost=.45+.25*sin(t*.5+q.x*3.);
    float planet=disc(s,.07);
    vec2 e=turn(-.35)*s*vec2(1.,3.4);
    float rings=ring(e,.16,.03)*(1.-planet*step(0.,(turn(-.35)*s).y));
    vec3 saturn=mix(ink,globe(ink,s/.07,C,A,D,t*.26),ghost);
    saturn=mix(saturn,D,rings*ghost*(.6+.4*step(.5,fract(length(e)*40.))));
    scene=mix(saturn,mix(saturn,B,.35),mirrored);
    scene=mix(scene,D,(1.-smoothstep(.0,.004,abs(p.y-lake)))*.6);
  }else if(mode==9){
    // The dark hemisphere rolls into sunlight behind a luminous equatorial ridge.
    vec2 y=turn(.24*sin(t*.45))*(p-vec2(-.035,.06));
    float r=length(y*vec2(1.,3.8));
    float bands=.5+.5*cos(218.*r-t*1.6);
    scene+=mix(C,D,bands)*exp(-19.*abs(r-.28))*(.25+.42*bands);
    float divide=smoothstep(-.015,.015,y.x+.038*sin(t*.45)+.009*sin(83.*y.y));
    scene=globe(scene,y/.128,B,mix(A,B,divide),mix(A,C,divide),t*.32);
    scene+=A*exp(-180.*abs(y.y+.004*sin(56.*y.x)))*disc(y,.129);
  }else if(mode==10){
    // Miranda: Uranus rolls on its side; terrain tiles flip like cards.
    vec2 u=p-vec2(-.04,.11);
    float planet=disc(u,.1);
    vec2 v=turn(1.71+.2*sin(t*.3))*u; // 98° axial tilt, gently rolling

    float rings=ring(v*vec2(3.4,1.),.15,.02)*(1.-planet);
    scene=globe(ink,v/.1,D,B,C,t*.22);
    scene=mix(scene,D,rings);
    // Tiles near the horizon, each turning over on its own beat.
    vec2 g=(p-vec2(0.,-.12))*vec2(9.,9.);
    vec2 id=floor(g), f=fract(g)-.5;
    float spin=cos(t*1.8+hash1(id)*6.2832);
    float tile=step(abs(f.x),.42*abs(spin))*step(abs(f.y),.42)*step(p.y,-.02)*step(-.2,p.y);
    scene=mix(scene,mix(spin>0.?A:D,B,.5+.4*sin(f.y*18.+f.x*7.+t)),tile*.9)+C*tile*.14;
  }else if(mode==11){
    // Triton: nitrogen geysers rise eight kilometres, then the wind blows them sideways;
    // Neptune's storm turns overhead.
    vec2 n=p-vec2(-.18,.2);
    float neptune=disc(n,.13);
    vec2 spot=turn(t*.6)*(n-vec2(.04,-.03));
    float swirl=sin(atan(spot.y,spot.x)*2.+length(spot)*60.);
    float storm=(1.-smoothstep(.02,.035,length(spot*vec2(1.,1.6))))*step(0.,swirl);
    scene=globe(ink,n/.13,C,B,D,t*.4);
    scene=mix(scene,A,storm*neptune);
    float top=.02+.02*sin(t*.7);
    vec2 g1=p-vec2(-.12,-.15), g2=p-vec2(.02,-.15);
    float column=max(step(abs(g1.x),.005)*step(g1.y,top+.15)*step(0.,g1.y),
                     step(abs(g2.x),.004)*step(g2.y,top+.1)*step(0.,g2.y));
    float plume1=(1.-smoothstep(.0,.012,abs(g1.y-top-.15)))*step(0.,g1.x)*(1.-smoothstep(.1,.32,g1.x));
    float plume2=(1.-smoothstep(.0,.01,abs(g2.y-top-.1)))*step(0.,g2.x)*(1.-smoothstep(.06,.24,g2.x));
    float puff=.6+.4*sin(p.x*40.-t*3.);
    scene=mix(scene,D,max(column,max(plume1,plume2)*puff));
    scene+=B*puff*exp(-48.*abs(g1.y-top-.15))*smoothstep(-.02,.04,g1.x);
  }
  // Visions live in the sky and far background only, never over the wall.
  return mix(ink,scene,sky*vision*farMix);
}
