export const particleFragment = `
precision highp float;
varying vec3 vColor;
varying float vAlpha, vGlow;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float alpha = (1.0 - smoothstep(0.68, 1.0, r)) * vAlpha;
  if (alpha < 0.08) discard;
  gl_FragColor = vec4(vColor * (0.93 + (0.34 + 2.4*vGlow) * exp(-13.0*r*r)), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

