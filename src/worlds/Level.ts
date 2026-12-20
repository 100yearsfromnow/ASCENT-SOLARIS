import { relic } from './Relic';
import { returnField } from '../fx/Return';
import { horizon } from '../fx/Horizon';
import * as THREE from 'three';
import { createSky, ranges, sunDisc } from '../fx/Sky';
import { earthrise, highlands, mare } from '../fx/Lunar';
import { createStarfield } from '../fx/Starfield';
import { createMountain } from './Mountain';
import { createPlain } from './Plain';
import { instances, scatter, type Placement } from './Rocks';
import { posterMaterial } from './Mountain';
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
  const globe = sky.earth ? earthrise(sky.earth) : null;
  let dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  if (globe) {
    backdrop.add(globe, sunDisc(sky));
    landscape.add(mare(world),highlands(terrain.seed));
  } else {
    dome = createSky(sky) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    backdrop.add(dome);
    const peaks=ranges(world);
    peaks.position.y=-terrain.height;
    landscape.add(peaks);
  }
  const span = routeSpan(world, terrain.height);
  const mountain = createMountain(world, span.base);
  const route = placeRoute(world, mountain.mesh, mountain.summit, mountain.profile.lean);
  scene.add(relic(world.id,route));
  const stones = new StoneView(route, world);
  // The rock kit, as one instanced mesh per piece, shaded like the face.
  const zoneOf = (_x: number, y: number) =>
    zoneAt(world.zones, world.summitM * (y - span.base) / (terrain.height - span.base));
  // Three fog layers across the route; the kit shares the face's fog.
  const haze = mountain.material.uniforms;
  haze.hazeY.value.set(...[.3, .58, .84].map(f => span.base + (span.top - span.base) * f) as [number, number, number]);
  const kitPoster = posterMaterial(world, true);
  Object.assign(kitPoster.uniforms, {hazeY: haze.hazeY, hazeTime: haze.hazeTime});
  const kit = kitPoster.material;
  const placed = scatter(terrain.seed, mountain.profile, route, zoneOf);
  const rocks = new THREE.Group();
  rocks.add(instances('buttress', placed.buttress, kit), instances('overhang', placed.overhang, kit),
    instances('ledge', placed.ledge, kit));
  // A blue lip on each rest ledge, the cue to stop and breathe.
  const ledges = route.rows.filter((row, r) => r > 0 && row[0].kind === 'ledge');
  if(ledges.length){
    const rim=new THREE.InstancedMesh(new THREE.CylinderGeometry(.82,.82,.045,8).scale(1.25,1,.46),
      new THREE.MeshBasicMaterial({color:0x56caff}),ledges.length);
    const place=new THREE.Matrix4();
    ledges.forEach(([l,r],j)=>{
      rim.setMatrixAt(j,place.makeTranslation((l.pos.x+r.pos.x)/2,Math.min(l.pos.y,r.pos.y)-.106,(l.pos.z+r.pos.z)/2));
    });
    scene.add(rim);
  }
  // The plain below, its mesas drawn by the kit.
  let mesas: THREE.InstancedMesh | null = null;
  const plain = createPlain(world, (list, sizes) => {
    if (!list.length) return;
    const at: Placement[] = list.map((position, i) => ({position, rotation: i * 2.4, scale: sizes[i], zone: 0}));
    mesas = instances('mesa', at, kit);
  });
  plain.group.position.y = -60;
  if (mesas) plain.group.add(mesas);
  if (!globe) landscape.add(plain.group);
  scene.add(mountain.massif, rocks);
  const field=world.id==='pluto'?returnField(mountain.summit):undefined;
  if(field) scene.add(field.group);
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
  flag.object.traverse(node=>node.layers.set(1));
  stones.rings.layers.set(1);
  scene.traverse(node=>{ if(node instanceof THREE.Light) node.layers.enable(1); });
  const updateHorizon=world.id==='earth'||globe ? horizon(!!globe,backdrop,landscape,world.gravity) : ()=>{};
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
  return { plain, field,updateHorizon,updateSky,scene, rocks, massif:mountain.massif, poster:mountain.material, backdrop, landscape, globe, route, stones, dome, summit:mountain.summit,
    cliff: mountain.mesh, flag };
}
