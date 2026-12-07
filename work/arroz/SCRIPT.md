# arroz — "what if we stopped eating rice?"

11 Spanish lines, 37.69 s. The build is align-free: `audio/vo.wav` (48 kHz mono) and
`audio/words_new.json` (114 tokens) are inputs, so `build.sh` never re-synthesises
and never re-aligns.

## Script

| # | words | text |
|---|---|---|
| 1 | 6 | ¿Y si dejáramos de comer arroz? |
| 2 | 5 | Parece simple: son solo hidratos. |
| 3 | 11 | Pero el arroz alimenta a casi la mitad de la humanidad. |
| 4 | 11 | Y casi el noventa por ciento crece y se come en Asia. |
| 5 | 7 | Allí no es guarnición: es el plato. |
| 6 | 10 | Sin él, miles de millones pierden su caloría más barata. |
| 7 | 13 | El arroz crece en campos inundados, y ese barro sin oxígeno libera metano. |
| 8 | 12 | Los arrozales son una de las mayores fuentes humanas de ese gas. |
| 9 | 14 | El arroz además absorbe arsénico, y es una de nuestras mayores vías de exposición. |
| 10 | 14 | La solución existe: inundar menos el campo reduce el metano casi a la mitad. |
| 11 | 11 | Dejar el arroz no nos salva: nos obliga a cultivarlo mejor. |

**Totals: 115 spoken / 114 displayed words, 37.69 s.** The one-word gap is line 4:
the voice says "noventa por ciento" (three words), the screen shows `90 %`
(`captions.json`). Last word ends at 37.565 s.

## Facts

| claim | source URL | note |
|---|---|---|
| rice feeds almost half of humanity | https://www.fao.org/4/Y5167E/y5167e02.htm | FAO, International Year of Rice background: "It is the staple food for over half of the world's population." |
| ~90 % of rice is grown and eaten in Asia | https://fao.org/3/y5682e/y5682e05.htm | FAO Rice Conference proceedings (Khush, IRRI): "More than 90 percent of the world's rice is grown and consumed in Asia." |
| flooded paddies are a major methane source | https://fao.org/asiapacific/news/news-detail/fao-and-ccac-launch-initiative-to-strengthen-methane-monitoring-in-rice-production/en | FAO/CCAC, 2026: "Rice paddies account for between 8 and 12 percent of global man-made methane emissions." |
| rice is a major dietary source of inorganic arsenic | https://www.efsa.europa.eu/en/news/inorganic-arsenic-food-health-concerns-confirmed | EFSA, 2024: "The main contributors to dietary exposure are rice, rice-based products, and grains and grain-based products." |
| alternate wetting and drying cuts paddy methane substantially | https://ghgmitigation.irri.org/mitigation-technologies/alternate-wetting-and-drying | IRRI: AWD mitigates CH4 "by 30-70%, without causing a yield reduction" — the band covers line 10's "casi a la mitad". |

No claim is `unconfirmed`: all five URLs returned HTTP 200 and the quoted sentence
was read on the page.

## Spanish IPA

`espeak-ng` is not installed here, so the kit venv drives the same espeak-ng `es`
voice through `espeakng_loader` (`phonemizer` backend, `with_stress=True`):

```bash
KIT=/home/echeq/claude-animation-skills/kit
"$KIT/.venv/bin/python" - <<'PY'
import espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path())
EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer import phonemize
print(phonemize("¿Y si dejáramos de comer arroz?", language="es", with_stress=True))
PY
```

```
i si ðexˈaɾamos ðe komˈeɾ arˈoθ
```

Spanish (Castilian), not English: `ð` lenited /d/, `x` for the jota, `ɾ` the single
tap, `θ` for the `z` in "arroz", `ˈ` stress — and no English `ɹ`, `dʒ` or `ə`.
espeak writes the stress mark after the onset (`ðexˈa` = [deˈxaɾamos]).
