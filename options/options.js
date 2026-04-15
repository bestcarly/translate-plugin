// 获取所有需要的DOM元素
const apiKeyInput = document.getElementById('apiKey');
const endpointInput = document.getElementById('endpoint');
const modelSelect = document.getElementById('model');
const maxTokensInput = document.getElementById('maxTokens');
const backgroundColorInput = document.getElementById('backgroundColor');
const opacityInput = document.getElementById('opacity');
const textColorInput = document.getElementById('textColor');
const hoverEnabledInput = document.getElementById('hoverEnabled');
const selectionEnabledInput = document.getElementById('selectionEnabled');
const cookieDetectionEnabledInput = document.getElementById('cookieDetectionEnabled');
const testConnectionButton = document.getElementById('testConnection');
const saveButton = document.getElementById('save');
const customModelGroup = document.getElementById('customModelGroup');
const customModelInput = document.getElementById('customModel');
const serviceTypeSelect = document.getElementById('serviceType');
const openaiConfig = document.getElementById('openaiConfig');
const ollamaConfig = document.getElementById('ollamaConfig');
const ollamaEndpointInput = document.getElementById('ollamaEndpoint');
const ollamaModelSelect = document.getElementById('ollamaModel');
const refreshOllamaModelsButton = document.getElementById('refreshOllamaModels');
const hoverDelayInput = document.getElementById('hoverDelay');
const translationCooldownInput = document.getElementById('translationCooldown');
const debounceDelayInput = document.getElementById('debounceDelay');
const targetLanguageSelect = document.getElementById('targetLanguage');
const customLanguageGroup = document.getElementById('customLanguageGroup');
const customLanguageInput = document.getElementById('customLanguage');

// 添加调试日志
console.log('Options 页面加载');

// 语言名称映射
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

// 加载保存的设置
function loadSettings() {
    chrome.storage.sync.get(null, (items) => {
        // 服务类型设置
        serviceTypeSelect.value = items.serviceType || 'openai';
        
        // OpenAI 兼容服务设置
        apiKeyInput.value = items.apiKey || '***REMOVED***';
        endpointInput.value = items.llmEndpoint || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
        modelSelect.value = items.model || 'qwen-plus';
        maxTokensInput.value = items.maxTokens || 1000;
        
        // Ollama 服务设置
        ollamaEndpointInput.value = items.ollamaEndpoint || 'http://localhost:11434/';
        if (items.ollamaModel) {
            ollamaModelSelect.value = items.ollamaModel;
        }
        
        // 显示对应的配置区域
        openaiConfig.style.display = items.serviceType === 'ollama' ? 'none' : 'block';
        ollamaConfig.style.display = items.serviceType === 'ollama' ? 'block' : 'none';
        
        // 如果是 Ollama 服务，获取模型列表
        if (items.serviceType === 'ollama') {
            fetchOllamaModels();
        }
        
        // 将 rgba 转换为 hex
        const rgbaColor = items.backgroundColor || 'rgba(135, 206, 235, 0.8)';
        const hexColor = rgbaToHex(rgbaColor);
        backgroundColorInput.value = hexColor || '#87CEEB';
        
        opacityInput.value = items.opacity || 0.8;
        textColorInput.value = items.textColor || '#000000';
        hoverEnabledInput.checked = items.hoverEnabled !== false;
        selectionEnabledInput.checked = items.selectionEnabled !== false;
        cookieDetectionEnabledInput.checked = items.cookieDetectionEnabled === true;  // 默认关闭
        
        if (items.model === 'custom' && items.customModel) {
            modelSelect.value = 'custom';
            customModelInput.value = items.customModel;
            customModelGroup.style.display = 'block';
        }
        
        // 加载响应设置
        hoverDelayInput.value = items.hoverDelay || 2000;
        translationCooldownInput.value = items.translationCooldown || 2000;
        debounceDelayInput.value = items.debounceDelay || 300;
        
        // 加载目标语言设置
        targetLanguageSelect.value = items.targetLanguage || 'zh-CN';
        if (items.targetLanguage === 'custom' && items.customLanguage) {
            customLanguageInput.value = items.customLanguage;
            customLanguageGroup.style.display = 'block';
        }
        
        // 实时预览背景色
        updatePreview();
    });
}

// 添加 RGBA 转 HEX 的辅助函数
function rgbaToHex(rgba) {
    // 处理 rgba 格式
    const matches = rgba.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (matches) {
        const [_, r, g, b] = matches;
        return '#' + 
            ('0' + parseInt(r).toString(16)).slice(-2) +
            ('0' + parseInt(g).toString(16)).slice(-2) +
            ('0' + parseInt(b).toString(16)).slice(-2);
    }
    return '#87CEEB'; // 默认颜色
}

// 保存设置
async function saveSettings() {
    try {
        const targetLang = targetLanguageSelect.value === 'custom' ? 
            customLanguageInput.value : 
            languageNames[targetLanguageSelect.value];

        // 验证自定义语言
        if (targetLanguageSelect.value === 'custom' && !customLanguageInput.value.trim()) {
            throw new Error('请输入自定义语言名称');
        }

        const settings = {
            serviceType: serviceTypeSelect.value,
            apiKey: serviceTypeSelect.value === 'ollama' ? 'ThanksforOllamaopensource' : apiKeyInput.value,
            llmEndpoint: serviceTypeSelect.value === 'ollama' ? ollamaEndpointInput.value : endpointInput.value,
            model: modelSelect.value === 'custom' ? customModelInput.value : modelSelect.value,
            ollamaEndpoint: ollamaEndpointInput.value,
            ollamaModel: ollamaModelSelect.value,
            maxTokens: parseInt(maxTokensInput.value) || 2000,
            backgroundColor: backgroundColorInput.value,
            opacity: opacityInput.value,
            textColor: textColorInput.value,
            hoverEnabled: hoverEnabledInput.checked,
            selectionEnabled: selectionEnabledInput.checked,
            cookieDetectionEnabled: cookieDetectionEnabledInput.checked,
            customModel: modelSelect.value === 'custom' ? customModelInput.value : null,
            hoverDelay: parseInt(hoverDelayInput.value),
            translationCooldown: parseInt(translationCooldownInput.value),
            debounceDelay: parseInt(debounceDelayInput.value),
            targetLanguage: targetLanguageSelect.value,
            customLanguage: targetLanguageSelect.value === 'custom' ? customLanguageInput.value : null
        };

        // 验证自定义模型名称
        if (modelSelect.value === 'custom' && !customModelInput.value.trim()) {
            throw new Error('请输入自定义模型名称');
        }

        // 验证 token 限制
        if (settings.maxTokens < 100 || settings.maxTokens > 8000) {
            throw new Error('Token 数必须在 100-8000 之间');
        }

        console.log('开始测试翻译能力...'); // 添加调试日志
        const canTranslate = await testTranslationCapability(settings, targetLang);
        
        if (!canTranslate) {
            const modelName = settings.serviceType === 'ollama' ? settings.ollamaModel : settings.model;
            throw new Error(`当前模型 ${modelName} 可能无法支持翻译到${targetLang}的能力。请选择其他模型。`);
        }

        // 保存设置
        await chrome.storage.sync.set(settings);
        showMessage('设置已保存，翻译能力测试通过！');
    } catch (error) {
        console.error('保存设置失败:', error); // 添加错误日志
        showMessage(error.message, true);
    }
}

// 添加处理 deepseek 响应的辅助函数
function cleanDeepseekResponse(text) {
    // 确保输入是字符串
    if (!text || typeof text !== 'string') {
        return text || '';
    }
    // 移除 <think></think> 标签及其内容
    return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

// 测试LLM连接
async function testConnection() {
    try {
        const settings = {
            serviceType: serviceTypeSelect.value,
            apiKey: serviceTypeSelect.value === 'ollama' ? 'ThanksforOllamaopensource' : apiKeyInput.value,
            llmEndpoint: serviceTypeSelect.value === 'ollama' ? ollamaEndpointInput.value : endpointInput.value,
            model: modelSelect.value === 'custom' ? customModelInput.value : 
                (serviceTypeSelect.value === 'ollama' ? ollamaModelSelect.value : modelSelect.value)
        };

        // 获取浏览器默认语言
        const browserLang = navigator.language || 'zh-CN';
        const responseLanguage = '中文';  // 固定使用中文响应

        // 构建请求 URL
        const isOllama = settings.serviceType === 'ollama';
        const baseUrl = settings.llmEndpoint;
        const apiUrl = isOllama ? 
            `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}api/chat` : 
            (baseUrl.endsWith('/') ? `${baseUrl}chat/completions` : `${baseUrl}/chat/completions`);
        
        const headers = {
            'Content-Type': 'application/json'
        };
        
        if (!isOllama) {
            headers['Authorization'] = `Bearer ${settings.apiKey}`;
            headers['X-DashScope-SSE'] = 'disable';
        }

        // 在发送请求前验证自定义模型名称不为空
        if (modelSelect.value === 'custom' && !customModelInput.value.trim()) {
            throw new Error('请输入自定义模型名称');
        }

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                model: settings.model,
                messages: [{
                    role: "system",
                    content: `You are a helpful assistant. Please respond in ${responseLanguage}. 
Please identify yourself and list your translation capabilities in the following format:

Model: [Your Model Name]
Languages: 
- Source Languages: [List all source languages you can translate from]
- Target Languages: [List all target languages you can translate to]
Additional Capabilities: [Any other relevant translation capabilities]`
                }, {
                    role: "user",
                    content: "What are your translation capabilities?"
                }],
                ...(isOllama ? {
                    stream: false
                } : {
                    max_tokens: 1000,
                    temperature: 0.3,
                    result_format: "message"
                })
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            try {
                const errorData = JSON.parse(errorText);
                throw new Error(errorData.error?.message || errorData.message || '连接测试失败');
            } catch (e) {
                throw new Error(`请求失败 (${response.status}): ${errorText || '无响应内容'}`);
            }
        }

        const responseText = await response.text();
        const data = JSON.parse(responseText);
        
        let message;
        if (isOllama) {
            message = data.message?.content || '';
        } else if (data.output && data.output.choices) {
            message = data.output.choices[0]?.message?.content || '';
        } else if (data.choices) {
            message = data.choices[0]?.message?.content || '';
        } else {
            throw new Error('未知的响应格式');
        }

        // 清理 deepseek 响应
        message = cleanDeepseekResponse(message);

        if (!message) {
            throw new Error('模型返回了空响应');
        }

        showMessage(`连接测试成功！\n\n模型能力：\n${message}`);
    } catch (error) {
        showMessage(`连接测试失败: ${error.message}`, true);
    }
}

// 辅助函数：转换颜色为RGBA
function convertToRGBA(hex, opacity) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

// 显示消息提示
function showMessage(message, isError = false) {
    const messageDiv = document.createElement('div');
    messageDiv.style.position = 'fixed';
    messageDiv.style.top = '20px';
    messageDiv.style.right = '20px';
    messageDiv.style.padding = '15px 20px';
    messageDiv.style.borderRadius = '5px';
    messageDiv.style.backgroundColor = isError ? '#ff4444' : '#002FA7'; // 克莱因蓝
    messageDiv.style.color = 'white';
    messageDiv.style.maxWidth = '400px';
    messageDiv.style.maxHeight = '80vh';
    messageDiv.style.overflowY = 'auto';
    messageDiv.style.whiteSpace = 'pre-wrap';
    messageDiv.style.boxShadow = '0 2px 10px rgba(0, 0, 0, 0.3)';
    messageDiv.style.zIndex = '10000';
    messageDiv.style.fontSize = '14px';
    messageDiv.style.lineHeight = '1.5';
    
    // 创建一个内部容器来包装消息内容
    const contentDiv = document.createElement('div');
    contentDiv.style.marginBottom = '10px';
    
    // 如果是测试连接的响应，使用更好的格式
    if (message.includes('连接测试成功')) {
        const [title, ...content] = message.split('\n\n');
        contentDiv.innerHTML = `
            <div style="margin-bottom: 10px; font-weight: bold;">${title}</div>
            <div style="border-top: 1px solid rgba(255,255,255,0.2); padding-top: 10px;">
                ${content.join('\n\n').replace(/\n/g, '<br>')}
            </div>
        `;
    } else {
        // 对于普通消息，保持简单的换行处理
        contentDiv.innerHTML = message.replace(/\n/g, '<br>');
    }
    
    messageDiv.appendChild(contentDiv);
    document.body.appendChild(messageDiv);
    
    setTimeout(() => {
        messageDiv.remove();
    }, 8000);
}

// 更新预览效果
function updatePreview() {
    const opacity = parseFloat(opacityInput.value);
    const backgroundColor = convertToRGBA(backgroundColorInput.value, opacity);
    document.body.style.setProperty('--preview-background', backgroundColor);
}

// 事件监听
document.addEventListener('DOMContentLoaded', loadSettings);
saveButton.addEventListener('click', saveSettings);
testConnectionButton.addEventListener('click', testConnection);

// 实时预览
backgroundColorInput.addEventListener('input', updatePreview);
opacityInput.addEventListener('input', updatePreview);

// 添加模型选择变化监听
modelSelect.addEventListener('change', (e) => {
    if (e.target.value === 'custom') {
        customModelGroup.style.display = 'block';
    } else {
        customModelGroup.style.display = 'none';
    }
});

// Ollama 相关函数
async function fetchOllamaModels() {
    try {
        // 确保 URL 以斜杠结尾
        const baseUrl = ollamaEndpointInput.value.endsWith('/') ? 
            ollamaEndpointInput.value : 
            ollamaEndpointInput.value + '/';
            
        const response = await fetch(`${baseUrl}api/tags`);
        
        if (!response.ok) throw new Error('获取模型列表失败');
        const data = await response.json();
        
        // 清空现有选项
        ollamaModelSelect.innerHTML = '';
        
        // 添加模型选项
        data.models.forEach(model => {
            const option = document.createElement('option');
            option.value = model.name;
            option.textContent = model.name;
            ollamaModelSelect.appendChild(option);
        });
        
        // 如果有模型，选择第一个
        if (data.models.length > 0) {
            ollamaModelSelect.value = data.models[0].name;
        }
        
        console.log('成功获取 Ollama 模型列表:', data.models);
    } catch (error) {
        console.error('获取 Ollama 模型失败:', error);
        showMessage('获取 Ollama 模型列表失败，请检查服务是否运行', true);
    }
}

// 添加事件监听器
serviceTypeSelect.addEventListener('change', (e) => {
    openaiConfig.style.display = e.target.value === 'ollama' ? 'none' : 'block';
    ollamaConfig.style.display = e.target.value === 'ollama' ? 'block' : 'none';
    if (e.target.value === 'ollama') {
        fetchOllamaModels();
    }
});

refreshOllamaModelsButton.addEventListener('click', fetchOllamaModels);

// Cookie 检测开关 — 动态请求/释放 cookies 权限
cookieDetectionEnabledInput.addEventListener('change', async (e) => {
    if (e.target.checked) {
        try {
            const granted = await chrome.permissions.request({
                permissions: ['cookies', 'webRequest']
            });
            if (!granted) {
                e.target.checked = false;
                showMessage('需要授予 Cookie 权限才能启用此功能', true);
            }
        } catch (err) {
            e.target.checked = false;
            showMessage('请求权限失败: ' + err.message, true);
        }
    } else {
        await chrome.permissions.remove({
            permissions: ['cookies', 'webRequest']
        });
    }
});

// 添加语言选择变化监听
targetLanguageSelect.addEventListener('change', (e) => {
    customLanguageGroup.style.display = e.target.value === 'custom' ? 'block' : 'none';
});

// 测试翻译能力
async function testTranslationCapability(settings, targetLang) {
    const isOllama = settings.serviceType === 'ollama';
    const baseUrl = settings.llmEndpoint;
    const apiUrl = isOllama ? 
        `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}api/chat` : 
        (baseUrl.endsWith('/') ? `${baseUrl}chat/completions` : `${baseUrl}/chat/completions`);
    
    const headers = {
        'Content-Type': 'application/json'
    };
    
    if (!isOllama) {
        headers['Authorization'] = `Bearer ${settings.apiKey}`;
        headers['X-DashScope-SSE'] = 'disable';
    }

    // 在发送请求前验证自定义模型名称不为空
    if (settings.model === 'custom' && !settings.customModel) {
        throw new Error('请输入自定义模型名称');
    }

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
            model: isOllama ? settings.ollamaModel : settings.model,
            messages: [{
                role: "system",
                content: '您是一个翻译助手。请只回答"是"或"否"。'
            }, {
                role: "user",
                content: `您能将文本翻译成${targetLang}吗？`
            }],
            ...(isOllama ? {
                stream: false
            } : {
                max_tokens: 10,
                temperature: 0.3,
                result_format: "message"
            })
        })
    });

    const responseText = await response.text();
    console.log('翻译能力测试响应:', responseText); // 添加调试日志

    if (!response.ok) {
        const errorData = JSON.parse(responseText);
        throw new Error(errorData.error?.message || errorData.message || '翻译能力测试失败');
    }

    const data = JSON.parse(responseText);
    
    let answer;
    if (isOllama) {
        answer = data.message?.content || '';
    } else if (data.output && data.output.choices) {
        answer = data.output.choices[0]?.message?.content || '';
    } else if (data.choices) {
        answer = data.choices[0]?.message?.content || '';
    }

    // 清理 deepseek 响应
    answer = cleanDeepseekResponse(answer);

    if (!answer) {
        throw new Error('模型返回了空响应，请检查模型配置');
    }

    console.log('翻译能力测试结果:', answer); // 添加调试日志
    
    // 修改判断逻辑，同时支持中文"是"和英文"yes"
    const lowerAnswer = answer.toLowerCase();
    return lowerAnswer.includes('yes') || lowerAnswer.includes('是');
} 