import * as THREE from 'three';
import { buildHairStrandDefs, type StrandCurveDef } from './portraitLandmarks';
import type { TimelineState } from './types';

export interface HairStrandsSystem {
  readonly group: THREE.Group;
  setParticleCount(count: number): void;
  update(timeline: TimelineState, pixelRatio: number): void;
  dispose(): void;
}

const TINT_COLORS: Record<StrandCurveDef['tint'], [number, number, number]> = {
  violet: [0.46, 0.3, 0.42],   // soft muted plum-espresso
  magenta: [0.68, 0.44, 0.42], // warm rose-chestnut
  pink: [0.88, 0.68, 0.56],    // soft champagne peach
  gold: [0.98, 0.82, 0.52],    // warm candlelight gold
};

function createMergedStrandTubes(
  strands: StrandCurveDef[]
): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const tubularSegments = 56;
  const radialSegments = 5;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const progressAttr: number[] = [];
  const delayAttr: number[] = [];
  const layerAttr: number[] = [];
  const colorAttr: number[] = [];
  const indices: number[] = [];

  let vertexOffset = 0;

  strands.forEach((strand, idx) => {
    const tube = new THREE.TubeGeometry(
      strand.curve,
      tubularSegments,
      strand.thickness * 0.36,
      radialSegments,
      false
    );

    const pos = tube.getAttribute('position');
    const norm = tube.getAttribute('normal');
    const uv = tube.getAttribute('uv');
    const idxBuf = tube.getIndex();
    const col = TINT_COLORS[strand.tint];
    const layer = idx >= 24 ? 1.0 : 0.0;

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      const u = uv.getX(i);
      const v = uv.getY(i);
      uvs.push(u, v);
      progressAttr.push(u);
      delayAttr.push(strand.delay);
      layerAttr.push(layer);
      colorAttr.push(col[0], col[1], col[2]);
    }

    if (idxBuf) {
      for (let i = 0; i < idxBuf.count; i++) {
        indices.push(idxBuf.getX(i) + vertexOffset);
      }
    }

    vertexOffset += pos.count;
    tube.dispose();
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    'aProgress',
    new THREE.Float32BufferAttribute(progressAttr, 1)
  );
  geometry.setAttribute(
    'aDelay',
    new THREE.Float32BufferAttribute(delayAttr, 1)
  );
  geometry.setAttribute(
    'aLayer',
    new THREE.Float32BufferAttribute(layerAttr, 1)
  );
  geometry.setAttribute(
    'aColor',
    new THREE.Float32BufferAttribute(colorAttr, 3)
  );
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHairProg: { value: 0 },
      uFillProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      attribute float aDelay;
      attribute float aLayer;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uHairProg;
      uniform float uFillProg;

      varying float vProgress;
      varying float vReveal;
      varying float vLayer;
      varying vec3 vColor;
      varying vec3 vNormal;

      void main() {
        float phase = aLayer < 0.5 ? uHairProg : uFillProg;
        float reveal = clamp(phase * 1.45 - aDelay * 0.45, 0.0, 1.0);
        reveal = reveal * reveal * (3.0 - 2.0 * reveal);

        // Gentle breeze sway increasing toward the lower strand tips
        vec3 pos = position;
        float sway = sin(uTime * 1.15 + aProgress * 4.5 + aDelay * 12.0) * 0.014 * aProgress * aProgress;
        pos.x += sway;
        pos.z += cos(uTime * 0.9 + aProgress * 3.5 + aDelay * 9.0) * 0.008 * aProgress;

        vProgress = aProgress;
        vReveal = reveal;
        vLayer = aLayer;
        vColor = aColor;
        vNormal = normalize(normalMatrix * normal);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFillProg;

      varying float vProgress;
      varying float vReveal;
      varying float vLayer;
      varying vec3 vColor;
      varying vec3 vNormal;

      void main() {
        if (vReveal <= 0.005) discard;
        if (vProgress > vReveal) discard;

        // Soft taper at head and tail, plus bright luminous tip while drawing
        float tipDist = max(0.0, vReveal - vProgress);
        float drawTip = exp(-tipDist * 32.0) * (1.0 - smoothstep(0.92, 1.0, vReveal));
        float taper = smoothstep(0.0, 0.05, vProgress) * (1.0 - smoothstep(0.92, 1.0, vProgress));

        // Flowing energy pulse along hair wisps; settles into delicate natural silk sheen
        float pulse = 0.72 + 0.28 * sin(vProgress * 12.0 - uTime * 2.2);
        float rim = 0.65 + 0.35 * (1.0 - abs(vNormal.z));
        float settle = mix(1.0, 0.16, uFillProg);

        vec3 glowCol = mix(vColor, vec3(1.0, 0.92, 0.8), drawTip * 0.85);
        float alpha = (0.28 + 0.22 * pulse) * taper * (vLayer > 0.5 ? 0.35 : 0.55) * settle + drawTip * 0.72;

        gl_FragColor = vec4(glowCol * (0.9 + drawTip * 2.0) * rim, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'HairStrandCurves';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

function createStrandFollowerParticles(
  strands: StrandCurveDef[],
  maxParticles: number
): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const positions = new Float32Array(maxParticles * 3);
  const tangents = new Float32Array(maxParticles * 3);
  const curveT = new Float32Array(maxParticles);
  const delays = new Float32Array(maxParticles);
  const layers = new Float32Array(maxParticles);
  const seeds = new Float32Array(maxParticles);
  const colors = new Float32Array(maxParticles * 3);

  // Deterministic pseudo-random generator
  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();

  for (let i = 0; i < maxParticles; i++) {
    const strandIdx = Math.floor(rand() * strands.length);
    const strand = strands[strandIdx];
    const t = rand();
    strand.curve.getPointAt(t, p);
    strand.curve.getTangentAt(t, tan);

    // Offset slightly around the strand core for lush volume
    const r = (rand() - 0.5) * 0.042;
    const angle = rand() * Math.PI * 2;
    const i3 = i * 3;
    positions[i3] = p.x + Math.cos(angle) * r;
    positions[i3 + 1] = p.y + Math.sin(angle) * r;
    positions[i3 + 2] = p.z + (rand() - 0.5) * 0.04;

    tangents[i3] = tan.x;
    tangents[i3 + 1] = tan.y;
    tangents[i3 + 2] = tan.z;

    curveT[i] = t;
    delays[i] = strand.delay;
    layers[i] = i % 3 === 0 ? 1.0 : 0.0; // 1/3rd bloom in Phase 5 for extra hair density
    seeds[i] = rand();

    const baseCol = TINT_COLORS[strand.tint];
    const goldBoost = rand() > 0.84 ? 0.45 : 0.0;
    colors[i3] = Math.min(1, baseCol[0] + goldBoost * 0.4);
    colors[i3 + 1] = Math.min(1, baseCol[1] + goldBoost * 0.55);
    colors[i3 + 2] = Math.min(1, baseCol[2] * (1 - goldBoost * 0.4));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geometry.setAttribute('aCurveT', new THREE.BufferAttribute(curveT, 1));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uHairProg: { value: 0 },
      uFillProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aTangent;
      attribute float aCurveT;
      attribute float aDelay;
      attribute float aLayer;
      attribute float aSeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uHairProg;
      uniform float uFillProg;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float phase = aLayer < 0.5 ? uHairProg : uFillProg;
        float reveal = clamp(phase * 1.45 - aDelay * 0.45, 0.0, 1.0);
        reveal = reveal * reveal * (3.0 - 2.0 * reveal);

        // Particle illuminates as the strand's glowing tip passes its curve position aCurveT
        float passed = smoothstep(aCurveT - 0.08, aCurveT + 0.02, reveal);
        float tipPulse = exp(-abs(reveal - aCurveT) * 20.0) * (1.0 - smoothstep(0.92, 1.0, reveal));

        // Gentle travel along the strand tangent + soft breathing drift
        float flow = fract(aCurveT + uTime * (0.04 + aSeed * 0.04)) - aCurveT;
        vec3 pos = position + aTangent * sin(uTime * 1.2 + aSeed * 30.0) * 0.015;
        pos.x += sin(uTime * 1.15 + aCurveT * 4.5 + aDelay * 12.0) * 0.014 * aCurveT * aCurveT;
        // Swirl slightly before locking onto strand
        pos += vec3(cos(aSeed * 22.0), sin(aSeed * 19.0), sin(aSeed * 27.0)) * tipPulse * 0.04;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.72 + 0.28 * sin(uTime * 3.1 + aSeed * 64.0);
        float settle = mix(1.0, 0.38, uFillProg);
        vColor = mix(aColor, vec3(1.0, 0.9, 0.76), tipPulse * 0.7) * (1.0 + tipPulse * 1.6);
        vAlpha = passed * twinkle * settle * (0.46 + 0.32 * aSeed + tipPulse * 0.45) * (0.7 + 0.3 * abs(flow));
        if (reveal <= 0.01) vAlpha = 0.0;

        float depthScale = clamp(4.6 / max(0.8, -mv.z), 0.5, 2.0);
        gl_PointSize = clamp((1.3 + aSeed * 1.6 + tipPulse * 1.8) * uPixelRatio * depthScale * 2.2, 1.0, 11.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 4.5);
        float edge = 1.0 - smoothstep(0.6, 1.0, d);
        gl_FragColor = vec4(vColor * (0.4 + 0.9 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'HairStrandFollowers';
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}

export function createHairStrandsSystem(
  maxParticles: number
): HairStrandsSystem {
  const group = new THREE.Group();
  group.name = 'HairStrands';

  const strands = buildHairStrandDefs();
  const tubes = createMergedStrandTubes(strands);
  const followers = createStrandFollowerParticles(strands, maxParticles);

  group.add(tubes);
  group.add(followers);

  return {
    group,
    setParticleCount(count: number) {
      followers.geometry.setDrawRange(0, Math.min(count, maxParticles));
    },
    update(timeline: TimelineState, pixelRatio: number) {
      tubes.material.uniforms.uTime.value = timeline.continuousTime;
      tubes.material.uniforms.uHairProg.value = timeline.p2Hair;
      tubes.material.uniforms.uFillProg.value = timeline.p5Fill;

      followers.material.uniforms.uTime.value = timeline.continuousTime;
      followers.material.uniforms.uPixelRatio.value = pixelRatio;
      followers.material.uniforms.uHairProg.value = timeline.p2Hair;
      followers.material.uniforms.uFillProg.value = timeline.p5Fill;
    },
    dispose() {
      tubes.geometry.dispose();
      tubes.material.dispose();
      followers.geometry.dispose();
      followers.material.dispose();
    },
  };
}
