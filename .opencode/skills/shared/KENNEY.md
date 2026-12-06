# KENNEY — CC0 assets for CheapAnimation

## License

All Kenney (kenney.nl) assets are **CC0 1.0** (public domain): no attribution
required, safe for any project including commercial work. Do not redistribute
packs as-is in a way that implies Kenney endorsement; shipping models inside a
render/video is fine.

## Asset acquisition policy (missing texture or model)

Packs live in `extra/static/<pack>/` — the Remotion publicDir — never inside a
video folder. When a short needs a model or texture:

1. Check the catalogue first: `stickman-2d3d/scripts/need_assets.py <video dir>`
   prints what is referenced but missing.
2. Present → use it; do not duplicate a pack per video.
3. Absent → browser MCP (`browse`) → `https://kenney.nl/assets/<slug>` → CC0
   zip → unzip into `extra/static/<pack>/` → write
   `extra/static/<pack>/PROVENANCE.md` (source URL, licence, date, files used).
4. Browser MCP unavailable → stop and ask the user to enable it or to drop the
   pack in `extra/static/<pack>/`; do not build around the hole.
5. CC0 needs no attribution, but provenance is still recorded. Non-CC0 sources
   (texture, model, font) need the user's explicit go-ahead first, with licence
   and credit in the same PROVENANCE.md.
6. Never invent a placeholder texture, never scrape a non-CC0 source, never
   modify `extra/reference/`.

## Quality bar (quality over quantity)

Quality always beats quantity: a pack is fetched when the current short needs
it, and only what that short needs.

- Fetch for the current short only — no speculative or "just in case" packs.
- One canonical copy per asset under `extra/static/<pack>/`; never per-video
  duplicates, and prefer the official Kenney kit over third-party repacks.
- Never upscale above native resolution and never ship a placeholder; a good
  flat or procedural prop beats a mediocre photo texture.
- Every prop passes the **silhouette test**: legible at 270x480 in a still, or
  it does not go in the shot.
- When two sources are viable, take the higher-resolution, better-licensed one
  even if it is fewer assets.
- Record resolution and file count in that pack's `PROVENANCE.md`; a pack
  downloaded but unused is removed before delivery (`need_assets.py --audit`
  lists the orphans).

## Pack list

Download from kenney.nl (URL pattern: `https://kenney.nl/assets/<slug>`). 3D
kits ship glTF + OBJ + FBX; 2D kits ship PNG sprites (vector PDF in some packs).

| Pack (slug) | Contents | Format |
|---|---|---|
| `train-kit` | railroad, trains, stations | 3D (glTF/OBJ/FBX) |
| `nature-kit` | trees, rocks, plants | 3D (glTF/OBJ/FBX) |
| `fantasy-town-kit` | town buildings, props | 3D (glTF/OBJ/FBX) |
| `castle-kit` | castle blocks, walls, towers | 3D (glTF/OBJ/FBX) |
| `graveyard-kit` | tombstones, fences, crypts | 3D (glTF/OBJ/FBX) |
| `city-kit-roads` | roads, intersections | 3D (glTF/OBJ/FBX) |
| `city-kit-industrial` | industrial buildings, props | 3D (glTF/OBJ/FBX) |
| `city-kit-commercial` | commercial buildings | 3D (glTF/OBJ/FBX) |
| `city-kit-suburban` | suburban houses | 3D (glTF/OBJ/FBX) |
| `prototype-kit` | greybox shapes, characters | 3D (glTF/OBJ/FBX) |
| `blocky-characters` | blocky character models | 3D (glTF/OBJ/FBX) |
| `animated-characters-1`, `animated-characters-2` | rigged/animated characters | 3D (glTF) |
| `platformer-kit`, `side-view-entities` etc. | sprites for 2D styles | 2D (PNG) |

There is no "Railway Kit" — Train Kit is the rail pack. Verify a slug exists
before promising it in a plan; when in doubt, download and check the pack zip.

## Import workflow (three.js / glb)

1. Unzip the pack; use the `Models/GLB format/` folder.
2. Load with a GLTFLoader (or `useLoader(GLTFLoader, url)` in react-three-fiber)
   into `extra/static/<style>/kenney/<pack>/`; clone the returned scene into scene
   props.
3. Prefetch/audit: on load, build a manifest of which glbs actually resolved.
4. Place props on the kit's grid units (kits use consistent modular spacing).

## Gotcha: recolour by material name

Kenney nature-kit materials come in teal/green defaults that will not match a
recoloured scene palette. Fix it by material name after load, not per-mesh:
walk the loaded scene, match `mesh.material.name` (e.g. a palette remap from
Kenney's teal to the style's greens/browns) and clone the material before
tinting so packs loaded twice don't share state.

## Gotcha: missing assets skip silently

If a referenced glb is missing, the loader yields null and the prop just
doesn't appear — no error is thrown. Symptoms: empty stage, wrong framing,
shots that look "done" but have holes. Always check the load log/manifest for
null entries before a stills or render pass.

## Recommended starter set (stickman-2d3d)

- **Train Kit** (`train-kit`) — rail scenes: track, wagons, locomotive.
- **nature-kit** (`nature-kit`) — vegetation along the rails (recolour the teal
  materials to the scene palette).
- Add `prototype-kit` for greybox drafts before committing to detailed props.
