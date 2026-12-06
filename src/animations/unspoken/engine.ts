import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createTargets } from './geometry';
import { vertexShader, fragmentShader } from './shaders';
import { kinds, stories, MAX_PARTICLES, QUALITY, CHAPTER_SECONDS, TOTAL_SECONDS, type StoryId } from './stories';

type PointData=Record<'positionA'|'positionB'|'normalA'|'normalB'|'colorA'|'colorB'|'seed',Float32Array>;
export interface Playback { time:number; playing:boolean; quality:number; fps:number }
export interface CinemaEngine { play():void; replay():void; seek(time:number):void; quality(level:number):void; dispose():void }
const clamp=(n:number,min=0,max=1)=>Math.max(min,Math.min(max,n));
const smooth=(n:number)=>{const x=clamp(n);return x*x*(3-2*x)};

export async function createCinema(canvas: HTMLCanvasElement, story: StoryId, onUpdate:(state:Playback)=>void, signal:AbortSignal): Promise<CinemaEngine> {
  // Fetch the hand point cloud only for the second story. It is served by Next.js, not a CDN.
  let hand: Int16Array | undefined;
  if(story==='almost') {
    const response=await fetch('/hand-surface.bin',{signal});
    if(!response.ok)throw new Error('Could not load the hand surface asset');
    const buffer=await response.arrayBuffer();
    hand=new Int16Array(buffer);
    if(!hand.length || hand.length%6)throw new Error('Invalid hand surface asset');
  }
  signal.throwIfAborted();
  const targets=createTargets(hand);
  const scenes=stories[story].scenes;
  // Warm all targets before playback to avoid visible pauses during scene changes.
  const dust=targets.get('dust');
  for(const scene of scenes) targets.get(scene[0]);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x050309);
  const camera=new THREE.PerspectiveCamera(40,1,.1,80);
  const composer=new EffectComposer(renderer);
  const renderPass=new RenderPass(scene,camera);
  const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.65,.45,.16);
  const output=new OutputPass();
  composer.addPass(renderPass);composer.addPass(bloom);composer.addPass(output);

  function mesh(data:PointData,isFX:boolean){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(data.positionA,3));
    for(const [name,array] of Object.entries(data))g.setAttribute(name,new THREE.BufferAttribute(array.slice(),name==='seed'?1:3));
    const uniforms: Record<string,THREE.IUniform>={};
    for(const name of ['morph','time','pixelRatio','kind','effect','sizeScale','aspect','pointerStrength'])uniforms[name]={value:0};
    uniforms.effect.value=isFX?1:0;uniforms.sizeScale.value=1.25;uniforms.pointer={value:new THREE.Vector2()};
    const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:isFX,blending:isFX?THREE.AdditiveBlending:THREE.NormalBlending,depthTest:true,depthWrite:!isFX,toneMapped:false});
    const points=new THREE.Points(g,material);points.frustumCulled=false;points.renderOrder=isFX?1:0;scene.add(points);return points;
  }
  const seeds=Float32Array.from({length:MAX_PARTICLES},()=>Math.random());
  const particles=mesh({positionA:dust.p,positionB:dust.p,normalA:dust.n,normalB:dust.n,colorA:dust.c,colorB:dust.c,seed:seeds},false);
  const E=2400,ep=new Float32Array(E*3),ec=new Float32Array(E*3),es=new Float32Array(E);
  for(let i=0;i<E;i++){ep.set([Math.random(),Math.random(),Math.random()],i*3);es[i]=Math.random();ec.set(i<1450?[.1,.85,.46]:i%3===0?[1,.55,.21]:[1,.25,.42],i*3)}
  const effects=mesh({positionA:ep,positionB:ep,normalA:ep,normalB:ep,colorA:ec,colorB:ec,seed:es},true);
  let time=0,playing=true,quality=0,fps=0,frameCount=0,fpsStart=performance.now(),last=0,lastReport=0,index=-1,dpr=1,disposed=false;
  let pointerStrength=0,activePointer=false;
  const pointer=new THREE.Vector2();
  function resize(){if(disposed)return;const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);dpr=Math.min(window.devicePixelRatio||1,QUALITY[quality].dpr);renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);composer.setPixelRatio(dpr);composer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();particles.geometry.setDrawRange(0,QUALITY[quality].count)}
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  function move(e:PointerEvent){const b=canvas.getBoundingClientRect();pointer.set((e.clientX-b.left)/Math.max(1,b.width)*2-1,1-(e.clientY-b.top)/Math.max(1,b.height)*2);activePointer=true;}
  function leave(){activePointer=false;}
  canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerdown',move);canvas.addEventListener('pointerleave',leave);canvas.addEventListener('pointerup',leave);canvas.addEventListener('pointercancel',leave);
  function report(){onUpdate({time,playing,quality,fps})}
  function setTargets(i:number){const a=targets.get(i?scenes[i-1][0]:'dust'),b=targets.get(scenes[i][0]);for(const [name,array] of Object.entries({positionA:a.p,positionB:b.p,normalA:a.n,normalB:b.n,colorA:a.c,colorB:b.c})){const attribute=particles.geometry.getAttribute(name) as THREE.BufferAttribute;(attribute.array as Float32Array).set(array);attribute.needsUpdate=true}}
  renderer.setAnimationLoop((now:number)=>{
    if(disposed)return;
    const dt=last?Math.min(.1,(now-last)/1000):0;last=now;
    if(playing)time=Math.min(TOTAL_SECONDS,time+dt);
    if(time>=TOTAL_SECONDS)playing=false;
    const i=Math.min(scenes.length-1,Math.floor(time/CHAPTER_SECONDS)),local=time-i*CHAPTER_SECONDS;
    if(i!==index){setTargets(i);index=i;}
    const morph=smooth(local/(i===0?2.8:2.25));
    const k=kinds[scenes[i][0]],wide=k>=6&&k<=8,txt=k===5||k===9;
    const rot=(wide||txt?.035:.24)*Math.sin(time*.32)+(k===0?.28:0);
    const aspect=camera.aspect;
    const dist=Math.max(k===0?7.4:6.5,(wide?8.0:txt?5.2:3.6)/Math.max(.35,aspect));
    camera.position.set(Math.sin(rot)*dist,.17+(k===0?.48:0),Math.cos(rot)*dist);camera.lookAt(0,k===0?-.37:-.14,0);
    pointerStrength+=(Number(activePointer)-pointerStrength)*(1-Math.exp(-dt*7));
    for(const obj of [particles,effects]){const u=obj.material.uniforms;u.time.value=time;u.morph.value=morph;u.kind.value=k;u.aspect.value=aspect;u.pointerStrength.value=pointerStrength;u.pixelRatio.value=dpr;u.pointer.value.copy(pointer);}
    composer.render();
    frameCount++;if(now-fpsStart>=1000){fps=Math.round(frameCount*1000/(now-fpsStart));frameCount=0;fpsStart=now;}
    if(now-lastReport>=80){lastReport=now;report();}
  });
  function dispose(){if(disposed)return;disposed=true;renderer.setAnimationLoop(null);observer.disconnect();canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerdown',move);canvas.removeEventListener('pointerleave',leave);canvas.removeEventListener('pointerup',leave);canvas.removeEventListener('pointercancel',leave);for(const obj of [particles,effects]){scene.remove(obj);obj.geometry.dispose();obj.material.dispose();}bloom.dispose();output.dispose();composer.dispose();renderer.dispose();signal.removeEventListener('abort',dispose);}
  signal.addEventListener('abort',dispose,{once:true});
  return {play(){if(time>=TOTAL_SECONDS){time=0;index=-1;playing=true;}else playing=!playing;report()},replay(){time=0;index=-1;playing=true;report()},seek(value){time=clamp(value,0,TOTAL_SECONDS);index=-1;report()},quality(level){quality=clamp(Math.floor(level),0,QUALITY.length-1);resize();report()},dispose};
}
