let translateOverlay;
let settings = {
    backgroundColor: 'rgba(135, 206, 235, 0.8)',
    textColor: '#000000',
    hoverEnabled: true,
    selectionEnabled: true,
    opacity: 0.8,
    hoverDelay: 2000,
    translationCooldown: 2000,
    debounceDelay: 300
};

let hoverTimer = null;
let currentHoverElement = null;
let lastTranslatedText = '';
let isTranslating = false;
let lastTranslationTime = 0;
let maxTextLength = 2000;
let lastHoverText = '';  // 添加这个变量到全局作用域

// 防抖函数
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// 移除现有的事件监听器
function removeEventListeners() {
    document.removeEventListener('mouseover', handleMouseOver);
    document.removeEventListener('mouseout', handleMouseOut);
    document.removeEventListener('mouseup', handleMouseUp);
}

// 事件处理函数
function handleMouseOver(e) {
    if (!settings.hoverEnabled) return;
    
    const text = e.target.textContent?.trim();
    if (text === lastHoverText) {
        return;
    }
    
    if (text && 
        text.length > 1 && 
        text.length < maxTextLength && 
        !/[\u4e00-\u9fa5]/.test(text)) {
        
        lastHoverText = text;
        currentHoverElement = e.target;
        clearTimeout(hoverTimer);
        
        hoverTimer = setTimeout(() => {
            if (currentHoverElement === e.target) {
                const rect = e.target.getBoundingClientRect();
                debouncedShowTranslation(text, rect.left, rect.bottom, rect.width);
            }
        }, settings.hoverDelay);
    }
}

function handleMouseOut(e) {
    if (currentHoverElement === e.target) {
        clearTimeout(hoverTimer);
        currentHoverElement = null;
        lastHoverText = '';
        hideTranslation();
    }
}

function handleMouseUp(e) {
    if (!settings.selectionEnabled) return;
    
    const selection = window.getSelection();
    const text = selection.toString().trim();
    if (text && 
        text.length > 1 && 
        text.length < maxTextLength && 
        !/[\u4e00-\u9fa5]/.test(text)) {
        
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        debouncedShowTranslation(text, rect.left, rect.bottom, rect.width);
    }
}

// 更新设置和事件监听器
function updateSettings(newSettings) {
    settings = { ...settings, ...newSettings };
    maxTextLength = newSettings.maxTokens || 2000;
    
    // 更新浮层样式
    if (translateOverlay) {
        translateOverlay.style.backgroundColor = newSettings.backgroundColor || 'rgba(135, 206, 235, 0.8)';
        translateOverlay.style.color = newSettings.textColor || '#000000';
    }
    
    // 移除现有的事件监听器
    removeEventListeners();
    
    // 根据设置重新添加事件监听器
    if (settings.hoverEnabled) {
        document.addEventListener('mouseover', handleMouseOver);
        document.addEventListener('mouseout', handleMouseOut);
    }
    
    if (settings.selectionEnabled) {
        document.addEventListener('mouseup', handleMouseUp);
    }
}

// 监听设置变更
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync') {
        const newSettings = {};
        for (let [key, { newValue }] of Object.entries(changes)) {
            if (newValue !== undefined) {  // 只更新有变化的设置
                newSettings[key] = newValue;
            }
        }
        updateSettings(newSettings);
    }
});

// 初始化
createTranslateOverlay();

// 初始化设置和事件监听器
chrome.storage.sync.get(null, (items) => {
    updateSettings(items);
});

// 创建翻译结果显示层
function createTranslateOverlay() {
    if (translateOverlay) return;

    // 创建主容器
    translateOverlay = document.createElement('div');
    translateOverlay.style.position = 'fixed';
    translateOverlay.style.zIndex = '999999';
    translateOverlay.style.padding = '10px 15px';
    translateOverlay.style.paddingRight = '30px'; // 为关闭按钮留出空间
    translateOverlay.style.borderRadius = '5px';
    translateOverlay.style.maxWidth = '400px';
    translateOverlay.style.wordWrap = 'break-word';
    translateOverlay.style.fontSize = '14px';
    translateOverlay.style.lineHeight = '1.5';
    translateOverlay.style.boxShadow = '0 2px 10px rgba(0, 0, 0, 0.2)';
    translateOverlay.style.transition = 'opacity 0.3s ease-in-out';
    translateOverlay.style.opacity = '0';
    translateOverlay.style.visibility = 'hidden';
    
    // 创建关闭按钮
    const closeButton = document.createElement('div');
    closeButton.innerHTML = '×';
    closeButton.style.position = 'absolute';
    closeButton.style.top = '5px';
    closeButton.style.right = '8px';
    closeButton.style.cursor = 'pointer';
    closeButton.style.fontSize = '16px';
    closeButton.style.lineHeight = '1';
    closeButton.style.opacity = '0.7';
    closeButton.style.transition = 'opacity 0.2s ease';
    
    // 添加关闭按钮的悬停效果
    closeButton.addEventListener('mouseover', () => {
        closeButton.style.opacity = '1';
    });
    closeButton.addEventListener('mouseout', () => {
        closeButton.style.opacity = '0.7';
    });
    
    // 添加关闭按钮的点击事件
    closeButton.addEventListener('click', (e) => {
        e.stopPropagation(); // 防止事件冒泡
        hideTranslation();
    });
    
    // 创建文本容器
    const textContainer = document.createElement('div');
    translateOverlay.appendChild(textContainer);
    translateOverlay.appendChild(closeButton);
    
    console.log('创建翻译显示层');
    
    document.body.appendChild(translateOverlay);
}

// 显示翻译结果
function showTranslation(text, x, y, elementWidth = 0) {
    if (!text) {
        console.error('❌ 无效的翻译结果');
        return;
    }

    console.log('显示翻译:', text, '位置:', { x, y, elementWidth });
    
    if (!translateOverlay) {
        createTranslateOverlay();
    }

    // 更新样式
    chrome.storage.sync.get(['backgroundColor', 'opacity', 'textColor'], (settings) => {
        translateOverlay.style.backgroundColor = settings.backgroundColor || 'rgba(135, 206, 235, 0.8)';
        translateOverlay.style.color = settings.textColor || '#000000';
    });

    // 更新文本内容
    const textContainer = translateOverlay.firstChild;
    textContainer.textContent = text;
    
    // 先设置位置，但保持不可见
    translateOverlay.style.visibility = 'visible';
    translateOverlay.style.opacity = '0';

    // 调整位置，确保不超出视口
    const rect = translateOverlay.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const scrollY = window.scrollY;

    // 计算水平位置
    let left;
    if (elementWidth > 0) {
        // 优先显示在文本中间
        left = x + (elementWidth - rect.width) / 2;
        
        // 如果超出右边界，向左移动
        if (left + rect.width > viewportWidth) {
            left = viewportWidth - rect.width - 10;
        }
        // 如果超出左边界，向右移动
        if (left < 10) {
            left = 10;
        }
    } else {
        // 如果没有元素宽度信息，使用鼠标位置
        left = x;
        if (left + rect.width > viewportWidth) {
            left = viewportWidth - rect.width - 10;
        }
    }

    // 计算垂直位置
    let top = y;
    
    // 如果超出下边界，显示在文本上方
    if (top + rect.height > viewportHeight + scrollY) {
        // 优先显示在元素上方
        top = y - rect.height - 5;
        
        // 如果上方也显示不下，找一个最合适的位置
        if (top < scrollY) {
            // 如果上方空间不够，但下方空间更大，则显示在下方
            if (viewportHeight + scrollY - y > y - scrollY) {
                top = y + 5;
            } else {
                top = scrollY + 5;
            }
        }
    }

    translateOverlay.style.left = `${Math.max(0, left)}px`;
    translateOverlay.style.top = `${Math.max(0, top)}px`;

    // 使用 requestAnimationFrame 确保位置设置后再显示
    requestAnimationFrame(() => {
        translateOverlay.style.opacity = '1';
    });
}

// 隐藏翻译结果
function hideTranslation() {
    console.log('隐藏翻译显示层');
    
    if (translateOverlay) {
        // 设置透明度为 0 触发渐隐效果
        translateOverlay.style.opacity = '0';
        
        // 等待过渡效果完成后再隐藏元素
        setTimeout(() => {
            translateOverlay.style.visibility = 'hidden';
            // 重置上次翻译的文本
            lastTranslatedText = '';
            console.log('重置上次翻译文本');
        }, 300); // 与 CSS transition 时间相同
    }
}

// 修改处理翻译请求函数
async function handleTranslation(text, x, y) {
    if (!text || typeof text !== 'string') {
        console.error('❌ 无效的文本输入:', text);
        return null;
    }

    const now = Date.now();
    
    // 检查是否正在翻译或者在冷却时间内
    if (isTranslating) {
        console.log('🚫 正在进行其他翻译，跳过');
        return null;
    }
    
    if (now - lastTranslationTime < settings.translationCooldown) {
        console.log('⏳ 在冷却时间内，跳过。剩余冷却时间:', 
            settings.translationCooldown - (now - lastTranslationTime), 'ms');
        return null;
    }

    // 检查是否与上次翻译的文本相同且翻译结果还在显示
    if (text === lastTranslatedText && translateOverlay.style.visibility === 'visible') {
        console.log('🔄 相同文本且结果正在显示，跳过');
        return null;
    }

    // 获取当前目标语言设置
    const targetLang = await getCurrentTargetLanguage();

    // 先查找历史记录，传递目标语言
    const historyResult = await chrome.runtime.sendMessage({
        type: 'checkHistory',
        text: text,
        targetLanguage: targetLang
    });

    if (historyResult && historyResult.translation) {
        console.log('✨ 从历史记录获取翻译:', {
            原文: text,
            译文: historyResult.translation,
            目标语言: targetLang,
            位置: { x, y }
        });
        return historyResult.translation;
    }

    console.log('🔄 请求LLM服务翻译:', {
        原文: text,
        目标语言: targetLang,
        位置: { x, y }
    });

    try {
        isTranslating = true;
        const response = await chrome.runtime.sendMessage({
            type: 'translate',
            text: text,
            targetLanguage: targetLang
        });
        
        if (response.error) {
            console.error('❌ 翻译错误:', response.error);
            return `翻译错误: ${response.error}`;
        }
        
        console.log('✅ LLM服务翻译完成:', {
            原文: text,
            译文: response.translation,
            目标语言: targetLang,
            位置: { x, y }
        });
        lastTranslatedText = text;
        lastTranslationTime = Date.now();
        return response.translation;
    } catch (error) {
        console.error('❌ 翻译服务出错:', error);
        return "翻译服务出错，请检查配置";
    } finally {
        isTranslating = false;
    }
}

// 获取当前目标语言设置
async function getCurrentTargetLanguage() {
    return new Promise((resolve) => {
        chrome.storage.sync.get(['targetLanguage', 'customLanguage'], (settings) => {
            const targetLang = settings.targetLanguage === 'custom' ? 
                settings.customLanguage : 
                {
                    'zh-CN': '简体中文',
                    'zh-TW': '繁体中文',
                    'en': '英语',
                    'ja': '日语',
                    'ko': '韩语',
                    'fr': '法语',
                    'de': '德语',
                    'es': '西班牙语',
                    'ru': '俄语'
                }[settings.targetLanguage] || '中文';
            resolve(targetLang);
        });
    });
}

// 修改防抖处理的翻译显示函数
const debouncedShowTranslation = debounce(async (text, x, y, width = 0) => {
    if (!text || !settings.hoverEnabled && !settings.selectionEnabled) {
        return;
    }
    
    const translation = await handleTranslation(text, x, y);
    if (translation) {
        showTranslation(translation, x, y, width);
    }
}, settings.debounceDelay);

// 添加窗口滚动和调整大小的监听
window.addEventListener('scroll', debounce(() => {
    if (translateOverlay && translateOverlay.style.visibility === 'visible') {
        hideTranslation();
    }
}, 100));

window.addEventListener('resize', debounce(() => {
    if (translateOverlay && translateOverlay.style.visibility === 'visible') {
        hideTranslation();
    }
}, 100));

window.onerror = function(message, source, lineno, colno, error) {
    console.error('Content script 错误:', {
        message,
        source,
        lineno,
        colno,
        error
    });
};

// 获取所有 cookie
async function getAllCookies() {
    try {
        const response = await chrome.runtime.sendMessage({ type: 'getAllCookies' });
        return response.cookies || [];
    } catch (error) {
        console.error('获取 cookie 失败:', error);
        return [];
    }
}

// 获取指定域名的 cookie
async function getCookies(domain) {
    try {
        const response = await chrome.runtime.sendMessage({ 
            type: 'getCookies', 
            domain: domain 
        });
        return response.cookies || [];
    } catch (error) {
        console.error('获取 cookie 失败:', error);
        return [];
    }
}