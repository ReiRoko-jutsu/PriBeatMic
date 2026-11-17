# PriBeatMic

Desktop microphone tester for Linux and Windows. Everything runs locally; the app makes no network requests.

## Features

- Pick any input device; toggles for echo cancellation, noise suppression and auto gain
- Live level meter (RMS / peak in dBFS, peak hold, clip indicator, no-signal hint)
- Waveform, spectrum (20 Hz–20 kHz, log scale) and scrolling spectrogram
- Record up to 5 minutes, play back, save as 16-bit mono WAV
- Guided quality check: noise floor, speech level, signal-to-noise, clipping, DC offset, grade and tips
- Monitor (hear yourself) and a left / right / both speaker test tone
- Device info: sample rate, channels, active processing, reported latency

## Run from source

```sh
npm install
npm start
```

`npm run selftest` runs the audio pipeline hidden against Chromium's fake microphone and prints a JSON result.

## Build installers

```sh
npm run dist:linux   # dist/PriBeatMic-<version>.AppImage and .tar.gz
npm run dist:win     # dist/PriBeatMic Setup <version>.exe (needs Wine when built on Linux)
```

## Install

- **Linux:** `chmod +x PriBeatMic-0.1.0.AppImage && ./PriBeatMic-0.1.0.AppImage`
- **Windows:** run `PriBeatMic Setup 0.1.0.exe`. The installer is unsigned, so SmartScreen will warn; choose "More info" → "Run anyway".

## Layout

- `src/main.js` — window, microphone permission, save dialog
- `src/preload.js` — the one bridge call the page can make (`saveWav`)
- `src/renderer/` — UI, drawing, analysis; `capture-worklet.js` runs on the audio thread
