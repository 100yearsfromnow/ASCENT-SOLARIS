import * as THREE from 'three';
import type { SkyBody, World } from '../worlds/World';

// Simplified coastlines in longitude/latitude. The shader projects them onto
// the sunlit globe, with an independent moving cloud layer.
function coastline() {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  for (const polygon of [
    [-17,15,-10,28,0,36,10,37,12,32,22,33,32,31,43,12,51,12,47,4,42,-2,40,-12,35,-19,33,-27,25,-34,18,-35,12,-18,13,-10,9,1,5,5,-5,4,-12,8],
    [-9,36,-10,44,-2,44,-5,49,3,51,10,56,22,55,28,60,32,70,64,72,78,68,105,77,160,67,178,64,144,51,134,40,120,30,106,18,98,7,92,22,82,16,78,7,68,23,57,26,49,30,38,35,29,41,23,40,24,36,12,45,16,39,6,44,1,37],
    [34,30,46,30,56,23,52,17,43,13],
    [5,58,14,68,29,72,30,65,20,63,16,56],
    [-8,50,-5,59,1,52], [48,-14,51,-17,46,-26,44,-22],
    [-81,9,-73,12,-51,4,-47,-1,-34,-7,-40,-20,-52,-32,-65,-54,-73,-51,-71,-20,-81,-4],
    [-164,70,-110,75,-80,69,-60,55,-52,49,-68,43,-81,32,-81,24,-88,30,-96,22,-77,9,-88,12,-110,23,-126,48,-150,60],
    [-52,60,-63,67,-71,78,-42,84,-18,78,-27,69]
  ]) {
    ctx.beginPath();
    for (let i=0; i<polygon.length; i+=2) ctx.lineTo(360+polygon[i]*2,180-polygon[i+1]*2);
    ctx.closePath();
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.magFilter = THREE.NearestFilter;
  return map;
}

/** A planet or moon in the sky, as a camera-facing disc at the horizon. */
export function globe(body: SkyBody) {
  return body.kind === 'earth' ? earthrise(body) : giant(body);
}

export function earthrise(config: Pick<SkyBody, 'direction' | 'radius'>) {
  const material = new THREE.ShaderMaterial({
    uniforms: { land: {value:coastline()}, time:{value:0} },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform sampler2D land;
      uniform float time;
      varying vec2 v;
      float hash(vec2 p){return fract(sin(dot(p,vec2(75.31,41.73)))*4375.21);}
      float noise(vec2 p){
        vec2 i=floor(p), f=smoothstep(0.,1.,fract(p));
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=mat2(.94,.342,-.342,.94)*v;
        float r=length(p);
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        if(r>1.+.023*check) discard;
        vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
        vec2 uv=vec2(.539+atan(n.x,n.z)/6.283185,.5+asin(n.y)/3.14159);
        float coast=texture2D(land,uv).a;
        vec2 wind=uv*vec2(24.,48.)+vec2(time*.024,0.);
        wind.y+=2.1*noise(wind*.52);
        float cloud=.67*noise(wind)+.33*noise(wind*3.);
        float sun=dot(n,normalize(vec3(-.76,.54,.36)));
        float shade=floor(clamp(sun+.1*check,0.,1.)*4.)/4.;
        vec3 sea=mix(vec3(.022,.105,.39),vec3(.085,.51,.93),shade);
        vec3 col=mix(sea,vec3(.37,.72,.63),step(.48,coast));
        if(cloud>.64-.035*check || abs(n.y)>.93) col=vec3(.91,.98,1.);
        col*=.54+.46*shade;
        if(sun<-.055*check) col=vec3(.025,.047,.135);
        if(r>.928+check*.026) col=sun>0.?vec3(.68,.94,1.):vec3(.08,.24,.51);
        if(r>.982) col=sun>0.?vec3(.99,.99,.93):vec3(.16,.49,.82);
        gl_FragColor=vec4(col,1.);
      }`
  });
  const diameter=2*700*config.radius;
  const globe=new THREE.Mesh(new THREE.PlaneGeometry(diameter,diameter),material);
  globe.position.fromArray(config.direction).normalize().multiplyScalar(700);
  return globe;
}

/** A raking light picks out the near and far rims of impact basins. */
export function mare(world: World) {
  const material=new THREE.ShaderMaterial({
    uniforms:{seed:{value:world.terrain.seed},
      dark:{value:new THREE.Color(world.palette.rock[0])},light:{value:new THREE.Color(world.palette.cover[1])}},
    vertexShader:`
      varying vec2 ground;
      void main(){
        ground=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float seed;
      uniform vec3 dark, light;
      varying vec2 ground;
      float hash(vec2 p){return fract(sin(dot(p,vec2(42.6,91.7))+seed)*731.87);}
      float basin(vec2 p){
        vec2 cell=floor(p);
        vec2 delta=fract(p)-.5+.31*(vec2(hash(cell),hash(cell+.3))-.5);
        float r=length(delta)/(.09+.225*hash(cell+4.));
        if(r>1.13) return 0.;
        float side=dot(normalize(delta+vec2(.001)),vec2(-.95,.31));
        if(r>.90) return side>.13?.28:-.18;
        if(r>.58 && side<-.05) return .15;
        return side>.0?-.30:-.13;
      }
      void main(){
        float d=length(ground);
        float grain=hash(floor(ground*.53));
        float gray=.32+.14*hash(floor(ground/25.))+.08*grain;
        gray+=basin(ground/120.)+basin(ground/37.)*.65+basin(ground/12.)*.42;
        gray=mix(gray,.59,smoothstep(185.,660.,d));
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        gray=floor(clamp(gray+.055*check,.06,.96)*9.)/9.;
        gl_FragColor=vec4(mix(dark,light,gray),1.);
      }`,
  });
  const ground = new THREE.PlaneGeometry(2000,2000);
  ground.rotateX(-Math.PI/2);
  return new THREE.Mesh(ground,material);
}

export function highlands(seed:number, color:string) {
  const geometry=new THREE.CylinderGeometry(690,425,125,768,6,true);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const t=1-geometry.attributes.uv.getY(i);
    const a=2*Math.PI*(i%769)/768;
    const h=18*Math.sin(19*a+seed)+11*Math.sin(42*a)+6*Math.sin(90*a)+5*Math.sin(174*a);
    const ridge = 11*Math.sin(161*a+t*8)+9*Math.cos(84*a-t*7);
    p.setY(i,(56+h)*(1-t) + Math.sin(t*Math.PI)*ridge-6);
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({
    color,side:THREE.DoubleSide,flatShading:true
  }));
}

/** A gas or ice giant with bands (and rings), or a cratered moon, in three tones. */
function giant(body: SkyBody) {
  const [dark, mid, light] = (body.colors ?? ['#333333', '#888888', '#cccccc']).map(c => new THREE.Color(c));
  const span = body.rings ? 2.4 : 1; // the quad covers the rings too
  const material = new THREE.ShaderMaterial({
    uniforms: { dark: {value: dark}, mid: {value: mid}, light: {value: light}, time: {value: 0},
      span: {value: span}, rock: {value: body.kind === 'rock' ? 1 : 0} },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform vec3 dark, mid, light;
      uniform float time, span, rock;
      varying vec2 v;
      float hash(vec2 p){return fract(sin(dot(p,vec2(38.37,67.2)))*7425.323);}
      float crater(vec2 p){
        vec2 i=floor(p);
        vec2 d=fract(p)-.5+.26*(vec2(hash(i),hash(i+21.))-.5);
        float r=length(d)/(.08+.25*hash(i+2.));
        if(r>1.)return 0.;
        return (r>.78?1.:-1.)*sign(d.y-d.x)*.18;
      }
      void main(){
        vec2 p=v*span;
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float r=length(p);
        vec3 sun=normalize(vec3(-.76,.54,.36));
        // Rings: a tilted ellipse; the near half passes in front of the planet.
        vec2 q=mat2(.97,-.24,.24,.97)*p;
        float e=length(vec2(q.x,q.y/.26));
        bool band=span>1. && e>1.3 && e<2.3 && !(e>1.72 && e<1.8);
        bool front=q.y<0.;
        vec3 col;
        if(r<1.+.025*check && !(band && front)){
          vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
          float shade=floor(clamp(dot(n,sun)+.08*check,0.,1.)*4.)/4.;
          float t;
          if(rock>.5) t=.55+crater(n.xy*3.)+crater(n.xy*9.)*.7;
          else {
            float lat=n.y+.06*sin(n.x*5.+time*.03);
            t=.5+.5*sin(lat*17.+1.3*sin(lat*5.));
          }
          vec3 tone=t<.38?dark:t<.72?mid:light;
          col=tone*(.18+.82*shade);
          if(shade<.01) col=dark*.15;
        } else if(band){
          float shade=front?1.:.8;
          vec3 tone=e<1.72?light:mid;
          col=tone*shade*(.78+.22*check);
        } else discard;
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const diameter = 2*700*body.radius*span;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(diameter, diameter), material);
  mesh.position.fromArray(body.direction).normalize().multiplyScalar(700);
  return mesh;
}
