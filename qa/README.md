# V60 QA: repeatable measurements

Use Node.js 22+ and JDK 17 / Gradle 8.9 / SDK 35. All JVM and Node tests have isolated fixtures; do not execute destructive scenarios against a production Supabase account.

## Regression tests
From the Android root:

    node --test qa/sync-stress.test.cjs
    cd app/src/main/assets
    python3 verify.py
    node --test tests/*.test.cjs

## Comparative JS hot path benchmark
From Android root (extract the previous V59 Native Build Source separately):

    node qa/benchmark.cjs /path/to/V59/app/src/main/assets app/src/main/assets

Each test alternates old and new order, excludes fixture setup, compares exact outputs and records 9 measured samples after warmup. These are host-side algorithm/HTML-generation timings, not Android frame time.

## Bundled PDF.js text extraction (synthetic)
Requires Python reportlab in a QA-only environment, not an Android dependency:

    python3 qa/make-pdf-fixtures.py /tmp/mistakelab-qa-pdfs
    node qa/pdf-text-benchmark.mjs app/src/main/assets /tmp/mistakelab-qa-pdfs

Uses the actual bundled PDF.js 4.10.38 module, extracted text layout functions and parser; no browser DOM, OCR or manual import UI. A malformed key is tested.

## Device verification (pending)
Use separate staging/test accounts and backups. At minimum, one API 24–28 device or emulator, one API 35+ device, phone and tablet, small and large fonts, landscape and portrait, light and dark mode. Record cold/warm/hot startup, frame metrics, memory and battery in Android Studio Profiler / Perfetto with release-like builds and several runs. The delivered APK is debug-signed; do not use its performance as a production benchmark. Do not uninstall an old app with unsynced data. See the delivered audit for remaining gates.
