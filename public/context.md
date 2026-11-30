# Janamitra project context and handoff

## Project shape

This is a dependency-free, static browser application. The original archive contained four root files: `index.html`, `styles.css`, `strings.js`, and `app.js`. There is no package manifest, bundler, framework, server, or automated test suite in the supplied project. Open `index.html` from a static web server (recommended) or a browser to run it.

## Branding and visual implementation

- Rebranded the product to **Janamitra** and changed the document title, description, notification title, and generated formal-report footer to Janamitra.
- Used the supplied Janamitra waveform-and-yellow-dot reference for `janamitra-mark.jpg`, and the supplied full lockup for `janamitra-lockup.jpg`. The full lockup includes `ಜನಮಿತ್ರ • जनमित्र • PEOPLE'S FRIEND` and is retained as a brand asset; the mark is used in the header and favicon. The header mark is rendered with `object-fit: contain` so the complete mark remains visible.
- Rebuilt the home layout to follow the supplied UI reference: centered brand/header controls, four language pills, large two-line headline, yellow tap-to-speak CTA, issue text field with photo/location actions, and a 2-by-2 tool/records grid with ACTION and DEMO labels.
- Reworked visual styling around a warm cream canvas, near-black borders, hard offset shadows, bold typography, and pink/green/yellow/purple card accents.
- Main colors are centralized in the `:root` CSS custom properties at the top of `styles.css` (`--page`, `--surface`, `--ink`, `--main`, `--accent`, etc.). Change the tokens there to retheme the interface; component styles consume tokens rather than scattering color literals.

## Files created or modified

- `index.html` — Janamitra document metadata, header, language selector, home hero, persistent chat composer, tool grid, saved records, notifications view, detail view, and navigation shell. The redundant bottom-page logo has been removed.
- `styles.css` — complete reference-inspired responsive visual system and theme tokens; full logo containment, persistent composer, send-button framing, highlighted category-choice panel, and small-screen spacing.
- `app.js` — preserved the reporting workflow and connected the new CTA, quick location/photo actions, explicit Send button, saved-records button, and four home tool cards to existing flows. Category-choice chip groups receive a distinct highlighted wrapper. Notifications now use the Janamitra title. Generated report wording uses Janamitra.
- `janamitra-mark.jpg` — cropped supplied logo mark for header/favicon.
- `janamitra-lockup.jpg` — cropped supplied full bilingual/English brand lockup.
- `context.md` — this handoff record.
- `strings.js` — retained from the supplied archive; it continues to provide English, Hindi, Marathi, and Kannada UI/conversation strings and keyword matching.

## Existing functionality retained

- Language selection for English, Hindi, Marathi, and Kannada.
- Browser speech recognition input (where supported by the browser), speech-synthesis replies (where a matching voice is installed), editable transcript, and typed issue submission.
- Civic issue categorization for road damage, garbage, water supply, streetlights, and drainage.
- Area and landmark prompts, optional photo evidence, optional location capture, and optional voice note.
- Review-before-save flow and offline local draft saving.
- Browser `localStorage` persistence for saved demo records, drafts, selected language, and notifications.
- Demo complaint IDs, status progression controls, saved record detail view, generated formal complaint text, and copy action.
- Status lookup by the last four digits and citizen confirmation/reopening flow for resolved reports.
- Browser notification permission/request support and an in-app notification view retained in the markup and application logic.
- Larger-text accessibility toggle and audio reply toggle.

## Home tool-card behavior

- **Check Status by Voice** prompts for the four-digit complaint suffix and displays recent records for selection. The user can speak through the primary microphone control or type the ID.
- **Verify Resolved Issue** lists saved records currently marked Resolved and opens the existing citizen confirmation flow.
- **Offline Drafts** opens the saved-records view filtered to Draft records.
- **Saved Demo Records** opens the complete saved-records view.
- The header folder control opens saved records. The bottom navigation retains Home and Saved.
- The camera action opens the existing photo picker. The location action requests browser geolocation and attaches the coordinates to the active report state. Camera and location are visually identified by 📷 and 📍 icons in the chat composer.

## Important product limitation

This remains a **local demo**, not a government-service integration. Reports are stored in the current browser's local storage and are not submitted to an authority or backend. Speech recognition uses the browser's native Web Speech API and therefore depends on browser support, network state, and installed language support.

## Chat UI refinement (2026-11-30)

- Changed the header logo image from cropped `object-fit: cover` to centered `object-fit: contain`, preserving the full waveform mark.
- Moved the message composer after the conversation log and category panel, then placed it in a dedicated bottom composer bar outside the scrolling conversation area so the input remains reachable while the conversation grows. The bar is hidden on Saved/Notifications/Detail views. Added a visible Send button; Enter still submits.
- Gave problem-category choices a warm-yellow panel with a black frame and hard offset shadow, visually separating them from message bubbles. Applied to both text-first and photo-first category selection.
- Removed the bottom-page full lockup image section; the lockup asset remains in the project.
- Replaced generic camera/location glyphs with 📷 and 📍 and retained accessible labels/titles.
- Scanned the project text for the literal misspelling `quite`; no occurrence was present in the supplied source, so no unrelated copy was changed. Existing wording and translations were preserved.
- Tightened small-screen header and composer spacing for consistent framing.

## Verification performed

- Inspected all four files in the supplied ZIP before editing.
- `node --check app.js` and `node --check strings.js` pass after the edits.
- Python HTML parser accepts `index.html`; the Send control is wired to the existing `send()` flow and the composer camera/location controls retain their existing handlers.
- Confirmed there is no literal `quite` typo in the supplied source files.
- Checked all JavaScript `$('...')` element references against IDs in `index.html`; no missing IDs remain.
- A headless Chromium render attempt did not complete in this execution environment, so visual/browser interaction QA remains pending rather than being claimed as passed.
- No imports or external runtime dependencies were introduced.

## Pending / next steps

1. Run a manual browser QA pass on current Chrome/Edge and a mobile viewport: language switching, microphone permission, camera/photo flow, geolocation permission/denial, offline draft save/reopen, status lookup, resolved verification/reopen, saved detail, and text-size/audio toggles.
2. Test actual speech voices and recognition quality on Android/iOS browsers; Web Speech API support varies by browser and operating system.
3. Consider adding a dedicated, user-controlled theme picker if runtime theme switching is desired. At present the design is dynamically rethemable by changing the CSS custom properties in `:root` (no theme picker UI was requested).
4. **Optional later step — in-browser Whisper:** retain this as a future opt-in mode behind a clearly labeled toggle. If implemented, load `@huggingface/transformers` lazily only after the user enables the toggle, show model-download/storage and device-performance implications, and preserve native Web Speech as the default lightweight mode. This optional mode is not implemented in this handoff.
5. Add a real backend/authentication and authority integration only if the project later requires actual submission; do not imply that current demo records are official complaints.
6. Consider replacing the reference-image crop assets with the original transparent vector/source logo if one becomes available. Current JPG assets are faithful crops of the supplied visual reference.

## Run locally

From this directory, serve the static files, for example with `python -m http.server 8000`, then open `http://localhost:8000`. No install/build step is required.


## Corrected Janamitra logo asset (2026-11-30)

- Replaced the previous `janamitra-mark.jpg`, which was itself a cropped source image missing the right-side waveform bars, with a fresh crop from the user's newly supplied full 1600×1600 logo artwork.
- The new crop contains the complete yellow dot and all seven waveform bars; the large empty canvas and unrelated corner sparkle are excluded.
- Updated `.logo` to use a natural horizontal aspect ratio (`44×38px`, `40×35px` on narrow screens), `object-fit: contain`, and no rounded clipping, so the full mark remains visible without being squeezed into a square.
- The HTML header and favicon continue to reference `janamitra-mark.jpg`; no JavaScript or reporting behavior changed.
- Verified the replacement image's dimensions and inspected its content; confirmed all waveform bars and the yellow dot are inside the crop.
