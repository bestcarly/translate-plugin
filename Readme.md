# Translate-AI Chrome Extension

一个强大的浏览器翻译扩展，支持多种 AI 模型，让网页翻译更智能、更自然。



## ✨ 主要特性

### 智能翻译
- 🤖 支持多种 AI 模型
  * OpenAI GPT-3.5/4
  * 本地 Ollama 服务
  * 自定义 API 服务
- 🔍 多种触发方式
  * 鼠标悬停自动翻译
  * 选中文本即时翻译
- 💡 智能识别
  * 自动检测源语言
  * 智能跳过中文内容
  * 防重复翻译

### 用户体验
- 🎯 优雅的翻译浮层
  * 渐入渐出动画
  * 智能位置调整
  * 一键关闭按钮
- ⚡ 性能优化
  * 翻译历史缓存
  * 智能防抖控制
  * 翻译冷却机制
- 🎨 高度可定制
  * 外观颜色设置
  * 透明度调节
  * 触发延迟控制

## 🚀 快速开始

### 安装
1. 克隆仓库
```
bash
git clone https://github.com/yourusername/translate-ai.git
```

2. 在 Chrome 中加载
- 打开 `chrome://extensions/`
- 开启"开发者模式"
- 点击"加载已解压的扩展程序"
- 选择项目文件夹

### 配置

#### OpenAI 服务配置
1. 打开扩展设置
2. 选择 "OpenAI 兼容服务"
3. 填入 API Key
4. 选择模型（如 GPT-3.5-Turbo）

#### Ollama 本地服务配置
1. 安装 [Ollama](https://ollama.ai/)
2. 运行 Ollama 服务
3. 在扩展设置中选择 "Ollama 本地服务"
4. 选择已安装的模型

## 🛠️ 功能说明

### 翻译触发方式
- **鼠标悬停**：停留指定时间后自动翻译
- **选中翻译**：选择文本后立即翻译
- **智能跳过**：自动跳过中文内容

### 翻译历史
- 自动保存翻译记录
- 快速查看历史翻译
- 智能复用历史结果

### 自定义设置
- 界面外观
  * 背景颜色
  * 文字颜色
  * 透明度
- 行为控制
  * 悬停延迟
  * 翻译冷却
  * 防抖延迟
- 目标语言
  * 支持多种语言
  * 自定义语言选项

## ⚙️ 项目结构
translate-ai/
├── manifest.json # 扩展配置
├── background.js # 后台服务
├── content.js # 内容脚本
├── options/ # 设置页面
│ ├── options.html
│ ├── options.js
│ └── options.css
├── popup/ # 弹出窗口
│ ├── popup.html
│ ├── popup.js
│ └── popup.css
└── history/ # 历史记录
├── history.html
└── history.js

## 🤝 贡献指南

欢迎贡献代码，提出问题或建议！


## 📝 更新日志

### [1.0.0] - 2024-03-xx
- 首次发布
- 支持 OpenAI 和 Ollama 服务
- 实现基本翻译功能
- 添加历史记录功能

## 📄 许可证

本项目采用 MIT 许可证 - 详见 [LICENSE](LICENSE) 文件

## 🙏 致谢

- [Ollama](https://ollama.ai/) - 提供本地 LLM 服务
- [OpenAI](https://openai.com/) - 提供 GPT API
- 所有项目贡献者

## 📮 联系方式

- 提交 Issue: [GitHub Issues](https://github.com/yourusername/translate-ai/issues)
- 项目主页: [GitHub](https://github.com/yourusername/translate-ai)