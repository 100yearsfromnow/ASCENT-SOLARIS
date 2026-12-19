import { horizon } from '../fx/Horizon';
import * as THREE from 'three';
import { createSky, ranges, spindrift } from '../fx/Sky';
import { earthrise, highlands, mare } from '../fx/Lunar';
import { createStarfield } from '../fx/Starfield';
import { createMountain } from './Mountain';
import { placeRoute, RouteView } from './Route';
import { summitFlag } from './Flag';
import type { World } from './World';

export function buildLevel(world: World) {
  const { sky, palette, terrain } = world;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky.top);
  scene.fog = new THREE.Fog(sky.horizon, sky.fog[0], sky.fog[1]);
  scene.add(new THREE.AmbientLight(sky.ambient.color, sky.ambient.intensity));
  const backdrop = new THREE.Group();
  backdrop.add(createStarfield(sky.stars));
  const landscape = new THREE.Group();
  scene.add(backdrop,landscape);
  const globe = sky.earth ? earthrise(sky.earth) : null;
  const ice = world.weather.windKmh > 0 ? spindrift() : null;
  if (globe) {
    backdrop.add(globe);
    landscape.add(mare(world),highlands(terrain.seed));
  } else {
    backdrop.add(createSky(sky));
    const peaks=ranges(world);
    peaks.position.y=-terrain.height;
    landscape.add(peaks);
  }
  if (ice) scene.add(ice);
  const mountain = createMountain(terrain, palette);
  const holds = placeRoute(world, mountain.mesh, mountain.summit);
  if(world.hazard){
    const interval=world.hazard.checkpointSteps;
    const count=Math.floor((holds.length-2)/interval);
    const stone=new THREE.CylinderGeometry(.8,.58,.36,8);
    stone.scale(1.25,1,.82);
    const shelf=new THREE.InstancedMesh(stone,new THREE.MeshLambertMaterial({color:palette.rock[3],flatShading:true}),count);
    const rim=new THREE.InstancedMesh(new THREE.CylinderGeometry(.82,.82,.045,8).scale(1.25,1,.82),
      new THREE.MeshBasicMaterial({color:0x56caff}),count);
    const place=new THREE.Matrix4();
    for(let j=0;j<count;j++){
      const f=holds[(j+1)*interval].foot;
      shelf.setMatrixAt(j,place.makeTranslation(f.x,f.y-.25,f.z+.15));
      rim.setMatrixAt(j,place.makeTranslation(f.x,f.y-.106,f.z+.18));
    }
    scene.add(shelf,rim);
  }
  const route = new RouteView(holds, palette.holds);
  const flag=summitFlag(mountain.summit,world.weather.windKmh);
  const cap=new THREE.CylinderGeometry(.92,1.4,1.05,12,3);
  const pos=cap.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const y=pos.getY(i);
    if (y>.5) continue;
    const fracture=Math.sin(pos.getX(i)*11+pos.getZ(i)*22+y*9);
    pos.setXYZ(i,pos.getX(i)*(1+fracture*.16),y+fracture*.14,pos.getZ(i)*(1+fracture*.15));
  }
  const crown=new THREE.Mesh(cap,
    new THREE.MeshLambertMaterial({color:palette.cover[0],flatShading:true}));
  crown.position.copy(mountain.summit);
  crown.position.y-=.325;
  crown.receiveShadow=true;
  scene.add(mountain.mesh,route.object,flag.object,crown);
  const updateHorizon=horizon(!!globe,backdrop,landscape,world.gravity);
  return { updateHorizon,scene, backdrop, landscape, ice, globe, holds, route, summit:mountain.summit,
    cliff: mountain.mesh, flag };
}
