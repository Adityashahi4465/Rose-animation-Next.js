import { ENGINE_CONSTANTS } from '../../constants';
import './story.css';
import { createCinema, type CinemaEngine, type Playback } from './engine';
import {
  STORY_QUALITY,
  type StoryDefinition,
  type TargetCollection,
} from './types';

export interface StoryInstance {
  dispose(): void;
}

const formatTime = (seconds: number) =>
  `00:${String(Math.floor(seconds)).padStart(2, '0')}`;

/**
 * Shared story stage runner: creates the cinema canvas, captions, and playback controls,
 * delegating shape generation to the story's own `buildTargets`.
 */
export function mountStory(
  container: HTMLElement,
  story: StoryDefinition,
  buildTargets: (hand?: Int16Array) => TargetCollection
): StoryInstance {
  const controller = new AbortController();
  let engine: CinemaEngine | null = null;
  let currentQuality = 0;

  // Hide rose-mode chrome so the story owns the full viewport
  document.querySelector<HTMLElement>('.heading')?.style.setProperty('display', 'none');
  document.querySelector<HTMLElement>('.top-actions')?.style.setProperty('display', 'none');
  document.querySelector<HTMLElement>('.footer')?.style.setProperty('display', 'none');

  const root = document.createElement('main');
  root.className = 'cinema';

  const canvas = document.createElement('canvas');
  canvas.className = 'stage';
  canvas.setAttribute('aria-label', `${story.title} 3D particle animation`);

  const header = document.createElement('header');
  header.className = 'cinema-header';
  header.innerHTML = `
    <div>
      <p class="eyebrow">UNSPOKEN / PARTICLE CINEMA</p>
      <h1>${story.title}</h1>
    </div>
  `;

  const caption = document.createElement('div');
  caption.className = 'caption';
  caption.hidden = true;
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
  loader.innerHTML = `<div class="loader"></div><p>Assembling the stars…</p>`;

  const controls = document.createElement('footer');
  controls.className = 'controls';

  const status = document.createElement('div');
  status.className = 'status';
  status.textContent = `${STORY_QUALITY[0].count.toLocaleString()} PARTICLES · THREE.JS · 0 FPS`;

  const row = document.createElement('div');
  row.className = 'control-row';

  const playBtn = document.createElement('button');
  playBtn.textContent = 'Pause';
  playBtn.disabled = true;

  const replayBtn = document.createElement('button');
  replayBtn.textContent = 'Replay';
  replayBtn.disabled = true;

  const chapterSeconds = ENGINE_CONSTANTS.storyChapterSeconds;
  const totalSeconds = chapterSeconds * story.scenes.length;

  const seekInput = document.createElement('input');
  seekInput.type = 'range';
  seekInput.ariaLabel = 'Story progress';
  seekInput.min = '0';
  seekInput.max = String(totalSeconds);
  seekInput.step = '0.01';
  seekInput.value = '0';
  seekInput.disabled = true;

  const timeSpan = document.createElement('span');
  timeSpan.className = 'time';
  timeSpan.textContent = `00:00 / ${formatTime(totalSeconds)}`;

  const qualityBtn = document.createElement('button');
  qualityBtn.textContent = STORY_QUALITY[0].name;
  qualityBtn.disabled = true;

  const fsBtn = document.createElement('button');
  fsBtn.textContent = '⛶';
  fsBtn.setAttribute('aria-label', 'Toggle fullscreen');

  row.append(playBtn, replayBtn, seekInput, timeSpan, qualityBtn, fsBtn);
  controls.append(status, row);
  root.append(canvas, header, caption, loader, controls);
  container.appendChild(root);

  function onUpdate(state: Playback) {
    currentQuality = state.quality;
    const index = Math.min(
      story.scenes.length - 1,
      Math.floor(state.time / chapterSeconds)
    );
    const chapter = story.scenes[index];
    const local = state.time - index * chapterSeconds;

    caption.style.opacity = String(
      0.25 + 0.75 * Math.min(1, Math.max(0, (local - 0.35) / 1.1))
    );
    capEyebrow.textContent = `0${index + 1} / 05 · ${chapter[1]}`;
    capLine.textContent = chapter[2];
    capSub.textContent = chapter[3];
    capSub.hidden = !chapter[3];

    playBtn.textContent = state.playing ? 'Pause' : 'Play';
    seekInput.value = String(state.time);
    timeSpan.textContent = `${formatTime(state.time)} / ${formatTime(totalSeconds)}`;
    qualityBtn.textContent = STORY_QUALITY[state.quality].name;
    status.textContent = `${STORY_QUALITY[state.quality].count.toLocaleString()} PARTICLES · THREE.JS · ${state.fps} FPS`;
  }

  playBtn.onclick = () => engine?.play();
  replayBtn.onclick = () => engine?.replay();
  seekInput.oninput = () => engine?.seek(Number(seekInput.value));
  qualityBtn.onclick = () =>
    engine?.quality((currentQuality + 1) % STORY_QUALITY.length);
  fsBtn.onclick = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await root.requestFullscreen();
      }
    } catch {
      // Ignore if fullscreen is unavailable
    }
  };

  void (async () => {
    try {
      const instance = await createCinema(
        canvas,
        story,
        buildTargets,
        onUpdate,
        controller.signal
      );
      if (controller.signal.aborted) {
        instance.dispose();
        return;
      }
      engine = instance;
      loader.remove();
      caption.hidden = false;
      playBtn.disabled = false;
      replayBtn.disabled = false;
      seekInput.disabled = false;
      qualityBtn.disabled = false;
    } catch (error) {
      if (!controller.signal.aborted) {
        loader.innerHTML = `<h2>Unable to start the 3D renderer</h2><p>${
          error instanceof Error ? error.message : String(error)
        }</p>`;
      }
    }
  })();

  return {
    dispose() {
      controller.abort();
      engine?.dispose();
      engine = null;
      root.remove();
    },
  };
}
