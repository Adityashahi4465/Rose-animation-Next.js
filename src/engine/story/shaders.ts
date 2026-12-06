const VERTEX_BODY = `
  float s = seed;
  float f = smoothstep(0.0, 1.0, clamp(morph * 1.23 - s * 0.23, 0.0, 1.0));
  vec3 p = mix(positionA, positionB, f);
  vec3 n = normalize(mix(normalA, normalB, f) + vec3(0.0001));
  vec3 c = mix(colorA, colorB, f);

  float burst = sin(f * 3.14159265);
  float a = 6.2831853 * s + time * 0.6;
  p += vec3(cos(a), sin(a * 1.7), sin(a)) * burst * (0.12 + 0.52 * s);
  p += n * sin(time * 1.8 + s * 100.0) * 0.005;

  // Butterfly wing flap
  if (kind > 2.5 && kind < 3.5) {
    p.z += abs(p.x) * sin(time * 3.0) * 0.20 * f;
  }

  // Heartbeat pulse
  if (kind > 3.5 && kind < 4.5) {
    p *= 1.0 + 0.018 * sin(time * 4.5) * f;
  }

  // Ambient / spiral / hand glow effects
  if (effect > 0.5) {
    float life = fract(positionA.x + time * (0.08 + 0.09 * positionA.z));
    float angle = positionA.y * 6.2831853 + time * 0.29;
    float r = 0.5 + positionA.z * 1.65 + life * 0.4;
    float alpha = sin(life * 3.14159265);
    p = vec3(cos(angle) * r, (life - 0.5) * 3.45, sin(angle) * r);
    c = mix(vec3(0.13, 0.17, 0.4), vec3(1.0, 0.35, 0.18), positionA.z) * alpha * 0.46;

    // Rose green energy spiral
    if (kind < 0.5 && seed < 0.61) {
      float tail = positionA.x * 0.78;
      float head = fract(time / 7.2) * 1.95 - 0.05;
      float h = head - tail;
      float v = clamp(h, 0.0, 1.0);
      angle = v * 6.2831853 * 2.35 + time * 0.55;
      r = 0.16 + 0.10 * v + 0.85 * smoothstep(0.48, 0.98, v);
      r += (positionA.z - 0.5) * 0.11;
      p = vec3(cos(angle) * r, -1.8 + 3.48 * v, sin(angle) * r);
      c =
        mix(vec3(0.015, 0.72, 0.16), vec3(0.48, 1.0, 0.59), 1.0 - positionA.x) *
        smoothstep(0.0, 0.045, h) *
        (1.0 - smoothstep(0.95, 1.0, h)) *
        (1.0 - positionA.x) *
        1.4 *
        smoothstep(0.65, 0.95, morph);
    }

    // Hand reaching spark orb
    if (kind > 5.5 && kind < 6.5 && seed < 0.11) {
      float a2 = positionA.y * 6.2831853 + time * 1.2;
      float b2 = acos(2.0 * positionA.z - 1.0);
      float r2 = 0.025 + 0.20 * pow(positionA.x, 2.0);
      p = vec3(
        cos(a2) * sin(b2) * r2,
        0.09 + cos(b2) * r2,
        sin(a2) * sin(b2) * r2
      );
      c =
        vec3(1.0, 0.64, 0.30) *
        (0.45 + 0.75 * sin(positionA.x * 3.14159265)) *
        smoothstep(0.52, 1.0, morph);
    }
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;

  vec2 delta = clip.xy / clip.w - pointer;
  delta.x *= aspect;
  float push = (1.0 - smoothstep(0.0, 0.22, length(delta))) * pointerStrength * 0.09;
  clip.xy += normalize(delta + vec2(0.0001)) * push * clip.w / vec2(aspect, 1.0);
  gl_Position = clip;

  vec3 vn = normalize(mat3(modelViewMatrix) * n);
  float dif = abs(dot(vn, normalize(vec3(0.45, 0.68, 0.8))));
  float rim = pow(1.0 - abs(dot(vn, normalize(-mv.xyz))), 2.0);
  float shade = 0.26 + 0.81 * dif + 0.37 * rim;
  float tw = 0.79 + 0.21 * sin(time * 2.1 + s * 83.0);

  vColor = c * (effect > 0.5 ? 1.0 : shade * tw * (0.72 + s * 0.55));
  vSeed = s;
  vEffect = effect;

  gl_PointSize = clamp(
    (effect > 0.5 ? (1.0 + 2.4 * pow(s, 9.0)) : (0.75 + 1.05 * s + 1.4 * pow(s, 30.0))) *
      pixelRatio *
      6.6 /
      max(0.5, -mv.z) *
      sizeScale,
    1.0,
    11.0
  );
`;

const FRAGMENT_BODY = `
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q) * 2.0;
  if (d > 1.0) discard;

  float core = exp(-d * d * 3.8);
  float edge = 1.0 - smoothstep(0.67, 1.0, d);
  float boost = vEffect > 0.5 ? 1.45 : 1.18;
  vec3 c = vColor * (0.34 + 0.66 * core) * boost;

  if (vEffect < 0.5 && vSeed > 0.992) {
    c = mix(c, vec3(1.0, 0.92, 0.82), 0.48);
  }

  gl_FragColor = vec4(c, edge * (vEffect > 0.5 ? 0.68 : 1.0));
`;

export const vertexShader = `
  attribute vec3 positionA;
  attribute vec3 positionB;
  attribute vec3 normalA;
  attribute vec3 normalB;
  attribute vec3 colorA;
  attribute vec3 colorB;
  attribute float seed;

  uniform float morph;
  uniform float time;
  uniform float pixelRatio;
  uniform float kind;
  uniform float effect;
  uniform float sizeScale;
  uniform float aspect;
  uniform float pointerStrength;
  uniform vec2 pointer;

  varying vec3 vColor;
  varying float vSeed;
  varying float vEffect;

  void main() {
    ${VERTEX_BODY}
  }
`;

export const fragmentShader = `
  varying vec3 vColor;
  varying float vSeed;
  varying float vEffect;

  void main() {
    ${FRAGMENT_BODY}
  }
`;
