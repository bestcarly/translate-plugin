// 获取所有按钮元素
const translatorBtn = document.getElementById('translatorBtn');
const bookmarksBtn = document.getElementById('bookmarksBtn');
const settingsBtn = document.getElementById('settingsBtn');
const historyBtn = document.getElementById('historyBtn');

// 打开翻译器页面
translatorBtn.addEventListener('click', () => {
    chrome.tabs.create({
        url: chrome.runtime.getURL('translator/translator.html')
    });
});

// 打开收藏夹页面
bookmarksBtn.addEventListener('click', () => {
    chrome.tabs.create({
        url: chrome.runtime.getURL('bookmarks/bookmarks.html')
    });
});

// 打开设置页面
settingsBtn.addEventListener('click', () => {
    chrome.tabs.create({
        url: chrome.runtime.getURL('options/options.html')
    });
});

// 打开历史记录页面
historyBtn.addEventListener('click', () => {
    chrome.tabs.create({
        url: chrome.runtime.getURL('history/history.html')
    });
});

// 检查插件状态
document.addEventListener('DOMContentLoaded', () => {
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');

    // 检查服务状态
    chrome.storage.sync.get(['serviceType', 'apiKey', 'ollamaEndpoint'], (settings) => {
        if (settings.serviceType === 'ollama') {
            // 检查 Ollama 服务
            fetch(settings.ollamaEndpoint + '/api/tags')
                .then(response => {
                    if (response.ok) {
                        statusIndicator.style.backgroundColor = '#4CAF50';
                        statusText.textContent = '运行中';
                    } else {
                        statusIndicator.style.backgroundColor = '#f44336';
                        statusText.textContent = '服务未启动';
                    }
                })
                .catch(() => {
                    statusIndicator.style.backgroundColor = '#f44336';
                    statusText.textContent = '连接失败';
                });
        } else {
            // 检查 API Key
            if (settings.apiKey) {
                statusIndicator.style.backgroundColor = '#4CAF50';
                statusText.textContent = '就绪';
            } else {
                statusIndicator.style.backgroundColor = '#ff9800';
                statusText.textContent = '未配置';
            }
        }
    });
}); 