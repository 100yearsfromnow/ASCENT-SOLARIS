uniform sampler2D source;
uniform vec3 palette[4];
uniform int mode;
uniform float arrival, finale;
uniform float intensity, time, breath, gust, shadowFlip, flash;
varying vec2 vUv;
#include <visions>

float brightness(vec3 c) {
  return sqrt(max(0.,dot(c,vec3(.2126,.7152,.0722))));
}
float bayer(vec2 p) {
  vec2 b=mod(floor(p),2.);
  return 2.*abs(b.x-b.y)+b.y;
}
// Base + three offsets at most (gust). Other modes use at most one offset.
float shifted(vec2 p){ return brightness(texture2D(source,p).rgb); }
void main(){
  vec2 p=vUv;
  p.y+=arrival*.052*sin(24.*p.x+8.*arrival)*(1.-p.y);
  p.x+=arrival*.025*sin(19.*p.y+time*2.);
  vec3 raw=texture2D(source,p).rgb;
  float l=brightness(raw);
  vec3 ink;
  float t=time;
  if(mode==1){
    float wind=sin(19.*p.y+t*2.7+sin(p.x*7.-t))+0.4*cos(43.*p.y-t*4.);
    float bend=wind*(.025+.06*gust)+.02*breath;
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
    float front=sin(8.*p.y+3.*sin(4.*p.x+t)-1.7*t);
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
      float dust=fract(sin(dot(floor(gl_FragCoord.xy)+floor(t*14.),vec2(12.9,78.2)))*4375.);
      float storm=smoothstep(.1,.96,sin(11.*p.y+2.*t+3.*p.x));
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
      float spin=.7*sin(t*1.6)-.18*t;
      float petals=cos(12.*a+10.*spin+3.*sin(r*38.-t));
      float flare=sin(94.*r+3.*petals+spin*7.);
      ink=mix(C,B,relief)+D*smoothstep(.2,1.,flare)*.65;
      ink=mix(ink,A,1.-smoothstep(.115,.18+.04*petals,r));
    } else if(mode==5){
      // Venus: pressure lenses with metallic, flowing edges.
      vec2 lens=sin(p.yx*(14.+2.*breath)+sin(p*8.+t)+t*.7);
      lens.x+=sign(p.x-.5)*breath;
      float metal=shifted(p+.024*lens);
      float oil=sin(16.*metal+5.*lens.x+3.*lens.y+t);
      ink=mix(D,C,relief)+mix(A,B,.5+.5*oil)*smoothstep(.2,.8,metal+.16*oil);
    } else if(mode==6){
      // Vesta: a lifting, triangulated crust and orbital streaks.
      vec2 grid=vec2(18.*p.x,30.*p.y-2.*t)+l*2.;
      vec3 lines=abs(fract(vec3(grid,grid.x+grid.y))-.5);
      float mesh=1.-smoothstep(.01,.065,min(lines.x,min(lines.y,lines.z)));
      float comet=pow(max(0.,cos(44.*a+4.*r)),24.)*max(0.,sin(24.*r-t*8.));
      ink=mix(D,B,relief)+C*mesh+A*(comet+.42*relief);
    } else if(mode==7){
      // Io: tidal compression sends sulphur petals out from a vent.
      float tide=sin(t*2.+breath);
      float petal=cos(10.*a+2.*sin(t+18.*r));
      float vent=sin(90.*r-6.*t+4.*petal+3.*tide);
      ink=mix(C,B,relief)+A*smoothstep(.36,1.,vent)*(.45+.55*l)+D*pow(max(0.,petal),20.)*.32;
    } else if(mode==8){
      // Titan: methane rain caught in rippling amber caustics.
      vec2 water=sin(p*29.+3.*sin(p.yx*15.+t)+t);
      float net=1.-smoothstep(.02,.24,abs(water.x+water.y));
      float rain=pow(max(0.,cos(260.*p.x-21.*p.y)),18.)*max(0.,sin(46.*p.y-13.*t+water.x*4.));
      ink=mix(C,A,relief)+D*net*.6;
      ink=mix(ink,B,clamp(rain+.35+.31*water.y,0.,1.));
    } else if(mode==9){
      // Iapetus: a moving boundary swaps positive and negative hemispheres.
      float seam=p.x-.5-.31*sin(t+.9*p.y);
      float rings=sin(145.*r+t*3.)+sin(143.*length(q+vec2(.05*sin(t),.04))-t);
      float tone=smoothstep(-.15,.15,rings+3.*(l-.45));
      ink=mix(A,B,seam>0.?tone:1.-tone);
      if(abs(seam)<.012) ink=mix(C,D,step(.5,fract(p.y*40.+t)));
    } else if(mode==10){
      // Miranda: the cliff folds into a rotating square shaft.
      float depth=-log(max(.003,r));
      float theta=a+depth*.6+t*(.55+breath*.4);
      float shaft=depth-log(max(abs(cos(theta)),abs(sin(theta))));
      float steps=fract(shaft*4.+t*1.4);
      ink=mix(D,A,relief)+B*steps*.5+C*step(.91,steps)*.78;
    } else if(mode==11){
      // Triton: a nitrogen jet fractures the ice into prism wedges.
      float burst=pow(max(0.,sin(t*1.7)),4.);
      float shard=fract(17.*a+floor(11.*r-t)*.38);
      float split=shifted(p+q*(shard-.5)*burst*.34);
      ink=mix(C,mix(A,B,shard),smoothstep(.09,.9,split))+D*step(.92,shard)*burst;
    } else {
      // Pluto: the lamp wakes ice veins under a motionless Charon.
      float cone=smoothstep(.74,.97,dot(normalize(p-vec2(.49,.4)+.0001),vec2(.35,.936)));
      float vein=abs(sin(p.x*33.+p.y*22.+5.*l+sin(25.*p.y+t)+t));
      ink=A+C*relief*.23+cone*(C*relief+B*(1.-smoothstep(.0,.21,vein)));
      float moon=length((p-vec2(.71,.84))*vec2(.54,1.));
      ink+=D*(1.-smoothstep(.054,.06,moon))*(.16+.84*smoothstep(.043,.054,moon));
    }
  } else {
    vec2 f=gl_FragCoord.xy;
    float d=(4.*bayer(f)+bayer(f*.5)+.5)/16.;
    float k=floor(3.*clamp(l,0.,1.)+d);
    ink=k<1.?palette[0]:k<2.?palette[1]:k<3.?palette[2]:palette[3];
  }
  vec3 color=mix(raw,ink,intensity);
  color=apparition(color,vUv);
  if(shadowFlip>.5) color=1.-clamp(color,0.,1.);
  color=mix(color,vec3(1.),flash*(1.-smoothstep(.09,.32,abs(p.y+.57*p.x-.91))));
  color=mix(color,mix(palette[1],palette[2],.5+.5*sin(28.*length(p-.5)-t*2.)),finale*.45);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}
