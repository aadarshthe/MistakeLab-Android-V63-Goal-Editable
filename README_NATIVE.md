> Current release: see README_V63.md for synchronization QA and upgrade instructions.

# MistakeLab V60 — Stability & Performance Edition

**Development/debug build — not a production release.**

## V60 changes

- Per-render library classification/attempt index; stable filters, ordering and labels.
- Linear revision-minute allocation; same schedule and rounding.
- Quiz submission stays active until the save resolves, blocks concurrent submission, rolls back the attempted records on storage failure, and retains the unfinished attempt.
- PDF cover/page-boundary recovery for the real Polity booklets: 49/50 → 50/50 and 99/100 → 100/100 text-parser question candidates; review accuracy manually.
- Native bridge and Android Back callback timeouts with late-result invalidation; no automatic replay of mutating actions.
- Explicit platform backup/transfer exclusions; manual workspace backup remains available.
- Debug application ID is intentionally **com.mistakelab.upsc.mobile.v60dev** (MistakeLab Native V60). V59 and Compatibility remain separate; export local-only data before moving versions.
- Source, APK, report, test evidence and benchmark reproduction scripts accompany this delivery.

## V59 foundation (retained)

This is the native Kotlin/Compose continuation of V57, not a finished native production release.
The original indexedDB-backed workspace remains the single source of truth. The web origin,
Supabase data format, application ID, existing quizzes, reports, study hours, revision engine,
file imports, export, reminders and account functions are preserved.

## Improvements

- Fixed the reported Android lint source error by replacing the deprecated async back override
  with lifecycle-bound OnBackPressedDispatcher. Arrow-forward icons use AutoMirrored.
- Native Home, Daily Planner and Overdue Reviews use Compose and Manrope in existing light and
  pitch-black green glass themes. The full planner and backlog remain available for scheduled
  tests, partial status, rescheduling and other advanced workflows.
- Event-driven invalidation on rendering, route changes and dialog eligibility, with a 15-second
  watchdog only while foregrounded. Snapshot computation buckets checkpoints by date. Native
  lists are lazy and cap each day and overdue preview to 100, with exact totals and links to the full workspace.
- Guarded checkpoint saves, failure rollback, serialized native actions, lifecycle generation guards.
- Missing remote row with a previously saved revision now reports a conflict rather than a false
  successful sync. Manual sync requested during an ongoing sync is queued; new edits during a sync
  trigger another attempt. IndexedDB, optimistic revision writes and account separation are retained.
- Export file writing runs off the UI thread; max 15 MiB file size matches the existing WebView limit.
- CI runs all JS checks, Kotlin unit tests, Android lint and APK assembly. It explicitly resolves the
  existing runner SDK manager binary rather than relying on a PATH entry. Reports upload even on failure.

## Build and test

Android Studio: open this extracted directory (contains settings.gradle), use JDK 17, Gradle 8.9,
AGP 8.7.3, Kotlin 2.0.21, compile/target SDK 35, min SDK 24. Install the SDK platform and tools.
There is no embedded Gradle wrapper binary; use Gradle 8.9 or the supplied GitHub Actions workflow. The project explicitly selects Android Build Tools 35.0.0.

In your existing Android repository, create a development branch, copy the extracted files over
the repository root (including .github and .gitignore), review the changes, commit and push.
A pull request to main now triggers the build. The debug APK is produced only after passing
unit tests and lint. Artifact: MistakeLab-60-Development-APK.

Verify manually on a phone: cold launch, sign-in/guest, back/dialogs, planner completion and undo,
import PDFs/text, finish/resume a quiz, account and theme, 320dp and large-font size, offline edit and
reconnect, then same-account second-device sync. Compare your backup before and after.
V60 debug package com.mistakelab.upsc.mobile.v60dev is separate from the release/compatibility app and previous V59 debug app.
Do not uninstall a version with local-only data without exporting the backup.

## Historical V59 verification record (not V60 results)

- Static source validation and 21 Node regression test cases passed.
- Gradle 8.9 / JDK 17 / Android SDK 35: testDebugUnitTest, lintDebug and assembleDebug completed successfully. Kotlin unit tests: 2 passed; Android lint: 0 errors, 5 warnings.
- Debug APK signature and ZIP integrity verified; contains the native Compose classes and 95 byte-identical Compatibility workspace assets. The native bridge is loaded from index.html; site-only .nojekyll is excluded from APK assets.
- Physical-device tests, live Supabase sync and measured performance remain pending.
- Native migration of tests, account/auth, PDF OCR, analytics and a native database with safe data
  migration/background sync remain pending. Do not add a second database or unattended background
  sync until migration/conflict protocols and end-to-end tests are complete.
- There is a separate **59 Compatibility APK**, built and signed from the previous Java shell with
  stability and sync improvements. It does not contain the Compose planner; do not mistake it for
  this native build. It uses the same production package and certificate as V56, while this debug
  development build is deliberately separate.
- The glass styling is original static material gradients, not actual Apple refraction.

## V60 verification commands

    cd app/src/main/assets
    python3 verify.py
    node --test tests/*.test.cjs
    cd ../../..
    node --test qa/sync-stress.test.cjs
    gradle --no-daemon :app:testDebugUnitTest :app:lintDebug :app:assembleDebug

For comparative JS benchmarks and text PDF tests see qa/README.md. Live synchronization, Android screen rendering, ANRs and physical-device performance remain unverified.

## V60.2 — Green design, glass title bar only

Based on V60.0, not V60.1: restores the original native green palette and all native page/card/dock layouts. The only native visual edit is the light-theme MistakeLab home title row: white/green frosted gradient, rounded edge, fine highlight and light static shadow. Dark theme, bundled workspace, planner, preferences and business logic are unchanged. The header is a lightweight glass approximation, not real-time backdrop blur.

The default debug application ID remains com.mistakelab.upsc.mobile.v60dev for existing repository builds. The supplied directly installable APK is built with `-PsideBySide` (application ID com.mistakelab.upsc.mobile.v602dev, label MistakeLab V60.2) because the old signing key was unavailable. It installs separately and does not overwrite the earlier app or automatically inherit its local data. Back up and use the supported backup/import or account sync workflow before switching. Do not uninstall the original app until you have verified your data.

Rebuild the side-by-side APK: `gradle -PsideBySide :app:assembleDebug`. Signing keys are not included in this source archive.
