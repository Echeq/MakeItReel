// Manifest contract for the engine — see docs/ARCHITECTURE.md.
//
// The manifest is deliberately NOT a port: it is a validated data contract, not
// an interchangeable implementation. This file re-exports the canonical shapes
// owned today by the stickman-2d pack so the tree keeps exactly one definition.

export type {
  Manifest,
  Beat,
  Word,
  CastMember,
  Prop,
  Shot,
  Action,
  Dir,
} from "../../../.opencode/skills/stickman-2d/templates/lib/manifest";
