import * as THREE from 'three';

/**
 * Reference image dimensions (public/portrait-ref.jpg).
 * Used ONLY for coordinate mapping, silhouette masking, and 3D depth relief.
 */
export const REF_WIDTH = 877;
export const REF_HEIGHT = 966;

const CENTER_PX_X = 445;
const CENTER_PX_Y = 515;
const WORLD_SCALE = 1 / 260;

/**
 * Converts reference pixel coordinates (0..877, 0..966) into centered 3D world coordinates.
 */
export function imgToWorld(px: number, py: number, z = 0): THREE.Vector3 {
  return new THREE.Vector3(
    (px - CENTER_PX_X) * WORLD_SCALE,
    -(py - CENTER_PX_Y) * WORLD_SCALE,
    z
  );
}

/**
 * Converts centered 3D world (x, y) back to reference pixel coordinates (0..877, 0..966).
 */
export function worldToImg(wx: number, wy: number): { px: number; py: number } {
  return {
    px: wx / WORLD_SCALE + CENTER_PX_X,
    py: -wy / WORLD_SCALE + CENTER_PX_Y,
  };
}

/**
 * Head local coordinate frame centered on the face midpoint and rotated by -29.2 deg
 * to match the natural tilt in the reference portrait.
 */
const HEAD_CENTER_X = (475 - CENTER_PX_X) * WORLD_SCALE; // ~0.115
const HEAD_CENTER_Y = -(545 - CENTER_PX_Y) * WORLD_SCALE; // ~-0.115
const TILT_RAD = (-29.2 * Math.PI) / 180;
const COS_T = Math.cos(-TILT_RAD);
const SIN_T = Math.sin(-TILT_RAD);

export function toHeadLocal(wx: number, wy: number): { u: number; v: number } {
  const dx = wx - HEAD_CENTER_X;
  const dy = wy - HEAD_CENTER_Y;
  // Rotate clockwise by 29.2 deg so u = across face (left->right), v = chin->forehead
  return {
    u: dx * COS_T - dy * SIN_T,
    v: dx * SIN_T + dy * COS_T,
  };
}

function gaussian2D(
  u: number,
  v: number,
  cu: number,
  cv: number,
  su: number,
  sv: number
): number {
  const du = (u - cu) / su;
  const dv = (v - cv) / sv;
  return Math.exp(-0.5 * (du * du + dv * dv));
}

/**
 * Computes subtle, natural 2.5D depth relief for any world (x, y) point on the portrait.
 * Keeps facial curvature gentle (~0.09 total relief) so the center of the face never bulges.
 */
export function computePortraitDepth(
  wx: number,
  wy: number,
  luminance: number,
  isHair: boolean
): number {
  const { u, v } = toHeadLocal(wx, wy);

  // Very gentle broad cranial curve so face proportions stay completely natural
  const rFace = Math.sqrt((u / 0.95) ** 2 + (v / 1.15) ** 2);
  const faceDome = Math.max(0, 1 - rFace * rFace) * 0.065;

  // Subtle anatomical relief for nose, cheeks, lips, chin
  const nose =
    gaussian2D(u, v, 0.0, 0.04, 0.09, 0.22) * 0.025 +
    gaussian2D(u, v, 0.01, -0.14, 0.1, 0.09) * 0.02;
  const cheeks =
    gaussian2D(u, v, -0.34, -0.12, 0.24, 0.2) * 0.018 +
    gaussian2D(u, v, 0.31, -0.14, 0.22, 0.2) * 0.016;
  const lips = gaussian2D(u, v, -0.01, -0.44, 0.24, 0.12) * 0.016;
  const chin = gaussian2D(u, v, -0.02, -0.68, 0.22, 0.16) * 0.012;

  let z = faceDome + nose + cheeks + lips + chin;

  if (isHair) {
    const bangBoost = gaussian2D(u, v, -0.28, 0.62, 0.4, 0.24) * 0.025;
    const sideBack = -Math.max(0, Math.abs(u) - 0.62) * 0.08;
    const lowerBack = v < -0.55 ? (-0.55 - v) * -0.05 : 0;
    z = z * 0.7 + bangBoost + sideBack + lowerBack;
  }

  z += (luminance - 0.45) * 0.012;
  return z;
}

/**
 * Computes a smooth feathered alpha [0..1] for the portrait subject,
 * eliminating the circular frame, car window sky, and car seat without harsh edges.
 */
export function computeFeatheredPortraitAlpha(
  px: number,
  py: number,
  r: number,
  g: number,
  b: number
): number {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  // Soft circular boundary inside reference image
  const dx = (px - 432) / 396;
  const dy = (py - 513) / 376;
  const cr = Math.sqrt(dx * dx + dy * dy);
  if (cr >= 1) return 0;
  let a = clamp01((1 - cr) / 0.13);

  // Exclude bright cool blue/cyan car window sky
  const sky =
    clamp01((b - r - 0.025) / 0.045) * clamp01((lum - 0.26) / 0.15);
  a *= 1 - sky;

  // Exclude bright metal/window strip at top-left edge
  if (px < 260 && py < 340 && lum > 0.4 && b > g * 0.95) {
    return 0;
  }

  // Soft organic head/hair/shoulder mask
  const { u, v } = toHeadLocal(
    (px - CENTER_PX_X) * WORLD_SCALE,
    -(py - CENTER_PX_Y) * WORLD_SCALE
  );
  const m1 = Math.sqrt((u / 1.12) ** 2 + ((v - 0.06) / 1.32) ** 2);
  const m2 = Math.sqrt(((u - 0.04) / 1.02) ** 2 + ((v + 0.82) / 0.72) ** 2);
  const m = Math.min(m1, m2);
  a *= clamp01((1.05 - m) / 0.18);

  // Softly fade right dark car seat & bottom edge
  if (xRangeFade(px, py, lum) < 1) {
    a *= xRangeFade(px, py, lum);
  }
  if (py > 800) {
    a *= clamp01((895 - py) / 95);
  }
  if (px < 190 && py > 720 && lum < 0.16) {
    a *= clamp01((px - 150) / 40);
  }
  return a;
}

function xRangeFade(px: number, py: number, lum: number): number {
  if (px > 710 && py < 650 && lum < 0.22) {
    return Math.max(0, Math.min(1, (745 - px) / 35));
  }
  return 1;
}

/**
 * Returns true if the pixel lies inside the portrait subject (hair, face, shoulder),
 * cleanly excluding the outer circular gray border, car window sky, and car interior.
 */
export function isPortraitSubjectPixel(
  px: number,
  py: number,
  r: number,
  g: number,
  b: number
): boolean {
  // Circular vignette boundary inside reference image
  const cx = 432;
  const cy = 513;
  const dx = (px - cx) / 408;
  const dy = (py - cy) / 388;
  if (dx * dx + dy * dy > 0.985) return false;

  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  // Exclude bright cool blue/cyan car window sky in upper-left/top
  if (b - r > 0.055 && lum > 0.34) return false;

  // Exclude bright metal/window strip at top-left edge
  if (px < 260 && py < 340 && lum > 0.42 && b > g * 0.96) return false;

  // Exclude outer right dark car seat & hardware
  if (px > 735 && py < 620 && lum < 0.16) return false;
  if (px > 765 && lum < 0.25) return false;

  // Exclude very dim background corners
  const { u, v } = toHeadLocal((px - CENTER_PX_X) * WORLD_SCALE, -(py - CENTER_PX_Y) * WORLD_SCALE);
  const headMask = (u / 1.18) ** 2 + ((v - 0.08) / 1.38) ** 2;
  const lowerHairMask = ((u - 0.05) / 1.08) ** 2 + ((v + 0.85) / 0.75) ** 2;
  if (headMask > 1.12 && lowerHairMask > 1.05) return false;

  // Exclude bottom-left dark corner outside hair
  if (px < 190 && py > 720 && lum < 0.15) return false;

  return true;
}

/**
 * Distance to line segment / polyline helper in pixel space for precise feature classification.
 */
function inEllipse(
  px: number,
  py: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): boolean {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

/**
 * Determines whether a sampled pixel belongs to hair vs face vs specific facial feature.
 */
export function classifyPortraitPixel(
  px: number,
  py: number,
  r: number,
  g: number,
  b: number,
  edge: number
): { group: 0 | 1 | 2 | 3 | 4 | 5 | 6; isHair: boolean } {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const warmth = r - b;

  // 1. Bindi (544, 418)
  if (inEllipse(px, py, 544, 418, 13, 13)) {
    return { group: 5, isHair: false };
  }

  // 2. Eyes & Eyebrows
  if (
    inEllipse(px, py, 424, 456, 46, 30) || // Left eye
    inEllipse(px, py, 598, 554, 48, 30) || // Right eye
    inEllipse(px, py, 424, 428, 48, 18) || // Left brow
    inEllipse(px, py, 608, 536, 48, 18) // Right brow
  ) {
    return { group: 2, isHair: false };
  }

  // 3. Nose, nostrils & nose stud (517, 623)
  if (
    inEllipse(px, py, 482, 566, 38, 60) ||
    inEllipse(px, py, 472, 604, 48, 28) ||
    inEllipse(px, py, 517, 623, 16, 16)
  ) {
    return { group: 3, isHair: false };
  }

  // 4. Lips & Smile
  if (inEllipse(px, py, 400, 672, 82, 54)) {
    return { group: 4, isHair: false };
  }

  // 5. Hair classification by position + color warmth/darkness
  const wx = (px - CENTER_PX_X) * WORLD_SCALE;
  const wy = -(py - CENTER_PX_Y) * WORLD_SCALE;
  const { u, v } = toHeadLocal(wx, wy);

  // Sweeping bang over forehead + outer hair dome + lower locks
  const insideFaceCore =
    (u / 0.69) ** 2 + ((v + 0.02) / 0.85) ** 2 < 1.0 &&
    py > 350 &&
    px > 235 &&
    px < 670;

  const isCoolDarkHair = lum < 0.42 && warmth < 0.18;
  const isBangArea = py < 435 && px < 530 && lum < 0.56 && warmth < 0.22;
  const isCrownOrSide =
    !insideFaceCore && (py < 345 || px < 230 || px > 665 || py > 775);

  if (isCrownOrSide || isBangArea || (isCoolDarkHair && !insideFaceCore)) {
    return { group: 0, isHair: true };
  }

  // 6. Face structural outline (jawline, chin, cheekbones, forehead rim)
  const faceShell = (u / 0.67) ** 2 + ((v + 0.02) / 0.83) ** 2;
  if ((faceShell > 0.68 && faceShell < 1.06) || edge > 0.24) {
    return { group: 1, isHair: false };
  }

  // 7. Fine interior facial fill & shading
  return { group: 6, isHair: false };
}

export interface StrandCurveDef {
  curve: THREE.CatmullRomCurve3;
  thickness: number;
  tint: 'violet' | 'magenta' | 'pink' | 'gold';
  delay: number;
}

function ptsToCurve(
  points: ReadonlyArray<readonly [number, number, number?]>
): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    points.map(([px, py, zOffset = 0]) => {
      const w = imgToWorld(px, py, 0);
      const depth = computePortraitDepth(w.x, w.y, 0.35, true) + zOffset;
      return new THREE.Vector3(w.x, w.y, depth);
    }),
    false,
    'catmullrom',
    0.55
  );
}

function facePtsToCurve(
  points: ReadonlyArray<readonly [number, number, number?]>
): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    points.map(([px, py, zOffset = 0]) => {
      const w = imgToWorld(px, py, 0);
      const depth = computePortraitDepth(w.x, w.y, 0.65, false) + zOffset;
      return new THREE.Vector3(w.x, w.y, depth);
    }),
    false,
    'catmullrom',
    0.5
  );
}

/**
 * 34 anatomically calibrated 3D hair strands matching the reference portrait's
 * sweeping side-parted bang, crown dome, left waves, and right flowing curls.
 */
export function buildHairStrandDefs(): StrandCurveDef[] {
  const strands: StrandCurveDef[] = [];

  // 1. Signature sweeping front bang (parted top-right, sweeping gracefully across forehead to left)
  const bangPaths: ReadonlyArray<ReadonlyArray<readonly [number, number, number?]>> = [
    [[615, 225, 0.06], [495, 255, 0.1], [375, 325, 0.12], [265, 395, 0.09], [168, 415, 0.02]],
    [[600, 248, 0.07], [480, 285, 0.12], [365, 355, 0.13], [250, 410, 0.08], [155, 435, 0.0]],
    [[585, 272, 0.08], [465, 315, 0.13], [350, 382, 0.12], [235, 422, 0.06], [142, 460, -0.04]],
    [[570, 295, 0.06], [450, 338, 0.11], [335, 400, 0.09], [220, 442, 0.03], [140, 505, -0.08]],
    [[550, 200, 0.04], [420, 225, 0.08], [295, 290, 0.08], [200, 365, 0.04], [135, 425, -0.04]],
  ];

  bangPaths.forEach((pts, idx) => {
    strands.push({
      curve: ptsToCurve(pts),
      thickness: idx < 3 ? 0.011 : 0.0085,
      tint: idx % 2 === 0 ? 'pink' : 'gold',
      delay: idx * 0.05,
    });
  });

  // 2. Crown & top-left flowing cascades
  const leftCascades: ReadonlyArray<ReadonlyArray<readonly [number, number, number?]>> = [
    [[535, 148, 0.0], [390, 165, 0.03], [255, 228, 0.02], [160, 335, -0.04], [118, 495, -0.1], [130, 650, -0.12], [185, 785, -0.14]],
    [[505, 160, 0.02], [365, 190, 0.04], [235, 260, 0.02], [145, 385, -0.05], [112, 540, -0.12], [142, 700, -0.12], [218, 825, -0.12]],
    [[470, 180, 0.03], [335, 220, 0.05], [215, 305, 0.02], [135, 445, -0.06], [118, 600, -0.1], [162, 745, -0.1], [248, 855, -0.1]],
    [[230, 445, 0.02], [195, 550, -0.02], [175, 670, -0.06], [198, 780, -0.08], [270, 868, -0.1]],
    [[245, 515, 0.0], [218, 620, -0.03], [212, 725, -0.06], [248, 822, -0.08], [312, 882, -0.09]],
    [[195, 470, -0.03], [158, 595, -0.08], [154, 710, -0.1], [195, 810, -0.12], [265, 875, -0.12]],
  ];

  leftCascades.forEach((pts, idx) => {
    strands.push({
      curve: ptsToCurve(pts),
      thickness: idx < 3 ? 0.01 : 0.0075,
      tint: idx === 0 ? 'gold' : idx % 2 === 0 ? 'magenta' : 'violet',
      delay: 0.1 + idx * 0.06,
    });
  });

  // 3. Crown & right-side flowing hair framing the right temple, ear & neck curl
  const rightCascades: ReadonlyArray<ReadonlyArray<readonly [number, number, number?]>> = [
    [[550, 152, 0.02], [655, 195, 0.0], [728, 305, -0.06], [748, 455, -0.12], [718, 610, -0.14], [645, 745, -0.12], [535, 828, -0.08]],
    [[575, 175, 0.03], [670, 232, 0.0], [732, 355, -0.06], [736, 515, -0.1], [692, 665, -0.1], [595, 785, -0.06], [465, 845, -0.04]],
    [[595, 205, 0.04], [678, 275, 0.01], [722, 405, -0.05], [712, 560, -0.09], [655, 705, -0.08], [542, 805, -0.04], [415, 855, -0.02]],
    [[615, 240, 0.05], [685, 325, 0.02], [708, 460, -0.04], [688, 615, -0.06], [612, 745, -0.04], [488, 825, -0.02], [380, 882, -0.04]],
    [[635, 285, 0.04], [695, 385, 0.0], [700, 520, -0.05], [662, 665, -0.06], [568, 775, -0.04], [452, 848, -0.03]],
    [[668, 565, -0.05], [635, 695, -0.06], [552, 800, -0.04], [442, 862, -0.04], [385, 898, -0.06]],
  ];

  rightCascades.forEach((pts, idx) => {
    strands.push({
      curve: ptsToCurve(pts),
      thickness: idx < 3 ? 0.01 : 0.008,
      tint: idx === 1 ? 'gold' : idx % 2 === 0 ? 'pink' : 'magenta',
      delay: 0.14 + idx * 0.06,
    });
  });

  // 4. Fine wispy inner hair strands & curls for rich volume
  const wispyPaths: ReadonlyArray<ReadonlyArray<readonly [number, number, number?]>> = [
    [[445, 165, 0.02], [320, 215, 0.05], [215, 315, 0.05], [155, 435, -0.02]],
    [[525, 195, 0.05], [405, 250, 0.09], [295, 345, 0.1], [205, 420, 0.05]],
    [[635, 330, 0.02], [685, 430, -0.02], [682, 555, -0.05], [625, 680, -0.06]],
    [[275, 705, -0.05], [312, 795, -0.07], [372, 862, -0.08], [445, 892, -0.09]],
    [[595, 735, -0.06], [532, 818, -0.04], [458, 875, -0.04], [392, 895, -0.06]],
    [[370, 295, 0.08], [285, 368, 0.09], [210, 412, 0.05]],
    [[650, 210, -0.01], [722, 295, -0.06], [755, 410, -0.11], [742, 540, -0.14]],
    [[148, 360, -0.04], [108, 495, -0.1], [116, 635, -0.12], [160, 760, -0.14]],
    [[560, 145, 0.0], [435, 152, 0.02], [310, 192, 0.03], [215, 265, 0.0]],
    [[490, 225, 0.06], [375, 285, 0.09], [275, 368, 0.08], [190, 408, 0.03]],
  ];

  wispyPaths.forEach((pts, idx) => {
    strands.push({
      curve: ptsToCurve(pts),
      thickness: 0.006,
      tint: idx % 3 === 0 ? 'pink' : idx % 3 === 1 ? 'violet' : 'gold',
      delay: 0.25 + (idx % 6) * 0.06,
    });
  });

  return strands;
}

export interface FaceContourCurves {
  /** Phase 3: Face outline, jawline, chin, cheek & forehead contours */
  structure: THREE.CatmullRomCurve3[];
  /** Phase 4a: Eyes & eyebrows */
  eyes: THREE.CatmullRomCurve3[];
  /** Phase 4b: Nose bridge, tip & nostrils */
  nose: THREE.CatmullRomCurve3[];
  /** Phase 4b: Nose stud exact 3D position */
  noseStudPos: THREE.Vector3;
  /** Phase 4c: Lips, smile & teeth arc */
  lips: THREE.CatmullRomCurve3[];
  /** Phase 4d: Bindi exact 3D position & forehead halo */
  bindiPos: THREE.Vector3;
  /** Phase 4d: Subtle forehead/cheek contour accents */
  accents: THREE.CatmullRomCurve3[];
}

export function buildFaceContourCurves(): FaceContourCurves {
  // Phase 3: Jawline, chin, cheeks, forehead
  const jawlineLeft = facePtsToCurve([
    [248, 435, -0.02],
    [232, 515, 0.0],
    [242, 602, 0.01],
    [274, 682, 0.02],
    [326, 744, 0.03],
    [388, 770, 0.04],
  ]);
  const jawlineRight = facePtsToCurve([
    [388, 770, 0.04],
    [454, 766, 0.03],
    [522, 738, 0.02],
    [584, 695, 0.0],
    [636, 642, -0.02],
    [670, 578, -0.04],
  ]);
  const foreheadCurve = facePtsToCurve([
    [275, 405, 0.02],
    [365, 360, 0.04],
    [475, 332, 0.05],
    [580, 342, 0.04],
    [655, 395, 0.0],
    [678, 480, -0.03],
  ]);
  const cheekContourLeft = facePtsToCurve([
    [272, 488, 0.02],
    [278, 565, 0.04],
    [310, 628, 0.04],
  ]);
  const cheekContourRight = facePtsToCurve([
    [632, 590, 0.01],
    [582, 650, 0.03],
    [522, 695, 0.03],
  ]);

  // Phase 4a: Left & Right Eyes + Eyebrows
  const leftEyeUpper = facePtsToCurve([
    [392, 444, 0.02],
    [418, 439, 0.035],
    [442, 452, 0.03],
    [456, 475, 0.015],
  ]);
  const leftEyeLower = facePtsToCurve([
    [392, 444, 0.02],
    [412, 466, 0.025],
    [436, 476, 0.02],
    [456, 475, 0.015],
  ]);
  const leftIris = facePtsToCurve([
    [415, 448, 0.04],
    [429, 449, 0.042],
    [433, 463, 0.04],
    [418, 466, 0.038],
    [412, 454, 0.04],
    [415, 448, 0.04],
  ]);
  const leftBrow = facePtsToCurve([
    [378, 424, 0.03],
    [414, 422, 0.04],
    [446, 434, 0.04],
    [472, 452, 0.03],
  ]);

  const rightEyeUpper = facePtsToCurve([
    [562, 558, 0.02],
    [586, 540, 0.035],
    [616, 546, 0.035],
    [638, 574, 0.015],
  ]);
  const rightEyeLower = facePtsToCurve([
    [562, 558, 0.02],
    [586, 570, 0.025],
    [614, 576, 0.02],
    [638, 574, 0.015],
  ]);
  const rightIris = facePtsToCurve([
    [586, 548, 0.04],
    [602, 548, 0.042],
    [606, 562, 0.04],
    [590, 566, 0.038],
    [583, 554, 0.04],
    [586, 548, 0.04],
  ]);
  const rightBrow = facePtsToCurve([
    [564, 524, 0.03],
    [596, 526, 0.04],
    [632, 542, 0.04],
    [658, 566, 0.025],
  ]);

  // Phase 4b: Nose bridge, tip, nostrils & stud
  const noseBridge = facePtsToCurve([
    [522, 478, 0.02],
    [504, 522, 0.04],
    [484, 562, 0.055],
    [466, 592, 0.065],
  ]);
  const noseLeftWing = facePtsToCurve([
    [445, 576, 0.02],
    [434, 594, 0.03],
    [446, 610, 0.035],
    [466, 608, 0.05],
  ]);
  const noseRightWing = facePtsToCurve([
    [466, 608, 0.05],
    [492, 622, 0.045],
    [514, 620, 0.03],
    [516, 602, 0.02],
  ]);
  const noseStudWorld = imgToWorld(517, 623, 0);
  const noseStudPos = new THREE.Vector3(
    noseStudWorld.x,
    noseStudWorld.y,
    computePortraitDepth(noseStudWorld.x, noseStudWorld.y, 0.9, false) + 0.055
  );

  // Phase 4c: Lips, Cupid's bow, lower lip, smile arc
  const upperLip = facePtsToCurve([
    [328, 624, 0.015],
    [376, 624, 0.035],
    [416, 646, 0.045],
    [448, 668, 0.04],
    [474, 704, 0.015],
  ]);
  const lowerLip = facePtsToCurve([
    [328, 624, 0.015],
    [352, 682, 0.035],
    [392, 718, 0.048],
    [438, 726, 0.042],
    [474, 704, 0.015],
  ]);
  const smileInner = facePtsToCurve([
    [342, 636, 0.02],
    [396, 666, 0.035],
    [456, 694, 0.022],
  ]);

  // Phase 4d: Bindi & subtle shoulder/temple light curves
  const bindiWorld = imgToWorld(544, 418, 0);
  const bindiPos = new THREE.Vector3(
    bindiWorld.x,
    bindiWorld.y,
    computePortraitDepth(bindiWorld.x, bindiWorld.y, 0.85, false) + 0.045
  );

  const bindiHalo = facePtsToCurve([
    [538, 412, 0.042],
    [550, 412, 0.042],
    [550, 424, 0.042],
    [538, 424, 0.042],
    [538, 412, 0.042],
  ]);

  const shoulderAccent = facePtsToCurve([
    [668, 795, -0.06],
    [645, 845, -0.05],
    [618, 885, -0.05],
  ]);

  return {
    structure: [
      jawlineLeft,
      jawlineRight,
      foreheadCurve,
      cheekContourLeft,
      cheekContourRight,
    ],
    eyes: [
      leftEyeUpper,
      leftEyeLower,
      leftIris,
      leftBrow,
      rightEyeUpper,
      rightEyeLower,
      rightIris,
      rightBrow,
    ],
    nose: [noseBridge, noseLeftWing, noseRightWing],
    noseStudPos,
    lips: [upperLip, lowerLip, smileInner],
    bindiPos,
    accents: [bindiHalo, shoulderAccent],
  };
}
