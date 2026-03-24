# iBackupOffline

If you've ever struggled to import photos from your iPhone, this is for you.
Transferring photos and videos from an iPhone to a non-Apple device is always a headache. Missing folders, HEIC files that don't open properly, tons of duplicates, and way too many manual steps.

I built a small desktop app using Electron that makes the whole process much easier. It gives you a clean and friendly GUI on top of the usual command-line tools. You can import your photos and videos, clean up unwanted stuff, remove duplicates, and convert everything to more usable formats all in one place without the usual frustration.

Best part? It uses no network, no cloud storage, nothing. Just your iPhone, the USB cable, and your local disk. Everything stays on your machine.

Honestly, I made this just for myself because I was tired of dealing with the mess every time. if it helps you too, feel free to use it and tweak it however you want.

---
![Screenshot](image.png)
## Requirements

- Ubuntu 20.04+
- Node.js 18+ and npm
- The following system packages (see install commands below)

---

## System Package Setup

Install all required packages:

```bash
sudo apt-get update
sudo apt-get install -y \
  ifuse \
  libimobiledevice-utils \
  libimobiledevice6 \
  usbmuxd \
  rsync \
  libheif-examples \
  fuse \
  libimage-exiftool-perl
```

> `libimage-exiftool-perl` provides the `exiftool` command used for reading EXIF capture dates from photos.

### Enable FUSE allow_other (required for iPhone filesystem access)

```bash
sudo sh -c "echo 'user_allow_other' >> /etc/fuse.conf"
```

Verify:

```bash
grep user_allow_other /etc/fuse.conf
```

---

## Installation

```bash
cd iphone-backup-on-linux
npm install
```

If Electron binary fails to download:

```bash
node node_modules/electron/install.js
```

If the chrome-sandbox SUID error appears:

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

---

## Running

```bash
npm start
```

---

## iPhone Setup (do this before mounting)

1. Connect iPhone via USB
2. Unlock your iPhone
3. Tap **Trust This Computer** when prompted
4. Keep the iPhone unlocked during all operations

---

## Pipeline Steps

The app runs these steps in order (each can also be run individually):

| Step | What it does |
|---|---|
| **Mount iPhone** | Mounts the iPhone filesystem via `ifuse` at `~/iPhone` |
| **Import RAW** | Copies photos/videos from the iPhone to your chosen destination folder |
| **Clean Files** | Deletes Apple junk files (AAE, THM, aux, gainmap, depth) |
| **Deduplicate** | Removes duplicate files by comparing SHA-256 hashes |
| **Convert HEIC** | Converts HEIC images to JPG using `heif-convert` |

---

## Date Range Filter (Import RAW)

When you set a date range in the Import RAW step, the app uses **EXIF `DateTimeOriginal`** metadata to determine when each photo was taken. This is the capture timestamp written by the iPhone camera and it does not change regardless of how the file is copied or mounted.

### exiftool not installed

```bash
sudo apt-get install libimage-exiftool-perl
```

Verify:

```bash
exiftool -ver
```

---

## Mounting the iPhone

### Standard mount

```bash
mkdir -p ~/iPhone
ifuse ~/iPhone
ls ~/iPhone
```

You should see a `DCIM` folder. If the directory is empty, see below.

### Empty mount fix (iOS AFC restriction)

iOS 13+ restricts filesystem access via AFC. If `ls ~/iPhone` returns nothing:

```bash
fusermount -u ~/iPhone
ifuse -o allow_other ~/iPhone
ls ~/iPhone
```

### Unmounting

```bash
fusermount -u ~/iPhone
```

## Default Paths

| Purpose | Default path |
|---|---|
| iPhone mount point | `~/iPhone` |
| Import destination | `~/Pictures/iPhone2_RAW/` |

The import destination can be changed in the UI via the Browse button on the Import RAW step. Clean, Deduplicate, and Convert all operate on whichever destination folder was selected.

---

## Features

- Mount iPhone via ifuse with automatic empty-mount recovery
- Import RAW photos/videos with optional date range filter using EXIF capture dates
- Live EXIF scan progress: `Checking dates… N / total files scanned`
- Select custom import destination folder
- Clean Apple junk files (AAE, THM, aux, gainmap, depth)
- Deduplicate files by SHA-256 hash (size-grouped for efficiency)
- Convert HEIC to JPG via heif-convert
- Run Full Pipeline, running all 5 steps in sequence
- Terminate any running process instantly (kills entire process group)
- Live log output with error filtering
- Auto-detect iPhone connection/disconnection
