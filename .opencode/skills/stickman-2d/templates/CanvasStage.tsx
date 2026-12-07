// CanvasStage: the only stateful React file. One 1080x1920 canvas at dpr 1,
// painted synchronously in useLayoutEffect keyed on the current frame.
//
// No useEffect for painting, no animation-frame loop, no unseeded randomness,
// no wall clock, no device-pixel ratio. The font gate uses delayRender/
// continueRender and releases in a finally so a failed font never hangs.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { drawFrame } from "./lib/draw";
import type { Manifest, Word } from "./lib/manifest";
import { STYLE, type Style } from "./lib/style";

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;
const FONT_FAMILY = "Archivo Black";
const FONT_URL = "fonts/ArchivoBlack-Regular.ttf";

export interface CanvasStageProps {
  manifest: Manifest;
  words: Word[];
  style?: Style;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  manifest,
  words,
  style = STYLE,
}) => {
  const frame = useCurrentFrame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fontReady, setFontReady] = useState(false);
  const [handle] = useState(() => delayRender("stickman-2d: Archivo Black"));

  useEffect(() => {
    let cancelled = false;
    let released = false;
    const release = (): void => {
      if (released) return;
      released = true;
      continueRender(handle);
    };

    const gate = async (): Promise<void> => {
      try {
        const face = new FontFace(FONT_FAMILY, `url(${staticFile(FONT_URL)})`);
        const loaded = await face.load();
        document.fonts.add(loaded);
        await document.fonts.load(`1em "${FONT_FAMILY}"`);
      } catch (err) {
        // Fall back to the CSS stack rather than hang; the render still completes.
        console.error("stickman-2d: Archivo Black failed to load", err);
      } finally {
        if (!cancelled) setFontReady(true);
        release();
      }
    };
    void gate();

    return () => {
      cancelled = true;
      release();
    };
  }, [handle]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawFrame(ctx, manifest, words, frame, style);
  }, [frame, manifest, words, fontReady, style]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}
    />
  );
};
