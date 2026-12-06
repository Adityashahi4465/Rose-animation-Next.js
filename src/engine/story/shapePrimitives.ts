import { MAX_PARTICLES, type ParticleTarget } from './types';

export type Vec3 = [number, number, number];
export type SamplePoint = [position: Vec3, normal: Vec3, color: Vec3];

export const PALETTE = {
  RED: [1, 0.032, 0.105] as Vec3,
  PINK: [1, 0.25, 0.42] as Vec3,
  GOLD: [1, 0.55, 0.21] as Vec3,
  BLUE: [0.1, 0.42, 1] as Vec3,
  MINT: [0.1, 0.85, 0.46] as Vec3,
  WHITE: [1, 0.78, 0.65] as Vec3,
  VIOLET: [0.52, 0.21, 1] as Vec3,
};

export function createShapePrimitives(initialSeed = 93821) {
  const N = MAX_PARTICLES;
  const TAU = 2 * Math.PI;
  const PI = Math.PI;

  let seed = initialSeed;

  function setSeed(nextSeed: number) {
    seed = nextSeed;
  }

  function rnd(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x: number) => {
    const v = clamp(x);
    return v * v * (3 - 2 * v);
  };
  const norm = (a: Vec3): Vec3 => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const sub = (a: Vec3, b: Vec3): Vec3 => [
    a[0] - b[0],
    a[1] - b[1],
    a[2] - b[2],
  ];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const color = (a: Vec3, b: Vec3, t: number): Vec3 => [
    mix(a[0], b[0], t),
    mix(a[1], b[1], t),
    mix(a[2], b[2], t),
  ];

  function target(fn: (index: number) => SamplePoint): ParticleTarget {
    const p = new Float32Array(N * 3);
    const n = new Float32Array(N * 3);
    const c = new Float32Array(N * 3);

    for (let i = 0; i < N; i++) {
      const sample = fn((i % 2) * (N / 2) + Math.floor(i / 2));
      p.set(sample[0], 3 * i);
      n.set(sample[1], 3 * i);
      c.set(sample[2], 3 * i);
    }

    return { p, n, c };
  }

  function sampler() {
    const tris: {
      a: Vec3;
      b: Vec3;
      c: Vec3;
      ca: Vec3;
      cb: Vec3;
      cc: Vec3;
      n: Vec3;
      sum: number;
    }[] = [];
    let sum = 0;

    function surf(
      fn: (u: number, v: number) => Vec3,
      tint: (u: number, v: number) => Vec3,
      rows = 35,
      cols = 24
    ) {
      const vs: Vec3[] = [];
      const cs: Vec3[] = [];
      for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= cols; j++) {
          const u = i / rows;
          const v = (2 * j) / cols - 1;
          vs.push(fn(u, v));
          cs.push(tint(u, v));
        }
      }

      function tri(a: number, b: number, c: number) {
        const ab = sub(vs[b], vs[a]);
        const ac = sub(vs[c], vs[a]);
        const nn = cross(ab, ac);
        const area = Math.hypot(nn[0], nn[1], nn[2]) / 2;
        if (area > 1e-9) {
          sum += area;
          tris.push({
            a: vs[a],
            b: vs[b],
            c: vs[c],
            ca: cs[a],
            cb: cs[b],
            cc: cs[c],
            n: norm(nn),
            sum,
          });
        }
      }

      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const a = i * (cols + 1) + j;
          const b = a + cols + 1;
          tri(a, b, a + 1);
          tri(a + 1, b, b + 1);
        }
      }
    }

    return {
      surf,
      point(): SamplePoint {
        const t = rnd() * sum;
        let l = 0;
        let h = tris.length - 1;
        while (l < h) {
          const m = (l + h) >> 1;
          if (tris[m].sum < t) l = m + 1;
          else h = m;
        }
        const q = tris[l];
        let u = rnd();
        let v = rnd();
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const w = 1 - u - v;
        return [
          [
            q.a[0] * w + q.b[0] * u + q.c[0] * v,
            q.a[1] * w + q.b[1] * u + q.c[1] * v,
            q.a[2] * w + q.b[2] * u + q.c[2] * v,
          ],
          q.n,
          [
            q.ca[0] * w + q.cb[0] * u + q.cc[0] * v,
            q.ca[1] * w + q.cb[1] * u + q.cc[1] * v,
            q.ca[2] * w + q.cb[2] * u + q.cc[2] * v,
          ],
        ];
      },
    };
  }

  function createHeartSampler() {
    const s = sampler();
    s.surf(
      (u, v) => {
        const a = TAU * u;
        const b = (PI * (v + 1)) / 2;
        const rr = Math.sin(b);
        const x = (16 * Math.sin(a) ** 3) / 17;
        const y =
          (13 * Math.cos(a) -
            5 * Math.cos(2 * a) -
            2 * Math.cos(3 * a) -
            Math.cos(4 * a) +
            2) /
          17;
        return [x * rr, y * rr, 0.38 * Math.cos(b)];
      },
      () => PALETTE.RED,
      100,
      40
    );
    return s;
  }

  function textTarget(lines: [string, string?]): ParticleTarget {
    const cv = document.createElement('canvas');
    cv.width = 1600;
    cv.height = 600;
    const cx = cv.getContext('2d');
    if (!cx) throw new Error('Text rasterization unavailable');

    cx.fillStyle = 'white';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.font = 'italic 160px Georgia';
    cx.fillText(lines[0], 800, 270, 1450);

    if (lines[1]) {
      cx.font = '42px Georgia';
      cx.fillText(lines[1], 800, 410, 1450);
    }

    const data = cx.getImageData(0, 0, 1600, 600).data;
    const pts: [number, number][] = [];
    for (let y = 0; y < 600; y += 2) {
      for (let x = 0; x < 1600; x += 2) {
        if (data[(y * 1600 + x) * 4 + 3] > 120) {
          pts.push([(x - 800) / 335, (300 - y) / 335]);
        }
      }
    }

    return target(() => {
      const p = pts[(rnd() * pts.length) | 0];
      return [
        [
          p[0] + (rnd() - 0.5) * 0.006,
          p[1] + (rnd() - 0.5) * 0.006,
          (rnd() - 0.5) * 0.055,
        ],
        [0, 0, 1],
        color(PALETTE.PINK, PALETTE.WHITE, 0.5 + rnd() * 0.5),
      ];
    });
  }

  function dustTarget(): ParticleTarget {
    return target(() => {
      const a = rnd() * TAU;
      const r = 0.35 + 2.8 * rnd();
      const y = (rnd() - 0.5) * 3.6;
      return [
        [Math.cos(a) * r, y, Math.sin(a) * r],
        [0, 0, 1],
        color(PALETTE.VIOLET, PALETTE.GOLD, rnd()),
      ];
    });
  }

  return {
    N,
    TAU,
    PI,
    setSeed,
    rnd,
    mix,
    clamp,
    smooth,
    norm,
    color,
    target,
    sampler,
    createHeartSampler,
    textTarget,
    dustTarget,
  };
}

export type ShapePrimitives = ReturnType<typeof createShapePrimitives>;
