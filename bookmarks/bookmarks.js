// DOM 元素
const bookmarksGrid = document.getElementById('bookmarksGrid');
const statusMessage = document.getElementById('statusMessage');
const bookmarkTemplate = document.getElementById('bookmarkTemplate');

// 显示状态消息
function showStatus(message, type = '') {
    statusMessage.textContent = message;
    statusMessage.className = type;
    setTimeout(() => {
        statusMessage.textContent = '';
        statusMessage.className = '';
    }, 3000);
}

// 格式化日期
function formatDate(date) {
    return new Date(date).toLocaleDateString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
}

// 渲染书签
async function renderBookmarks(bookmarks) {
    bookmarksGrid.innerHTML = '';
    
    for (const bookmark of bookmarks) {
        const card = bookmarkTemplate.content.cloneNode(true);
        
        const img = card.querySelector('img');
        const title = card.querySelector('.title');
        const url = card.querySelector('.url');
        const tagsContainer = card.querySelector('.tags');
        const sentimentContainer = card.querySelector('.sentiment');
        const date = card.querySelector('.date');
        const deleteBtn = card.querySelector('.delete-btn');
        
        // 设置基本信息
        title.textContent = bookmark.title;
        url.href = bookmark.url;
        url.textContent = bookmark.url;
        date.textContent = formatDate(bookmark.date);
        
        // 加载缩略图
        if (bookmark.thumbnailId) {
            try {
                const result = await chrome.storage.local.get(bookmark.thumbnailId);
                if (result[bookmark.thumbnailId]) {
                    img.src = result[bookmark.thumbnailId];
                } else {
                    img.src = `chrome://favicon/${bookmark.url}`;
                }
            } catch (error) {
                console.error('加载缩略图失败:', error);
                img.src = `chrome://favicon/${bookmark.url}`;
            }
        } else {
            img.src = `chrome://favicon/${bookmark.url}`;
        }
        
        // 添加图片加载错误处理
        img.onerror = () => {
            img.src = `chrome://favicon/${bookmark.url}`;
        };
        
        // 渲染标签
        if (bookmark.tags && bookmark.tags.length > 0) {
            bookmark.tags.forEach(tag => {
                const tagElement = document.createElement('span');
                tagElement.className = 'tag';
                tagElement.textContent = tag;
                tagsContainer.appendChild(tagElement);
            });
        }
        
        // 渲染情绪
        if (bookmark.sentiment) {
            const sentimentIcon = document.createElement('span');
            sentimentIcon.className = 'sentiment-icon';
            const sentimentText = document.createElement('span');
            sentimentContainer.className = `sentiment ${bookmark.sentiment}`;
            
            switch (bookmark.sentiment) {
                case 'positive':
                    sentimentText.textContent = '正面';
                    break;
                case 'negative':
                    sentimentText.textContent = '负面';
                    break;
                default:
                    sentimentText.textContent = '中性';
            }
            
            sentimentContainer.appendChild(sentimentIcon);
            sentimentContainer.appendChild(sentimentText);
        }
        
        deleteBtn.addEventListener('click', () => deleteBookmark(bookmark.url));
        
        bookmarksGrid.appendChild(card);
    }
}

// 删除书签
async function deleteBookmark(url) {
    try {
        const result = await chrome.storage.local.get(['bookmarks']);
        let bookmarks = result.bookmarks || [];
        
        // 找到要删除的书签
        const bookmarkToDelete = bookmarks.find(b => b.url === url);
        if (bookmarkToDelete && bookmarkToDelete.thumbnailId) {
            // 删除对应的缩略图
            await chrome.storage.local.remove(bookmarkToDelete.thumbnailId);
        }
        
        // 更新书签列表
        bookmarks = bookmarks.filter(b => b.url !== url);
        await chrome.storage.local.set({ bookmarks });
        
        renderBookmarks(bookmarks);
        showStatus('删除成功', 'success');
    } catch (error) {
        console.error('删除书签失败:', error);
        showStatus('删除失败', 'error');
    }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    chrome.storage.local.get(['bookmarks'], result => {
        const bookmarks = result.bookmarks || [];
        renderBookmarks(bookmarks);
    });
}); 