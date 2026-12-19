// The twelve worlds, in the order of the journey, and a flat test wall to place their routes on.
import * as THREE from 'three';
import { prepare } from '../src/worlds/World.ts';
import { placeRoute } from '../src/worlds/Route.ts';
import earth from '../src/worlds/earth.json' with { type: 'json' };
import moon from '../src/worlds/moon.json' with { type: 'json' };
import mars from '../src/worlds/mars.json' with { type: 'json' };
import mercury from '../src/worlds/mercury.json' with { type: 'json' };
import venus from '../src/worlds/venus.json' with { type: 'json' };
import vesta from '../src/worlds/vesta.json' with { type: 'json' };
import io from '../src/worlds/io.json' with { type: 'json' };
import titan from '../src/worlds/titan.json' with { type: 'json' };
import iapetus from '../src/worlds/iapetus.json' with { type: 'json' };
import miranda from '../src/worlds/miranda.json' with { type: 'json' };
import triton from '../src/worlds/triton.json' with { type: 'json' };
import pluto from '../src/worlds/pluto.json' with { type: 'json' };

export const worlds = [earth, moon, mars, mercury, venus, vesta, io, titan, iapetus, miranda, triton, pluto].map(prepare);

/** A world's route on a flat wall facing +z: the real stones, rows and ledges, without the mountain. */
export function flatRoute(world) {
  const geometry = new THREE.PlaneGeometry(40, 4000, 1, 1);
  geometry.userData = { height: 4000, rows: 1, rowSize: geometry.index.count * 2 };
  const mesh = new THREE.Mesh(geometry);
  mesh.position.y = 1000;
  mesh.updateMatrixWorld();
  return placeRoute(world, mesh, new THREE.Vector3(0, 2000, 0));
}
