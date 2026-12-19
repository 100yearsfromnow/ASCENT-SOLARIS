import * as THREE from 'three';

const vertex = `
  varying vec2 v;
  void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/**
 * Io's lava: a curtain of molten sulphur down one side of the face. `heat`
 * flickers low while it warns and runs to 1 as it bursts. Yellow and crimson,
 * never the suit's orange.
 */
export function lavaCurtain() {
  const material = new THREE.ShaderMaterial({
    uniforms: { heat: {value: 0}, time: {value: 0} },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: vertex,
    fragmentShader: `
      uniform float heat, time;
      varying vec2 v;
      void main(){
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float flow=fract(v.y*3.-time*1.6+.3*sin(v.x*17.+time));
        float edge=smoothstep(0.,.2,v.x)*smoothstep(1.,.8,v.x);
        float f=floor((edge*(.55+.45*flow)*heat+.12*check)*4.)/4.;
        if(f<.25) discard;
        vec3 col=f>.7?vec3(1.,.96,.62):f>.45?vec3(.95,.78,.16):vec3(.55,.05,.1);
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 6.5), material);
  mesh.renderOrder = 7;
  mesh.visible = false;
  return mesh;
}

/** Mercury's dawn: the face below the line burns white. The top edge is at the mesh's origin. */
export function sunGlare() {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: {value: 0} },
    // Drawn over the face (no depth test): the rock bulges out unevenly, and the light must read on all of it.
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: vertex,
    fragmentShader: `
      uniform float time;
      varying vec2 v;
      void main(){
        float check=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float top=1.-v.y; // 0 at the edge, growing downward
        float band=floor((smoothstep(0.,.006,top)*.7+.12*check+.06*sin(v.x*40.+time*3.))*4.)/4.;
        if(band<.25) discard;
        float edge=step(top,.012); // a hot white rim where the light meets the shadow
        gl_FragColor=vec4(mix(vec3(1.,.86,.6)*band*1.25,vec3(1.),edge*.85),1.);
      }`,
  });
  const geometry = new THREE.PlaneGeometry(9, 40).translate(0, -20, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 7;
  return mesh;
}

/** Triton's geyser: a jet of nitrogen and dark dust. `power`: 0 off, small while it warns, 1 erupting. */
export function geyserPlume() {
  const count = 90;
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: {value: 0}, power: {value: 0} },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time, power;
      varying float shade;
      void main(){
        vec3 s=position;
        float t=fract(time*(.7+.6*s.x)+s.y);
        float h=t*(.25+3.6*power);
        vec3 p=vec3((s.z-.5)*(.08+.5*t*power),h,.1+(s.x-.5)*.2*t);
        shade=s.z>.6?.2:1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=power>.01?(1.+step(.8,s.y)):0.;
      }`,
    fragmentShader: `
      varying float shade;
      void main(){ gl_FragColor=vec4(mix(vec3(.12,.1,.14),vec3(.96,.92,.96),shade),.9); }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 7;
  points.visible = false;
  return points;
}

/** Pluto: the suit's headlamp, the only light on the stones. */
export function suitLamp() {
  const lamp = new THREE.PointLight(0xe8f0ff, 9, 5.5, 1.1);
  lamp.position.set(0, .65, .5);
  return lamp;
}
