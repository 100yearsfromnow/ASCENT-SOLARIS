import * as THREE from 'three';

const BANDS = 6; // the gradient is stepped, to keep the palette limited

/** Sky dome, horizon colour up to top colour in a few hard bands. Follow the camera with it. */
export function createSky(top: string, horizon: string, radius = 1500): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(top) },
      horizon: { value: new THREE.Color(horizon) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      varying vec3 vDir;
      void main() {
        float t = pow(clamp(normalize(vDir).y, 0.0, 1.0), 0.45);
        t = floor(t * ${BANDS}.0) / ${BANDS - 1}.0;
        gl_FragColor = vec4(mix(horizon, top, clamp(t, 0.0, 1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 12), material);
  sky.renderOrder = -2;
  return sky;
}
