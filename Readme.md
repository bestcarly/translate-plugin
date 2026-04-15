# Translate-AI Chrome Extension

一个强大的浏览器翻译扩展，支持多种 AI 模型，让网页翻译更智能、更自然。

## 主要特性

### 智能翻译
- 支持多种 AI 模型
  * OpenAI 兼容服务（默认，支持阿里云 DashScope / 通义千问等）
  * 本地 Ollama 服务
  * 自定义 API 服务
- 多种触发方式
  * 鼠标悬停自动翻译
  * 选中文本即时翻译
- 智能识别
  * 自动检测源语言
  * 智能跳过中文内容
  * 防重复翻译

### 用户体验
- 优雅的翻译浮层（渐入渐出动画、智能位置调整、一键关闭）
- 翻译历史缓存、智能防抖控制、翻译冷却机制
- 外观颜色、透明度、触发延迟等高度可定制

### 书签收藏
- 右键收藏页面，LLM 自动生成标签与情感分析
- 支持页面截图缩略图

### Cookie 安全监控（可选）
- 检测当前页面及第三方 Cookie
- 按域名分组展示，区分同源/跨域
- 默认关闭，启用时按需请求 Cookie 权限

## 快速开始

### 安装
1. 克隆仓库
```
git clone https://github.com/bestcarly/translate-plugin.git
```

2. 在 Chrome 中加载
- 打开 `chrome://extensions/`
- 开启"开发者模式"
- 点击"加载已解压的扩展程序"
- 选择项目文件夹

### 配置

#### OpenAI 兼容服务配置（默认）
1. 打开扩展设置
2. 选择 "OpenAI 兼容服务"
3. 填入 API Key 和服务地址
4. 选择模型（如 qwen-plus-latest、GPT-3.5-Turbo 等）

#### Ollama 本地服务配置
1. 安装 [Ollama](https://ollama.ai/)
2. 运行 Ollama 服务
3. 在扩展设置中选择 "Ollama 本地服务"
4. 选择已安装的模型

## 功能说明

### 翻译触发方式
- **鼠标悬停**：停留指定时间后自动翻译
- **选中翻译**：选择文本后立即翻译
- **智能跳过**：自动跳过中文内容
- **独立翻译器**：通过 popup 打开专用翻译页面

### 翻译历史
- 自动保存翻译记录
- 快速查看历史翻译
- 智能复用历史结果

### 自定义设置
- 界面外观：背景颜色、文字颜色、透明度
- 行为控制：悬停延迟、翻译冷却、防抖延迟
- 目标语言：支持 9 种预设语言 + 自定义语言

## 权限说明

| 权限 | 用途 | 类型 |
|------|------|------|
| storage | 保存设置和翻译历史 | 必需 |
| tabs / activeTab | 访问当前标签页内容 | 必需 |
| scripting | 注入翻译脚本 | 必需 |
| contextMenus | 右键菜单收藏功能 | 必需 |
| notifications | 操作结果通知 | 必需 |
| cookies | Cookie 安全监控 | 可选，启用时请求 |
| webRequest | Cookie 安全监控 | 可选，启用时请求 |

## 项目结构
```
translate-ai/
├── manifest.json          # 扩展配置
├── background.js          # 后台服务（翻译API、书签管理）
├── content.js             # 内容脚本（翻译浮层、事件处理）
├── popup/                 # 弹出窗口
│   ├── popup.html
│   ├── popup.js
│   └── popup.css
├── options/               # 设置页面
│   ├── options.html
│   ├── options.js
│   └── options.css
├── translator/            # 独立翻译器
│   ├── translator.html
│   ├── translator.js
│   └── translator.css
├── history/               # 翻译历史
│   ├── history.html
│   └── history.js
├── bookmarks/             # 书签收藏
│   ├── bookmarks.html
│   ├── bookmarks.js
│   └── bookmarks.css
├── security/              # Cookie 安全监控
│   ├── security-overlay.js
│   └── security-overlay.css
└── assets/                # 图标资源
```

## 贡献指南

欢迎贡献代码，提出问题或建议！

## 更新日志

### [1.1.0] - 2026-04-15
- 默认服务切换为 OpenAI 兼容模式
- Cookie/webRequest 权限改为可选，按需请求
- 书签数据存储迁移至 local storage，解除 100KB 容量限制
- 移除浏览器历史页面覆盖，恢复原生 History 页
- 修复安全覆盖层 XSS 漏洞

### [1.0.0] - 2025-02-16
- 首次发布
- 支持 OpenAI 和 Ollama 服务
- 实现基本翻译功能
- 添加历史记录功能

## 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

## 致谢

- [Ollama](https://ollama.ai/) - 提供本地 LLM 服务
- [OpenAI](https://openai.com/) - 提供 GPT API
- 所有项目贡献者
