import * as THREE from 'three';
import type { SceneAnimation } from '../../engine';
import type { SmileConfig } from './config';
import { buildEyeRegion } from './geometry/eyeRegion';
import { buildHands } from './geometry/hands';
import { buildLips } from './geometry/lips';
import { randomSource } from './geometry/surface';
import { createTears } from './effects/tearPhysics';
import { particleVertex } from './shaders/particle.vert';
import { particleFragment } from './shaders/particle.frag';
import { createTimeline } from './timeline';

export function createSmileParticles(config: SmileConfig, clock: () => number,
  checkpoint: () => boolean) {
  const group = new THREE.Group(), geometry = new THREE.BufferGeometry();
  const eyes = buildEyeRegion(config.maxParticles);
  const hands = buildHands(config.maxParticles), lips = buildLips(config.maxParticles, hands);
  for (const [prefix, target] of [['', eyes], ['hand', hands], ['lip', lips]] as const) {
    geometry.setAttribute(prefix ? `${prefix}Position` : 'position', new THREE.BufferAttribute(target.position, 3));
    geometry.setAttribute(prefix ? `${prefix}Normal` : 'normal', new THREE.BufferAttribute(target.normal, 3));
    geometry.setAttribute(prefix ? `${prefix}Color` : 'color', new THREE.BufferAttribute(target.color, 3));
    geometry.setAttribute(prefix ? `${prefix}Detail` : 'eyeDetail', new THREE.BufferAttribute(target.detail, 4));
  }
  const seeds = new Float32Array(config.maxParticles), rnd = randomSource(71);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const uniforms = {
    uTime: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 }, uMorph: { value: 0 },
    uAssembly: { value: 0 }, uBlink: { value: 0 }, uSmile: { value: 0 },
    uOpacity: { value: 0 }, uSize: { value: Number(config.pointSize) }, uViewport: { value: 800 },
    uTears: { value: 0 }, uGesture: { value: config.gestureSpeed },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: particleVertex,
    fragmentShader: particleFragment, transparent: true, depthTest: true,
    depthWrite: true, blending: THREE.NormalBlending });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  group.add(points);
  const tears = createTears(config);
  group.add(tears.points);
  // Twinkling stars & dreamy soft bokeh orbiting in the surrounding negative space (portrait-inspired).
  const dustCount = 2400;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount * 3);
  const dustSizes = new Float32Array(dustCount);
  const dustColors = new Float32Array(dustCount * 3);
  const starPalette: [number, number, number][] = [
    [1.0, 0.84, 0.56],  // champagne gold
    [1.0, 0.64, 0.42],  // warm amber
    [0.88, 0.52, 0.78], // soft rose
    [0.62, 0.34, 0.92], // delicate violet
  ];
  for (let i = 0; i < dustCount; i++) {
    const i3 = i * 3;
    const radius = 1.6 + rnd() * 5.2;
    const theta = rnd() * Math.PI * 2;
    dustPos[i3] = Math.cos(theta) * radius;
    dustPos[i3 + 1] = (rnd() - 0.5) * 6.2;
    dustPos[i3 + 2] = Math.sin(theta) * radius - 1.2;

    dustSeeds[i3] = rnd();
    dustSeeds[i3 + 1] = rnd();
    dustSeeds[i3 + 2] = rnd();

    const isBokeh = rnd() > 0.82;
    dustSizes[i] = isBokeh ? 5.2 + rnd() * 6.8 : 0.75 + rnd() * 1.5;

    const col = starPalette[Math.floor(rnd() * starPalette.length)];
    dustColors[i3] = col[0];
    dustColors[i3 + 1] = col[1];
    dustColors[i3 + 2] = col[2];
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dustColors, 3));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: uniforms.uOpacity,
      uPixelRatio: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute float aSize;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vBokeh;

      void main() {
        float t = uTime * (0.12 + aSeed.y * 0.16);
        vec3 p = position;
        p.x += sin(t + aSeed.z * 25.0) * 0.24;
        p.y += cos(t * 0.8 + aSeed.x * 31.0) * 0.22;
        p.z += sin(t * 1.1 + aSeed.y * 19.0) * 0.24;

        float ang = uTime * (0.03 + aSeed.z * 0.04);
        float cs = cos(ang);
        float sn = sin(ang);
        p.xz = mat2(cs, -sn, sn, cs) * p.xz;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.55 + 0.45 * sin(uTime * (1.4 + aSeed.z * 2.2) + aSeed.x * 60.0);
        float isBokeh = step(4.5, aSize);
        float boost = mix(0.62, 0.24, isBokeh);

        vColor = aColor * (0.85 + 0.35 * twinkle);
        vAlpha = twinkle * boost;
        vBokeh = isBokeh;

        float depthScale = clamp(4.8 / max(1.0, -mv.z), 0.45, 2.2);
        gl_PointSize = clamp(aSize * uPixelRatio * depthScale * 2.2, 1.0, 38.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vBokeh;

      void main() {
        float a = vAlpha * uOpacity;
        if (a < 0.005) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        float star = exp(-d * d * 6.8);
        float softDisc = pow(max(0.0, 1.0 - d * d), 1.75) * 0.34;
        float bokehCenter = exp(-d * d * 18.0) * 0.52;
        float shape = mix(star, softDisc + bokehCenter, vBokeh);

        vec3 col = mix(vColor, vec3(1.0, 0.94, 0.88), bokehCenter * vBokeh * 0.48);
        gl_FragColor = vec4(col, a * shape);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  group.add(dust);
  const timeline = createTimeline(config);
  const animation: SceneAnimation = {
    id: 'behind-the-smile', group,
    resize(viewport) {
      uniforms.uViewport.value = viewport.height * viewport.pixelRatio;
      tears.material.uniforms.uViewport.value = uniforms.uViewport.value;
      dustMat.uniforms.uPixelRatio.value = viewport.pixelRatio;
    },
    update() {
      const s = timeline.update(clock(), checkpoint());
      uniforms.uTime.value = s.time; uniforms.uFrom.value = s.from;
      uniforms.uTo.value = s.to; uniforms.uMorph.value = s.phase;
      uniforms.uAssembly.value = s.assembly; uniforms.uBlink.value = s.blink;
      uniforms.uSmile.value = s.smile; uniforms.uOpacity.value = s.opacity;
      uniforms.uTears.value = s.tears;
      tears.material.uniforms.uTime.value = s.time;
      tears.material.uniforms.uVisible.value = s.chapter === 3 ? s.opacity * s.morph : 0;
      dustMat.uniforms.uTime.value = s.time;
    },
    dispose() {
      geometry.dispose(); material.dispose(); tears.dispose(); dustGeo.dispose(); dustMat.dispose();
      group.clear();
    },
  };
  return { animation, timeline, setCount(count: number) { geometry.setDrawRange(0, count); uniforms.uSize.value = config.pointSize * Math.sqrt(config.maxParticles/count); } };
}


