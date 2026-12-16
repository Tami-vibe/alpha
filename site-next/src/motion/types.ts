import type { gsap } from 'gsap';
import type { ScrollTrigger } from 'gsap/ScrollTrigger';
import type Lenis from 'lenis';

export interface Sprite {
  id: string;
  /** SVG, PNG, WebP, or a transparent data URL. {color} is replaced in inline SVG. */
  src?: string;
  svg?: string;
  /** Optional source rectangle for a sprite in an atlas. */
  frame?: { x: number; y: number; width: number; height: number };
}
export interface SpritePack { sprites: readonly Sprite[]; colors: readonly string[] }
export interface ExplosionPreset {
  quantity: number;
  force: number;
  gravity: number;
  drag: number;
  duration: number;
  size: readonly [number, number];
  /** Radians: 2π is a full radial burst; direction is the cone center. */
  spread: number;
  direction: number;
  rotation: number;
  trails: number;
}
export interface Decoration {
  selector: string;
  sprite?: string;
  pack?: string;
  size?: number;
  /** 0..1 horizontal position. Keep marks in the outer gutters. */
  x?: number;
  y?: number;
  travel?: number;
  rotation?: number;
}
export interface CursorSection {
  pack?: string;
  sprite?: string;
  mode?: 'shape' | 'flow' | 'pixels' | 'off';
  color?: string;
  size?: number;
  radius?: number;
  opacity?: number;
}
export interface CursorConfig {
  enabled?: boolean;
  sections?: Record<string, CursorSection>;
  idleDelay?: number;
  smoothing?: number;
  cellSize?: number;
  maxCells?: number;
  radius?: number;
}
export interface MotionStats {
  running: boolean;
  frames: number;
  meanDrawMs: number;
  p95DrawMs: number;
  maxDrawMs: number;
  meanIntervalMs: number;
  activeCells: number;
  particles: number;
  section: string;
  shape: string;
  color: string;
  crossfadeLayers: number;
  cursorX: number;
  cursorY: number;
  velocity: number;
  reducedMotion: boolean;
  dpr: number;
}
export interface MotionConfig {
  packs?: Record<string, SpritePack>;
  clickPack?: string;
  cursor?: CursorConfig;
  click?: Partial<ExplosionPreset>;
  /** Per-section click collections, also usable via data-motion-pack. */
  sections?: Record<string, string>;
  decorations?: readonly Decoration[];
  maxParticles?: number;
  maxDpr?: number;
  enabled?: boolean;
  seed?: number;
}
export interface MotionDependencies {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  /** Pass an existing instance to avoid a second smooth-scroll loop. */
  lenis?: Lenis | null;
}
export interface MotionController {
  burst(x: number, y: number, pack?: string, preset?: Partial<ExplosionPreset>): void;
  refresh(): void;
  stats(): MotionStats;
  destroy(): void;
}
