import * as THREE from 'three';
import {
  createMagicalEffects,
  createMorphParticleSystem,
  disposeObject3D,
  type FrameState,
  type SceneAnimation,
  type ViewportInfo,
} from '../../engine';
import { ENGINE_CONSTANTS } from '../../constants';
import { createRose } from '../rose/roseMesh';

function createHeartMesh(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.35);
  shape.bezierCurveTo(0, 0.65, -0.5, 0.85, -0.8, 0.55);
  shape.bezierCurveTo(-1.15, 0.2, -0.95, -0.35, 0, -1.05);
  shape.bezierCurveTo(0.95, -0.35, 1.15, 0.2, 0.8, 0.55);
  shape.bezierCurveTo(0.5, 0.85, 0, 0.65, 0, 0.35);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 6,
    curveSegments: 32,
  });
  geometry.center();
  geometry.scale(1.15, 1.15, 1.15);

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xff2e63),
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 0.15, 0);
  return mesh;
}

export interface RoseMorphConfig {
  holdSeconds?: number;
  transitionSeconds?: number;
  disperseStrength?: number;
}

/**
 * Example composite/morph animation:
 * Reuses `createRose()` without modifying `src/animations/rose/`,
 * then distributes the same 70,000 particles and morphs them into a 3D Heart.
 *
 * Trigger by setting `activeAnimation: 'rose-morph'` in `src/constants.ts`.
 */
export function createRoseMorphAnimation(
  config: RoseMorphConfig = {}
): SceneAnimation {
  const holdSeconds = config.holdSeconds ?? 5.0;
  const transitionSeconds = config.transitionSeconds ?? 4.5;
  const cycleDuration = (holdSeconds + transitionSeconds) * 2;

  const group = new THREE.Group();
  group.name = 'RoseMorphAnimation';

  // Build source meshes only for sampling, then dispose temporary meshes
  const rose = createRose();
  const heart = createHeartMesh();

  const morphSystem = createMorphParticleSystem(
    [rose, heart],
    ENGINE_CONSTANTS.maxParticles,
    {
      size: ENGINE_CONSTANTS.particleSize,
      brightness: ENGINE_CONSTANTS.particleBrightness,
      disperseRadius: 1.0,
    }
  );

  const effects = createMagicalEffects(
    rose,
    ENGINE_CONSTANTS.spiralParticleCount,
    ENGINE_CONSTANTS.sparkParticleCount
  );
  effects.material.uniforms.uShowSpiral.value =
    ENGINE_CONSTANTS.greenEnergySpiral ? 1 : 0;
  effects.material.uniforms.uShowSparks.value =
    ENGINE_CONSTANTS.floatingParticles ? 1 : 0;
  effects.material.uniforms.uDuration.value =
    ENGINE_CONSTANTS.animationDuration;
  effects.material.uniforms.uTurns.value = ENGINE_CONSTANTS.spiralRotations;
  effects.material.uniforms.uTailLength.value = ENGINE_CONSTANTS.trailLength;
  effects.material.uniforms.uBrightness.value =
    ENGINE_CONSTANTS.energyBrightness;
  effects.material.uniforms.uSize.value = ENGINE_CONSTANTS.energyParticleSize;

  disposeObject3D(rose);
  disposeObject3D(heart);

  morphSystem.setDrawRange(ENGINE_CONSTANTS.particleDensity);
  morphSystem.setDisperseStrength(config.disperseStrength ?? 1.0);
  group.add(morphSystem.points);
  group.add(effects);

  return {
    id: 'rose-morph',
    group,

    resize(viewport: ViewportInfo) {
      morphSystem.resize(viewport);
      effects.material.uniforms.uPixelRatio.value = viewport.pixelRatio;
    },

    update(frame: FrameState) {
      const cycleTime = frame.elapsed % cycleDuration;
      let progress = 0;

      if (cycleTime < holdSeconds) {
        // Hold Stage 0 (Rose)
        progress = 0;
      } else if (cycleTime < holdSeconds + transitionSeconds) {
        // Disperse Rose particles -> Assemble Stage 1 (Heart)
        progress = (cycleTime - holdSeconds) / transitionSeconds;
      } else if (cycleTime < holdSeconds * 2 + transitionSeconds) {
        // Hold Stage 1 (Heart)
        progress = 1;
      } else {
        // Disperse Heart particles -> Re-assemble Stage 0 (Rose)
        const backTime =
          cycleTime - (holdSeconds * 2 + transitionSeconds);
        progress = 1 - backTime / transitionSeconds;
      }

      morphSystem.setTransition(0, 1, progress);
      morphSystem.update(frame);

      effects.material.uniforms.uTime.value = frame.elapsed;
      effects.material.uniforms.uForm.value = frame.formation;
    },

    dispose() {
      morphSystem.dispose();
      disposeObject3D(group);
    },
  };
}
