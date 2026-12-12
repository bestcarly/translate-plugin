# Translate-AI

- Verify changes with `npm test`, `npm run check` (locale consistency), and `npm run build` (Chrome, output in `dist/`).
- Safari: `npm run build:safari` generates `safari/Translate-AI Extension/Resources/` and builds `safari/build/Build/Products/Release/Translate-AI.app` with ad-hoc signing; set `DEVELOPMENT_TEAM=<team id>` to sign with an Xcode development team instead. Ignore the `DVTCoreDeviceCore` / `CoreSimulator` messages from `xcodebuild`.
- `npm run package:safari` builds the Safari app and writes `safari/build/Translate-AI-<version>.dmg`.
- UI text lives in `_locales/*/messages.json`; every key must exist in all 9 locales.
- Shared code must work in both browsers: branch on `isSafari()` (`shared/settings.js`) or feature detection.
- New top-level runtime files must be added to `tools/build.mjs` and `safari/Translate-AI.xcodeproj/project.xcproj`.
