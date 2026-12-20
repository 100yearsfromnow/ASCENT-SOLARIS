// Presents the finished frame. During a transition both screens are here and blend
// in one pass: the new one is revealed through a trip wipe (melt, kaleidoscope iris,
// pixel-sort, chromatic tear, or the fractal zoom into the plinth mountain), the
// wipe's edge drawn in the destination palette. src/ui/Wipe.ts is the same maths.
uniform sampler2D current, previous;
uniform float progress, aspect, homeward;
uniform int kind;
uniform vec3 ink[4];
varying vec2 vUv;
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
vec3 pick(float k){ k=mod(k,4.); return k<1.?ink[0]:k<2.?ink[1]:k<3.?ink[2]:ink[3]; }
#include <entry>
void main(){
  vec3 now=texture2D(current,vUv).rgb;
  if(homeward>0.){
    // Pull away from the signed flags. The twelve summit beacons form a radio trace.
    vec2 d=(vUv-vec2(.5,.48))*vec2(aspect,1.);
    float radius=.14-.083*homeward;
    float edge=length(d)-radius;
    vec2 stars=vUv*vec2(74.,148.);
    float starlight=step(.977,fract(sin(dot(floor(stars),vec2(12.9898,78.233)))*4375.54))*exp(-length(fract(stars)-.5)*9.);
    vec3 space=vec3(.004,.006,.027)+starlight+vec3(.08,.42,1.)*exp(-55.*abs(edge));
    float z=sqrt(max(0.,1.-dot(d,d)/(radius*radius)));
    float clouds=wave(d*vec2(5.,12.)/radius+z*2.);
    vec3 earth=mix(vec3(.01,.13,.58),vec3(.78,1.,1.),smoothstep(.54,.76,clouds));
    space=mix(space,earth*max(.04,.65*z+(d.y-d.x)*.55/radius),1.-smoothstep(-.002,.001,edge));
    float n=clamp(vUv.x*12.-.5,0.,11.);
    float a=floor(n);
    float line=.7+.054*mix(sin(a*1.73),sin((a+1.)*1.73),fract(n));
    float h=vUv.y-line;
    float b=floor(n+.5);
    vec2 beacon=vec2((vUv.x-(b+.5)/12.)*aspect,vUv.y-.7-.054*sin(b*1.73));
    space+=vec3(.18,.81,.97)*exp(-580.*abs(h))*.5+vec3(1.,.84,.55)*exp(-185.*length(beacon));
    now=mix(now,space,homeward);
  }
  if(entryMode!=0){
    gl_FragColor=vec4(worldEntry(now,entryProgress),1.);
    #include <colorspace_fragment>
    return;
  }
  if(progress>=1.){ gl_FragColor=vec4(now,1.); 
    #include <colorspace_fragment>
    return; }
  float p=progress, x=vUv.x, y=1.-vUv.y;
  float edge; // > 0 where the new screen shows; its size near 0 is the fringe
  float band=0.;
  if(kind==0){ // melt: columns drip off the bottom
    float col=floor(x*72.); edge=(p*1.9-.6*hash(col))-y; band=col/3.+y*10.;
  } else if(kind==1){ // kaleidoscope iris
    vec2 d=vec2((x-.5)*aspect,y-.5); float r=length(d);
    float a=abs(fract(atan(d.y,d.x)/3.14159*3.)-.5);
    edge=p*1.25*(1.+.35*a)-r; band=r*14.-a*4.+p*6.;
  } else if(kind==2){ // pixel-sort: rows slide away, sorted light to dark
    float row=floor(y*36./aspect); float reach=p*2.1-.9*hash(row+7.);
    edge=reach-x; band=3.-floor(clamp((x-reach)/max(.05,1.-reach),0.,.99)*4.);
  } else if(kind==3){ // chromatic tear: bands tear sideways
    float b=floor(y*24.); float dir=mod(b,2.)<1.?-1.:1.;
    float u=x-p*(1.4+.6*hash(b+3.))*dir;
    edge=max(-u,u-1.); band=b+floor(u*3.);
    // The torn edge splits its colour channels.
    if(edge<0. && edge>-.05) band=dir>0.?1.:2.;
  } else { // fractal zoom into the plinth mountain: nested peaks falling past
    vec2 d=vec2((x-.5)*aspect,y-.6);
    float m=max(-d.y+1.6*abs(d.x),d.y*1.4)+1e-4;
    edge=(pow(2.,p*8.)/128.-.008)-m; band=floor(log2(m)*1.5-p*9.);
  }
  vec3 before=texture2D(previous,vUv).rgb;
  // The old screen dissolves into palette bands as the wipe nears it.
  vec3 old=mix(before,pick(floor(band)),smoothstep(.0,.35,p)*.85);
  vec3 c=edge>0.?now:old;
  if(abs(edge)<.012) c=pick(floor(band)+1.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}
