
import * as THREE from 'three';

export function createEnergySpiral(
  rose: THREE.Group,
  count = 1200
) {
  // Calculate the rose dimensions.
  rose.updateWorldMatrix(true, true);

  const bounds = new THREE.Box3()
    .setFromObject(rose);

  const size = bounds.getSize(
    new THREE.Vector3()
  );

  const center = bounds.getCenter(
    new THREE.Vector3()
  );

  const radius =
    Math.max(size.x, size.z) / 2;

  // =====================================
  // PARTICLE ATTRIBUTES
  // =====================================

  const positions = new Float32Array(count * 3);

  const trails = new Float32Array(count);

  const seeds = new Float32Array(count * 3);

  const types = new Float32Array(count);

  for (let i = 0; i < count; i++) {

    // First 40%: main glowing trail.
    // Remaining 60%: scattered sparks.
    const isCore = i < count * 0.4;

    trails[i] = isCore
      ? i / (count * 0.4)
      : Math.random();

    types[i] = isCore ? 0 : 1;

    seeds[i * 3] = Math.random();

    seeds[i * 3 + 1] = Math.random();

    seeds[i * 3 + 2] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(positions, 3)
  );

  geometry.setAttribute(
    'aTrail',
    new THREE.BufferAttribute(trails, 1)
  );

  geometry.setAttribute(
    'aSeed',
    new THREE.BufferAttribute(seeds, 3)
  );

  geometry.setAttribute(
    'aType',
    new THREE.BufferAttribute(types, 1)
  );

  // =====================================
  // GPU SHADER
  // =====================================

  const material = new THREE.ShaderMaterial({

    uniforms: {
      uTime: { value: 0 },

      uPixelRatio: { value: 1 },

      uDuration: { value: 5.5 },

      uTurns: { value: 2.8 },

      uTailLength: { value: 0.42 },

      uBottom: {
        value: bounds.min.y - 0.05
      },

      uTop: {
        value: bounds.max.y + 0.15
      },

      uRadius: { value: radius },

      uCenter: {
        value: new THREE.Vector2(
          center.x,
          center.z
        )
      },

      uBrightness: { value: 2.5 },

      uSize: { value: 2.3 },
    },

    // ===================================
    // VERTEX SHADER
    // ===================================

    vertexShader: `
      attribute float aTrail;
      attribute vec3 aSeed;
      attribute float aType;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uDuration;
      uniform float uTurns;
      uniform float uTailLength;

      uniform float uBottom;
      uniform float uTop;
      uniform float uRadius;

      uniform vec2 uCenter;

      uniform float uBrightness;
      uniform float uSize;

      varying float vAlpha;
      varying vec3 vColor;

      const float PI = 3.14159265;

      void main() {

        // Repeating animation cycle.
        float cycle = fract(
          uTime / uDuration
        );

        // Allow the complete trail to exit
        // before starting the next cycle.
        float head =
          cycle * (1.12 + uTailLength)
          - 0.06;

        // Position behind the leading particle.
        float progress =
          head - aTrail * uTailLength;

        float h = clamp(
          progress,
          0.0,
          1.0
        );

        // Spiral rotation.
        float angle =
          h * PI * 2.0 * uTurns
          + uTime * 0.65;

        // Narrow around the stem,
        // wider around the flower.
        float radius = uRadius * (
          0.25
          + 0.15 * smoothstep(
              0.15, 0.65, h
            )
          + 0.70 * smoothstep(
              0.65, 0.95, h
            )
        );

        // Gentle radial movement.
        radius += sin(
          angle * 2.0 + uTime
        ) * 0.018;

        float y = mix(
          uBottom,
          uTop,
          h
        );

        // Add scattered particles
        // around the main spiral.
        float scatter = mix(
          0.012,
          0.16,
          aType
        );

        float spread =
          scatter *
          (0.2 + aTrail * 0.8);

        radius +=
          (aSeed.x - 0.5) * spread;

        angle +=
          (aSeed.y - 0.5) * spread * 2.0;

        y +=
          (aSeed.z - 0.5) * spread;

        vec3 pos = vec3(
          uCenter.x + cos(angle) * radius,
          y,
          uCenter.y + sin(angle) * radius
        );

        // Subtle floating movement.
        pos.x += sin(
          uTime * 2.0 + aSeed.x * 40.0
        ) * spread * 0.15;

        pos.z += cos(
          uTime * 2.0 + aSeed.z * 40.0
        ) * spread * 0.15;

        // Fade the beginning and end.
        float entrance = smoothstep(
          0.0,
          0.045,
          progress
        );

        float exitFade =
          1.0 - smoothstep(
            0.95,
            1.0,
            progress
          );

        // Bright head and fading tail.
        float tailFade = pow(
          max(0.0, 1.0 - aTrail),
          1.5
        );

        float twinkle = 0.75 + 0.25 * sin(
          uTime * 4.0 + aSeed.x * 60.0
        );

        vAlpha =
          entrance *
          exitFade *
          tailFade *
          twinkle;

        // Reduce the opacity of scattered sparks.
        vAlpha *= mix(
          1.0,
          0.55,
          aType
        );

        // Emerald green tail.
        vec3 green = vec3(
          0.025,
          1.0,
          0.16
        );

        // Brighter mint green leading edge.
        vec3 mint = vec3(
          0.3,
          1.0,
          0.55
        );

        vColor = mix(
          green,
          mint,
          pow(1.0 - aTrail, 4.0)
        ) * uBrightness;

        vec4 mv =
          modelViewMatrix * vec4(pos, 1.0);

        gl_Position = projectionMatrix * mv;

        float pointSize = mix(
          1.3,
          0.55,
          aType
        );

        gl_PointSize = clamp(
          uSize *
          pointSize *
          uPixelRatio *
          6.0 /
          max(0.1, -mv.z) *
          (0.6 + aSeed.y * 0.8),
          1.0,
          16.0
        );
      }
    `,

    // ===================================
    // FRAGMENT SHADER
    // ===================================

    fragmentShader: `
      varying float vAlpha;
      varying vec3 vColor;

      void main() {

        if (vAlpha < 0.005) {
          discard;
        }

        vec2 uv =
          gl_PointCoord - vec2(0.5);

        float d = length(uv) * 2.0;

        if (d > 1.0) {
          discard;
        }

        // Bright particle core.
        float core = exp(
          -d * d * 5.0
        );

        // Soft glowing perimeter.
        float halo = exp(
          -d * d * 2.0
        );

        float intensity =
          core * 0.85 +
          halo * 0.25;

        float edge =
          1.0 - smoothstep(
            0.55,
            1.0,
            d
          );

        gl_FragColor = vec4(
          vColor * intensity,
          vAlpha * edge
        );
      }
    `,

    transparent: true,

    blending: THREE.AdditiveBlending,

    depthTest: true,

    depthWrite: false,

    toneMapped: false,
  });

  const spiral = new THREE.Points(
    geometry,
    material
  );

  spiral.name = 'EnergySpiral';

  // Positions are generated by the GPU.
  spiral.frustumCulled = false;

  // Render after the opaque rose particles.
  spiral.renderOrder = 2;

  return spiral;
}
