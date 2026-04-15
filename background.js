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

// 检测源语言
function detectLanguage(text) {
    // 简单的语言检测逻辑
    if (/[\u4e00-\u9fa5]/.test(text)) return '中文';
    if (/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) return '日语';
    if (/[\uAC00-\uD7AF]/.test(text)) return '韩语';
    if (/^[A-Za-z\s.,!?'"()-]+$/.test(text)) return '英语';
    return '未知语言';
}

// 监听安装事件
chrome.runtime.onInstalled.addListener(async () => {
    // 加载已保存的翻译历史
    chrome.storage.local.get('translationHistory', (result) => {
        translationHistory = result.translationHistory || [];
    });

    // 设置默认配置
    const defaultSettings = {
        serviceType: 'openai',  // 默认使用 OpenAI 兼容服务
        apiKey: '***REMOVED***',  // OpenAI 密钥为空
        llmEndpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen-max',
        ollamaEndpoint: 'http://localhost:11434',  // Ollama 默认地址
        ollamaModel: '',  // 将在初始化时设置为第一个可用模型
        maxTokens: 2000,  // 默认 token 限制
        backgroundColor: 'rgba(135, 206, 235, 0.8)',
        opacity: 0.8,
        textColor: '#000000',
        hoverEnabled: true,
        selectionEnabled: true,
        cookieDetectionEnabled: false,  // 默认关闭 cookie 检测
        customModel: null,
        hoverDelay: 2000,
        translationCooldown: 2000,
        debounceDelay: 300,
        targetLanguage: 'zh-CN',
        customLanguage: null
    };

    // 设置默认配置
    await chrome.storage.sync.set(defaultSettings);

    // 一次性迁移：将 sync 中的书签数据迁移到 local
    const syncData = await chrome.storage.sync.get(['bookmarks']);
    if (syncData.bookmarks && syncData.bookmarks.length > 0) {
        await chrome.storage.local.set({ bookmarks: syncData.bookmarks });
        await chrome.storage.sync.remove('bookmarks');
        console.log('已将书签数据从 sync 迁移到 local');
    }

    // 初始化 Ollama 模型
    await initOllamaModel();

    // 创建右键菜单
    chrome.contextMenus.create({
        id: "addToBookmarks",
        title: "收藏此页面至插件",
        contexts: ["page", "link"]
    });
});

// 添加调试日志
console.log('Background script 初始化');

// 处理来自content script的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('收到消息:', request);
    if (request.type === 'translate') {
        handleTranslation(request.text, request.targetLanguage)
            .then(translation => {
                sendResponse({ translation });
            })
            .catch(error => {
                sendResponse({ error: error.message });
            });
        return true;
    } else if (request.type === 'checkHistory') {
        const historyItem = findInHistory(request.text, request.targetLanguage);
        sendResponse(historyItem ? { translation: historyItem.translation } : null);
        return true;
    } else if (request.type === 'getAllCookies') {
        // 检查是否启用了 cookie 检测
        chrome.storage.sync.get(['cookieDetectionEnabled'], (settings) => {
            if (settings.cookieDetectionEnabled) {
                // 获取所有 cookie
                chrome.cookies.getAll({}, (cookies) => {
                    sendResponse({ cookies: cookies });
                });
            } else {
                // 如果未启用 cookie 检测，返回空数组
                sendResponse({ cookies: [] });
            }
        });
        return true;
    } else if (request.type === 'getCookies') {
        // 检查是否启用了 cookie 检测
        chrome.storage.sync.get(['cookieDetectionEnabled'], (settings) => {
            if (settings.cookieDetectionEnabled) {
                // 获取指定域名的 cookie
                chrome.cookies.getAll({ domain: request.domain }, (cookies) => {
                    sendResponse({ cookies: cookies });
                });
            } else {
                // 如果未启用 cookie 检测，返回空数组
                sendResponse({ cookies: [] });
            }
        });
        return true;
    }
});

// 修改添加历史记录函数
function addToHistory(original, translation, targetLanguage) {
    // 检查是否已存在相同记录
    const index = translationHistory.findIndex(item => 
        item.original === original && 
        item.toLang === targetLanguage
    );
    
    if (index !== -1) {
        // 更新现有记录
        translationHistory[index] = {
            original,
            translation,
            timestamp: Date.now(),
            fromLang: detectLanguage(original),
            toLang: targetLanguage
        };
    } else {
        // 添加新记录
        translationHistory.unshift({
            original,
            translation,
            timestamp: Date.now(),
            fromLang: detectLanguage(original),
            toLang: targetLanguage
        });
    }
    
    // 限制历史记录大小
    if (translationHistory.length > MAX_HISTORY_SIZE) {
        translationHistory = translationHistory.slice(0, MAX_HISTORY_SIZE);
    }
    
    // 保存到 storage
    chrome.storage.local.set({ translationHistory });
}

// 查找历史记录
function findInHistory(text, targetLanguage) {
    return translationHistory.find(item => 
        item.original === text && 
        item.toLang === targetLanguage
    );
}

// 添加处理 deepseek 响应的辅助函数
function cleanDeepseekResponse(text) {
    return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// 翻译处理函数
async function handleTranslation(text, targetLanguage) {
    console.log('准备翻译文本:', text, '目标语言:', targetLanguage);
    
    // 先查找历史记录
    const historyItem = findInHistory(text, targetLanguage);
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

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: isOllama ? settings.ollamaModel : settings.model,
                messages: [{
                    role: "system",
                    content: `You are a professional translator. Follow these rules:
1. Translate the text to ${targetLanguage}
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

        // 处理响应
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

        let translation;
        if (isOllama) {
            const data = JSON.parse(responseText);
            translation = data.message?.content;
        } else {
            const data = JSON.parse(responseText);
            if (data.output && data.output.choices) {
                translation = data.output.choices[0]?.message?.content;
            } else if (data.choices) {
                translation = data.choices[0]?.message?.content;
            }
        }

        if (!translation) {
            throw new Error('翻译结果为空');
        }

        // 保存到历史记录
        addToHistory(text, translation, targetLanguage);
        
        return translation;
    } catch (error) {
        console.error('翻译错误:', error);
        throw error;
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

// 添加 LLM API 调用函数
async function callLLMAPI(prompt) {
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

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
            model: isOllama ? settings.ollamaModel : settings.model,
            messages: [{
                role: "system",
                content: "You are a content analyzer. Analyze the given content and provide tags and sentiment analysis."
            }, {
                role: "user",
                content: prompt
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

    // 获取响应文本
    const responseText = await response.text();
    
    if (!response.ok) {
        try {
            const errorData = JSON.parse(responseText);
            const errorMessage = errorData.error?.message || 
                               errorData.message || 
                               errorData.error || 
                               '分析请求失败';
            throw new Error(errorMessage);
        } catch (parseError) {
            throw new Error(`请求失败 (${response.status}): ${responseText || '无响应内容'}`);
        }
    }

    // 处理响应
    try {
        let result;
        if (isOllama) {
            // Ollama 响应处理
            const data = JSON.parse(responseText);
            result = data.message?.content;
        } else {
            // OpenAI 兼容格式处理
            const data = JSON.parse(responseText);
            if (data.output && data.output.choices) {
                result = data.output.choices[0].message.content;
            } else if (data.choices) {
                result = data.choices[0].message.content;
            } else {
                throw new Error('未知的响应格式');
            }
        }
        
        // 清理 deepseek 响应
        result = cleanDeepseekResponse(result);
        return result;
    } catch (parseError) {
        console.error('解析响应失败:', responseText);
        throw new Error('无法解析服务器响应');
    }
}

// 修改内容分析函数
async function analyzeContent(url, title, content) {
    try {
        // 调用 LLM API 进行内容分析
        const prompt = `请分析以下网页内容，提供3-5个关键标签，并判断整体情感倾向（正面/中性/负面）。
网页标题：${title}
网页内容：${content}

请严格按以下格式返回（不要添加任何其他内容）：
标签：标签1，标签2，标签3
情感：positive/neutral/negative`;

        const response = await callLLMAPI(prompt);
        
        // 解析返回结果
        const tagsMatch = response.match(/标签：(.*?)(?=\n|$)/);
        const sentimentMatch = response.match(/情感：(.*?)(?=\n|$)/);
        
        const tags = tagsMatch ? 
            tagsMatch[1].split('，').map(tag => tag.trim()).filter(tag => tag) : 
            [];
        const sentiment = sentimentMatch ? 
            sentimentMatch[1].trim().toLowerCase() : 
            'neutral';
        
        // 验证情感值
        const validSentiments = ['positive', 'neutral', 'negative'];
        const validatedSentiment = validSentiments.includes(sentiment) ? sentiment : 'neutral';
        
        return { 
            tags: tags.slice(0, 5), // 确保最多5个标签
            sentiment: validatedSentiment 
        };
    } catch (error) {
        console.error('内容分析失败:', error);
        return { tags: [], sentiment: 'neutral' };
    }
}

// 添加重试函数
async function retry(fn, retries = 3, delay = 500) {
    for (let i = 0; i < retries; i++) {
        try {
            return await fn();
        } catch (error) {
            if (i === retries - 1) throw error;
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
}

// 修改右键菜单点击处理函数
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === "addToBookmarks") {
        try {
            // 确保有权限访问标签页
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: () => true // 一个简单的测试以确保我们有权限
            });

            const url = info.linkUrl || tab.url;
            const title = tab.title;
            
            // 获取页面内容
            let pageContent = '';
            try {
                const [result] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: () => {
                        // 尝试获取主要内容
                        const article = document.querySelector('article');
                        const main = document.querySelector('main');
                        const content = article || main || document.body;
                        
                        // 获取所有文本内容
                        const textContent = Array.from(content.querySelectorAll('h1, h2, h3, h4, h5, h6, p'))
                            .map(el => el.textContent)
                            .join('\n')
                            .trim();
                            
                        return textContent.slice(0, 2000); // 限制内容长度
                    }
                });
                pageContent = result.result;
            } catch (error) {
                console.error('获取页面内容失败:', error);
                pageContent = title; // 如果无法获取内容，使用标题
            }
            
            // 分析内容
            const analysis = await analyzeContent(url, title, pageContent);
            
            // 获取截图
            let screenshot;
            try {
                screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, {
                    format: 'jpeg',
                    quality: 30
                });
                
                // 转换为 Blob URL
                const response = await fetch(screenshot);
                const blob = await response.blob();
                const reader = new FileReader();
                
                // 使用 Promise 包装 FileReader
                const dataUrl = await new Promise((resolve, reject) => {
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = () => reject(new Error('Failed to read screenshot'));
                    reader.readAsDataURL(blob);
                });
                
                screenshot = dataUrl;
            } catch (error) {
                console.error('获取截图失败:', error);
                screenshot = null;
            }
            
            // 生成缩略图ID
            const thumbnailId = `thumbnail_${Date.now()}`;
            
            // 保存缩略图（如果有）
            if (screenshot) {
                await chrome.storage.local.set({
                    [thumbnailId]: screenshot
                });
            }
            
            // 保存书签信息
            const result = await chrome.storage.local.get(['bookmarks']);
            let bookmarks = result.bookmarks || [];
            
            if (bookmarks.some(b => b.url === url)) {
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: '/assets/icon-48.png',
                    title: '提示',
                    message: '该页面已经收藏过了'
                });
                return;
            }
            
            // 添加新书签
            const newBookmark = {
                title: title,
                url: url,
                thumbnailId: screenshot ? thumbnailId : null,
                date: new Date().toISOString(),
                tags: analysis.tags,
                sentiment: analysis.sentiment
            };
            
            bookmarks.unshift(newBookmark);
            
            // 限制书签数量
            const MAX_BOOKMARKS = 100;
            if (bookmarks.length > MAX_BOOKMARKS) {
                const removedBookmarks = bookmarks.slice(MAX_BOOKMARKS);
                for (const bookmark of removedBookmarks) {
                    if (bookmark.thumbnailId) {
                        await chrome.storage.local.remove(bookmark.thumbnailId);
                    }
                }
                bookmarks = bookmarks.slice(0, MAX_BOOKMARKS);
            }
            
            // 保存更新后的书签
            try {
                await chrome.storage.local.set({ bookmarks });
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: '/assets/icon-48.png',
                    title: '收藏成功',
                    message: '页面已添加到收藏夹'
                });
            } catch (error) {
                console.error('保存书签失败:', error);
                if (screenshot) {
                    await chrome.storage.local.remove(thumbnailId);
                }
                chrome.notifications.create({
                    type: 'basic',
                    iconUrl: '/assets/icon-48.png',
                    title: '保存失败',
                    message: '书签数据过大，无法保存'
                });
            }
            
        } catch (error) {
            console.error('添加书签失败:', error);
            chrome.notifications.create({
                type: 'basic',
                iconUrl: '/assets/icon-48.png',
                title: '收藏失败',
                message: error.message || '无法添加该页面到收藏夹'
            });
        }
    }
});

// 监听存储变化
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.bookmarks) {
        // 可以在这里处理书签更新后的操作
        console.log('书签已更新');
    }
}); 