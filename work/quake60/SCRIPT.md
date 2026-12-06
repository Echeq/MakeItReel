# "60 segundos" — quake60 script v1 (2026-12-02)
Format: the stickman-2d3d short style (~35-40 s, ~3.7 words/s), voice es-ES-AlvaroNeural,
narration + captions in Spanish. First end-to-end pipeline test.

Facts (checkable, earthquake-safety guidance):
- Emergency services and preparedness guidance (CDC; Ready.gov; Southern California
  Earthquake Center / Earthquake Country Alliance) advise that after strong shaking you
  may need to evacuate, and the items to keep ready / grab are: phone + charger,
  water, copies of documents and ID, medications, a flashlight, and sturdy shoes
  (to walk over broken glass and debris). Shoes near the bed is standard guidance
  because glass falls in bedrooms too.
- You may have seconds, not minutes, of warning between the start of shaking and
  heavier motion; official guidance says decide what to take in advance, not during
  the event. Water guidance: store ~4 L / 1 gallon per person per day, at least 3 days
  (Ready.gov "Build A Kit"; CDC "Prepare for Earthquakes"; Earthquake Country Alliance
  "Step 5: Plan to be ready", https://www.earthquakecountry.org/step5/).

Sources:
- Ready.gov, Build A Kit (water 1 gal/person/day x3 days, flashlight, medications,
  phone charger, important documents): https://www.ready.gov/kit
- Ready.gov, Earthquakes (Drop, Cover, Hold On; be ready to evacuate; sturdy shoes):
  https://www.ready.gov/earthquakes
- CDC, Prepare for Earthquakes (emergency kit incl. sturdy shoes near bed,
  documents, flashlight, meds): https://www.cdc.gov/earthquakes/about/prepare-for-earthquakes.html
- Earthquake Country Alliance, Step 5 (you may only have seconds; shoes by bed):
  https://www.earthquakecountry.org/step5/

Structure: punchy hook (60-second window) -> escalation (the grab list in order, one-line
reasons each) -> snap (shaking starts mid-sentence) -> callback (shoes by the bed tonight).

Measured pace note: es-ES-AlvaroNeural reads at ~2.7-3.1 words/s (not the assumed ~3.7),
and every sentence-final pause costs ~0.75 s. To hold the 35-40 s duration target the
script was tightened to 102 words and the grab list reads with comma joins (shorter
pauses). Voice rendered with --rate +20% (punchy urgency read).

Narration beats (Spanish; paragraphs = voice.txt lines, 3 paragraphs):

1. HOOK — "Un terremoto viene. Podrías tener sesenta segundos, o solo diez, para salir. Decide hoy qué llevas: cinco cosas caben en la mochila."
2. LIST 1 phone — "Primero, el teléfono con el cargador, tu única línea hacia la ayuda."
3. LIST 2 water — "Segundo, el agua, tres días sin beber no se perdonan."
4. LIST 3 docs — "Tercero, los documentos, sin papeles nadie sabe quién eres."
5. LIST 4 meds — "Cuarto, tus medicamentos, ninguna farmacia abre."
6. LIST 5 light (cut mid-line) — "Y quinto, la linterna, porque si el edificio se queda a oscuras, tú..."
7. SNAP — "Ya está temblando. ¡Vete ahora! No vuelvas por recuerdos: las cosas se reponen, la vida no."
8. CALLBACK — "Esta noche, deja los zapatos junto a la cama: descalzo nadie corre sobre vidrios."

Final word count: 102 words. Final voice duration: 39.552 s (last word ends 38.852 s).
Render: es-ES-AlvaroNeural, --rate +20%. Artifacts: voice/voice.wav (48 kHz mono 16-bit),
voice/words.json (102 word timings).
