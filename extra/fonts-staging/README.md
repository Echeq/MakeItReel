# fonts-staging

Staged fonts that no live pack uses yet. Kept in the repo, outside the Remotion
publicDir (`extra/static/`), so they are not copied into every bundle.

Currently staged:

- `BebasNeue-Regular.ttf` — not loaded by any `captions.tsx`; only prose mentions it.

To promote a font, copy it into the publicDir and then reference it from the
pack's `captions.tsx`, so the asset audit sees it as used:

```sh
cp extra/fonts-staging/<file> extra/static/fonts/
```
