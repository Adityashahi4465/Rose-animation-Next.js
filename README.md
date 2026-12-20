# Magical Particle Engine

Interactive Three.js particle engine with 120 FPS adaptive quality, bloom post-processing, and modular animations.

## Quick Start

```sh
npm install
npm run dev      # Start local dev server
npm run build    # Type-check & build for production
```

---

## Project Map (Where Everything Lives)

```text
src/
├── constants.ts                 <-- CENTRAL CONFIG: switch activeAnimation, tune particles/bloom/music
├── main.ts                      <-- App entry: boots EngineHost or Story runner based on activeAnimation
│
├── engine/                      <-- Reusable Three.js core (no UI, portable to Next.js/React)
│   ├── EngineHost.ts            <-- Renderer, camera, OrbitControls, bloom, 120 FPS guard
│   ├── particleMesh.ts          <-- Single-shape GPU particle renderer
│   ├── morphParticles.ts        <-- Multi-shape GPU morphing (Shape A -> disperse -> Shape B)
│   ├── surfaceSampler.ts        <-- Samples points/normals/colors from any 3D mesh
│   ├── magicalEffects.ts        <-- Green energy spiral & floating sparks
│   └── types.ts                 <-- SceneAnimation interface
│
└── animations/                  <-- Each animation lives in its own isolated folder
    ├── registry.ts              <-- Registers all available animations
    ├── rose/                    <-- "rose": Original Magical Rose
    ├── roseMorph/               <-- "rose-morph": Rose -> disperses -> Heart (reuses rose)
    ├── loveNeverReached/        <-- "a-love-that-never-reached-you" (self-contained Story 1)
    └── almostYours/             <-- "almost-yours" (self-contained Story 2)
```

---

## Common Tasks

### 1. Switch Which Animation Runs (No UI)
Open **`src/constants.ts`** and change `activeAnimation`:
```ts
activeAnimation: 'rose' as AnimationId,
```
Available options:
- `'behind-the-smile'` — Procedural four-scene cinema with eye study, reaching hands, hesitant smile and returning tearful eyes. [Controls and audio setup](src/animations/behindTheSmile/README.md).
- `'rose'` — Original Magical Rose
- `'rose-morph'` — Rose that disperses and morphs into a Heart
- `'a-love-that-never-reached-you'` — 30s 5-chapter story
- `'almost-yours'` — 30s 5-chapter story (uses `public/hand-surface.bin`)

### 2. Change Particle, Glow, Camera, or Music Settings
Edit **`src/constants.ts`** (`particleDensity`, `particleSize`, `cinematicGlow`, `musicStartTime`, etc.).
Place your audio file at `public/raabta.mp3`.

### 3. Add a New Animation (Copy-Paste Template)
1. Create `src/animations/myAnim/index.ts`:
```ts
import * as THREE from 'three';
import { createMorphParticleSystem, disposeObject3D, type SceneAnimation } from '../../engine';
import { ENGINE_CONSTANTS } from '../../constants';

export function createMyAnimation(): SceneAnimation {
  const group = new THREE.Group();

  const shapeA = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1, 0.3, 128, 32),
    new THREE.MeshStandardMaterial({ color: 0xff2e63 })
  );
  const shapeB = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.3, 4),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8 })
  );

  const morph = createMorphParticleSystem([shapeA, shapeB], ENGINE_CONSTANTS.maxParticles);
  morph.setDrawRange(ENGINE_CONSTANTS.particleDensity);
  group.add(morph.points);

  disposeObject3D(shapeA);
  disposeObject3D(shapeB);

  return {
    id: 'my-anim',
    group,
    resize: (viewport) => morph.resize(viewport),
    update: (frame) => {
      const progress = (Math.sin(frame.elapsed * 0.5) + 1) * 0.5;
      morph.setTransition(0, 1, progress);
      morph.update(frame);
    },
    dispose: () => {
      morph.dispose();
      disposeObject3D(group);
    },
  };
}
```
2. Register it in **`src/animations/registry.ts`**:
```ts
'my-anim': {
  kind: 'scene',
  create: () => createMyAnimation(),
},
```
3. Set `activeAnimation: 'my-anim'` in **`src/constants.ts`**.

---

## Moving to Another Project (e.g., Next.js)
Copy `src/engine/` and the animation folders you want from `src/animations/`.
In a `'use client'` component, create `new EngineHost(containerRef.current, ...)` inside `useEffect`, call `engine.mount(createAnimation(...))`, and call `engine.dispose()` on unmount.
