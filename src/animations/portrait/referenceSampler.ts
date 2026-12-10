import {
  REF_HEIGHT,
  REF_WIDTH,
  classifyPortraitPixel,
  computePortraitDepth,
  imgToWorld,
  isPortraitSubjectPixel,
} from './portraitLandmarks';
import type { ParticleGroupId, SampledPortraitData } from './types';

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface SamplePoint {
  px: number;
  py: number;
  r: number;
  g: number;
  b: number;
  lum: number;
  edge: number;
  group: ParticleGroupId;
  isHair: boolean;
  jitterScale: number;
}

/**
 * Maps each sampled pixel's true photo RGB + luminance + edge strength into
 * luminous warm-gold, rose-coral, and deep-violet spark colors calibrated for
 * additive point-cloud rendering:
 * - Dark areas (pupils, lashes, brows, nostrils, hair shadows, bindi) emit very low energy
 *   so dark negative space keeps facial likeness razor-sharp.
 * - Sunlit skin, smile, catchlights, and hair rim strands shine in warm golden-peach,
 *   rose, and violet-magenta sparks matching the cinematic VFX aesthetic.
 */
function mapPortraitSparkColor(
  r: number,
  g: number,
  b: number,
  lum: number,
  edge: number,
  group: ParticleGroupId,
  randVal: number
): [number, number, number] {
  const avg = (r + g + b) / 3;
  const cr = Math.max(0.01, Math.min(1.0, avg + (r - avg) * 1.15));
  const cg = Math.max(0.01, Math.min(1.0, avg + (g - avg) * 1.12));
  const cb = Math.max(0.01, Math.min(1.0, avg + (b - avg) * 1.1));

  // Suppress very dark pixels so AdditiveBlending preserves crisp dark shadows & pupils
  const lumCurve = Math.pow(Math.max(0, lum), 1.45);
  const edgeLift = edge * 0.22;

  if (group === 5) {
    // Bindi: keep center dark negative space; only faint violet-gold rim
    return [0.08, 0.03, 0.06];
  }

  if (group === 2) {
    // Eyes & eyebrows: crisp bright catchlights/sclera, dark negative space for irises/brows
    if (lum > 0.68) {
      return [1.05 * cr, 0.96 * cg, 0.88 * cb];
    }
    const eyeGlow = 0.05 + lumCurve * 0.45 + edgeLift * 0.35;
    return [cr * eyeGlow * 0.9, cg * eyeGlow * 0.72, cb * eyeGlow * 0.95];
  }

  if (group === 3) {
    // Nose bridge, tip & sparkling golden nose stud
    if (lum > 0.66 && edge > 0.18) {
      return [1.25, 0.92, 0.48];
    }
    const k = 0.14 + lumCurve * 0.58 + edgeLift * 0.5;
    return [cr * k * 1.08, cg * k * 0.94, cb * k * 0.78];
  }

  if (group === 4) {
    // Lips & smile: warm rose-coral lips + bright warm-pearl teeth highlights
    if (lum > 0.72) {
      return [1.02 * cr, 0.94 * cg, 0.85 * cb];
    }
    const k = 0.16 + lumCurve * 0.6 + edgeLift * 0.45;
    return [cr * k * 1.16, cg * k * 0.72, cb * k * 0.76];
  }

  if (group === 0) {
    // Hair: natural espresso/chestnut hair tones with warm candlelight champagne highlights
    const strandRim = Math.min(1, edge * 1.35 + Math.max(0, lum - 0.24) * 1.15);
    const warmHair = 0.18 + lumCurve * 0.52 + strandRim * 0.32;
    if (strandRim > 0.36 || randVal > 0.88) {
      return [
        Math.min(1.0, (cr * 0.75 + 0.28) * warmHair * 1.15),
        Math.min(0.92, (cg * 0.68 + 0.18) * warmHair * 0.98),
        Math.min(0.84, (cb * 0.58 + 0.1) * warmHair * 0.82),
      ];
    }
    return [
      cr * (0.14 + lumCurve * 0.42),
      cg * (0.11 + lumCurve * 0.36),
      cb * (0.12 + lumCurve * 0.34),
    ];
  }

  if (group === 1) {
    // Face contours: luminous golden-rose edge sparks preserving skin warmth
    const k = 0.2 + lumCurve * 0.58 + edge * 0.42;
    return [cr * k * 1.12, cg * k * 0.92, cb * k * 0.82];
  }

  // Group 6: Fine facial shading — warm sunlit golden-peach skin & subtle violet shadow transitions
  const skinK = 0.06 + lumCurve * 0.64 + edgeLift * 0.32;
  const warmth = Math.max(0, cr - cb);
  return [
    cr * skinK * (1.06 + warmth * 0.25),
    cg * skinK * (0.94 + warmth * 0.08),
    cb * skinK * (0.78 + (1 - lum) * 0.35),
  ];
}

export async function sampleReferencePortrait(
  imageUrl: string,
  targetCount: number,
  signal?: AbortSignal
): Promise<SampledPortraitData> {
  const response = await fetch(imageUrl, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load portrait reference (${response.status})`);
  }
  const blob = await response.blob();
  signal?.throwIfAborted();

  const bitmap = await createImageBitmap(blob);
  const sampleW = 500;
  const sampleH = 550;

  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    bitmap.close();
    throw new Error('2D canvas context unavailable for portrait sampling');
  }

  ctx.drawImage(bitmap, 0, 0, sampleW, sampleH);
  bitmap.close();
  const imgData = ctx.getImageData(0, 0, sampleW, sampleH).data;

  ctx.clearRect(0, 0, sampleW, sampleH);
  canvas.width = 0;
  canvas.height = 0;

  const lumGrid = new Float32Array(sampleW * sampleH);
  for (let i = 0; i < sampleW * sampleH; i++) {
    const o = i * 4;
    lumGrid[i] =
      (0.299 * imgData[o] + 0.587 * imgData[o + 1] + 0.114 * imgData[o + 2]) /
      255;
  }

  const baseSamples: SamplePoint[] = [];
  const featureSamples: SamplePoint[] = [];
  const weightedExtras: { point: SamplePoint; cumWeight: number }[] = [];
  const scaleX = REF_WIDTH / sampleW;
  const scaleY = REF_HEIGHT / sampleH;
  let totalExtraWeight = 0;

  for (let y = 2; y < sampleH - 2; y++) {
    for (let x = 2; x < sampleW - 2; x++) {
      const idx = y * sampleW + x;
      const o = idx * 4;
      const r = imgData[o] / 255;
      const g = imgData[o + 1] / 255;
      const b = imgData[o + 2] / 255;
      const px = x * scaleX;
      const py = y * scaleY;

      if (!isPortraitSubjectPixel(px, py, r, g, b)) continue;

      const tl = lumGrid[(y - 1) * sampleW + (x - 1)];
      const tc = lumGrid[(y - 1) * sampleW + x];
      const tr = lumGrid[(y - 1) * sampleW + (x + 1)];
      const ml = lumGrid[y * sampleW + (x - 1)];
      const mr = lumGrid[y * sampleW + (x + 1)];
      const bl = lumGrid[(y + 1) * sampleW + (x - 1)];
      const bc = lumGrid[(y + 1) * sampleW + x];
      const br = lumGrid[(y + 1) * sampleW + (x + 1)];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const edge = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 1.65);
      const lum = lumGrid[idx];

      const { group, isHair } = classifyPortraitPixel(px, py, r, g, b, edge);

      // Leave true dark pupils / bindi center sparse so negative space defines them sharply
      if (group === 5 && lum < 0.25) continue;

      const isFineFeature = group === 2 || group === 3 || group === 4;

      const sample: SamplePoint = {
        px,
        py,
        r,
        g,
        b,
        lum,
        edge,
        group,
        isHair,
        jitterScale: isFineFeature ? 0.38 : 0.65,
      };

      // Base stratified coverage (skip ultra-dark hair interior spots to keep airy light-sculpture feel)
      if (!(group === 0 && lum < 0.12 && edge < 0.08)) {
        baseSamples.push(sample);
      }

      if (isFineFeature && (lum > 0.35 || edge > 0.16)) {
        featureSamples.push({ ...sample, jitterScale: 0.42 });
      }

      // Extra samples concentrate on luminous skin highlights, eye catchlights, lips, and hair strands
      const w =
        group === 0
          ? 0.2 + edge * 2.1 + Math.max(0, lum - 0.25) * 0.9
          : 0.25 + Math.pow(lum, 1.3) * 1.2 + edge * 2.2;
      totalExtraWeight += w;
      weightedExtras.push({ point: sample, cumWeight: totalExtraWeight });
    }
  }

  if (!baseSamples.length) {
    throw new Error('No portrait pixels passed silhouette sampling');
  }

  const rand = seededRandom(20261210);

  const chosen: SamplePoint[] = [];
  for (let i = 0; i < baseSamples.length && chosen.length < targetCount; i++) {
    chosen.push(baseSamples[i]);
  }
  for (let i = 0; i < featureSamples.length && chosen.length < targetCount; i++) {
    chosen.push(featureSamples[i]);
  }
  while (chosen.length < targetCount) {
    const u = rand() * totalExtraWeight;
    let lo = 0;
    let hi = weightedExtras.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (u < weightedExtras[mid].cumWeight) hi = mid;
      else lo = mid + 1;
    }
    chosen.push(weightedExtras[lo].point);
  }

  // Deterministic shuffle so every quality tier renders the full balanced portrait
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = chosen[i];
    chosen[i] = chosen[j];
    chosen[j] = tmp;
  }

  const targetPositions = new Float32Array(targetCount * 3);
  const initialPositions = new Float32Array(targetCount * 3);
  const velocities = new Float32Array(targetCount * 3);
  const sizes = new Float32Array(targetCount);
  const colors = new Float32Array(targetCount * 3);
  const seeds = new Float32Array(targetCount);
  const groups = new Float32Array(targetCount);
  const delays = new Float32Array(targetCount);
  const depths = new Float32Array(targetCount);
  const buildTimes = new Float32Array(targetCount);

  const constellationList: number[] = [];

  for (let i = 0; i < targetCount; i++) {
    const c = chosen[i];

    const jitterPx = c.px + (rand() - 0.5) * scaleX * c.jitterScale;
    const jitterPy = c.py + (rand() - 0.5) * scaleY * c.jitterScale;
    const world = imgToWorld(jitterPx, jitterPy, 0);

    const baseDepth = computePortraitDepth(world.x, world.y, c.lum, c.isHair);
    const layerJitter =
      c.group === 0
        ? (rand() - 0.5) * 0.1
        : c.group === 6
          ? (rand() - 0.5) * 0.014
          : (rand() - 0.5) * 0.008;
    const z = baseDepth + layerJitter;

    const i3 = i * 3;
    targetPositions[i3] = world.x;
    targetPositions[i3 + 1] = world.y;
    targetPositions[i3 + 2] = z;

    // Initial scattered 3D cosmic swirl position
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const radius = 2.0 + rand() * 3.8;
    initialPositions[i3] = Math.sin(phi) * Math.cos(theta) * radius;
    initialPositions[i3 + 1] = (rand() - 0.5) * 4.5;
    initialPositions[i3 + 2] = Math.sin(phi) * Math.sin(theta) * radius - 0.7;

    velocities[i3] = (rand() - 0.5) * 1.5;
    velocities[i3 + 1] = (rand() - 0.5) * 1.5;
    velocities[i3 + 2] = (rand() - 0.5) * 1.5;

    const rSeed = rand();
    seeds[i] = rSeed;
    groups[i] = c.group;
    depths[i] = z;

    const normY = Math.max(0, Math.min(1, (1.45 - world.y) / 2.9));
    delays[i] = Math.max(0, Math.min(1, rSeed * 0.65 + normY * 0.35));

    // Synchronized build timestamp (seconds) so the entire portrait builds 100% out of particles by 23.3s
    let bt = 20.4 + rSeed * 2.8;
    if (c.group === 0) bt = 4.2 + normY * 4.0 + rSeed * 0.7;
    else if (c.group === 1) bt = 9.2 + normY * 3.6 + rSeed * 1.4;
    else if (c.group === 2) bt = 15.0 + rSeed * 1.5;
    else if (c.group === 3) bt = 16.5 + rSeed * 1.4;
    else if (c.group === 4) bt = 17.9 + rSeed * 1.4;
    else if (c.group === 5) bt = 19.2 + rSeed * 0.9;
    else {
      const distC = Math.min(1, Math.hypot(world.x - 0.08, world.y + 0.1) / 1.1);
      bt = 20.3 + distC * 2.1 + rSeed * 0.9;
    }
    buildTimes[i] = bt;

    // Spark size variation: crisp pinpoint stars + occasional bright star accents
    let pSize = 0.65 + Math.pow(rSeed, 2.0) * 0.75;
    if (c.group === 2 || c.group === 3 || c.group === 4) {
      pSize = 0.52 + Math.pow(rSeed, 2.2) * 0.55;
    } else if (c.group === 0) {
      pSize = 0.68 + Math.pow(rSeed, 1.8) * 0.9;
    }
    sizes[i] = pSize;

    const [cr, cg, cb] = mapPortraitSparkColor(
      c.r,
      c.g,
      c.b,
      c.lum,
      c.edge,
      c.group,
      rSeed
    );
    colors[i3] = cr;
    colors[i3 + 1] = cg;
    colors[i3 + 2] = cb;

    if (
      constellationList.length < 160 &&
      i % 500 === 0 &&
      (c.edge > 0.2 || c.lum > 0.55)
    ) {
      constellationList.push(world.x, world.y, z + 0.015);
    }
  }

  return {
    count: targetCount,
    targetPositions,
    initialPositions,
    velocities,
    sizes,
    colors,
    seeds,
    groups,
    delays,
    depths,
    buildTimes,
    constellationNodes: new Float32Array(constellationList),
  };
}
