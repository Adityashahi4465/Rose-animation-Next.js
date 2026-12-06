import type * as THREE from 'three';

export type DisplayMode = 'solid' | 'particles';
export type QualityLevel = 'low' | 'medium' | 'high';

export interface ViewportInfo {
  width: number;
  height: number;
  aspect: number;
  pixelRatio: number;
}

export interface PointerState {
  x: number;
  y: number;
  strength: number;
}

export interface FrameState {
  elapsed: number;
  delta: number;
  /** 0 = disassembled / dispersed particles, 1 = fully assembled */
  formation: number;
  pointer: PointerState;
  mode: DisplayMode;
  viewport: ViewportInfo;
}

/**
 * Self-contained animation unit.
 * Any animation implementing this interface can run standalone in EngineHost,
 * be composed inside larger animations, or be copied to another project.
 */
export interface SceneAnimation {
  readonly id: string;
  readonly group: THREE.Group;
  update(frame: FrameState): void;
  resize?(viewport: ViewportInfo): void;
  setMode?(mode: DisplayMode): void;
  dispose(): void;
}

export type AnimationFactory<TConfig = void> = (
  config?: TConfig
) => SceneAnimation;
