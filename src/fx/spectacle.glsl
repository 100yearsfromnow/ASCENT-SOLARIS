// Once along the route, then again on the summit pullback.
uniform float eventAge, memoryLight;
vec3 spectacle(vec3 sky,vec2 uv){
  vec2 p=(uv-vec2(.225,.7))*viewport/min(viewport.x,viewport.y);
  vec3 light=ramp[3], tint=palette[1];
  float t=eventAge*.125;
  if(t>0. && t<1. && farMix>0.){
    float k=sin(t*3.14159);
    float x=p.x,y=p.y,r=length(p);
    vec3 scene=sky;
    if(mode==1){
      float bolt=x+.19*y+.023*sin(y*41.)+.009*sin(y*127.);
      float cloud=.16+.07*sin(x*16.+t*4.);
      scene+=vec3(.34,.6,1.)*(exp(-abs(bolt)*125.)*step(y,cloud)+.45*exp(-abs(y-cloud)*12.));
    }else if(mode==2 || mode==7){
      vec2 d=p-vec2(.55*(t-.5),0.);
      float limb=length(d)-.158;
      scene=mix(sky,mode==2?vec3(.08,.37,.88):light,disc(p,.14));
      scene=mix(scene,vec3(.005),disc(d,.158))+light*exp(-abs(limb)*78.);
      if(mode==7) scene+=vec3(1.,.24,.04)*exp(-abs(y+.21+4.*x*x)*68.);
    }else if(mode==3 || mode==5){
      float front=x+.055*sin(21.*y+8.*t)+.018*cos(47.*y)-1.25*t+.57;
      scene=mix(sky,mix(tint,light,.42+.27*sin(20.*y+sin(x*24.)+t*9.)),1.-smoothstep(-.12,.03,front));
      if(mode==5) scene+=light*exp(-120.*abs(front));
    }else if(mode==4){
      float sun=length(p-vec2(.18*sin(6.28*t),.18*k-.1));
      scene+=vec3(1.,.36,.04)*(disc(vec2(sun,0.),.125)+exp(-18.*abs(sun-.125)));
    }else if(mode==6 || mode==8){
      vec2 q=mode==6?turn(.75)*p:p;
      float lane=floor(q.x*26.);
      float streak=fract(q.y*2.+t*3.+hash1(vec2(lane,2.)));
      scene+=light*step(.51,hash1(vec2(lane,1.)))*exp(-abs(fract(q.x*26.)-.5)*18.)*pow(streak,6.);
      if(mode==8) scene+=light*.6*ring(vec2(x,4.*(abs(y+.08)-.17)),.174,.025);
    }else if(mode==9){
      float band=length(turn(.42)*p*vec2(1.,4.));
      scene+=mix(light,palette[2],.5+.5*sin(band*195.))*exp(-abs(band-.38)*14.);
    }else if(mode==10){
      vec2 fold=turn(t*1.4)*p;
      float stair=abs(fold.y)-.046*floor(abs(fold.x)*21.);
      scene+=light*exp(-abs(stair)*65.)+palette[2]*.28*step(0.,stair);
    }else if(mode==11){
      float jet=abs(fract((x-.28*y*y)*9.)-.5);
      scene+=vec3(.28,.77,1.)*exp(-jet*11.)*(1.-smoothstep(.0,.16,y+.23-.49*k));
    }else{
      vec2 stars=p*24.;
      float seed=hash1(floor(stars));
      scene=sky*.32+light*step(.84,seed)*exp(-length(fract(stars)-.5)*(9.+3.*sin(t*9.)));
    }
    sky=mix(sky,scene,farMix*k*k);
  }
  if(memoryLight>0.){
    vec2 pane=abs(p);
    float windowLight=step(pane.x,.055)*step(pane.y,.076)*step(.004,min(pane.x,pane.y));
    sky+=vec3(1.,.54,.16)*memoryLight*farMix*(windowLight+.65*exp(-length(p)*12.));
  }
  return sky;
}
