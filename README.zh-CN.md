# Translate-AI 中文文档

> [English README](README.md) · [开发指南](docs/development.md)

Translate-AI 是一个开源、注重隐私的浏览器 AI 翻译扩展。你可以使用自己的 OpenAI 兼容接口或本地 Ollama，在网页中划词、悬停翻译、识别图片文字，并管理翻译历史、网页收藏与 Cookie；数据也可以导出到任何浏览器继续使用。

- 不内置 API Key，不经过中转服务器
- 没有遥测、广告或第三方统计
- 使用原生 HTML/CSS/JavaScript 和可选的 Swift OCR 助手，不加载远程代码
- 支持 9 种界面语言、17 种预设目标语言和自定义目标语言

## 截图

<p align="center">
  <img src="docs/screenshots/ocr-translation.png" width="400" alt="Translate-AI 图片 OCR 翻译" />
</p>
<p align="center"><sub>悬停图片：识别出的原文和译文同时显示，都可以复制，全程在本机处理。</sub></p>

<p align="center">
  <img src="docs/screenshots/page-translation.png" width="780" alt="Translate-AI 网页划词翻译" />
</p>
<p align="center"><sub>在任意网页划词，译文就地出现，卡片使用封闭的 Shadow DOM 渲染。</sub></p>

<table align="center">
  <tr>
    <td><img src="docs/screenshots/history.png" alt="Translate-AI 翻译历史" /></td>
    <td><img src="docs/screenshots/bookmarks.png" alt="Translate-AI 收藏夹" /></td>
  </tr>
  <tr>
    <td align="center"><sub>翻译历史按天分组、支持搜索，相同文本直接复用。</sub></td>
    <td align="center"><sub>网页收藏自动截取封面缩略图，并用模型生成标签与情感倾向。</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/translator.png" width="900" alt="Translate-AI 独立翻译器" />
</p>
<p align="center"><sub>独立翻译器：支持自动检测语言与流式输出。</sub></p>

<p align="center">
  <img src="docs/screenshots/data-backup.png" width="860" alt="Translate-AI 数据备份设置" />
</p>
<p align="center"><sub>设置、翻译历史和收藏可以导出备份，跨浏览器和设备迁移。</sub></p>

## 功能

### 翻译

- 选中文本后原地翻译，也可以悬停段落自动翻译，或设置按住修饰键触发。
- 支持右键翻译；在无法注入脚本的页面会转到独立翻译器。
- 独立翻译器支持流式输出、中途停止，以及 `Ctrl/⌘ + Enter` 快捷翻译。
- 自动跳过目标语言文本，并避开输入框和可编辑区域；悬停翻译还会跳过代码块。
- 对罕见语种的误判做了防护，短英文片段不会再被标成苗语等冷门语言。
- 相同文本优先复用本地历史记录，避免重复请求模型。

### 图片 OCR（macOS 13+，可选）

- 悬停图片、画布、视频封面、SVG 或背景图即可读取其中的文字，由单独安装的本机助手调用 Apple Vision 处理，全程不上传。
- 识别出的原文和译文同时显示在卡片里；无需翻译时原文也会单独保留显示，两者都可以复制。
- 自动识别简体中文、繁体中文、日文和英文，也可以手动选择语言；手动选择会作为可信的翻译源语言。
- OCR 默认关闭，在 Chromium 内核浏览器中通过一行命令安装助手：Chrome、Edge、Brave、SunBrowser (AdsPower)、Chromium、Vivaldi、Opera、Arc，或任意浏览器的自定义用户数据目录。

### 管理

- 翻译历史按天分组、支持搜索，最多保留 1000 条，可在设置中关闭。
- 可从弹窗或右键菜单收藏页面，自动截取缩略图，并可使用模型生成标签与情感倾向。
- 设置、翻译历史和收藏可导出为一个文件，导入到另一台浏览器、配置文件或设备继续使用。
- 在侧边栏检查第一方和第三方 Cookie；`cookies` 是可选权限，首次使用时才会请求。
- 支持浅色、深色、跟随系统主题，以及译文卡片颜色与透明度自定义。

## 安装

环境要求：

- Chrome 123 或更高版本。
- Edge、Brave、Vivaldi、Opera、Arc、AdsPower 的 SunBrowser 等其他 Chromium 123+ 浏览器也可以加载，但目前主要在 Chrome 中验证。
- 一个 OpenAI 兼容 API，或本机 Ollama。

从源码安装：

```bash
git clone https://github.com/bestcarly/translate-plugin.git
cd translate-plugin
npm run build
```

然后：

1. 打开 `chrome://extensions/`。
2. 开启「开发者模式」。
3. 点击「加载已解压的扩展程序」。
4. 选择生成的 `dist/` 文件夹。

从源码打包需要 Node.js 22 或更高版本。如果下载的是已打包的扩展 zip 文件，解压后直接选择解压目录。首次安装会自动打开设置页。

### macOS 上的 Safari

同一套扩展也提供原生的 Safari 网页扩展版本，由一个小型 macOS App 承载。需要 macOS 15+、Safari 18+ 和 Xcode。

```bash
npm run build:safari
open safari/build/Build/Products/Release/Translate-AI.app
```

1. 在 Safari 中打开「设置 > 高级」，勾选「显示网页开发者功能」。
2. 打开「设置 > 开发者」，勾选「允许未签名的扩展」。Safari 会要求输入密码，并且每次退出后都会重置该选项。想省去这一步，可以先在 Xcode 中登录 Apple 账号，再带上团队 ID 构建：`DEVELOPMENT_TEAM=<团队 ID> npm run build:safari`，免费的个人团队即可。
3. 打开「设置 > 扩展」，启用 Translate-AI，并允许它在需要翻译的网站上运行。

要把 Safari 版发给别人，可以打包成磁盘映像：

```bash
DEVELOPMENT_TEAM=<团队 ID> npm run package:safari   # safari/build/Translate-AI-<版本号>.dmg
```

App 是通用二进制，Apple 芯片和 Intel 的 Mac 都能运行。除非用付费 Apple Developer Program 的 Developer ID 签名并公证，否则它没有经过公证：对方需要在「系统设置 > 隐私与安全性」中点「仍要打开」，并且可能还要在 Safari 中勾选「允许未签名的扩展」。

Safari 版的不同之处：

- 图片 OCR 是内置的：扩展直接调用 Apple Vision，无需安装助手。
- 在 OpenAI 兼容和 Ollama 之外，多了第三种服务「Apple 翻译（本机）」。它在 macOS 26+ 上使用 Apple 的 Translation 框架，无需 API Key；在 Translate-AI App 中下载语言后可离线使用。书签自动标签仍然需要模型服务。
- Safari 没有侧边栏和通知 API，因此 Cookie 检查器在标签页中打开，书签保存结果直接显示在页面里。

### 安装可选的 macOS OCR 助手

1. 使用 macOS 13 或更高版本。如尚未安装 Apple 命令行工具，运行 `xcode-select --install`。
2. 打开扩展的「设置 → 网页翻译 → 安装助手」，选择浏览器，点击「复制命令」，粘贴到「终端」运行。命令已包含安装脚本和你的扩展程序 ID，在任何目录下都能运行，也不需要下载。然后跳到第 4 步。
3. 也可以在源码目录手动运行安装脚本，将 `YOUR_EXTENSION_ID` 替换为「macOS OCR 助手」下显示的扩展程序 ID：

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID chrome
   ```

   也可将 `chrome` 换成 `chromium`、`edge`、`brave`、`vivaldi`、`opera` 或 `arc`。安装不需要管理员权限。

   AdsPower 的 SunBrowser 请使用 `sunbrowser`。AdsPower 的每个环境都有独立的用户数据目录，安装脚本会为找到的所有环境注册助手；新建环境后需要再运行一次，已打开的环境需要重启。

   其他 Chromium 内核浏览器可以直接传入用户数据目录，即 `chrome://version` 中「个人资料路径」的上一级文件夹：

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID "/path/to/User Data"
   ```
4. 返回设置，点击「检查助手」，确认已连接后开启「悬停识别图片文字」。机器上的首次识别可能需要约一分钟来加载系统 Vision 运行时，之后识别会很快。如果更换扩展目录导致 ID 变化，请用新 ID 重新安装助手。

卸载时运行 `sh native/macos/install.sh --uninstall chrome`，需要时替换浏览器名。普通网页文本翻译不需要助手，在其他系统上也可照常使用。

## 数据保留与备份

Translate-AI 保存的所有数据都只属于一个浏览器配置文件和一个扩展程序 ID。

| 数据 | 存放位置 | 是否随浏览器账号同步 |
| --- | --- | --- |
| 常规设置 | `chrome.storage.sync` | 仅在扩展程序 ID 相同的安装之间同步，已解压方式安装的扩展通常不满足 |
| API Key | `chrome.storage.local` | 不同步 |
| 翻译历史（最多 1000 条） | `chrome.storage.local` | 不同步 |
| 收藏与缩略图（最多 100 个） | `chrome.storage.local` | 不同步 |

- **会保留**：重启浏览器、重新加载扩展、原地更新（重新构建到同一个 `dist/` 文件夹后点击重新加载）。这种情况下 1.x 的设置会自动迁移。
- **会丢失**：移除扩展（浏览器会删除它的数据）；从另一个文件夹加载扩展（已解压扩展的 ID 由文件夹路径决定，新副本从空白开始）。早期版本从仓库根目录加载，现在的构建产物从 `dist/` 加载，所以这次更换属于「另一个文件夹」。
- **其他浏览器、配置文件和设备**不会自动共享任何数据。

需要迁移或保护数据时，使用「设置 → 数据与备份」。「导出」会把设置、翻译历史和收藏下载为一个 JSON 文件；API Key 只有在你勾选时才会包含，并以明文保存。「导入」会覆盖设置、合并翻译历史和收藏，可以跨浏览器和配置文件使用。

用另一个文件夹里的新版本替换旧版本时，请在移除旧版本**之前**先导出，再导入到新版本。如果旧版本还在扩展程序页面里，它的数据就还在：更新或重新加载它，导出后再移除。

## 配置模型服务

设置会自动保存，可以使用「测试连接」验证。

### OpenAI 兼容服务

1. 服务类型选择「OpenAI 兼容」。
2. 填写以 `/v1` 结尾的 Base URL，例如 OpenAI、DashScope、DeepSeek 或 LM Studio 的兼容接口。
3. 填写 API Key 和模型名称，或点击「获取列表」拉取可用模型。

默认填入 DashScope 兼容地址和 `qwen-plus`，但不包含任何 API Key。

### Ollama

1. 安装并运行 [Ollama](https://ollama.com/)。
2. 服务类型选择「Ollama」，默认地址为 `http://localhost:11434`。
3. 点击「获取列表」并选择已安装的模型。

如果请求被 Ollama 以 403 拒绝，请允许扩展来源后启动服务。macOS / Linux 示例：

```bash
OLLAMA_ORIGINS=chrome-extension://* ollama serve
```

## 隐私与权限

- 待翻译文本只会发送到你配置的模型服务；如果使用云端模型，该提供商会看到你发送的文本。
- 悬停翻译不会截取网页画面。开启 OCR 后只在本机识别悬停的图片资源；如需重新请求图片，请求会遵守网页的跨域限制，且不带 Cookie。只有识别出的文本会交给翻译服务。无法读取的图片会跳过或回退到图片的文字说明。
- 收藏网页时，一小段页面摘要可能会发送给你配置的模型，用于生成标签与情感倾向。
- API Key 保存在 `chrome.storage.local`，不参与浏览器同步，只用于向你配置的模型服务鉴权。
- 翻译历史、收藏和缩略图保存在本机；Cookie 只在侧边栏临时展示。
- 扩展没有遥测、跟踪脚本、广告或内置 API Key。

| 权限 | 用途 |
| --- | --- |
| `storage` | 保存设置、翻译历史、收藏和缩略图。 |
| `activeTab` / `scripting` | 收藏时读取页面摘要；Cookie 检查时收集资源来源。 |
| `contextMenus` | 提供翻译和收藏右键菜单。 |
| `notifications` | 显示收藏结果提示。 |
| `sidePanel` | 显示 Cookie 检查面板。 |
| `clipboardWrite` | 复制译文或面板内容。 |
| `nativeMessaging` | 触发图片识别时将光标下的图片发送给已单独安装的 macOS OCR 助手，或检查助手状态。 |
| `<all_urls>` | 注入翻译脚本、访问配置的模型服务地址，以及截取收藏缩略图。 |
| `cookies`（可选） | 首次使用 Cookie 检查时请求。 |

`<all_urls>` 是敏感权限；扩展不加载远程代码。

## 开发与贡献

使用 Node.js 22+ 打包扩展并运行校验：

```bash
npm test        # 单元测试
npm run check   # 语言包一致性校验
```

项目结构、架构说明和贡献前检查请查看 [开发指南](docs/development.md)。

欢迎提交 Issue、功能建议和 Pull Request。提交前请运行上述检查，不要提交真实 API Key、Cookie 或个人数据。

## 许可证

Translate-AI 基于 [MIT License](LICENSE) 开源。
