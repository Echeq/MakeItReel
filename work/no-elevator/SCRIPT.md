# "Por qué no deberías comprar un apartamento sin ascensor" — original script v2 (2026-12)

Route: `references/NARRATION.md` (8-beat route + sentence-integrity rules S1–S4).
Pace contract: 2.4–2.6 words/s effective, 35–45 s, hook ≤ 6 s.
Language: Spanish (es-ES-AlvaroNeural).
Voice take (final): `--rate "-6%"` → 107 words, 42.643 s speech (43.584 s wav),
2.509 w/s (in contract 2.4–2.6). Rejected take 1 (`+8%`, 2.882 w/s) kept at
`voice_alt/`. Inter-line pauses ≈ 0.92 s; the builder trims to 0.6–0.9 s at cuts.

## Facts (checked 2026-12-03)

- **HOOK anchor (resale price gap, Barcelona):** study by portal pisos.com (Nov
  2025): a 90 m² flat in Barcelona averages €267,690 WITHOUT elevator vs
  €456,897 WITH elevator — a gap of ≈ €189,200 ("casi 190.000 euros"); with
  elevator flats run +70.68% in Barcelona, +72.45% in Madrid, +18.73% national
  average.
  Sources: https://www.expansion.com/inmobiliario/mercado/2025/11/12/69145365e5fdeaa53f8b4590.html
  and https://www.infoconstruccion.es/noticias/20251112/ascensor-encarece-premio-vivienda
  Caveat (kept soft in narration): portal listing data mixes other factors
  (age, zone, floor) — the gap is attributed to the elevator by pisos.com's own
  analysts (Ferran Font). We say "eso vale un ascensor en Barcelona", quoting
  their framing, and soften item 3 to "casi un veinte por ciento" (18.73%,
  national average).
- **SETUP anchor (~35% of listings):** ≈ 35% of flats for sale in Spain lack an
  elevator (Tecnocasa's Moisés Hernández via Antena 3 "Espejo Público", Jun
  2025); idealista (Oct 2020) measured elevator-less listings 33.5% cheaper on
  average. Sources:
  https://www.antena3.com/programas/espejo-publico/noticias/boom-pisos-ascensor-busqueda-dispara-60_20250625685bfc2a1014e71bbb3433c8.html
  https://www.businessinsider.es/vivienda/comprar-piso-ascensor-te-puedes-ahorrar-no-te-importa-subir-escaleras-1407981
- **ESCALATION item 1 (stretcher doesn't fit):** documented carry-down,
  Algeciras (Canal Sur, "En Guardia 24/7", Oct 2024): a 150 kg woman on the
  FOURTH floor without elevator needed a device of SIX firefighters + FOUR
  medics; the narrow stairwell made the descent high-risk ("cualquier paso en
  falso podría ser nefasto"). Source:
  https://www.canalsur.es/television/en-guardia-24-7/pericia-bomberos-algeciras-traslado-mujer_1_1295705.html
  Corroborating human cost: ~100,000 people with disability effectively trapped
  in Spanish buildings without elevators (20minutos, Jul 2026); a resident of
  Aldaia died after months unable to leave her building when the elevator was
  sealed (Cadena SER, Feb 2026). Sources:
  http://www.20minutos.es/nacional/presos-sus-propias-casas-por-no-tener-ascensor-hace-dos-anos-que-solo-salgo-calle-para-ir-medico_7013683_0.html
  https://cadenaser.com/comunitat-valenciana/2026/02/18/vecinos-de-viviendas-sociales-de-aldaia-denuncian-que-llevan-meses-sin-ascensor-radio-valencia
- **Building-code support (not in narration, for the EXPLANATION beat's
  visual):** Spain's CTE, DB-SUA 9 §1.1.2 already requires an accessible
  elevator (or ramp) in new residential buildings when more than two floors
  must be reached from an accessible entrance — the code agrees the stairs are
  not enough. Source:
  https://normatia.com/es/blog/a-partir-de-que-altura-plantas-es-obligatorio-ascensor-espana
- **Nationwide resale anchor (item 3):** pisos.com national study (Nov 2025):
  having an elevator raises average value +18.73% vs similar flats without it
  (→ narration says "casi un veinte por ciento").

## Script (beat-mapped)

### 1. HOOK
Ciento noventa mil euros: eso vale un ascensor en Barcelona.

### 2. SETUP
Y un tercio de los pisos en venta no lo tiene.
(That is the discount you are eyeing right now — the "barato" listings.)

### 3. ESCALATION / LIST
Uno: la camilla no cabe en la escalera, y un enfermo cuesta seis bomberos.
Dos: la compra, el sofá y tus rodillas suben a hombros.
Tres: al revender, en España un ascensor suma casi un veinte por ciento.

### 4. SNAP
Y el día que tu padre se ponga malo…
(The single interruption device — ellipsis on "malo…", must be visually
confirmed ≤ 1.5 s after the word: hard cut to the stairwell, red/blue light.)

### 5. ACTION
Cuenta los escalones antes de comprar.

### 6. EXPLANATION
La escalera es un pozo estrecho y la gravedad cobra peaje en cada peldaño.
(One idea: narrow vertical geometry + gravity = every trip, stretcher or sofa
pays rent in time and sweat. Optional on-screen support: the CTE fact above —
the code stopped trusting stairs for buildings over two floors.)

### 7. CONSEQUENCE
El piso no está barato: está más abajo.
(Aphorism, own coinage: the discount is really a floor/depth tax.)

### 8. CALLBACK
Vuelve al portal: esa escalera la vas a pagar dos veces.
(Callback prop: the STAIRWELL of the portal — the same stairwell that refused
the stretcher in beat 3, item 1. Camera lands on it, subject-first.)

## Review checklist (NARRATION.md § 6 — filled before any voice generation)

- [x] Hook ≤ 6 s and stakes visible. — Hook is 10 words ≈ 4.0 s at 2.5 w/s; the
  €190,000 figure appears as a big number card.
- [x] ≤ 5 items, each object + reason in one breath. — Exactly 3 items
  (camilla→no cabe→seis bomberos / compra+sofá+rodillas→a hombros /
  ascensor→+~20%); each is a single caption unit, object never orphaned (S3).
- [x] Exactly one interruption, at the snap, ellipsis-marked. — Only "malo…"
  carries an ellipsis; it sits at the SNAP beat; no other ellipsis anywhere.
- [x] Every caption unit passes S1–S4. — No lone function words (quake60 "tú"
  lesson); every unit is a complete thought or the explicitly marked snap
  interruption; captions never span two thoughts (colons/newlines delimit).
- [x] Callback prop exists in the world plan. — The portal stairwell set used
  in beat 3 item 1 (stretcher stuck in the turn of the stairs) is reused as the
  callback prop in beat 8.
- [x] w/s projected 2.4–2.6. — Narration is 107 words; at the 2.5 w/s target
  that projects ≈ 42.8 s (within 35–45 s); measured take must land 2.2–2.8
  hard bounds, target 2.4–2.6.
