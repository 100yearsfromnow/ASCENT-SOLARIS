import * as THREE from 'three';
import type { World } from '../worlds/World';

/** Dither in framebuffer pixels so the print pattern stays aligned with the pixel grid. */
export function createSky(sky: World['sky'], sunScale = 1): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      zenith: {value:new THREE.Color(sky.top)},
      horizon: {value:new THREE.Color(sky.horizon)},
      sun: {value:new THREE.Vector3(...sky.sun.direction).normalize()},
      // Apparent size by distance from the Sun; under cloud (no stars) only its glow shows.
      size: {value:sky.stars ? .026*sunScale : 0},
      spread: {value:18/Math.sqrt(Math.max(.1,sunScale))},
    },
    vertexShader: `
      varying vec3 dir;
      void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 dir;
      uniform vec3 zenith, horizon, sun;
      uniform float size, spread;
      void main(){
        vec3 ray = normalize(dir);
        float h = max(ray.y,0.);
        float checker = mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float d = distance(ray,sun);
        float band = floor(9.*exp(-h*7.5)+.48*checker)/9.;
        vec3 col = mix(zenith,horizon,band*band);
        float glow = floor(8.*exp(-d*spread)+.58*checker)/8.;
        vec3 cream = vec3(1.,.87,.61);
        col = mix(col,cream,glow*.62);
        float wisps = sin(ray.x*114.+ray.z*51.+h*93.) + sin(h*247.+ray.z*9.);
        if(h < .21 && wisps > 1.53 + checker*.24) col=mix(col,cream,.23);
        if (d < size) col = vec3(1.,.956,.78);
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    side:THREE.BackSide, depthWrite:false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500,48,24),material);
  dome.renderOrder = -2;
  return dome;
}

/** Concentric broken ridgelines. Each has its own depth, with snow on the sunward flanks. */
export function ranges(world: World) {
  const points: number[] = [], colors: number[] = [];
  const {terrain,palette} = world;
  let seed = terrain.seed;
  const random = () => (seed = seed * 16807 % 2147483647)/2147483647;
  const haze = new THREE.Color(palette.cover[0]);
  const ice = new THREE.Color(palette.cover[1]);
  const ink = new THREE.Color(palette.rock[0]);
  for (let l=0;l<5;l++) {
    const radius = [740,540,380,260,160][l];
    const base = terrain.height - radius * (.075 + .095*l);
    const shade = ink.clone().lerp(haze,[.78,.48,.23,.11,.046][l]);
    const light = shade.clone().lerp(ice,[.55,.73,.53,.28,.10][l]);
    const count = 2048;
    const heights = Array(count+1).fill(0);
    for (let step=64;step>=2;step/=2) {
      for (let i=0;i<count;i+=step) {
        heights[i+step/2]=(heights[i]+heights[i+step])/2+
          (random()-.32)*Math.pow(step/64,.78)*.12;
      }
    }
    function point(i:number, offset:number, h:number) {
      const t = (i+offset)*Math.PI*2/count + l*1.3;
      return [Math.sin(t)*radius,base+h*radius,Math.cos(t)*radius];
    }
    for(let i=0;i<count;i++) {
      const h=heights[i], k=heights[i+1];
      const top=point(i,0,h), next=point(i+1,0,k);
      const shoulder=point(i,12,h-.055-random()*.025);
      const bottom=point(i,0,-1), end=point(i+1,0,-1);
      // Bias snow toward the viewer to avoid depth fighting on the curved ridge.
      shoulder[0]*=.998;
      shoulder[2]*=.998;
      points.push(...top,...next,...shoulder,...top,...bottom,...end,...end,...next,...top);
      const snow = h>k && h>-.015 ? light : shade;
      for(const col of [snow,snow,shade,shade,ink,ink,ink,shade,shade]) colors.push(col.r,col.g,col.b);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide,vertexColors:true,fog:false}));
}

/**
 * A sparse veil of windblown ice, dust or rain. One draw call, no per-frame
 * geometry updates. `fall`: how fast it drops (rain falls fast).
 */
export function spindrift(color = '#fbf3dc', fall = .52) {
  const vertices = new Float32Array(1350*3);
  for(let i=0;i<vertices.length;i++) vertices[i]=THREE.MathUtils.seededRandom()*16.-8.;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  const material = new THREE.ShaderMaterial({
    uniforms:{time:{value:0},wind:{value:0},fall:{value:fall},tint:{value:new THREE.Color(color)}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,wind,fall;
      varying float opacity;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-time*fall+8.,16.)-8.;
        p.x=mod(p.x+wind+8.,16.)-8.;
        p.z+=.2*sin(time+position.x);
        opacity=.65*smoothstep(0.,2.,8.-abs(p.x));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float opacity;
      void main(){gl_FragColor=vec4(tint,opacity);}`,
  });
  return new THREE.Points(geometry,material);
}

/**
 * The Sun on an airless world: a hard disc sized by distance, a dithered glow,
 * and past Saturn just a bright star with rays.
 */
export function sunDisc(direction: number[], scale: number) {
  const radius = Math.max(.0045, .03*scale);
  const material = new THREE.ShaderMaterial({
    uniforms: {core: {value: radius*1.0}, star: {value: scale < .2 ? 1 : 0}},
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv*2.-1.;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform float star;
      varying vec2 v;
      void main(){
        float d=length(v);
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        vec3 cream=vec3(1.,.93,.74);
        if(d<.17) { gl_FragColor=vec4(1.,.97,.86,1.); return; }
        float glow=floor(6.*exp(-d*6.)+.5*check)/6.;
        float rays=star*step(min(abs(v.x),abs(v.y)),.018)*(1.-d);
        float a=max(glow*.55,rays);
        if(a<.02) discard;
        gl_FragColor=vec4(cream*a,1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.scale.setScalar(2*1400*radius*6); // the disc is the inner sixth
  mesh.position.fromArray(direction).normalize().multiplyScalar(1400);
  mesh.renderOrder = -1;
  return mesh;
}
