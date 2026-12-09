<div align="center">
  <img src="assets/icon-128.png" width="88" alt="Translate-AI icon" />
  <h1>Translate-AI</h1>
  <p><strong>Open-source, privacy-conscious AI translation for your browser</strong></p>
  <p>Bring your own OpenAI-compatible API or local Ollama instance. Translate selections and hovered text, keep a local history, bookmark pages, and inspect cookies.</p>

  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/manifest-v3-blue" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/chrome-123%2B-blue" alt="Chrome 123+" />

  <p>
    <a href="README.zh-CN.md">中文文档</a> ·
    <a href="docs/development.md">Development Guide</a>
  </p>
</div>

## Screenshots

<p align="center">
  <img src="docs/screenshots/page-translation.png" width="780" alt="Translate-AI selection translation card" />
</p>
<p align="center"><sub>Selection translation in a closed Shadow DOM card.</sub></p>

<p align="center">
  <img src="docs/screenshots/translator.png" width="900" alt="Translate-AI standalone translator" />
</p>
<p align="center"><sub>The standalone translator with streaming output.</sub></p>

## Why Translate-AI?

- **Bring your own model**: use any OpenAI-compatible API or a local Ollama server. No API key is bundled and no relay server is involved.
- **Local-first**: history, bookmarks, thumbnails, and API keys stay in browser-local storage. No telemetry, ads, or analytics.
- **Easy to audit**: plain HTML/CSS/JavaScript and an optional Swift helper for macOS OCR. No remote code.
- **Built for daily browsing**: selection, hover, context-menu, and standalone translation are integrated with history, bookmarks, and cookie inspection.
- **Multilingual UI**: nine interface languages, seventeen preset target languages, custom target languages, and light/dark themes.

## Features

- Translate selected text in place, or translate paragraphs on hover with an optional modifier key.
- On macOS 13+, the optional local helper recognizes image text using Apple's Vision framework. It can automatically detect English, Simplified Chinese, Traditional Chinese and Japanese, or use a language you select. OCR is off by default; choose a hover modifier key to run it only when requested.
- Use the context menu when selection translation is more convenient; restricted pages fall back to the standalone translator.
- Skip text already written in the target language and avoid editable fields; hover translation also skips code blocks.
- Reuse matching local history entries instead of repeating identical model requests.
- Stream translations in the standalone translator, stop generation at any time, and use `Ctrl/⌘ + Enter` to translate.
- Keep searchable translation history locally, capped at 1000 entries and configurable in settings.
- Bookmark pages from the popup or context menu, capture thumbnails, and generate tags and sentiment with your configured model.
- Inspect first-party and third-party cookies in the browser side panel. The `cookies` permission is optional and requested only when needed.
- Customize interface language, target language, theme, and translation-card colors/opacity.

## Installation

Requirements:

- Chrome 123 or later.
- Other Chromium 123+ browsers such as Edge usually work, but Chrome is the primary tested browser.
- An OpenAI-compatible API or a local Ollama installation.

From source:

```bash
git clone https://github.com/bestcarly/translate-plugin.git
cd translate-plugin
npm run build
```

Then:

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the generated `dist/` directory.

Building from source requires Node.js 22+. If you downloaded a packaged extension zip, extract it and select the extracted folder. The settings page opens automatically after the first installation.

### Optional macOS OCR helper

1. On macOS 13 or later, install Apple's Command Line Tools if needed: `xcode-select --install`.
2. In **Settings → Page translation**, copy the **Extension ID** under **macOS OCR helper**.
3. From the extension's source directory, install the helper. Replace `YOUR_EXTENSION_ID` with the copied ID:

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID chrome
   ```

   Use `chromium`, `edge`, or `brave` instead for those browsers. No administrator access is required.
4. Click **Check helper** in the extension settings and enable **Image OCR on hover**. If you reload the extension from a different folder and its ID changes, run the installer again with the new ID.

To remove the helper, run `sh native/macos/install.sh --uninstall chrome` (or substitute your browser). Normal text translation does not need the helper and remains available on other platforms.

## Model configuration

Settings save automatically. Use **Test connection** to verify the current configuration.

### OpenAI-compatible API

1. Select **OpenAI compatible** as the provider.
2. Enter a Base URL ending in `/v1`, such as an OpenAI, DashScope, DeepSeek, or LM Studio compatible endpoint.
3. Enter your API key and model name, or click **Fetch list** to retrieve available models.

The default configuration points to DashScope's compatible endpoint and `qwen-plus`, but no API key is included.

### Ollama

1. Install and run [Ollama](https://ollama.com/).
2. Select **Ollama** as the provider. The default endpoint is `http://localhost:11434`.
3. Click **Fetch list** and choose an installed model.

If Ollama rejects browser requests with 403, allow extension origins before starting the server. macOS/Linux example:

```bash
OLLAMA_ORIGINS=chrome-extension://* ollama serve
```

## Privacy and permissions

Translate-AI is designed to make data flow explicit:

- Text is sent only to the model service you configure. Cloud model providers can see the text you send them.
- Hover translation never screenshots the page. If you enable OCR, it processes only the hovered image resource on your device. Image requests made for OCR follow the page's cross-origin restrictions and omit cookies. Only recognized text is sent for translation. Images that cannot be read are skipped or fall back to their text label.
- When bookmarking a page, a short page excerpt may be sent to your configured model to generate tags and sentiment.
- API keys are stored in `chrome.storage.local`, do not participate in browser sync, and are used only to authenticate with your configured model service.
- Translation history, bookmarks, and thumbnails are stored locally. Cookies are only displayed temporarily in the side panel.
- The extension contains no telemetry, tracking scripts, advertising, or bundled API keys.

| Permission | Purpose |
| --- | --- |
| `storage` | Save settings, translation history, bookmarks, and thumbnails. |
| `activeTab` / `scripting` | Read a short page excerpt for bookmark tagging and collect resource origins for cookie inspection. |
| `contextMenus` | Add translate and bookmark actions to the context menu. |
| `notifications` | Show bookmark result notifications. |
| `sidePanel` | Display the cookie inspector. |
| `clipboardWrite` | Copy translations and panel content. |
| `nativeMessaging` | Send a hovered image to the separately installed macOS OCR helper when image OCR is enabled and triggered, or check that helper's status. |
| `<all_urls>` | Inject the translation script, access the configured model endpoint, and capture bookmark thumbnails. |
| `cookies` (optional) | Inspect cookies when the feature is first used. |

`<all_urls>` is a sensitive permission; the extension includes no remotely loaded code.

## Development

Use Node.js 22+ to package the extension and run validation:

```bash
npm test        # unit tests
npm run check   # locale consistency checks
```

See the [Development Guide](docs/development.md) for architecture, project structure, and contributor checks.

## Contributing

Issues, feature suggestions, and pull requests are welcome. Please run `npm test` and `npm run check` before opening a pull request, and never include real API keys, cookies, or personal data.

## License

Translate-AI is released under the [MIT License](LICENSE).
