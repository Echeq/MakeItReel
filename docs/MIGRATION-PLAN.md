# MIGRATION PLAN — CheapAnimation 5-folder restructure

> **Historical record (executed 2026-12-03).** This plan was carried out; the
> repo is now published as **MakeItReel** and `CheapAnimation` appears below only
> as the historical project/checkout name. Read §1 etc. as the pre-migration
> state, not as current layout — the current tree is described in `AGENTS.md`.
>
> Paths from the setup phase reference an external kit that is not part of this repository.

Status: PLAN ONLY (nothing moved yet). Written 2026-12-03.
Scope: restructure the repo root into the user-approved 5 visible folders —
`docs/`, `videos/`, `src/`, `extra/`, `work/` — while keeping every pipeline
contract working. System/hidden dirs (`.opencode/`, `.venv/`, `node_modules/`,
`package.json`, `package-lock.json`, `tsconfig.json`, `remotion.config.ts` (new),
`AGENTS.md`, `README.md`) stay at the root; see §6.

Inventory basis: grep of the whole repo excluding `node_modules/` and the
content of `resources/` (grep includes skill docs, code, mix scripts, docs,
README).

---

## §1 Target tree (before → after)

### 1.1 BEFORE (current state)

```
CheapAnimation/
├── AGENTS.md                        # root agent doc (stays)
├── README.md                        # ES user doc (stays, folder map updated)
├── package.json / package-lock.json # npm root (stays)
├── tsconfig.json                    # include: ["src"] (stays, unchanged)
├── docs/
│   ├── PHASE0.md                    # historical environment record
│   └── VIDEOS.md                    # delivery index
├── videos/                          # delivery shelf
│   ├── apartamento-sin-ascensor.mp4
│   └── terremoto-60-segundos.mp4
├── src/
│   ├── index.ts
│   ├── Root.tsx
│   └── videos/
│       ├── quake60/       (14 ts/tsx: Bridge, captions, toon, world, …)
│       └── no-elevator/   (14 ts/tsx)
├── scripts/                         # repo machinery scripts (2 files)
│   ├── bridge-stills.mjs
│   └── contact_sheet.py
├── public/                          # Remotion staticFile root
│   ├── fonts/ArchivoBlack-Regular.ttf
│   ├── fonts/BebasNeue-Regular.ttf
│   ├── no-elevator/words.json
│   └── quake60/words.json
├── work/
│   ├── no-elevator/
│   │   ├── SCRIPT.md, shots.json, VOICE.txt, zoom480.jpg
│   │   ├── voice/   (voice.wav, words.json)          → extra/
│   │   ├── voice_alt/ (voice.wav, words.json)        → extra/
│   │   └── audio/   (mix.py → src/tools, mix.wav → extra/)
│   ├── quake60/
│   │   ├── SCRIPT.md, shots.json, VOICE.txt, VOICE.v1.txt,
│   │   │   NOTES-occlusion.md, render.log
│   │   ├── qa/      (report.md, perframe.npz, sheets 0000–1140)  → work keeps
│   │   ├── voice/   (voice.wav, words.json)          → extra/
│   │   ├── voice2/  (voice.wav, words.json)          → extra/
│   │   └── audio/   (mix.py, mix2.py, mix3.py → src/tools;
│   │                 mix.wav, mix2.wav, mix3.wav → extra/)
│   └── remotion-tmp/  (bundle/temp junk; stays)
├── out/                             # SPLIT + DELETED
│   ├── smoke_still.png              → work/smoke_still.png
│   ├── quake60/  (103 jpg stills, sheets×5 dirs=26 jpg, qa/ dir,
│   │              video.mp4, final.mp4)              → work/quake60/
│   └── no-elevator/ (75 jpg stills, sheets×3 dirs=18 jpg, qa/ dir,
│                     final.mp4)                       → work/no-elevator/
├── resources/                       # READ-ONLY reference (5.2 GB, 27,931 files)
│   ├── Animation2D+3D/
│   └── Animacion/                   → extra/reference/
├── .opencode/skills/                # stays (docs inside get path edits, §4)
├── .venv/                           # stays (see §6)
└── node_modules/                    # stays (see §6)
```

### 1.2 AFTER (target state)

```
CheapAnimation/
├── AGENTS.md, README.md, package.json, package-lock.json, tsconfig.json
├── remotion.config.ts               # NEW: Config.setPublicDir("./extra/static")
├── docs/
│   ├── PHASE0.md                    # + one header note (historical, untouched)
│   ├── VIDEOS.md                    # path map updated
│   └── MIGRATION-PLAN.md            # this file
├── videos/                          # ONLY final rendered videos
│   ├── apartamento-sin-ascensor.mp4
│   └── terremoto-60-segundos.mp4
├── src/                             # ALL technology and logic
│   ├── index.ts, Root.tsx
│   ├── videos/quake60/, videos/no-elevator/
│   └── tools/                       # ← old scripts/
│       ├── bridge-stills.mjs        # publicDir default updated
│       ├── contact_sheet.py         # CLI-args only, no edit needed
│       ├── no-elevator/audio/mix.py          # paths re-pointed to extra/
│       └── quake60/audio/{mix.py, mix2.py, mix3.py}   # mix3 re-pointed; mix/mix2 historical
├── extra/                           # ALL assets/resources
│   ├── static/                      # ← old public/ (Remotion publicDir root)
│   │   ├── fonts/ArchivoBlack-Regular.ttf
│   │   ├── fonts/BebasNeue-Regular.ttf
│   │   ├── no-elevator/words.json
│   │   └── quake60/words.json
│   ├── quake60/
│   │   ├── voice/  (voice.wav, words.json)
│   │   ├── voice2/ (voice.wav, words.json)
│   │   └── audio/  (mix.wav, mix2.wav, mix3.wav)
│   ├── no-elevator/
│   │   ├── voice/    (voice.wav, words.json)
│   │   ├── voice_alt/ (voice.wav, words.json)
│   │   └── audio/    (mix.wav)
│   └── reference/                   # ← old resources/ (READ-ONLY, kept verbatim)
│       ├── Animation2D+3D/
│       └── Animacion/
└── work/                            # QA reports, contact sheets, stills, intermediates
    ├── smoke_still.png              # ← out/smoke_still.png
    ├── remotion-tmp/                # unchanged (TEMP/TMP/REMOTION_TMP target)
    ├── no-elevator/
    │   ├── SCRIPT.md, shots.json, VOICE.txt, zoom480.jpg
    │   ├── final.mp4, video.mp4*    # ← out/no-elevator/ (video.mp4*: see note)
    │   ├── qa/, sheets/, sheets2/, sheets3/
    │   └── stills/  (75 look-check jpgs, renamed out/no-elevator/*.jpg)
    └── quake60/
        ├── SCRIPT.md, shots.json, VOICE.txt, VOICE.v1.txt,
        │   NOTES-occlusion.md, render.log
        ├── final.mp4, video.mp4
        ├── qa/, sheets/, sheets2/, sheets3/, sheets4/, sheets5/
        └── stills/  (103 look-check jpgs, renamed out/quake60/*.jpg)
```

Note: `out/no-elevator/` has `final.mp4` but no `video.mp4` (its pre-mux render
was cleaned up). `out/quake60/` has both. Only what exists is moved.

### 1.3 The 5-folder → layer mapping (one line each)

- `docs/` — all documentation: PHASE0.md, VIDEOS.md, MIGRATION-PLAN.md.
- `videos/` — only final rendered videos (delivery shelf, readable names).
- `src/` — all technology and logic: Remotion project + `src/tools/` (old
  `scripts/` + per-video mix recipes).
- `extra/` — all assets/resources: `static/` (fonts + served words.json, the
  Remotion publicDir), per-video voice takes / audio mixes, `reference/` (old
  `resources/`, read-only).
- `work/` — QA reports, contact sheets, look-check stills, pre-mux render
  intermediates (`video.mp4`), final technical copies (`final.mp4`).

---

## §2 Move map (exact `git mv`-style list)

Repo is NOT a git repo (`Is directory a git repo: no`), so these are plain
`mv` commands; the "git mv" wording means "move, do not copy-then-delete".

```bash
R=/home/echeq/Projects/CheapAnimation; cd "$R"

# --- 2.1 public/ → extra/static/ (Remotion publicDir root) ----------------
mkdir -p extra
mv public extra/static                       # 4 files: fonts/×2, {no-elevator,quake60}/words.json

# --- 2.2 scripts/ → src/tools/ ------------------------------------------
mkdir -p src/tools
mv scripts/bridge-stills.mjs  src/tools/bridge-stills.mjs
mv scripts/contact_sheet.py   src/tools/contact_sheet.py
rmdir scripts

# --- 2.3 resources/ → extra/reference/ ----------------------------------
mv resources extra/reference                 # 2 trees, ~27,931 files, moved wholesale

# --- 2.4 per-video takes + mixes → extra/<name>/ ------------------------
mkdir -p extra/quake60/audio extra/no-elevator/audio
mv work/quake60/voice         extra/quake60/voice
mv work/quake60/voice2        extra/quake60/voice2
mv work/quake60/audio/mix.wav     extra/quake60/audio/mix.wav
mv work/quake60/audio/mix2.wav    extra/quake60/audio/mix2.wav
mv work/quake60/audio/mix3.wav    extra/quake60/audio/mix3.wav
mv work/quake60/audio/mix.py      src/tools/quake60/audio/mix.py
mv work/quake60/audio/mix2.py     src/tools/quake60/audio/mix2.py
mv work/quake60/audio/mix3.py     src/tools/quake60/audio/mix3.py
mv work/no-elevator/voice         extra/no-elevator/voice
mv work/no-elevator/voice_alt     extra/no-elevator/voice_alt
mv work/no-elevator/audio/mix.wav extra/no-elevator/audio/mix.wav
mv work/no-elevator/audio/mix.py  src/tools/no-elevator/audio/mix.py

# --- 2.5 out/ split → work/ + smoke still -------------------------------
mv out/smoke_still.png work/smoke_still.png

# quake60: stills/jpgs → stills/; sheets dirs; qa; renders
mv out/quake60/qa           work/quake60/qa
mv out/quake60/sheets       work/quake60/sheets
mv out/quake60/sheets2      work/quake60/sheets2
mv out/quake60/sheets3      work/quake60/sheets3
mv out/quake60/sheets4      work/quake60/sheets4
mv out/quake60/sheets5      work/quake60/sheets5
mv out/quake60/video.mp4    work/quake60/video.mp4
mv out/quake60/final.mp4    work/quake60/final.mp4
mkdir -p work/quake60/stills
mv out/quake60/*.jpg        work/quake60/stills/      # 103 files

# no-elevator: same pattern (no video.mp4 exists)
mv out/no-elevator/qa       work/no-elevator/qa
mv out/no-elevator/sheets   work/no-elevator/sheets
mv out/no-elevator/sheets2  work/no-elevator/sheets2
mv out/no-elevator/sheets3  work/no-elevator/sheets3
mv out/no-elevator/final.mp4 work/no-elevator/final.mp4
mkdir -p work/no-elevator/stills
mv out/no-elevator/*.jpg    work/no-elevator/stills/  # 75 files

rmdir out    # out/ as a root name DISAPPEARS (see §6)

# --- 2.6 NOT moved (system dirs, stays at root) --------------------------
#   .opencode/  .venv/  node_modules/  work/remotion-tmp/
#   AGENTS.md  README.md  package.json  package-lock.json  tsconfig.json
```

Counts: 4 (public) + 2 (scripts) + 27,931 (resources) + 12 asset files +
4 mix.py + 186 out/ files (185 split + smoke_still.png) = **~28,139 moved
files**, enumerated at top level as 25 move operations.

---

## §3 Code edits (exact)

### 3.1 Remotion publicDir — verdict for the installed version

Installed: `remotion` / `@remotion/cli` / `@remotion/bundler` / `@remotion/renderer`
**4.0.544** (package.json + `work/remotion-tmp/remotion-v4.0.544-*` cache names).

**Verdict: SUPPORTED.** This version has all three mechanisms:

1. **Config API** — quoted from
   `node_modules/@remotion/cli/dist/config/index.d.ts` line 59:
   ```ts
   readonly setPublicDir: (publicDir: string | null) => void;
   ```
   (`setPublicDir` lives directly on `Config`, NOT under the old
   `Config.Bundling.*` groups — in 4.0.544 the group accessors throw
   "The config format has changed…"; see `config/index.js` lines 33–40.)
2. **CLI flag** — quoted from
   `node_modules/@remotion/renderer/dist/options/public-dir.d.ts`:
   ```ts
   export declare const publicDirOption: {
       name: string;
       addedIn: string;      // value in public-dir.js: '3.2.13'
       cliFlag: "public-dir";
       ssrName: 'publicDir';
       ...
   };
   ```
   i.e. `--public-dir` works on `remotion render|still|studio` and
   `publicDir` is the SSR/bundler option name (already used by
   `bridge-stills.mjs`, which passes `publicDir: path.resolve("public")` to
   `bundle()` — that call site must be updated, see 3.3).
3. **Docs**: https://remotion.dev/docs/config (Config file) — the flag
   reference is https://www.remotion.dev/docs//cli (search `--public-dir`).

**Decision: create `remotion.config.ts` at the repo root** so studio, render,
stills and the QA tooling all inherit one value; do not rely on per-command
flags:

```ts
// remotion.config.ts (NEW)
import { Config } from "@remotion/cli/config";

Config.setPublicDir("./extra/static");
```

Notes:
- In 4.0.544 the import is `@remotion/cli/config` and the call is top-level
  (`Config.setPublicDir`), per the throw messages in `config/index.js`.
- `staticFile()` paths are **relative to the publicDir root**. Because the
  whole `public/` subtree moves intact to `extra/static/`, **NO `staticFile`
  argument changes**:

| Call site | Current arg | After migration |
| --- | --- | --- |
| `src/videos/quake60/Bridge.tsx:147` | `wordsFile="quake60/words.json"` | **unchanged** |
| `src/videos/no-elevator/Bridge.tsx:148` | `wordsFile="no-elevator/words.json"` | **unchanged** |
| `src/videos/*/captions.tsx:89` | `FONT_FILE = "fonts/ArchivoBlack-Regular.ttf"` | **unchanged** |

- Only **comments** in `captions.tsx` (both videos) still say "public/" —
  cosmetic doc edit, no behavior change (lines 30–32, 60, 89, 178 in each of
  the two `captions.tsx`).

### 3.2 package.json

```diff
   "scripts": {
     "studio": "remotion studio src/index.ts",
     "render": "remotion render src/index.ts BridgeShort --gl=angle-egl",
-    "stills": "node scripts/bridge-stills.mjs",
+    "stills": "node src/tools/bridge-stills.mjs",
     "typecheck": "tsc --noEmit"
   }
```
(tsconfig.json needs NO change: `"include": ["src"]` already covers
`src/tools`; the moved files are `.mjs`/`.py` and are not typechecked.)

### 3.3 src/tools/bridge-stills.mjs (old scripts/bridge-stills.mjs)

- Line 13:
  ```diff
  -const serveUrl = await bundle({ entryPoint: path.resolve(process.env.BRIDGE_ENTRY || "src/index.ts"), publicDir: path.resolve("public") });
  +const serveUrl = await bundle({ entryPoint: path.resolve(process.env.BRIDGE_ENTRY || "src/index.ts"), publicDir: path.resolve("extra/static") });
  ```
  (the bundle() `publicDir` option overrides the config file, so it must be
  re-pointed explicitly).
- Line 5 comment: `public/` → `extra/static/`.
- Everything else stays: defaults are `COMP_ID` env → `"Quake60"` (line 14),
  out prefix + frames as CLI argv (line 10), `BRIDGE_ENTRY` → `src/index.ts`,
  `BRIDGE_GL` → `angle-egl`, `CHROME_PATH`, `REMOTION_TMP` (lines 5–6). No
  `BRIDGE_ROOT` exists.

### 3.4 src/tools/contact_sheet.py (old scripts/contact_sheet.py)

No edit. Pure CLI args (`mp4`, `out_dir`, `--every`, `--per-sheet`,
`--thumb-w`, `--thumb-h`, lines 39–48); callers pass paths, so the QA
invocations in §7/§4 simply use the new `src/tools/...` path.

### 3.5 Mix recipes — path replacements (list per file)

All four mix scripts hard-code absolute repo paths. After migration the
absolute prefix stays `/home/echeq/Projects/CheapAnimation` but the
`work/…` segments become `extra/…` (inputs) / `extra/…` (outputs).

**src/tools/no-elevator/audio/mix.py** (from work/no-elevator/audio/mix.py) — 2 code lines + 1 comment:
- input (voice): `"/home/echeq/Projects/CheapAnimation/work/no-elevator/voice/voice.wav"`
  → `"/home/echeq/Projects/CheapAnimation/extra/no-elevator/voice/voice.wav"`
- output: `.../work/no-elevator/audio/mix.wav` → `.../extra/no-elevator/audio/mix.wav`
- header comment line 4: `work/no-elevator/voice/words.json` →
  `extra/no-elevator/voice/words.json`

**src/tools/quake60/audio/mix3.py** — the approved final mix → **update** (2 lines):
- input: `work/quake60/voice/voice.wav` → `extra/quake60/voice/voice.wav`
- output: `work/quake60/audio/mix3.wav` → `extra/quake60/audio/mix3.wav`

**src/tools/quake60/audio/mix.py and mix2.py** — superseded historical takes
→ **do NOT re-point**; prepend one header line to each:
`# HISTORICAL (pre-migration paths): inputs/outputs under work/quake60/ … are now extra/quake60/…; kept as record — see docs/MIGRATION-PLAN.md §3.5.`
Rationale: they document the exact take used at the time; their outputs
(mix.wav/mix2.wav) still move to extra/ as artifacts, and mix3.py is the
reproducible recipe.

### 3.6 Scripts that stay in .opencode (pack scripts)

`.opencode/skills/stickman-2d3d/scripts/{voice_tts,short_qa,sbs_sheet,
bridge_merge,bridge_shots}.py` and `bridge-stills.mjs` are the style-pack's
own tooling, referenced by pack docs as `scripts/<tool>` — they keep working
unchanged (they take all paths via CLI args; only their doc headers mention
generic paths). Not touched (see §4 for the doc side). Note:
`resources/Animation2D+3D/scripts/` holds the pristine upstream copies and
moves wholesale with `resources/` in §2.3.
`work/no-elevator` and `work/quake60` per-video `qa/` dirs and `shots.json`
are referenced only via CLI args — no code inside them to edit.

---

## §4 Doc edits (every file, grouped; ~93 spots in 17 files + this file)

Path-reference sweep basis: grep `public/|resources/|scripts/|work/|out/|.venv`
over `AGENTS.md`, `README.md`, `docs/`, `.opencode/skills/**` = 119 hits.

### Group A — root docs (live, full path map update)

1. **AGENTS.md** (~14 lines): Layout bullet list (lines 15–18: `scripts/`,
   `public/`, `work/`, `out/`; line 22: `resources/`), workflow §"Canonical
   short build" (lines 34–53: `work/<name>/` steps, `scripts/` python checks,
   `.venv` note), gotchas (lines 60–61: `public/` bundle copy + `work/remotion-tmp`),
   "Never modify resources/" (lines 77–79 → "extra/reference/").
2. **README.md** (Spanish, 3–4 lines): folder map table lines 22–29 —
   `resources/` → `extra/reference/` ("material de referencia — NO TOCAR"),
   collapse `src/ work/ out/ public/ scripts/` row into `src/` y `work/`
   (maquinaria) and mention `extra/` (assets). Keep `.opencode/`,
   `node_modules/` rows as-is.
3. **docs/VIDEOS.md** (5 spots): intro lines 3–5 (`out/<name>/` → `work/<name>/`),
   table rows 9–10 (source paths: `work/quake60/SCRIPT.md` etc. unchanged,
   but "technical sources" wording + `out/` gone), cp command line 18:
   `cp work/<name>/final.mp4 videos/<readable-name>.mp4`.

### Group B — docs/PHASE0.md (historical record)

4. **docs/PHASE0.md** (28 path mentions, lines 15, 41, 110–111, 115, 138–139,
   146–149, 163, 192–199, 203, 210, 214, 218, 230–233, 247–252): **do not
   rewrite history.** Insert ONE note under the title:
   `> Note (2026-12-03): the repo was restructured per docs/MIGRATION-PLAN.md; paths below are as of Phase 0 (pre-restructure). `public/` is now `extra/static/`, `resources/` → `extra/reference/`, `scripts/` → `src/tools/`, `out/` was split into `work/` and deleted.`

### Group C — hub + shared skill docs

5. **.opencode/skills/cheap-animation/SKILL.md** (11 spots, lines 54, 69–71,
   76–77, 81–82, 89, 91, 95, 102): canonical workflow — `work/<name>/voice` →
   `extra/<name>/voice` for takes, `work/<name>/audio/mix.wav` →
   `extra/<name>/audio/mix.wav`, `out/video.mp4` → `work/<name>/video.mp4`,
   `scripts/voice_tts.py` stays (pack scripts), `resources/` →
   `extra/reference/` (§Repo rules line 102), "renders land in out/" →
   "renders land in work/<name>/".
6. **.opencode/skills/shared/SKILL.md** (3: lines 12, 31–32): `resources/`
   READ-ONLY rule → `extra/reference/`.
7. **.opencode/skills/shared/VOICE.md** (6: lines 6–7, 21, 26–28): takes at
   `extra/<name>/voice/`, reference impl
   `extra/reference/Animation2D+3D/scripts/voice_tts.py`, example `--out` paths.
8. **.opencode/skills/shared/KENNEY.md** (1: line 38): `public/<style>/kenney/`
   → `extra/static/<style>/kenney/`.
9. **.opencode/skills/shared/QA.md** (5: lines 6, 36, 53, 160, 163):
   short_qa example paths, contact_sheet example, **Delivery shelf** cp
   command → `cp work/<name>/final.mp4 videos/<readable-name>.mp4`, and the
   "out/ remains the technical render directory" sentence → "work/<name>/
   holds the technical renders".
10. **.opencode/skills/shared/FFMPEG.md** (12: lines 12–13, 19, 25, 43, 46,
    58, 61, 64, 69, 77, 86): bridge-stills invocation → `src/tools/…`,
    render `out/video.mp4` → `work/<name>/video.mp4`, "bundle copies `public/`"
    → `extra/static/`, mux in/out paths, loudnorm check on
    `work/<name>/final.mp4`.
11. **.opencode/skills/shared/STYLE_MANIFEST.md** (3: lines 19, 31, 35):
    `audio_target` example `work/<name>/audio/` → `extra/<name>/audio/`
    (synthesis scripts live in `src/tools/<name>/audio/`), caption_mode
    example.

### Group D — stickman-2d3d style pack

12. **.opencode/skills/stickman-2d3d/SKILL.md** (13: lines 30, 33, 37, 57,
    58, 66, 70, 73, 75, 81, 89–90, 104): voice step (`work/<name>/voice` →
    `extra/<name>/voice` for the takes; the TTS command's `--out` becomes
    `extra/<name>/voice`), mix location, render `out/video.mp4` →
    `work/<name>/video.mp4`, short_qa/contact_sheet invocations, ffmpeg mux
    line 81, "All per-video state lives in work/<name>/" paragraph (takes
    now in extra/), `public/` bundle note line 104 → `extra/static/`.
13. **.opencode/skills/stickman-2d3d/references/STYLE_BIBLE.md** (3: lines
    110–111, 151): words.json source of truth path, contact_sheet name.
14. **.opencode/skills/stickman-2d3d/references/NARRATION.md** (1: line 80):
    `scripts/voice_tts.py` mention (path of the tool itself stays).
15. **.opencode/skills/stickman-2d3d/TEMPLATES-PROVENANCE.md** (1: line 3):
    `resources/Animation2D+3D/README.md` → `extra/reference/Animation2D+3D/README.md`.

### Group E — canvas-2d-reel pack

16. **.opencode/skills/canvas-2d-reel/SKILL.md** (7: lines 3, 15, 57, 65–66,
    71, 76): `resources/Animacion/` → `extra/reference/Animacion/` (×5),
    `scripts/short_qa.py` → `src/tools/short_qa.py`?? — NO: short_qa.py lives
    in the pack at `.opencode/skills/stickman-2d3d/scripts/short_qa.py`; the
    doc says `scripts/short_qa.py` which was already a pack-relative
    convention. Keep the tool reference, update only `resources/` paths and
    the QA-invocation path convention note.
17. **.opencode/skills/canvas-2d-reel/references/CONTRACT.md** (4: lines 3,
    145–146, 154): `resources/Animacion/tools/render.js` →
    `extra/reference/Animacion/tools/render.js`; voice/QA path examples.

### Group F — this file

18. **docs/MIGRATION-PLAN.md** — created by this task (1 file).

**Doc totals: 17 existing md files edited (AGENTS, README, PHASE0, VIDEOS,
cheap-animation/SKILL, stickman SKILL, STYLE_BIBLE, NARRATION,
TEMPLATES-PROVENANCE, shared/{SKILL,VOICE,KENNEY,QA,FFMPEG,STYLE_MANIFEST},
canvas-2d-reel/{SKILL,CONTRACT}) + 1 new = ~93 edited spots.**

---

## §5 Execution order (safe sequence)

1. **Gate — gag rebuild finished.** Confirm no short build is mid-flight
   (`work/<name>/` renders complete, no running `remotion render`). Migration
   must not start during a build.
2. **Create `extra/` + Remotion staticRoot switch.** `mv public extra/static`;
   write `remotion.config.ts` (`Config.setPublicDir("./extra/static")`);
   update `src/tools/bridge-stills.mjs` publicDir + package.json stills
   script (§3.2–3.3). Words/fonts already live inside the moved subtree, so
   `wordsFile="quake60/words.json"` / `FONT_FILE="fonts/…"` are **verified
   unchanged** (§3.1 table). Smoke-check: `npm run typecheck` +
   one still (`npm run stills` with a known-good frame) — captions must show.
3. **Move scripts → src/tools.** `mv scripts/*.py|mjs src/tools/`; rmdir
   scripts. (Included in step 2's edits; physically a separate mv, no risk.)
4. **Move voice/audio → extra/.** §2.4: work/<name>/{voice,voice2,voice_alt}
   and audio `*.wav` → `extra/<name>/…`; mix.py files → `src/tools/<name>/audio/`;
   apply §3.5 path edits to `no-elevator/mix.py` and `quake60/mix3.py`;
   prepend historical note to `quake60/mix.py`, `mix2.py`.
5. **out/ → work split, then delete out/.** §2.5: qa/sheets/stills/video.mp4/
   final.mp4 into `work/<name>/…`, `out/smoke_still.png` → `work/smoke_still.png`,
   `rmdir out`. Root name `out/` ceases to exist.
6. **resources/ → extra/reference/ + doc reference sweep.** `mv resources
   extra/reference` (one wholesale mv, contents byte-identical); then apply
   §4 groups C–E (resource-path mentions) and A–B (root docs).
7. **QA re-run canary on no-elevator with the new paths** (§7).
8. **README.md (Spanish) folder map + docs/VIDEOS.md + AGENTS.md final
   passes** — write the 5-folder map, update delivery cp convention, update
   the Layout section; PHASE0 header note (§4 item 4).

---

## §6 Risks & mitigations

| # | Risk | Mitigation |
| --- | --- | --- |
| 1 | **staticFile breakage → blank captions/fonts** (the classic failure). If publicDir is wrong, `fetch(staticFile(wordsFile))` and `FontFace` url 404: captions silently render empty or `delayRender` times out. | Move `public/` as ONE subtree to `extra/static/` so subpaths are untouched (§3.1); set `Config.setPublicDir` in a NEW root `remotion.config.ts`; update `bridge-stills.mjs`'s explicit `bundle({publicDir})`. Verify with a caption-visible still of quake60 frame ~100 before any full render. |
| 2 | `.venv` location. `.venv/bin/python` shebangs and `pyvenv.cfg` contain absolute home paths; moving it breaks them. AGENTS.md says "repo-local `.venv`". | **Recommendation: `.venv` STAYS at repo root.** It is a hidden system dir, invisible to the user's 5-folder map. Do NOT move to extra/tools — a venv is not an asset, and moving it invalidates every symlink in `.venv/bin`. |
| 3 | `node_modules/`, `package.json`, `package-lock.json`, `tsconfig.json` — names the user did not list. | They STAY at the root: npm/TS resolution requires them at the project root; they are system dirs, hidden from the user map (README already tells the user "NUNCA tocar"). |
| 4 | What happens to `out/`? | It is SPLIT: QA artifacts, contact sheets, look-check stills, pre-mux `video.mp4` → `work/<name>/`; technical `final.mp4` copies → `work/<name>/final.mp4` (the human-facing copies already live in `videos/`); then **`out/` is deleted** (`rmdir out` once empty). The root name `out/` disappears; docs that said "renders land in out/" are updated to "renders land in work/<name>/" (§4). |
| 5 | What the 5-folder model means for hidden dirs. | `.opencode/` (AI instructions/skills), `.venv/` (python env), `node_modules/` (npm deps), `work/remotion-tmp/` (Remotion TEMP/TMP target), plus root dot-less system files (`package.json`, `tsconfig.json`, `remotion.config.ts`, `AGENTS.md`, `README.md`) are **system/infrastructure, not part of the user-visible 5-folder map**. README.md keeps saying: don't touch these; the map shows only docs/videos/src/extra/work. |
| 6 | `work/remotion-tmp` bloat (40+ old `remotion-webpack-bundle-*` dirs, ~each a full copy of the static root). | Out of migration scope; the cleanup rule already exists in AGENTS.md. Not touched by this plan. |
| 7 | `resources/` is huge (5.2 GB, 27,931 files) and is READ-ONLY upstream. | Single wholesale `mv resources extra/reference` — no content edits, provenance note updated (§4 item 15). `resources/` root name disappears. |
| 8 | Old commands from muscle memory/docs (`npm run stills` is fine — package.json updated; but direct `node scripts/bridge-stills.mjs` and `.venv/bin/python scripts/short_qa.py` invocations) break. | Skill docs swept in §4; PHASE0 gets a header note instead of rewrites. The `stills` npm script keeps working. |
| 9 |quake60 historical reproducibility. | mix.py/mix2.py keep old paths with an explicit HISTORICAL header (§3.5); mix3.py (the approved mix) is re-pointed, so re-running the final mix remains possible. |

---

## §7 Verification checklist

Canary: **no-elevator** (the most recently built, architecture-compliant
short). Everything re-run with the NEW paths:

1. `npx tsc --noEmit` → exit 0 (no tsconfig change was needed; confirms
   `src/tools` didn't break the include).
2. Stills: `npm run stills` (→ `node src/tools/bridge-stills.mjs`) with
   `COMP_ID=NoElevator` (or the comp id registered in `src/Root.tsx`),
   a known caption frame (e.g. 60, 400) and TEMP/TMP/REMOTION_TMP set to
   `work/remotion-tmp`. **Pass = captions visible with correct font** —
   proves staticFile/words.json/fonts under `extra/static/`.
3. QA: `.venv/bin/python .opencode/skills/stickman-2d3d/scripts/short_qa.py
   work/no-elevator/final.mp4 work/no-elevator/qa2 work/no-elevator/shots.json`
   → same PASS shape as the existing `work/no-elevator/qa/report.md`
   (specs 1080x1920@30, 1320 frames; loudness ≈ −14.8 LUFS; no black/frozen/pops).
4. Sheets: `.venv/bin/python .opencode/skills/stickman-2d3d/scripts/contact_sheet.py
   work/no-elevator/final.mp4 work/no-elevator/qa2_sheets` → 1 frame/25 sheet
   policy intact (policy: `.opencode/skills/shared/QA.md`).
5. `videos/apartamento-sin-ascensor.mp4` untouched — the delivery shelf is
   never regenerated by the migration.

**quake60 note:** quake60 is NOT re-rendered or re-QA'd by the migration; it
stays delivered (`videos/terremoto-60-segundos.mp4`) and its technical state
moves to `work/quake60/` unchanged. Decision taken in §3.5: its **active**
mix3.py is re-pointed to `extra/quake60/…` so the approved mix stays
reproducible; mix.py/mix2.py are historical and only get a header note. If a
quake60 rebuild is ever requested, the §7.1–7.4 canary sequence is re-run for
it first.

---

## Total file-touch count

| Category | Files |
| --- | --- |
| Moved — public/ → extra/static/ | 4 |
| Moved — scripts/ → src/tools/ | 2 |
| Moved — resources/ → extra/reference/ | 27,931 (2 trees, wholesale) |
| Moved — per-video takes/mixes → extra/ | 14 (voice.wav + words.json in 5 take dirs = 10 files; mix.wav/mix2.wav/mix3.wav + no-elevator mix.wav = 4 files) |
| Moved — mix recipes → src/tools/ | 4 (.py) |
| Moved — out/ → work/ (split) + smoke still | 186 |
| Created | 2 (remotion.config.ts, docs/MIGRATION-PLAN.md) |
| Edited — code | 8 (package.json, bridge-stills.mjs, 4 mix.py, 2 captions.tsx comments) |
| Edited — docs | 17 md files (~93 spots) |
| **Total** | **~28,168 files touched** (≈27,931 of them are the wholesale `resources/` move; excluding it: ~237) |

---

## EXECUTED (2026-12-03)

Executed per §5. All canaries green. Repo is not a git repo, so `mv` renames
were used throughout (revertable by renaming back).

### Move ops executed (25 top-level ops)

- §2.1 `public/` → `extra/static/` (wholesale, 4 files).
- §2.2 `scripts/` → `src/tools/` (bridge-stills.mjs, contact_sheet.py; `scripts/` rmdir).
- §2.3 `resources/` → `extra/reference/` (wholesale, 2 trees, ~27,931 files, byte-identical).
- §2.4 per-video takes/mixes: quake60 {voice,voice2,audio/*.wav} → `extra/quake60/…`;
  no-elevator {voice,voice_alt,audio/mix.wav} → `extra/no-elevator/…`;
  4 mix recipes → `src/tools/<name>/audio/` (quake60 audio/ and no-elevator audio/ dirs emptied + rmdir).
- §2.5 out/ split → work/: smoke_still.png; quake60 {qa→qa2 (delta), sheets×5, video.mp4,
  final.mp4, 53 jpgs → stills/}; no-elevator {qa, sheets×4, video.mp4, final.mp4,
  35 jpgs → stills/}; `out/` deleted.
- SCRIPT.md stayed in `work/<name>/` (per §1.2; doc/input, not an asset).

### Code edits

- `remotion.config.ts` (NEW): `Config.setPublicDir("./extra/static")` — verified on 4.0.544.
- `package.json`: stills script → `node src/tools/bridge-stills.mjs`.
- `src/tools/bridge-stills.mjs`: bundle `publicDir: path.resolve("extra/static")` + comments.
- `src/tools/no-elevator/audio/mix.py`: voice in + mix.wav out re-pointed to `extra/no-elevator/…` (+ header comment).
- `src/tools/quake60/audio/mix3.py`: 2 paths re-pointed to `extra/quake60/…`.
- `src/tools/quake60/audio/{mix.py,mix2.py}`: HISTORICAL header note prepended (paths untouched).
- `src/videos/{quake60,no-elevator}/captions.tsx`: cosmetic comment edits only (public/ → extra/static/).
- `staticFile()` args unchanged (wordsFile/fonts relative to the publicDir root).

### Deltas vs plan

1. **f435 caption claim wrong.** Plan/task said NoElevator f435 shows caption
   "días"; t=14.5 s falls in a word GAP ("Dos" ends 14.44 s, "la" starts
   14.666 s). The still rendered scene-only, no caption — this is CORRECT
   behavior, not a staticFile failure. Caption canary re-run at f450 (t=15.0 s
   → "compra"): caption + Archivo Black visible. Canary frames chosen: 450, 1250.
2. **out/quake60/qa collision.** `work/quake60/qa` already existed (older 23-file
   run) AND `out/quake60/qa` existed (newer 26-file run). Plan's §2.5
   `mv out/quake60/qa work/quake60/qa` would clobber/fail; moved the newer run
   to **`work/quake60/qa2`** (suffix already used by §7.3 convention). Older qa/ left untouched.
3. **out/no-elevator had a video.mp4** (plan note said none) and **4 sheets dirs**
   (plan said 3). All moved per target tree §1.2 (work/no-elevator/{video.mp4,sheets4}).
4. **Still counts differ from plan** (plan: 103 quake60 / 75 no-elevator jpgs;
   reality: 53 / 35 at out/ root — plan counts may have included qa/sheet jpgs).
   Only what existed was moved.
5. **shots.json stays in `work/<name>/`** per §1.2 (the canary §7.3 command text
   said `extra/no-elevator/shots.json`; actual path is `work/no-elevator/shots.json`).
6. **SCRIPT_example.md + NARRATION.md had no moved-path spots** (pack-relative
   `scripts/voice_tts.py` references stay per §3.6) — not edited.
7. Doc sweep: 15 md files + 2 captions.tsx comment files edited (~80 spots);
   plan's 17-md count included SCRIPT_example.md and NARRATION.md (0 spots each).

### Canary results (§7)

| Check | Result |
| --- | --- |
| 1. `npx tsc --noEmit` (TEMP/TMP/REMOTION_TMP=work/remotion-tmp) | PASS (exit 0) |
| 2. Immediate still (NoElevator) | f435: scene OK, caption gap (expected, see delta 1); f450: caption "compra" + Archivo Black PASS (`work/migcheck450.png`) |
| 3. `COMP_ID=NoElevator node src/tools/bridge-stills.mjs work/no-elevator/canary_ 450,1250 0.5` | PASS — `work/no-elevator/canary_450.jpg` (caption "compra", sofa carry) + `canary_1250.jpg` (caption "pagar", CASA MERCÈ plaque), fonts + words.json served from `extra/static/` |
| 4. `short_qa.py work/no-elevator/final.mp4 work/no-elevator/qa_canary work/no-elevator/shots.json` | PASS — 1080x1920@30, 1320 frames, I −14.8 LUFS, no unplanned black/white/frozen/pop |
| 5. `src/tools/contact_sheet.py work/no-elevator/final.mp4 work/no-elevator/sheets_canary` | PASS — 53 thumbs / 6 sheets, 1 frame/25 policy, captions + scenes verified |
| 6. `videos/apartamento-sin-ascensor.mp4` untouched | PASS (delivery shelf not regenerated) |

### Final top-level tree (after)

```
CheapAnimation/
├── AGENTS.md, README.md, package.json, package-lock.json, tsconfig.json
├── remotion.config.ts                 # NEW (publicDir → ./extra/static)
├── docs/                              # PHASE0.md (+ header note), VIDEOS.md, MIGRATION-PLAN.md
├── videos/                            # apartamento-sin-ascensor.mp4, terremoto-60-segundos.mp4
├── src/                               # index.ts, Root.tsx, videos/{quake60,no-elevator}/,
│                                      # tools/{bridge-stills.mjs, contact_sheet.py, <name>/audio/mix*.py}
├── extra/                             # static/ (fonts + words.json), quake60/{voice,voice2,audio},
│                                      # no-elevator/{voice,voice_alt,audio}, reference/ (old resources/)
├── work/                              # no-elevator/, quake60/ (SCRIPT.md, shots.json, qa, qa2,
│                                      # sheets*, stills, video.mp4, final.mp4), remotion-tmp/, smoke_still.png
├── .opencode/, .venv/, node_modules/  # untouched (system dirs)
```

Root names that disappeared: `public/`, `scripts/`, `out/`, `resources/`.
