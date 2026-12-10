import * as THREE from 'three';
import type { TimelineState } from './types';

export interface LightTrailsSystem {
  readonly group: THREE.Group;
  update(timeline: TimelineState, pixelRatio: number): void;
  dispose(): void;
}

const INTRO_CURVE_SPECS: {
  curve: THREE.CatmullRomCurve3;
  color: [number, number, number];
  speed: number;
  offset: number;
}[] = [
  {
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, -1.35, -1.2),
      new THREE.Vector3(-1.3, -0.95, -0.2),
      new THREE.Vector3(-0.2, -0.15, 0.3),
      new THREE.Vector3(1.1, 0.65, 0.1),
      new THREE.Vector3(2.3, 1.25, -0.9),
    ]),
    color: [1.0, 0.74, 0.36],
    speed: 0.26,
    offset: 0.0,
  },
  {
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.4, -1.2, -1.0),
      new THREE.Vector3(1.1, -0.8, 0.2),
      new THREE.Vector3(-0.3, 0.1, 0.4),
      new THREE.Vector3(-1.5, 0.75, 0.0),
      new THREE.Vector3(-2.4, 1.2, -0.9),
    ]),
    color: [0.92, 0.36, 0.88],
    speed: 0.22,
    offset: 0.28,
  },
  {
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.8, -1.45, -1.1),
      new THREE.Vector3(-0.7, -1.0, 0.1),
      new THREE.Vector3(0.4, -0.35, 0.35),
      new THREE.Vector3(1.5, 0.35, -0.1),
      new THREE.Vector3(2.2, 1.1, -1.0),
    ]),
    color: [0.64, 0.28, 0.98],
    speed: 0.29,
    offset: 0.52,
  },
];

function createPhase1CosmicTrails(): THREE.Mesh<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  const specs = INTRO_CURVE_SPECS;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const params: number[] = [];
  const indices: number[] = [];
  let offset = 0;

  for (const s of specs) {
    const tube = new THREE.TubeGeometry(s.curve, 64, 0.0045, 4, false);
    const pos = tube.getAttribute('position');
    const uv = tube.getAttribute('uv');
    const idx = tube.getIndex();

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
      colors.push(s.color[0], s.color[1], s.color[2]);
      params.push(s.speed, s.offset);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    }
    offset += pos.count;
    tube.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aParam', new THREE.Float32BufferAttribute(params, 2));
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uUniverseProg: { value: 0 },
      uFadeOut: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec2 aParam;
      varying vec2 vUv;
      varying vec3 vColor;
      varying vec2 vParam;

      void main() {
        vUv = uv;
        vColor = aColor;
        vParam = aParam;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uUniverseProg;
      uniform float uFadeOut;

      varying vec2 vUv;
      varying vec3 vColor;
      varying vec2 vParam;

      void main() {
        float intro = smoothstep(0.2, 0.7, uUniverseProg) * (1.0 - uFadeOut * 0.72);
        if (intro <= 0.005) discard;

        float head = fract(uTime * vParam.x + vParam.y) * 1.45 - 0.15;
        float dist = head - vUv.x;
        float comet = smoothstep(0.45, 0.0, dist) * step(0.0, dist);
        float tip = exp(-abs(dist) * 26.0);
        float alpha = (comet * 0.72 + tip * 1.15) * intro;
        if (alpha < 0.008) discard;

        vec3 col = mix(vColor, vec3(1.0, 0.92, 0.76), clamp(tip * 0.9 + comet * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(col * (1.35 + tip * 2.6), clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'CosmicIntroTrails';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

function createSwirlingOrbitalTrails(): THREE.Points<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  const count = 2200;
  const positions = new Float32Array(count * 3);
  const trailPos = new Float32Array(count);
  const ribbonId = new Float32Array(count);
  const seeds = new Float32Array(count * 3);

  let s = 771234;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    ribbonId[i] = i % 3;
    trailPos[i] = (i / count);
    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aTrail', new THREE.BufferAttribute(trailPos, 1));
  geometry.setAttribute('aRibbon', new THREE.BufferAttribute(ribbonId, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uFinalProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aTrail;
      attribute float aRibbon;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uFinalProg;

      varying vec3 vColor;
      varying float vAlpha;

      const float PI = 3.14159265;

      void main() {
        float speed = 0.12 + aRibbon * 0.035;
        float head = fract(uTime * speed + aRibbon * 0.333) * 1.45;
        float t = head - aTrail * 0.55;
        float h = clamp(t, 0.0, 1.0);

        // Graceful 3D helical orbit framing the portrait
        float angle = h * PI * 3.4 + uTime * 0.25 + aRibbon * 2.094;
        float radius = 1.48 + 0.22 * sin(h * PI * 2.0 + aRibbon) + (aSeed.x - 0.5) * 0.07;
        float y = mix(-1.45, 1.55, h) + (aSeed.y - 0.5) * 0.08;
        float tiltX = cos(angle) * radius;
        float tiltZ = sin(angle) * radius * 0.65 - 0.1;

        vec3 pos = vec3(tiltX, y, tiltZ);

        // Tilt orbital plane slightly per ribbon
        float tilt = (aRibbon - 1.0) * 0.28;
        float ct = cos(tilt);
        float st = sin(tilt);
        pos.xy = mat2(ct, -st, st, ct) * pos.xy;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float inBounds = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
        float tailFade = pow(max(0.0, 1.0 - aTrail), 1.45);
        float twinkle = 0.72 + 0.28 * sin(uTime * 3.5 + aSeed.z * 50.0);

        vec3 pink = vec3(1.0, 0.36, 0.76);
        vec3 gold = vec3(1.0, 0.8, 0.38);
        vec3 violet = vec3(0.62, 0.26, 0.98);
        vec3 base = aRibbon < 0.5 ? gold : (aRibbon < 1.5 ? pink : violet);

        vColor = mix(base, vec3(1.0, 0.94, 0.86), tailFade * 0.55) * 1.45;
        vAlpha = smoothstep(0.05, 0.75, uFinalProg) * inBounds * tailFade * twinkle * 0.88;

        float depthScale = clamp(4.8 / max(1.0, -mv.z), 0.5, 2.0);
        gl_PointSize = clamp((1.5 + 2.2 * tailFade + aSeed.x * 1.4) * uPixelRatio * depthScale * 2.2, 1.0, 12.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.0);
        float edge = 1.0 - smoothstep(0.55, 1.0, d);
        gl_FragColor = vec4(vColor * (0.35 + 0.95 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'SwirlingOrbitalTrails';
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}

function createCometWakeParticles(): THREE.Points<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  const count = 900;
  const positions = new Float32Array(count * 3);
  const trailT = new Float32Array(count);
  const curveU = new Float32Array(count);
  const params = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);

  let s = 338899;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const pt = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const spec = INTRO_CURVE_SPECS[i % INTRO_CURVE_SPECS.length];
    const u = rand();
    spec.curve.getPointAt(u, pt);

    const spread = 0.02 + Math.pow(rand(), 1.6) * 0.16;
    const i3 = i * 3;
    positions[i3] = pt.x + (rand() - 0.5) * spread;
    positions[i3 + 1] = pt.y + (rand() - 0.5) * spread;
    positions[i3 + 2] = pt.z + (rand() - 0.5) * spread;

    curveU[i] = u;
    trailT[i] = rand();
    params[i * 2] = spec.speed;
    params[i * 2 + 1] = spec.offset;
    colors[i3] = spec.color[0];
    colors[i3 + 1] = spec.color[1];
    colors[i3 + 2] = spec.color[2];
    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aCurveU', new THREE.BufferAttribute(curveU, 1));
  geometry.setAttribute('aTrail', new THREE.BufferAttribute(trailT, 1));
  geometry.setAttribute('aParam', new THREE.BufferAttribute(params, 2));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uUniverseProg: { value: 0 },
      uFadeOut: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aCurveU;
      attribute float aTrail;
      attribute vec2 aParam;
      attribute vec3 aColor;
      attribute vec3 aSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uUniverseProg;
      uniform float uFadeOut;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float intro = smoothstep(0.15, 0.72, uUniverseProg) * (1.0 - uFadeOut * 0.78);
        float head = fract(uTime * aParam.x + aParam.y) * 1.45 - 0.15;
        float dist = head - aCurveU;
        float inWake = smoothstep(0.55, 0.0, dist) * step(0.0, dist);
        float tip = exp(-abs(dist) * 18.0);

        vec3 pos = position;
        pos += (aSeed - 0.5) * dist * 0.22;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.6 + 0.4 * sin(uTime * 4.5 + aSeed.x * 70.0);
        vColor = mix(aColor, vec3(1.0, 0.94, 0.78), tip * 0.75) * (1.2 + tip * 1.9);
        vAlpha = intro * (inWake * 0.85 + tip) * twinkle;

        float depthScale = clamp(4.8 / max(1.0, -mv.z), 0.5, 2.0);
        gl_PointSize = clamp((1.1 + aSeed.y * 2.2 + tip * 3.8) * uPixelRatio * depthScale * 2.0, 1.0, 16.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.8);
        float edge = 1.0 - smoothstep(0.5, 1.0, d);
        gl_FragColor = vec4(vColor * (0.4 + 1.1 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'CometWakeParticles';
  points.frustumCulled = false;
  points.renderOrder = 2;
  return points;
}

function createShockwaveRingParticles(): THREE.Points<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  // Pure-particle expanding 3D shockwave ring + pre-blast imploding charge sparks (zero flat planes)
  const count = 3200;
  const positions = new Float32Array(count * 3);
  const angles = new Float32Array(count);
  const seeds = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  let s = 557799;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const palette: [number, number, number][] = [
    [1.0, 0.88, 0.52], // golden white
    [1.0, 0.62, 0.34], // warm amber
    [1.0, 0.38, 0.82], // neon pink-magenta
    [0.72, 0.32, 1.0], // violet
  ];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    angles[i] = rand() * Math.PI * 2;
    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();
    const col = palette[Math.floor(rand() * palette.length)];
    colors[i3] = col[0];
    colors[i3 + 1] = col[1];
    colors[i3 + 2] = col[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uBlastProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aAngle;
      attribute vec3 aSeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uBlastProg;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 pos = vec3(0.06, -0.08, 0.12);
        float alpha = 0.0;
        float sizeBoost = 1.0;

        if (uBlastProg > 0.002 && uBlastProg < 0.998) {
          if (uBlastProg < 0.18) {
            // Inhale charge: sparks spiral inward toward the portrait center
            float cp = uBlastProg / 0.18;
            float rIn = mix(1.4, 0.03, pow(cp, 1.4)) * (0.4 + 0.6 * aSeed.x);
            float ang = aAngle + cp * 2.2;
            pos.x += cos(ang) * rIn;
            pos.y += sin(ang) * rIn;
            pos.z += (aSeed.y - 0.5) * 0.35 * (1.0 - cp);
            alpha = sin(cp * 3.14159265) * 0.9;
            sizeBoost = 1.2;
          } else {
            // Heavy pure-particle shockwave ring expanding radially in 3D
            float wp = (uBlastProg - 0.16) / 0.84;
            float isTrailing = step(0.62, aSeed.z);
            float ringW = clamp((wp - isTrailing * 0.08) / (1.0 - isTrailing * 0.08), 0.0, 1.0);
            float rBase = pow(ringW, 0.72) * mix(2.55, 2.15, isTrailing);
            float band = (aSeed.x - 0.5) * mix(0.18, 0.28, ringW);
            float r = max(0.01, rBase + band);
            float ang = aAngle + ringW * (0.45 + (aSeed.y - 0.5) * 0.35);

            pos.x += cos(ang) * r;
            pos.y += sin(ang) * r;
            pos.z += (aSeed.y - 0.5) * 0.35 + sin(ringW * 3.14159265) * 0.22;

            float fadeIn = smoothstep(0.0, 0.05, ringW);
            float fadeOut = 1.0 - smoothstep(0.48, 1.0, ringW);
            alpha = fadeIn * fadeOut * (0.7 + 0.3 * sin(uTime * 16.0 + aSeed.x * 40.0));
            sizeBoost = mix(1.6, 0.9, ringW);
          }
        }

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        vColor = mix(aColor, vec3(1.0, 0.94, 0.84), 0.35) * 2.1;
        vAlpha = alpha;

        float depthScale = clamp(4.8 / max(0.8, -mv.z), 0.5, 2.2);
        gl_PointSize = clamp((1.3 + aSeed.y * 2.6) * sizeBoost * uPixelRatio * depthScale * 2.1, 1.0, 14.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 6.0);
        float edge = 1.0 - smoothstep(0.5, 1.0, d);
        gl_FragColor = vec4(vColor * (0.45 + 1.15 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'ShockwaveRingParticles';
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

function createBlastEmbers(): THREE.Points<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  const count = 2800;
  const positions = new Float32Array(count * 3);
  const dirs = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  let s = 992244;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const palette: [number, number, number][] = [
    [1.0, 0.86, 0.48], // blazing gold
    [1.0, 0.56, 0.32], // warm amber
    [1.0, 0.36, 0.78], // magenta spark
    [0.68, 0.32, 1.0], // violet ember
  ];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const ang = rand() * Math.PI * 2;
    const r0 = rand() * 0.22;
    positions[i3] = 0.06 + Math.cos(ang) * r0;
    positions[i3 + 1] = -0.08 + Math.sin(ang) * r0;
    positions[i3 + 2] = 0.08 + (rand() - 0.5) * 0.15;

    const speed = 1.1 + Math.pow(rand(), 0.7) * 3.4;
    const zBlast = (rand() - 0.25) * 2.1;
    dirs[i3] = Math.cos(ang) * speed;
    dirs[i3 + 1] = Math.sin(ang) * speed;
    dirs[i3 + 2] = zBlast;

    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();

    const col = palette[Math.floor(rand() * palette.length)];
    colors[i3] = col[0];
    colors[i3 + 1] = col[1];
    colors[i3 + 2] = col[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uBlastProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute vec3 aSeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uBlastProg;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float wp = clamp((uBlastProg - 0.16) / 0.84, 0.0, 1.0);
        // Fast explosive deceleration curve
        float travel = 1.0 - pow(1.0 - wp, 2.6);
        vec3 pos = position + aDir * travel * (0.85 + aSeed.x * 0.65);

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float fadeIn = smoothstep(0.0, 0.06, wp);
        float fadeOut = 1.0 - smoothstep(0.35, 1.0, wp);
        float twinkle = 0.7 + 0.3 * sin(uTime * 14.0 + aSeed.y * 50.0);

        vColor = mix(aColor, vec3(1.0, 0.95, 0.85), (1.0 - wp) * 0.5) * (1.8 + (1.0 - wp) * 1.4);
        vAlpha = wp > 0.002 ? fadeIn * fadeOut * twinkle : 0.0;

        float depthScale = clamp(4.8 / max(0.8, -mv.z), 0.5, 2.2);
        gl_PointSize = clamp((1.5 + aSeed.z * 3.2) * (1.2 - wp * 0.4) * uPixelRatio * depthScale * 2.2, 1.0, 15.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.8);
        float edge = 1.0 - smoothstep(0.5, 1.0, d);
        gl_FragColor = vec4(vColor * (0.4 + 1.15 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'BlastEmbers';
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

function createPortraitAuraParticles(): THREE.Points<
  THREE.BufferGeometry,
  THREE.ShaderMaterial
> {
  // 2,400 luminous micro-particles drifting organically around Apoorva's face, hair & shoulders in the final output
  const count = 2400;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  let s = 124816;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const palette: [number, number, number][] = [
    [1.0, 0.84, 0.5],  // champagne gold
    [1.0, 0.62, 0.74], // soft rose
    [0.82, 0.48, 0.98], // soft lavender-violet
    [1.0, 0.92, 0.82], // warm pearl
  ];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const ang = rand() * Math.PI * 2;
    // Concentrate densely right around the face/hair perimeter (0.72..1.75)
    const r = 0.72 + Math.pow(rand(), 0.75) * 1.15;
    positions[i3] = 0.06 + Math.cos(ang) * r * 0.92;
    positions[i3 + 1] = -0.05 + Math.sin(ang) * r * 1.08;
    positions[i3 + 2] = (rand() - 0.5) * 0.65;

    seeds[i3] = rand();
    seeds[i3 + 1] = rand();
    seeds[i3 + 2] = rand();

    const col = palette[Math.floor(rand() * palette.length)];
    colors[i3] = col[0];
    colors[i3 + 1] = col[1];
    colors[i3 + 2] = col[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uBlastProg: { value: 0 },
      uFinalProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uBlastProg;
      uniform float uFinalProg;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float life = fract(aSeed.x + uTime * (0.04 + aSeed.y * 0.05));
        float driftAngle = aSeed.z * 6.2831853 + uTime * (0.14 + aSeed.y * 0.12);

        vec3 pos = position;
        pos.x += cos(driftAngle) * 0.09;
        pos.y += (life - 0.5) * 0.36 + sin(uTime * 0.8 + aSeed.x * 20.0) * 0.04;
        pos.z += sin(driftAngle) * 0.09;

        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;

        float appear = smoothstep(0.32, 0.95, max(uBlastProg, uFinalProg));
        float lifeFade = sin(life * 3.14159265);
        float twinkle = 0.65 + 0.35 * sin(uTime * 3.4 + aSeed.z * 70.0);

        vColor = aColor * (1.1 + 0.4 * twinkle);
        vAlpha = appear * lifeFade * twinkle * (0.45 + 0.4 * aSeed.y);

        float depthScale = clamp(4.8 / max(0.8, -mv.z), 0.5, 2.2);
        gl_PointSize = clamp((1.0 + pow(aSeed.y, 1.6) * 2.6) * uPixelRatio * depthScale * 2.0, 1.0, 12.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.008) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        float core = exp(-d * d * 5.8);
        float edge = 1.0 - smoothstep(0.55, 1.0, d);
        gl_FragColor = vec4(vColor * (0.4 + 1.05 * core), vAlpha * edge);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'PortraitAuraParticles';
  points.frustumCulled = false;
  points.renderOrder = 4;
  return points;
}

export function createLightTrailsSystem(): LightTrailsSystem {
  const group = new THREE.Group();
  group.name = 'LightTrails';

  const introTrails = createPhase1CosmicTrails();
  const cometWake = createCometWakeParticles();
  const shockwaveRing = createShockwaveRingParticles();
  const blastEmbers = createBlastEmbers();
  const auraParticles = createPortraitAuraParticles();
  const orbitalTrails = createSwirlingOrbitalTrails();

  group.add(introTrails);
  group.add(cometWake);
  group.add(shockwaveRing);
  group.add(blastEmbers);
  group.add(auraParticles);
  group.add(orbitalTrails);

  return {
    group,
    update(timeline: TimelineState, pixelRatio: number) {
      introTrails.material.uniforms.uTime.value = timeline.continuousTime;
      introTrails.material.uniforms.uUniverseProg.value = timeline.p1Universe;
      introTrails.material.uniforms.uFadeOut.value = timeline.p2Hair;

      cometWake.material.uniforms.uTime.value = timeline.continuousTime;
      cometWake.material.uniforms.uPixelRatio.value = pixelRatio;
      cometWake.material.uniforms.uUniverseProg.value = timeline.p1Universe;
      cometWake.material.uniforms.uFadeOut.value = timeline.p2Hair;

      shockwaveRing.material.uniforms.uTime.value = timeline.continuousTime;
      shockwaveRing.material.uniforms.uPixelRatio.value = pixelRatio;
      shockwaveRing.material.uniforms.uBlastProg.value = timeline.p5Blast;

      blastEmbers.material.uniforms.uTime.value = timeline.continuousTime;
      blastEmbers.material.uniforms.uPixelRatio.value = pixelRatio;
      blastEmbers.material.uniforms.uBlastProg.value = timeline.p5Blast;

      auraParticles.material.uniforms.uTime.value = timeline.continuousTime;
      auraParticles.material.uniforms.uPixelRatio.value = pixelRatio;
      auraParticles.material.uniforms.uBlastProg.value = timeline.p5Blast;
      auraParticles.material.uniforms.uFinalProg.value = timeline.p6Composition;

      orbitalTrails.material.uniforms.uTime.value = timeline.continuousTime;
      orbitalTrails.material.uniforms.uPixelRatio.value = pixelRatio;
      orbitalTrails.material.uniforms.uFinalProg.value = timeline.p6Composition;
    },
    dispose() {
      introTrails.geometry.dispose();
      introTrails.material.dispose();
      cometWake.geometry.dispose();
      cometWake.material.dispose();
      shockwaveRing.geometry.dispose();
      shockwaveRing.material.dispose();
      blastEmbers.geometry.dispose();
      blastEmbers.material.dispose();
      auraParticles.geometry.dispose();
      auraParticles.material.dispose();
      orbitalTrails.geometry.dispose();
      orbitalTrails.material.dispose();
    },
  };
}
