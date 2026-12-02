
import './style.css';

import * as THREE from 'three';

import { OrbitControls } from
  'three/addons/controls/OrbitControls.js';

import { EffectComposer } from
  'three/addons/postprocessing/EffectComposer.js';

import { RenderPass } from
  'three/addons/postprocessing/RenderPass.js';

import { UnrealBloomPass } from
  'three/addons/postprocessing/UnrealBloomPass.js';

import { OutputPass } from
  'three/addons/postprocessing/OutputPass.js';

import { createRose } from './rose';

import { createParticleRose } from './particles';

import { createMagicalEffects } from './effects';

import { ENGINE_CONSTANTS, type QualityLevel } from './constants';

// ========================================
// CONFIGURATION
// ========================================

const MAX_PARTICLES = ENGINE_CONSTANTS.maxParticles;

let quality: QualityLevel = ENGINE_CONSTANTS.quality;

const DEFAULT_PARTICLES = ENGINE_CONSTANTS.particleDensity;

let adaptiveMaxPixelRatio = ENGINE_CONSTANTS.maxPixelRatio[quality];
let lowFpsStreak = 0;

// ========================================
// DOM HELPER
// ========================================

function get<T extends HTMLElement>(
  id: string
): T {

  return document.getElementById(id) as T;
}

const app = get<HTMLDivElement>('app');

// ========================================
// SCENE
// ========================================

const scene = new THREE.Scene();

scene.background =
  new THREE.Color(0x000000);

// ========================================
// CAMERA
// ========================================

const camera = new THREE.PerspectiveCamera(
  ENGINE_CONSTANTS.cameraFov,
  Math.max(app.clientWidth, 1) /
  Math.max(app.clientHeight, 1),
  0.1,
  100
);

camera.position.set(
  ...ENGINE_CONSTANTS.cameraPosition
);

// ========================================
// RENDERER
// ========================================

const renderer = new THREE.WebGLRenderer({

  antialias: false,

  alpha: false,

  powerPreference: 'high-performance',
});

renderer.outputColorSpace =
  THREE.SRGBColorSpace;

renderer.toneMapping =
  THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1.0;

renderer.setClearColor(0x000000, 1);

renderer.setSize(
  app.clientWidth,
  app.clientHeight
);

app.appendChild(renderer.domElement);

// ========================================
// CAMERA CONTROLS
// ========================================

const controls = new OrbitControls(
  camera,
  renderer.domElement
);

controls.target.set(
  ...ENGINE_CONSTANTS.cameraTarget
);

controls.enableDamping = true;

controls.dampingFactor = 0.05;

controls.autoRotate = ENGINE_CONSTANTS.autoRotate;

controls.autoRotateSpeed = ENGINE_CONSTANTS.autoRotateSpeed;

controls.enablePan = false;

controls.minDistance = 2.5;

controls.maxDistance = 18;

controls.update();

controls.saveState();

// ========================================
// POST PROCESSING
// ========================================

const composer = new EffectComposer(
  renderer
);

composer.addPass(
  new RenderPass(scene, camera)
);

const bloomPass = new UnrealBloomPass(

  new THREE.Vector2(
    app.clientWidth,
    app.clientHeight
  ),

  ENGINE_CONSTANTS.cinematicGlow, // Strength

  ENGINE_CONSTANTS.bloomRadius,   // Radius

  ENGINE_CONSTANTS.bloomThreshold // Threshold
);

composer.addPass(bloomPass);

composer.addPass(
  new OutputPass()
);

// ========================================
// LIGHTING FOR SOLID MODE
// ========================================

scene.add(
  new THREE.HemisphereLight(
    0xffe9e5,
    0x313d45,
    1.8
  )
);

function addLight(
  color: number,
  intensity: number,
  x: number,
  y: number,
  z: number
) {

  const light =
    new THREE.DirectionalLight(
      color,
      intensity
    );

  light.position.set(x, y, z);

  scene.add(light);
}

addLight(0xffe6e1, 3.2, 3, 5, 4);

addLight(0xff7b9b, 1.6, -3, 1, -3);

addLight(0xd5e8ff, 0.7, -4, 2, 4);

// ========================================
// CREATE ROSE
// ========================================

const rose = createRose();

scene.add(rose);

const particles = createParticleRose(
  rose,
  MAX_PARTICLES
);

scene.add(particles);

particles.geometry.setDrawRange(
  0,
  DEFAULT_PARTICLES
);

particles.material.uniforms.uSize.value =
  ENGINE_CONSTANTS.particleSize;

particles.material.uniforms.uBrightness.value =
  ENGINE_CONSTANTS.particleBrightness;

// ========================================
// MAGICAL EFFECTS
// ========================================

const effects = createMagicalEffects(
  rose,
  ENGINE_CONSTANTS.spiralParticleCount,
  ENGINE_CONSTANTS.sparkParticleCount
);

scene.add(effects);

effects.material.uniforms.uShowSpiral.value =
  ENGINE_CONSTANTS.greenEnergySpiral ? 1 : 0;

effects.material.uniforms.uShowSparks.value =
  ENGINE_CONSTANTS.floatingParticles ? 1 : 0;

effects.material.uniforms.uDuration.value =
  ENGINE_CONSTANTS.animationDuration;

effects.material.uniforms.uTurns.value =
  ENGINE_CONSTANTS.spiralRotations;

effects.material.uniforms.uTailLength.value =
  ENGINE_CONSTANTS.trailLength;

effects.material.uniforms.uBrightness.value =
  ENGINE_CONSTANTS.energyBrightness;

effects.material.uniforms.uSize.value =
  ENGINE_CONSTANTS.energyParticleSize;

let solidMode = ENGINE_CONSTANTS.mode === 'solid';

rose.visible = solidMode;

particles.visible = !solidMode;

effects.visible = !solidMode;

bloomPass.enabled = !solidMode;

// ========================================
// APPLICATION STATE
// ========================================

let formation = 0;

let targetFormation = 1;

let pointerActive = false;

let pointerStrength = 0;

let elapsed = 0;

// ========================================
// DOM ELEMENTS (NON-CONTROLLER)
// ========================================

const assembleButton =
  get<HTMLButtonElement>('assemble');

const disassembleButton =
  get<HTMLButtonElement>('disassemble');

const musicButton =
  get<HTMLButtonElement>('music');

const fullscreenButton =
  get<HTMLButtonElement>('fullscreen');

const fpsLabel =
  get<HTMLElement>('fps');

// ========================================
// BACKGROUND MUSIC (Raabta)
// ========================================

const bgMusic = new Audio(ENGINE_CONSTANTS.musicPath);
bgMusic.loop = false;
bgMusic.volume = ENGINE_CONSTANTS.musicVolume;
bgMusic.preload = 'auto';

let musicManuallyMuted = false;

function seekToMusicStart() {
  if (
    bgMusic.readyState >= 1 &&
    bgMusic.currentTime < ENGINE_CONSTANTS.musicStartTime
  ) {
    bgMusic.currentTime = ENGINE_CONSTANTS.musicStartTime;
  }
}

bgMusic.addEventListener('loadedmetadata', seekToMusicStart);

bgMusic.addEventListener('ended', () => {
  if (!ENGINE_CONSTANTS.musicLoop || musicManuallyMuted) return;
  bgMusic.currentTime = ENGINE_CONSTANTS.musicStartTime;
  void bgMusic.play();
});

function updateMusicUI(playing: boolean) {
  musicButton.textContent = playing ? 'Music: On' : 'Music: Off';
  musicButton.classList.toggle('active', playing);
}

async function startMusic() {
  if (musicManuallyMuted) return;
  try {
    bgMusic.muted = false;
    seekToMusicStart();
    if (bgMusic.paused) {
      await bgMusic.play();
    }
    updateMusicUI(true);
  } catch {
    // Unmuted autoplay was blocked by the browser.
    // Start muted playback so audio is pre-buffered and ready to unmute on first gesture.
    try {
      bgMusic.muted = true;
      seekToMusicStart();
      if (bgMusic.paused) {
        await bgMusic.play();
      }
    } catch {
      // Ignore if even muted playback is blocked.
    }
    updateMusicUI(false);
  }
}

musicButton.onclick = async () => {
  if (bgMusic.paused || bgMusic.muted) {
    musicManuallyMuted = false;
    try {
      bgMusic.muted = false;
      seekToMusicStart();
      if (bgMusic.paused) {
        await bgMusic.play();
      }
      updateMusicUI(true);
    } catch (error) {
      console.warn(
        `Could not play ${ENGINE_CONSTANTS.musicPath}. Ensure public/raabta.mp3 exists.`,
        error
      );
      updateMusicUI(false);
    }
  } else {
    musicManuallyMuted = true;
    bgMusic.pause();
    updateMusicUI(false);
  }
};

// Attempt unmuted autoplay on open (succeeds when browser MEI/settings allow),
// and unmute immediately on the first click, tap, drag, or key press.
void startMusic();

const unlockAudioOnFirstGesture = () => {
  void startMusic();
  window.removeEventListener('pointerdown', unlockAudioOnFirstGesture, true);
  window.removeEventListener('touchstart', unlockAudioOnFirstGesture, true);
  window.removeEventListener('keydown', unlockAudioOnFirstGesture, true);
  window.removeEventListener('click', unlockAudioOnFirstGesture, true);
};

window.addEventListener('pointerdown', unlockAudioOnFirstGesture, { capture: true, once: true });
window.addEventListener('touchstart', unlockAudioOnFirstGesture, { capture: true, once: true });
window.addEventListener('keydown', unlockAudioOnFirstGesture, { capture: true, once: true });
window.addEventListener('click', unlockAudioOnFirstGesture, { capture: true, once: true });

assembleButton.onclick = () => {
  targetFormation = 1;
  assembleButton.classList.add('active');
  disassembleButton.classList.remove('active');
};

disassembleButton.onclick = () => {
  targetFormation = 0;
  disassembleButton.classList.add('active');
  assembleButton.classList.remove('active');
};

/* ========================================
   CONTROLLER UI (commented out for easy re-enabling)
   Uncomment this block along with #hide and <aside class="panel"> in index.html
   and restore #app layout in src/style.css to re-enable the controller panel.
   ========================================

const solidButton =
  get<HTMLButtonElement>('solid');

const particleButton =
  get<HTMLButtonElement>('particles');

const formButton =
  get<HTMLButtonElement>('form');

const replayButton =
  get<HTMLButtonElement>('replay');

const rotateInput =
  get<HTMLInputElement>('rotate');

const spiralInput =
  get<HTMLInputElement>('spiral');

const sparksInput =
  get<HTMLInputElement>('sparks');

const interactionInput =
  get<HTMLInputElement>('interaction');

const qualityInput =
  get<HTMLSelectElement>('quality');

const resetButton =
  get<HTMLButtonElement>('reset');

const hideButton =
  get<HTMLButtonElement>('hide');

const particleSettings =
  get<HTMLFieldSetElement>('particleSettings');

// ========================================
// GENERIC SLIDER BINDING
// ========================================

function bindRange(
  id: string,
  initial: number,
  onChange: (value: number) => void,
  format: (value: number) => string =
    value => value.toFixed(1)
) {
  const input = get<HTMLInputElement>(id);
  const output = get<HTMLElement>(id + 'Value');
  input.value = String(initial);

  function update() {
    const value = Number(input.value);
    output.textContent = format(value);
    onChange(value);
  }

  input.addEventListener('input', update);
  update();
}

// ========================================
// PARTICLE CONTROLS
// ========================================

bindRange(
  'density',
  ENGINE_CONSTANTS.particleDensity,
  value => {
    particles.geometry.setDrawRange(
      0,
      Math.min(value, MAX_PARTICLES)
    );
  },
  value => value.toLocaleString()
);

bindRange(
  'size',
  ENGINE_CONSTANTS.particleSize,
  value => {
    particles.material.uniforms.uSize.value = value;
  },
  value => value.toFixed(2)
);

bindRange(
  'brightness',
  ENGINE_CONSTANTS.particleBrightness,
  value => {
    particles.material.uniforms.uBrightness.value = value;
  }
);

bindRange(
  'bloom',
  ENGINE_CONSTANTS.cinematicGlow,
  value => {
    bloomPass.strength = value;
  },
  value => value.toFixed(2)
);

// ========================================
// SPIRAL CONTROLS
// ========================================

bindRange(
  'duration',
  ENGINE_CONSTANTS.animationDuration,
  value => {
    effects.material.uniforms.uDuration.value = value;
  },
  value => `${value.toFixed(1)}s`
);

bindRange(
  'turns',
  ENGINE_CONSTANTS.spiralRotations,
  value => {
    effects.material.uniforms.uTurns.value = value;
  }
);

bindRange(
  'trail',
  ENGINE_CONSTANTS.trailLength,
  value => {
    effects.material.uniforms.uTailLength.value = value;
  },
  value => value.toFixed(2)
);

bindRange(
  'energyBrightness',
  ENGINE_CONSTANTS.energyBrightness,
  value => {
    effects.material.uniforms.uBrightness.value = value;
  }
);

bindRange(
  'energySize',
  ENGINE_CONSTANTS.energyParticleSize,
  value => {
    effects.material.uniforms.uSize.value = value;
  }
);

// ========================================
// DISPLAY MODES
// ========================================

function setMode(mode: 'solid' | 'particles') {
  solidMode = mode === 'solid';
  rose.visible = solidMode;
  particles.visible = !solidMode;
  effects.visible = !solidMode;
  solidButton.classList.toggle('active', solidMode);
  particleButton.classList.toggle('active', !solidMode);
  particleSettings.disabled = solidMode;
  formButton.disabled = solidMode;
  replayButton.disabled = solidMode;
  bloomPass.enabled = !solidMode;
}

solidButton.onclick = () => {
  setMode('solid');
};

particleButton.onclick = () => {
  setMode('particles');
};

// ========================================
// FORMATION AND DISINTEGRATION
// ========================================

formButton.onclick = () => {
  targetFormation = targetFormation === 1 ? 0 : 1;
  formButton.textContent =
    targetFormation === 1 ? 'Disintegrate' : 'Reconstruct';
};

replayButton.onclick = () => {
  formation = 0;
  targetFormation = 1;
  formButton.textContent = 'Disintegrate';
};

// ========================================
// EFFECT TOGGLES
// ========================================

rotateInput.onchange = () => {
  controls.autoRotate = rotateInput.checked;
};

spiralInput.onchange = () => {
  effects.material.uniforms.uShowSpiral.value =
    spiralInput.checked ? 1 : 0;
};

sparksInput.onchange = () => {
  effects.material.uniforms.uShowSparks.value =
    sparksInput.checked ? 1 : 0;
};

// ========================================
// RESET CAMERA & HIDE PANEL
// ========================================

resetButton.onclick = () => {
  controls.reset();
};

hideButton.onclick = () => {
  const hidden = document.body.classList.toggle('panel-hidden');
  hideButton.textContent = hidden ? 'Show controls' : 'Hide controls';
  resize();
};

// ========================================
// PERFORMANCE QUALITY
// ========================================

qualityInput.value = quality;

qualityInput.onchange = () => {
  quality = qualityInput.value as QualityLevel;
  adaptiveMaxPixelRatio = ENGINE_CONSTANTS.maxPixelRatio[quality];
  const density =
    quality === 'low'
      ? 20000
      : quality === 'medium'
        ? 45000
        : ENGINE_CONSTANTS.particleDensity;

  const input = get<HTMLInputElement>('density');
  input.value = String(density);
  input.dispatchEvent(new Event('input'));
  resize();
};

======================================== */

// ========================================
// MOUSE / TOUCH INTERACTION
// ========================================

function updatePointer(
  event: PointerEvent
) {

  const rect =
    renderer.domElement.getBoundingClientRect();

  if (!rect.width || !rect.height) return;

  const x =
    ((event.clientX - rect.left) /
      rect.width) * 2 - 1;

  const y =
    -((event.clientY - rect.top) /
      rect.height) * 2 + 1;

  particles.material.uniforms.uPointer.value
    .set(x, y);

  pointerActive = true;
}

renderer.domElement.addEventListener(
  'pointermove',
  updatePointer
);

renderer.domElement.addEventListener(
  'pointerdown',
  updatePointer
);

renderer.domElement.addEventListener(
  'pointerleave',
  () => {
    pointerActive = false;
  }
);

renderer.domElement.addEventListener(
  'pointerup',
  event => {

    if (event.pointerType !== 'mouse') {

      pointerActive = false;
    }
  }
);

renderer.domElement.addEventListener(
  'pointercancel',
  () => {
    pointerActive = false;
  }
);

// (Reset camera & hide control panel handlers moved into the commented controller block above)

// ========================================
// FULLSCREEN
// ========================================

if (!document.fullscreenEnabled) {

  fullscreenButton.hidden = true;

} else {

  fullscreenButton.onclick = async () => {

    try {

      if (!document.fullscreenElement) {

        await document.documentElement
          .requestFullscreen();

      } else {

        await document.exitFullscreen();
      }

    } catch (error) {

      console.warn(
        'Fullscreen unavailable',
        error
      );
    }
  };

  document.addEventListener(
    'fullscreenchange',
    () => {

      fullscreenButton.textContent =
        document.fullscreenElement
          ? 'Exit fullscreen'
          : 'Fullscreen';
    }
  );
}

// ========================================
// PERFORMANCE QUALITY
// ========================================

function getPixelRatio() {

  return Math.min(
    window.devicePixelRatio,
    adaptiveMaxPixelRatio
  );
}

// ========================================
// RESPONSIVE RESIZING
// ========================================

function resize() {

  const width = app.clientWidth;

  const height = app.clientHeight;

  if (!width || !height) return;

  const pixelRatio = getPixelRatio();

  camera.aspect = width / height;

  camera.updateProjectionMatrix();

  renderer.setPixelRatio(pixelRatio);

  renderer.setSize(width, height);

  composer.setPixelRatio(pixelRatio);

  composer.setSize(width, height);

  particles.material.uniforms.uPixelRatio.value =
    pixelRatio;

  particles.material.uniforms.uAspect.value =
    width / height;

  effects.material.uniforms.uPixelRatio.value =
    pixelRatio;
}

window.addEventListener(
  'resize',
  resize
);

const resizeObserver =
  new ResizeObserver(resize);

resizeObserver.observe(app);

resize();

// ========================================
// PERFORMANCE MONITOR
// ========================================

let previous = performance.now();

let fpsTime = previous;

let frames = 0;

renderer.info.autoReset = false;

// ========================================
// MAIN ANIMATION LOOP
// ========================================

renderer.setAnimationLoop((now) => {

  const delta = Math.min(

    Math.max(
      (now - previous) / 1000,
      0
    ),

    0.1
  );

  previous = now;

  elapsed += delta;

  // Automatic camera movement.
  controls.update(delta);

  // Smooth formation animation.
  const distance =
    targetFormation - formation;

  const step =
    Math.min(
      Math.abs(distance),
      delta * 0.46
    );

  formation +=
    Math.sign(distance) * step;

  // Smooth cursor influence.
  const targetPointer =
    pointerActive &&
    ENGINE_CONSTANTS.cursorRepulsion &&
    !solidMode
      ? 1
      : 0;

  pointerStrength +=
    (targetPointer - pointerStrength) *
    (1 - Math.exp(-delta * 8));

  // Update GPU uniforms.
  particles.material.uniforms.uTime.value =
    elapsed;

  particles.material.uniforms.uForm.value =
    formation;

  particles.material.uniforms.uPointerStrength.value =
    pointerStrength;

  effects.material.uniforms.uTime.value =
    elapsed;

  effects.material.uniforms.uForm.value =
    formation;

  renderer.info.reset();

  // Render scene, bloom and final output.
  composer.render(delta);

  // FPS monitoring & 120 FPS adaptive quality guard.
  frames++;

  if (now - fpsTime >= 1000) {

    const fps = Math.round(
      frames * 1000 /
      (now - fpsTime)
    );

    if (fps < ENGINE_CONSTANTS.fpsDropThreshold) {
      lowFpsStreak++;
      if (
        lowFpsStreak >= 2 &&
        adaptiveMaxPixelRatio > ENGINE_CONSTANTS.minAdaptivePixelRatio
      ) {
        adaptiveMaxPixelRatio = Math.max(
          ENGINE_CONSTANTS.minAdaptivePixelRatio,
          Number(
            (adaptiveMaxPixelRatio - ENGINE_CONSTANTS.pixelRatioStep).toFixed(2)
          )
        );
        lowFpsStreak = 0;
        resize();
      }
    } else {
      lowFpsStreak = 0;
    }

    fpsLabel.textContent =
      `${fps} FPS · ` +
      `${renderer.info.render.calls} draw calls`;

    frames = 0;

    fpsTime = now;
  }
});
