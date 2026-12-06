// Remotion config: the static (publicDir) root moved from public/ to extra/static/
// per docs/MIGRATION-PLAN.md (5-folder restructure, 2026-12-03).
import { Config } from "@remotion/cli/config";

Config.setPublicDir("./extra/static");
