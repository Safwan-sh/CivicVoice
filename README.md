# Janamitra ("People's Friend")

A voice-first, multilingual civic complaint assistant that turns natural speech in **English, Hindi, Marathi, and Kannada** into structured, reviewable civic complaints—complete with offline drafting, photo/GPS evidence, spoken status lookup, proof-of-resolution verification, and an **opt-in in-browser Whisper AI Mic** (zero API keys).

Built for the Scaler x Wispr Flow **"India Runs on Voice"** hackathon.

## Run locally

### Option 1: Static server (no Docker needed)
From this folder, run:

    python -m http.server 8000

Then open `http://localhost:8000` in Chrome or Edge.

### Option 2: Docker

    docker compose up --build

Then open `http://localhost:3000` in Chrome or Edge.

## Zero-key & Upgrade 2 (Offline AI Mic) notes

- **No `.env` or secret API keys** are required anywhere in this repository.
- By default, Janamitra uses the browser's native Web Speech API (`en-IN`, `hi-IN`, `mr-IN`, `kn-IN`) for instant, zero-download voice input.
- Toggling **Offline AI Mic: ON** lazily loads `@huggingface/transformers` (`Xenova/whisper-small`, ~180 MB one-time download) into browser Cache Storage so voice transcription runs locally on-device even without internet access.
