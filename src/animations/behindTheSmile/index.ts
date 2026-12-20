import { EngineHost } from '../../engine';
import { ENGINE_CONSTANTS } from '../../constants';
import type { StoryInstance } from '../../engine/story/storyRunner';
import '../../engine/story/story.css';
import { createSmileParticles } from './particles';
import { SMILE_CHAPTERS } from './story';
import './smile.css';

const formatTime = (t: number) =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Self-contained cinematic player reusing the shared .cinema story controller. */
export function createBehindTheSmile(container: HTMLElement): StoryInstance {
  const config = ENGINE_CONSTANTS.behindTheSmile;
  const ui = config.ui;
  const abort = new AbortController();
  const { signal } = abort;
  const oldTitle = document.title;
  document.title = 'Behind the Smile · Particle Cinema';
  document.body.classList.add('behind-the-smile-active');

  const root = document.createElement('main');
  root.className = 'cinema';

  const view = document.createElement('div');
  view.className = 'stage smile-viewport';
  view.setAttribute('aria-label', 'Behind the Smile 3D particle animation');

  const header = document.createElement('header');
  header.className = 'cinema-header';
  header.hidden = !ui.showHeader;
  header.innerHTML = `
    <div>
      <p class="eyebrow">A STUDY IN UNSPOKEN THINGS</p>
      <h1>Behind the Smile</h1>
    </div>
  `;

  const caption = document.createElement('div');
  caption.className = 'caption';
  caption.hidden = !ui.showCaptions;
  const capEyebrow = document.createElement('p');
  capEyebrow.className = 'eyebrow';
  const capLine = document.createElement('p');
  capLine.className = 'line';
  const capSub = document.createElement('p');
  capSub.className = 'sub';
  caption.append(capEyebrow, capLine, capSub);

  const loader = document.createElement('div');
  loader.className = 'overlay';
  loader.setAttribute('role', 'status');
  loader.innerHTML = `<div class="loader"></div><p>Gathering the unspoken…</p>`;

  const tapCue = document.createElement('div');
  tapCue.className = 'smile-tap-cue';
  tapCue.setAttribute('aria-hidden', 'true');
  tapCue.innerHTML = `
    <div class="smile-tap-orb">
      <span class="smile-tap-ring"></span>
      <span class="smile-tap-ring"></span>
      <span class="smile-tap-ring"></span>
      <div class="smile-tap-core">
        <span class="smile-eq-bar"></span>
        <span class="smile-eq-bar"></span>
        <span class="smile-eq-bar"></span>
      </div>
    </div>
    <p class="smile-tap-label">tap to begin with sound</p>
  `;

  const controls = document.createElement('footer');
  controls.className = 'controls';
  controls.hidden = !ui.showControls;

  const status = document.createElement('div');
  status.className = 'status';
  status.hidden = !ui.showStatus;
  status.textContent = `${config.qualityCounts[0].toLocaleString()} PARTICLES · THREE.JS · 0 FPS`;

  const row = document.createElement('div');
  row.className = 'control-row';

  const playBtn = document.createElement('button');
  playBtn.textContent = 'Pause';
  playBtn.hidden = !ui.showPlay;

  const replayBtn = document.createElement('button');
  replayBtn.textContent = 'Replay';
  replayBtn.hidden = !ui.showReplay;

  const seekInput = document.createElement('input');
  seekInput.type = 'range';
  seekInput.ariaLabel = 'Story progress';
  seekInput.min = '0';
  seekInput.max = String(config.scenes.end);
  seekInput.step = '0.05';
  seekInput.value = '0';
  seekInput.hidden = !ui.showTimeline;

  const timeSpan = document.createElement('span');
  timeSpan.className = 'time';
  timeSpan.hidden = !ui.showTime;
  timeSpan.textContent = `00:00 / ${formatTime(config.scenes.end)}`;

  const qualityBtn = document.createElement('button');
  qualityBtn.textContent = 'High';
  qualityBtn.hidden = !ui.showQuality;

  const fsBtn = document.createElement('button');
  fsBtn.textContent = '⛶';
  fsBtn.setAttribute('aria-label', 'Toggle fullscreen');
  fsBtn.hidden = !ui.showFullscreen || !document.fullscreenEnabled;

  row.append(playBtn, replayBtn, seekInput, timeSpan, qualityBtn, fsBtn);
  controls.append(status, row);
  root.append(view, header, caption, tapCue, loader, controls);
  container.append(root);

  const audio = new Audio();
  audio.preservesPitch = true;
  const speedAt = (seconds: number) => {
    const { hands, returnToEyes } = config.scenes;
    // Ease over the first and last 0.7 seconds of the middle section.
    const edge = Math.min(seconds - hands, returnToEyes - seconds);
    const x = Math.max(0, Math.min(1, edge / 0.7));
    const blend = x * x * (3 - 2 * x);
    const speed = config.playbackSpeed * (1 + (config.handsAndLipsSpeed - 1) * blend);
    return Math.max(0.25, Math.min(4, speed));
  };
  const syncRate = () => {
    const rate = speedAt(time);
    if (Math.abs(audio.playbackRate - rate) > 0.00001) audio.playbackRate = rate;
  };
  audio.preload = 'metadata';
  audio.volume = config.musicVolume;
  let audioReady = false;
  let audioLoading = false;
  let paused = false;
  let time = 0;
  let baseTime = 0;
  let baseNow = performance.now();
  let disposed = false;
  let lastChapter = -1;
  let qualityIndex = matchMedia('(pointer: coarse)').matches ? 1 : 0;
  let bestFps = 60;
  let slowSamples = 0;
  let host: EngineHost | null = null;
  let particles: ReturnType<typeof createSmileParticles> | null = null;

  const resetAnchor = () => {
    baseTime = time;
    baseNow = performance.now();
  };
  const updatePlay = () => {
    playBtn.textContent = paused ? 'Play' : 'Pause';
  };
  const pause = () => {
    paused = true;
    audio.pause();
    updatePlay();
    resetAnchor();
  };
  const seek = (next: number) => {
    const limit = audioReady
      ? Math.min(config.scenes.end, audio.duration - config.musicStartTime)
      : config.scenes.end;
    time = Math.min(limit, Math.max(0, next));
    if (audioReady) {
      audio.currentTime = Math.min(config.musicStartTime + time, audio.duration);
      syncRate();
    }
    resetAnchor();
  };
  const resume = async () => {
    if (time >= config.scenes.end) seek(0);
    paused = false;
    resetAnchor();
    updatePlay();
    if (audioReady) {
      try {
        audio.currentTime = Math.min(config.musicStartTime + time, audio.duration);
        syncRate();
        await audio.play();
      } catch {
        // Browser blocked autoplay with sound — keep playing visually until first user gesture unlocks audio.
        resetAnchor();
      }
    }
  };
  const updateClock = () => {
    if (!paused) {
      if (audioReady && !audio.paused) {
        time = Math.max(0, audio.currentTime - config.musicStartTime);
        syncRate();
        resetAnchor();
      } else {
        const now = performance.now();
        time = baseTime + (now - baseNow) / 1000 * speedAt(baseTime);
        baseTime = time;
        baseNow = now;
      }
      time = Math.min(config.scenes.end, time);
      if (time >= config.scenes.end) pause();
    }
    return time;
  };
  const applyQuality = () => {
    particles?.setCount(config.qualityCounts[qualityIndex]);
    qualityBtn.textContent = ['High', 'Balanced', 'Low'][qualityIndex];
  };

  let hideTimer: number | undefined;
  const clearHideTimer = () => {
    if (hideTimer !== undefined) {
      window.clearTimeout(hideTimer);
      hideTimer = undefined;
    }
  };
  const scheduleAutoHide = () => {
    clearHideTimer();
    hideTimer = window.setTimeout(() => {
      controls.hidden = true;
      hideTimer = undefined;
    }, 3000);
  };
  const showControls = () => {
    controls.hidden = false;
    scheduleAutoHide();
  };
  const hideControls = () => {
    controls.hidden = true;
    clearHideTimer();
  };
  const toggleControls = () => {
    if (controls.hidden) showControls();
    else hideControls();
  };

  view.addEventListener('click', toggleControls, { signal });
  controls.addEventListener('pointerdown', scheduleAutoHide, { signal });
  controls.addEventListener('input', scheduleAutoHide, { signal });
  if (!controls.hidden) scheduleAutoHide();

  playBtn.addEventListener('click', () => {
    if (paused) void resume();
    else pause();
  }, { signal });
  replayBtn.addEventListener('click', () => {
    seek(0);
    void resume();
  }, { signal });
  seekInput.addEventListener('input', () => seek(Number(seekInput.value)), { signal });
  qualityBtn.addEventListener('click', () => {
    qualityIndex = (qualityIndex + 1) % 3;
    applyQuality();
  }, { signal });
  fsBtn.addEventListener('click', () => {
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : root.requestFullscreen();
    void request.catch(() => {});
  }, { signal });

  const hideTapCue = () => {
    tapCue.classList.add('is-hidden');
  };

  const unlockAudio = () => {
    hideTapCue();
    if (!paused && audioReady && audio.paused) {
      audio.currentTime = Math.min(config.musicStartTime + time, audio.duration);
      syncRate();
      void audio.play().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlockAudio, { signal, capture: true });
  window.addEventListener('keydown', unlockAudio, { signal, capture: true });

  audio.addEventListener('loadedmetadata', () => {
    audioLoading = false;
    if (!Number.isFinite(audio.duration) || audio.duration <= config.musicStartTime) {
      audioReady = false;
      hideTapCue();
      return;
    }
    audioReady = true;
    resetAnchor();
    if (!paused) {
      audio.currentTime = Math.min(config.musicStartTime + time, audio.duration);
      syncRate();
      void audio.play().then(hideTapCue).catch(() => {
        resetAnchor();
      });
    }
  }, { signal });
  audio.addEventListener('ended', pause, { signal });
  audio.addEventListener('error', () => {
    audioLoading = false;
    audioReady = false;
    resetAnchor();
  }, { signal });

  document.addEventListener('keydown', (event) => {
    if (event.code === 'KeyD') {
      toggleControls();
      return;
    }
    if (event.code !== 'Space' || /INPUT|BUTTON/.test((event.target as HTMLElement)?.tagName)) {
      return;
    }
    event.preventDefault();
    if (paused) void resume();
    else pause();
  }, { signal });

  const initialize = window.setTimeout(() => {
    if (disposed) return;
    try {
      particles = createSmileParticles(config, updateClock, () => false);
      host = new EngineHost(view, {
        ...ENGINE_CONSTANTS,
        autoRotate: false,
        cursorRepulsion: false,
        cameraFov: 34,
        cameraPosition: [0, 0.3, 7.6],
        cameraTarget: [0, 0.3, 0],
        cinematicGlow: config.bloomIntensity,
        bloomThreshold: config.bloomThreshold,
        bloomRadius: 0.28,
        quality: 'high',
        maxPixelRatio: { low: 0.85, medium: 1.25, high: 1.75 },
        minAdaptivePixelRatio: 0.85,
        fpsDropThreshold: 50,
        onFps(fps) {
          bestFps = Math.max(bestFps, Math.min(config.targetFps, fps));
          status.textContent = `${config.qualityCounts[qualityIndex].toLocaleString()} PARTICLES · THREE.JS · ${fps} FPS`;
          if (!paused && fps < Math.min(50, bestFps * 0.7)) slowSamples++;
          else slowSamples = 0;
          if (slowSamples >= 3 && qualityIndex < 2) {
            qualityIndex++;
            applyQuality();
            slowSamples = 0;
          }
        },
      });
      host.controls.enabled = false;
      host.renderer.domElement.setAttribute(
        'aria-label',
        'Two eyes assembled from fine procedural particles, followed by hands, lips and tears'
      );
      host.renderer.domElement.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault();
          pause();
        },
        { signal }
      );

      const system = particles;
      const engine = host;
      const originalUpdate = system.animation.update;
      system.animation.update = (frame) => {
        originalUpdate(frame);
        const state = system.timeline.state;
        const t = state.time;
        const aspect = frame.viewport.aspect;
        const lipFocus =
          state.to === 2 ? state.morph : state.from === 2 ? 1 - state.morph : 0;
        const eyeFocus =
          state.chapter === 0
            ? 1
            : state.to === 0
              ? state.morph
              : state.from === 0
                ? 1 - state.morph
                : 0;
        const widthFit =
          (4.84 - 0.88 * eyeFocus - lipFocus * 2.27) /
          (2 * Math.tan((34 * Math.PI) / 360) * aspect);
        const distance = Math.max(
          5.33 - 0.61 * eyeFocus - lipFocus * 2.18,
          widthFit
        );
        const targetY = 0.14 * (1 - lipFocus) + 0.04 * eyeFocus + 0.015 * lipFocus;
        engine.camera.position.set(
          Math.sin(t * 0.13) * 0.14 * config.cameraMotion,
          targetY + Math.sin(t * 0.09) * 0.045,
          distance - Math.sin(t * 0.055) * 0.18 * config.cameraMotion
        );
        engine.camera.lookAt(0, targetY, 0.1);
        system.animation.group.rotation.set(0, -0.105 * eyeFocus, -0.062 * eyeFocus);

        const chapter = state.chapter;
        if (chapter !== lastChapter) {
          const copy = SMILE_CHAPTERS[chapter];
          capEyebrow.textContent = `${copy.number} / 04 · ${['THE EYES', 'THE REQUEST', 'THE SMILE', 'THE UNSPOKEN'][chapter]}`;
          capLine.textContent = copy.title;
          capSub.textContent = copy.line;
          lastChapter = chapter;
        }
        timeSpan.textContent = `${formatTime(time)} / ${formatTime(config.scenes.end)}`;
        seekInput.value = String(time);
      };

      applyQuality();
      engine.mount(system.animation);
      resetAnchor();
      loader.remove();
      if (config.musicPath) {
        audioLoading = true;
        audio.src = config.musicPath;
        audio.load();
      }
    } catch (error) {
      host?.dispose();
      if (!host) particles?.animation.dispose();
      loader.innerHTML = '<h2>Unable to start the particle renderer</h2><p>This experience needs WebGL.</p>';
      console.error('Behind the Smile initialization failed', error);
    }
  }, 50);

  return {
    dispose() {
      disposed = true;
      clearTimeout(initialize);
      clearHideTimer();
      abort.abort();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (host) {
        for (const pass of host.composer.passes) pass.dispose();
        host.dispose();
      } else {
        particles?.animation.dispose();
      }
      host = null;
      particles = null;
      root.remove();
      document.body.classList.remove('behind-the-smile-active');
      document.title = oldTitle;
    },
  };
}
