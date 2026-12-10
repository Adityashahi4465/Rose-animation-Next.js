import * as THREE from 'three';
import type { TimelineState } from './types';

export interface FloatingParticlesSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  setDrawCount(count: number): void;
  update(timeline: TimelineState, pixelRatio: number): void;
  dispose(): void;
}

export function createFloatingParticlesSystem(
  maxCount: number
): FloatingParticlesSystem {
  const positions = new Float32Array(maxCount * 3);
  const seeds = new Float32Array(maxCount * 3);
  const sizes = new Float32Array(maxCount);
  const colors = new Float32Array(maxCount * 3);

  let s = 445566;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const palette: [number, number, number][] = [
    [0.54, 0.24, 0.88], // deep purple bokeh
    [0.85, 0.34, 0.76], // magenta bokeh
    [1.0, 0.62, 0.34],  // warm amber spark
    [1.0, 0.82, 0.52],  // golden starlight
  ];

  for (let i = 0; i < maxCount; i++) {
    const i3 = i * 3;
    const radius = 0.7 + rand() * 5.4;
    const theta = rand() * Math.PI * 2;
    const y = (rand() - 0.5) * 4.8;

    positions[i3] = Math.cos(theta) * radius;
    positions[i3 + 1] = y;
    positions[i3 + 2] = Math.sin(theta) * radius - 0.9;

    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();

    // Mix tiny sharp sparks (82%) and large dreamy out-of-focus bokeh orbs (18%)
    const isBokeh = rand() > 0.82;
    sizes[i] = isBokeh ? 5.5 + rand() * 7.5 : 0.7 + rand() * 1.45;

    const col = palette[Math.floor(rand() * palette.length)];
    colors[i3] = col[0];
    colors[i3 + 1] = col[1];
    colors[i3 + 2] = col[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uUniverseProg: { value: 0 },
      uFinalProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute float aSize;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uUniverseProg;
      uniform float uFinalProg;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vBokeh;

      void main() {
        // Gradually increase density during Phase 1 (0-4s)
        float birthThreshold = aSeed.x * 0.92;
        float appear = smoothstep(birthThreshold, birthThreshold + 0.16, uUniverseProg);

        // Organic 3D drift
        float t = uTime * (0.14 + aSeed.y * 0.18);
        vec3 pos = position;
        pos.x += sin(t + aSeed.z * 25.0) * 0.28;
        pos.y += cos(t * 0.8 + aSeed.x * 31.0) * 0.24 + mod(uTime * 0.045 + aSeed.y, 1.0) * 0.4 - 0.2;
        pos.z += sin(t * 1.1 + aSeed.y * 19.0) * 0.28;

        // Gentle orbital rotation in deep space
        float ang = uTime * (0.04 + aSeed.z * 0.05);
        float cs = cos(ang);
        float sn = sin(ang);
        pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.55 + 0.45 * sin(uTime * (1.5 + aSeed.z * 2.0) + aSeed.x * 60.0);
        float isBokeh = step(4.5, aSize);
        float boost = mix(0.62, 0.26, isBokeh) * (1.0 + uFinalProg * 0.25);

        vColor = aColor * (0.9 + 0.35 * twinkle);
        vAlpha = appear * twinkle * boost;
        vBokeh = isBokeh;

        float depthScale = clamp(4.8 / max(1.0, -mv.z), 0.45, 2.2);
        gl_PointSize = clamp(aSize * uPixelRatio * depthScale * 2.4, 1.0, 44.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vBokeh;

      void main() {
        if (vAlpha < 0.005) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        // Crisp glowing star spark vs dreamy soft out-of-focus lens bokeh (no harsh rings)
        float star = exp(-d * d * 6.8);
        float softDisc = pow(max(0.0, 1.0 - d * d), 1.75) * 0.34;
        float bokehCenter = exp(-d * d * 18.0) * 0.52;
        float shape = mix(star, softDisc + bokehCenter, vBokeh);

        vec3 col = mix(vColor, vec3(1.0, 0.94, 0.88), bokehCenter * vBokeh * 0.48);
        gl_FragColor = vec4(col, vAlpha * shape);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'FloatingParticles';
  points.frustumCulled = false;
  points.renderOrder = 1;

  return {
    points,
    setDrawCount(count: number) {
      geometry.setDrawRange(0, Math.min(count, maxCount));
    },
    update(timeline: TimelineState, pixelRatio: number) {
      const u = material.uniforms;
      u.uTime.value = timeline.continuousTime;
      u.uPixelRatio.value = pixelRatio;
      u.uUniverseProg.value = timeline.p1Universe;
      u.uFinalProg.value = timeline.p6Composition;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
