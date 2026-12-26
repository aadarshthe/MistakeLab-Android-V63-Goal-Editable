# MistakeLab V63 — Synchronization QA and release candidate

**Status:** local regression checks passed; production cross-device acceptance remains BLOCKED pending the owner's authenticated web and phone test. No production record or schema was changed. The public GitHub Pages landing page was observed to display V58.1, not V62, on 26 December 2026 (India time).

## Executive summary

P0: A mock library must be identical on the website and phone for the same Supabase UUID and exam goal. The current deployed website and installed app may be different versions. Both V63 artifacts contain the same cloud controller and exam-goal model. Deploy the web source and install the APK before comparing.

Confirmed defects in V62 source:
- **P0: PDF failure blocks quiz sync.** In `js/11-supabase-data-sync.js`, old `encode()` attempted to upload every source attachment before changing `mistakelab_workspaces`. Missing bytes or a Storage permission/network error threw before the database write. V63 `encode` (line 48) serializes structured tests independently; `retryAttachment` (line 51) retries one local PDF separately. A phone can receive complete extracted questions even before original PDFs are available.
- **P0: Guest records are not account records.** `enter()` (line 78) switches from IndexedDB key `all` to `cloud:<UUID>`. A test created while signed out does not move automatically. V63 `mlRecoverGuestTests` (line 118) explicitly copies new test IDs and their available source references from the selected goal, with confirmation and without deleting guest records. Attempts and other guest study data are intentionally not migrated by this action.
- **P1: Entering Tests did not always initiate a refresh on web.** V63 `45-exam-goal-ui.js` line 126 calls sync on entry; line 137 adds Sync tests, Check sync, and Recover guest tests.
- **P1: Insufficient evidence in the old diagnostic.** V63 line 142 compares the account fingerprint, project, active goal, cloud/local revision, test count, question count and deterministic structured-content fingerprint. The fingerprint is a non-cryptographic diagnostic, not proof against deliberate collisions. Optional storage upload/download is explicitly opt-in.
- **P0: Actual root cause for this specific account is not established** until diagnostic readings are obtained. The observed V58.1 deployed website is direct evidence of a deployment version mismatch, not proof that the mismatch alone caused the missing tests.

## Architecture and inspected paths

The Android app uses native Compose for Home/Planner/Backlog and a local WebView for the full test library and quiz workflow. `MainActivity.kt` invokes sync on foreground; `LegacyWorkspaceActivity.java` loads bundled HTTPS asset-origin files; `43-native-workspace.js` dispatches the Tests route to the shared web UI. There is no separate native Room test library to reconcile in this release.

Web and Android use the same public Supabase project configuration in `10-supabase-public-config.js`, same `11-supabase-data-sync.js`, same `44-exam-goal-model.js` and same UI in `45-exam-goal-ui.js`. Authentication resolves `session.user.id`; the read and write filter is `user_id`. Private PDFs use `mistakelab-private` and owner-prefixed object paths. The account payload is one JSON document in `mistakelab_workspaces` with revision and update time. V62+ stores additional goals under `goalWorkspaces62`, preserving the UPSC root when present. No database migration is required for these client-side changes. Actual RLS definitions, database response limits, server logs and cross-account enforcement were not inspected because authorized Supabase console/session access is absent.

Data flow:
1. Import PDF or text → extracted question array (`qs`) and source refs → save local IndexedDB.
2. After a short debounce, authenticate session → write structure using revision compare-and-swap → persist acknowledged revision on device.
3. Other signed-in device retrieves row on login, foreground, Tests entry, manual refresh or 20-second polling; restores goal-specific library without downloading PDFs.
4. Pending source files with local bytes are retried separately. PDF viewer downloads an authorized source on demand. Failed source PDF is clearly reported; if no local bytes exist, only its original PDF may need re-uploading, not the quiz.
5. Concurrent revision changes fail safely rather than overwriting; export backup before manual conflict recovery. No automatic record-level merge is implemented. A race after upload and before metadata commit can leave an unreferenced private object; it does not delete data or overwrite a newer database copy.

Inspected relevant bundled source: `02-app-core.js` (IndexedDB), `03-exam-and-reports.js` (quiz lifecycle), `10-supabase-public-config.js`, `11-supabase-data-sync.js`, `14-source-document-viewer.js`, `31-workspace-navigation.js`, `42-mobile.js`, `43-native-workspace.js` (Android), `44-exam-goal-model.js`, `45-exam-goal-ui.js`, Kotlin activity and Java WebView activity, Gradle files and GitHub Actions workflows. This is a targeted sync audit, not a claim that all third-party vendor implementation files were reviewed.

## Test results

Live tests below are BLOCKED, not PASS, whenever a signed-in browser/Android or real backend is essential. Isolated checks used the actual JavaScript controller in an in-memory VM with mocked Supabase/IndexedDB. See `qa/sync-stress.test.cjs` and test logs in source ZIPs.

| ID | Expected | Actual evidence / status | Severity | Next action |
|---|---|---|---|---|
| SYNC-001 | Existing web tests visible on phone | BLOCKED: no account/phone; cloud hydration isolated test passed | P0 | Compare diagnostic on both |
| SYNC-002 | Web creation reaches Android | BLOCKED live; simulated structured payload round trip passed | P0 | Create disposable test on web |
| SYNC-003 | Android creation reaches web | BLOCKED live; same shared controller | P0 | Create disposable test on phone |
| SYNC-004 | Web rename propagates | BLOCKED | P1 | Rename disposable web test |
| SYNC-005 | Android rename propagates | BLOCKED live; isolated rename passed | P1 | Rename on phone |
| SYNC-006 | Web deletion propagates | BLOCKED | P1 | Delete disposable web test |
| SYNC-007 | Android deletion propagates | BLOCKED live; isolated deletion passed | P1 | Delete disposable Android test |
| SYNC-008 | Android completion reaches web | BLOCKED live; isolated completed attempt retained | P0 | Submit disposable test |
| SYNC-009 | Web completion reaches Android | BLOCKED | P0 | Submit disposable test |
| SYNC-010 | Web paused progress resumes on Android | FAIL by source inspection: live quiz key is device-local | P1 | Future conflict-safe shared draft protocol |
| SYNC-011 | Android paused progress resumes on web | FAIL by source inspection: same limitation | P1 | Future conflict-safe shared draft protocol |
| SYNC-012 | Bookmarks sync | BLOCKED live | P1 | Bookmark disposable question |
| SYNC-013 | Notes sync | BLOCKED live | P1 | Add note, compare on phone |
| SYNC-014 | 25 questions intact | PASS isolated: exact payload equality; live BLOCKED | P0 | Compare live |
| SYNC-015 | 50 questions intact | PASS isolated: exact payload equality; live BLOCKED | P0 | Compare live |
| SYNC-016 | 100 questions intact | PASS isolated: exact payload equality; live BLOCKED | P0 | Compare live |
| SYNC-017 | Force-stop/reopen | BLOCKED | P1 | Real phone lifecycle |
| SYNC-018 | Sign out/in restore | BLOCKED | P0 | Backup and sign in |
| SYNC-019 | Fresh install restore | BLOCKED | P0 | Separate clean device; do not uninstall existing app |
| SYNC-020 | Expired auth recovery | BLOCKED | P1 | Test staging expired session |
| SYNC-021 | Wi-Fi/mobile switch | BLOCKED | P1 | Phone connectivity |
| SYNC-022 | Offline edits reconnect | PASS isolated network failure/retry; live BLOCKED | P0 | Offline disposable test |
| SYNC-023 | Concurrent writes preserve data | PASS isolated stale CAS protection; live BLOCKED; manual conflict resolution | P0 | Concurrent disposable edits |
| SYNC-024 | No duplicates on repeated pulls | PASS isolated + guest recovery; live BLOCKED | P0 | Repeat sync |
| SYNC-025 | Synchronized test opens | BLOCKED real UI; structured content intact in VM | P0 | Open and inspect |
| SYNC-026 | Original PDF downloads | BLOCKED live; failure isolation and retry success PASS isolated | P1 | Optional private storage diagnostic and open PDF |
| SYNC-027 | Goal isolation | PASS isolated UPSC/JEE switching and canonical serialization; live all goals BLOCKED | P0 | Switch each goal |
| SYNC-028 | Cross-account isolation | BLOCKED; source uses UUID and owner prefix but actual RLS not verified | P0 | Authorized second account on staging |
| SYNC-029 | V61/V62 data survives update | BLOCKED installed migration; existing shape preserved by code | P0 | Install compatible update; compare count |
| SYNC-030 | Failure/retry no overwrite | PASS isolated; live BLOCKED | P0 | Simulate intermittent connection |

Local regression suite: web 28/28, bundled Android JS 37/37, isolated sync 11/11. Existing native unit tests were invoked by Gradle (cached result: 2 tests passed). Static validation of all script paths and manifests passed. Full UI regression of each original planner, test and analytics feature on an Android device was not executed. No visual theme files or marking schemes changed.

## Local performance evidence

Synthetic libraries, 100 questions per test, ten measured samples after two warmups. Only structured clone, metadata serialization and JSON parse on this execution host; not network, storage or UI latency. For ten samples p95 is the maximum by nearest-rank.

| Tests | Questions | JSON bytes | Median ms | p95 ms | Worst ms |
|---:|---:|---:|---:|---:|---:|
| 10 | 1000 | 288444 | 3.53 | 5.51 | 5.51 |
| 50 | 5000 | 1441764 | 32.99 | 64.65 | 64.65 |
| 100 | 10000 | 2883414 | 94.28 | 164.81 | 164.81 |
| 250 | 25000 | 7208664 | 130.46 | 271.46 | 271.46 |
| 500 | 50000 | 14417414 | 356.78 | 892.73 | 892.73 |

Large libraries still load one JSON document; production payload limits and mobile memory should be measured. No realtime subscription is introduced. Polling means cross-device visibility may take around 20 seconds plus network time; manual Sync tests can refresh earlier. Five-second realtime target not demonstrated. No live screenshots of matching libraries or sanitized database/network evidence available.

## Deployment and physical verification

1. Back up existing data on both platforms (use app export). Do not reset, clear storage or uninstall.
2. Replace existing website files with the extracted V63 Web Source contents at the repository root (index.html directly in root), commit and push. Wait for GitHub Pages deployment. Reload and confirm V63.0 on the public landing page. URL observed: https://aadarshthe.github.io/Mistake-Lab-UPSC-Prelim-2027/
3. Install V63 APK over compatible V62 build. If Android reports an incompatible signature or different app, do not uninstall; instead export existing data and stop for assistance. GitHub Actions debug signatures can differ from this delivered APK.
4. Sign in on web and phone with the same account. Select UPSC on both; open Tests → Sync tests. Wait for status.
5. Open Tests → Check sync → Run live check on both. Leave storage option unchecked for the first run. Compare project host, account fingerprint, goal, cloud/local counts, question counts, revision and test fingerprints. Send screenshots of the diagnostic only, not passwords, tokens or raw question content.
6. If website guest count is positive and cloud library absent/missing tests, use Recover guest tests on that browser after backup; confirm copy. This does not re-import PDFs; guest records are retained and duplicate IDs skipped. Wait for acknowledgment. Repeat the diagnostic on Android.
7. Open an existing synchronized test on the phone; verify options/explanations, and try one disposable test created on web and one on phone. Record timestamps of visibility, submit and compare results. Rename/delete only the disposable tests. Switch to a second goal and back; verify old UPSC remains.
8. Optional: use the private storage checkbox to test a temporary file upload/read/delete, then open an existing PDF. This does not change the workspace row.
9. If a revision conflict appears, export backup and share the diagnostic; do not blindly reload or reset. If fingerprints differ with the same counts, report the mismatch.

## Release assessment

Release candidate for controlled QA, not production-verified. Actual existing mock visibility, actual opening, both-direction live sync, actual RLS and production performance remain release gates. No schema or database policy change; no user data touched. The implementation retains multi-goal, green design, existing native header and quiz functionality.

## Changelog

- Save structured test library independently of private PDF uploads.
- Deferred attachments with retry and safe revision checks.
- Preserve matching pending local PDFs during cloud hydration.
- Add explicit guest-test recovery with ID deduplication.
- Refresh on Test section entry and provide device/cloud comparison.
- Build version 63.0, version code 65.

### Build verification
Gradle 8.9 offline build with JDK 17, SDK 35: BUILD SUCCESSFUL, including lintDebug and assembleDebug. Debug APK signature and package are compared to V62 during packaging. Existing native unit test results were cached; no physical installation was performed.
