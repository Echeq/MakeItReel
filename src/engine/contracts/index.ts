// Barrel for the engine contracts — see docs/ARCHITECTURE.md.
//
// Re-exports the manifest data contract and the four ports. The manifest is
// deliberately NOT a port; it is data that travels through Scene.

export type {
  Manifest,
  Beat,
  Word,
  CastMember,
  Prop,
  Shot,
  Action,
  Dir,
} from "./manifest";

export type {
  RendererPort,
  VoicePort,
  GatePort,
  AssetsPort,
  Scene,
  VoiceResult,
  GateReport,
} from "./ports";
