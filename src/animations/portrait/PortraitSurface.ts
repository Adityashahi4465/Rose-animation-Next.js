import * as THREE from 'three';
import {
  REF_HEIGHT,
  REF_WIDTH,
  classifyPortraitPixel,
  computeFeatheredPortraitAlpha,
  computePortraitDepth,
  imgToWorld,
  worldToImg,
} from './portraitLandmarks';
import type { TimelineState } from './types';

export interface PortraitSurfaceSystem {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  update(timeline: TimelineState): void;
  dispose(): void;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uPortraitMap;
  uniform sampler2D uRegionMap;
  uniform float uTime;
  uniform float uBlastProg;
  uniform float uFinalProg;

  varying vec2 vUv;
  varying vec3 vNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise2(p);
      p *= 2.04;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    // Keep the final surface 100% hidden while everything is constructed strictly out of particles!
    // Only materialize inside the expanding golden shockwave blast (uBlastProg > 0.16).
    float waveProg = clamp((uBlastProg - 0.16) / 0.84, 0.0, 1.0);
    if (waveProg <= 0.002) discard;

    vec4 tex = texture2D(uPortraitMap, vUv);
    if (tex.a < 0.006) discard;

    vec4 reg = texture2D(uRegionMap, vUv);
    float isHair = reg.r;
    float edge = reg.g;
    float lum = reg.b;

    vec2 faceCenter = vec2(0.53, 0.44);
    float dist = length((vUv - faceCenter) * vec2(1.15, 1.0));
    float n = fbm(vUv * 8.0 + vec2(uTime * 0.08, -uTime * 0.06));

    float waveR = pow(waveProg, 0.72) * 1.24;
    float reveal = 1.0 - smoothstep(waveR - 0.14, waveR + 0.02, dist + (n - 0.5) * 0.06);
    if (reveal <= 0.004) discard;

    // Sculptural 3D lighting & artistic grading so it reads as a luminous 3D art piece, not a raw photo
    vec3 nrm = normalize(vNormal);
    float keyLight = max(0.0, dot(nrm, normalize(vec3(-0.48, 0.38, 0.78))));
    float rim = pow(1.0 - abs(nrm.z), 2.1);
    float outerSoft = 1.0 - smoothstep(0.28, 0.92, tex.a);

    // Subtle harmonic color grade: warm golden-hour key + deep cosmic plum shadow depth
    vec3 shadowTint = vec3(0.16, 0.06, 0.24);
    vec3 warmSheen = vec3(1.0, 0.8, 0.56);
    vec3 violetAura = vec3(0.62, 0.28, 0.88);

    vec3 color = tex.rgb;
    // Deepen shadows subtly toward velvety cosmic plum so her face blends with the dark space
    color = mix(color, mix(color, shadowTint, 0.28), (1.0 - lum) * (0.45 + 0.35 * isHair));
    // Sculptural 3D specular highlight on cheekbones, nose bridge, and hair curves
    color += warmSheen * pow(keyLight, 2.2) * (0.06 + 0.08 * lum) * (1.0 - isHair * 0.5);
    // Ethereal rim halo along outer hair & jawline silhouette
    color += mix(violetAura, warmSheen, 0.45) * rim * (0.14 + 0.12 * edge);
    color += violetAura * outerSoft * 0.16 * (0.5 + 0.5 * uFinalProg);

    // Subtle pearlescent shimmer breathing across the finished 3D sculpture
    float silkShimmer = 0.985 + 0.015 * sin(uTime * 1.6 + vUv.y * 24.0 + n * 6.0);
    color *= silkShimmer;

    float alpha = tex.a * smoothstep(0.0, 0.65, reveal);
    gl_FragColor = vec4(color, alpha);
  }
`;

export async function createPortraitSurface(
  imageUrl: string,
  signal?: AbortSignal
): Promise<PortraitSurfaceSystem> {
  const response = await fetch(imageUrl, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load portrait reference (${response.status})`);
  }
  const blob = await response.blob();
  signal?.throwIfAborted();

  const bitmap = await createImageBitmap(blob);
  const w = 680;
  const h = 750;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    throw new Error('2D canvas unavailable for portrait surface');
  }

  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const src = ctx.getImageData(0, 0, w, h).data;
  ctx.clearRect(0, 0, w, h);
  canvas.width = 0;
  canvas.height = 0;

  const lumGrid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lumGrid[i] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
  }

  const portraitBytes = new Uint8Array(w * h * 4);
  const regionBytes = new Uint8Array(w * h * 4);
  const scaleX = REF_WIDTH / w;
  const scaleY = REF_HEIGHT / h;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      const r = src[o] / 255;
      const g = src[o + 1] / 255;
      const b = src[o + 2] / 255;

      const px = x * scaleX;
      const py = y * scaleY;
      const alpha = computeFeatheredPortraitAlpha(px, py, r, g, b);

      const destY = h - 1 - y;
      const destO = (destY * w + x) * 4;

      const avg = (r + g + b) / 3;
      const cr = Math.max(0, Math.min(1, avg + (r - avg) * 1.05));
      const cg = Math.max(0, Math.min(1, avg + (g - avg) * 1.04));
      const cb = Math.max(0, Math.min(1, avg + (b - avg) * 1.04));

      portraitBytes[destO] = Math.round(cr * 255);
      portraitBytes[destO + 1] = Math.round(cg * 255);
      portraitBytes[destO + 2] = Math.round(cb * 255);
      portraitBytes[destO + 3] = Math.round(alpha * 255);

      let edge = 0;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        const gx = lumGrid[idx + 1] - lumGrid[idx - 1];
        const gy = lumGrid[idx + w] - lumGrid[idx - w];
        edge = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 3.0);
      }
      const { isHair } = classifyPortraitPixel(px, py, r, g, b, edge);

      regionBytes[destO] = isHair ? 255 : 0;
      regionBytes[destO + 1] = Math.round(edge * 255);
      regionBytes[destO + 2] = Math.round(lumGrid[idx] * 255);
      regionBytes[destO + 3] = 255;
    }
  }

  const portraitMap = new THREE.DataTexture(
    portraitBytes,
    w,
    h,
    THREE.RGBAFormat
  );
  portraitMap.colorSpace = THREE.SRGBColorSpace;
  portraitMap.minFilter = THREE.LinearFilter;
  portraitMap.magFilter = THREE.LinearFilter;
  portraitMap.needsUpdate = true;

  const regionMap = new THREE.DataTexture(regionBytes, w, h, THREE.RGBAFormat);
  regionMap.minFilter = THREE.LinearFilter;
  regionMap.magFilter = THREE.LinearFilter;
  regionMap.needsUpdate = true;

  const topLeft = imgToWorld(0, 0, 0);
  const bottomRight = imgToWorld(REF_WIDTH, REF_HEIGHT, 0);
  const worldW = bottomRight.x - topLeft.x;
  const worldH = topLeft.y - bottomRight.y;
  const centerX = (topLeft.x + bottomRight.x) * 0.5;
  const centerY = (topLeft.y + bottomRight.y) * 0.5;

  const geometry = new THREE.PlaneGeometry(worldW, worldH, 140, 154);
  geometry.translate(centerX, centerY, 0);

  const posAttr = geometry.getAttribute('position');
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wy = posAttr.getY(i);
    const { px, py } = worldToImg(wx, wy);
    const sx = Math.max(0, Math.min(w - 1, Math.round(px / scaleX)));
    const sy = Math.max(0, Math.min(h - 1, Math.round(py / scaleY)));
    const lum = lumGrid[sy * w + sx];
    const isHair = py < 350 || px < 235 || px > 665 || py > 775;
    const z = computePortraitDepth(wx, wy, lum, isHair);
    posAttr.setZ(i, z);
  }
  geometry.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uPortraitMap: { value: portraitMap },
      uRegionMap: { value: regionMap },
      uTime: { value: 0 },
      uBlastProg: { value: 0 },
      uFinalProg: { value: 0 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'PortraitSurface';
  mesh.renderOrder = 1;

  return {
    mesh,
    update(timeline: TimelineState) {
      const u = material.uniforms;
      u.uTime.value = timeline.continuousTime;
      u.uBlastProg.value = timeline.p5Blast;
      u.uFinalProg.value = timeline.p6Composition;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      portraitMap.dispose();
      regionMap.dispose();
    },
  };
}
