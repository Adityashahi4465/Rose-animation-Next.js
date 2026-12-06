import * as THREE from 'three';
import {
  createMagicalEffects,
  createParticleRose,
  disposeObject3D,
  type DisplayMode,
  type FrameState,
  type SceneAnimation,
  type ViewportInfo,
} from '../../engine';
import { ENGINE_CONSTANTS } from '../../constants';
import { createRose } from './roseMesh';

export interface RoseAnimationConfig {
  maxParticles?: number;
  particleDensity?: number;
  particleSize?: number;
  particleBrightness?: number;
  greenEnergySpiral?: boolean;
  floatingParticles?: boolean;
  animationDuration?: number;
  spiralRotations?: number;
  trailLength?: number;
  energyBrightness?: number;
  energyParticleSize?: number;
  spiralParticleCount?: number;
  sparkParticleCount?: number;
}

/**
 * Self-contained Magical Rose animation.
 * Can be mounted directly in EngineHost or composed inside larger animations.
 */
export function createRoseAnimation(
  config: RoseAnimationConfig = {}
): SceneAnimation {
  const settings = {
    maxParticles: config.maxParticles ?? ENGINE_CONSTANTS.maxParticles,
    particleDensity:
      config.particleDensity ?? ENGINE_CONSTANTS.particleDensity,
    particleSize: config.particleSize ?? ENGINE_CONSTANTS.particleSize,
    particleBrightness:
      config.particleBrightness ?? ENGINE_CONSTANTS.particleBrightness,
    greenEnergySpiral:
      config.greenEnergySpiral ?? ENGINE_CONSTANTS.greenEnergySpiral,
    floatingParticles:
      config.floatingParticles ?? ENGINE_CONSTANTS.floatingParticles,
    animationDuration:
      config.animationDuration ?? ENGINE_CONSTANTS.animationDuration,
    spiralRotations:
      config.spiralRotations ?? ENGINE_CONSTANTS.spiralRotations,
    trailLength: config.trailLength ?? ENGINE_CONSTANTS.trailLength,
    energyBrightness:
      config.energyBrightness ?? ENGINE_CONSTANTS.energyBrightness,
    energyParticleSize:
      config.energyParticleSize ?? ENGINE_CONSTANTS.energyParticleSize,
    spiralParticleCount:
      config.spiralParticleCount ?? ENGINE_CONSTANTS.spiralParticleCount,
    sparkParticleCount:
      config.sparkParticleCount ?? ENGINE_CONSTANTS.sparkParticleCount,
  };

  const group = new THREE.Group();
  group.name = 'RoseAnimation';

  const rose = createRose();
  group.add(rose);

  const particles = createParticleRose(rose, settings.maxParticles);
  particles.geometry.setDrawRange(
    0,
    Math.min(settings.particleDensity, settings.maxParticles)
  );
  particles.material.uniforms.uSize.value = settings.particleSize;
  particles.material.uniforms.uBrightness.value = settings.particleBrightness;
  group.add(particles);

  const effects = createMagicalEffects(
    rose,
    settings.spiralParticleCount,
    settings.sparkParticleCount
  );
  effects.material.uniforms.uShowSpiral.value = settings.greenEnergySpiral
    ? 1
    : 0;
  effects.material.uniforms.uShowSparks.value = settings.floatingParticles
    ? 1
    : 0;
  effects.material.uniforms.uDuration.value = settings.animationDuration;
  effects.material.uniforms.uTurns.value = settings.spiralRotations;
  effects.material.uniforms.uTailLength.value = settings.trailLength;
  effects.material.uniforms.uBrightness.value = settings.energyBrightness;
  effects.material.uniforms.uSize.value = settings.energyParticleSize;
  group.add(effects);

  function setMode(mode: DisplayMode) {
    const isSolid = mode === 'solid';
    rose.visible = isSolid;
    particles.visible = !isSolid;
    effects.visible = !isSolid;
  }

  setMode(ENGINE_CONSTANTS.mode);

  return {
    id: 'rose',
    group,

    setMode,

    resize(viewport: ViewportInfo) {
      particles.material.uniforms.uPixelRatio.value = viewport.pixelRatio;
      particles.material.uniforms.uAspect.value = viewport.aspect;
      effects.material.uniforms.uPixelRatio.value = viewport.pixelRatio;
    },

    update(frame: FrameState) {
      particles.material.uniforms.uTime.value = frame.elapsed;
      particles.material.uniforms.uForm.value = frame.formation;
      particles.material.uniforms.uPointer.value.set(
        frame.pointer.x,
        frame.pointer.y
      );
      particles.material.uniforms.uPointerStrength.value =
        frame.pointer.strength;

      effects.material.uniforms.uTime.value = frame.elapsed;
      effects.material.uniforms.uForm.value = frame.formation;
    },

    dispose() {
      disposeObject3D(group);
    },
  };
}
