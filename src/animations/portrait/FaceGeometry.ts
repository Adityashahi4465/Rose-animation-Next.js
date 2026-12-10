import * as THREE from 'three';
import { buildFaceContourCurves } from './portraitLandmarks';
import type { TimelineState } from './types';

export interface FaceGeometrySystem {
  readonly group: THREE.Group;
  update(timeline: TimelineState, pixelRatio: number): void;
  dispose(): void;
}

interface StrokeSpec {
  curve: THREE.CatmullRomCurve3;
  groupId: number; // 0=structure, 1=eyes, 2=nose, 3=lips, 4=accents, 5=constellation
  radius: number;
  delay: number;
  color: [number, number, number];
}

function buildConstellationCurves(
  nodes: Float32Array
): THREE.CatmullRomCurve3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < nodes.length; i += 3) {
    pts.push(new THREE.Vector3(nodes[i], nodes[i + 1], nodes[i + 2]));
  }
  const curves: THREE.CatmullRomCurve3[] = [];
  const usedPairs = new Set<string>();

  for (let i = 0; i < pts.length; i++) {
    let bestJ = -1;
    let bestD = Infinity;
    for (let j = i + 1; j < pts.length; j++) {
      const d = pts[i].distanceTo(pts[j]);
      if (d > 0.14 && d < 0.36 && d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ !== -1) {
      const key = `${i}-${bestJ}`;
      if (!usedPairs.has(key)) {
        usedPairs.add(key);
        const mid = pts[i]
          .clone()
          .add(pts[bestJ])
          .multiplyScalar(0.5);
        mid.z += 0.025;
        curves.push(new THREE.CatmullRomCurve3([pts[i], mid, pts[bestJ]]));
      }
    }
    if (curves.length >= 34) break;
  }
  return curves;
}

function mergeContourStrokes(
  specs: StrokeSpec[]
): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const tubularSegments = 42;
  const radialSegments = 5;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const progressAttr: number[] = [];
  const groupAttr: number[] = [];
  const delayAttr: number[] = [];
  const colorAttr: number[] = [];
  const indices: number[] = [];

  let offset = 0;

  for (const spec of specs) {
    const segs = spec.groupId === 5 ? 18 : tubularSegments;
    const tube = new THREE.TubeGeometry(
      spec.curve,
      segs,
      spec.radius,
      radialSegments,
      false
    );
    const pos = tube.getAttribute('position');
    const norm = tube.getAttribute('normal');
    const uv = tube.getAttribute('uv');
    const idx = tube.getIndex();

    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      const u = uv.getX(i);
      uvs.push(u, uv.getY(i));
      progressAttr.push(u);
      groupAttr.push(spec.groupId);
      delayAttr.push(spec.delay);
      colorAttr.push(spec.color[0], spec.color[1], spec.color[2]);
    }

    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indices.push(idx.getX(i) + offset);
      }
    }

    offset += pos.count;
    tube.dispose();
  }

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
    'aGroup',
    new THREE.Float32BufferAttribute(groupAttr, 1)
  );
  geometry.setAttribute(
    'aDelay',
    new THREE.Float32BufferAttribute(delayAttr, 1)
  );
  geometry.setAttribute(
    'aColor',
    new THREE.Float32BufferAttribute(colorAttr, 3)
  );
  geometry.setIndex(indices);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStructureProg: { value: 0 },
      uEyesProg: { value: 0 },
      uNoseProg: { value: 0 },
      uLipsProg: { value: 0 },
      uBindiProg: { value: 0 },
      uConstellationProg: { value: 0 },
      uBlastProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute float aProgress;
      attribute float aGroup;
      attribute float aDelay;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uStructureProg;
      uniform float uEyesProg;
      uniform float uNoseProg;
      uniform float uLipsProg;
      uniform float uBindiProg;
      uniform float uConstellationProg;

      varying float vProgress;
      varying float vReveal;
      varying float vGroup;
      varying vec3 vColor;

      float getGroupProgress(float g) {
        if (g < 0.5) return uStructureProg;
        if (g < 1.5) return uEyesProg;
        if (g < 2.5) return uNoseProg;
        if (g < 3.5) return uLipsProg;
        if (g < 4.5) return uBindiProg;
        return uConstellationProg;
      }

      void main() {
        float gp = getGroupProgress(aGroup);
        float reveal = clamp(gp * 1.38 - aDelay * 0.38, 0.0, 1.0);
        reveal = reveal * reveal * (3.0 - 2.0 * reveal);

        vec3 pos = position;
        pos.z += sin(uTime * 1.4 + aProgress * 5.0 + aDelay * 8.0) * 0.0025;

        vProgress = aProgress;
        vReveal = reveal;
        vGroup = aGroup;
        vColor = aColor;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBlastProg;

      varying float vProgress;
      varying float vReveal;
      varying float vGroup;
      varying vec3 vColor;

      void main() {
        if (vReveal <= 0.005) discard;
        if (vProgress > vReveal) discard;

        float tipDist = max(0.0, vReveal - vProgress);
        float drawHead = exp(-tipDist * 34.0) * (1.0 - smoothstep(0.92, 1.0, vReveal));
        float ends = smoothstep(0.0, 0.06, vProgress) * (1.0 - smoothstep(0.94, 1.0, vProgress));

        float shimmer = 0.78 + 0.22 * sin(vProgress * 9.0 - uTime * 2.4 + vGroup);

        // Luminous strokes stay visible through the particle sculpture, then clear cleanly on the shockwave blast
        float settle = vGroup > 4.5 ? 0.42 : (1.0 - smoothstep(0.16, 0.65, uBlastProg));
        float baseAlpha = (vGroup > 4.5 ? 0.14 : (vGroup < 0.5 ? 0.42 : 0.55)) * settle;
        vec3 col = mix(vColor, vec3(1.0, 0.92, 0.8), drawHead * 0.85);
        float alpha = baseAlpha * ends * shimmer + drawHead * 0.85;

        gl_FragColor = vec4(col * (1.0 + drawHead * 2.1), clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'FaceContourStrokes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

function createSignatureJewels(
  bindiPos: THREE.Vector3,
  noseStudPos: THREE.Vector3,
  leftCatchlight: THREE.Vector3,
  rightCatchlight: THREE.Vector3
): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const positions = new Float32Array([
    bindiPos.x,
    bindiPos.y,
    bindiPos.z,
    noseStudPos.x,
    noseStudPos.y,
    noseStudPos.z,
    leftCatchlight.x,
    leftCatchlight.y,
    leftCatchlight.z,
    rightCatchlight.x,
    rightCatchlight.y,
    rightCatchlight.z,
  ]);
  const colors = new Float32Array([
    1.0, 0.42, 0.78, // Bindi pink-magenta jewel
    1.0, 0.84, 0.46, // Nose stud warm gold sparkle
    1.0, 0.94, 0.98, // Left eye catchlight
    1.0, 0.94, 0.98, // Right eye catchlight
  ]);
  // kinds: 0=bindi, 1=nose stud, 2=eye catchlight
  const kinds = new Float32Array([0, 1, 2, 2]);
  const sizes = new Float32Array([2.6, 3.8, 2.4, 2.4]);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uEyesProg: { value: 0 },
      uNoseProg: { value: 0 },
      uBindiProg: { value: 0 },
      uBlastProg: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aKind;
      attribute float aSize;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uEyesProg;
      uniform float uNoseProg;
      uniform float uBindiProg;
      uniform float uBlastProg;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float p = aKind < 0.5 ? uBindiProg : (aKind < 1.5 ? uNoseProg : uEyesProg);
        float reveal = smoothstep(0.35, 0.95, p) * (1.0 - smoothstep(0.16, 0.65, uBlastProg));
        float pulse = 0.85 + 0.15 * sin(uTime * 3.5 + aKind * 2.1);

        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;

        vColor = aColor * (0.95 + 0.25 * pulse);
        vAlpha = reveal * (aKind < 0.5 ? 0.45 : 0.72);
        gl_PointSize = clamp(aSize * reveal * uPixelRatio * (3.6 / max(1.0, -mv.z)), 1.0, 9.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha < 0.01) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;
        // Star-flare cross + intense center
        float core = exp(-d * d * 7.0);
        float crossFlare = exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 4.0)
                         + exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 4.0);
        float intensity = core * 1.4 + crossFlare * 0.45;
        gl_FragColor = vec4(vColor * intensity, vAlpha * (1.0 - smoothstep(0.65, 1.0, d)));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'FacialSignatureJewels';
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

export function createFaceGeometrySystem(
  constellationNodes: Float32Array
): FaceGeometrySystem {
  const group = new THREE.Group();
  group.name = 'FaceGeometry';

  const curves = buildFaceContourCurves();
  const specs: StrokeSpec[] = [];

  curves.structure.forEach((curve, i) => {
    specs.push({
      curve,
      groupId: 0,
      radius: 0.0055,
      delay: i * 0.12,
      color: i % 2 === 0 ? [0.95, 0.32, 0.72] : [0.72, 0.25, 0.96],
    });
  });

  curves.eyes.forEach((curve, i) => {
    specs.push({
      curve,
      groupId: 1,
      radius: i % 4 === 2 ? 0.0042 : 0.0048,
      delay: (i % 4) * 0.12,
      color: i % 4 === 2 ? [1.0, 0.78, 0.45] : [1.0, 0.46, 0.84],
    });
  });

  curves.nose.forEach((curve, i) => {
    specs.push({
      curve,
      groupId: 2,
      radius: 0.0046,
      delay: i * 0.15,
      color: [1.0, 0.68, 0.48],
    });
  });

  curves.lips.forEach((curve, i) => {
    specs.push({
      curve,
      groupId: 3,
      radius: i === 2 ? 0.0038 : 0.0052,
      delay: i * 0.14,
      color: i === 2 ? [1.0, 0.86, 0.75] : [1.0, 0.3, 0.66],
    });
  });

  curves.accents.forEach((curve, i) => {
    specs.push({
      curve,
      groupId: 4,
      radius: 0.0042,
      delay: i * 0.18,
      color: [1.0, 0.78, 0.36],
    });
  });

  const constellationCurves = buildConstellationCurves(constellationNodes);
  constellationCurves.forEach((curve, i) => {
    // Keep constellation threads strictly around the outer perimeter (never crossing eyes/nose/lips)
    const mid = curve.getPointAt(0.5);
    const radial = Math.hypot(mid.x - 0.08, mid.y + 0.06);
    if (radial < 0.72) return;
    specs.push({
      curve,
      groupId: 5,
      radius: 0.0018,
      delay: (i / Math.max(1, constellationCurves.length)) * 0.85,
      color: i % 2 === 0 ? [1.0, 0.78, 0.48] : [0.85, 0.56, 0.78],
    });
  });

  const strokes = mergeContourStrokes(specs);
  const leftCatchlight = curves.eyes[2].getPointAt(0.75);
  const rightCatchlight = curves.eyes[6].getPointAt(0.75);
  const jewels = createSignatureJewels(
    curves.bindiPos,
    curves.noseStudPos,
    leftCatchlight,
    rightCatchlight
  );

  group.add(strokes);
  group.add(jewels);

  return {
    group,
    update(timeline: TimelineState, pixelRatio: number) {
      const su = strokes.material.uniforms;
      su.uTime.value = timeline.continuousTime;
      su.uStructureProg.value = timeline.p3FaceStructure;
      su.uEyesProg.value = timeline.p4Eyes;
      su.uNoseProg.value = timeline.p4Nose;
      su.uLipsProg.value = timeline.p4Lips;
      su.uBindiProg.value = timeline.p4Bindi;
      su.uConstellationProg.value = timeline.p5Constellations;
      su.uBlastProg.value = timeline.p5Blast;

      const ju = jewels.material.uniforms;
      ju.uTime.value = timeline.continuousTime;
      ju.uPixelRatio.value = pixelRatio;
      ju.uEyesProg.value = timeline.p4Eyes;
      ju.uNoseProg.value = timeline.p4Nose;
      ju.uBindiProg.value = timeline.p4Bindi;
      ju.uBlastProg.value = timeline.p5Blast;
    },
    dispose() {
      strokes.geometry.dispose();
      strokes.material.dispose();
      jewels.geometry.dispose();
      jewels.material.dispose();
    },
  };
}
