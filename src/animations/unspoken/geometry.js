// Area-weighted sampling of tessellated 3D surfaces. Geometry and normals are retained.
// Runs only on the client; Canvas is used solely for rasterizing text targets.
export function createTargets(hand) {
  const N = 70000,
    TAU = 2 * Math.PI,
    PI = Math.PI;
  let seed = 93821;
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = (x) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
  const norm = (a) => {
    const l = Math.hypot(...a) || 1;
    return a.map((v) => v / l);
  };
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const color = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const RED = [1, 0.032, 0.105],
    PINK = [1, 0.25, 0.42],
    GOLD = [1, 0.55, 0.21],
    BLUE = [0.1, 0.42, 1],
    MINT = [0.1, 0.85, 0.46],
    WHITE = [1, 0.78, 0.65],
    VIOLET = [0.52, 0.21, 1];
  function target(fn) {
    let p = new Float32Array(N * 3),
      n = new Float32Array(N * 3),
      c = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      let a = fn((i % 2) * (N / 2) + Math.floor(i / 2));
      p.set(a[0], 3 * i);
      n.set(a[1], 3 * i);
      c.set(a[2], 3 * i);
    }
    return { p, n, c };
  }
  // Tessellate real 3D surfaces, then sample triangles in proportion to area.
  function sampler() {
    let tris = [],
      sum = 0;
    function surf(fn, tint, rows = 35, cols = 24) {
      let vs = [],
        cs = [];
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          vs.push(fn(i / rows, (2 * j) / cols - 1));
          cs.push(tint(i / rows, (2 * j) / cols - 1));
        }
      function tri(a, b, c) {
        let ab = sub(vs[b], vs[a]),
          ac = sub(vs[c], vs[a]),
          nn = cross(ab, ac),
          area = Math.hypot(...nn) / 2;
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
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < cols; j++) {
          let a = i * (cols + 1) + j,
            b = a + cols + 1;
          tri(a, b, a + 1);
          tri(a + 1, b, b + 1);
        }
    }
    return {
      surf,
      point() {
        let t = rnd() * sum,
          l = 0,
          h = tris.length - 1;
        while (l < h) {
          let m = (l + h) >> 1;
          if (tris[m].sum < t) l = m + 1;
          else h = m;
        }
        let q = tris[l],
          u = rnd(),
          v = rnd();
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        let w = 1 - u - v;
        return [
          q.a.map((a, i) => a * w + q.b[i] * u + q.c[i] * v),
          q.n,
          q.ca.map((a, i) => a * w + q.cb[i] * u + q.cc[i] * v),
        ];
      },
    };
  }
  function roseTarget() {
    let s = sampler();
    let layers = [
      [8, 0.79, 0.55, 0.64],
      [7, 0.63, 0.72, 0.69],
      [6, 0.46, 0.86, 0.76],
      [5, 0.31, 0.94, 0.92],
      [3, 0.16, 0.98, 1.34],
    ];
    const off = 0.67,
      sc = 1.04;
    for (let i = 0; i < layers.length; i++) {
      let [count, rad, ht, span] = layers[i];
      for (let j = 0; j < count; j++) {
        let a = (TAU * j) / count + i * 2.399,
          variation = Math.sin(j * 2.17 + i) * 0.05,
          radius = rad * (1 + variation),
          height = ht * (1 - variation);
        s.surf(
          (u, v) => {
            let width = Math.pow(Math.sin(PI * (0.04 + 0.77 * u)), 0.82),
              an = a + v * span * width + 0.15 * u * u,
              lip = u ** 7,
              r =
                0.028 +
                radius * u ** 1.45 * (1 - 0.2 * v * v) +
                0.07 * lip * (1 - v * v),
              y =
                -0.018 +
                height * Math.sin((u * PI) / 2) -
                radius * 0.28 * lip -
                0.14 * v * v * u * u +
                0.027 * lip * Math.sin(8 * v + j + i);
            return [
              sc * r * Math.cos(an),
              sc * (y + off),
              sc * r * Math.sin(an),
            ];
          },
          (u, v) =>
            color(
              color([0.48, 0.008, 0.045], RED, u ** 0.7),
              PINK,
              u ** 8 * 0.55 * (1 - v * v),
            ),
        );
      }
    }
    let stem = (t) => [
      0.09 * Math.sin(t * 5) * t,
      -2.35 * t + off,
      0.055 * Math.sin(t * 4) * t,
    ];
    s.surf(
      (u, v) => {
        let p = stem(u);
        return [
          sc * (p[0] + 0.042 * Math.cos(PI * v)),
          sc * p[1],
          sc * (p[2] + 0.042 * Math.sin(PI * v)),
        ];
      },
      () => [0.06, 0.52, 0.1],
      70,
      16,
    );
    for (let [t, a, len] of [
      [0.39, 0.5, 0.73],
      [0.65, 3.6, 0.85],
      [0.77, 1.6, 0.46],
    ]) {
      let p = stem(t),
        dx = Math.cos(a),
        dz = Math.sin(a);
      s.surf(
        (u, v) => {
          let width =
            0.2 * Math.sin(PI * u) ** 0.85 * (1 + 0.05 * Math.cos(32 * PI * u));
          return [
            sc * (p[0] + dx * (0.17 + len * u) - dz * v * width),
            sc *
              (p[1] +
                0.065 +
                0.42 * u +
                0.09 * Math.sin(PI * u) * (1 - v * v) -
                0.12 * v * v * Math.sin(PI * u)),
            sc * (p[2] + dz * (0.17 + len * u) + dx * v * width),
          ];
        },
        (u, v) =>
          color(
            [0.018, 0.23, 0.07],
            [0.18, 0.9, 0.22],
            0.25 + 0.38 * (1 - Math.abs(v)) + 0.15 * u,
          ),
        28,
        16,
      );
    }
    for (let i = 0; i < 5; i++) {
      let a = (i * TAU) / 5;
      s.surf(
        (u, v) => {
          let r = 0.045 + 0.4 * u,
            an = a + v * 0.46 * Math.sin(PI * u);
          return [
            r * Math.cos(an),
            -0.12 + 0.3 * u - 0.045 * Math.sin(PI * u) + off,
            r * Math.sin(an),
          ];
        },
        (u) => color([0.04, 0.28, 0.08], MINT, u * 0.55),
        20,
        12,
      );
    }
    return target(() => s.point());
  }
  function heartSampler() {
    let s = sampler();
    s.surf(
      (u, v) => {
        let a = TAU * u,
          b = (PI * (v + 1)) / 2,
          rr = Math.sin(b),
          x = (16 * Math.sin(a) ** 3) / 17,
          y =
            (13 * Math.cos(a) -
              5 * Math.cos(2 * a) -
              2 * Math.cos(3 * a) -
              Math.cos(4 * a) +
              2) /
            17;
        return [x * rr, y * rr, 0.38 * Math.cos(b)];
      },
      () => RED,
      100,
      40,
    );
    return s;
  }
  const hs = heartSampler();
  function heartTarget(two = false, broken = false) {
    return target((i) => {
      let [p, n] = hs.point(),
        side = i < N / 2 ? -1 : 1,
        scale = two ? 0.78 : 1.28,
        x = p[0] * scale,
        y = p[1] * scale,
        z = p[2] * scale;
      if (two) {
        x += side * 1.0;
        y += side === 1 ? 0.1 : -0.06;
      } else if (broken) {
        let s = x < 0 ? -1 : 1;
        x += s * (0.14 + 0.045 * Math.sin(y * 21));
        y += s * 0.06;
        if (rnd() < 0.07) {
          x += (rnd() - 0.5) * 0.9;
          y += (rnd() - 0.5) * 0.95;
          z += (rnd() - 0.5) * 0.85;
        }
      }
      return [
        [x, y, z],
        n,
        two ? (side < 0 ? PINK : BLUE) : color(RED, GOLD, rnd() * 0.35),
      ];
    });
  }
  function butterflyTarget() {
    let s = sampler();
    for (let side of [-1, 1])
      for (let wing of [0, 1]) {
        s.surf(
          (u, v) => {
            let t = (v + 1) / 2,
              a = wing === 0 ? mix(0.18, 1.57, t) : mix(-1.42, 0.2, t),
              r =
                (wing === 0 ? 1.62 : 1.18) *
                Math.sin(PI * t) ** 0.48 *
                (0.9 + 0.1 * Math.cos(t * 12));
            let x = side * (0.08 + Math.cos(a) * r * u),
              y = Math.sin(a) * r * u + (wing === 0 ? 0.06 : -0.06),
              z =
                0.18 * Math.sin(u * PI) * Math.sin(t * PI) +
                0.14 * u * u * Math.cos(a);
            return [x, y, z];
          },
          (u, v) => {
            let vein = Math.abs(Math.sin(v * 24 + u * 6)) > 0.91;
            return color(
              wing === 0 ? VIOLET : RED,
              vein ? GOLD : PINK,
              vein ? 0.85 : Math.pow(u, 3),
            );
          },
          55,
          46,
        );
      }
    s.surf(
      (u, v) => [
        0.045 * Math.cos(PI * v) * Math.sin(PI * u),
        -1 + 1.85 * u,
        0.05 * Math.sin(PI * v),
      ],
      () => GOLD,
      40,
      15,
    );
    return target(() => s.point());
  }
  function textTarget(lines) {
    let cv = document.createElement("canvas");
    cv.width = 1600;
    cv.height = 600;
    let cx = cv.getContext("2d");
    if (!cx) throw new Error("Text rasterization unavailable");
    cx.fillStyle = "white";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.font = "italic 160px Georgia";
    cx.fillText(lines[0], 800, 270, 1450);
    if (lines[1]) {
      cx.font = "42px Georgia";
      cx.fillText(lines[1], 800, 410, 1450);
    }
    let data = cx.getImageData(0, 0, 1600, 600).data,
      pts = [];
    for (let y = 0; y < 600; y += 2)
      for (let x = 0; x < 1600; x += 2)
        if (data[(y * 1600 + x) * 4 + 3] > 120)
          pts.push([(x - 800) / 335, (300 - y) / 335]);
    return target(() => {
      let p = pts[(rnd() * pts.length) | 0];
      return [
        [
          p[0] + (rnd() - 0.5) * 0.006,
          p[1] + (rnd() - 0.5) * 0.006,
          (rnd() - 0.5) * 0.055,
        ],
        [0, 0, 1],
        color(PINK, WHITE, 0.5 + rnd() * 0.5),
      ];
    });
  }
  const dust = target(() => {
    let a = rnd() * TAU,
      r = 0.35 + 2.8 * rnd(),
      y = (rnd() - 0.5) * 3.6;
    return [
      [Math.cos(a) * r, y, Math.sin(a) * r],
      [0, 0, 1],
      color(VIOLET, GOLD, rnd()),
    ];
  });
  function handsTarget(gap, scatter = 0) {
    return target((i) => {
      if (!hand) throw new Error("Hand surface missing");
      let side = i < N / 2 ? -1 : 1,
        k = ((i < N / 2 ? i : i - N / 2) % (hand.length / 6)) * 6;
      let x = hand[k] / 10000,
        y = hand[k + 1] / 10000,
        z = hand[k + 2] / 10000;
      let nx = hand[k + 3] / 10000,
        ny = hand[k + 4] / 10000,
        nz = hand[k + 5] / 10000;
      let a = side < 0 ? 0.1 : -0.11,
        c = Math.cos(a),
        s = Math.sin(a);
      let px = (x - 2.055) * c - y * s,
        py = (x - 2.055) * s + y * c;
      let d = scatter * (rnd() < 0.45 ? 1 : 0.05);
      let wrist = smooth((x + 0.66) / 0.55);
      let hue =
        side < 0
          ? color(RED, GOLD, 0.3 + rnd() * 0.55)
          : color(BLUE, VIOLET, rnd() * 0.42);
      return [
        [
          -side * px + side * gap + (rnd() - 0.5) * d,
          py - 0.26 + (side === 1 ? 0.02 : 0) + (rnd() - 0.5) * d,
          z + (rnd() - 0.5) * d,
        ],
        norm([-side * (nx * c - ny * s), nx * s + ny * c, nz]),
        hue.map((v) => v * (0.12 + 0.88 * wrist)),
      ];
    });
  }
  const factories = {
    rose: roseTarget,
    hearts: () => heartTarget(true),
    broken: () => heartTarget(false, true),
    butterfly: butterflyTarget,
    love: () => textTarget(["I love you", "Even if you do not love me back."]),
    handsFar: () => handsTarget(0.36),
    handsNear: () => handsTarget(0.065),
    handsAway: () => handsTarget(0.62, 1.0),
    heart: () => heartTarget(),
    almost: () =>
      textTarget(["Almost yours", "Almost together. Almost everything."]),
  };
  const cache = { dust };
  return {
    get(key) {
      if (!cache[key]) {
        if (!factories[key]) throw new Error("Unknown target: " + key);
        seed = 93821 + Object.keys(factories).indexOf(key) * 7919;
        cache[key] = factories[key]();
      }
      return cache[key];
    },
  };
}
