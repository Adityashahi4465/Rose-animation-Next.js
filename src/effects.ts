
import * as THREE from 'three';

export function createMagicalEffects(
  rose: THREE.Group,
  spiralCount = 1500,
  sparkCount = 700
) {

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

  const count = spiralCount + sparkCount;

  const positions =
    new Float32Array(count * 3);

  const trails =
    new Float32Array(count);

  const seeds =
    new Float32Array(count * 3);

  const types =
    new Float32Array(count);

  // ========================================
  // GENERATE EFFECT ATTRIBUTES
  // ========================================

  for (let i = 0; i < count; i++) {

    if (i < spiralCount * 0.4) {

      // Main spiral trail.
      types[i] = 0;

      trails[i] =
        i / (spiralCount * 0.4);

    } else if (i < spiralCount) {

      // Scattered spiral sparks.
      types[i] = 1;

      trails[i] = Math.random();

    } else {

      // Ambient floating particles.
      types[i] = 2;

      trails[i] = Math.random();
    }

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

  // ========================================
  // EFFECT MATERIAL
  // ========================================

  const material = new THREE.ShaderMaterial({

    uniforms: {

      uTime: { value: 0 },

      uPixelRatio: { value: 1 },

      uDuration: { value: 6.0 },

      uTurns: { value: 1.5 },

      uTailLength: { value: 0.78 },

      uBrightness: { value: 2.7 },

      uSize: { value: 2.7 },

      uRadius: { value: radius },

      uBottom: {
        value: bounds.min.y - 0.05
      },

      uTop: {
        value: bounds.max.y + 0.12
      },

      uCenter: {
        value: new THREE.Vector2(
          center.x,
          center.z
        )
      },

      uShowSpiral: { value: 1 },

      uShowSparks: { value: 1 },

      uForm: { value: 0 },
    },

    // ======================================
    // VERTEX SHADER
    // ======================================

    vertexShader: `

      attribute float aTrail;
      attribute vec3 aSeed;
      attribute float aType;

      uniform float uTime;
      uniform float uPixelRatio;

      uniform float uDuration;
      uniform float uTurns;
      uniform float uTailLength;

      uniform float uBrightness;
      uniform float uSize;
      uniform float uRadius;

      uniform float uBottom;
      uniform float uTop;

      uniform vec2 uCenter;

      uniform float uShowSpiral;
      uniform float uShowSparks;
      uniform float uForm;

      varying float vAlpha;
      varying vec3 vColor;

      const float PI = 3.14159265;

      void main() {

        vec3 pos = vec3(0.0);

        float pointSize = 1.0;

        float cycle =
          fract(uTime / uDuration);

        float head =
          cycle *
          (1.12 + uTailLength) -
          0.06;

        // ==================================
        // GREEN ENERGY SPIRAL
        // ==================================

        if (aType < 1.5) {

          float progress =
            head - aTrail * uTailLength;

          float h =
            clamp(progress, 0.0, 1.0);

          float angle =
            h * PI * 2.0 * uTurns +
            uTime * 0.65;

          float radius =
            uRadius * (

              0.25 +

              0.15 * smoothstep(
                0.15,
                0.65,
                h
              ) +

              0.70 * smoothstep(
                0.65,
                0.95,
                h
              )
            );

          radius += sin(
            angle * 2.0 + uTime
          ) * 0.018;

          float y = mix(
            uBottom,
            uTop,
            h
          );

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

          pos = vec3(
            uCenter.x + cos(angle) * radius,
            y,
            uCenter.y + sin(angle) * radius
          );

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

          float tailFade = pow(
            max(0.0, 1.0 - aTrail),
            1.5
          );

          float twinkle =
            0.75 + 0.25 * sin(
              uTime * 4.0 +
              aSeed.x * 60.0
            );

          vAlpha =
            entrance *
            exitFade *
            tailFade *
            twinkle *
            mix(1.0, 0.55, aType) *
            uShowSpiral;

          vec3 green = vec3(
            0.015,
            1.0,
            0.10
          );

          vec3 mint = vec3(
            0.28,
            1.0,
            0.48
          );

          vColor = mix(
            green,
            mint,
            pow(1.0 - aTrail, 4.0)
          ) * uBrightness;

          pointSize = mix(
            1.2,
            0.55,
            aType
          );
        }

        // ==================================
        // FLOATING MAGICAL PARTICLES
        // ==================================

        else {

          float life = fract(
            aTrail +
            uTime * (0.075 + aSeed.x * 0.075)
          );

          float angle =
            aSeed.y * PI * 2.0 +
            uTime * (0.12 + aSeed.z * 0.2);

          float radius =
            uRadius *
            (0.35 + aSeed.x * 1.0) +
            life * 0.35;

          bool isGreen = aSeed.z > 0.55;

          float y;

          if (isGreen) {

            y = mix(
              uBottom,
              uTop,
              life
            );

            radius *= 0.75;

          } else {

            y =
              uTop - 0.65 +
              life * 0.9;
          }

          // Burst near flower when the
          // spiral reaches its highest point.
          float burst =
            smoothstep(0.88, 1.0, head) *
            (1.0 - smoothstep(
              1.0,
              1.30,
              head
            )) *
            uShowSpiral;

          if (!isGreen) {
            radius += burst * life * 0.25;
          }

          pos = vec3(
            uCenter.x +
              cos(angle) * radius,

            y +
              sin(uTime + aSeed.y * 30.0)
              * 0.08,

            uCenter.y +
              sin(angle) * radius
          );

          float fade =
            sin(life * PI);

          float twinkle =
            0.65 + 0.35 *
            sin(uTime * 3.0 + aSeed.x * 80.0);

          vAlpha =
            fade *
            twinkle *
            (0.12 + aSeed.x * 0.25) *
            (1.0 + burst * 0.8) *
            uShowSparks;

          vColor = isGreen

            ? vec3(0.04, 1.0, 0.20)

            : vec3(1.0, 0.025, 0.10);

          vColor *= 1.7;

          pointSize =
            0.35 + aSeed.x * 0.4;
        }

        // Hide effects until the rose
        // has mostly finished forming.
        vAlpha *= smoothstep(
          0.55,
          0.95,
          uForm
        );

        vec4 mv =
          modelViewMatrix * vec4(pos, 1.0);

        gl_Position =
          projectionMatrix * mv;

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

    // ======================================
    // FRAGMENT SHADER
    // ======================================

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

        float core =
          exp(-d * d * 5.0);

        float halo =
          exp(-d * d * 2.0);

        float intensity =
          core * 0.85 + halo * 0.25;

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

  const effects = new THREE.Points(
    geometry,
    material
  );

  effects.name = 'MagicalEffects';

  effects.frustumCulled = false;

  effects.renderOrder = 2;

  return effects;
}
