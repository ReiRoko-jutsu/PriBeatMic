# PriBeatMic

**A free desktop app that tells you whether your microphone works and how good it sounds.** It runs on Windows, macOS and Linux, works without internet, and nothing you say ever leaves your computer.

## Download

| Your computer | Click to download | Then |
|---|---|---|
| **Windows** | [PriBeatMic-Setup-0.1.1.exe](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-Setup-0.1.1.exe) | Double-click the file and follow the steps |
| **Mac** | [PriBeatMic-0.1.1-mac.dmg](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1-mac.dmg) | Open it, drag PriBeatMic to Applications, then see the [Mac steps](INSTALL.md#mac) for the first launch |
| **Linux** | [PriBeatMic-0.1.1.AppImage](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1.AppImage) | Allow it to run, then double-click |

**New to this? Follow the step-by-step guide: [INSTALL.md](INSTALL.md).** It is written for people who are not technical.

## What it does

- **Shows if your mic is working.** Speak and a green bar moves. If it stays still, the app tells you the likely reason (muted, unplugged, volume at zero).
- **Lets you hear yourself.** Record for as long as you need, play it back, and save the recording as a file.
- **Grades your sound quality.** A 10-second guided check gives a grade from A to F, with plain advice such as "raise the input volume" or "background noise is high".
- **Warns about distortion.** A red **CLIP** warning appears when you are too loud for the microphone.
- **Shows your sound as pictures.** A live wave, a pitch chart and a scrolling "heat map" of your voice.
- **Tests your speakers too.** Left, right and both, so you can tell a microphone problem from a headphone problem.
- **Measures loudness (LUFS).** A live loudness meter with a streaming-target hint, useful for videos and podcasts.
- **Finds hum and compares clean-up.** Detects mains hum, and can run the check with sound clean-up off and on to show what it changes.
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

## Feature guide

| Feature | What it does | Problem it solves |
|---|---|---|
| **Input level meter** | Live bar with RMS, peak-hold and a CLIP lamp | "Is my mic even working, and am I too loud or too quiet?" |
| **Loudness meter (LUFS)** | Momentary, short-term and integrated loudness (ITU-R BS.1770), with a hint against the −16 LUFS streaming target | Voice that is too quiet or too loud on YouTube, Twitch, podcasts and calls |
| **Waveform, spectrum, spectrogram** | Three live pictures of your sound, plus the loudest pitch and note | Seeing hum, hiss, muffled sound or harsh highs instead of guessing |
| **Quality check (A to F)** | 3 s of silence + 6 s of speech, then a grade with advice | Knowing if a mic is good, and exactly what to fix |
| **Mains hum detector** | Finds 50 / 60 Hz hum and its harmonics in the quiet phase | The low "buzz" caused by cables, power supplies and bad grounding |
| **Raw vs. processed comparison** | Runs the check with all clean-up off, then on, and compares side by side | Finding out if noise suppression or auto gain is helping, hiding a problem, or hurting |
| **Record, play back, save WAV** | Up to 5 minutes, uncompressed | Hearing what others hear and keeping a sample to share |
| **Hear myself (monitor)** | Live playback through headphones with a volume slider | Checking your sound in real time |
| **Speaker test** | Left, right and both tones | Telling a mic problem from a headphone problem |
| **Device info** | Sample rate, channels and the processing the system applied | Support questions such as "what mic is this and how is it set up?" |

## Who it helps

- **Students and remote learners:** check your mic before an online class, exam or interview, and fix a quiet or noisy mic without asking for help.
- **Streamers, YouTubers and podcasters:** hit a sensible loudness target and catch hum and clipping before you publish.
- **Musicians, singers and voice artists:** see your voice on the spectrum and spectrogram, and compare two microphones with the same phrase.
- **Remote workers and teachers:** make sure colleagues can hear you clearly on calls.
- **Audio engineers and IT support:** a quick offline check of a microphone, cable or room, with numbers you can copy into a report.
- **Developers and students of code:** a small, readable Electron project that shows the Web Audio API, AudioWorklets, FFT drawing, K-weighted loudness and Goertzel tone detection in plain JavaScript.

## Run it on your own computer

### What to install first

1. **Node.js 20 or newer** (includes `npm`): <https://nodejs.org>. Check with `node --version`.
2. **Git** (only if you want to download the code with it): <https://git-scm.com>.
3. A **microphone**. Windows, macOS and Linux all work.
4. About **500 MB** of free disk space. `npm install` downloads the Electron runtime (roughly 100 to 200 MB), which needs an internet connection once.

### Steps

```sh
git clone https://github.com/ReiRoko-jutsu/PriBeatMic.git
cd PriBeatMic
npm install
npm start
```

The app window opens. Allow microphone access if your system asks.

If you do not want to build anything, use the [download links](#download) at the top instead.

### Useful commands

- `npm start` runs the app.
- `npm run selftest` runs the audio pipeline hidden with a fake microphone and prints a JSON result.
- `npm run dist:win`, `npm run dist:mac`, `npm run dist:linux` build an installer into `dist/` (the Mac build must be run on a Mac).
- Pushing a tag such as `v0.1.1` makes GitHub build all three and attach them to a release (`.github/workflows/release.yml`).

### If it does not start

- **`electron` not found or a blank download:** run `npm install` again with internet access.
- **No microphone listed:** check the system privacy settings allow microphone access for desktop apps.
- **Out of memory while installing or starting:** close other heavy apps, then run it from a normal terminal.

## For developers

Built with Electron. Requires Node.js 20 or newer.

Layout:

- `src/main.js`: window, microphone permission, save dialog
- `src/preload.js`: the one bridge call the page can make (`saveWav`)
- `src/renderer/`: UI, drawing and analysis; `capture-worklet.js` runs on the audio thread and computes levels and K-weighted loudness

Licence: MIT.
