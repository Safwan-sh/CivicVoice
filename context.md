# Janamitra project context and handoff

## Project shape

Janamitra (*"People's Friend"*) is a zero-key, static browser civic-tech web application built for the Scaler x Wispr Flow **"India Runs on Voice"** hackathon. There is no backend server, database, package bundler, or committed API secret.

The repository ships both at the project root and mirrored inside `public/` (which `Dockerfile` copies into `/usr/share/nginx/html/`):
- `index.html` & `public/index.html` — App shell (with inline Lucide SVG `volume-2`/`volume-off` header audio toggle, `mic` hero CTA icon, and `camera`/`map-pin` composer icons), header, language pills, hero microphone CTA, opt-in Offline AI Mic bar, conversation log, category/evidence panel, 2x2 tool grid, persistent bottom chat composer, saved records view, notifications view, detail view, and bottom tab bar.
- `styles.css` & `public/styles.css` — Neobrutalist responsive design system with centralized `:root` CSS custom properties and dedicated Desktop Mode (`>= 860px`) two-column workspace.
- `strings.js` & `public/strings.js` — Complete localization dictionary (`en`, `hi`, `mr`, `kn`), Whisper language/prompt maps (`WHISPER_LANG`, `WHISPER_PROMPT`), multilingual ML training corpus (`ML_CORPUS`), locality gazetteer (`KNOWN_AREAS`), and regex NLU rules (`KW`, `LM`, `YES`, `NO`, `UNSURE`).
- `app.js` & `public/app.js` — Dual-engine voice recognition (Web Speech API + Upgrade 2 opt-in in-browser Whisper), speech synthesis, multi-step complaint intake state machine, offline draft storage, status lookup, proof-of-resolution verification, and formal authority letter generator.
- `janamitra-mark.jpg` & `public/janamitra-mark.jpg` — Cropped 7-bar waveform + golden-yellow dot logo mark used in the header (`44x38px`, `object-fit: contain`) and favicon.
- `janamitra-lockup.jpg` & `public/janamitra-lockup.jpg` — Full bilingual/English brand lockup (`ಜನಮಿತ್ರ • जनमित्र • PEOPLE'S FRIEND`).
- `Dockerfile`, `docker-compose.yml`, `nginx.conf` — Static Nginx container serving `public/` on port `3000`.
- `README.md` & `context.md` / `public/context.md` — Setup guide and technical handoff documentation.

## Visual design system (`styles.css`)

All theme colors and layout metrics are centralized in `:root`:
- `--page: #fffbea` (warm cream canvas)
- `--surface: #fffdf5` (card/input surface)
- `--ink: #171717` (near-black borders, text, and hard offset shadows)
- `--muted: #55534d` (secondary labels and hints)
- `--main: #f5c400` (golden yellow primary CTA and active stepper nodes)
- `--accent: #ed4b82` (coral pink recording pulse, focus ring, and action/demo badges)
- `--green: #45c65b` (emerald green confirmation buttons, resolved badges, and active AI mic pill)
- `--purple: #8b63ed` (periwinkle saved-records card accent)
- `--pink: #f34f86` (pink status-lookup card accent)
- `--soft-yellow: #ffe08a` (category choice panel, user chat bubbles, offline banner, and demo callout)

## Dual-engine voice architecture (Upgrade 2 implemented)

1. **Default Mode — Browser Web Speech API (`listenNative`):**
   - Uses `window.SpeechRecognition || window.webkitSpeechRecognition` configured with locale-specific codes (`en-IN`, `hi-IN`, `mr-IN`, `kn-IN`) and `interimResults = true`.
   - Includes a 5-second silence timeout, low-confidence noise prompt (`confidence < 0.55`), and a 3-second editable auto-send timer (`heardMain`) so citizens can inspect or edit the transcript in `#box` before dispatch.
   - Voice replies use `window.speechSynthesis` (`rate = 0.9`), scoring available voices to prefer Google/Natural/Neural voices matching the selected language, and gracefully falling back to text-only if no voice is installed.

2. **Upgrade 2 — Opt-In Offline AI Mic (`listenWhisper` via `@huggingface/transformers`):**
   - Controlled by the `#bAiMic` toggle (`Offline AI Mic: OFF / ON`) in the hero section, persisted in `localStorage` under `jm_ai_mic`.
   - **Zero initial page bloat:** `@huggingface/transformers@3.4.1` is loaded dynamically via ESM `import()` only when the user explicitly toggles the Offline AI Mic ON.
   - **On-device Whisper inference:** Loads `Xenova/whisper-small` (multilingual) using WebGPU (`fp32`) when `navigator.gpu` is available, automatically falling back to WebAssembly (`q8` quantized). Model weights (~180 MB) are cached in the browser Cache API (`useBrowserCache = true`) so subsequent transcriptions work **100% offline** with zero API keys.
   - **Audio pipeline:** Captures microphone audio via `navigator.mediaDevices.getUserMedia` + `MediaRecorder` (with a 30-second max cap), decodes and resamples any browser sample rate to 16 kHz mono `Float32Array` using `OfflineAudioContext`, and runs local transcription with language hints (`english`, `hindi`, `marathi`, `kannada`).
   - **Graceful fallback:** If model loading fails (e.g., offline before the first one-time download) or `getUserMedia` is unavailable, Janamitra notifies the user in their chosen language and falls back to native Web Speech or typing.

## Core application workflows (`app.js` & `strings.js`)

- **Multilingual ML Classifier & Area NER (`classifyCivicIssue`, `extractArea`):** Instant on-device TF-IDF + Multinomial Naive Bayes + character n-gram classifier across English, Hindi, Marathi, Kannada, and code-mixed speech for all 5 civic categories (`road`, `garbage`, `water`, `light`, `drain`). Automatically alerts the citizen to repeat (`repeatAlert`) if an unrecognized/non-civic utterance is sent, and automatically extracts locality/area names (e.g., *"pothole in Kharghar"* -> `st.area = "Kharghar"`) so the area prompt is skipped when already stated.
- **Guided Intake State Machine:** `idle` -> `cat` (category disambiguation) -> `area` -> `lm` (landmark or "I am not sure") -> `ev` (optional compressed JPEG photo up to 480px wide, browser geolocation coordinates, or voice note) -> `review` (editable summary card) -> `confirmSave()`.
- **Offline Drafting & Local Persistence:** Stores demo tickets in `localStorage['cv_demo']` (prefixed `CV-DEMO-XXXX`), notifications in `localStorage['cv_notes']`, language in `localStorage['cv_lang']`, and AI mic preference in `localStorage['jm_ai_mic']`. When `!navigator.onLine`, complaints save with `status: 'Draft'` (`Saved Offline - Not Yet Confirmed`) and prompt review when connectivity returns.
- **Status Lookup & Proof of Resolution:** Citizens can speak or type the last 4 digits of a ticket to view the 5-step progress bar (`Registered`, `Under Review`, `Assigned`, `Work in Progress`, `Resolved`). Resolved tickets trigger a citizen verification prompt (`Yes, Fixed` vs. `No, Still an Issue`), reopening the ticket (`Reopened`) if unresolved.
- **Formal Authority Letter Generator:** Generates a plain-text formal complaint letter in the detail view with one-click clipboard copy.

## Important product scope note

Janamitra is a **local hackathon prototype / demo**, not a live municipal portal integration. All records are stored locally in the user's browser and clearly labelled as demo entries.

## Run locally

- **Static HTTP server:** Run `python -m http.server 8000` from the root folder (or `public/`) and open `http://localhost:8000` in Chrome or Edge.
- **Docker:** Run `docker compose up --build` and open `http://localhost:3000`.
