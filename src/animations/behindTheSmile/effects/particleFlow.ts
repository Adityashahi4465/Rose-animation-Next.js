/** Curl of a differentiable vector potential: divergence-free without six
 * additional noise evaluations per particle. Octaves decorrelate the currents. */
export const particleFlowGLSL = `
vec3 curlField(vec3 p) {
  return vec3(
    -cos(p.x + cos(p.y)) * sin(p.y) - cos(p.z + cos(p.x)),
    -cos(p.y + cos(p.z)) * sin(p.z) - cos(p.x + cos(p.y)),
    -cos(p.z + cos(p.x)) * sin(p.x) - cos(p.y + cos(p.z))
  );
}
vec3 flow(vec3 p, float t) {
  return curlField(p * 0.8 + t * 0.14) + 0.33 * curlField(p * 1.73 - t * 0.19);
}
`;
