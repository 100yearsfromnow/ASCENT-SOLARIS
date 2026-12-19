import * as THREE from 'three';

/** A dome of point stars. Follow the camera with it so it reads as infinitely far. */
export function createStarfield(count = 2000, radius = 900): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    v.randomDirection();
    v.y = Math.abs(v.y) - 0.05; // sky only, just below the horizon is hidden by the ground
    v.normalize().multiplyScalar(radius);
    positions.set([v.x, v.y, v.z], i * 3);
    // A few brightness steps keeps the palette limited.
    const b = [0.35, 0.6, 1][Math.floor(Math.random() * 3)];
    colors.set([b, b, b * 1.05], i * 3);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 1,
    sizeAttenuation: false,
    vertexColors: true,
    fog: false,
    depthWrite: false,
  });

  const stars = new THREE.Points(geometry, material);
  stars.renderOrder = -1;
  return stars;
}
