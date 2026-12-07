// The four ports of the hexagon — see docs/ARCHITECTURE.md.
//
// Interfaces only, zero behaviour: core knows these shapes, adapters implement
// one concrete tool each. The manifest is deliberately NOT a port; it arrives
// through Scene as a plain validated data contract (see ./manifest).

import type { Manifest, Word } from "./manifest";

export interface RendererPort {
  readonly id: string;
  draw(ctx: CanvasRenderingContext2D, scene: Scene): void;
}

export interface VoicePort {
  readonly id: string;
  synthesize(lines: string[]): Promise<VoiceResult>;
}

export interface GatePort {
  readonly id: string;
  check(video: string): Promise<GateReport>;
}

export interface AssetsPort {
  resolve(name: string): string | null;
}

export interface Scene {
  manifest: Manifest;
  words: Word[];
  frame: number;
  fps: number;
}

export interface VoiceResult {
  wav: string;
  words: Word[];
}

export interface GateReport {
  ok: boolean;
  checks: {
    id: string;
    name: string;
    status: "PASS" | "FAIL" | "SKIP";
    measured: string;
  }[];
}
