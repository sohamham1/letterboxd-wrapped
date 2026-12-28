# Changelog

## v2.0.3 — Upload validation and personalization

- Validate ZIP and diary contents before generating; show year, entry count and profile status.
- Add or replace profile.csv independently; enter an optional name; never display the anonymous placeholder as a greeting.
- Preserve valid selections when a replacement fails, handle missing poster images, and offer a fresh start after the recap.
- Regression coverage for invalid dates, ratings, optional profiles and mobile personalization.

## v2.0.2 — File picker hotfix

- The whole upload box now exposes the browser’s native file input, including the blank padded area.
- Fixed a stale pointer-events rule that blocked clicks to choose files.
- Regression checks require actual file chooser events on desktop, Android and iPhone WebKit, including replacement file selection.

## v2.0.1 — Mobile web patch

- Upload-first dialog with collapsible export instructions, accessible focus management, touch controls and clear CSV preparation feedback.
- Compact phone layouts, safe-area spacing, larger heatmap cells, reduced graphics effects and improved error feedback.
- Download the PNG, then share from a separate tap on browsers supporting the native share sheet. Copy the site link independently.
- Automated compact Android, Android Chrome and iPhone WebKit viewport smoke checks.

## v2.0.0 — Wrapped 2026

- 2026 as default year, historical recaps preserved, new fictional example histories.
- ZIP and extracted CSV support, diary-based calculation fixes, metadata timeouts, lazy-loaded dashboard and improved social sharing.

Source: [2026 production launch](https://github.com/sohamham1/letterboxd-wrapped/commit/275798063d2c9ea78ad9d07869a879362b85de4d).

## v1.0.0 — Wrapped 2025

- Original 2025 release, archived at the final pre-2026 source revision.

Source: [2025 final revision](https://github.com/sohamham1/letterboxd-wrapped/commit/c3e8ebc12bba636bb4a696bc3a7e07f6d40e8364).
