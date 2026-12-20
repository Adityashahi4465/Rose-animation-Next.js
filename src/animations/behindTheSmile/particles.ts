import * as THREE from 'three';
import type { SceneAnimation } from '../../engine';
import type { SmileConfig } from './config';
import { buildEyeRegion } from './geometry/eyeRegion';
import { buildHands } from './geometry/hands';
import { buildLips } from './geometry/lips';
import { randomSource } from './geometry/surface';
import { createTears } from './effects/tearPhysics';
import { particleVertex } from './shaders/particle.vert';
import { particleFragment } from './shaders/particle.frag';
import { createTimeline } from './timeline';

export function createSmileParticles(config: SmileConfig, clock: () => number,
  checkpoint: () => boolean) {
  const group = new THREE.Group(), geometry = new THREE.BufferGeometry();
  const eyes = buildEyeRegion(config.maxParticles);
  const hands = buildHands(config.maxParticles), lips = buildLips(config.maxParticles, hands);
  for (const [prefix, target] of [['', eyes], ['hand', hands], ['lip', lips]] as const) {
    geometry.setAttribute(prefix ? `${prefix}Position` : 'position', new THREE.BufferAttribute(target.position, 3));
    geometry.setAttribute(prefix ? `${prefix}Normal` : 'normal', new THREE.BufferAttribute(target.normal, 3));
    geometry.setAttribute(prefix ? `${prefix}Color` : 'color', new THREE.BufferAttribute(target.color, 3));
    geometry.setAttribute(prefix ? `${prefix}Detail` : 'eyeDetail', new THREE.BufferAttribute(target.detail, 4));
  }
  const seeds = new Float32Array(config.maxParticles), rnd = randomSource(71);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd();
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const uniforms = {
    uTime: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 }, uMorph: { value: 0 },
    uAssembly: { value: 0 }, uBlink: { value: 0 }, uSmile: { value: 0 },
    uOpacity: { value: 0 }, uSize: { value: Number(config.pointSize) }, uViewport: { value: 800 },
    uTears: { value: 0 }, uGesture: { value: config.gestureSpeed },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: particleVertex,
    fragmentShader: particleFragment, transparent: true, depthTest: true,
    depthWrite: true, blending: THREE.NormalBlending });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  group.add(points);
  const tears = createTears(config);
  group.add(tears.points);
  // Restrained, independent dust in the negative space.
  const dustGeo = new THREE.BufferGeometry(), dustPos = new Float32Array(1400 * 3);
  for (let i = 0; i < dustPos.length; i++) dustPos[i] = (rnd() - 0.5) * 12;
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: uniforms.uOpacity, uViewport: uniforms.uViewport },
    vertexShader: `uniform float uTime, uViewport; varying float vTwinkle;
      void main(){ vec3 p=position; p.y+=0.10*sin(uTime*0.16+p.x); p.x+=0.15*sin(uTime*0.1+p.z);
      vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(uViewport*0.009/-mv.z,0.5,2.5);
      vTwinkle=0.1+0.20*pow(0.5+0.5*sin(uTime*0.7+position.x*17.0),8.0); }`,
    fragmentShader: `uniform float uOpacity; varying float vTwinkle;
      void main(){float r=length(gl_PointCoord-0.5)*2.0;if(r>1.0)discard;
      gl_FragColor=vec4(0.65,0.48,0.7,(1.0-r)*vTwinkle*uOpacity);}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat); group.add(dust);
  const timeline = createTimeline(config);
  const animation: SceneAnimation = {
    id: 'behind-the-smile', group,
    resize(viewport) {
      uniforms.uViewport.value = viewport.height * viewport.pixelRatio;
      tears.material.uniforms.uViewport.value = uniforms.uViewport.value;
    },
    update() {
      const s = timeline.update(clock(), checkpoint());
      uniforms.uTime.value = s.time; uniforms.uFrom.value = s.from;
      uniforms.uTo.value = s.to; uniforms.uMorph.value = s.phase;
      uniforms.uAssembly.value = s.assembly; uniforms.uBlink.value = s.blink;
      uniforms.uSmile.value = s.smile; uniforms.uOpacity.value = s.opacity;
      uniforms.uTears.value = s.tears;
      tears.material.uniforms.uTime.value = s.time;
      tears.material.uniforms.uVisible.value = s.chapter === 3 ? s.opacity * s.morph : 0;
      dustMat.uniforms.uTime.value = s.time;
    },
    dispose() {
      geometry.dispose(); material.dispose(); tears.dispose(); dustGeo.dispose(); dustMat.dispose();
      group.clear();
    },
  };
  return { animation, timeline, setCount(count: number) { geometry.setDrawRange(0, count); uniforms.uSize.value = config.pointSize * Math.sqrt(config.maxParticles/count); } };
}


