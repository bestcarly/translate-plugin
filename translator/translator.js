// 获取DOM元素
const sourceText = document.getElementById('sourceText');
const targetText = document.getElementById('targetText');
const translateBtn = document.getElementById('translateBtn');
const clearSourceBtn = document.getElementById('clearSource');
const pasteSourceBtn = document.getElementById('pasteSource');
const copyTargetBtn = document.getElementById('copyTarget');
const clearTargetBtn = document.getElementById('clearTarget');
const statusMessage = document.getElementById('statusMessage');
const translationInfo = document.getElementById('translationInfo');
const targetLanguageSelect = document.getElementById('targetLanguage');
const customLanguageGroup = document.getElementById('customLanguageGroup');
const customLanguageInput = document.getElementById('customLanguage');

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

// 显示状态消息
function showStatus(message, type = '') {
    statusMessage.textContent = message;
    statusMessage.className = type;
    
    // 3秒后清除消息
    setTimeout(() => {
        statusMessage.textContent = '';
        statusMessage.className = '';
    }, 3000);
}

// 保存语言设置
function saveLanguageSettings() {
    const settings = {
        targetLanguage: targetLanguageSelect.value,
        customLanguage: targetLanguageSelect.value === 'custom' ? customLanguageInput.value : null
    };
    
    chrome.storage.sync.set(settings, () => {
        showStatus('语言设置已保存', 'success');
    });
}

// 加载语言设置
function loadLanguageSettings() {
    chrome.storage.sync.get(['targetLanguage', 'customLanguage'], (settings) => {
        if (settings.targetLanguage) {
            targetLanguageSelect.value = settings.targetLanguage;
            if (settings.targetLanguage === 'custom' && settings.customLanguage) {
                customLanguageInput.value = settings.customLanguage;
                customLanguageGroup.style.display = 'block';
            }
        }
        
        // 更新翻译信息显示
        const targetLang = settings.targetLanguage === 'custom' ? 
            settings.customLanguage : 
            languageNames[settings.targetLanguage] || '中文';
            
        translationInfo.textContent = `目标语言: ${targetLang}`;
    });
}

// 添加语言选择变化监听
targetLanguageSelect.addEventListener('change', (e) => {
    customLanguageGroup.style.display = e.target.value === 'custom' ? 'block' : 'none';
    saveLanguageSettings();
});

// 添加自定义语言输入监听
customLanguageInput.addEventListener('change', saveLanguageSettings);

// 添加文本区域自动调整高度
function autoResizeTextarea(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = (textarea.scrollHeight) + 'px';
}

// 同步两个文本框的高度
function syncTextareaHeights() {
    const sourceHeight = sourceText.scrollHeight;
    const targetHeight = targetText.scrollHeight;
    const maxHeight = Math.max(sourceHeight, targetHeight);
    
    sourceText.style.height = `${maxHeight}px`;
    targetText.style.height = `${maxHeight}px`;
}

// 添加文本区域焦点效果
sourceText.addEventListener('focus', () => {
    sourceText.parentElement.style.boxShadow = '0 0 0 2px rgba(0, 47, 167, 0.2), 0 2px 8px rgba(0, 0, 0, 0.1)';
});

sourceText.addEventListener('blur', () => {
    sourceText.parentElement.style.boxShadow = '';
});

// 添加输入时自动调整高度
sourceText.addEventListener('input', () => {
    autoResizeTextarea(sourceText);
    syncTextareaHeights();
});

// 监听窗口大小变化
window.addEventListener('resize', () => {
    syncTextareaHeights();
});

// 翻译函数
async function translateText() {
    const text = sourceText.value.trim();
    
    if (!text) {
        showStatus('请输入需要翻译的文本', 'error');
        sourceText.focus();
        return;
    }
    
    // 保存按钮原始内容和样式
    const originalText = translateBtn.textContent;
    const originalWidth = translateBtn.offsetWidth;
    
    // 显示加载状态
    translateBtn.disabled = true;
    translateBtn.style.width = `${originalWidth}px`;
    translateBtn.style.minWidth = `${originalWidth}px`;
    translateBtn.textContent = '翻译中...';
    translationInfo.textContent = '正在翻译...';
    
    try {
        // 获取当前目标语言
        const targetLang = targetLanguageSelect.value === 'custom' ? 
            customLanguageInput.value : 
            languageNames[targetLanguageSelect.value];

        // 先查找历史记录，同时检查目标语言
        const historyResult = await chrome.runtime.sendMessage({
            type: 'checkHistory',
            text: text,
            targetLanguage: targetLang  // 添加目标语言参数
        });

        if (historyResult && historyResult.translation) {
            targetText.value = historyResult.translation;
            translationInfo.textContent = '(来自历史记录)';
            showStatus('翻译完成', 'success');
            // 自动调整目标文本框高度并同步
            autoResizeTextarea(targetText);
            syncTextareaHeights();
        } else {
            // 调用翻译API
            const response = await chrome.runtime.sendMessage({
                type: 'translate',
                text: text,
                targetLanguage: targetLang  // 添加目标语言参数
            });
            
            if (response.error) {
                throw new Error(response.error);
            }
            
            targetText.value = response.translation;
            translationInfo.textContent = '';
            showStatus('翻译完成', 'success');
            // 自动调整目标文本框高度并同步
            autoResizeTextarea(targetText);
            syncTextareaHeights();
        }
    } catch (error) {
        showStatus(`翻译失败: ${error.message}`, 'error');
        translationInfo.textContent = '翻译出错';
    } finally {
        translateBtn.disabled = false;
        translateBtn.textContent = originalText;
        translateBtn.style.width = '';
        translateBtn.style.minWidth = '';
    }
}

// 事件监听
translateBtn.addEventListener('click', translateText);

clearSourceBtn.addEventListener('click', () => {
    sourceText.value = '';
    sourceText.focus();
});

pasteSourceBtn.addEventListener('click', async () => {
    try {
        const text = await navigator.clipboard.readText();
        sourceText.value = text;
        showStatus('已粘贴', 'success');
    } catch (error) {
        showStatus('无法访问剪贴板', 'error');
    }
});

copyTargetBtn.addEventListener('click', async () => {
    if (!targetText.value) {
        showStatus('没有可复制的内容', 'error');
        return;
    }
    
    try {
        await navigator.clipboard.writeText(targetText.value);
        
        // 添加复制成功动画
        const originalText = copyTargetBtn.textContent;
        copyTargetBtn.textContent = '✓';
        copyTargetBtn.style.backgroundColor = '#4CAF50';
        
        setTimeout(() => {
            copyTargetBtn.textContent = originalText;
            copyTargetBtn.style.backgroundColor = '';
        }, 1500);
        
        showStatus('已复制到剪贴板', 'success');
    } catch (error) {
        showStatus('复制失败', 'error');
    }
});

clearTargetBtn.addEventListener('click', () => {
    targetText.value = '';
    translationInfo.textContent = '';
});

// 支持快捷键
sourceText.addEventListener('keydown', (e) => {
    // Ctrl+Enter 触发翻译
    if (e.ctrlKey && e.key === 'Enter') {
        translateText();
    }
});

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    // 加载语言设置
    loadLanguageSettings();
    
    // 设置初始高度
    autoResizeTextarea(sourceText);
    autoResizeTextarea(targetText);
    syncTextareaHeights();
    
    // 添加页面加载动画
    document.querySelectorAll('.translator-section').forEach((section, index) => {
        section.style.opacity = '0';
        section.style.transform = 'translateY(20px)';
        
        setTimeout(() => {
            section.style.opacity = '1';
            section.style.transform = 'translateY(0)';
        }, 100 * (index + 1));
    });
    
    // 翻译按钮动画
    translateBtn.style.opacity = '0';
    translateBtn.style.transform = 'scale(0.9)';
    
    setTimeout(() => {
        translateBtn.style.opacity = '1';
        translateBtn.style.transform = 'scale(1)';
    }, 300);
    
    sourceText.focus();
    
    // 获取当前设置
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
            
        translationInfo.textContent = `目标语言: ${targetLang}`;
    });
});

// 添加窗口大小变化监听
window.addEventListener('resize', () => {
    // 防止在窗口大小变化时出现布局抖动
    if (document.body.clientWidth < 768) {
        document.querySelectorAll('.translator-section').forEach(section => {
            section.style.width = '100%';
        });
    } else {
        document.querySelectorAll('.translator-section').forEach(section => {
            section.style.width = 'calc(50% - 60px)';
        });
    }
}); 