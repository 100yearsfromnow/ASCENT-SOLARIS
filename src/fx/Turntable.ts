import { trips } from '../worlds/tripPresets';
import * as THREE from 'three';
import { createStarfield } from './Starfield';
import { createMassif } from '../worlds/Massif';
import type { World } from '../worlds/World';

const SPIN = 0.32; // radians per second: one turn in about 20 s
const YOU = new THREE.Color(0x56caff); // suit cyan: the climbed part and where you are

/**
 * Before a climb: a model of the peak on a round base slowly spins, so you can
 * see its size and rock before you start. A line traces the route; the climbed
 * part and the climber's place on it glow cyan.
 */
export class Turntable {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
  private readonly model = new THREE.Group();
  private readonly backdrop = new THREE.Group();
  private readonly stage: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private time = 0;

  /** progress: 0 at the foot of the route, 1 at the summit. */
  constructor(world: World, progress: number) {
    const { sky, palette } = world;
    // A dark stage: deep night, with a low ember glow behind the peak.
    const night = new THREE.Color(sky.top).multiplyScalar(0.3);
    const glow = new THREE.Color(sky.horizon).lerp(new THREE.Color(sky.sun.color), 0.3).multiplyScalar(0.55);
    this.scene.background = night;
    this.scene.add(this.stage = stage(night, glow,world.id));
    const stars = createStarfield(Math.max(sky.stars, 1200), 900);
    stars.rotation.x = -Math.PI / 2; // turn the star dome to face the camera, behind the model
    this.backdrop.add(stars);
    this.scene.add(this.backdrop);

    const sun = new THREE.DirectionalLight(sky.sun.color, sky.sun.intensity);
    sun.position.fromArray(sky.sun.direction).normalize();
    sun.position.y = Math.max(sun.position.y, 0.45); // keep a low sun from leaving the model black
    const backlight = new THREE.DirectionalLight(glow.clone().multiplyScalar(1 / 0.55), 2.2);
    backlight.position.set(0.2, 0.35, -1); // from behind: edges the ridges against the glow
    this.scene.add(sun, backlight, new THREE.AmbientLight(sky.ambient.color, sky.ambient.intensity * 0.22));

    const { mesh, path } = createMassif(world);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.03, 1.09, 0.12, 64),
      new THREE.MeshLambertMaterial({ color: palette.rock[0], flatShading: true }),
    );
    base.position.y = -0.06;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.008, 4, 96).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: YOU }),
    );
    rim.position.y = -0.01;

    // Route line: cyan where climbed, then the world's hold colour up to the summit.
    const ahead = new THREE.Color(palette.holds[1]);
    const climbed = Math.round(progress * (path.length - 1));
    const lineColors = path.flatMap((_, k) => (k <= climbed ? YOU : ahead).toArray());
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(path).setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3)),
      new THREE.LineBasicMaterial({ vertexColors: true }),
    );
    const interval=world.hazard?.checkpointSteps??12;
    const rows=Math.ceil(world.summitM*world.climb.exposure/world.climb.metresPerRow);
    const rests=[];
    for(let r=interval;r<rows;r+=interval) rests.push(path[Math.round(r*(path.length-1)/rows)]);
    this.model.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(rests),
      new THREE.PointsMaterial({color:0x99ffff,size:2,sizeAttenuation:false})));
    const you = marker(path[climbed], YOU, 4);
    const top = marker(path[path.length - 1], new THREE.Color(0xffffff), 3);

    this.model.add(mesh, base, rim, line, you, top);
    this.scene.add(this.model);
  }

  /** Matches the climb camera's lens so the model fits a portrait screen. */
  update(dt: number, lens: THREE.PerspectiveCamera,vivid:boolean): void {
    this.time += dt;
    this.model.rotation.y = this.time * SPIN;

    const cam = this.camera;
    cam.aspect = lens.aspect;
    cam.fov = lens.fov;
    cam.updateProjectionMatrix();
    const halfWidth = Math.atan(Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect);
    const distance = 1.12 / Math.tan(halfWidth) + 0.4; // fit the base's width, with a margin
    const tilt = THREE.MathUtils.degToRad(23);
    cam.position.set(0, 0.45 + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
    cam.lookAt(0, 0.45, 0);
    this.backdrop.position.copy(cam.position);
    this.stage.material.uniforms.aspect.value = cam.aspect;
    this.stage.material.uniforms.time.value=this.time;
    this.stage.material.uniforms.strength.value=vivid?.82:0;
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) mat.dispose();
    });
  }
}

/** Full-screen backdrop: a stepped, dithered glow behind the peak fading into night. */
export function stage(night: THREE.Color, glow: THREE.Color,id:string): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        ink:{value:trips[id].palette.map(hex=>new THREE.Color(hex))},
        time:{value:0},strength:{value:0},night: { value: night }, glow: { value: glow }, aspect: { value: 0.5 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 night, glow;
        uniform float aspect,time,strength;
        uniform vec3 ink[4];
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - vec2(0.5, 0.62);
          p.x *= aspect;
          p.y *= 1.15; // a little wider than tall, like light spilling along a ridge
          float g = clamp(1.0 - length(p) / 0.36, 0.0, 1.0);
          g = g * g * g;
          float dither = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) * 0.07;
          float band = floor((g + dither) * 6.0) / 6.0;
          vec3 col = mix(night, glow, band);
          col *= mix(0.35, 1.0, smoothstep(0.0, 0.6, vUv.y)); // darker toward the bottom
          if(strength>0.){
            vec2 q=p*(1.+.26*dot(p,p));
            float radius=length(q);
            float turn=atan(q.y,q.x+.00001)+radius*9.-time*.38;
            float flow=sin(3.*turn+sin(13.*q.x+time*.43)+cos(9.*q.y-time*.32));
            float ribbon=.5+.5*sin(5.*flow+time*.6+radius*14.);
            float edge=floor(7.*ribbon+dither)/7.;
            vec3 paint=mix(mix(ink[0],ink[1],edge),mix(ink[2],ink[3],edge),.5+.5*flow);
            float scan=.82+.18*mod(floor(gl_FragCoord.y),2.);
            float shade=.08+.43*smoothstep(.08,.48,radius);
            col=mix(col,paint*scan*shade,strength);
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

function marker(at: THREE.Vector3, color: THREE.Color, size: number): THREE.Points {
  return new THREE.Points(
    new THREE.BufferGeometry().setFromPoints([at.clone().setY(at.y + 0.01)]),
    new THREE.PointsMaterial({ color, size, sizeAttenuation: false }),
  );
}
