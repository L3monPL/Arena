/** KONTRAKTY modułów klienta. main.ts łączy je w pętlę gry. */
import type { Camera, Scene } from 'three';
import type { BotLevel } from '../shared/config';
import type { Style } from '../shared/style';
import type { GameEvent, GameMap, InputCmd, Snapshot } from '../shared/types';

export type Quality = 'low' | 'medium' | 'high';

/** Stan do narysowania w tej klatce: wrogowie interpolowani, własny gracz z predykcji. */
export interface RenderView extends Snapshot {
  selfId: string | null;
  /** Gracz w centrum kamery: własny albo oglądany po odpadnięciu. Ustawia main.ts przed modułami. */
  focusId: string | null;
}

export interface Session {
  readonly mode: 'offline' | 'online';
  /** Wywoływane co klatkę; sesja sama próbkuje wejście stałym krokiem TICK_DT. */
  update(dt: number, sample: () => InputCmd): void;
  /**
   * null do pierwszego snapshotu. Zwraca co klatkę TE SAME, mutowane obiekty:
   * do porównań z poprzednią klatką kopiuj wartości, nie referencje.
   */
  view(): RenderView | null;
  /** Zdarzenia od ostatniego wywołania, w chwili, gdy należy je pokazać. */
  drainEvents(): GameEvent[];
  readonly pingMs: number;
  onClose: ((reason: string) => void) | null;
  close(): void;
}

export interface WorldRenderer {
  readonly scene: Scene;
  readonly camera: Camera;
  /** Punkt na środku widoku; y = wysokość gracza w powietrzu. Działa od razu, więc wywołaj przed screenToGround i worldToScreen. */
  setFocus(x: number, z: number, y?: number): void;
  shake(amount: number): void;
  /** Piksele CSS -> punkt na płaszczyźnie y=height. */
  screenToGround(px: number, py: number, height?: number): { x: number; z: number };
  worldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean };
  setQuality(q: Quality): void;
  render(dt: number): void;
  dispose(): void;
}
export type CreateWorldRenderer = (canvas: HTMLCanvasElement, map: GameMap, q: Quality) => WorldRenderer;

export interface EntityLayer {
  /** Rysuje raz wszystkie rodzaje obiektów i efektów, żeby shadery nie kompilowały się w trakcie walki. */
  warm(view: RenderView, draw: () => void): void;
  update(view: RenderView, dt: number): void;
  handleEvent(ev: GameEvent, view: RenderView): void;
  setQuality(q: Quality): void;
  clear(): void;
  dispose(): void;
}
export type CreateEntityLayer = (scene: Scene, map: GameMap, q: Quality) => EntityLayer;

export interface StartOptions { mode: 'offline' | 'online'; name: string; skin: number; style: Style; bots: number; level: BotLevel; serverUrl: string }
export interface Settings { quality: Quality; volume: number }
export interface GameUI {
  onStart: ((o: StartOptions) => void) | null;
  onLeave: (() => void) | null;
  /** Wyjście z bieżącej gry i od razu nowa z tymi samymi opcjami. */
  onRestart: (() => void) | null;
  /** Po odpadnięciu: kogo ogląda gracz; null = nikogo (kamera na sobie). */
  readonly watchId: string | null;
  onSettings: ((s: Settings) => void) | null;
  readonly settings: Settings;
  /** true, gdy menu lub pauza przejmuje wejście. */
  readonly blocksInput: boolean;
  showMenu(message?: string): void;
  showGame(): void;
  update(view: RenderView, dt: number, pingMs: number, project: WorldRenderer['worldToScreen']): void;
  handleEvent(ev: GameEvent, view: RenderView): void;
}
export type CreateUI = (root: HTMLElement, map: GameMap) => GameUI;

export interface InputController {
  /** Celownik w pikselach CSS. */
  readonly pointer: { x: number; y: number };
  /** Zwraca stan i zeruje zbocza. seq ustawia sesja. */
  sample(self: { x: number; z: number }, toGround: WorldRenderer['screenToGround']): InputCmd;
  setEnabled(on: boolean): void;
  dispose(): void;
}
export type CreateInput = (canvas: HTMLCanvasElement, root: HTMLElement) => InputController;

export interface AudioLayer {
  /** Po pierwszym geście użytkownika. */
  unlock(): void;
  setVolume(v: number): void;
  handleEvent(ev: GameEvent, view: RenderView): void;
  update(view: RenderView | null, dt: number): void;
}
export type CreateAudio = () => AudioLayer;
