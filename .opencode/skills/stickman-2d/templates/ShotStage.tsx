// ShotStage: the Remotion host for a shot list authored in the stick-figure
// language (see shotkit/). One <canvas> 1080x1920; every frame is a pure
// function of the frame number: renderer.renderFrame(frame) paints the shot that
// owns that time, applies the whip transition, the vignette/grain grade and the
// caption chunk. No state survives between frames.
//
// The kit is plain canvas JS (ported verbatim from the engine the look is
// modelled on). Types live here, at the boundary; the drawing code stays JS.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
// @ts-expect-error - canvas kit, untyped by design (see shotkit/kit.js)
import { W, H } from "./shotkit/kit.js";
// @ts-expect-error - canvas compositor, untyped by design
import { makeRenderer } from "./shotkit/compositor.js";

export type Shot = {
  /** start/end in seconds of the voiceover */
  start: number;
  end: number;
  /** transition OUT of this shot */
  tr?: "whip" | "cut";
  /** lt = seconds inside the shot, t = seconds of the whole take */
  draw: (ctx: CanvasRenderingContext2D, lt: number, t: number, shot: Shot) => void;
};

export type ShotWord = { w: string; s: number; e: number; line: number };

export const ShotStage: React.FC<{ shots: Shot[]; words: ShotWord[]; fps?: number }> = ({
  shots,
  words,
  fps = 30,
}) => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<{ renderFrame: (f: number) => void } | null>(null);
  const [fontReady, setFontReady] = useState(false);
  const [handle] = useState(() => delayRender("Poppins Bold"));

  useEffect(() => {
    let cancelled = false;
    const font = new FontFace("Poppins", `url(${staticFile("fonts/Poppins-Bold.ttf")})`, { weight: "700" });
    font
      .load()
      .then((f) => {
        document.fonts.add(f);
        if (!cancelled) setFontReady(true);
      })
      .catch(() => {
        // a missing font must not hang the render: captions fall back to the system stack
        if (!cancelled) setFontReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (fontReady) continueRender(handle);
  }, [fontReady, handle]);

  const renderer = useMemo(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fontReady) return null;
    return makeRenderer({ canvas, shots, words, fps });
  }, [shots, words, fps, fontReady]);

  useEffect(() => {
    rendererRef.current = renderer;
  }, [renderer]);

  useLayoutEffect(() => {
    if (!renderer) return;
    renderer.renderFrame(frame);
  }, [frame, renderer]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <canvas ref={canvasRef} width={W as number} height={H as number} style={{ width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
