// BreakdownStage: the Remotion host for the exploded-view scene.
//
// Two stacked canvases: WebGL for the object, 2D for the header, the leader
// lines and the labels. Every frame is a pure function of the frame number
// (scene.render(t) then scene.overlay(t)); no DOM layout, no clock, no random.
//
// Fonts gate the render: Inter (500/600/700) and JetBrains Mono 500 load behind
// delayRender, because both the canvas textures and the label overlay measure
// text at build time.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { createScene, type BreakdownScene, type BreakdownSpec } from "./scene";

const FONTS: [string, string, string][] = [
  ["Inter", "500", "fonts/inter-500-normal.woff2"],
  ["Inter", "600", "fonts/inter-600-normal.woff2"],
  ["Inter", "700", "fonts/inter-700-normal.woff2"],
  ["JetBrains Mono", "500", "fonts/jetbrains-mono-latin-500-normal.woff2"],
];

export type { BreakdownSpec };

export const BreakdownStage: React.FC<{ spec: BreakdownSpec; fps?: number }> = ({ spec, fps = 30 }) => {
  const frame = useCurrentFrame();
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const uiRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<BreakdownScene | null>(null);
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender("breakdown fonts"));

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      FONTS.map(([family, weight, file]) =>
        new FontFace(family, `url(${staticFile(file)})`, { weight })
          .load()
          .then((f) => document.fonts.add(f))
          .catch(() => undefined),
      ),
    ).then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle]);

  const scene = useMemo(() => {
    if (!ready || !glRef.current || !uiRef.current) return null;
    return createScene(glRef.current, uiRef.current, spec);
  }, [ready, spec]);

  useLayoutEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

  useLayoutEffect(() => {
    if (!scene) return;
    const t = frame / fps;
    scene.render(t);
    scene.overlay(t);
  }, [frame, fps, scene]);

  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(ellipse 80% 55% at 42% 48%, #2a2d33 0%, #16181b 55%, #0a0b0d 100%)",
      }}
    >
      <canvas ref={glRef} width={1080} height={1920} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={uiRef} width={1080} height={1920} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </AbsoluteFill>
  );
};
