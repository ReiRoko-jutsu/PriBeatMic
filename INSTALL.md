# How to install PriBeatMic

PriBeatMic checks that your microphone works and how good it sounds. This page shows how to install it. You do not need any technical knowledge.

**Download links**

- Windows: [PriBeatMic-Setup-0.1.1.exe](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-Setup-0.1.1.exe)
- Mac: [PriBeatMic-0.1.1-mac.dmg](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1-mac.dmg)
- Linux: [PriBeatMic-0.1.1.AppImage](https://github.com/ReiRoko-jutsu/PriBeatMic/releases/latest/download/PriBeatMic-0.1.1.AppImage)

Pick the section for your computer:

- [Windows](#windows)
- [Mac](#mac)
- [Linux](#linux)
- [Using the app](#using-the-app)
- [If something goes wrong](#if-something-goes-wrong)
- [For technical users](#for-technical-users)

---

## Windows

1. Click the **Windows** download link above.
2. Wait for **PriBeatMic-Setup-0.1.1.exe** to finish downloading. It saves to your Downloads folder. If your browser asks, choose **Keep**.
3. Open your **Downloads** folder and double-click the file.
4. Windows may show a blue box that says **"Windows protected your PC"**. This appears because the app is new, not because it is harmful.
   - Click **More info**.
   - Click **Run anyway**.
5. Click **Next**, then **Install**, then **Finish**.
6. PriBeatMic opens. Later, you can find it in the **Start menu** by typing "PriBeatMic".

To remove it: **Settings → Apps → Installed apps → PriBeatMic → Uninstall**.

---

## Mac

Works on both Apple Silicon and Intel Macs.

1. Click the **Mac** download link above.
2. Wait for **PriBeatMic-0.1.1-mac.dmg** to finish downloading, then double-click it in your **Downloads** folder.
3. Drag **PriBeatMic** onto the **Applications** folder in the window that opens.
4. Open **Applications** and double-click **PriBeatMic**.
5. The first time, macOS says the app **"cannot be opened"** or **"could not be verified"**. This appears because the app is new and not registered with Apple, not because it is harmful.
   - Click **Done** (do not move it to the Bin).
   - Open **System Settings → Privacy & Security**, scroll down, and click **Open Anyway** next to PriBeatMic.
   - Confirm with your password or Touch ID. You only do this once.
6. When macOS asks whether PriBeatMic may use the microphone, click **Allow**.

To remove it: drag PriBeatMic from **Applications** to the Bin.

---

## Linux

1. Click the **Linux** download link above.
2. Wait for **PriBeatMic-0.1.1.AppImage** to finish downloading. It saves to your Downloads folder.
3. Open your **Downloads** folder in the file manager.
4. Right-click the file and choose **Properties**.
5. Go to the **Permissions** tab and tick **"Allow executing file as program"** (on some systems it says **"Is executable"**). Close the window.
6. Double-click the file. PriBeatMic opens.

There is nothing to install: the file *is* the app. Keep it somewhere you can find it, such as your Desktop. To remove it, delete the file.

---

## Using the app

1. The app starts listening as soon as it opens. **Speak** and watch the green bar move.
2. If the bar does not move, choose your microphone from the **Microphone** list at the top.
3. Click **Record**, say a few words, click **Stop recording**, then press play to hear yourself.
4. Click **Run check** for a quality grade. Stay quiet when asked, then read the sentence aloud.

Nothing you say leaves your computer. The app does not use the internet.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| **"Microphone access was denied"** (Windows) | Open **Settings → Privacy & security → Microphone**. Turn on **Microphone access** and **Let desktop apps access your microphone**. Reopen the app. |
| **"Microphone access was denied"** (Mac) | Open **System Settings → Privacy & Security → Microphone** and switch on **PriBeatMic**. Reopen the app. |
| **"No microphone found"** | Check the microphone is plugged in. It appears in the list by itself a moment later. |
| **"No signal"** | The microphone is muted or its volume is at zero. Check the mute button on the headset, then your system sound settings. |
| **The bar moves but the recording is silent** | Your speakers or headphones are the problem. Use the **Left / Both / Right** buttons under **Speaker test**. |
| **Nothing happens when you double-click** (Linux) | Repeat step 5 of the Linux section. If it still does not open, ask a technical colleague to read the next section. |

---

## For technical users

**Linux, from a terminal**

```sh
chmod +x PriBeatMic-0.1.1.AppImage
./PriBeatMic-0.1.1.AppImage
```

- AppImages need FUSE 2. On Ubuntu 22.04 and newer: `sudo apt install libfuse2` (`libfuse2t64` on 24.04). Without FUSE, run with `--appimage-extract-and-run`.
- A `pribeatmic-0.1.1.tar.gz` is also attached: unpack it and run `./pribeatmic` inside.

**Windows, silent install**

```bat
PriBeatMic-Setup-0.1.1.exe /S
```

The installer is unsigned and installs per user, so it needs no administrator rights.

**From source** (Node.js 20 or newer)

```sh
git clone https://github.com/ReiRoko-jutsu/PriBeatMic.git
cd PriBeatMic
npm install
npm start
```

Build the installers yourself with `npm run dist:linux` and `npm run dist:win` (the Windows build needs Wine when run on Linux). See [README.md](README.md) for details.
