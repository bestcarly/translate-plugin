// 添加语言名称映射
const languageNames = {
    'zh-CN': '简体中文',
    'zh-TW': '繁体中文',
    'en': '英语',
    'ja': '日语',
    'ko': '韩语',
    'fr': '法语',
    'de': '德语',
    'es': '西班牙语',
    'ru': '俄语'
};

// 添加翻译历史存储
let translationHistory = [];
const MAX_HISTORY_SIZE = 1000;

// 监听安装事件
chrome.runtime.onInstalled.addListener(async () => {
    // 加载已保存的翻译历史
    chrome.storage.local.get('translationHistory', (result) => {
        translationHistory = result.translationHistory || [];
    });

    // 设置默认配置
    const defaultSettings = {
        serviceType: 'ollama',  // 默认使用 ollama 服务
        apiKey: '',  // OpenAI 密钥为空
        llmEndpoint: 'https://api.openai.com/v1',
        model: 'gpt-3.5-turbo',
        ollamaEndpoint: 'http://localhost:11434',  // Ollama 默认地址
        ollamaModel: '',  // 将在初始化时设置为第一个可用模型
        maxTokens: 2000,  // 默认 token 限制
        backgroundColor: 'rgba(135, 206, 235, 0.8)',
        opacity: 0.8,
        textColor: '#000000',
        hoverEnabled: true,
        selectionEnabled: true,
        customModel: null,
        hoverDelay: 2000,
        translationCooldown: 2000,
        debounceDelay: 300,
        targetLanguage: 'zh-CN',
        customLanguage: null
    };

    // 设置默认配置
    await chrome.storage.sync.set(defaultSettings);
    
    // 初始化 Ollama 模型
    await initOllamaModel();
});

// 添加调试日志
console.log('Background script 初始化');

// 处理来自content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('收到消息:', request);
    if (request.type === 'translate') {
        handleTranslation(request.text, sender.tab?.url || '')
            .then(translation => sendResponse({ translation }))
            .catch(error => sendResponse({ error: error.message }));
        return true;
    } else if (request.type === 'checkHistory') {
        // 查找历史记录
        const historyItem = findInHistory(request.text);
        sendResponse({ translation: historyItem?.translation });
        return false;
    }
});

// 修改添加历史记录函数
function addToHistory(original, translation, url) {
    // 检查是否已存在相同的原文
    const index = translationHistory.findIndex(item => item.original === original);
    if (index !== -1) {
        translationHistory.splice(index, 1);
    }
    
    // 检测源语言
    const detectLanguage = (text) => {
        // 简单的语言检测逻辑
        if (/[\u4e00-\u9fa5]/.test(text)) return '中文';
        if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) return '日语';
        if (/[\uAC00-\uD7AF]/.test(text)) return '韩语';
        if (/^[A-Za-z\s.,!?'"()-]+$/.test(text)) return '英语';
        return '未知语言';
    };

    // 获取目标语言设置
    chrome.storage.sync.get(['targetLanguage', 'customLanguage'], (settings) => {
        const targetLang = settings.targetLanguage === 'custom' ? 
            settings.customLanguage : 
            languageNames[settings.targetLanguage] || '中文';

        // 添加新记录到开头
        translationHistory.unshift({
            original,
            translation,
            url,
            timestamp: Date.now(),
            fromLang: detectLanguage(original),
            toLang: targetLang
        });
        
        // 限制历史记录大小
        if (translationHistory.length > MAX_HISTORY_SIZE) {
            translationHistory = translationHistory.slice(0, MAX_HISTORY_SIZE);
        }
        
        // 保存到 storage
        chrome.storage.local.set({ translationHistory });
    });
}

// 查找历史记录
function findInHistory(text) {
    return translationHistory.find(item => item.original === text);
}

// 添加处理 deepseek 响应的辅助函数
function cleanDeepseekResponse(text) {
    return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// 翻译处理函数
async function handleTranslation(text, url) {
    console.log('准备翻译文本:', text);
    
    // 先查找历史记录
    const historyItem = findInHistory(text);
    if (historyItem) {
        console.log('从历史记录中获取翻译');
        return historyItem.translation;
    }
    
    console.log('发送翻译请求');
    try {
        const settings = await chrome.storage.sync.get(null);
        
        // 根据服务类型构建请求
        const isOllama = settings.serviceType === 'ollama';
        const baseUrl = isOllama ? settings.ollamaEndpoint : settings.llmEndpoint;
        const apiUrl = isOllama ? 
            `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}api/chat` : 
            (baseUrl.endsWith('/') ? `${baseUrl}chat/completions` : `${baseUrl}/chat/completions`);
        
        const headers = {
            'Content-Type': 'application/json'
        };
        
        // 非 Ollama 服务需要 Authorization
        if (!isOllama) {
            headers['Authorization'] = `Bearer ${settings.apiKey}`;
            headers['X-DashScope-SSE'] = 'disable';
        }
        
        // 获取目标语言
        const targetLang = settings.targetLanguage === 'custom' ? 
            settings.customLanguage : // 使用自定义语言输入值
            languageNames[settings.targetLanguage]; // 使用预设语言

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: isOllama ? settings.ollamaModel : settings.model,
                messages: [{
                    role: "system",
                    content: `You are a professional translator. Follow these rules:
1. Translate the text to ${targetLang}
2. Maintain the original meaning and nuance
3. Keep the translation natural and fluent
4. Preserve the original text's tone and style
5. Do not add explanations or notes
6. Do not modify or omit content
7. Return only the translation, nothing else`
                }, {
                    role: "user",
                    content: text
                }],
                ...(isOllama ? {
                    stream: false
                } : {
                    max_tokens: settings.maxTokens,
                    temperature: 0.3,
                    result_format: "message"
                })
            })
        });

        // 先获取响应文本
        const responseText = await response.text();
        console.log('原始响应:', responseText);
        
        if (!response.ok) {
            try {
                const errorData = JSON.parse(responseText);
                const errorMessage = errorData.error?.message || 
                                   errorData.message || 
                                   errorData.error || 
                                   '翻译请求失败';
                throw new Error(errorMessage);
            } catch (parseError) {
                throw new Error(`请求失败 (${response.status}): ${responseText || '无响应内容'}`);
            }
        }

        // 处理响应
        try {
            let translation;
            if (isOllama) {
                // Ollama 响应处理
                const data = JSON.parse(responseText);
                translation = data.message?.content;
            } else {
                // OpenAI 兼容格式处理
                const data = JSON.parse(responseText);
                if (data.output && data.output.choices) {
                    translation = data.output.choices[0].message.content;
                } else if (data.choices) {
                    translation = data.choices[0].message.content;
                } else {
                    throw new Error('未知的响应格式');
                }
            }
            
            // 清理 deepseek 响应
            translation = cleanDeepseekResponse(translation);
            
            // 添加到历史记录
            addToHistory(text, translation, url);
            return translation;
        } catch (parseError) {
            console.error('解析响应失败:', responseText);
            throw new Error('无法解析服务器响应');
        }
    } catch (error) {
        console.error('请求失败:', error);
        throw new Error(`翻译失败: ${error.message}`);
    }
}

// 添加获取 Ollama 模型列表的函数
async function initOllamaModel() {
    try {
        const baseUrl = 'http://localhost:11434/';  // 确保有结尾的斜杠
        const response = await fetch(`${baseUrl}api/tags`);
        
        if (!response.ok) throw new Error('获取模型列表失败');
        const data = await response.json();
        
        if (data.models && data.models.length > 0) {
            // 使用第一个可用的模型
            const firstModel = data.models[0].name;
            await chrome.storage.sync.set({ ollamaModel: firstModel });
            console.log('已设置默认 Ollama 模型:', firstModel);
        }
    } catch (error) {
        console.error('初始化 Ollama 模型失败:', error);
    }
} 