# Contributing to Folk Dance Player

## Prerequisites

- macOS (primary platform)
- Node 24 and npm 12

## Setup

```bash
npm install
npm install-scripts approve esbuild   # npm 12 blocks install scripts until approved
npm run dev
```

**Gotchas:**

- **VS Code's terminal sets `ELECTRON_RUN_AS_NODE=1`.** That makes Electron run as plain Node, so `npm run dev` and `npm start` unset it. Do the same in any new script that launches Electron.
- **`npm run dev` and `npm start` use their own library**, `~/Library/Application Support/Folk Dance Player (dev)`, never your real one (a development build can upgrade a library past what an installed release can open). It starts empty; to use real data, copy `folk-dance-player.sqlite` into that folder. `FDP_USER_DATA=<folder>` picks another folder.
- **The Electron binary is downloaded by `postinstall`** (`install-electron`). Electron 44 has no install script of its own, and electron-vite fails with "Electron uninstall" without the binary. If that happens, run `npx install-electron`.
- **The packaged app needs Xcode's command line tools** (`xcode-select --install`): `npm run dist` compiles the Music library helper in `native/music-library/` with `swiftc`.
- **File dialogs can't be driven by end-to-end tests:** set `FDP_PICK_ATTACHMENT=<a file>` and the PDF (and slide image) pickers return it without opening a dialog.
- **`npm run dev` from VS Code's terminal can't read the Music library:** macOS asks on behalf of VS Code, which doesn't declare Music use. Test sync there with `FDP_APPLE_LIBRARY=<a snapshot JSON file> npm run dev`, and the real helper in the packaged app.

## Scripts

| Script                  | What it does                                    |
| ----------------------- | ----------------------------------------------- |
| `npm run dev`           | Run the app with hot reload                     |
| `npm start`             | Run the last production build                   |
| `npm run build`         | Typecheck, then build to `out/`                 |
| `npm run typecheck`     | TypeScript checks for main/preload and renderer |
| `npm test`              | All tests (Vitest: node + renderer projects)    |
| `npm run format`        | Prettier                                        |
| `npm run icon`          | Rebuild the app icon from the logo (macOS)      |
| `npm run build:helper`  | Build the Music library helper (macOS, Swift)   |
| `npm run dist`          | Build this system's installer into `dist/`      |
| `npm run test:e2e`      | End-to-end tests (Playwright) on the build      |
| `npm run test:e2e:dist` | The same tests on the packaged app              |

## Workflow

1. **Design changes go into the spec first** (`docs/superpowers/specs/`). Implementation follows a plan in `docs/superpowers/plans/`.
2. **Test-first:** write the failing test, make it pass, then commit.
3. **Use conventional commits** (`feat:`, `fix:`, `chore:`, `docs:`…). Commits made with an AI assistant end with its `Co-Authored-By:` line.
4. **For user-facing changes,** add a line under `## [Unreleased]` in `CHANGELOG.md` in the same commit, written for organizers.
5. **For decisions a future contributor would need to know,** add an entry to the Decisions log in `AGENTS.md`.

## Conventions

- **Prettier:** single quotes, no semicolons, 100 columns, no trailing commas.
- **UI:** use Mantine components first. Custom CSS only in a co-located `Component.module.css`, and only for layout, overrides or custom controls.
- **Renderers never touch Node or the database.** Everything goes through `window.api.invoke`.

## Common changes

- **Adding a dependency:** pin the exact version (no `^` or `~`), choose a release at least two weeks old, and say why in the commit message.
- **Changing the database:** add `src/main/db/migrations/00N-name.ts` and append it to `MIGRATIONS`. Never edit a migration that has been released.
- **Adding an IPC channel:**
  1. Add it to `InvokeContract` in `src/shared/contract.ts`.
  2. Add it to `INVOKE_CHANNELS`. Typecheck fails until you do.
  3. Implement it in `createHandlers`.

## Building the Windows installer (unsigned)

On a Windows machine with Node 24 (see `.nvmrc`) and npm 12: `npm ci`, then `npm run dist`. The
installer is `dist/Folk-Dance-Player-Setup-<version>.exe`, and the unpacked app is
`dist/win-unpacked/`. It is not signed, so SmartScreen shows "Windows protected your PC" (More info →
Run anyway). Installed per user, its library is in `%LOCALAPPDATA%\Folk Dance Player`. A development
run (`npm run dev`) uses `Folk Dance Player (dev)` under `%APPDATA%`. To see the Windows interface
from a Mac, run the unpackaged app with `FDP_PLATFORM=windows` (a packaged app ignores it); the PR Gate walks both tours that way (`npm run test:e2e:tour`). The
hardware checklist is `docs/manual-testing/pre-release-hardware-windows.md`.

## Continuous integration

GitHub Actions (spec §13.4) runs on every pull request and every push to main:

- **PR Gate:** formatting, typecheck, unit tests and build on Linux; the end-to-end tests on macOS; and the CHANGELOG check. The `main` ruleset requires all three before a pull request can be merged (and changes reach main only through pull requests).
- **The CHANGELOG check:** a pull request that changes `src/` must add a line to `CHANGELOG.md`. If nobody would notice the change, label the PR `no changelog`. Dependabot's PRs are skipped.
- **Adding an OS:**
  - **End-to-end tests:** add it to the `e2e` job's `matrix.os` in `pr-gate.yml` (for example `ubuntu-latest`, under a virtual display, or `windows-latest`), and add its check to the required checks of the `main` ruleset (Settings → Rules).
  - **Releases:** add `{ os: …, installer: … }` to the `build` job's matrix in `create-release.yml` (for Windows: `windows-latest`, `dist/*.exe`, `dist/*.exe.blockmap`, `dist/latest.yml`; done). `check-feed` checks every feed it finds in `dist/`. The Windows jobs in the PR Gate (`Unit tests (Windows)`, `End-to-end (windows-latest)`) are not required checks until you add them to the ruleset.
- **Pull requests from forks** run with read-only permissions and no secrets. GitHub asks a maintainer to approve a first-time contributor's runs.
- **Dependabot** opens weekly update PRs (npm packages and the workflows' actions), only for releases at least 14 days old. It skips major npm upgrades: make those on purpose (Vite stays on 7 for electron-vite 5; `@types/node` follows Node's major).

## Releasing

1. **Actions → Prepare Release → Run workflow** on main, with `major`, `minor`, `patch` or an exact version (for the very first release, `0.1.0`). It opens a **draft** "Release vX.Y.Z" pull request that bumps the version and dates the CHANGELOG's Unreleased notes. Its description carries the hardware checklist from [`docs/manual-testing/pre-release-hardware.md`](docs/manual-testing/pre-release-hardware.md). On the pull request, click **Approve workflows to run**: GitHub holds the PR Gate of a pull request opened by a workflow until someone approves it.
2. While it's a draft, build the `.dmg` with a **Create Release** dry run on the release branch (or `npm run dist`), install it, and tick the checklist in the description as you go. If something fails, close the pull request and delete its `release/vX.Y.Z` branch (Prepare Release can't push over it), fix the problem on main, and start again from step 1.
3. Check the version and notes, then click **Ready for review** (it starts nothing) and merge once the PR Gate's checks pass.
4. **Actions → Create Release → Run workflow** on main. It refuses a version that isn't higher than the last release or has no CHANGELOG section; otherwise it tests, builds the `.dmg` and the `.zip`, checks the update feed (`latest-mac.yml`) and the `.dmg` with the end-to-end tests, and publishes the GitHub release `vX.Y.Z` with the `.dmg`, the `.zip`, `latest-mac.yml` and the notes.
5. To try a release without publishing, tick **Dry run** (any branch): the `.dmg` is kept as a workflow artifact for a week.

### Signing and notarizing

`npm run dist` makes an **ad-hoc signed** app (`identity: '-'` in `electron-builder.yml`), so it builds for anyone and in CI without a certificate. It runs on Apple silicon, and a downloaded copy opens with System Settings → Privacy & Security → Open Anyway. To make a release build signed with a Developer ID (tested end to end):

1. Install the "Developer ID Application" certificate **and its private key** in your keychain (an "Apple Distribution" certificate is for the App Store and won't pass Gatekeeper). Check with `security find-identity -v -p codesigning`.
2. Build and sign (the identity is the name without the "Developer ID Application:" prefix):

   ```bash
   npm run build && env -u ELECTRON_RUN_AS_NODE npx electron-builder --mac --publish never \
     -c.mac.identity="<name> (<team>)" -c.mac.hardenedRuntime=true -c.mac.notarize=false
   ```

3. Check it: `codesign --verify --deep --strict "dist/mac-universal/Folk Dance Player.app"`.
4. Notarize the `.dmg` with `notarytool`, which shows progress and can be checked later (electron-builder's own notarize step is silent while it waits on Apple). Store credentials once with `xcrun notarytool store-credentials "Folk Dance Player"`, then:

   ```bash
   xcrun notarytool submit "dist/Folk-Dance-Player-<version>-universal.dmg" --keychain-profile "Folk Dance Player" --no-wait
   xcrun notarytool info <submission-id> --keychain-profile "Folk Dance Player"   # Accepted / Invalid
   xcrun stapler staple "dist/Folk-Dance-Player-<version>-universal.dmg"
   ```

   An account's first submission can take hours. Don't use `notarytool wait` in a terminal you need. The ticket is stapled to the `.dmg`, not the app inside it; check the app by mounting the dmg and running `spctl -a -t exec -vv` on it ("Notarized Developer ID"). `spctl` on the dmg itself says "no usable signature", which is normal: only the app is signed.

In CI, the certificate (as `CSC_LINK` and `CSC_KEY_PASSWORD`) and the App Store Connect key for notarization (`APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`) are secrets of the `Package` environment, passed to Create Release's build job.

### The Windows installer is unsigned

Create Release builds the Windows installer without a signature, so Windows shows SmartScreen's
warning, and Smart App Control (Windows 11) blocks it where it is turned on. The signed way in is the
Microsoft Store version, which Microsoft signs (design: `docs/superpowers/specs/2026-11-02-windows-store-design.md`).
The site tells Windows visitors that the direct download may be blocked. SignPath's free program
declined the project, so there is no signing service in the workflow.

### The Microsoft Store package

CI builds the Store package (an `appx`, unsigned: Microsoft signs it) in the PR Gate (job **Store
package (Windows)**) and in Create Release, and keeps it as the workflow artifact `store-package`
(it is never part of the GitHub release). To submit it:

1. In Partner Center, open the app → **Product management → Product identity**, and copy three values
   into repository **variables** (Settings → Secrets and variables → Actions → Variables; they are not
   secrets): `STORE_IDENTITY_NAME` (Package/Identity/Name), `STORE_PUBLISHER` (Package/Identity/Publisher,
   `CN=…`), `STORE_PUBLISHER_DISPLAY_NAME` (Package/Properties/PublisherDisplayName). Without them CI builds
   a placeholder package that cannot be submitted.
2. Run the PR Gate (or a Create Release dry run) and download the `store-package` artifact from the run.
3. In the submission's **Packages** step upload the `.appx`.

The package version is the app's (`1.4.0` is `1.4.0.0`; the Store reserves the fourth part). The Store
rejects a version that starts with 0, so the first package that can be submitted is from 1.0.0; a 0.x build
still works for testing and warns (`storeVersion` in `scripts/store.mts`). The Store version has no updater of its own (`Capabilities.store`): the Store updates
it. `npm run dist:store` builds the package on a Windows machine with the same variables set, or
`node scripts/store.mts --test` with a placeholder identity.

#### Submitting later versions with the workflow

After the first submission (made by hand in Partner Center), later versions can be sent by the
**Publish to Microsoft Store** workflow (`.github/workflows/publish-store.yml`), which uses the Microsoft
Store Developer CLI (`msstore`). It is separate from Create Release on purpose: a release never touches
the Store. It runs only when you start it, on `main`, and its job waits for your approval (the `Package`
environment). It rebuilds the package from the release's tag (the `store-package` artifact expires and
is not part of the GitHub release), so publish the GitHub release first.

One-time setup:

1. In the [Microsoft Entra admin center](https://entra.microsoft.com/) (the tenant associated with your
   Partner Center account; Partner Center → Account settings → Tenant can associate or create one),
   **App registrations → New registration**, any name, single tenant. Copy the **Application (client)
   ID** and the **Directory (tenant) ID**. Under **Certificates & secrets** make a **client secret** and
   copy its value at once (it is shown once, and expires: pick a date and put a reminder in your calendar).
2. In Partner Center → Account settings → **User management → Microsoft Entra applications**, add that
   application and give it the **Manager** role.
3. Copy your **Seller ID** from Partner Center → Account settings → Organization profile → Legal info (or
   Developer settings), and the app's **Store ID** (12 characters, such as `9N…`) from the app's
   **Product management → Product identity** page or its Store URL.
4. In GitHub → Settings → Environments → `Package` (required reviewers on), add the secrets
   `STORE_TENANT_ID`, `STORE_SELLER_ID`, `STORE_CLIENT_ID` and `STORE_CLIENT_SECRET`. In Settings → Secrets
   and variables → Actions → **Variables** add `STORE_PRODUCT_ID` (the Store ID; not a secret). The
   `STORE_IDENTITY_NAME`, `STORE_PUBLISHER` and `STORE_PUBLISHER_DISPLAY_NAME` variables from above are
   used too.

To run it: Actions → Publish to Microsoft Store → Run workflow, **Use workflow from: main**, give the
released version (`1.0.1`). Leave **Submit** unticked for a check: it rebuilds the package, signs in,
reads the app and the last submission's status and reports whether a submission is pending, and changes
nothing in the Store. The first time, and after rotating the secret, do this first. Then run it again
with **Submit** ticked: it uploads the package into a draft, puts that version's CHANGELOG notes in as
the release notes, and sends the submission to certification (the job ends there; certification takes
hours to days, and Partner Center emails the result). It stops without changing anything if a submission
is already pending (in certification, or a status it does not recognize); wait for it or cancel it in
Partner Center. A submission failed in certification does not block a new one.

The CLI creates the new submission from the last published one, so listing text, screenshots and prices
stay as they are in Partner Center; only the package and the release notes change, and a draft you were
editing in Partner Center is discarded by the upload. Change the listing in Partner Center. The CLI (and
its setup action) are pinned in the workflow; update them by hand like any other dependency, once a
release is at least two weeks old. If the submission API rejects the `.appx` or the notes edit, the
workflow fails before certification starts and the submission stays a draft you can finish in Partner
Center.

### Testing the remote

macOS ties the Accessibility permission to the app's code signature. A development run, an ad-hoc-signed build (such as 0.1.0) and the Developer ID release don't match each other, though a packaged copy of each is `com.folkdanceplayer.app`. An entry left by one of them can show as enabled in System Settings while the app reports it is not trusted, so the remote stays dead. When testing a real release after development builds, or after upgrading from an ad-hoc build, remove the app's entry with **−** in System Settings → Privacy & Security → Accessibility (or run `tccutil reset Accessibility com.folkdanceplayer.app`), quit, reopen, and allow it again. "Enabled in System Settings" is not proof the permission works; Settings → Remote control is the check.

Keys registered before the permission is allowed stay dead, so after allowing it the app shows a notice with **Restart**. A development run (`npm run dev`) is a different app to macOS and can't be trusted the same way; test the remote on the packaged app.

### Updates

An installed copy updates itself: it reads the newest GitHub release's `latest-mac.yml`, downloads the `.zip` it names in the background, and offers **Restart to Update** in a banner (the in-place updates design, `docs/superpowers/specs/2026-11-01-in-place-updates-design.md`). Each release therefore carries the `.dmg` (for a first install), the `.zip`, its `.blockmap` and `latest-mac.yml`, and Create Release refuses to publish unless `node scripts/release.mts check-feed dist` passes. Artifact names have no spaces on purpose: GitHub turns spaces in an uploaded name into dots, which would no longer match the names in `latest-mac.yml`.

Only a build signed with the Developer ID can swap itself in place, so a development run can check and download (with `FDP_UPDATE_URL`, below) but never installs. To rehearse a real update before releasing, on your Mac, with the Developer ID certificate installed (see Signing and notarizing):

1. Build and sign the release version, and install it: `npm run build:helper && npm run build && env -u ELECTRON_RUN_AS_NODE npx electron-builder --mac --publish never -c.mac.identity="<name> (<team>)" -c.mac.hardenedRuntime=true -c.mac.notarize=false`, then copy `dist/mac-universal/Folk Dance Player.app` to `/Applications`. (Notarizing is not needed for the rehearsal: nothing is downloaded through a browser, so nothing is quarantined.)
2. Make a throwaway newer version: `npm version <next patch> --no-git-tag-version`, and build and sign again the same way. Then restore the version (`git checkout package.json package-lock.json`).
3. Serve that build's feed: `cd dist && python3 -m http.server 8123` (it serves the new `latest-mac.yml` and `.zip`).
4. Open the installed copy against it, with a throwaway library: `open --env FDP_UPDATE_URL=http://localhost:8123 --env FDP_USER_DATA=/tmp/fdp-rehearsal "/Applications/Folk Dance Player.app"`. The hardware checklist says what to look for.

`FDP_UPDATE_URL` points the updater at a directory of files instead of the GitHub release; it is read only by the main process. It cannot install a foreign build: macOS still refuses an app not signed by the running app's identity, and the checksum must match.
