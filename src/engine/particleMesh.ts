
import * as THREE from 'three';

import { MeshSurfaceSampler } from
  'three/addons/math/MeshSurfaceSampler.js';

export function createParticleRose(
  rose: THREE.Group,
  count = 100000
) {

  rose.updateWorldMatrix(true, true);

  const inverse =
    rose.matrixWorld.clone().invert();

  const surfaces: {
    sampler: MeshSurfaceSampler;
    geometry: THREE.BufferGeometry;
    color: THREE.Color;
    hasVertexColors: boolean;
    area: number;
  }[] = [];

  let totalArea = 0;

  // ========================================
  // COLLECT ALL ROSE SURFACES
  // ========================================

  rose.traverse((object) => {

    if (!(object instanceof THREE.Mesh)) {
      return;
    }

    let geometry = object.geometry.clone();

    if (geometry.index) {

      const original = geometry;

      geometry = geometry.toNonIndexed();

      original.dispose();
    }

    const transform = new THREE.Matrix4()
      .multiplyMatrices(
        inverse,
        object.matrixWorld
      );

    geometry.applyMatrix4(transform);

    if (!geometry.hasAttribute('normal')) {
      geometry.computeVertexNormals();
    }

    const position =
      geometry.getAttribute('position');

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();

    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();

    let area = 0;

    for (
      let i = 0;
      i < position.count;
      i += 3
    ) {

      a.fromBufferAttribute(position, i);

      b.fromBufferAttribute(position, i + 1);

      c.fromBufferAttribute(position, i + 2);

      ab.subVectors(b, a);

      ac.subVectors(c, a);

      area += ab.cross(ac).length() * 0.5;
    }

    if (area <= 0) {

      geometry.dispose();

      return;
    }

    const material =
      object.material as THREE.MeshStandardMaterial;

    const mesh = new THREE.Mesh(
      geometry,
      material
    );

    totalArea += area;

    surfaces.push({

      sampler:
        new MeshSurfaceSampler(mesh).build(),

      geometry,

      color: material.color.clone(),

      hasVertexColors:
        material.vertexColors &&
        geometry.hasAttribute('color'),

      area: totalArea,
    });
  });

  if (!surfaces.length) {
    throw new Error('No rose surfaces found');
  }

  // ========================================
  // PARTICLE ATTRIBUTE BUFFERS
  // ========================================

  const positions =
    new Float32Array(count * 3);

  const normals =
    new Float32Array(count * 3);

  const colors =
    new Float32Array(count * 3);

  const seeds =
    new Float32Array(count);

  const scatterPositions =
    new Float32Array(count * 3);

  const position = new THREE.Vector3();

  const normal = new THREE.Vector3();

  const sampledColor = new THREE.Color();

  for (let i = 0; i < count; i++) {

    const target =
      Math.random() * totalArea;

    let low = 0;

    let high = surfaces.length - 1;

    // Area-weighted surface selection.
    while (low < high) {

      const mid = (low + high) >> 1;

      if (target < surfaces[mid].area) {

        high = mid;

      } else {

        low = mid + 1;
      }
    }

    const surface = surfaces[low];

    // Preserve original vertex colors.
    if (surface.hasVertexColors) {

      surface.sampler.sample(
        position,
        normal,
        sampledColor
      );

      sampledColor.multiply(
        surface.color
      );

    } else {

      surface.sampler.sample(
        position,
        normal
      );

      sampledColor.copy(
        surface.color
      );
    }

    position.toArray(
      positions,
      i * 3
    );

    normal.toArray(
      normals,
      i * 3
    );

    sampledColor.toArray(
      colors,
      i * 3
    );

    seeds[i] = Math.random();

    // Generate a scattered position for
    // formation and explosion animations.
    const angle =
      Math.random() * Math.PI * 2;

    const radius =
      0.7 + Math.random() * 1.5;

    scatterPositions[i * 3] =
      Math.cos(angle) * radius;

    scatterPositions[i * 3 + 1] =
      -0.65 + (Math.random() - 0.5) * 4.2;

    scatterPositions[i * 3 + 2] =
      Math.sin(angle) * radius;
  }

  // Release temporary geometry.
  for (const surface of surfaces) {
    surface.geometry.dispose();
  }

  // ========================================
  // GPU GEOMETRY
  // ========================================

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3)
  );

  geometry.setAttribute(
    'aColor',
    new THREE.BufferAttribute(colors, 3)
  );

  geometry.setAttribute(
    'aNormal',
    new THREE.BufferAttribute(normals, 3)
  );

  geometry.setAttribute(
    'aSeed',
    new THREE.BufferAttribute(seeds, 1)
  );

  geometry.setAttribute(
    'aScatter',
    new THREE.BufferAttribute(
      scatterPositions,
      3
    )
  );

  geometry.computeBoundingSphere();

  // ========================================
  // PARTICLE MATERIAL
  // ========================================

  const material = new THREE.ShaderMaterial({

    uniforms: {

      uTime: { value: 0 },

      uSize: { value: 1.65 },

      uBrightness: { value: 1.9 },

      uPixelRatio: { value: 1 },

      uForm: { value: 0 },

      uPointer: {
        value: new THREE.Vector2(0, 0)
      },

      uPointerStrength: { value: 0 },

      uAspect: { value: 1 },
    },

    // ======================================
    // VERTEX SHADER
    // ======================================

    vertexShader: `

      attribute vec3 aColor;
      attribute vec3 aNormal;
      attribute vec3 aScatter;
      attribute float aSeed;

      uniform float uTime;
      uniform float uSize;
      uniform float uBrightness;
      uniform float uPixelRatio;
      uniform float uForm;

      uniform vec2 uPointer;
      uniform float uPointerStrength;
      uniform float uAspect;

      varying vec3 vColor;
      varying float vForm;

      void main() {

        // Stagger formation per particle.
        float form = smoothstep(
          0.0,
          1.0,
          clamp(
            uForm * 1.35 - aSeed * 0.35,
            0.0,
            1.0
          )
        );

        vForm = form;

        // Rotate the scattered particles.
        float scatterAngle =
          uTime * 0.15 +
          (1.0 - form) * 1.5;

        float cs = cos(scatterAngle);
        float sn = sin(scatterAngle);

        vec3 scattered = aScatter;

        scattered.x =
          aScatter.x * cs -
          aScatter.z * sn;

        scattered.z =
          aScatter.x * sn +
          aScatter.z * cs;

        // Interpolate between scattered
        // position and actual rose geometry.
        vec3 pos = mix(
          scattered,
          position,
          form
        );

        // Breathing movement.
        float movement = sin(
          uTime * 1.8 + aSeed * 42.0
        );

        pos += aNormal *
          movement * 0.003;

        vec4 mv =
          modelViewMatrix * vec4(pos, 1.0);

        // ==================================
        // PARTICLE LIGHTING
        // ==================================

        vec3 n =
          normalize(normalMatrix * aNormal);

        vec3 lightDirection =
          normalize(vec3(0.4, 0.8, 0.9));

        float diffuse =
          abs(dot(n, lightDirection));

        vec3 viewDirection =
          normalize(-mv.xyz);

        float rim = pow(
          1.0 -
          abs(dot(n, viewDirection)),
          2.0
        );

        float twinkle =
          0.85 + 0.15 *
          sin(uTime * 2.0 + aSeed * 60.0);

        float peak = max(
          max(aColor.r, aColor.g),
          aColor.b
        );

        vec3 hue =
          aColor / max(peak, 0.001);

        float brightness = mix(
          0.35,
          1.0,
          sqrt(clamp(peak, 0.0, 1.0))
        );

        float shade =
          0.25 +
          diffuse * 1.1 +
          rim * 0.35;

        float colorBoost =
          aColor.g > aColor.r
            ? 1.45
            : 1.0;

        vColor =
          hue *
          brightness *
          shade *
          twinkle *
          colorBoost *
          (0.65 + aSeed * 0.7) *
          uBrightness;

        // ==================================
        // MOUSE / TOUCH INTERACTION
        // ==================================

        vec4 projected =
          projectionMatrix * mv;

        vec2 ndc =
          projected.xy /
          max(projected.w, 0.001);

        vec2 correction =
          vec2(uAspect, 1.0);

        vec2 difference =
          (ndc - uPointer) * correction;

        float distanceToPointer =
          length(difference);

        float influence =
          1.0 - smoothstep(
            0.0,
            0.20,
            distanceToPointer
          );

        vec2 direction =
          difference /
          max(distanceToPointer, 0.001);

        vec2 push =
          direction /
          correction *
          influence *
          uPointerStrength *
          0.07 *
          form;

        mv.xy += push *
          (-mv.z) /
          vec2(
            projectionMatrix[0][0],
            projectionMatrix[1][1]
          );

        gl_Position =
          projectionMatrix * mv;

        // ==================================
        // PARTICLE SIZE
        // ==================================

        gl_PointSize = clamp(

          uSize *
          uPixelRatio *
          6.0 /
          max(0.1, -mv.z) *
          (0.7 + aSeed * 0.6),

          1.0,
          12.0
        );
      }
    `,

    // ======================================
    // FRAGMENT SHADER
    // ======================================

    fragmentShader: `

      varying vec3 vColor;
      varying float vForm;

      void main() {

        vec2 uv =
          gl_PointCoord - vec2(0.5);

        float d = length(uv) * 2.0;

        if (d > 0.92) {
          discard;
        }

        float core =
          exp(-d * d * 3.5);

        float intensity =
          core * 0.85 + 0.15;

        gl_FragColor = vec4(
          vColor *
          intensity *
          mix(0.7, 1.0, vForm),
          1.0
        );
      }
    `,

    transparent: false,

    depthTest: true,

    depthWrite: true,

    blending: THREE.NormalBlending,

    toneMapped: false,
  });

  const particles = new THREE.Points(
    geometry,
    material
  );

  particles.name = 'MagicalParticleRose';

  // GPU-generated positions may extend
  // beyond the original bounding sphere.
  particles.frustumCulled = false;

  return particles;
}
