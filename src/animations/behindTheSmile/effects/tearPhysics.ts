import * as THREE from 'three';
import type { SmileConfig } from '../config';
import { randomSource } from '../geometry/surface';
import { skinZ, eyeX, lid } from '../geometry/sculpt';

/** GPU surface-tension growth, curved cheek adhesion, then ballistic release.
 * All motion is an absolute function of the audio clock, including seeking. */
export function createTears(config: SmileConfig) {
  const count = 7000, rnd = randomSource(917);
  const positions = new Float32Array(count * 3), data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1, phi = rnd() * Math.PI * 2;
    const ring = Math.sqrt(1 - u * u);
    positions.set([ring * Math.cos(phi), u, ring * Math.sin(phi)], i * 3);
    data.set([i % 2 ? -1 : 1, Math.floor(rnd() * 3), rnd()], i * 3);
  }
  // Sample six cheek tracks directly on the same displaced surface as the eyes.
  const tracks: THREE.Vector3[]=[];
  for(let k=0;k<6;k++){
    const side=k%2?1:-1, t=.38+.083*Math.floor(k/2)+.04*side;
    for(let j=0;j<24;j++){
      const u=j/23, x=eyeX(t,side)+side*(.052*Math.sin(4*u+k)*u-.046*u);
      const y=lid(t,side,false)-.57*u;
      tracks.push(new THREE.Vector3(x,y,skinZ(x,y)+.019+.026*Math.exp(-u*18)));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('tearData', new THREE.BufferAttribute(data, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRelease: { value: config.tearRelease },
      uAccumulation: { value: config.tearAccumulation }, uFall: { value: config.tearFallDuration },
      uVisible: { value: 0 }, uViewport: { value: 800 },
      uTracks: { value: tracks } },
    vertexShader: `
      attribute vec3 tearData;
      uniform float uTime, uRelease, uAccumulation, uFall, uVisible, uViewport;
      uniform vec3 uTracks[144];
      varying float vAlpha, vSpec;
      void main() {
        float offset = tearData.y * 3.1 + (tearData.x > 0.0 ? 1.0 : 0.0);
        float birth = uRelease + offset;
        float grow = smoothstep(uAccumulation + offset * 0.7, birth, uTime);
        float age = max(0.0, uTime - birth);
        bool trail=tearData.z<.48;
        float delay=trail?tearData.z*3.6:0.;
        float clock=max(0.,age-delay);
        float roll=smoothstep(0.,uFall*.61,clock);
        float fall=max(0.,clock-uFall*.61);
        float dissolve=smoothstep(.78*uFall,1.18*uFall,clock);
        float idx=roll*23.;
        int base=int(tearData.y)*48+(tearData.x>0.?24:0);
        int j=int(idx);
        vec3 path=mix(uTracks[base+j],uTracks[base+min(j+1,23)],fract(idx));
        float tension=sin(3.14159*smoothstep(0.,.6,age));
        float radius=.041*grow*(trail?.21:1.);
        vec3 p=position*radius;
        p.xz*=1.-(.41+.29*tension)*smoothstep(.0,1.,position.y);
        p.y*=1.25+.76*tension+.41*roll;
        p+=path;
        p.y-=.029*grow+.57*fall*fall;
        p+=position*dissolve*.17;
        float fresnel=pow(1.-abs(position.z),3.);
        float glint=pow(max(0.,dot(position,normalize(vec3(-.52,.73,1.)))),32.);
        float caustic=pow(max(0.,dot(position,normalize(vec3(.3,-.85,.6)))),10.);
        vSpec=glint+.64*caustic+.21*fresnel;
        vAlpha=uVisible*grow*(1.-dissolve)*(.018+.19*fresnel+.82*glint+.34*caustic);
        if(trail)vAlpha*=.52*smoothstep(0.,.3,clock)*(1.-smoothstep(0.,.24,fall));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uViewport * 0.011 / -mv.z, 0.8, 4.0);
      }`,
    fragmentShader: `
      varying float vAlpha, vSpec;
      void main() {
        float r = length(gl_PointCoord - 0.5)*2.0;
        if (r > 1.0 || vAlpha < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.024,0.045,0.09),vec3(1.8,2.5,3.1),sqrt(vSpec)), vAlpha*(1.0-smoothstep(0.3,1.0,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: true, depthWrite: false, blending: THREE.NormalBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return { points, material, dispose() { geometry.dispose(); material.dispose(); } };
}

