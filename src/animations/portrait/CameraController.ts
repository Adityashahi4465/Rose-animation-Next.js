import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { TimelineState } from './types';

export interface CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  resize(width: number, height: number): void;
  update(timeline: TimelineState, delta: number): void;
  reset(): void;
  dispose(): void;
}

export function createCameraController(
  domElement: HTMLElement
): CameraController {
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0.05, 5.4);

  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 2.6;
  controls.maxDistance = 10.5;
  controls.minPolarAngle = Math.PI * 0.28;
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.target.set(0, -0.04, 0);

  let userInteracting = false;
  let idleAfterInteract = 999;

  const onStart = () => {
    userInteracting = true;
    idleAfterInteract = 0;
  };
  const onEnd = () => {
    userInteracting = false;
  };

  controls.addEventListener('start', onStart);
  controls.addEventListener('end', onEnd);

  let aspect = 1;

  function computeResponsiveDistance(): number {
    // Frame the full portrait comfortably on both narrow mobile screens and wide desktops
    if (aspect < 0.85) {
      return Math.min(7.8, 4.15 / Math.max(0.42, aspect));
    }
    if (aspect < 1.25) {
      return 5.4;
    }
    return 4.85;
  }

  return {
    camera,
    controls,
    resize(width: number, height: number) {
      aspect = width / Math.max(1, height);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    update(timeline: TimelineState, delta: number) {
      if (!userInteracting) {
        idleAfterInteract += delta;
      }

      // Let user inspect freely; smoothly blend back to cinematic motion after 2.5s idle
      if (!userInteracting && idleAfterInteract > 2.5) {
        const baseDist = computeResponsiveDistance();
        const introExtra = (1 - timeline.p1Universe) * 1.15;

        // Cinematic inhale before blast -> heavy recoil kick & subtle shake on detonation
        const inhale =
          timeline.p5Blast > 0 && timeline.p5Blast < 0.22
            ? -Math.sin((timeline.p5Blast / 0.22) * Math.PI) * 0.18
            : 0;
        const wp = Math.max(0, (timeline.p5Blast - 0.16) / 0.84);
        const recoil =
          wp > 0
            ? Math.sin(Math.min(1, wp * 2.2) * Math.PI) *
              Math.exp(-wp * 3.5) *
              0.36
            : 0;
        const rumble =
          wp > 0 && wp < 0.45
            ? Math.sin(timeline.continuousTime * 42.0) *
              (1 - wp / 0.45) *
              0.03
            : 0;

        const dist = baseDist + introExtra + inhale + recoil;

        // Gentle cinematic 3D parallax (keeps face natural & undistorted)
        const gentleAngle = Math.sin(timeline.continuousTime * 0.24) * 0.05;
        const depthSweep =
          timeline.p6Composition > 0
            ? Math.sin((timeline.continuousTime - 25) * 0.34) *
              0.16 *
              timeline.p6Composition
            : 0;
        const yaw = gentleAngle + depthSweep + rumble * 0.35;
        const pitchY =
          -0.02 +
          Math.cos(timeline.continuousTime * 0.2) * 0.045 +
          timeline.p6Composition * 0.03 +
          rumble;

        const targetPos = new THREE.Vector3(
          Math.sin(yaw) * dist,
          pitchY,
          Math.cos(yaw) * dist
        );

        const lerpAlpha = 1 - Math.exp(-delta * 2.4);
        camera.position.lerp(targetPos, lerpAlpha);
        controls.target.lerp(
          new THREE.Vector3(0, aspect < 0.85 ? -0.08 : -0.03, 0),
          lerpAlpha
        );
      }

      controls.update(delta);
    },
    reset() {
      idleAfterInteract = 999;
      userInteracting = false;
      const dist = computeResponsiveDistance() + 1.15;
      camera.position.set(0, 0.04, dist);
      controls.target.set(0, -0.04, 0);
      controls.update();
    },
    dispose() {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
    },
  };
}
