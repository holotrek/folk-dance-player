# Folk Dance Player

[![PR Gate](https://github.com/holotrek/folk-dance-player/actions/workflows/pr-gate.yml/badge.svg)](https://github.com/holotrek/folk-dance-player/actions/workflows/pr-gate.yml)

A music player made for **folk dance organizers**. Build the running order for a dance session from
your music library, play it with auto-continue and teaching stops, and show dancers a large-font
**projector view** of what was played, what's playing (with the dance's Canva slide) and what's
coming up — while you keep programming on your laptop.

> **Status:** v0.x, feature-complete for v1 and in testing. macOS first; Windows is in beta.

## Features

- **Import your music.** Add files or folders, drag and drop, or import from Apple Music's `Library.xml` (the whole library or chosen playlists).
- **Sync with Apple Music** (Mac). Read your Music library directly: songs, tags and playlists (in their folders) stay in step with the Music app, and nothing you add here (dances, programs, notes, slides) is ever lost.
- **Organize it.** Link each song to the dances done to it: one tune can carry several dances, and one dance can be done to many tunes. Record each dance's country, choreographer, dance type, difficulty and notes, and who taught it to your group, with autocomplete. Use favorites, a holding area and playlists.
- **Search** by song title, dance name, teacher, choreographer or country. Accents don't matter: "pasa" finds "Paşa".
- **Build programs** (the dances for a session) by drag and drop, with STOP/Teaching markers. Save and reload them.
- **Play.** Auto-continue with an adjustable delay, a countdown, preview any song by double-clicking, and slow songs down for teaching without changing their pitch. A media remote works too: play/pause, next and back.
- **Projector view.** A borderless, large-font display on a second screen or projector, with each dance's Canva slide. Slides are saved for use offline.
- **Fullscreen on one screen.** When no projector is connected, the same view can cover the laptop screen after an idle timeout.

## Install

1. Download `Folk-Dance-Player-<version>-universal.dmg` from the [Releases](https://github.com/holotrek/folk-dance-player/releases) page (it runs on Apple silicon and Intel Macs).
2. Open it and drag **Folk Dance Player** to **Applications**.
3. Open the app. The first time, macOS says it's from an unidentified developer, because the app
   isn't signed with an Apple Developer ID yet: open **System Settings → Privacy & Security** and
   click **Open Anyway**.

**Windows (beta):** download `Folk-Dance-Player-Setup-<version>.exe` and run it; it installs for your
user only. The installer is not signed (the Microsoft Store version is, by Microsoft), so Chrome may
block the download as "dangerous" (open the downloads list and choose **Keep**), and then SmartScreen
says "Windows protected your PC": click **More info → Run anyway**. Windows 10 or later, 64-bit.

Where your things live:

- **Your library:** `~/Library/Application Support/Folk Dance Player` (Windows: `%LOCALAPPDATA%\Folk Dance Player`)
- **Backups** (one per start, the last 5): its `backups` folder (Help → Reveal Library Backups in Finder). They copy the database only: PDFs attached to dances (`dance-notes/`) and slide images (`slide-images/`) are not in them
- **The app log:** `~/Library/Logs/Folk Dance Player` (Help → Reveal Logs in Finder); on Windows, the `logs` folder of your library (Help → Show Logs in File Explorer)

## Getting started (developers)

Requires Node 24 and npm 12 on macOS or Windows (building the Mac installer needs a Mac, and the Windows installer needs Windows).

```bash
npm install
npm install-scripts approve esbuild
npm run dev
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for scripts, conventions and the release process.

## Project documents

- [Design spec](docs/superpowers/specs/2026-10-13-folk-dance-player-electron-design.md): what the app does and how it's built
- [Implementation plans](docs/superpowers/plans/)
- [CHANGELOG.md](CHANGELOG.md): release notes
- [CONTRIBUTING.md](CONTRIBUTING.md): how to work on the project
- [AGENTS.md](AGENTS.md): guide and decision log for AI agents and contributors

## Acknowledgements

Inspired by **MITPlayer**, the Visual Basic app many organizers used for years. Thank you for
showing how this should work.
