# Lyrical Sync

A desktop app for creating, syncing, and editing `.lrc` (LRC) lyric files

[한국어](README.ko.md) | [日本語](README.ja.md)

![Lyrical Sync English interface](img/main_en.png)

![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-blue)
![Version](https://img.shields.io/badge/version-0.7.2-green)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)

---

## Features

### Editing & syncing
- **Waveform & seek bar** — click a lyric marker to select its line or drag it to adjust its timestamp. Switch between the waveform and seek bar.
- **Per-line timing** — use `−` / `+` beside a timestamp. Configure the step from 1 to 1,000 ms in Settings; the default is 10 ms.
- **Real-time stamping** — press `Space` to stamp the active line with the current playback position and auto-advance. All playback/stamp keys are **fully customizable**.
- **Character / word-level sync (Enhanced LRC)** — a dedicated mode to time each glyph: drag across glyphs to "paint" timestamps at the live position, with a zoomable waveform scrub lane, per-glyph time markers, keyboard nudge, and karaoke fill in preview. Exports A2 `<mm:ss.xx>` tags or plain LRC.
- **Line tools** — duplicate, merge, split (`Shift+Enter` at the caret), and **drag to reorder** lines — all undoable.
- **Multi-select & bulk actions** — `Shift`/`Ctrl`-click to select a range or pick lines, then bulk delete, shift, or clear their timestamps.
- **Timestamp tools** — bulk **offset**, **range shift**, and **scale** (stretch/compress every timestamp to fix tempo/version mismatch).
- **Validation & stats** — a completion gauge plus a list of issues (missing, duplicate, or out-of-order timestamps); click any issue to jump to that line.
- **Preview mode** — full-screen karaoke preview with auto-scrolling highlight, click-to-seek on any line, inline timestamp editing, and per-glyph karaoke fill.
- **Song metadata** — edit title, artist, album, author, offset, and any extra LRC tags (preserved on load/save); empty fields are **auto-filled from the audio file's tags** (ID3 / Vorbis / MP4) when you open audio.
- **Metadata save options** — choose separately whether to save title, artist, album, and author in LRC files. A manual save warns when a populated title or artist is excluded; the warning can be dismissed for future saves.
- **Auto-recovery** — unsaved work is snapshotted and offered for restore after an unexpected close, even when no save path exists.

### AI Auto Sync
- **Automatic alignment** — aligns lyric lines to audio using [ctc-forced-aligner](https://github.com/MahmoudAshraf97/ctc-forced-aligner) with the MMS-300M model (**1130 languages**, incl. Korean, English, Japanese).
- **Vocal separation** — optionally runs [Demucs](https://github.com/facebookresearch/demucs) to isolate vocals before alignment for better accuracy.
- **Vocal activity detection (VAD)** — places paragraph-break timestamps precisely where vocals resume after an instrumental break, and lowers confidence on lines that land in no-vocal regions so you can catch misalignments.
- **Confidence display** — each aligned line is color-coded by confidence so uncertain results stand out.
- **Choose what runs** — toggle vocal separation and VAD per run.
- **Self-contained Python runtime** — the app downloads and manages its own embedded Python; no system Python required.

### Spotify & YouTube
- **Spotify mode** — connect your account (PKCE OAuth) to control playback and sync lyrics against the currently playing track, with a device picker and an "Open in Spotify" link. Refresh tokens are stored in the OS keychain.
- **YouTube mode** — load audio directly from a YouTube URL via yt-dlp (downloaded and managed by the app).

### Import / export
- **Open** — LRC and SRT files (drag-and-drop supported).
- **Export** — LRC (plain or Enhanced LRC), SRT, **WebVTT**, and **ASS** (karaoke).
- **LRCLIB** — fetch lyrics from, and contribute synced lyrics to, the public [LRCLIB](https://lrclib.net/) database.

### General
- **Multi-language UI** — Korean, English, Japanese.
- **Customizable shortcuts** — rebind playback/stamp keys with conflict detection (Settings → Shortcuts).
- **Toast notifications** — clear feedback for saves, errors, AI completion, downloads, and more.
- **Display options** — UI scale (70%–130%) and adjustable lyrics font size.
- **Auto-save & auto-update check** — saves changes to a known path automatically and notifies you when a new release is available.
- **Supported audio formats** — MP3, FLAC, WAV, OGG, Opus, M4A/AAC, AIFF/AIF.
  - macOS (WKWebView): all formats natively supported.
  - Windows (WebView2): AIFF/AIF files are automatically transcoded to WAV via the Rust backend.

Audio input is limited to a 1 GiB source file and four hours, with a separate 1 GiB decoded PCM limit. Depending on sample rate and channel count, a file smaller than 1 GiB may still exceed the PCM limit.

Guides: [AI installation](etc/AI_Installation_guide.en.md) · [Spotify connection](etc/Spotify_Connection_guide.en.md) · [YouTube](etc/YouTube_guide.en.md)

---

## Installation

### macOS

Lyrical Sync supports **Apple Silicon Macs only**. Intel Macs are not supported.
AI alignment and vocal separation require **macOS 14 or later**; the editor and AI tools have separate system requirements.

Download the `.dmg` installer from the [Releases](../../releases) page and drag Lyrical Sync into your Applications folder. Official releases are intended to be signed and notarized. If macOS rejects an official download, check the release notes and report the exact warning before changing system security settings.

### Windows

Choose the installer for your architecture from [Releases](../../releases): **x64** uses `.msi` or `_x64-setup.exe`; **ARM64** uses `_arm64-setup.exe` (NSIS). ARM64 AI tools run natively on the CPU.

Updates retain the installed app architecture, including an x64 app running on Windows ARM. Switch architectures through a deliberate reinstall. ARM64 Python and yt-dlp caches are separate from existing x64 caches.

> **SmartScreen warning**
>
> If Windows Defender SmartScreen shows an "Unknown publisher" warning, click **More info** → **Run anyway**.

### Verify release provenance

For releases marked **Immutable**, verify the release and a downloaded installer with GitHub CLI (replace the tag and file path):

```bash
gh release verify <release-tag> --repo AHRI2nd/Lyrical-Sync
gh release verify-asset <release-tag> <downloaded-file> --repo AHRI2nd/Lyrical-Sync
```

Release verification confirms that the file matches the published release. Older releases may not have a release attestation.

For releases with GitHub build provenance, install GitHub CLI, download an installer, and verify it against the release commit and workflow:

```bash
gh attestation verify <downloaded-file> \
  --repo AHRI2nd/Lyrical-Sync \
  --signer-workflow AHRI2nd/Lyrical-Sync/.github/workflows/release.yml \
  --source-digest <full-release-commit-sha>
```

Get the expected commit from the release tag, then inspect that commit's source on GitHub. A valid attestation links the file to the repository, commit, and workflow; it does not by itself establish that the source or its dependencies are safe.

---

## Keyboard Shortcuts

Default bindings — all of these can be remapped in **Settings → Shortcuts**.

| Key | Action |
|-----|--------|
| `1` | Skip −5 s |
| `2` | Skip −1 s |
| `3` | Play / Pause |
| `4` | Skip +1 s |
| `5` | Skip +5 s |
| `6` | Stop and reset to 0:00 |
| `Space` | Stamp current line + move to next |
| `Backspace` | Move to previous line |
| `Enter` | Insert a new line below (while editing) |
| `Shift+Enter` | Split the line at the caret |
| `Ctrl/⌘ + Z` / `Shift+Z` | Undo / Redo |
| `Ctrl/⌘ + F` | Find & replace |

> Shortcuts are disabled while an input field is focused.

---

## Important Notes When Updating from 0.6.3 or Earlier

Save all open work before updating, especially when upgrading from 0.6.3: the old application's updater cannot gain the new unsaved-work protections retroactively. Keep your normal document backups.

The embedded AI runtime is Python 3.13.17 on all supported systems. Existing AI environments may require an update from Settings → AI Models. The replacement environment is installed and validated before the previous environment is replaced; a failed installation retains the previous files. AI model downloads are separate from the runtime update.

Keep the installed Windows architecture when updating. Switching between x64 and ARM64 requires a deliberate reinstall; their Python and yt-dlp caches remain separate.

## Tech Stack

| Role | Technology | Version |
|------|-----------|---------|
| Desktop framework | Tauri | 2.12.2 (CLI 2.11.4) |
| Frontend | React + TypeScript | 19.2.7, 5.8.3 |
| Styling | Tailwind CSS + @tailwindcss/vite | 4.3.2 |
| State management | Zustand | 5.0.14 |
| Waveform | Wavesurfer.js | 7.12.10 |
| AI runtime | Embedded Python | 3.13.17 (build 20261021), standard GIL on all supported systems |
| AI alignment | ctc-forced-aligner + MMS-300M | `1.0.2`; ONNX revision `77d85f9` + SHA-256 |
| Vocal separation | Demucs + htdemucs checkpoint | Demucs `4.0.1`; checkpoint SHA-256 `8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4` |
| Audio tags / transcode | lofty + Symphonia (Rust) | 0.22.4, 0.5.5 |
| File I/O / dialogs | Tauri fs / dialog plugins | 2.5.1, 2.7.1 |
| YouTube downloader | yt-dlp | Latest GitHub release at runtime |
| macOS media adapter | mediaremote-adapter | Vendored commit `3ac3d4bdf862c7b5399b4fba4df5689f5c38609a` |

The badge shows the app version on this branch. JavaScript/Rust versions are defined by their lockfiles. Direct AI dependencies are pinned in `src-tauri/requirements-ai.txt`, platform-specific hashed package lists are in `src-tauri/requirements-lock/`, and Python/aligner/ONNX URLs and SHA-256 values are in `src-tauri/ai-manifest.json`. Installation is security-checked and staged before validation and replacement. yt-dlp verifies the published checksum of its latest release.

---

## Getting Started (Development)

### Prerequisites

- [Node.js](https://nodejs.org/) 22.22.2+, 24.15.0+, or 26+ (required by the locked development and test dependencies)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Tauri CLI dependencies — see [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)

```bash
npm install
npm run tauri dev   # development
npm run tauri build # production build
npx tsc --noEmit    # type check
npm test            # frontend unit tests
```

Build output is placed in `src-tauri/target/release/bundle/`.


### Windows architecture builds

```sh
npm ci
npm run build:windows-arm64
npm run build:windows-x64
```

Install the matching Rust target and MSVC C++ build tools first. ARM64 builds also
require LLVM/clang on PATH for the cryptography dependency. ARM64 uses NSIS;
x64 retains NSIS and MSI. Output paths include the Rust target triple under
`src-tauri/target/`. Native ARM64 AI wheel provenance and rebuild instructions
are in `src-tauri/resources/windows-arm64-ai/README.md`. The ARM-specific package
pins are in `src-tauri/requirements-ai-windows-arm64.txt`.
