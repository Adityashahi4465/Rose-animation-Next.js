import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface PostProcessingPipeline {
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  resize(width: number, height: number, pixelRatio: number): void;
  render(): void;
  dispose(): void;
}

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): PostProcessingPipeline {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);

  // Threshold > 0.78 keeps normal face skin crisp while HDR comet heads & sparks bloom
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(1, 1),
    0.95, // strength (increase for stronger overall glow, decrease for less)
    0.95, // radius
    0.98  // threshold (higher = only brightest sparks bloom; lower = face skin glows too)
  );

  const outputPass = new OutputPass();

  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  return {
    composer,
    bloomPass,
    resize(width: number, height: number, pixelRatio: number) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      bloomPass.resolution.set(width, height);
    },
    render() {
      composer.render();
    },
    dispose() {
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
    },
  };
}
