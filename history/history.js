// 加载历史记录
function loadHistory() {
    chrome.storage.local.get('translationHistory', (result) => {
        const history = result.translationHistory || [];
        const historyList = document.getElementById('historyList');
        
        if (history.length === 0) {
            historyList.innerHTML = '<div class="empty-message">暂无翻译历史</div>';
            return;
        }
        
        historyList.innerHTML = history.map(item => `
            <div class="history-item">
                <div class="original">${escapeHtml(item.original)}</div>
                <div class="translation-info">
                    <span class="translation-direction">
                        ${escapeHtml(item.fromLang || '检测语言')} ➔ ${escapeHtml(item.toLang || '目标语言')}
                    </span>
                </div>
                <div class="translation">${escapeHtml(item.translation)}</div>
                ${item.url ? `
                    <div class="url">
                        <a href="${escapeHtml(item.url)}" target="_blank" title="${escapeHtml(item.url)}">
                            ${escapeHtml(shortenUrl(item.url))}
                        </a>
                    </div>
                ` : ''}
                <div class="timestamp">${new Date(item.timestamp).toLocaleString()}</div>
            </div>
        `).join('');
    });
}

// HTML 转义函数
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// URL 缩短函数
function shortenUrl(url) {
    try {
        const urlObj = new URL(url);
        let shortened = urlObj.hostname + urlObj.pathname;
        if (shortened.length > 50) {
            shortened = shortened.substring(0, 47) + '...';
        }
        return shortened;
    } catch (e) {
        return url;
    }
}

// 清空历史记录
document.getElementById('clearHistory').addEventListener('click', () => {
    if (confirm('确定要清空所有翻译历史吗？')) {
        chrome.storage.local.set({ translationHistory: [] }, () => {
            loadHistory();
        });
    }
});

// 初始加载
document.addEventListener('DOMContentLoaded', loadHistory); 