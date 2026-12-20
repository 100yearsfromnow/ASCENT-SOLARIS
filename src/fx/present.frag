// Presents the finished frame. During a transition both screens are here and blend
// in one pass: the new one is revealed through a trip wipe (melt, kaleidoscope iris,
// pixel-sort, chromatic tear, or the fractal zoom into the plinth mountain), the
// wipe's edge drawn in the destination palette. src/ui/Wipe.ts is the same maths.
uniform sampler2D current, previous;
uniform float progress, aspect;
uniform int kind;
uniform vec3 ink[4];
varying vec2 vUv;
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
vec3 pick(float k){ k=mod(k,4.); return k<1.?ink[0]:k<2.?ink[1]:k<3.?ink[2]:ink[3]; }
#include <entry>
void main(){
  vec3 now=texture2D(current,vUv).rgb;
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
