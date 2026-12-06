import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  DisplayMode,
  QualityLevel,
  SceneAnimation,
  ViewportInfo,
} from './types';

export interface EngineHostOptions {
  mode: DisplayMode;
  quality: QualityLevel;
  maxPixelRatio: Record<QualityLevel, number>;
  minAdaptivePixelRatio: number;
  pixelRatioStep: number;
  fpsDropThreshold: number;
  cinematicGlow: number;
  bloomRadius: number;
  bloomThreshold: number;
  cursorRepulsion: boolean;
  autoRotate: boolean;
  autoRotateSpeed: number;
  cameraFov: number;
  cameraPosition: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
  formationSpeed?: number;
  onFps?: (fps: number, drawCalls: number) => void;
}

/**
 * Reusable Three.js host that manages rendering, bloom post-processing,
 * camera controls, 120 FPS adaptive quality, and mounted SceneAnimations.
 */
export class EngineHost {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;

  private readonly container: HTMLElement;
  private readonly options: EngineHostOptions;
  private readonly resizeObserver: ResizeObserver;

  private activeAnimation: SceneAnimation | null = null;
  private mode: DisplayMode;
  private formation = 0;
  private targetFormation = 1;
  private pointerActive = false;
  private pointerStrength = 0;
  private readonly pointerPos = new THREE.Vector2();
  private elapsed = 0;

  private adaptiveMaxPixelRatio: number;
  private lowFpsStreak = 0;
  private previous = performance.now();
  private fpsTime = this.previous;
  private frames = 0;

  private viewport: ViewportInfo = {
    width: 1,
    height: 1,
    aspect: 1,
    pixelRatio: 1,
  };

  constructor(container: HTMLElement, options: EngineHostOptions) {
    this.container = container;
    this.options = options;
    this.mode = options.mode;
    this.adaptiveMaxPixelRatio = options.maxPixelRatio[options.quality];

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    // Camera
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.camera = new THREE.PerspectiveCamera(
      options.cameraFov,
      width / height,
      0.1,
      100
    );
    this.camera.position.set(...options.cameraPosition);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.setSize(width, height);
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...options.cameraTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.autoRotate = options.autoRotate;
    this.controls.autoRotateSpeed = options.autoRotateSpeed;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 18;
    this.controls.update();
    this.controls.saveState();

    // Post-processing
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      options.cinematicGlow,
      options.bloomRadius,
      options.bloomThreshold
    );
    this.bloomPass.enabled = this.mode !== 'solid';
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Lighting for solid mode
    this.scene.add(new THREE.HemisphereLight(0xffe9e5, 0x313d45, 1.8));
    this.addDirectionalLight(0xffe6e1, 3.2, 3, 5, 4);
    this.addDirectionalLight(0xff7b9b, 1.6, -3, 1, -3);
    this.addDirectionalLight(0xd5e8ff, 0.7, -4, 2, 4);

    // Pointer & resize listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();

    // Start loop
    this.renderer.setAnimationLoop(this.tick);
  }

  private addDirectionalLight(
    color: number,
    intensity: number,
    x: number,
    y: number,
    z: number
  ) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(x, y, z);
    this.scene.add(light);
  }

  mount(animation: SceneAnimation): void {
    if (this.activeAnimation) {
      this.scene.remove(this.activeAnimation.group);
      this.activeAnimation.dispose();
      this.activeAnimation = null;
    }

    this.activeAnimation = animation;
    this.scene.add(animation.group);
    animation.setMode?.(this.mode);
    animation.resize?.(this.viewport);
  }

  setFormationTarget(target: 0 | 1): void {
    this.targetFormation = target;
  }

  replayFormation(): void {
    this.formation = 0;
    this.targetFormation = 1;
  }

  setMode(mode: DisplayMode): void {
    this.mode = mode;
    this.bloomPass.enabled = mode !== 'solid';
    this.activeAnimation?.setMode?.(mode);
  }

  setAutoRotate(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  resetCamera(): void {
    this.controls.reset();
  }

  readonly resize = (): void => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;

    const pixelRatio = Math.min(
      window.devicePixelRatio,
      this.adaptiveMaxPixelRatio
    );
    const aspect = width / height;

    this.viewport = { width, height, aspect, pixelRatio };

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);

    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.activeAnimation?.resize?.(this.viewport);
  };

  private readonly updatePointer = (event: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerPos.set(x, y);
    this.pointerActive = true;
  };

  private readonly onPointerLeave = (): void => {
    this.pointerActive = false;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') {
      this.pointerActive = false;
    }
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.updatePointer);
    dom.addEventListener('pointerdown', this.updatePointer);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointercancel', this.onPointerLeave);
    window.addEventListener('resize', this.resize);
  }

  private readonly tick = (now: number): void => {
    const delta = Math.min(Math.max((now - this.previous) / 1000, 0), 0.1);
    this.previous = now;
    this.elapsed += delta;

    this.controls.update(delta);

    const distance = this.targetFormation - this.formation;
    const step = Math.min(
      Math.abs(distance),
      delta * (this.options.formationSpeed ?? 0.46)
    );
    this.formation += Math.sign(distance) * step;

    const targetPointer =
      this.pointerActive &&
      this.options.cursorRepulsion &&
      this.mode !== 'solid'
        ? 1
        : 0;

    this.pointerStrength +=
      (targetPointer - this.pointerStrength) * (1 - Math.exp(-delta * 8));

    this.activeAnimation?.update({
      elapsed: this.elapsed,
      delta,
      formation: this.formation,
      pointer: {
        x: this.pointerPos.x,
        y: this.pointerPos.y,
        strength: this.pointerStrength,
      },
      mode: this.mode,
      viewport: this.viewport,
    });

    this.renderer.info.reset();
    this.composer.render(delta);

    // FPS monitoring & 120 FPS adaptive pixel-ratio guard
    this.frames++;
    if (now - this.fpsTime >= 1000) {
      const fps = Math.round((this.frames * 1000) / (now - this.fpsTime));

      if (fps < this.options.fpsDropThreshold) {
        this.lowFpsStreak++;
        if (
          this.lowFpsStreak >= 2 &&
          this.adaptiveMaxPixelRatio > this.options.minAdaptivePixelRatio
        ) {
          this.adaptiveMaxPixelRatio = Math.max(
            this.options.minAdaptivePixelRatio,
            Number(
              (this.adaptiveMaxPixelRatio - this.options.pixelRatioStep).toFixed(
                2
              )
            )
          );
          this.lowFpsStreak = 0;
          this.resize();
        }
      } else {
        this.lowFpsStreak = 0;
      }

      this.options.onFps?.(fps, this.renderer.info.render.calls);
      this.frames = 0;
      this.fpsTime = now;
    }
  };

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resize);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.updatePointer);
    dom.removeEventListener('pointerdown', this.updatePointer);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointercancel', this.onPointerLeave);

    if (this.activeAnimation) {
      this.scene.remove(this.activeAnimation.group);
      this.activeAnimation.dispose();
      this.activeAnimation = null;
    }

    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
