import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { Quake60 } from "./videos/quake60/Bridge";
import { TOTAL as Q60_TOTAL, FPS as Q60_FPS } from "./videos/quake60/story";
import { NoElevator } from "./videos/no-elevator/Bridge";
import { TOTAL, FPS } from "./videos/no-elevator/story";
import { DimSum } from "./videos/dim-sum/Bridge";
import { TOTAL as DS_TOTAL, FPS as DS_FPS } from "./videos/dim-sum/story";
import { Rome } from "./videos/rome/Bridge";
import { TOTAL as ROME_TOTAL, FPS as ROME_FPS } from "./videos/rome/story";
import { ChoiceReel, durationInFrames } from "./videos/door-test/Video";
import { validateManifest } from "./videos/door-test/lib/manifest";
import manifestJson from "./videos/door-test/manifest.json";
import words from "./videos/door-test/words.json";
import {
  ShortVideo,
  durationInFrames as stickDuration,
} from "./engine/composition/ShortVideo";
import { validateManifest as validateStickManifest } from "../.opencode/skills/stickman-2d/templates/lib/manifest";
import stickManifestJson from "./videos/bottle-pe/manifest.json";
import stickWords from "./videos/bottle-pe/words.json";
import {
  StickReel as MinReel,
  durationInFrames as minDuration,
} from "./videos/bottle-pe-min/Video";
import { validateManifest as validateMinManifest } from "./videos/bottle-pe-min/lib/manifest";
import minManifestJson from "./videos/bottle-pe-min/manifest.json";
import minWords from "./videos/bottle-pe-min/words.json";
import {
  StickReel as LowReel,
  durationInFrames as lowDuration,
} from "./videos/bottle-pe-low/Video";
import { validateManifest as validateLowManifest } from "./videos/bottle-pe-low/lib/manifest";
import lowManifestJson from "./videos/bottle-pe-low/manifest.json";
import lowWords from "./videos/bottle-pe-low/words.json";
import {
  StickReel as McReel,
  durationInFrames as mcDuration,
} from "./videos/bottle-pe-mc/Video";
import { validateManifest as validateMcManifest } from "./videos/bottle-pe-mc/lib/manifest";
import mcManifestJson from "./videos/bottle-pe-mc/manifest.json";
import mcWords from "./videos/bottle-pe-mc/words.json";
import {
  StickReel as ZachReel,
  durationInFrames as zachDuration,
} from "./videos/bottle-pe-zach/Video";
import { validateManifest as validateZachManifest } from "./videos/bottle-pe-zach/lib/manifest";
import zachManifestJson from "./videos/bottle-pe-zach/manifest.json";
import zachWords from "./videos/bottle-pe-zach/words.json";
import {
  StickReel as GraphReel,
  durationInFrames as graphDuration,
} from "./videos/proof-graph/Video";
import { validateManifest as validateGraphManifest } from "./videos/proof-graph/lib/manifest";
import graphManifestJson from "./videos/proof-graph/manifest.json";
import graphWords from "./videos/proof-graph/words.json";
import {
  StickReel as MapReel,
  durationInFrames as mapDuration,
} from "./videos/proof-map-route/Video";
import { validateManifest as validateMapManifest } from "./videos/proof-map-route/lib/manifest";
import mapManifestJson from "./videos/proof-map-route/manifest.json";
import mapWords from "./videos/proof-map-route/words.json";
import {
  StickReel as KurzReel,
  durationInFrames as kurzDuration,
} from "./videos/proof-kurzgesagt/Video";
import { validateManifest as validateKurzManifest } from "./videos/proof-kurzgesagt/lib/manifest";
import kurzManifestJson from "./videos/proof-kurzgesagt/manifest.json";
import kurzWords from "./videos/proof-kurzgesagt/words.json";
import {
  StickReel as BreakReel,
  durationInFrames as breakDuration,
} from "./videos/proof-breakdown/Video";
import { validateManifest as validateBreakManifest } from "./videos/proof-breakdown/lib/manifest";
import breakManifestJson from "./videos/proof-breakdown/manifest.json";
import breakWords from "./videos/proof-breakdown/words.json";
import {
  StickReel as DanReel,
  durationInFrames as danDuration,
} from "./videos/proof-dan-koe/Video";
import { validateManifest as validateDanManifest } from "./videos/proof-dan-koe/lib/manifest";
import danManifestJson from "./videos/proof-dan-koe/manifest.json";
import danWords from "./videos/proof-dan-koe/words.json";
import {
  StickReel as GraphPlotReel,
  durationInFrames as graphPlotDuration,
} from "./videos/proof-graph-plot/Video";
import { validateManifest as validateGraphPlotManifest } from "./videos/proof-graph-plot/lib/manifest";
import graphPlotManifestJson from "./videos/proof-graph-plot/manifest.json";
import graphPlotWords from "./videos/proof-graph-plot/words.json";
import {
  StickReel as MapRoute2Reel,
  durationInFrames as mapRoute2Duration,
} from "./videos/proof-map-route2/Video";
import { validateManifest as validateMapRoute2Manifest } from "./videos/proof-map-route2/lib/manifest";
import mapRoute2ManifestJson from "./videos/proof-map-route2/manifest.json";
import mapRoute2Words from "./videos/proof-map-route2/words.json";
import {
  StickReel as Kurz2Reel,
  durationInFrames as kurz2Duration,
} from "./videos/proof-kurzgesagt2/Video";
import { validateManifest as validateKurz2Manifest } from "./videos/proof-kurzgesagt2/lib/manifest";
import kurz2ManifestJson from "./videos/proof-kurzgesagt2/manifest.json";
import kurz2Words from "./videos/proof-kurzgesagt2/words.json";
import {
  StickReel as Break2Reel,
  durationInFrames as break2Duration,
} from "./videos/proof-breakdown2/Video";
import { validateManifest as validateBreak2Manifest } from "./videos/proof-breakdown2/lib/manifest";
import break2ManifestJson from "./videos/proof-breakdown2/manifest.json";
import break2Words from "./videos/proof-breakdown2/words.json";
import {
  StickReel as DanKoe2Reel,
  durationInFrames as danKoe2Duration,
} from "./videos/proof-dankoe2/Video";
import { validateManifest as validateDanKoe2Manifest } from "./videos/proof-dankoe2/lib/manifest";
import danKoe2ManifestJson from "./videos/proof-dankoe2/manifest.json";
import danKoe2Words from "./videos/proof-dankoe2/words.json";

// Generated by the choice-cut voice stage; validated at module load so a stale
// or hand-edited JSON fails loudly instead of rendering a broken frame.
const manifest = validateManifest(manifestJson);

// Written by hand for the stickman-2d demo; validated the same way at load.
const stickManifest = validateStickManifest(stickManifestJson);

// Same recording, re-rendered with the minimalistic-graphics pack's style layer.
const minManifest = validateMinManifest(minManifestJson);

// Same recording again, painted with the low-poly (facets) and minecraft (voxel) painters.
const lowManifest = validateLowManifest(lowManifestJson);
const mcManifest = validateMcManifest(mcManifestJson);

// The zach-d-films pack (perspective renderer) on the same recording: the
// zach-d-films and zach-3d-films packs share one engine, so one composition
// proves both.
const zachManifest = validateZachManifest(zachManifestJson);

// The five packs that shipped style.json before they had templates: one proof
// composition each, on the same recording, so every pack has a render path.
const graphManifest = validateGraphManifest(graphManifestJson);
const mapManifest = validateMapManifest(mapManifestJson);
const kurzManifest = validateKurzManifest(kurzManifestJson);
const breakManifest = validateBreakManifest(breakManifestJson);
const danManifest = validateDanManifest(danManifestJson);

// The graph pack's own plot renderer ("renderer": "plot"): a framed chart with
// a self-drawing accent line and a count-up number, on the same recording.
const graphPlotManifest = validateGraphPlotManifest(graphPlotManifestJson);

// The map pack's own map renderer ("renderer": "map"): a paper plate with a
// self-drawing route, dropping pin and ETA card, on the same recording.
const mapRoute2Manifest = validateMapRoute2Manifest(mapRoute2ManifestJson);

// The kurzgesagt pack's own diagram renderer ("renderer": "diagram"): three
// flat value bands, a ring diagram and label pills, on the same recording.
const kurz2Manifest = validateKurz2Manifest(kurz2ManifestJson);

// The breakdown pack's own callout renderer ("renderer": "callout"): a plate,
// numbered accent callouts and a small figure, on the same recording.
const break2Manifest = validateBreak2Manifest(break2ManifestJson);

// The dan-koe pack's own ink renderer ("renderer": "ink"): a warm wash page,
// a wobbly frame and a self-drawing accent underline, on the same recording.
const danKoe2Manifest = validateDanKoe2Manifest(danKoe2ManifestJson);

// Minimal placeholder composition kept for smoke tests before the real video dirs exist.
export const PlaceholderShort: React.FC = () => (
  <AbsoluteFill
    style={{
      backgroundColor: "#101018",
      justifyContent: "center",
      alignItems: "center",
    }}
  >
    <div
      style={{
        color: "#f5f5f5",
        fontSize: 72,
        fontFamily: "sans-serif",
      }}
    >
      PlaceholderShort
    </div>
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition
      id="Quake60"
      component={Quake60}
      durationInFrames={Q60_TOTAL}
      fps={Q60_FPS}
      width={1080}
      height={1920}
    />
    <Composition
      id="NoElevator"
      component={NoElevator}
      durationInFrames={TOTAL}
      fps={FPS}
      width={1080}
      height={1920}
    />
    <Composition
      id="DimSum"
      component={DimSum}
      durationInFrames={DS_TOTAL}
      fps={DS_FPS}
      width={1080}
      height={1920}
    />
    <Composition
      id="Rome"
      component={Rome}
      durationInFrames={ROME_TOTAL}
      fps={ROME_FPS}
      width={1080}
      height={1920}
    />
    <Composition
      id="DoorTest"
      component={ChoiceReel}
      durationInFrames={durationInFrames(manifest)}
      fps={manifest.fps}
      width={1080}
      height={1920}
      defaultProps={{ manifest, words }}
    />
    <Composition
      id="BottlePE"
      component={ShortVideo}
      defaultProps={{ pack: "stickman-2d", manifest: stickManifest, words: stickWords }}
      durationInFrames={stickDuration(stickManifest)}
      fps={stickManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="BottlePEMin"
      component={MinReel}
      defaultProps={{ manifest: minManifest, words: minWords }}
      durationInFrames={minDuration(minManifest)}
      fps={minManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="BottlePELow"
      component={LowReel}
      defaultProps={{ manifest: lowManifest, words: lowWords }}
      durationInFrames={lowDuration(lowManifest)}
      fps={lowManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="BottlePEMc"
      component={McReel}
      defaultProps={{ manifest: mcManifest, words: mcWords }}
      durationInFrames={mcDuration(mcManifest)}
      fps={mcManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="BottlePEZach"
      component={ZachReel}
      defaultProps={{ manifest: zachManifest, words: zachWords }}
      durationInFrames={zachDuration(zachManifest)}
      fps={zachManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofGraph"
      component={GraphReel}
      defaultProps={{ manifest: graphManifest, words: graphWords }}
      durationInFrames={graphDuration(graphManifest)}
      fps={graphManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofMapRoute"
      component={MapReel}
      defaultProps={{ manifest: mapManifest, words: mapWords }}
      durationInFrames={mapDuration(mapManifest)}
      fps={mapManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofKurzgesagt"
      component={KurzReel}
      defaultProps={{ manifest: kurzManifest, words: kurzWords }}
      durationInFrames={kurzDuration(kurzManifest)}
      fps={kurzManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofBreakdown"
      component={BreakReel}
      defaultProps={{ manifest: breakManifest, words: breakWords }}
      durationInFrames={breakDuration(breakManifest)}
      fps={breakManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofDanKoe"
      component={DanReel}
      defaultProps={{ manifest: danManifest, words: danWords }}
      durationInFrames={danDuration(danManifest)}
      fps={danManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofGraphPlot"
      component={GraphPlotReel}
      defaultProps={{ manifest: graphPlotManifest, words: graphPlotWords }}
      durationInFrames={graphPlotDuration(graphPlotManifest)}
      fps={graphPlotManifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofMapRoute2"
      component={MapRoute2Reel}
      defaultProps={{ manifest: mapRoute2Manifest, words: mapRoute2Words }}
      durationInFrames={mapRoute2Duration(mapRoute2Manifest)}
      fps={mapRoute2Manifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofKurzgesagt2"
      component={Kurz2Reel}
      defaultProps={{ manifest: kurz2Manifest, words: kurz2Words }}
      durationInFrames={kurz2Duration(kurz2Manifest)}
      fps={kurz2Manifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofBreakdown2"
      component={Break2Reel}
      defaultProps={{ manifest: break2Manifest, words: break2Words }}
      durationInFrames={break2Duration(break2Manifest)}
      fps={break2Manifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="ProofDanKoe2"
      component={DanKoe2Reel}
      defaultProps={{ manifest: danKoe2Manifest, words: danKoe2Words }}
      durationInFrames={danKoe2Duration(danKoe2Manifest)}
      fps={danKoe2Manifest.fps}
      width={1080}
      height={1920}
    />
    <Composition
      id="PlaceholderShort"
      component={PlaceholderShort}
      durationInFrames={30}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);
