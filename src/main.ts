import './style.css';
import { ENGINE_CONSTANTS, AnimationId } from './constants';
import { EngineHost } from './engine';
import { ANIMATION_REGISTRY } from './animations/registry';

// ========================================
// DOM HELPER
// ========================================

function get<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const app = get<HTMLDivElement>('app');
const assembleButton = get<HTMLButtonElement>('assemble');
const disassembleButton = get<HTMLButtonElement>('disassemble');
const musicButton = get<HTMLButtonElement>('music');
const fullscreenButton = get<HTMLButtonElement>('fullscreen');
const fpsLabel = get<HTMLElement>('fps');

// ========================================
// ENGINE INITIALIZATION & ACTIVE ANIMATION
// ========================================

void ANIMATION_REGISTRY[ENGINE_CONSTANTS.activeAnimation]().then((selected) => {
  if (selected.kind === 'story') {
    selected.mount(app);
    return;
  }

  const engine = new EngineHost(app, {
    ...ENGINE_CONSTANTS,
    onFps: (fps, drawCalls) => {
      fpsLabel.textContent = `${fps} FPS · ${drawCalls} draw calls`;
    },
  });

  // Trigger whichever scene animation is selected in src/constants.ts
  engine.mount(selected.create());

  // ========================================
  // ASSEMBLE / DISASSEMBLE ACTIONS
  // ========================================

  assembleButton.onclick = () => {
    engine.setFormationTarget(1);
    assembleButton.classList.add('active');
    disassembleButton.classList.remove('active');
  };

  disassembleButton.onclick = () => {
    engine.setFormationTarget(0);
    disassembleButton.classList.add('active');
    assembleButton.classList.remove('active');
  };
});

// ========================================
// BACKGROUND MUSIC (Raabta)
// ========================================

// This cinema owns its audio clock; all previous animations keep their player.
if ((ENGINE_CONSTANTS.activeAnimation as AnimationId) !== AnimationId.BehindTheSmile) {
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

  void startMusic();

  const unlockAudioOnFirstGesture = () => {
    void startMusic();
    window.removeEventListener('pointerdown', unlockAudioOnFirstGesture, true);
    window.removeEventListener('touchstart', unlockAudioOnFirstGesture, true);
    window.removeEventListener('keydown', unlockAudioOnFirstGesture, true);
    window.removeEventListener('click', unlockAudioOnFirstGesture, true);
  };

  window.addEventListener('pointerdown', unlockAudioOnFirstGesture, {
    capture: true,
    once: true,
  });
  window.addEventListener('touchstart', unlockAudioOnFirstGesture, {
    capture: true,
    once: true,
  });
  window.addEventListener('keydown', unlockAudioOnFirstGesture, {
    capture: true,
    once: true,
  });
  window.addEventListener('click', unlockAudioOnFirstGesture, {
    capture: true,
    once: true,
  });
}

// ========================================
// FULLSCREEN
// ========================================

if (!document.fullscreenEnabled) {
  fullscreenButton.hidden = true;
} else {
  fullscreenButton.onclick = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn('Fullscreen unavailable', error);
    }
  };

  document.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement
      ? 'Exit fullscreen'
      : 'Fullscreen';
  });
}
