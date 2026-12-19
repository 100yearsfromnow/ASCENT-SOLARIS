import * as THREE from 'three';
import { createSky } from './Sky';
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
  private time = 0;

  /** progress: 0 at the foot of the route, 1 at the summit. */
  constructor(world: World, progress: number) {
    const { sky, palette } = world;
    this.scene.background = new THREE.Color(sky.top);
    this.backdrop.add(createStarfield(sky.stars, 900));
    if (!sky.earth) this.backdrop.add(createSky(sky));
    this.scene.add(this.backdrop);

    const sun = new THREE.DirectionalLight(sky.sun.color, sky.sun.intensity);
    sun.position.fromArray(sky.sun.direction).normalize();
    sun.position.y = Math.max(sun.position.y, 0.45); // keep a low sun from leaving the model black
    this.scene.add(sun, new THREE.AmbientLight(sky.ambient.color, sky.ambient.intensity * 0.45));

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
    const you = marker(path[climbed], YOU, 4);
    const top = marker(path[path.length - 1], new THREE.Color(0xffffff), 3);

    this.model.add(mesh, base, rim, line, you, top);
    this.scene.add(this.model);
  }

  /** Matches the climb camera's lens so the model fits a portrait screen. */
  update(dt: number, lens: THREE.PerspectiveCamera): void {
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
  }

  dispose(): void {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) mat.dispose();
    });
  }
}

function marker(at: THREE.Vector3, color: THREE.Color, size: number): THREE.Points {
  return new THREE.Points(
    new THREE.BufferGeometry().setFromPoints([at.clone().setY(at.y + 0.01)]),
    new THREE.PointsMaterial({ color, size, sizeAttenuation: false }),
  );
}
