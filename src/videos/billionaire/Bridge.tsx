// "Billionaire": the 39.73 s short in the flat-stickman-in-a-3D-world style, cloned from the working Rome short.
// One three.js world (world.ts) posed per frame from the story timeline (story.ts: 12 shots, one per narration
// line, 1192 f @ 30 fps). At this step the world is still the Rome/dim-sum build — the scene is replaced shot by
// shot in later steps; this composition only proves the engine, the timeline and the captions load.
// Post chain (look-match pass):
//   InkPass (world ink lines, own pass) -> lens blur pre + main (thin-lens DOF per shot from dofAt) ->
//   [bloom (emissive only) + NEUTRAL tone mapping + colour grade] (one merged EffectPass), MSAA 4.
// Ink runs before the DOF so lines blur with what they belong to; bloom after the DOF so glows defocus with their
// source; the grade is display-referred, so it comes after tone mapping. Every pixel-sized parameter is specified at
// 1080x1920 and scaled with the output size. A 4-frame white flash lands on the snap cut (FLASH_AT 617 = 20.57 s,
// "The pen runs dry") and the karaoke captions (captions.tsx, fed from extra/static/billionaire/words.json) are
// mounted as a sibling overlay on top. The light preset follows the shot (day / golden / blackout from lights.ts).
// CLONED from src/videos/rome (which was itself cloned from src/videos/dim-sum) so the proven three.js engine has
// a Billionaire composition to build on.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer as PostComposer, EffectPass, RenderPass, BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode, EffectAttribute, type Effect } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Kit } from "./build";
import { TOTAL, FLASH_AT, FPS, SHOTS, layersAt, dofAt, lightAt } from "./story";
import { KaraokeCaptions } from "./captions";

export const BRIDGE_FRAMES = TOTAL;

/** A/B switches for test stills only (Remotion inputProps `{ post: { ink: false, ... } }`); everything is on by default. */
type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

/** Bloom for emissive sources only (depth.md 6.4). Its MIP chain always starts at 540x960 (half of 1080x1920),
 *  whatever the output size, so the glow keeps the same size relative to the frame (e-fold ~30 px at 1080p,
 *  ~1.5 % of the frame height) at 540, 1080 and 1440 widths. ADD blend: HDR-safe (SCREEN darkens values > 1). */
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

type Fx = { ink: InkPass; lens: LensBlur; bloom: BloomEffect; tone: ToneMappingEffect; grade: GradeEffect; grain: GrainEffect };

/** Manual postprocessing composer, in the documented order: ink -> lens pre -> lens main -> [bloom, tone, grade, grain].
 *  We do not use @react-three/postprocessing's <EffectComposer>: v3 ignores `<primitive object={Effect|Pass}>` children,
 *  so its composer ends up with only the RenderPass and writes into an off-screen buffer (blank frame).
 *  A priority-1 useFrame keeps R3F from drawing the raw scene over the result. */
const Composer: React.FC<{ fx: Fx; on: PostToggles; camera: THREE.PerspectiveCamera; scene: THREE.Scene }> = ({ fx, on, camera, scene }) => {
  const { gl } = useThree();
  const composer = useMemo(() => {
    const c = new PostComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    c.addPass(new RenderPass(scene, camera));
    if (on.ink) c.addPass(fx.ink);
    const effects: Effect[] = [];
    if (on.lens && on.pre) effects.push(fx.lens.pre);
    if (on.lens) effects.push(fx.lens.main);
    if (on.bloom) effects.push(fx.bloom);
    effects.push(fx.tone);
    if (on.grade) effects.push(fx.grade);
    if (on.grain) effects.push(fx.grain);
    // postprocessing refuses to merge convolution effects into a shared EffectPass (LensBlurEffect is one):
    // group consecutive plain effects, and give every convolution effect its own pass, in order.
    const groups: Effect[][] = [];
    for (const e of effects) {
      const conv = (e.getAttributes() & EffectAttribute.CONVOLUTION) !== 0;
      const last = groups[groups.length - 1];
      if (!conv && last && (last[0].getAttributes() & EffectAttribute.CONVOLUTION) === 0) last.push(e);
      else groups.push([e]);
    }
    for (const g of groups) c.addPass(new EffectPass(camera, ...g));
    return c;
  }, [gl, scene, camera, fx, on]);
  const buf = useMemo(() => new THREE.Vector2(), []);
  useEffect(() => () => composer.dispose(), [composer]);
  useFrame(() => {
    gl.getDrawingBufferSize(buf);
    composer.setSize(buf.x, buf.y);
    composer.render();
  }, 1);
  return null;
};

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("billionaire kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new World(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }), // film grain, OFF by default (inputProps post.grain): the reference measures no grain and it quadruples the file size
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);

  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  // thin-lens focus: distance along the view axis to the shot's focus point (default: the camera's look target)
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, lightAt(f)); // per-shot preset: day / golden / blackout (GRADES mirrors lights.ts)
  fx.grain.seed = f; // deterministic per frame
  return (
    <>
      <primitive object={world.root} dispose={null} />
      <Composer fx={fx} on={on} camera={cam} scene={scene} />
    </>
  );
};

/** test stills only: inputProps `{ post: { dpr: 0.5 } }` forces the WebGL buffer size (R3F clamps dpr to >= 1 by default) */
const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.15, far: 200 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

/** Billionaire: cloned from the working Rome short, 39.73 s @ 30 fps, 1080x1920 (TOTAL 1192).
 *  Composition id "Billionaire" (registered in src/Root.tsx). Scene/story are still the Rome build for now:
 *  this step only proves the cloned engine and the 12-shot timeline render on this machine. */
export const Billionaire: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;
  const flash = f >= FLASH_AT && f < FLASH_AT + 4 ? [1, 0.75, 0.45, 0.2][f - FLASH_AT] : 0;
  return (
    <AbsoluteFill style={{ background: "#2a170f" }}>
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
      <KaraokeCaptions wordsFile="billionaire/words.json" shots={SHOTS} fps={FPS} />
    </AbsoluteFill>
  );
};
