# How to run PriBeatMic (no coding needed)

PriBeatMic checks that your microphone works and how good it sounds. You do not need to be a developer. You will install one free helper program once, then start the app with a double-click.

**What you need**

- A computer with Windows, Mac or Linux
- A microphone
- Internet, for the first start only
- About 500 MB of free space

---

## Step 1: Install Node.js (once)

Node.js is a free helper program that PriBeatMic runs on.

1. Go to <https://nodejs.org>.
2. Click the big green **LTS** download button.
3. Open the file you downloaded and click **Next** until it finishes (on Mac, click **Continue**, then **Install**).

## Step 2: Download PriBeatMic

1. Go to <https://github.com/ReiRoko-jutsu/PriBeatMic>.
2. Click the green **Code** button, then **Download ZIP**.
3. Open your **Downloads** folder, right-click the ZIP file and choose **Extract All** (Windows) or double-click it (Mac). Linux: right-click and choose **Extract Here**.
4. Move the new **PriBeatMic-main** folder somewhere easy to find, such as your Desktop.

## Step 3: Start it

Open the PriBeatMic folder, then:

### Windows
Double-click **Start PriBeatMic.bat**.

If Windows shows **"Windows protected your PC"**, click **More info**, then **Run anyway**. This appears for any file that is new to your computer.

### Mac
Double-click **start.command**.

- If macOS says it **cannot be opened**, right-click the file, choose **Open**, then click **Open** again. You only do this once.
- If nothing happens, see "Mac: the file will not run" below.

### Linux
Right-click **start.sh**, choose **Run as Program** (or **Execute**), and pick **Run in Terminal** if asked. If your file manager has no such option, open a terminal in the folder and type `sh start.sh`.

---

**The first start takes a few minutes** because it downloads what the app needs. A black window shows progress. Leave it open. After that the app window opens, and later starts take a few seconds.

When your system asks whether PriBeatMic may use the microphone, click **Allow**.

To start it again later, double-click the same file again.

## Using the app

1. Pick your microphone at the top and click **Start**.
2. Speak. The green bar should move. If it does not, the message at the top tells you why (muted, unplugged, volume at zero).
3. Click **Run check**. Stay quiet for 3 seconds, then read the sentence shown for 6 seconds. You get a grade from A to F with advice.
4. Click **Compare raw vs. processed** to see what noise removal and automatic volume do to your sound. You will speak twice.
5. Use **Record** to record yourself, play it back, and **Save as WAV**.
6. The **LUFS** numbers under the level bar show how loud you are. Around −16 is a good target for videos and podcasts.

## If something goes wrong

| What you see | What to do |
|---|---|
| "Node.js is not installed" | Do Step 1, then start again |
| The black window shows red errors during the first start | Check your internet connection, close the window and start again |
| The app does not open and the black window closes | Start it again; if it repeats, restart your computer and try once more |
| No microphones in the list | Open your system **Privacy** settings and allow microphone access for desktop apps, then restart the app |
| The computer slows down or runs out of memory | Close other big programs (browsers with many tabs, games), then start again |
| Mac: the file will not run | Open **Terminal**, type `cd ` (with a space), drag the PriBeatMic folder into the window, press Enter, then type `sh start.command` and press Enter |

## To remove it

Delete the PriBeatMic folder. Nothing else was installed except Node.js, which you can remove like any other program.

## For technical users

```sh
git clone https://github.com/ReiRoko-jutsu/PriBeatMic.git
cd PriBeatMic
npm install
npm start
```

Requires Node.js 20 or newer. See the [README](README.md) for the other commands.
