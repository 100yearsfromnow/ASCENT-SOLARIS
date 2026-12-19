import { horizon } from '../fx/Horizon';
import * as THREE from 'three';
import { createSky, ranges, spindrift, sunDisc } from '../fx/Sky';
import { globe as skyBody, highlands, mare } from '../fx/Lunar';
import { createStarfield } from '../fx/Starfield';
import { createMountain } from './Mountain';
import { placeRoute, routeSpan, zoneAt } from './Route';
import { StoneView } from './Stones';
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
  // Airless worlds: a cratered plain far below and the bare Sun. With air: a sky dome and ranges.
  const plains = sky.ground === 'plains';
  const globe = sky.body ? skyBody(sky.body) : null;
  if (globe) backdrop.add(globe);
  let dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  const rain = world.danger.event?.kind === 'rain';
  const ice = world.weather.particles ? spindrift(world.weather.particles, rain ? 5.5 : .52) : null;
  if (plains) {
    backdrop.add(sunDisc(sky.sun.direction, world.sunScale));
    landscape.add(mare(world),highlands(terrain.seed, palette.rock[2]));
  } else {
    dome = createSky(sky, world.sunScale) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    backdrop.add(dome);
    const peaks=ranges(world);
    peaks.position.y=-terrain.height;
    landscape.add(peaks);
  }
  if (ice) scene.add(ice);
  const mountain = createMountain(world, routeSpan(world, terrain.height).base);
  const route = placeRoute(world, mountain.mesh, mountain.summit);
  const stones = new StoneView(route, world);
  // A shelf under each ledge row, wide enough to stand on with both boots.
  const ledges = route.rows.filter((row, r) => r > 0 && row[0].kind === 'ledge');
  if(ledges.length){
    const count=ledges.length;
    const stone=new THREE.CylinderGeometry(.8,.58,.36,8);
    stone.scale(1.25,1,.46); // shallow: the body climbs past it
    const shelf=new THREE.InstancedMesh(stone,new THREE.MeshLambertMaterial({color:palette.rock[3],flatShading:true}),count);
    const rim=new THREE.InstancedMesh(new THREE.CylinderGeometry(.82,.82,.045,8).scale(1.25,1,.46),
      new THREE.MeshBasicMaterial({color:0xfff0d6}),count);
    const place=new THREE.Matrix4();
    for(let j=0;j<count;j++){
      const [l,r]=ledges[j];
      const x=(l.pos.x+r.pos.x)/2, y=Math.min(l.pos.y,r.pos.y), z=(l.pos.z+r.pos.z)/2;
      shelf.setMatrixAt(j,place.makeTranslation(x,y-.25,z-.02));
      rim.setMatrixAt(j,place.makeTranslation(x,y-.106,z));
    }
    scene.add(shelf,rim);
  }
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
  scene.add(mountain.mesh,stones.object,flag.object,crown);
  const updateHorizon=horizon(plains,backdrop,landscape,world.gravity,!!sky.storms,!plains && sky.stars>0);
  // The sky by altitude: hazy and warm low down, a cloud layer to climb through,
  // then thin dark air near the summit. Blends into each zone over its last 250 m.
  const zones=world.zones;
  const skies=zones.map(z=>z.sky && {top:new THREE.Color(z.sky.top),horizon:new THREE.Color(z.sky.horizon),fog:z.sky.fog});
  const fog=scene.fog as THREE.Fog;
  const stars=backdrop.children[0];
  const top=new THREE.Color(), next=new THREE.Color();
  function updateSky(metres:number){
    if(!dome) return;
    const i=zoneAt(zones,metres);
    const a=skies[i], b=skies[i+1] ?? a;
    if(!a || !b) return;
    const k=zones[i+1] ? THREE.MathUtils.smoothstep(metres,zones[i+1].fromM-250,zones[i+1].fromM) : 0;
    top.copy(a.top).lerp(b.top,k);
    next.copy(a.horizon).lerp(b.horizon,k);
    dome.material.uniforms.zenith.value.copy(top);
    dome.material.uniforms.horizon.value.copy(next);
    (scene.background as THREE.Color).copy(top);
    fog.color.copy(next);
    fog.near=THREE.MathUtils.lerp(a.fog[0],b.fog[0],k);
    fog.far=THREE.MathUtils.lerp(a.fog[1],b.fog[1],k);
    // Inside the cloud, the far ranges and the stars are gone.
    landscape.visible=stars.visible=fog.far>120;
  }
  /** Free the GPU memory once the climb is over. Take shared objects out of the scene first. */
  function dispose(){
    scene.traverse(o=>{
      const m=o as THREE.Mesh;
      m.geometry?.dispose();
      for(const mat of ([] as THREE.Material[]).concat(m.material ?? [])){
        for(const value of Object.values(mat)) if(value instanceof THREE.Texture) value.dispose();
        if(mat instanceof THREE.ShaderMaterial) for(const u of Object.values(mat.uniforms)) if(u.value instanceof THREE.Texture) u.value.dispose();
        mat.dispose();
      }
    });
  }
  return { updateHorizon,updateSky,scene, backdrop, landscape, ice, globe, plains, route, stones, dome, summit:mountain.summit,
    cliff: mountain.mesh, flag, dispose };
}
