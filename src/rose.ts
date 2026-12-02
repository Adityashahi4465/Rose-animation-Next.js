
import * as THREE from 'three';

// ========================================
// PARAMETRIC SURFACE GENERATOR
// ========================================

function surface(
  fn: (u: number, v: number) => THREE.Vector3,
  tint: (u: number, v: number) => THREE.Color,
  rows = 30,
  cols = 24
): THREE.BufferGeometry {

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {

      const u = i / rows;
      const v = 2 * j / cols - 1;

      const p = fn(u, v);
      const c = tint(u, v);

      positions.push(p.x, p.y, p.z);
      colors.push(c.r, c.g, c.b);

      if (i < rows && j < cols) {

        const a = i * (cols + 1) + j;
        const b = a + cols + 1;

        indices.push(
          a, b, a + 1,
          a + 1, b, b + 1
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();

  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      positions,
      3
    )
  );

  geometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      colors,
      3
    )
  );

  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

// ========================================
// MATERIALS
// ========================================

const petalMaterial =
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.73,
  });

const greenMaterial =
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.8,
  });

const stemMaterial =
  new THREE.MeshStandardMaterial({
    color: 0x397c35,
    roughness: 0.8,
  });

// ========================================
// INDIVIDUAL PETAL
// ========================================

function petal(
  angle: number,
  radius: number,
  height: number,
  span: number,
  phase: number
) {

  const geometry = surface(

    (u, v) => {

      const width = Math.pow(
        Math.sin(
          Math.PI * (0.04 + 0.77 * u)
        ),
        0.82
      );

      const a =
        angle +
        v * span * width +
        0.15 * u * u;

      const lip = Math.pow(u, 7);

      const r =
        0.028 +
        radius *
        Math.pow(u, 1.45) *
        (1 - 0.20 * v * v) +
        0.07 * lip * (1 - v * v);

      const y =
        -0.018 +
        height * Math.sin(u * Math.PI / 2) -
        radius * 0.28 * lip -
        0.14 * v * v * u * u +
        0.027 * lip * Math.sin(8 * v + phase);

      return new THREE.Vector3(
        r * Math.cos(a),
        y,
        r * Math.sin(a)
      );
    },

    (u, v) => {

      const color = new THREE.Color(0x650419)
        .lerp(
          new THREE.Color(0xe12b4c),
          Math.pow(u, 0.7) * 0.9
        );

      return color.lerp(
        new THREE.Color(0xf65a69),
        Math.pow(u, 8) *
        0.38 *
        (1 - v * v)
      );
    }
  );

  return new THREE.Mesh(
    geometry,
    petalMaterial
  );
}

// ========================================
// CURVED STEM
// ========================================

function stemPoint(t: number) {

  return new THREE.Vector3(
    0.09 * Math.sin(t * 5) * t,
    -2.35 * t,
    0.055 * Math.sin(t * 4) * t
  );
}

function tube(
  points: THREE.Vector3[],
  radius: number
) {

  const curve =
    new THREE.CatmullRomCurve3(points);

  const geometry = new THREE.TubeGeometry(
    curve,
    32,
    radius,
    8,
    false
  );

  return new THREE.Mesh(
    geometry,
    stemMaterial
  );
}

// ========================================
// LEAF GEOMETRY
// ========================================

function leaf(
  t: number,
  angle: number,
  length: number
) {

  const start = stemPoint(t);

  const direction = new THREE.Vector3(
    Math.cos(angle),
    0,
    Math.sin(angle)
  );

  const side = new THREE.Vector3(
    -direction.z,
    0,
    direction.x
  );

  const branchEnd = start.clone()
    .addScaledVector(direction, 0.17)
    .add(new THREE.Vector3(0, 0.065, 0));

  const branch = tube(
    [
      start,
      start.clone().lerp(branchEnd, 0.5),
      branchEnd,
    ],
    0.014
  );

  const geometry = surface(

    (u, v) => {

      const width =
        0.20 *
        Math.pow(Math.sin(Math.PI * u), 0.85) *
        (1 + 0.05 * Math.cos(32 * Math.PI * u));

      return branchEnd.clone()
        .addScaledVector(
          direction,
          length * u
        )
        .addScaledVector(
          side,
          v * width
        )
        .add(
          new THREE.Vector3(
            0,
            0.42 * u +
            0.09 *
            Math.sin(Math.PI * u) *
            (1 - v * v) -
            0.12 *
            v * v *
            Math.sin(Math.PI * u),
            0
          )
        );
    },

    (u, v) => {

      return new THREE.Color(0x163d1e)
        .lerp(
          new THREE.Color(0x60a843),
          0.25 +
          0.38 * (1 - Math.abs(v)) +
          0.15 * u
        );
    },

    24,
    16
  );

  const group = new THREE.Group();

  group.add(
    branch,
    new THREE.Mesh(
      geometry,
      greenMaterial
    )
  );

  return group;
}

// ========================================
// COMPLETE ROSE
// ========================================

export function createRose() {

  const rose = new THREE.Group();

  const layers = [
    {
      count: 8,
      radius: 0.79,
      height: 0.55,
      span: 0.64,
    },
    {
      count: 7,
      radius: 0.63,
      height: 0.72,
      span: 0.69,
    },
    {
      count: 6,
      radius: 0.46,
      height: 0.86,
      span: 0.76,
    },
    {
      count: 5,
      radius: 0.31,
      height: 0.94,
      span: 0.92,
    },
    {
      count: 3,
      radius: 0.16,
      height: 0.98,
      span: 1.34,
    },
  ];

  layers.forEach((layer, i) => {

    for (let j = 0; j < layer.count; j++) {

      const angle =
        2 * Math.PI * j / layer.count +
        i * 2.399;

      const variation =
        Math.sin(j * 2.17 + i) * 0.05;

      rose.add(
        petal(
          angle,
          layer.radius * (1 + variation),
          layer.height * (1 - variation),
          layer.span,
          j + i
        )
      );
    }
  });

  // Calyx connects petals to the stem.
  const calyx = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.16,
      24,
      16
    ),
    stemMaterial
  );

  calyx.scale.set(1, 0.70, 1);

  calyx.position.y = -0.045;

  rose.add(calyx);

  // Five green sepals.
  for (let i = 0; i < 5; i++) {

    const angle =
      i * 2 * Math.PI / 5;

    const geometry = surface(

      (u, v) => {

        const r = 0.045 + 0.40 * u;

        const a =
          angle +
          v * 0.46 * Math.sin(Math.PI * u);

        return new THREE.Vector3(
          r * Math.cos(a),
          -0.12 +
          0.30 * u -
          0.045 * Math.sin(Math.PI * u),
          r * Math.sin(a)
        );
      },

      (u) => new THREE.Color(0x245520)
        .lerp(
          new THREE.Color(0x598f3e),
          u
        ),

      20,
      12
    );

    rose.add(
      new THREE.Mesh(
        geometry,
        greenMaterial
      )
    );
  }

  const points = Array.from(
    { length: 20 },
    (_, i) => stemPoint(i / 19)
  );

  rose.add(
    tube(points, 0.042)
  );

  rose.add(
    leaf(0.39, 0.5, 0.73),
    leaf(0.65, 3.6, 0.85),
    leaf(0.77, 1.6, 0.46)
  );

  return rose;
}
