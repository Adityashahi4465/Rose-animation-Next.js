import * as THREE from 'three';
import { sampleObjectSurface, type SampledSurface } from './surfaceSampler';
import type { FrameState, ViewportInfo } from './types';

export type MorphStageInput = THREE.Object3D | SampledSurface;

export interface MorphParticleOptions {
  size?: number;
  brightness?: number;
  disperseRadius?: number;
}

export interface MorphParticleSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly stageCount: number;
  setDrawRange(count: number): void;
  setTransition(fromIndex: number, toIndex: number, progress: number): void;
  setDisperseStrength(strength: number): void;
  update(frame: FrameState): void;
  resize(viewport: ViewportInfo): void;
  dispose(): void;
}

function isSampledSurface(input: MorphStageInput): input is SampledSurface {
  return (
    'positions' in input &&
    'colors' in input &&
    input.positions instanceof Float32Array
  );
}

/**
 * GPU-driven morphing particle system.
 * Uses the SAME particle buffer to transition between multiple 3D shapes:
 * Shape A -> particles disperse/swirl outward -> re-assemble into Shape B.
 */
export function createMorphParticleSystem(
  stageInputs: MorphStageInput[],
  count: number,
  options: MorphParticleOptions = {}
): MorphParticleSystem {
  if (stageInputs.length < 2) {
    throw new Error('createMorphParticleSystem requires at least 2 stages');
  }

  const stages: SampledSurface[] = stageInputs.map((input) =>
    isSampledSurface(input) ? input : sampleObjectSurface(input, count)
  );

  const scatter = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const radiusScale = options.disperseRadius ?? 1.0;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const angle = Math.random() * Math.PI * 2;
    const radius = (1.6 + Math.random() * 2.8) * radiusScale;
    const height = (Math.random() - 0.5) * 4.2 * radiusScale;

    scatter[i3] = Math.cos(angle) * radius;
    scatter[i3 + 1] = height - 0.5;
    scatter[i3 + 2] = Math.sin(angle) * radius;
    seeds[i] = Math.random();
  }

  let currentFrom = 0;
  let currentTo = 1;

  const geometry = new THREE.BufferGeometry();
  const posAttrA = new THREE.BufferAttribute(
    new Float32Array(stages[0].positions),
    3
  );
  const posAttrB = new THREE.BufferAttribute(
    new Float32Array(stages[1].positions),
    3
  );
  const normalAttrA = new THREE.BufferAttribute(
    new Float32Array(stages[0].normals),
    3
  );
  const normalAttrB = new THREE.BufferAttribute(
    new Float32Array(stages[1].normals),
    3
  );
  const colorAttrA = new THREE.BufferAttribute(
    new Float32Array(stages[0].colors),
    3
  );
  const colorAttrB = new THREE.BufferAttribute(
    new Float32Array(stages[1].colors),
    3
  );

  geometry.setAttribute('position', posAttrA);
  geometry.setAttribute('aTargetB', posAttrB);
  geometry.setAttribute('aNormal', normalAttrA);
  geometry.setAttribute('aNormalB', normalAttrB);
  geometry.setAttribute('aColor', colorAttrA);
  geometry.setAttribute('aColorB', colorAttrB);
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uForm: { value: 0 },
      uMorph: { value: 0 },
      uDisperse: { value: 1.0 },
      uSize: { value: options.size ?? 1.6 },
      uBrightness: { value: options.brightness ?? 2.2 },
      uPixelRatio: { value: 1 },
      uAspect: { value: 1 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPointerStrength: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aTargetB;
      attribute vec3 aNormal;
      attribute vec3 aNormalB;
      attribute vec3 aColor;
      attribute vec3 aColorB;
      attribute vec3 aScatter;
      attribute float aSeed;

      uniform float uTime;
      uniform float uForm;
      uniform float uMorph;
      uniform float uDisperse;
      uniform float uSize;
      uniform float uBrightness;
      uniform float uPixelRatio;
      uniform float uAspect;
      uniform vec2 uPointer;
      uniform float uPointerStrength;

      varying vec3 vColor;
      varying float vForm;

      void main() {
        float morph = clamp(uMorph, 0.0, 1.0);
        // Smooth S-curve between shapes
        float t = smoothstep(0.0, 1.0, morph);
        // Bell curve peaking at morph = 0.5 so particles disperse then re-assemble
        float disperseBell = sin(morph * 3.14159265) * uDisperse;

        // Per-particle staggered formation (matches particleMesh.ts)
        float form = smoothstep(
          0.0,
          1.0,
          clamp(uForm * 1.35 - aSeed * 0.35, 0.0, 1.0)
        );
        vForm = form;

        vec3 shapePos = mix(position, aTargetB, t);
        vec3 baseNormal = normalize(mix(aNormal, aNormalB, t));
        vec3 baseColor = mix(aColor, aColorB, t);

        // Swirl & distribute outward during morph or when disassembled
        float spread = clamp((1.0 - form) + disperseBell * 0.85, 0.0, 1.0);
        vec3 swirlPos = aScatter;
        float angle = uTime * 0.15 + spread * 1.5 + aSeed * 0.35;
        float c = cos(angle);
        float s = sin(angle);
        swirlPos.xz = mat2(c, -s, s, c) * swirlPos.xz;

        vec3 pos = mix(shapePos, swirlPos, spread);

        // Subtle breathing movement along surface normal (matches particleMesh.ts)
        float movement = sin(uTime * 1.8 + aSeed * 42.0);
        pos += baseNormal * movement * 0.003;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);

        // 3D particle lighting & petal depth shading (matches particleMesh.ts)
        vec3 n = normalize(normalMatrix * baseNormal);
        vec3 lightDirection = normalize(vec3(0.4, 0.8, 0.9));
        float diffuse = abs(dot(n, lightDirection));
        vec3 viewDirection = normalize(-mv.xyz);
        float rim = pow(1.0 - abs(dot(n, viewDirection)), 2.0);
        float twinkle = 0.85 + 0.15 * sin(uTime * 2.0 + aSeed * 60.0);

        float peak = max(max(baseColor.r, baseColor.g), baseColor.b);
        vec3 hue = baseColor / max(peak, 0.001);
        float brightness = mix(0.35, 1.0, sqrt(clamp(peak, 0.0, 1.0)));
        float shade = 0.25 + diffuse * 1.1 + rim * 0.35;
        float colorBoost = baseColor.g > baseColor.r ? 1.45 : 1.0;

        vColor =
          hue *
          brightness *
          shade *
          twinkle *
          colorBoost *
          (0.65 + aSeed * 0.7) *
          uBrightness;

        // Cursor repulsion
        vec4 projected = projectionMatrix * mv;
        vec2 ndc = projected.xy / max(projected.w, 0.001);
        vec2 correction = vec2(uAspect, 1.0);
        vec2 diff = (ndc - uPointer) * correction;
        float dist = length(diff);
        float influence = 1.0 - smoothstep(0.0, 0.20, dist);
        vec2 dir = diff / max(dist, 0.001);
        vec2 push = dir / correction * influence * uPointerStrength * 0.07 * form;

        mv.xy += push * (-mv.z) / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
        gl_Position = projectionMatrix * mv;

        gl_PointSize = clamp(
          uSize * uPixelRatio * 6.0 / max(0.1, -mv.z) * (0.7 + aSeed * 0.6),
          1.0,
          12.0
        );
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vForm;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv) * 2.0;
        if (d > 0.92) discard;

        float core = exp(-d * d * 3.5);
        float intensity = core * 0.85 + 0.15;
        gl_FragColor = vec4(vColor * intensity * mix(0.7, 1.0, vForm), 1.0);
      }
    `,
    transparent: false,
    depthTest: true,
    depthWrite: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'MorphParticleSystem';
  points.frustumCulled = false;

  return {
    points,
    stageCount: stages.length,

    setDrawRange(visibleCount: number) {
      geometry.setDrawRange(0, Math.min(visibleCount, count));
    },

    setTransition(fromIndex: number, toIndex: number, progress: number) {
      const from = ((fromIndex % stages.length) + stages.length) % stages.length;
      const to = ((toIndex % stages.length) + stages.length) % stages.length;

      if (from !== currentFrom) {
        posAttrA.array.set(stages[from].positions);
        posAttrA.needsUpdate = true;
        normalAttrA.array.set(stages[from].normals);
        normalAttrA.needsUpdate = true;
        colorAttrA.array.set(stages[from].colors);
        colorAttrA.needsUpdate = true;
        currentFrom = from;
      }

      if (to !== currentTo) {
        posAttrB.array.set(stages[to].positions);
        posAttrB.needsUpdate = true;
        normalAttrB.array.set(stages[to].normals);
        normalAttrB.needsUpdate = true;
        colorAttrB.array.set(stages[to].colors);
        colorAttrB.needsUpdate = true;
        currentTo = to;
      }

      material.uniforms.uMorph.value = progress;
    },

    setDisperseStrength(strength: number) {
      material.uniforms.uDisperse.value = strength;
    },

    update(frame: FrameState) {
      material.uniforms.uTime.value = frame.elapsed;
      material.uniforms.uForm.value = frame.formation;
      material.uniforms.uPointer.value.set(frame.pointer.x, frame.pointer.y);
      material.uniforms.uPointerStrength.value = frame.pointer.strength;
    },

    resize(viewport: ViewportInfo) {
      material.uniforms.uPixelRatio.value = viewport.pixelRatio;
      material.uniforms.uAspect.value = viewport.aspect;
    },

    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
