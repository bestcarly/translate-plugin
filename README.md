<div align="center">
  <img src="assets/icon-128.png" width="88" alt="Translate-AI icon" />
  <h1>Translate-AI</h1>
  <p><strong>Open-source, privacy-conscious AI translation for your browser</strong></p>
  <p>Bring your own OpenAI-compatible API or local Ollama instance. Translate selections, hovered text, and image text; keep a local history, bookmark pages, inspect cookies, and take your data with you.</p>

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
  <img src="docs/screenshots/ocr-translation.png" width="400" alt="Translate-AI image OCR translation" />
</p>
<p align="center"><sub>Hover an image: the recognized text and its translation appear together, ready to copy. Processed entirely on your device.</sub></p>

<p align="center">
  <img src="docs/screenshots/page-translation.png" width="780" alt="Translate-AI selection translation card" />
</p>
<p align="center"><sub>Select text anywhere and the translation appears in place, inside a closed Shadow DOM card.</sub></p>

<table align="center">
  <tr>
    <td><img src="docs/screenshots/history.png" alt="Translate-AI translation history" /></td>
    <td><img src="docs/screenshots/bookmarks.png" alt="Translate-AI bookmark manager" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Searchable history, grouped by day and reused as a cache.</sub></td>
    <td align="center"><sub>Bookmarks with thumbnails, model-generated tags, and sentiment.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/translator.png" width="900" alt="Translate-AI standalone translator" />
</p>
<p align="center"><sub>The standalone translator with streaming output.</sub></p>

<p align="center">
  <img src="docs/screenshots/data-backup.png" width="860" alt="Translate-AI data backup settings" />
</p>
<p align="center"><sub>Export and import your settings, history, and bookmarks across browsers and devices.</sub></p>

## Why Translate-AI?

- **Bring your own model**: use any OpenAI-compatible API or a local Ollama server. No API key is bundled and no relay server is involved.
- **Local-first**: history, bookmarks, thumbnails, and API keys stay in browser-local storage. No telemetry, ads, or analytics.
- **Yours to keep**: export and import settings, history, and bookmarks in one file, across browsers and profiles.
- **Easy to audit**: plain HTML/CSS/JavaScript and an optional Swift helper for macOS OCR. No remote code.
- **Built for daily browsing**: selection, hover, image, context-menu, and standalone translation are integrated with history, bookmarks, and cookie inspection.
- **Multilingual UI**: nine interface languages, seventeen preset target languages, custom target languages, and light/dark themes.

## Features

### Translation

- Translate selected text in place, or translate paragraphs on hover with an optional modifier key.
- Use the context menu when selection translation is more convenient; restricted pages fall back to the standalone translator.
- Stream translations in the standalone translator, stop generation at any time, and use `Ctrl/⌘ + Enter` to translate.
- Skip text already written in the target language and avoid editable fields; hover translation also skips code blocks.
- Rare-language misdetection is guarded against, so short English snippets are not labelled as Hmong or other fringe languages.
- Reuse matching local history entries instead of repeating identical model requests.

### Image OCR (macOS 13+, optional)

- Hover an image, canvas, video poster, SVG, or background image to read its text with Apple Vision. Everything is processed on your device by a separately installed helper; nothing is uploaded.
- The recognized text appears in the card together with its translation, and stays visible on its own when it needs no translation, so you can copy either one.
- English, Simplified Chinese, Traditional Chinese, and Japanese are auto-detected, or picked manually; a manually picked language is trusted as the translation source.
- OCR is off by default and works in Chromium browsers with a one-line install command: Chrome, Edge, Brave, SunBrowser (AdsPower), Chromium, Vivaldi, Opera, Arc, or any browser's custom user data directory.

### Organization

- Keep searchable translation history locally, capped at 1000 entries and configurable in settings.
- Bookmark pages from the popup or context menu, capture thumbnails, and generate tags and sentiment with your configured model.
- Export settings, history, and bookmarks into one file and import them into another browser, profile, or device.
- Inspect first-party and third-party cookies in the browser side panel. The `cookies` permission is optional and requested only when needed.
- Customize interface language, target language, theme, and translation-card colors/opacity.

## Installation

Requirements:

- Chrome 123 or later.
- Other Chromium 123+ browsers work as well, including Edge, Brave, Vivaldi, Opera, Arc, and AdsPower's SunBrowser, but Chrome is the primary tested browser.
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

### Safari on macOS

The same extension ships as a native Safari Web Extension, wrapped in a small macOS app. It requires macOS 15+, Safari 18+, and Xcode.

```bash
npm run build:safari
open safari/build/Build/Products/Release/Translate-AI.app
```

1. In Safari, open **Settings > Advanced** and enable **Show features for web developers**.
2. Open **Settings > Developer** and enable **Allow unsigned extensions**. Safari asks for your password and resets this option each time it quits. To skip this step, sign in to Xcode with your Apple Account and build with your team ID instead: `DEVELOPMENT_TEAM=<team id> npm run build:safari`. A free personal team works.
3. Open **Settings > Extensions**, enable **Translate-AI**, and allow it on the websites you want to translate.

To share the Safari version, build a disk image:

```bash
DEVELOPMENT_TEAM=<team id> npm run package:safari   # safari/build/Translate-AI-<version>.dmg
```

The app is a universal binary for Apple silicon and Intel Macs. It is not notarized unless you sign it with a Developer ID from the paid Apple Developer Program, so on another Mac the recipient has to approve it under **System Settings > Privacy & Security > Open Anyway**, and may also need **Allow unsigned extensions** in Safari.

What is different in Safari:

- Image OCR is built in. The extension calls Apple Vision directly, so there is no helper to install.
- **Apple (on device)** is available as a third service next to OpenAI-compatible and Ollama. It uses Apple's Translation framework on macOS 26+, needs no API key, and works offline once the language pair is downloaded from the Translate-AI app. Automatic bookmark tags still need a model service.
- The cookie inspector opens in a tab, and bookmark confirmations appear in the page instead of a system notification, because Safari has no side panel or notifications API.

### Optional macOS OCR helper

1. On macOS 13 or later, install Apple's Command Line Tools if needed: `xcode-select --install`.
2. In **Settings → Page translation → Install the helper**, choose your browser, click **Copy command**, and paste it into Terminal. The command carries the installer and your extension ID, so it works from any folder and needs no download. Then skip to step 4.
3. Alternatively, run the installer from the extension's source directory. Replace `YOUR_EXTENSION_ID` with the **Extension ID** shown under **macOS OCR helper**:

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID chrome
   ```

   Use `chromium`, `edge`, `brave`, `vivaldi`, `opera`, or `arc` instead for those browsers. No administrator access is required.

   For AdsPower's SunBrowser, use `sunbrowser`. Each AdsPower profile has its own user data directory, so the installer registers the helper in every profile it finds; run it again after creating a new profile, and restart profiles that were open.

   For any other Chromium-based browser, pass its user data directory instead of a name. It is the parent folder of the **Profile Path** shown at `chrome://version`:

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID "/path/to/User Data"
   ```
4. Click **Check helper** in the extension settings and enable **Image OCR on hover**. The first recognition on a machine can take up to a minute while the system loads the Vision runtime; later recognitions are fast. If you reload the extension from a different folder and its ID changes, run the installer again with the new ID.

To remove the helper, run `sh native/macos/install.sh --uninstall chrome` (or substitute your browser). Normal text translation does not need the helper and remains available on other platforms.

## Data retention and backup

Everything Translate-AI saves belongs to one browser profile and one extension ID.

| Data | Stored in | Follows your browser account |
| --- | --- | --- |
| General settings | `chrome.storage.sync` | Only between installs that share the same extension ID, which unpacked installs normally do not |
| API key | `chrome.storage.local` | Never |
| Translation history (up to 1000 entries) | `chrome.storage.local` | Never |
| Bookmarks and thumbnails (up to 100) | `chrome.storage.local` | Never |

- **Kept**: restarting the browser, reloading the extension, and updating it in place (rebuilding into the same `dist/` folder, then clicking reload). Settings from version 1.x are migrated automatically in that case.
- **Lost**: removing the extension, which makes the browser delete its data; and loading the extension from a different folder, because an unpacked extension's ID is derived from its folder path, so the new copy starts empty. Earlier versions were loaded from the repository root and current builds are loaded from `dist/`, so that switch counts as a different folder.
- **Other browsers, profiles and devices** never share data automatically.

To move or protect your data, use **Settings → Data & backup**. **Export** downloads settings, history and bookmarks as one JSON file; the API key is included only if you opt in, as plain text. **Import** replaces settings and merges history and bookmarks, and works across browsers and profiles.

When replacing an old copy with a new one in another folder, export from the old copy *before* removing it, then import into the new one. If the old copy is still listed on the extensions page, its data is still there: update or reload it, export, and then remove it.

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
