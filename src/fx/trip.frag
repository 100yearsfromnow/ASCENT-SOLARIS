#include <packing>
uniform sampler2D source;
uniform sampler2D depthMap;
uniform float cameraNear, cameraFar;
uniform vec3 palette[4];
// The palette sorted dark to light: the wall's tint follows the rock's own shading.
uniform vec3 ramp[4];
uniform int mode;
// Trip levels for the current stage (src/fx/Trip.ts), all 0..1.
uniform float tint, warp, ripple, pulse, spike;
uniform float cometAge, time, breath, gust, shadowFlip, flash;
// viewport (internal pixels) is declared with the visions.
// The climber and the next hold, in uv: the trip fades to 35% around them.
uniform vec2 clearA, clearB;
// Camera to climber, metres: rock nearer than this plus a margin is the wall.
uniform float wallDepth;
// Internal pixels per art pixel: the bubble keeps its art size at every resolution.
uniform float pixelScale;
// Moments (src/fx/Moments.ts), 0 when idle: the fall rewind's tape level and its one
// gated negative frame, the rest exhale's and the bloom's travelling fronts.
uniform float rewind, negFlash, exhale, bloom;
uniform vec2 bloomAt;
varying vec2 vUv;
// 0 on the wall the climber is on, 1 for the sky and far background.
float farMix;
#include <visions>
#include <spectacle>

float brightness(vec3 c) {
  return sqrt(max(0.,dot(c,vec3(.2126,.7152,.0722))));
}
float bayer(vec2 p) {
  vec2 b=mod(floor(p),2.);
  return 2.*abs(b.x-b.y)+b.y;
}
// Base + three offsets at most (gust). Other modes use at most one offset.
float shifted(vec2 p){ return brightness(texture2D(source,p).rgb); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
// The palette as a dark-to-light ramp, rescaled to the source's luminance so the
// rock's light and dark shape survives any tint.
vec3 toned(vec3 raw,float l){
  float x=clamp(l,0.,1.)*3.;
  vec3 c=x<1.?mix(ramp[0],ramp[1],x):x<2.?mix(ramp[1],ramp[2],x-1.):mix(ramp[2],ramp[3],x-2.);
  return mix(c,c*(luma(raw)+.02)/(luma(c)+.02),.85);
}
void main(){
  float viewZ=-perspectiveDepthToViewZ(texture2D(depthMap,vUv).x,cameraNear,cameraFar);
  farMix=smoothstep(wallDepth+10.,wallDepth+42.,viewZ);
  // A clarity bubble about 24 internal pixels round the climber and the next hold.
  vec2 px=vUv*viewport;
  float bubble=max(1.-smoothstep(14.,24.,length(px-clearA*viewport)/pixelScale),1.-smoothstep(14.,24.,length(px-clearB*viewport)/pixelScale));
  float strength=1.-.65*bubble;
  // The wall only ripples, on the beat, by at most about one internal pixel.
  vec2 p=vUv;
  p.x+=.0034*strength*min(1.,ripple*pulse+.5*spike)*(1.-farMix)*sin(46.*p.y-time*3.);
  // Rewind: VHS tear, a few bands slip sideways and roll upward.
  if(rewind>0.){
    float band=floor(vUv.y*18.+time*9.);
    float slip=fract(sin(band*91.7)*4375.)-.5;
    p.x+=rewind*.05*slip*step(.55,fract(band*.37));
  }
  vec3 raw=texture2D(source,p).rgb;
  // Reverse phosphor: the trails run back toward where the light came from.
  if(rewind>0.) raw=vec3(texture2D(source,p+vec2(.012*rewind,0.)).r,raw.g,texture2D(source,p-vec2(.012*rewind,.004*rewind)).b);
  float l=brightness(raw);
  vec3 tone=toned(raw,l);
  vec3 wall=mix(raw,tone,min(.7,tint+.25*spike)); // capped: the holds stay readable at PEAK
  vec3 ink;
  float t=time;
  float k=spike; // the hazard omen: each world's own effect spikes in its own way
  if(mode==1){
    // Everest: the bands bend before a gust.
    float wind=sin(19.*p.y+t*2.7+sin(p.x*7.-t))+0.4*cos(43.*p.y-t*4.);
    float bend=wind*(.025+.06*gust+.09*k)+.02*breath;
    float wave=sin(32.*(p.y+bend)+5.*l-t*3.);
    vec3 band=mix(palette[0],palette[1],smoothstep(-.55,.55,wave));
    ink=mix(palette[2],band,smoothstep(.03,.63,l+.13*wave));
    float ribbon=p.y-.79-.08*sin(p.x*8.+t*1.7)-.035*sin(p.x*22.-t*3.);
    float curtain=.56+.44*sin(105.*p.x+8.*wind+t*4.);
    ink=mix(ink,palette[3],(1.-smoothstep(.0,.12+.07*curtain,abs(ribbon)))*(.5+.5*curtain));
    if(gust>0.){
      vec2 d=vec2(.022+.013*wind,.002)*gust;
      float echo=shifted(p-d)
                +.65*shifted(p-2.*d)
                +.35*shifted(p-3.*d);
      ink+=palette[3]*gust*max(0.,echo-2.*l);
    }
    ink+=vec3(.42)*smoothstep(.65,1.,l);
  } else if(mode==2){
    float front=sin(8.*p.y+3.*sin(4.*p.x+t)-1.7*t-4.*k);
    float burn=smoothstep(.27,.31,l+.12*front+.05*breath);
    float negative=mix(burn,1.-burn,smoothstep(.3,.38,front));
    vec3 dark=mix(palette[1],palette[3],smoothstep(.04,.5,l));
    ink=mix(dark,mix(palette[0],palette[2],burn),negative);
    float ray=abs(fract(p.y+.57*p.x-.81*t)-.5);
    float head=fract(1.6*t);
    float spark=(1.-smoothstep(.001,.005,ray))*(1.-smoothstep(.0,.22,abs(p.x-head)));
    ink=mix(ink,vec3(1.),spark);
  } else if(mode>=3 && mode<=12){
    // The phenomena are deliberately impossible visions. Keep the underlying relief.
    vec2 q=(p-vec2(.5,.68))*vec2(.62,1.);
    float r=length(q), a=atan(q.y,q.x+.00001);
    vec3 A=palette[0], B=palette[1], C=palette[2], D=palette[3];
    float relief=smoothstep(.08,.84,l);
    if(mode==3){
      // Mars: blue sunset refracted into rings by red dust.
      float dust=fract(sin(dot(floor(gl_FragCoord.xy/pixelScale)+floor(t*14.),vec2(12.9,78.2)))*4375.);
      float storm=min(1.,smoothstep(.1,.96,sin(11.*p.y+2.*t+3.*p.x))+.8*k); // the dust front surges
      float rings=smoothstep(.1,.85,sin(132.*r-5.*t+3.*storm*dust));
      float ghost=shifted(p+.021*vec2(cos(t*3.),sin(t*3.)));
      ink=mix(A,B,relief+storm*dust*.32)+C*abs(l-ghost)*2.;
      ink=mix(ink,D,(.45+.55*rings)*(1.-smoothstep(.09,.37,r)));
      // Blink two dust hollows out of the ridge. Their pupils track the wind.
      vec2 eye=vec2(abs(p.x-.5)-.23,p.y-.57);
      float lid=max(.002,.036*smoothstep(.0,.18,abs(sin(t*.91))));
      float shape=1.-smoothstep(.85,1.,abs(eye.y)/lid+pow(abs(eye.x)/.13,2.));
      float pupil=length((eye-vec2(.04*sin(t),0.))*vec2(.54,1.));
      ink=mix(ink,mix(A,D,smoothstep(.009,.022,pupil)),shape*(1.-storm)*.8);
    } else if(mode==4){
      // Mercury: the solar corona stalls, then reverses.
      float spin=.7*sin(t*1.6)-.18*t-1.6*k; // the corona whips round
      float petals=cos(12.*a+10.*spin+3.*sin(r*38.-t));
      float flare=sin(94.*r+3.*petals+spin*7.);
      ink=mix(C,B,relief)+D*smoothstep(.2,1.,flare)*.65;
      ink=mix(ink,A,1.-smoothstep(.115,.18+.04*petals,r));
    } else if(mode==5){
      // Venus: pressure lenses with metallic, flowing edges.
      vec2 lens=sin(p.yx*(14.+2.*breath+6.*k)+sin(p*8.+t)+t*.7); // the lenses swell
      lens.x+=sign(p.x-.5)*breath;
      float metal=shifted(p+.024*lens);
      float oil=sin(16.*metal+5.*lens.x+3.*lens.y+t);
      ink=mix(D,C,relief)+mix(A,B,.5+.5*oil)*smoothstep(.2,.8,metal+.16*oil);
    } else if(mode==6){
      // Vesta: a lifting, triangulated crust and orbital streaks.
      vec2 grid=vec2(18.*p.x,30.*p.y-2.*t-3.*k)+l*2.; // the crust lifts
      vec3 lines=abs(fract(vec3(grid,grid.x+grid.y))-.5);
      float mesh=1.-smoothstep(.01,.065,min(lines.x,min(lines.y,lines.z)));
      float comet=pow(max(0.,cos(44.*a+4.*r)),24.)*max(0.,sin(24.*r-t*8.));
      ink=mix(D,B,relief)+C*mesh+A*(comet+.42*relief);
    } else if(mode==7){
      // Io: tidal compression sends sulphur petals out from a vent.
      float tide=sin(t*2.+breath)+2.5*k; // the mandala pulses before an eruption
      float petal=cos(10.*a+2.*sin(t+18.*r));
      float vent=sin(90.*r*(1.-.18*k)-6.*t+4.*petal+3.*tide);
      ink=mix(C,B,relief)+A*smoothstep(.36,1.,vent)*(.45+.55*l)+D*pow(max(0.,petal),20.)*.32;
    } else if(mode==8){
      // Titan: methane rain caught in rippling amber caustics.
      vec2 water=sin(p*29.+3.*sin(p.yx*15.+t)+t);
      float net=1.-smoothstep(.02,.24+.2*k,abs(water.x+water.y)); // the caustics thicken
      float rain=pow(max(0.,cos(260.*p.x-21.*p.y)),18.)*max(0.,sin(46.*p.y-13.*t+water.x*4.));
      ink=mix(C,A,relief)+D*net*.6;
      ink=mix(ink,B,clamp(rain+.35+.31*water.y,0.,1.));
    } else if(mode==9){
      // Iapetus: a moving boundary swaps positive and negative hemispheres.
      float seam=p.x-.5-.31*sin(t+.9*p.y+5.*k); // the boundary sweeps
      float rings=sin(145.*r+t*3.)+sin(143.*length(q+vec2(.05*sin(t),.04))-t);
      float tone=smoothstep(-.15,.15,rings+3.*(l-.45));
      ink=mix(A,B,seam>0.?tone:1.-tone);
      if(abs(seam)<.012) ink=mix(C,D,step(.5,fract(p.y*40.+t)));
    } else if(mode==10){
      // Miranda: the cliff folds into a rotating square shaft.
      float depth=-log(max(.003,r));
      float theta=a+depth*.6+t*(.55+breath*.4)+2.*k; // the shaft twists
      float shaft=depth-log(max(abs(cos(theta)),abs(sin(theta))));
      float steps=fract(shaft*4.+t*1.4);
      ink=mix(D,A,relief)+B*steps*.5+C*step(.91,steps)*.78;
    } else if(mode==11){
      // Triton: a nitrogen jet fractures the ice into prism wedges.
      float burst=max(pow(max(0.,sin(t*1.7)),4.),k); // the jet fractures the ice
      float shard=fract(17.*a+floor(11.*r-t)*.38);
      float split=shifted(p+q*(shard-.5)*burst*.34);
      ink=mix(C,mix(A,B,shard),smoothstep(.09,.9,split))+D*step(.92,shard)*burst;
    } else {
      // Pluto: the lamp wakes ice veins under a motionless Charon.
      float cone=smoothstep(.74,.97,dot(normalize(p-vec2(.49,.4)+.0001),vec2(.35,.936)));
      float vein=abs(sin(p.x*33.+p.y*22.+5.*l+sin(25.*p.y+t)+t))*(1.-.6*k); // the veins flare
      ink=A+C*relief*.23+cone*(C*relief+B*(1.-smoothstep(.0,.21,vein)));
      float moon=length((p-vec2(.71,.84))*vec2(.54,1.));
      ink+=D*(1.-smoothstep(.054,.06,moon))*(.16+.84*smoothstep(.043,.054,moon));
    }
  } else {
    vec2 f=gl_FragCoord.xy/pixelScale;
    float d=(4.*bayer(f)+bayer(f*.5)+.5)/16.;
    float k=floor(3.*clamp(l,0.,1.)+d);
    ink=k<1.?palette[0]:k<2.?palette[1]:k<3.?palette[2]:palette[3];
  }
  // Sky and far background: the world's distortion, spiking before a hazard.
  // The wall: the palette tint (and the beat ripple above), never the distortion.
  // The bloom: everything inside the travelling front trips at full, then it settles.
  float bloomD=length((vUv-bloomAt)*vec2(viewport.x/viewport.y,1.))-bloom*1.3;
  float front=bloom>0.?(1.-smoothstep(-.12,0.,bloomD))*(1.-bloom):0.;
  vec3 sky=mix(mix(raw,tone,tint),ink,clamp(warp+k*(1.-warp)+front,0.,1.));
  vec3 color=mix(wall,sky,max(farMix,.8*front));
  color=apparition(color,vUv);
  color=spectacle(color,vUv);
  // Flow leaves a curved wake above the valley, occluded by the actual cliff.
  if(cometAge<1.6 && farMix>0.){
    float age=cometAge/1.6;
    float behind=.67*age-.04-vUv.x;
    float arc=vUv.y-.64-.52*vUv.x+.38*vUv.x*vUv.x;
    float tail=exp(-abs(arc)*180.-max(0.,behind)*12.)*smoothstep(-.01,.01,behind);
    float star=exp(-length(vec2(behind,arc)*vec2(84.,175.)));
    color+=farMix*(tail*mix(palette[1],ramp[3],age)+star*vec3(1.3))*sin(age*3.14159);
  }
  color=mix(raw,color,strength);
  // The exhale: a soft cream wave out from the climber; inside it the trip calms.
  if(exhale>0.){
    float d=length((vUv-clearA)*vec2(viewport.x/viewport.y,1.))-exhale*.9;
    color=mix(color,raw,.5*(1.-exhale)*step(d,0.));
    color+=ramp[3]*.4*(1.-exhale)*(1.-smoothstep(0.,.06,abs(d)));
  }
  // The bloom's edge rings in the palette's brightest colour.
  if(bloom>0.) color+=ramp[3]*.35*(1.-bloom)*(1.-smoothstep(0.,.03,abs(bloomD)));
  if(rewind>0.) color=mix(color,color.gbr,.35*rewind); // the tape runs backward in hue
  if(shadowFlip>.5 || negFlash>.5) color=1.-clamp(color,0.,1.);
  color=mix(color,vec3(1.),flash*(1.-smoothstep(.09,.32,abs(p.y+.57*p.x-.91))));
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
