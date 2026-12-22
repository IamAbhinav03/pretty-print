/** Types for progress.js, so the app's tests can import it. */
export declare const ESTIMATE_CAP: number;
export declare function plainStage(message: string): string | null;
export type LineRead = { percent: number; stage: string | null; milestone?: boolean } | { layer: number } | { layers: number };
export declare function readLine(line: string): LineRead | null;
export type ProgressSnapshot = { percent: number; stage: string; real: boolean; elapsedMs: number };
export declare function createProgress(options?: { expectedMs?: number; now?: () => number }): {
  feed(line: string): void;
  finish(): void;
  snapshot(): ProgressSnapshot;
};
export declare function estimatePercent(elapsedMs: number, expectedMs: number): number;
export declare function createTiming(options?: { baseMs?: number; perTriangleMs?: number }): {
  expect(triangles: number): number;
  learn(triangles: number, ms: number): void;
  readonly perTriangleMs: number;
};
