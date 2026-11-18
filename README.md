# PriBeatMic

**A free desktop app that tells you whether your microphone works and how good it sounds.** It runs on Windows, macOS and Linux, works without internet, and nothing you say ever leaves your computer.

## Download

| Your computer | Click to download | Then |
|---|---|---|
| **Windows** | [PriBeatMic-Setup-0.1.1.exe](https://github.com/jrorias/PriBeatMic/releases/latest/download/PriBeatMic-Setup-0.1.1.exe) | Double-click the file and follow the steps |
| **Mac** | [PriBeatMic-0.1.1-mac.dmg](https://github.com/jrorias/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1-mac.dmg) | Open it, drag PriBeatMic to Applications, then see the [Mac steps](INSTALL.md#mac) for the first launch |
| **Linux** | [PriBeatMic-0.1.1.AppImage](https://github.com/jrorias/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1.AppImage) | Allow it to run, then double-click |

**New to this? Follow the step-by-step guide: [INSTALL.md](INSTALL.md).** It is written for people who are not technical.

## What it does

- **Shows if your mic is working.** Speak and a green bar moves. If it stays still, the app tells you the likely reason (muted, unplugged, volume at zero).
- **Lets you hear yourself.** Record for as long as you need, play it back, and save the recording as a file.
- **Grades your sound quality.** A 10-second guided check gives a grade from A to F, with plain advice such as "raise the input volume" or "background noise is high".
- **Warns about distortion.** A red **CLIP** warning appears when you are too loud for the microphone.
- **Shows your sound as pictures.** A live wave, a pitch chart and a scrolling "heat map" of your voice.
- **Tests your speakers too.** Left, right and both, so you can tell a microphone problem from a headphone problem.
- **Works with any microphone.** Choose from every microphone connected to your computer, and switch between them at any time.

## How it differs from online mic test websites

| | Online mic test websites | PriBeatMic |
|---|---|---|
| Internet needed | Yes | No, works offline |
| Where your voice goes | You have to trust the website | Stays on your computer; the app never connects to the internet |
| Recording length | Often limited to a few seconds | Up to 5 minutes |
| Saved recording | Often not offered, or compressed | Full-quality WAV file |
| Quality result | Usually only "it works" | Grade, measured numbers and advice |
| Sound "clean-up" by the browser | Often switched on without telling you | Switched off by default, and you control it |
| Ads and pop-ups | Common | None |

## Why the results are more accurate

1. **It measures your real microphone, not a cleaned-up version.** Web browsers usually apply noise removal and automatic volume to microphone sound. That is helpful in a call, but it hides the true quality of the microphone. PriBeatMic asks for the untouched signal by default, so a noisy or quiet microphone shows up as noisy or quiet.
2. **It measures, it does not guess.** The app examines every individual sound sample, about 48,000 per second, to work out loudness, peaks and distortion.
3. **It compares silence with speech.** The quality check first listens to your quiet room, then to your voice. The gap between the two is the signal-to-noise figure, the standard way to describe how clean a recording is.
4. **Recordings are not compressed.** What you play back is exactly what the microphone captured.
5. **It tells you when a result cannot be trusted.** For example, if clean-up features were on during the check, the report says so.

### What it is not

- It is not a calibrated laboratory instrument. Results are reliable for comparing microphones, settings and rooms, not for certified measurements.
- The A to F grade uses sensible rule-of-thumb limits, not an official standard.
- The delay ("latency") figures are what your computer reports, not something the app measures itself.

---

## For developers

Built with Electron. Requires Node.js 20 or newer.

```sh
npm install
npm start
```

- `npm run selftest` runs the audio pipeline hidden against Chromium's fake microphone and prints a JSON result.
- `npm run dist:linux` builds `dist/PriBeatMic-<version>.AppImage` and a `.tar.gz`.
- `npm run dist:mac` builds `dist/PriBeatMic-<version>-mac.dmg` (must be run on a Mac).
- Pushing a tag such as `v0.1.1` makes GitHub build all three and attach them to a release (`.github/workflows/release.yml`).
- `npm run dist:win` builds `dist/PriBeatMic-Setup-<version>.exe` (needs Wine when built on Linux).

Layout:

- `src/main.js` — window, microphone permission, save dialog
- `src/preload.js` — the one bridge call the page can make (`saveWav`)
- `src/renderer/` — UI, drawing and analysis; `capture-worklet.js` runs on the audio thread

Licence: MIT.
