# Third-party notices

MakeItReel itself is MIT-licensed (see [LICENSE](LICENSE)). It builds on the
components below. This table is a summary, not legal advice; each upstream
licence controls.

| Dependency | Licence | What it means for you | Source |
| --- | --- | --- | --- |
| Remotion 4.0.544 | Remotion License (two-tier, not OSI) | Free for individuals, non-profits and for-profit companies of up to 3 employees, including commercial use; every other organisation needs a paid Company License. | https://www.remotion.dev/license and the repository's `LICENSE.md` |
| three.js 0.187.0 | MIT | Use, modify and redistribute freely, keeping the copyright and permission notice. | https://threejs.org/license (text read from https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE) |
| Kokoro / kokoro-onnx 0.6.1 | MIT | The offline TTS library is permissively licensed; the downloaded model files carry their own upstream terms. | https://github.com/thewh1teagle/kokoro-onnx (LICENSE) |
| Kenney game assets | CC0 1.0 | Public domain: commercial use allowed, attribution not required. | https://kenney.nl/support |
| ffmpeg | LGPL-2.1-or-later by default; GPL-2.0-or-later if built with `--enable-gpl` (for example with libx264) | MakeItReel calls the system `ffmpeg` binary. Most distro builds are GPL because of libx264; if you redistribute a build, follow that build's terms and ship its source offer. | https://ffmpeg.org/legal.html |
| Node.js | MIT | Permissive runtime; keep the notice when redistributing Node itself. | https://github.com/nodejs/node/blob/main/LICENSE |
| React / React DOM 19.3.1 | MIT | Permissive; keep the copyright and permission notice. | https://github.com/facebook/react/blob/main/LICENSE |
| TypeScript 5.9.3 | Apache-2.0 | Permissive with a patent grant and NOTICE obligations on redistribution. | https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt |
| `postprocessing` 6.39.6 | Zlib | Permissive; do not misrepresent the origin of the software. | https://github.com/pmndrs/postprocessing/blob/master/LICENSE |
| `mediabunny` and AAC/FLAC/MP3 encoders | MPL-2.0 | File-level copyleft: you may combine it with this project, but changes to those MPL files must stay under MPL-2.0. | https://github.com/Vanilagy/mediabunny/blob/main/LICENSE |
| `caniuse-lite` | CC-BY-4.0 | Data, not code: attribution is required when the dataset is redistributed. | https://github.com/browserslist/caniuse-lite/blob/main/LICENSE |

The `package-lock.json` tree is otherwise MIT, ISC, BSD, Apache-2.0, 0BSD,
Unlicense, Python-2.0, BlueOak-1.0.0 and Zlib. The only entries that are not
plainly permissive are the Remotion packages (Remotion License), the four MPL-2.0
`mediabunny` packages, `caniuse-lite` (CC-BY-4.0) and `@remotion/effects`
(marked `UNLICENSED` upstream — this project does not depend on it directly).

## Replicated styles

The eleven visual families were replicated from
[artemnovitckii/claude-animation-skills](https://github.com/artemnovitckii/claude-animation-skills),
which is MIT-licensed, and then improved here. No upstream asset or script
ships in this repository: the packs are new code written against the same
families, with measured word timings, a deterministic canvas and staged props.

If you redistribute a render, you are responsible for the assets and the music you put in it.
