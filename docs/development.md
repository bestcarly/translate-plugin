# Translate-AI Development Guide

> [English README](../README.md) · [中文文档](../README.zh-CN.md)

This document contains the architecture notes, detailed project structure, and contributor checks that are intentionally kept out of the README.

## Architecture overview

Translate-AI is a Manifest V3 browser extension written in plain HTML, CSS, and JavaScript.

- `background.js` runs in the extension service worker and centralizes model requests, context-menu actions, bookmark creation, notifications, and settings migration.
- `content/translate.js` is injected into web pages. It detects selection/hover translation triggers and renders translation cards inside a closed Shadow DOM.
- `ocr/` creates an offscreen document on demand to run the bundled Tesseract worker. It receives the hovered image only after the user opts in, then returns recognized text to the regular translation flow. It does not capture tab screenshots.
- Extension pages share ES modules from `shared/`, including settings, LLM requests, language detection, history, bookmarks, i18n, errors, DOM helpers, and UI styles.
- Model calls support OpenAI-compatible chat completions and Ollama, including streaming responses where available.
- API keys are stored in `chrome.storage.local`. General settings are stored in `chrome.storage.sync`.
- Version 1.x settings are migrated automatically when the extension starts after an upgrade.

The project intentionally avoids a framework, bundler, telemetry, and remote code. The build copies runtime files and a pinned subset of the Tesseract packages into `dist/`.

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
│   ├── i18n.js               # UI language selection and message lookup
│   ├── errors.js             # Error classification and user-facing descriptions
│   ├── boot.js               # Extension-page startup, theme, language, and navigation
│   ├── dom.js                # DOM, clipboard, formatting, and language-picker helpers
│   ├── theme-init.js         # First-frame theme initialization
│   └── ui.css                # Design tokens and shared components
├── popup/                    # Toolbar popup
├── ocr/                      # On-demand local image recognition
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

Run `npm ci` and `npm run build`, then load the generated extension:

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist/`.
4. After editing files, run `npm run build` again and click the reload button on the extension card.

## Validation commands

```bash
npm test        # run unit tests with the built-in Node test runner
npm run check   # validate locale keys, placeholders, and references
npm run build   # package the extension and its local OCR assets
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
