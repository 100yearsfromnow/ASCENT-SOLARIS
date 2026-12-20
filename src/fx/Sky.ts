import * as THREE from 'three';
import type { World } from '../worlds/World';

/** Dither in framebuffer pixels so the print pattern stays aligned with the pixel grid. */
export function createSky(sky: World['sky']): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      zenith: {value:new THREE.Color(sky.top)},
      horizon: {value:new THREE.Color(sky.horizon)},
      sun: {value:new THREE.Vector3(...sky.sun.direction).normalize()},
      // The Sun's true angular radius: 0.00465 rad seen from 1 AU.
      sunSize: {value:.00465/(sky.sun.au ?? 1)},
    },
    vertexShader: `
      varying vec3 dir;
      void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec3 dir;
      uniform vec3 zenith, horizon, sun;
      uniform float sunSize;
      void main(){
        vec3 ray = normalize(dir);
        float h = max(ray.y,0.);
        float checker = mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float d = distance(ray,sun);
        float band = floor(9.*exp(-h*7.5)+.48*checker)/9.;
        vec3 col = mix(zenith,horizon,band*band);
        float glow = floor(8.*exp(-d*18./sqrt(sunSize/.00465))+.58*checker)/8.;
        vec3 cream = vec3(1.,.87,.61);
        col = mix(col,cream,glow*.62);
        float wisps = sin(ray.x*114.+ray.z*51.+h*93.) + sin(h*247.+ray.z*9.);
        if(h < .21 && wisps > 1.53 + checker*.24) col=mix(col,cream,.23);
        // At least one pixel, however far the Sun.
        if (d < max(sunSize, .7*fwidth(d))) col = vec3(1.,.956,.78);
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

/** A sparse veil of windblown ice. One draw call, no per-frame geometry updates. */
export function spindrift() {
  const vertices = new Float32Array(1350*3);
  for(let i=0;i<vertices.length;i++) vertices[i]=THREE.MathUtils.seededRandom()*16.-8.;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  const material = new THREE.ShaderMaterial({
    uniforms:{time:{value:0},wind:{value:0}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,wind;
      varying float opacity;
      void main(){
        vec3 p=position;
        p.y=mod(p.y-time*.52+8.,16.)-8.;
        p.x=mod(p.x+wind+8.,16.)-8.;
        p.z+=.2*sin(time+position.x);
        opacity=.65*smoothstep(0.,2.,8.-abs(p.x));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.;
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){gl_FragColor=vec4(.98,.95,.86,opacity);}`,
  });
  return new THREE.Points(geometry,material);
}

/** The Sun's disc for airless skies, at its true angular size and never under one pixel. */
export function sunDisc(sky: World['sky']) {
  const far = 1400;
  const radius = far * Math.tan(.00465 / (sky.sun.au ?? 1));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 16), new THREE.ShaderMaterial({
    uniforms: {color: {value: new THREE.Color(sky.sun.color).lerp(new THREE.Color('#FFF0D6'), .6)}},
    vertexShader: `
      void main(){
        // Billboard, at least one pixel across.
        vec4 centre = modelViewMatrix * vec4(0., 0., 0., 1.);
        vec4 clip = projectionMatrix * centre;
        float scale = max(${radius.toFixed(3)}, 1.2 * clip.w / 270. / projectionMatrix[1][1]);
        gl_Position = projectionMatrix * (centre + vec4(position.xy * scale, 0., 0.));
      }`,
    fragmentShader: `
      uniform vec3 color;
      void main(){ gl_FragColor = vec4(color, 1.); }`,
    depthWrite: false, fog: false,
  }));
  disc.position.set(...sky.sun.direction).normalize().multiplyScalar(far);
  disc.renderOrder = -1;
  disc.frustumCulled = false;
  return disc;
}
