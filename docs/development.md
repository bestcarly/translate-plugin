# Translate-AI Development Guide

> [English README](../README.md) · [中文文档](../README.zh-CN.md)

This document contains the architecture notes, detailed project structure, and contributor checks that are intentionally kept out of the README.

## Architecture overview

Translate-AI is a Manifest V3 browser extension written in plain HTML, CSS, and JavaScript.

- `background.js` runs in the extension service worker and centralizes model requests, context-menu actions, bookmark creation, notifications, and settings migration.
- `content/translate.js` is injected into web pages. It detects selection/hover translation triggers and renders translation cards inside a closed Shadow DOM.
- `ocr/` validates and forwards bounded image data to the optional `native/macos/` Swift helper, using Chromium Native Messaging. The helper uses Apple Vision on macOS 13+ and returns only recognized text. It has no network code and receives no screenshots or image URLs.
- Extension pages share ES modules from `shared/`, including settings, LLM requests, language detection, history, bookmarks, i18n, errors, DOM helpers, and UI styles.
- Model calls support OpenAI-compatible chat completions and Ollama, including streaming responses where available.
- API keys are stored in `chrome.storage.local`. General settings are stored in `chrome.storage.sync`.
- Version 1.x settings are migrated automatically when the extension starts after an upgrade.
- All stored data is scoped to the extension ID. The manifest has no fixed `key`, so an unpacked copy loaded from another folder gets a new ID and empty storage; `shared/backup.js` provides the export/import path between IDs, profiles, and browsers. See [Data retention and backup](../README.md#data-retention-and-backup).

The project has no npm dependencies, framework, telemetry, or remote code. The build copies extension runtime files into `dist/`.

### Safari

`safari/` holds an Xcode project with two targets: a SwiftUI container app and the Safari Web Extension. The extension's web resources are not committed; `npm run build:safari` generates them into `safari/Translate-AI Extension/Resources/` from the same sources as the Chrome build and then runs `xcodebuild`. It signs ad hoc by default, or with automatic development signing when `DEVELOPMENT_TEAM` is set to a team ID from an Apple Account added in Xcode.

- `tools/build.mjs --safari` rewrites the manifest for Safari: it drops the side panel, notifications, and `minimum_chrome_version`, and replaces the module service worker with a non-persistent `background.html` page.
- Shared code branches on `isSafari()` from `shared/settings.js` or on feature detection, never on a separate copy of a file.
- `SafariWebExtensionHandler.swift` answers `chrome.runtime.sendNativeMessage`. It serves the same `status` and `recognize` messages as the Chrome OCR helper (`TextRecognizer.swift`, Apple Vision) plus `translate` (`AppleTranslator.swift`, Apple Translation, macOS 26+).
- The Xcode project lists the top-level entries of `Resources/` one by one. When you add a new top-level runtime file or folder, add it to `runtime` in `tools/build.mjs` and to `safari/Translate-AI.xcodeproj/project.xcproj`.

## Project structure

```text
translate-plugin/
├── README.md                 # English project overview
├── README.zh-CN.md           # Chinese project overview
├── manifest.json             # Manifest V3 configuration
├── background.js             # Service worker: model requests, menus, bookmarks, migration
├── content/
│   └── translate.js          # Content script: selection/hover triggers and translation card
├── shared/                   # Shared ES modules used by the worker and extension pages
│   ├── settings.js           # Settings, defaults, storage split, and 1.x migration
│   ├── llm.js                # OpenAI-compatible/Ollama requests and stream parsing
│   ├── languages.js          # Language list, labels, and detection helpers
│   ├── history.js            # Translation history persistence and cache lookup
│   ├── bookmarks.js          # Bookmark and thumbnail persistence
│   ├── backup.js             # Export/import of settings, history, and bookmarks
│   ├── i18n.js               # UI language selection and message lookup
│   ├── errors.js             # Error classification and user-facing descriptions
│   ├── boot.js               # Extension-page startup, theme, language, and navigation
│   ├── dom.js                # DOM, clipboard, formatting, and language-picker helpers
│   ├── theme-init.js         # First-frame theme initialization
│   └── ui.css                # Design tokens and shared components
├── popup/                    # Toolbar popup
├── ocr/                      # Native Messaging client for image recognition
├── native/macos/             # Optional Vision helper and per-browser installer
├── options/                  # Settings page
├── translator/               # Standalone translator page
├── history/                  # Translation history page
├── bookmarks/                # Bookmark manager page
├── cookies/                  # Cookie inspector side panel
│   └── domains.js            # Cookie domain matching helpers
├── _locales/                 # Interface translations for 9 languages
├── assets/                   # Extension icons
├── docs/
│   ├── development.md        # This guide
│   └── screenshots/          # README screenshots
├── safari/                   # Xcode project: SwiftUI app and Safari Web Extension target
├── tests/                    # Node test-runner unit tests
├── tools/
│   └── check-locales.mjs     # Locale consistency checker
├── package.json              # npm scripts and package metadata
└── LICENSE                   # MIT license
```

## Local development

Requirements:

- Chrome 123 or later for running the extension.
- Node.js 22 or later for packaging, tests, and validation scripts.

Run `npm run build`, then load the generated extension:

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist/`.
4. After editing files, run `npm run build` again and click the reload button on the extension card.

## Validation commands

```bash
npm test        # run unit tests with the built-in Node test runner
npm run check   # validate locale keys, placeholders, and references
npm run build   # package the extension
npm run build:safari   # build the Safari app (macOS with Xcode)
npm run package:safari # build the Safari app and wrap it in a .dmg
```

The locale checker verifies that:

- every locale has the same message keys as `_locales/en/messages.json`;
- placeholders such as `$1` are consistent across languages;
- referenced message keys exist;
- unused or extra keys are reported;
- the extension description stays within Chrome Web Store length limits.

## Coding guidelines

- Keep dependencies to a minimum and package any runtime code locally.
- Reuse modules in `shared/` instead of duplicating logic across pages.
- Keep model credentials out of content scripts and never send them to translated websites.
- Treat page content as untrusted data when constructing model prompts.
- Render page-adjacent UI inside the closed Shadow DOM card.
- Preserve the storage split: user preferences in `chrome.storage.sync`, secrets and large local data in `chrome.storage.local`.
- When changing UI text, update every locale under `_locales/` and run `npm run check`.
- When changing request or storage behavior, add or update tests under `tests/`.

## Pull request checklist

Before opening a pull request:

1. Run `npm test` successfully.
2. Run `npm run check` successfully.
3. Confirm the extension still loads in `chrome://extensions/`.
4. Smoke-test the affected user flow in Chrome.
5. Update all locales for UI text changes.
6. Do not commit real API keys, cookies, personal data, `.env` files, or generated `dist/` artifacts.
7. Keep the pull request focused on one problem or feature.

## Packaging notes

A distributable zip should contain the contents of the generated `dist/` directory with `manifest.json` at the zip root. Do not include source-only development files or `node_modules/`.

The build copies `native/` into the package so the settings page can turn `install.sh` and `ocr.swift` into a self-contained install command. The macOS helper is otherwise installed separately from source; see the [installation instructions](../README.md#optional-macos-ocr-helper). The installer allowlists the extension ID shown in Settings instead of using a fixed extension key. Chromium looks for native hosts in `NativeMessagingHosts/` inside the active user data directory, so browsers that keep one directory per profile (such as AdsPower's SunBrowser) need the manifest in each of them. Test the helper with **Check helper** and hover a text image after opting in to OCR.
