# Security policy

## Reporting a vulnerability

Report privately through GitHub's private advisory flow: open the repository's
**Security** tab and choose **Report a vulnerability**. Do not open a public
issue or discuss it in a pull request before a fix is ready.

Include the affected file or command, the version or commit, and the smallest
reproduction you can. We aim to acknowledge within seven days and to agree on a
disclosure date once a fix exists.

## In scope

- The canvas 2D and three.js renderers under `src/` and the pack templates.
- The 13-check QA gate and the QA/asset scripts under `.opencode/skills/`.
- `install.sh` and the template sync tooling.
- Anything that could execute code, read files outside the repository, or leak
  data during a normal render.

## Out of scope

- Third-party style packs, Remotion, three.js, ffmpeg, Node.js, Python and the
  Kokoro models. Report those upstream.
- Renders produced by someone else, and the contents of the videos themselves.
- Bugs that require an already-compromised machine or a modified dependency.

## Ground rules

- Never attach a video, private audio, a token or any secret to an issue.
- Redact absolute paths, usernames and model cache paths from logs.
- Share a minimal synthetic script, not personal material.
