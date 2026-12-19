import * as THREE from 'three';

/** CSS pixels per rendered pixel. Higher = chunkier and cheaper. */
const PIXEL_SIZE = 3;

/**
 * Renders the scene at low resolution straight into the canvas; CSS
 * `image-rendering: pixelated` upscales it with sharp nearest-neighbour pixels.
 */
export class PixelRenderer {
  readonly renderer: THREE.WebGLRenderer;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    container.appendChild(this.renderer.domElement);
  }

  resize(cssWidth: number, cssHeight: number): void {
    const w = Math.max(1, Math.round(cssWidth / PIXEL_SIZE));
    const h = Math.max(1, Math.round(cssHeight / PIXEL_SIZE));
    // false: keep the CSS size at 100% so the browser does the pixel upscale.
    this.renderer.setSize(w, h, false);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }
}
