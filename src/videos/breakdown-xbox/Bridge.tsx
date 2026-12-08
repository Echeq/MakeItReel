// BreakdownXbox: an Xbox tower, five layers, six labels.
import React from "react";
import { BreakdownStage, type BreakdownSpec } from "../../../.opencode/skills/breakdown/templates/BreakdownStage";
import spec from "./spec.json";

const S = spec as BreakdownSpec;
export const XBOX_TOTAL = Math.round((S.duration ?? 4.2) * 30);

export const BreakdownXbox: React.FC = () => <BreakdownStage spec={S} fps={30} />;
