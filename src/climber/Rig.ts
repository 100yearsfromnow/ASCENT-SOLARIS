import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ORANGE } from '../ui/brand';

/** The climber's clips, in the order the model stores them. */
export const CLIMB = 0, JUMP = 1, FALL = 2, IDLE = 3, VICTORY = 4;
const FADE = 0.15; // crossfade between clips, seconds
const HEIGHT = 1.8; // metres, boots to helmet
const HIPS = -0.05; // hips sit this far under the body centre
const SETTLE = 0.5; // the body may shift this far toward stones its limbs cannot reach
const STRETCH = 1.32; // a limb may stretch this far past its rest length to reach a stone
const ARMS = 1.22; // arm bones lengthened by this much
const ANKLE = 0.1; // the ankle bone rides this far above the sole

/** One loader for every meshopt-compressed model in the game. */
export const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Bones the afterimage traces, with each segment's thickness as a share of its length. */
const ECHO: Record<string, number> = {
  Hips: 1.4, Spine: 2.4, Spine2: 1.6, Head: .9, LeftArm: .4, LeftForeArm: .38, LeftHand: .8,
  RightArm: .4, RightForeArm: .38, RightHand: .8, LeftUpLeg: .34, LeftLeg: .3, LeftFoot: .6,
  RightUpLeg: .34, RightLeg: .3, RightFoot: .6,
};

/**
 * The Tripo climber: a skinned Mixamo rig that plays its clips through an
 * AnimationMixer, with two-bone IK on each arm and leg layered on top so that
 * hands and boots still land on the real stones.
 */
export class Rig {
  readonly root = new THREE.Group();
  ready = false;
  /** The suit: the model's own texture with its orange parts snapped to the brand orange. */
  readonly suit = new THREE.MeshLambertMaterial({ flatShading: true });
  private mixer?: THREE.AnimationMixer;
  private actions: THREE.AnimationAction[] = [];
  private current = -1;
  /** Left arm, right arm, left leg, right leg: upper, lower and end bones. */
  private chains: THREE.Bone[][] = [];
  /** Rest positions of the lower and end bones, restored before each stretch. */
  private rest: THREE.Vector3[][] = [];
  /** Each limb's unstretched length, world units. */
  private length: number[] = [];
  private chest?: THREE.Bone;
  private spine?: THREE.Bone;
  private neck?: THREE.Bone;
  private top?: THREE.Bone;

  // Scratch: nothing is allocated per frame.
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly world = new THREE.Quaternion();
  private readonly parent = new THREE.Quaternion();
  private readonly part = new THREE.Quaternion();

  constructor(url: string, onReady: () => void) {
    const orange = new THREE.Color(ORANGE);
    this.suit.onBeforeCompile = shader => {
      shader.uniforms.suitOrange = { value: orange };
      shader.fragmentShader = 'uniform vec3 suitOrange;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 texel = diffuseColor.rgb;
          float high = max(texel.r, max(texel.g, texel.b)), low = min(texel.r, min(texel.g, texel.b));
          // Orange texels (red over green over blue, well saturated) become the brand orange, keeping their shade.
          float suitMask = step(texel.g, texel.r) * step(texel.b, texel.g)
            * smoothstep(.3, .5, (high - low) / max(high, 1e-3)) * smoothstep(.04, .1, texel.r - texel.b);
          diffuseColor.rgb = mix(texel, suitOrange * high, suitMask);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance *= suitMask;`)
        // However the world lights it, the suit's hue stays between 15° and 30°:
        // its shadows go dark burnt orange, never pink.
        .replace('#include <opaque_fragment>', `
          vec3 suitLit = pow(max(outgoingLight, vec3(0.)), vec3(1. / 2.2));
          float sMax = max(suitLit.r, max(suitLit.g, suitLit.b)), sMin = min(suitLit.r, min(suitLit.g, suitLit.b));
          float chroma = sMax - sMin;
          float hue = 0.;
          if (chroma > 1e-4) {
            if (sMax == suitLit.r) hue = mod((suitLit.g - suitLit.b) / chroma, 6.);
            else if (sMax == suitLit.g) hue = (suitLit.b - suitLit.r) / chroma + 2.;
            else hue = (suitLit.r - suitLit.g) / chroma + 4.;
          }
          hue *= 60.;
          // Pinks and magentas fold back to 15°; yellows and greens to 30°.
          hue = hue > 195. ? 15. : clamp(hue, 15., 30.);
          float sat = max(sMax > 0. ? chroma / sMax : 0., .78);
          vec3 suitRgb = clamp(abs(mod(hue / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.);
          suitRgb = sMax * mix(vec3(1.), suitRgb, sat);
          outgoingLight = mix(outgoingLight, pow(suitRgb, vec3(2.2)), suitMask);
          #include <opaque_fragment>`);
    };
    models.load(url, ({ scene, animations }) => {
      let skin: THREE.SkinnedMesh | undefined;
      scene.traverse(node => {
        node.layers.set(1);
        if (node instanceof THREE.SkinnedMesh) {
          skin = node;
          const old = node.material as THREE.MeshStandardMaterial;
          this.suit.map = old.map;
          old.dispose();
          node.material = this.suit;
          node.castShadow = true;
          node.frustumCulled = false; // IK stretches it past its bind-pose bounds
        }
        if (node instanceof THREE.Bone) {
          const name = node.name.replace('mixamorig', '');
          const tip = node.children.find(c => c instanceof THREE.Bone);
          if (name in ECHO && tip) { node.userData.echo = ECHO[name]; node.userData.tip = tip; }
          if (name === 'Spine2') this.chest = node;
          if (name === 'Spine') this.spine = node;
          if (name === 'Neck') this.neck = node;
          if (name === 'HeadTop_End') this.top = node;
        }
      });
      if (!skin) return;
      const bone = (name: string) => skin!.skeleton.getBoneByName('mixamorig' + name)!;
      this.chains = ['LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg'].map(top => {
        const upper = bone(top);
        const lower = upper.children.find(c => c instanceof THREE.Bone) as THREE.Bone;
        const end = lower.children.find(c => c instanceof THREE.Bone) as THREE.Bone;
        return [upper, lower, end];
      });
      // The model's arms are short for its height (0.46 m shoulder to wrist at 1.8 m):
      // lengthen them so hands reach the stones without stretching at every move.
      this.rest = this.chains.map(([, lower, end], i) =>
        [lower.position.clone().multiplyScalar(i < 2 ? ARMS : 1), end.position.clone().multiplyScalar(i < 2 ? ARMS : 1)]);

      // Face the wall (-z), stand 1.8 m tall, hips just under the body centre.
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      const scale = HEIGHT / (box.max.y - box.min.y);
      scene.scale.setScalar(scale);
      scene.rotation.y = Math.PI / 2; // the model faces +x
      scene.updateMatrixWorld(true);
      bone('Hips').getWorldPosition(this.a);
      scene.position.set(-this.a.x, HIPS - this.a.y, -this.a.z);
      scene.updateMatrixWorld(true);
      this.length = this.chains.map(([upper, lower, end], i) => (i < 2 ? ARMS : 1) * (
        upper.getWorldPosition(this.a).distanceTo(lower.getWorldPosition(this.b)) +
        this.b.distanceTo(end.getWorldPosition(this.c))));

      // The game moves the body itself: drop the clips' root motion.
      this.mixer = new THREE.AnimationMixer(scene);
      this.actions = animations.slice(0, 5).map((clip, i) => {
        // The game moves and turns the body itself. The clips' hips are yawed about 40°
        // off the wall (and climb pitches them into a ladder): keep the hips square to the
        // rock, so switching clips never twists the whole body.
        clip.tracks = clip.tracks.filter(t => !t.name.endsWith('Hips.position') && !t.name.endsWith('Hips.quaternion'));
        const action = this.mixer!.clipAction(clip);
        if (i === JUMP) { action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; }
        return action;
      });
      this.root.add(scene);
      this.ready = true;
      this.play(CLIMB);
      onReady();
    });
  }

  /** Crossfade to a clip; a clip already playing carries on. */
  play(clip: number, restart = false): void {
    const next = this.actions[clip];
    if (!next) return;
    if (clip === this.current) {
      if (restart) next.reset().play();
      return;
    }
    // A clip still fading out picks up where it is, so a quick switch back never snaps to its start.
    if (!next.isRunning()) next.reset();
    next.setEffectiveWeight(1).play();
    const prev = this.actions[this.current];
    if (prev) prev.crossFadeTo(next, FADE, false);
    else next.fadeIn(FADE);
    this.current = clip;
  }

  /** Jump to a point in a clip, as a share of its length. */
  seek(clip: number, at: number): void {
    const action = this.actions[clip];
    if (action) action.time = at * action.getClip().duration;
  }

  /** Playback rate of a clip; 0 holds its pose. */
  speed(clip: number, timeScale: number): void {
    if (this.actions[clip]) this.actions[clip].timeScale = timeScale;
  }

  duration(clip: number): number {
    return this.actions[clip]?.getClip().duration ?? 1;
  }

  /**
   * Advance the clips. chest: breathing scale of the ribcage; up: the body's
   * up axis (world), which the helmet turns toward by `look`, to watch the route.
   */
  update(dt: number, chest: number, up: THREE.Vector3, look: number): void {
    if (!this.mixer) return;
    this.mixer.update(dt);
    if (this.chest && this.neck) {
      this.chest.scale.set(chest, 1, chest);
      this.neck.scale.set(1 / chest, 1, 1 / chest); // breathe with the ribs, not the helmet
    }
    this.root.updateMatrixWorld(true);
    if (this.spine && this.neck && this.top && look > 0) {
      // Chest off the rock, then the helmet up toward the next stones.
      this.spine.getWorldPosition(this.a);
      this.neck.getWorldPosition(this.b);
      this.turnBone(this.spine, this.from.subVectors(this.b, this.a), this.to.copy(up), look * .75);
      this.neck.getWorldPosition(this.a);
      this.top.getWorldPosition(this.b);
      this.turnBone(this.neck, this.from.subVectors(this.b, this.a), this.to.copy(up), look);
    }
  }

  /**
   * Shift the whole body toward the stones its limbs cannot reach (the hips
   * follow the hands up the wall), smoothed so it never jumps. `targets` are the
   * four limbs' world targets; `body` is the climber's group, for its rotation.
   */
  settle(targets: THREE.Vector3[], body: THREE.Object3D, weight: number, dt: number): void {
    if (!this.ready) return;
    this.mid.set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      this.chains[i][0].getWorldPosition(this.a);
      this.dir.subVectors(targets[i], this.a);
      if (i >= 2) this.dir.y += ANKLE;
      const excess = this.dir.length() - this.length[i] * 1.12;
      if (excess > 0) this.mid.addScaledVector(this.dir.normalize(), excess * .5);
    }
    // Into the body's own frame, added to where the shift already is.
    this.mid.applyQuaternion(this.parent.copy(body.quaternion).invert()).add(this.root.position);
    this.mid.z = THREE.MathUtils.clamp(this.mid.z, -.15, .08); // along the face, never into the rock
    this.mid.multiplyScalar(weight).clampLength(0, SETTLE);
    this.root.position.lerp(this.mid, 1 - Math.exp(-dt * 4)); // slow: the body drifts, never jumps
    this.root.updateMatrixWorld(true);
  }

  /**
   * Two-bone IK: bend a limb so its end bone reaches the world-space target,
   * the elbow or knee pointing along `bend` (world direction). weight 0 leaves
   * the clip's pose alone, 1 lands exactly on the target.
   */
  reach(limb: number, target: THREE.Vector3, bend: THREE.Vector3, weight: number): void {
    const chain = this.chains[limb];
    if (!chain || weight <= 0) return;
    const [upper, lower, end] = chain;
    const [lowerRest, endRest] = this.rest[limb];
    lower.position.copy(lowerRest);
    end.position.copy(endRest);
    upper.updateMatrixWorld(true);
    this.goal.copy(target);
    if (limb >= 2) this.goal.y += ANKLE;
    upper.getWorldPosition(this.a);
    lower.getWorldPosition(this.b);
    end.getWorldPosition(this.c);
    let ab = this.a.distanceTo(this.b), bc = this.b.distanceTo(this.c);
    this.dir.subVectors(this.goal, this.a);
    const dist = Math.max(1e-4, this.dir.length());
    this.dir.divideScalar(dist);

    // Stretch a little to reach a far stone, as the box rig did.
    const stretch = 1 + (THREE.MathUtils.clamp(dist / (ab + bc), 1, STRETCH) - 1) * weight;
    if (stretch > 1) {
      lower.position.multiplyScalar(stretch);
      end.position.multiplyScalar(stretch);
      ab *= stretch; bc *= stretch;
      upper.updateMatrixWorld(true);
      lower.getWorldPosition(this.b);
    }
    const d = Math.min(dist, (ab + bc) * .999);
    const cos = THREE.MathUtils.clamp((ab * ab + d * d - bc * bc) / (2 * ab * d), -1, 1);
    this.pole.copy(bend).addScaledVector(this.dir, -this.dir.dot(bend)).normalize();
    this.mid.copy(this.a).addScaledVector(this.dir, ab * cos).addScaledVector(this.pole, ab * Math.sqrt(1 - cos * cos));
    this.turnBone(upper, this.from.subVectors(this.b, this.a), this.to.subVectors(this.mid, this.a), weight);

    lower.getWorldPosition(this.b);
    end.getWorldPosition(this.c);
    this.goal.copy(this.a).addScaledVector(this.dir, d);
    this.turnBone(lower, this.from.subVectors(this.c, this.b), this.to.subVectors(this.goal, this.b), weight);
  }

  // Rotate a bone in world space so `from` swings onto `to`, by `weight`.
  private turnBone(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, weight: number): void {
    this.turn.setFromUnitVectors(from.normalize(), to.normalize());
    if (weight < 1) this.turn.copy(this.part.identity().slerp(this.turn, weight));
    bone.getWorldQuaternion(this.world);
    bone.parent!.getWorldQuaternion(this.parent);
    bone.quaternion.copy(this.parent.invert().multiply(this.turn.multiply(this.world)));
    bone.updateMatrixWorld(true);
  }
}
