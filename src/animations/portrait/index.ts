import * as THREE from 'three';
import type { StoryInstance } from '../../engine/story/storyRunner';
import { createAnimationTimeline } from './AnimationTimeline';
import { createCameraController } from './CameraController';
import { createFaceGeometrySystem } from './FaceGeometry';
import { createFloatingParticlesSystem } from './FloatingParticles';
import { createHairStrandsSystem } from './HairStrands';
import { createLightTrailsSystem } from './LightTrails';
import { createPortraitParticleSystem } from './ParticleSystem';
import { createPortraitSurface } from './PortraitSurface';
import { createPostProcessing } from './PostProcessing';
import { sampleReferencePortrait } from './referenceSampler';
import {
  PORTRAIT_QUALITY_PRESETS,
  type PortraitQualityKey,
} from './types';
import './portrait.css';

const QUALITY_ORDER: PortraitQualityKey[] = ['high', 'medium', 'low'];

function detectInitialQuality(): PortraitQualityKey {
  const isTouchMobile =
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.innerWidth < 768;
  return isTouchMobile ? 'medium' : 'high';
}

function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  return `00:${String(clamped).padStart(2, '0')}`;
}

export function createPortraitExperience(
  container: HTMLElement
): StoryInstance {
  const abortController = new AbortController();
  const { signal } = abortController;

  // Hide default rose-mode chrome so the portrait cinema owns the viewport
  document
    .querySelector<HTMLElement>('.heading')
    ?.style.setProperty('display', 'none');
  document
    .querySelector<HTMLElement>('.top-actions')
    ?.style.setProperty('display', 'none');
  document
    .querySelector<HTMLElement>('.footer')
    ?.style.setProperty('display', 'none');

  document.title = 'Wait For It…';

  const root = document.createElement('main');
  root.className = 'portrait-stage';

  const canvas = document.createElement('canvas');
  canvas.className = 'portrait-canvas';
  canvas.setAttribute('aria-label', 'Cinematic 3D Particle Portrait for Apoorva');

  const header = document.createElement('header');
  header.className = 'portrait-header';
  const headerTitle = document.createElement('h1');
  headerTitle.textContent = 'Wait for it…';
  header.append(headerTitle);

  const loader = document.createElement('div');
  loader.className = 'portrait-overlay';
  loader.setAttribute('role', 'status');
  loader.innerHTML = `<div class="portrait-loader"></div><p>Gathering the stars for you…</p>`;

  const controls = document.createElement('footer');
  controls.className = 'portrait-controls';
  controls.hidden = true;

  const endRestartBtn = document.createElement('button');
  endRestartBtn.className = 'portrait-restart-btn';
  endRestartBtn.textContent = '↻ Restart';
  endRestartBtn.hidden = true;

  const statusEl = document.createElement('div');
  statusEl.className = 'portrait-status';

  const row = document.createElement('div');
  row.className = 'portrait-control-row';

  const playBtn = document.createElement('button');
  playBtn.textContent = 'Pause';
  playBtn.disabled = true;

  const replayBtn = document.createElement('button');
  replayBtn.textContent = 'Replay';
  replayBtn.disabled = true;

  const timeline = createAnimationTimeline();

  const seekInput = document.createElement('input');
  seekInput.type = 'range';
  seekInput.ariaLabel = 'Timeline progress';
  seekInput.min = '0';
  seekInput.max = String(timeline.duration);
  seekInput.step = '0.02';
  seekInput.value = '0';
  seekInput.disabled = true;

  const timeLabel = document.createElement('span');
  timeLabel.className = 'portrait-time';
  timeLabel.textContent = `00:00 / ${formatClock(timeline.duration)}`;

  let qualityIndex = QUALITY_ORDER.indexOf(detectInitialQuality());
  const qualityBtn = document.createElement('button');
  qualityBtn.textContent =
    PORTRAIT_QUALITY_PRESETS[QUALITY_ORDER[qualityIndex]].label;
  qualityBtn.disabled = true;

  const mainMusicBtn = document.getElementById('music');
  const musicBtn = document.createElement('button');
  musicBtn.textContent = mainMusicBtn?.textContent || 'Music: Off';
  musicBtn.onclick = () => {
    mainMusicBtn?.click();
    window.setTimeout(() => {
      musicBtn.textContent = mainMusicBtn?.textContent || 'Music: Off';
    }, 30);
  };

  const fsBtn = document.createElement('button');
  fsBtn.textContent = 'Fullscreen';
  fsBtn.setAttribute('aria-label', 'Toggle fullscreen');
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
  }

  row.append(
    playBtn,
    replayBtn,
    seekInput,
    timeLabel,
    musicBtn,
    qualityBtn,
    fsBtn
  );
  controls.append(statusEl, row);
  root.append(canvas, header, loader, endRestartBtn, controls);
  container.appendChild(root);

  let cleanupScene: (() => void) | null = null;
  let disposed = false;

  void (async () => {
    try {
      const highPreset = PORTRAIT_QUALITY_PRESETS.high;
      const [sampled, portraitSurface] = await Promise.all([
        sampleReferencePortrait(
          '/portrait-ref.jpg',
          highPreset.portraitCount,
          signal
        ),
        createPortraitSurface('/portrait-ref.jpg', signal),
      ]);
      if (signal.aborted || disposed) {
        portraitSurface.dispose();
        return;
      }

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.setClearColor(0x05010c, 1);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x060212);
      scene.fog = new THREE.FogExp2(0x060212, 0.045);

      const cameraCtrl = createCameraController(canvas);
      const post = createPostProcessing(renderer, scene, cameraCtrl.camera);

      // Build modular 3D portrait systems
      const floating = createFloatingParticlesSystem(highPreset.floatingCount);
      const hairStrands = createHairStrandsSystem(highPreset.hairParticleCount);
      const portraitParticles = createPortraitParticleSystem(sampled);
      const faceGeo = createFaceGeometrySystem(sampled.constellationNodes);
      const lightTrails = createLightTrailsSystem();

      scene.add(floating.points);
      scene.add(portraitSurface.mesh);
      scene.add(hairStrands.group);
      scene.add(portraitParticles.points);
      scene.add(faceGeo.group);
      scene.add(lightTrails.group);

      let currentDpr = 1;
      let currentPreset = PORTRAIT_QUALITY_PRESETS[QUALITY_ORDER[qualityIndex]];

      const applyQualityPreset = (presetKey: PortraitQualityKey) => {
        currentPreset = PORTRAIT_QUALITY_PRESETS[presetKey];
        portraitParticles.setDrawCount(
          currentPreset.portraitCount,
          currentPreset.pointSizeMultiplier
        );
        hairStrands.setParticleCount(currentPreset.hairParticleCount);
        floating.setDrawCount(currentPreset.floatingCount);
        qualityBtn.textContent = currentPreset.label;
        resize();
      };

      const resize = () => {
        if (disposed) return;
        const w = Math.max(1, canvas.clientWidth);
        const h = Math.max(1, canvas.clientHeight);
        currentDpr = Math.min(
          window.devicePixelRatio || 1,
          currentPreset.maxDpr
        );
        renderer.setPixelRatio(currentDpr);
        renderer.setSize(w, h, false);
        cameraCtrl.resize(w, h);
        post.resize(w, h, currentDpr);
      };

      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
      applyQualityPreset(QUALITY_ORDER[qualityIndex]);

      // Pointer repulsion tracking
      const pointer = new THREE.Vector2();
      let pointerActive = false;
      let pointerStrength = 0;

      const onPointerMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        pointer.set(
          ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
          1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2
        );
        pointerActive = true;
      };
      const onPointerLeave = () => {
        pointerActive = false;
      };

      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerdown', onPointerMove);
      canvas.addEventListener('pointerleave', onPointerLeave);
      canvas.addEventListener('pointerup', onPointerLeave);
      canvas.addEventListener('pointercancel', onPointerLeave);

      // UI controls
      playBtn.onclick = () => {
        timeline.togglePlay();
        playBtn.textContent = timeline.isPlaying ? 'Pause' : 'Play';
      };

      replayBtn.onclick = () => {
        timeline.replay();
        cameraCtrl.reset();
        endRestartBtn.hidden = true;
        playBtn.textContent = 'Pause';
      };

      endRestartBtn.onclick = () => {
        timeline.replay();
        cameraCtrl.reset();
        endRestartBtn.hidden = true;
        playBtn.textContent = 'Pause';
      };

      seekInput.oninput = () => {
        timeline.seek(Number(seekInput.value));
        playBtn.textContent = timeline.isPlaying ? 'Pause' : 'Play';
      };

      qualityBtn.onclick = () => {
        qualityIndex = (qualityIndex + 1) % QUALITY_ORDER.length;
        applyQualityPreset(QUALITY_ORDER[qualityIndex]);
      };

      fsBtn.onclick = async () => {
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          } else {
            await root.requestFullscreen();
          }
        } catch {
          // Ignore if fullscreen is blocked
        }
      };

      loader.remove();
      playBtn.disabled = false;
      replayBtn.disabled = false;
      seekInput.disabled = false;
      qualityBtn.disabled = false;

      let lastNow = performance.now();
      let fpsStart = lastNow;
      let frameCount = 0;
      let fps = 0;
      let lastUiUpdate = 0;
      let lowFpsStreak = 0;

      renderer.setAnimationLoop((now: number) => {
        if (disposed) return;

        const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;

        const state = timeline.step(dt);
        cameraCtrl.update(state, dt);

        pointerStrength +=
          (Number(pointerActive) - pointerStrength) * (1 - Math.exp(-dt * 8));

        const aspect = cameraCtrl.camera.aspect;
        floating.update(state, currentDpr);
        portraitSurface.update(state);
        hairStrands.update(state, currentDpr);
        portraitParticles.update(
          state,
          currentDpr,
          aspect,
          pointer,
          pointerStrength
        );
        faceGeo.update(state, currentDpr);
        lightTrails.update(state, currentDpr);

        post.render();

        frameCount++;
        if (now - fpsStart >= 1000) {
          fps = Math.round((frameCount * 1000) / (now - fpsStart));
          frameCount = 0;
          fpsStart = now;

          // Adaptive mobile/desktop performance guard
          if (fps < 48 && qualityIndex < QUALITY_ORDER.length - 1) {
            lowFpsStreak++;
            if (lowFpsStreak >= 2) {
              lowFpsStreak = 0;
              qualityIndex++;
              applyQualityPreset(QUALITY_ORDER[qualityIndex]);
            }
          } else {
            lowFpsStreak = 0;
          }
        }

        if (now - lastUiUpdate >= 70) {
          lastUiUpdate = now;

          // Playful suspense -> subtle tease -> light flirty reveal for Apoorva
          let nextTitle = 'Wait for it…';
          if (state.time >= 24.4) {
            nextTitle = "Even the stars couldn't stop staring, Apoorva.";
            if (document.title !== 'Apoorva ✨') {
              document.title = 'Apoorva ✨';
            }
          } else if (state.time >= 16.5) {
            nextTitle = 'Recognize that smile yet?';
          }
          if (headerTitle.textContent !== nextTitle) {
            headerTitle.textContent = nextTitle;
          }

          seekInput.value = String(state.time);
          timeLabel.textContent = `${formatClock(state.time)} / ${formatClock(
            timeline.duration
          )}`;
          playBtn.textContent = timeline.isPlaying ? 'Pause' : 'Play';
          if (mainMusicBtn) {
            musicBtn.textContent = mainMusicBtn.textContent || 'Music: Off';
          }

          // Show floating restart button once the 30s animation finishes (and controls are hidden)
          const finished = state.time >= timeline.duration - 0.15;
          endRestartBtn.hidden = !finished || !controls.hidden;

          statusEl.textContent = `${currentPreset.label.toUpperCase()} · ${fps} FPS · DRAG TO ORBIT`;
        }
      });

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'r' || e.key === 'R') {
          timeline.replay();
          cameraCtrl.reset();
          endRestartBtn.hidden = true;
        } else if (e.key === ' ') {
          e.preventDefault();
          timeline.togglePlay();
        } else if (e.key === 'h' || e.key === 'H') {
          controls.hidden = !controls.hidden;
        }
      };
      window.addEventListener('keydown', onKeyDown);

      cleanupScene = () => {
        renderer.setAnimationLoop(null);
        resizeObserver.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerdown', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('pointerup', onPointerLeave);
        canvas.removeEventListener('pointercancel', onPointerLeave);

        floating.dispose();
        portraitSurface.dispose();
        hairStrands.dispose();
        portraitParticles.dispose();
        faceGeo.dispose();
        lightTrails.dispose();
        cameraCtrl.dispose();
        post.dispose();
        renderer.dispose();
      };
    } catch (err) {
      if (!signal.aborted && !disposed) {
        loader.innerHTML = `<h2>Could not initialize portrait</h2><p>${
          err instanceof Error ? err.message : String(err)
        }</p>`;
      }
    }
  })();

  return {
    dispose() {
      disposed = true;
      abortController.abort();
      cleanupScene?.();
      cleanupScene = null;
      root.remove();
    },
  };
}
