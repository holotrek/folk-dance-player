# 1.0.1 patch: Apple Music sync failures and notices (Plan 31) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sync with Apple Music stops showing a red "Couldn't sync" toast for a read that a retry would fix, never stacks identical toasts, says "There were some issues with the sync with Apple Music" when a sync worked but some files couldn't be read, and lets the organizer dismiss those per-file errors so they stop coming back.

**Spec:** No release spec for a patch; the issues are the requirements: #123 (toast wording, per-file dismissal, stacking, failure toast after a retry) and #76 (the 30 s read timeout). Background: `docs/superpowers/specs/2026-10-15-apple-music-sync-design.md` §3.3 (controller), §5 (the engine), §6.5 (notices), §7.1 (summary). More 1.0.1 items may be added to this plan later as new tasks.

**Evidence (2026-12-20, 1.0.0 log):** `17:31:07 Synced` · six `Sync with Apple Music failed: The Music library reader did not finish within 30 s` over five minutes (one per window focus, each waiting the full 30 s) · `17:36:38 Synced` with no change. The "Last synced" line was correct (it shows the last success); the failures were visible only as toasts that never close.

**Architecture:** Main's `AppleSync` reads the library through a `LibrarySource`; a new pure `readWithRetry` wraps that read with escalating timeouts. Notices stay one-per-occurrence from main, and the renderer gives each kind a fixed toast id so a repeat replaces instead of stacking and a later successful sync closes the failure toast. Dismissals are a setting (`appleSync.dismissed`, a list of `{ path, detail }`) applied in `AppleSync.finished`, so the stored last result, the toast and the status line all agree.

**Tech Stack:** TypeScript, Electron main + React renderer, Mantine (`@mantine/notifications`), Vitest.

## Global Constraints

- Main owns all state; the renderer calls channels in `src/shared/contract.ts`.
- A setting, not a migration, for dismissals (settings are validated on read and write; a bad stored value falls back to the default).
- Mantine components; custom CSS only in co-located `*.module.css` (none expected here).
- Test-first (Vitest); conventional commits ending with the attribution line; one `CHANGELOG.md` line under `[Unreleased]` → `### Fixed` per user-facing change, in the same commit; an AGENTS.md decision for Tasks 1 and 4.
- Side failures never stop the music (main spec §10.1): nothing here may throw into the caller.
- Only unit tests, `npm run typecheck`, `npx prettier --check .` and `npm run build` during implementation (CI runs e2e).
- Do not bump the version in this plan; Prepare Release does that.

## Review Focus

Failure modes the issues imply but no task would test by default (each has its test in the owning task):

1. A window focus while a retry sequence is running must not start a second sequence, and a sequence that ends in failure must not immediately start another because `again` was set (Task 1).
2. Sync turned off while a retry is waiting: no further attempts, no failure toast (Task 1).
3. Two different failures in a row (timeout, then "unavailable") must each still be shown once, and the same failure repeating must not re-toast (Task 2).
4. The same unreadable file reported by every sync must toast once, not every sync; a different set of files toasts again (Task 3).
5. A dismissed file whose reason changes (a different `detail`) comes back; a path in a different Unicode form (NFC vs NFD) counts as the same file (Task 4).

---

## Files touched

- `src/main/apple-sync/library-source.ts`: `timedOut` on a failed read; `READ_TIMEOUTS_MS`.
- Create `src/main/apple-sync/read-with-retry.ts` (pure): `readWithRetry`.
- `src/main/apple-sync/apple-sync.ts`: use `readWithRetry`; `syncOnce` reports failure to `loop`; issues notice; dismissals (`dismiss`, `undismiss`, filter in `finished`, `status().dismissed`).
- `src/shared/apple-sync.ts`: `AppleSyncNotice` gains `issues`; `DismissedFile`, `isDismissed`, `unreadableCount`; `AppleSyncStatus.dismissed`.
- `src/shared/settings.ts`: `appleSync.dismissed`.
- `src/shared/contract.ts`, `src/main/ipc/apple-sync-handlers.ts`: `appleSync:dismiss`, `appleSync:undismiss`.
- `src/renderer/src/apple-sync/AppleSyncNotices.tsx`: fixed ids, `issues` content, hide on a newer sync.
- `src/renderer/src/apple-sync/SyncSummaryView.tsx`, `AppleSyncStatusBar.tsx`: Dismiss buttons, dismissed list, issue count in the status line.
- Tests: `tests/main/apple-sync/read-with-retry.test.ts` (new), additions to `library-source.test.ts`, `apple-sync.test.ts`; `tests/renderer/apple-sync/notices.test.tsx`, `apple-sync-controls.test.tsx`; `tests/shared/apple-sync.test.ts`; `tests/main/settings/settings-store.test.ts`; the fake API in `tests/renderer/fake-api.ts` if it lists channels or settings.
- Docs: sync spec §3.3/§6.5/§7.1, AGENTS.md decisions, `CHANGELOG.md`, `docs/manual-testing/pre-release-hardware.md` (section H).

---

### Task 1: Retry a timed-out Music read with longer timeouts (#76)

**Files:**
- Modify: `src/main/apple-sync/library-source.ts`, `src/main/apple-sync/apple-sync.ts` (`syncOnce` ~l.299, `loop` ~l.289)
- Create: `src/main/apple-sync/read-with-retry.ts`
- Test: `tests/main/apple-sync/read-with-retry.test.ts`, `tests/main/apple-sync/library-source.test.ts`, `tests/main/apple-sync/apple-sync.test.ts`

**Interfaces:**
- Produces: `SnapshotResult`'s failed variant gains `timedOut?: true` (set only when the helper was killed at its timeout); `export const READ_TIMEOUTS_MS: readonly number[] = [30_000, 45_000, 75_000, 135_000]` (about 285 s in all); `export async function readWithRetry(source: LibrarySource, schedule: readonly number[], hooks: { cancelled: () => boolean; onRetry: (failedAfterMs: number, nextMs: number) => void }): Promise<SnapshotResult>` in `read-with-retry.ts`.
- `PERMISSION_TIMEOUT_MS` (turning sync on) is unchanged and not retried.

- [ ] **Step 1: Failing tests**
  - `library-source.test.ts`: a helper run with `timedOut: true` gives `{ ok: false, reason: 'failed', timedOut: true }` with the existing 30 s detail; a non-timeout failure has no `timedOut`.
  - `read-with-retry.test.ts` with a fake `LibrarySource` that records the `timeoutMs` it was given: (a) first read succeeds → one call, timeout 30 000; (b) timeout, timeout, success → calls get `30000, 45000, 75000`, `onRetry` called twice with `(30000, 45000)` and `(45000, 75000)`, result is the success; (c) every attempt times out → four calls, returns the last timeout result; (d) a non-timeout failure (`denied`, `unavailable`, `failed` without `timedOut`) returns at once, no retry; (e) `cancelled()` true after the first timeout → exactly one call.
  - `apple-sync.test.ts` (fake source and the existing helpers there): a read that times out once then succeeds ends `idle` with `lastResult` set and **no** `failed` notice and one `log.warn` for the retry; all attempts timing out gives exactly one `failed` notice; turning sync off between attempts makes no further read and no notice; **a focus (`request()`) during a failing sequence does not start a second sequence** (source call count equals the schedule length after the first sequence ends and the loop returns).
- [ ] **Step 2: Run** `npx vitest run tests/main/apple-sync` → the new tests FAIL.
- [ ] **Step 3: Implement** `timedOut` in `createHelperSource` (it already has `result.timedOut`), then `readWithRetry` (loop over `schedule`; return at once unless `!ok && timedOut`; stop when `cancelled()` or the schedule is exhausted).
- [ ] **Step 4: Wire it:** in `syncOnce` replace `this.deps.source.read()` with `readWithRetry(this.deps.source, READ_TIMEOUTS_MS, { cancelled: () => !this.enabled, onRetry })`, where `onRetry` logs `Music library read timed out after N s; trying again with M s` at `warn`. State stays `syncing` throughout. Make `syncOnce` return `Promise<boolean>` (true when it ended in `fail()` or a pause) and have `loop` stop instead of repeating when it returns true: a failed sequence must not restart because `again` was set by a focus.
- [ ] **Step 5: Run** `npx vitest run tests/main/apple-sync` → PASS.
- [ ] **Step 6: Docs and commit.** Sync spec §3.3 (retry schedule, failure only after the last attempt); AGENTS.md decision "A timed-out Music read is retried with longer timeouts (30, 45, 75, 135 s) and only the last failure is shown", noting the evidence above, that the permission read keeps 300 s, and _Rejected:_ a fixed longer single timeout (a hung Music would block a whole minute-long attempt per focus), a pause between attempts (the timeouts are the wait); CHANGELOG Fixed: "Sync with Apple Music no longer reports a failure when Music is just slow to answer: it waits longer and tries again before telling you."

```bash
git commit -m "fix: retry a timed-out Music library read with longer timeouts (#76)"
```

---

### Task 2: One failure toast, closed when a sync succeeds (#123)

**Files:**
- Modify: `src/renderer/src/apple-sync/AppleSyncNotices.tsx`
- Test: `tests/renderer/apple-sync/notices.test.tsx`

**Interfaces:**
- Consumes: `api.on('appleSync:notice')`, `api.on('appleSync:state')`, `api.invoke('appleSync:status')` (existing).
- Produces: `export const noticeId = (kind: AppleSyncNotice['kind']): string` returning `` `apple-sync-${kind}` ``; `showNotice(notice)` which calls `notifications.hide(id)` then `notifications.show({ id, ...noticeContent(notice), autoClose })`, so a repeat replaces the toast still showing.

- [ ] **Step 1: Failing tests** (mock or spy on `notifications` as the existing file does): two `failed` notices in a row leave one failed toast (the first id is hidden before the second is shown, same id both times); a `failed` and a `denied` notice use different ids; after a `failed` notice, an `appleSync:state` event whose `lastResult.finishedAt` differs from the one `appleSync:status` returned at mount hides `apple-sync-failed`; a state event with the same `finishedAt` (or a still-failing state) does not.
- [ ] **Step 2: Run** `npx vitest run tests/renderer/apple-sync/notices.test.tsx` → FAIL.
- [ ] **Step 3: Implement** `noticeId`, `showNotice`, and in the effect read the baseline `finishedAt` with `appleSync:status` (ignore a late answer after unmount, as `useAppleSync` does) and hide the failed toast when a state event brings a later `finishedAt`. Keep `autoClose` as it is (6000 for `changed`, otherwise off).
- [ ] **Step 4: Run** the same file → PASS. Run `npx vitest run tests/renderer/apple-sync` for regressions.
- [ ] **Step 5: Docs and commit.** CHANGELOG Fixed: "Sync with Apple Music's warning toasts no longer pile up: a repeat replaces the one on screen, and the failure toast closes by itself when a later sync works."

```bash
git commit -m "fix: show one toast per Apple Music sync problem and close it when sync recovers (#123)"
```

---

### Task 3: "There were some issues" when a sync worked but files couldn't be read (#123)

**Files:**
- Modify: `src/shared/apple-sync.ts`, `src/main/apple-sync/apple-sync.ts` (`finished`), `src/renderer/src/apple-sync/AppleSyncNotices.tsx`, `src/renderer/src/apple-sync/AppleSyncStatusBar.tsx` (`StatusLine`)
- Test: `tests/shared/apple-sync.test.ts`, `tests/main/apple-sync/apple-sync.test.ts`, `tests/renderer/apple-sync/notices.test.tsx`, `tests/renderer/apple-sync/apple-sync-controls.test.tsx`

**Interfaces:**
- Produces in `src/shared/apple-sync.ts`: `AppleSyncNotice` gains `{ kind: 'issues'; message: string | null; count: number }` (`message` is the usual "Synced with Apple Music: …" text when the sync also changed something, so one toast carries both); `export const unreadableCount = (s: SyncSummary): number` (`s.unreadable.length`).
- Texts: title `There were some issues with the sync with Apple Music`; body `<message. >N file(s) couldn't be read. Details on the Music page lists them.` (singular for 1); color `yellow`; no auto close. Status line: `Last synced 12:36 PM — no changes · 1 couldn't be read`.

- [ ] **Step 1: Failing tests**
  - Shared: `unreadableCount`.
  - Main (`apple-sync.test.ts`): a sync whose summary has one unreadable file and no changes sends one `issues` notice with `message: null, count: 1`; the same unreadable file on the next sync sends **nothing** (it is the same set); a different set sends another; once a sync has none, the next sync with one sends again; a sync with changes and an unreadable file sends a single `issues` notice (not also `changed`) with `message` set; a sync with changes and the already-noticed unreadable set sends the usual `changed` notice.
  - Renderer: `noticeContent` for `issues` (title, singular/plural body, yellow, with and without `message`); the status line shows `· 1 couldn't be read` only when there are unreadable files.
- [ ] **Step 2: Run** the four files → FAIL.
- [ ] **Step 3: Implement** in `AppleSync.finished`: keep a private `noticedIssues: string | null` (the sorted unreadable paths joined; reset to null when there are none). When the set is non-empty and differs from `noticedIssues`, send `issues` instead of `changed`; otherwise the existing `changed` / quiet-refresh logic. Not persisted across launches: a standing problem toasts once per launch until dismissed (Task 4). Add the `issues` case to `noticeContent` and the count to `StatusLine`.
- [ ] **Step 4: Run** the same files → PASS.
- [ ] **Step 5: Docs and commit.** Sync spec §6.5 (new notice) and §7.1; CHANGELOG Fixed: "When a sync with Apple Music works but some files couldn't be read, it now says \"There were some issues with the sync with Apple Music\" (once, not on every sync) instead of reporting a failure, and the Music page's status line shows how many."

```bash
git commit -m "fix: report per-file sync problems as issues, not a failed sync (#123)"
```

---

### Task 4: Dismiss "Couldn't be read" files (#123)

**Files:**
- Modify: `src/shared/apple-sync.ts`, `src/shared/settings.ts`, `src/shared/contract.ts` (channel types ~l.223 and the channel list ~l.346), `src/main/ipc/apple-sync-handlers.ts`, `src/main/apple-sync/apple-sync.ts`, `src/renderer/src/apple-sync/SyncSummaryView.tsx`, `src/renderer/src/apple-sync/AppleSyncStatusBar.tsx`
- Test: `tests/shared/apple-sync.test.ts`, `tests/main/settings/settings-store.test.ts`, `tests/main/apple-sync/apple-sync.test.ts`, `tests/renderer/apple-sync/apple-sync-controls.test.tsx`, fake API if needed

**Interfaces:**
- Produces: `export interface DismissedFile { path: string; detail: string }`; `export const isDismissed = (list: readonly DismissedFile[], item: ImportSummaryItem): boolean` (same path compared in NFC, same `detail ?? ''`); setting `'appleSync.dismissed': DismissedFile[]` (default `[]`; validator: array of at most 5 000 `{ path: string, detail: string }`); `AppleSyncStatus.dismissed: DismissedFile[]` (and `APPLE_SYNC_OFF.dismissed = []`); channels `'appleSync:dismiss': { args: [items: ImportSummaryItem[]]; result: void }` and `'appleSync:undismiss': { args: [items: DismissedFile[]]; result: void }`; `AppleSync.dismiss(items)` / `undismiss(items)`.
- Behavior: `finished` removes dismissed items from `summary.unreadable` before it stores `lastResult` and before the issue notice and count (so a dismissed file never counts as an issue); `dismiss` appends to the setting (no duplicates), removes the items from the stored `lastResult.unreadable` and emits status (no `library:changed`); `undismiss` removes them from the setting and requests a sync so they show again if still unreadable.
- UI: in the Last sync dialog's **Couldn't be read** panel each file has a **Dismiss** button and the panel has **Dismiss all**; below the summary a **Dismissed files (N)** accordion (hidden when empty) lists each with **Stop ignoring** and has **Stop ignoring all**. `SyncSummaryView` gets an optional `onDismiss?: (items: ImportSummaryItem[]) => void` (the first-sync dialog passes none, so it shows no buttons).

- [ ] **Step 1: Failing tests**
  - Shared: `isDismissed` matches NFC/NFD forms of one path, and not a different `detail`.
  - Settings: the default is `[]`; a wrong-shaped stored value falls back to `[]`; a valid list round-trips.
  - Main: a dismissed unreadable file is absent from the stored `lastResult`, produces no `issues` notice and no count; the same path with a different `detail` is shown; `dismiss` updates the stored last result and `status().dismissed` and emits status once; `undismiss` triggers a sync and the file reappears when the fake engine reports it again; dismissing twice stores it once.
  - Renderer: clicking **Dismiss** on a file invokes `appleSync:dismiss` with that item; **Dismiss all** passes every unreadable item; the dismissed accordion appears only when `status.dismissed` is non-empty, and **Stop ignoring** invokes `appleSync:undismiss`.
- [ ] **Step 2: Run** the five files → FAIL.
- [ ] **Step 3: Implement** the types, setting, channels (add both names to the contract's channel list, the handlers' `Pick` and the handlers object), the `AppleSync` methods and filter, and the two components. The accordion reuses the layout of `SyncSummaryView`'s categories; no new CSS.
- [ ] **Step 4: Run** the five files and `npx vitest run tests/renderer tests/main/ipc` → PASS (a test enumerating channels or settings keys will need the two channels and the new key).
- [ ] **Step 5: Docs and commit.** AGENTS.md decision: "A file that can't be read is dismissed by path and reason, stored in the `appleSync.dismissed` setting and applied in `AppleSync.finished`." Why: the same file recurred on every sync; a setting needs no migration and is personal data; keyed by `{path, detail}` so a changed reason resurfaces; applied where the summary is stored so the toast, status line and Details agree. _Rejected:_ a table (a migration for a short list); dismissing by Apple persistent ID (the summary items have only a path); dismissing every category (only unreadable is noisy; the others are information). Sync spec §7.1. Hardware checklist section H, new step: with a deliberately corrupt audio file in Music, sync shows the "issues" toast once; Details lists it; Dismiss removes it and the next sync is quiet; Stop ignoring brings it back. CHANGELOG Fixed: "In the Music page's Last sync details you can dismiss a file that couldn't be read so it stops being reported on every sync; **Dismissed files** lists them and lets you stop ignoring them."

```bash
git commit -m "feat: dismiss files that sync with Apple Music couldn't read (#123)"
```

---

## Final verification (after Task 4)

- [ ] `npx prettier --check .`, `npm run typecheck`, `npm test`, `npm run build` all exit 0 (check exit codes, do not grep the output).
- [ ] Hardware checklist step 21 (the old 30 s question from #76) updated to say the read now retries; close #76 and #123 from the PR with `Closes`.
- [ ] Hand off for the release: Prepare Release → 1.0.1 (not part of this plan).
