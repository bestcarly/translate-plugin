# Translate-AI 中文文档

> [English README](README.md) · [开发指南](docs/development.md)

Translate-AI 是一个开源、注重隐私的浏览器 AI 翻译扩展。你可以使用自己的 OpenAI 兼容接口或本地 Ollama，在网页中划词、悬停翻译，并管理翻译历史、网页收藏与 Cookie。

- 不内置 API Key，不经过中转服务器
- 没有遥测、广告或第三方统计
- 使用原生 HTML/CSS/JavaScript 和可选的 Swift OCR 助手，不加载远程代码
- 支持 9 种界面语言、17 种预设目标语言和自定义目标语言

## 截图

<p align="center">
  <img src="docs/screenshots/page-translation.png" width="780" alt="Translate-AI 网页划词翻译" />
</p>
<p align="center"><sub>网页划词翻译：译文卡片使用封闭的 Shadow DOM 渲染。</sub></p>

<p align="center">
  <img src="docs/screenshots/translator.png" width="900" alt="Translate-AI 独立翻译器" />
</p>
<p align="center"><sub>独立翻译器：支持自动检测语言与流式输出。</sub></p>

## 功能

- 选中文本后原地翻译，也可以悬停段落自动翻译，或设置按住修饰键触发。
- macOS 13 及以上可通过本机助手调用 Apple Vision，自动识别简体中文、繁体中文、日文和英文，也可以手动选择语言。图片 OCR 默认关闭；如只想按需识别，可将悬停触发方式设为按住修饰键。
- 支持右键翻译；在无法注入脚本的页面会转到独立翻译器。
- 自动跳过目标语言文本，并避开输入框和可编辑区域；悬停翻译还会跳过代码块。
- 相同文本优先复用本地历史记录，避免重复请求模型。
- 独立翻译器支持流式输出、中途停止，以及 `Ctrl/⌘ + Enter` 快捷翻译。
- 翻译历史按天分组、支持搜索，最多保留 1000 条，可在设置中关闭。
- 可从弹窗或右键菜单收藏页面，自动截取缩略图，并可使用模型生成标签与情感倾向。
- 在侧边栏检查第一方和第三方 Cookie；`cookies` 是可选权限，首次使用时才会请求。
- 支持浅色、深色、跟随系统主题，以及译文卡片颜色与透明度自定义。

## 安装

环境要求：

- Chrome 123 或更高版本。
- Edge 等其他 Chromium 123+ 浏览器通常也可以加载，但目前主要在 Chrome 中验证。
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

### 安装可选的 macOS OCR 助手

1. 使用 macOS 13 或更高版本。如尚未安装 Apple 命令行工具，运行 `xcode-select --install`。
2. 打开扩展的「设置 → 网页翻译」，复制「macOS OCR 助手」下的扩展程序 ID。
3. 在源码目录运行以下命令，将 `YOUR_EXTENSION_ID` 替换为复制的 ID：

   ```sh
   sh native/macos/install.sh YOUR_EXTENSION_ID chrome
   ```

   也可将 `chrome` 换成 `chromium`、`edge` 或 `brave`。安装不需要管理员权限。
4. 返回设置，点击「检查助手」，确认已连接后开启「悬停识别图片文字」。如果更换扩展目录导致 ID 变化，请用新 ID 重新安装助手。

卸载时运行 `sh native/macos/install.sh --uninstall chrome`，需要时替换浏览器名。普通网页文本翻译不需要助手，在其他系统上也可照常使用。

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
