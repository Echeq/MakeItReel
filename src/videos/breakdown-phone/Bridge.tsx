// BreakdownPhone: the demo spec for the breakdown pack (a phone, six layers).
import React from "react";
import { BreakdownStage, type BreakdownSpec } from "../../../.opencode/skills/breakdown/templates/BreakdownStage";
import spec from "./spec.json";

const S = spec as BreakdownSpec;
export const BREAKDOWN_TOTAL = Math.round((S.duration ?? 4.2) * 30);

export const BreakdownPhone: React.FC = () => <BreakdownStage spec={S} fps={30} />;
