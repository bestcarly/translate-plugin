document.getElementById('openOptions').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
});

document.getElementById('openHistory').addEventListener('click', () => {
    // 获取扩展 ID
    const extensionId = chrome.runtime.id;
    // 打开历史记录页面
    chrome.tabs.create({
        url: `chrome-extension://${extensionId}/history/history.html`
    });
});

// 添加调试日志
console.log('Popup 页面加载');
chrome.storage.sync.get(['apiKey', 'llmEndpoint'], (items) => {
    console.log('获取到的配置:', items);
    const statusIndicator = document.getElementById('statusIndicator');
    const statusText = document.getElementById('statusText');
    
    if (!items.apiKey || !items.llmEndpoint) {
        statusIndicator.style.backgroundColor = '#ff4444';
        statusText.textContent = '需要配置';
    }
}); 