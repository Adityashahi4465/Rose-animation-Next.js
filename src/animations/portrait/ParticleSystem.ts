import * as THREE from 'three';
import type { SampledPortraitData, TimelineState } from './types';

export interface PortraitParticleSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  setDrawCount(count: number, sizeMultiplier?: number): void;
  update(
    timeline: TimelineState,
    pixelRatio: number,
    aspect: number,
    pointer: THREE.Vector2,
    pointerStrength: number
  ): void;
  dispose(): void;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aInitPos;
  attribute vec3 aVel;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aSeed;
  attribute float aGroup;
  attribute float aDelay;
  attribute float aDepth;
  attribute float aBuildTime;

  uniform float uTime;
  uniform float uTimelineSec;
  uniform float uPixelRatio;
  uniform float uAspect;
  uniform float uSizeScale;
  uniform float uBrightness;
  uniform vec2 uPointer;
  uniform float uPointerStrength;
  uniform float uUniverseProg;
  uniform float uBlastProg;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vArrival;

  float easeQuintic(float t) {
    float x = clamp(t, 0.0, 1.0);
    return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
  }

  void main() {
    float flightDur = 2.0;
    float raw = clamp((uTimelineSec - (aBuildTime - flightDur)) / flightDur, 0.0, 1.0);
    float f = easeQuintic(raw);

    // Organic swirling flight arc from cosmic void -> target build coordinate
    float flightArc = sin(f * 3.14159265);
    float swirlAngle = (1.0 - f) * (2.4 + aSeed * 2.0) + uTime * 0.22;
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);

    vec3 initRotated = aInitPos;
    initRotated.x = aInitPos.x * cs - aInitPos.z * sn * 0.5;
    initRotated.z = aInitPos.x * sn * 0.5 + aInitPos.z * cs;
    initRotated += aVel * (1.0 - f) * 0.4;

    vec3 pos = mix(initRotated, position, f);
    pos += vec3(
      cos(aSeed * 25.0 + uTime * 0.9),
      sin(aSeed * 31.0 + uTime * 0.7),
      sin(aSeed * 19.0 - uTime * 0.8)
    ) * flightArc * (0.14 + aSeed * 0.2);

    // Heartbeat gather (uBlastProg 0..0.22) -> expanding golden shockwave blast (0.22..1.0)
    vec2 center = vec2(0.06, -0.08);
    vec2 radVec = pos.xy - center;
    float radDist = length(radVec);
    vec2 radDir = radDist > 0.001 ? radVec / radDist : vec2(0.0, 1.0);

    float beatPulse = sin(clamp(uBlastProg / 0.18, 0.0, 1.0) * 3.14159265);
    float waveProgress = clamp((uBlastProg - 0.16) / 0.84, 0.0, 1.0);
    float waveR = pow(waveProgress, 0.72) * 2.5;
    float waveHit = exp(-pow((radDist - waveR) * 3.8, 2.0)) * step(0.001, waveProgress);
    float wavePassed = smoothstep(waveR - 0.12, waveR + 0.16, radDist);
    float postWave = 1.0 - wavePassed;

    // Strong heartbeat compression inward, then heavy explosive shockwave scatter outward
    pos.xy -= radDir * beatPulse * 0.11 * radDist * f;
    pos.xy += radDir * waveHit * (0.24 + aSeed * 0.34) * f;
    pos.z += (waveHit * (0.22 + aSeed * 0.32) - beatPulse * 0.06) * f;

    // Gentle living float
    pos += vec3(
      sin(uTime * 0.9 + aSeed * 17.0) * 0.004,
      sin(uTime * 1.4 + aSeed * 48.0) * 0.004,
      cos(uTime * 1.1 + aSeed * 29.0) * 0.005
    ) * f;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vec4 clip = projectionMatrix * mv;

    // Interactive cursor repulsion
    vec2 ndc = clip.xy / max(clip.w, 0.0001);
    vec2 diff = ndc - uPointer;
    diff.x *= uAspect;
    float dist = length(diff);
    float push = (1.0 - smoothstep(0.0, 0.24, dist)) * uPointerStrength * 0.075 * f;
    clip.xy += normalize(diff + vec2(0.0001)) * push * clip.w / vec2(uAspect, 1.0);

    gl_Position = clip;

    // All particles stay visible building the pure-particle portrait until the shockwave passes!
    float reveal = smoothstep(0.0, 0.25, raw);

    float residual = 0.0;
    if (aGroup < 0.5) {
      residual = aSeed > 0.56 ? 0.38 : 0.06;
    } else if (aGroup < 1.5) {
      residual = aSeed > 0.52 ? 0.44 : 0.04;
    } else if (aGroup > 5.5) {
      residual = aSeed > 0.78 ? 0.34 : 0.0;
    }
    float postFade = mix(1.0, residual, postWave * smoothstep(0.15, 0.45, uBlastProg));

    float buildBurst = exp(-pow((raw - 0.88) * 5.0, 2.0));
    float blastFlash = (beatPulse * 1.15 + waveHit * 3.4);
    float twinkle = 0.78 + 0.22 * sin(uTime * 2.8 + aSeed * 91.0);

    // During pure-particle sculpture (uBlastProg < 0.18), keep true portrait colors crisp;
    // flash blazing golden-rose during flight and shockwave detonation!
    vec3 sparkTint = mix(aColor, vec3(1.0, 0.84, 0.46), clamp(flightArc * 0.55 + blastFlash * 0.55, 0.0, 1.0));
    float targetSettledScale = aGroup > 5.5 ? 0.66 : (aGroup > 0.5 && aGroup < 1.5 ? 0.88 : 0.82);
    float settledScale = mix(1.0, targetSettledScale, postWave * smoothstep(0.15, 0.45, uBlastProg));

    vColor = sparkTint * twinkle * (1.0 + flightArc * 1.55 + buildBurst * 1.35 + blastFlash) * uBrightness * settledScale;
    vAlpha = clamp(reveal * (0.86 + 0.14 * aSeed) * postFade, 0.0, 1.0);
    vSeed = aSeed;
    vArrival = f;

    float depthScale = clamp(4.8 / max(0.8, -mv.z), 0.55, 2.2);
    float arrivalSize = mix(1.45, 0.96, f) + buildBurst * 0.35 + waveHit * 1.25;
    float starBoost = aSeed > 0.975 ? 1.55 : 1.0;
    gl_PointSize = clamp(
      aSize * uSizeScale * arrivalSize * settledScale * starBoost * uPixelRatio * depthScale * 1.92,
      1.1,
      12.0
    );
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;
  varying float vArrival;

  void main() {
    if (vAlpha < 0.008) discard;

    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 6.2);
    float halo = exp(-d * d * 2.0) * 0.34;
    float edge = 1.0 - smoothstep(0.55, 1.0, d);

    vec3 hotCore = mix(vColor, vec3(1.0, 0.95, 0.86), core * 0.32);
    vec3 finalRgb = hotCore * (core * 1.05 + halo);

    gl_FragColor = vec4(finalRgb, vAlpha * edge);
  }
`;

export function createPortraitParticleSystem(
  data: SampledPortraitData
): PortraitParticleSystem {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(data.targetPositions, 3)
  );
  geometry.setAttribute(
    'aInitPos',
    new THREE.BufferAttribute(data.initialPositions, 3)
  );
  geometry.setAttribute('aVel', new THREE.BufferAttribute(data.velocities, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(data.sizes, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(data.colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(data.seeds, 1));
  geometry.setAttribute('aGroup', new THREE.BufferAttribute(data.groups, 1));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(data.delays, 1));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(data.depths, 1));
  geometry.setAttribute(
    'aBuildTime',
    new THREE.BufferAttribute(data.buildTimes, 1)
  );
  geometry.setDrawRange(0, data.count);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uTimelineSec: { value: 0 },
      uPixelRatio: { value: 1 },
      uAspect: { value: 1 },
      uSizeScale: { value: 1.0 },
      uBrightness: { value: 0.95 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPointerStrength: { value: 0 },
      uUniverseProg: { value: 0 },
      uBlastProg: { value: 0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'PortraitParticleSystem';
  points.frustumCulled = false;
  points.renderOrder = 2;

  return {
    points,
    setDrawCount(count: number, sizeMultiplier = 1.0) {
      geometry.setDrawRange(0, Math.min(count, data.count));
      material.uniforms.uSizeScale.value = sizeMultiplier;
    },
    update(timeline, pixelRatio, aspect, pointer, pointerStrength) {
      const u = material.uniforms;
      u.uTime.value = timeline.continuousTime;
      u.uTimelineSec.value = timeline.time;
      u.uPixelRatio.value = pixelRatio;
      u.uAspect.value = aspect;
      u.uPointer.value.copy(pointer);
      u.uPointerStrength.value = pointerStrength;
      u.uUniverseProg.value = timeline.p1Universe;
      u.uBlastProg.value = timeline.p5Blast;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
