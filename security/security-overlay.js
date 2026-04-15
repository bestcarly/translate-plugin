// 创建浮层
function createSecurityOverlay() {
    const overlay = document.createElement('div');
    overlay.className = 'security-overlay';
    overlay.innerHTML = `
        <div class="security-header">
            <div class="security-title">
                <span class="security-title-icon"></span>
                Cookie 安全监控
            </div>
            <div class="security-controls">
                <button class="security-fullscreen">全屏</button>
                <button class="security-minimize">最小化</button>
            </div>
        </div>
        <div class="security-content">
            <div class="cookie-list"></div>
        </div>
    `;
    document.body.appendChild(overlay);
    
    // 添加最小化按钮事件
    const minimizeBtn = overlay.querySelector('.security-minimize');
    minimizeBtn.addEventListener('click', () => {
        overlay.classList.remove('show');
        overlay.classList.remove('fullscreen');
    });
    
    // 添加全屏按钮事件
    const fullscreenBtn = overlay.querySelector('.security-fullscreen');
    fullscreenBtn.addEventListener('click', handleFullscreenToggle(overlay, fullscreenBtn));
    
    // 添加 ESC 键退出全屏
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && overlay.classList.contains('fullscreen')) {
            overlay.classList.remove('fullscreen');
            fullscreenBtn.textContent = '全屏';
        }
    });
    
    return overlay;
}

// 修改获取所有域名的函数，确保能获取到历史请求
async function getAllDomains() {
    return new Promise((resolve) => {
        const domains = new Set();
        const currentDomain = window.location.hostname;
        domains.add(currentDomain);

        try {
            // 1. 获取历史性能记录中的所有资源
            const performanceEntries = performance.getEntries();
            performanceEntries.forEach(entry => {
                if (entry.entryType === 'resource' || entry.entryType === 'navigation') {
                    try {
                        const url = new URL(entry.name);
                        domains.add(url.hostname);
                    } catch (e) {
                        console.error('解析性能记录URL失败:', entry.name);
                    }
                }
            });

            // 2. 获取当前页面上所有带有 src 或 href 的元素
            const elements = document.querySelectorAll([
                'script[src]', 
                'img[src]', 
                'link[href]', 
                'iframe[src]',
                'video[src]',
                'audio[src]',
                'source[src]',
                'embed[src]',
                'object[data]',
                'form[action]'
            ].join(','));

            elements.forEach(el => {
                try {
                    const url = new URL(el.src || el.href || el.action || el.data, window.location.href);
                    domains.add(url.hostname);
                } catch (e) {
                    console.error('解析元素URL失败:', el);
                }
            });

            // 3. 检查内联样式中的 URL
            document.querySelectorAll('*').forEach(el => {
                const style = window.getComputedStyle(el);
                const urlProperties = ['backgroundImage', 'borderImage', 'content'];
                
                urlProperties.forEach(prop => {
                    const value = style[prop];
                    if (value && value.includes('url(')) {
                        const urls = value.match(/url\(['"]?(.*?)['"]?\)/g);
                        urls?.forEach(url => {
                            try {
                                const cleanUrl = url.replace(/url\(['"]?(.*?)['"]?\)/, '$1');
                                const parsedUrl = new URL(cleanUrl, window.location.href);
                                domains.add(parsedUrl.hostname);
                            } catch (e) {
                                // 忽略无效的 URL
                            }
                        });
                    }
                });
            });

        } catch (error) {
            console.error('获取域名失败:', error);
        }

        resolve(Array.from(domains));
    });
}

// 添加获取一级域名的函数
function getMainDomain(hostname) {
    // 处理 IP 地址的情况
    if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
        return hostname;
    }
    
    // 处理 localhost 的情况
    if (hostname === 'localhost') {
        return hostname;
    }
    
    // 提取一级域名
    const parts = hostname.split('.');
    if (parts.length <= 2) {
        return hostname;
    }
    
    // 处理特殊的二级域名，如 .co.uk, .com.cn 等
    const specialTlds = ['co.uk', 'com.cn', 'net.cn', 'org.cn', 'gov.cn'];
    const lastTwo = parts.slice(-2).join('.');
    if (specialTlds.includes(lastTwo)) {
        return parts.slice(-3).join('.');
    }
    
    return parts.slice(-2).join('.');
}

// 添加获取父域名的函数
function getParentDomains(domain) {
    const domains = new Set();
    domains.add(domain);
    
    // 如果是 IP 地址或 localhost，直接返回
    if (/^\d+\.\d+\.\d+\.\d+$/.test(domain) || domain === 'localhost') {
        return Array.from(domains);
    }
    
    // 获取所有父域名
    const parts = domain.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
        const parentDomain = parts.slice(i).join('.');
        domains.add(parentDomain);
        domains.add('.' + parentDomain); // 添加带点的域名形式
    }
    
    return Array.from(domains);
}

// 修改获取 cookie 的函数
async function getAllCookies() {
    const currentDomain = window.location.hostname;
    const currentMainDomain = getMainDomain(currentDomain);
    const domains = await getAllDomains();
    
    try {
        const allDomains = new Set();
        
        // 获取所有请求域名及其父域名
        domains.forEach(domain => {
            const parentDomains = getParentDomains(domain);
            parentDomains.forEach(d => allDomains.add(d));
        });
        
        // 批量获取 cookie
        const batchSize = 5;
        const domainArray = Array.from(allDomains);
        const domainCookies = [];
        
        for (let i = 0; i < domainArray.length; i += batchSize) {
            const batch = domainArray.slice(i, i + batchSize);
            const results = await Promise.all(batch.map(domain => 
                chrome.runtime.sendMessage({
                    type: 'getCookies',
                    domain: domain
                })
            ));
            domainCookies.push(...results.flat());
        }

        // 去重处理（因为可能从多个父域名获取到相同的 cookie）
        const uniqueCookies = new Map();
        domainCookies.forEach(cookie => {
            const key = `${cookie.domain}_${cookie.name}_${cookie.path}`;
            if (!uniqueCookies.has(key)) {
                const cookieMainDomain = getMainDomain(cookie.domain.startsWith('.') ? 
                    cookie.domain.slice(1) : cookie.domain);
                
                uniqueCookies.set(key, {
                    ...cookie,
                    isSameOrigin: cookieMainDomain === currentMainDomain,
                    isActive: true
                });
            }
        });

        return {
            currentDomain,
            currentMainDomain,
            cookies: Array.from(uniqueCookies.values())
        };
    } catch (error) {
        console.error('获取 cookies 失败:', error);
        return { 
            currentDomain, 
            currentMainDomain,
            cookies: [],
            error: error.message
        };
    }
}

// 添加 URL 解码函数
function decodeURLValue(value) {
    try {
        // 尝试进行 URL 解码
        const decoded = decodeURIComponent(value);
        // 如果解码后的值与原值相同，说明不需要解码
        if (decoded === value) {
            return null;
        }
        return decoded;
    } catch (e) {
        // 如果解码失败，返回 null
        return null;
    }
}

// 修改创建提示框元素的函数
function createTooltip() {
    const tooltip = document.createElement('div');
    tooltip.className = 'cookie-tooltip';
    tooltip.style.opacity = '0';
    tooltip.style.transform = 'translateY(4px)';
    tooltip.style.pointerEvents = 'none'; // 防止 tooltip 本身影响鼠标事件
    document.body.appendChild(tooltip);
    return tooltip;
}

// 修改 createCookieItem 函数中的 tooltip 相关逻辑
function createCookieItem(cookie, currentMainDomain) {
    const item = document.createElement('div');
    item.className = 'cookie-item';
    
    const expiresDate = cookie.expirationDate ? 
        new Date(cookie.expirationDate * 1000).toLocaleString() : 
        'Session Cookie';
    
    const flags = [];
    if (cookie.secure) flags.push('<span class="cookie-flag flag-secure">Secure</span>');
    if (cookie.httpOnly) flags.push('<span class="cookie-flag flag-httponly">HttpOnly</span>');
    if (cookie.sameSite) flags.push(`<span class="cookie-flag flag-samesite">SameSite=${cookie.sameSite}</span>`);
    if (!cookie.isActive) flags.push('<span class="cookie-flag flag-inactive">未使用</span>');
    
    const cookieDomain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
    const mainDomain = getMainDomain(cookieDomain);
    const originClass = cookie.isSameOrigin ? 'same-origin' : 'different-origin';
    const activeClass = cookie.isActive ? 'active' : 'inactive';
    
    // 修改值显示部分
    const valueHtml = `
        <div class="cookie-detail-item">
            <span class="cookie-detail-label">值:</span>
            <span class="cookie-value-container">
                <span class="cookie-detail-value cookie-value">${cookie.value}</span>
            </span>
        </div>
    `;

    item.innerHTML = `
        <div class="cookie-header ${activeClass}">
            <span class="cookie-name ${originClass}">
                ${cookie.name}
            </span>
            <div class="cookie-flags">
                ${flags.join('')}
            </div>
        </div>
        <div class="cookie-details">
            <div class="cookie-detail-item">
                <span class="cookie-detail-label">域名:</span>
                <span class="cookie-detail-value ${originClass}">
                    ${cookieDomain}
                    <span style="color: #718096; font-size: 11px;">(${mainDomain})</span>
                </span>
            </div>
            <div class="cookie-detail-item">
                <span class="cookie-detail-label">路径:</span>
                <span class="cookie-detail-value">${cookie.path}</span>
            </div>
            <div class="cookie-detail-item">
                <span class="cookie-detail-label">过期时间:</span>
                <span class="cookie-detail-value">${expiresDate}</span>
            </div>
            ${valueHtml}
        </div>
    `;
    
    if (!cookie.isSameOrigin) {
        item.style.borderLeft = '3px solid #E74C3C';
    } else {
        item.style.borderLeft = '3px solid #2ECC71';
    }
    
    // 如果是未使用的 cookie，添加灰色背景
    if (!cookie.isActive) {
        item.style.backgroundColor = '#f5f5f5';
        item.style.opacity = '0.8';
    }
    
    // 修改 tooltip 交互逻辑
    const valueContainer = item.querySelector('.cookie-value-container');
    const tooltip = document.querySelector('.cookie-tooltip') || createTooltip();
    let hideTimeout;

    valueContainer.addEventListener('mouseenter', (e) => {
        // 清除任何现有的隐藏定时器
        if (hideTimeout) {
            clearTimeout(hideTimeout);
            hideTimeout = null;
        }

        const value = cookie.value;
        const decodedValue = decodeURLValue(value);
        
        if (decodedValue) {
            // 更新 tooltip 内容
            tooltip.textContent = decodedValue;
            
            // 计算提示框位置
            const rect = valueContainer.getBoundingClientRect();
            const tooltipWidth = Math.min(decodedValue.length * 8, window.innerWidth - 32); // 限制最大宽度
            
            tooltip.style.maxWidth = `${tooltipWidth}px`;
            tooltip.style.left = `${rect.left + (rect.width / 2)}px`;
            tooltip.style.top = `${rect.bottom + 8}px`;
            
            // 确保提示框在视口内
            requestAnimationFrame(() => {
                const tooltipRect = tooltip.getBoundingClientRect();
                const offset = tooltipRect.width / 2;
                
                // 水平位置调整
                let leftPos = parseFloat(tooltip.style.left) - offset;
                if (leftPos + tooltipRect.width > window.innerWidth - 8) {
                    leftPos = window.innerWidth - tooltipRect.width - 8;
                }
                if (leftPos < 8) {
                    leftPos = 8;
                }
                tooltip.style.left = `${leftPos}px`;
                
                // 显示 tooltip
                tooltip.style.opacity = '1';
                tooltip.style.transform = 'translateY(0)';
            });
        }
    });

    valueContainer.addEventListener('mouseleave', () => {
        // 使用延迟来隐藏 tooltip，给用户一些时间移动到 tooltip 上
        hideTimeout = setTimeout(() => {
            tooltip.style.opacity = '0';
            tooltip.style.transform = 'translateY(4px)';
        }, 100);
    });

    return item;
}

// 修改网络监控函数，添加对历史请求的处理
function setupNetworkMonitoring() {
    const newDomains = new Set();
    
    // 防抖处理的更新函数
    const debouncedUpdate = debounce(async () => {
        if (newDomains.size > 0) {
            const cookieData = await getAllCookies();
            const overlay = document.querySelector('.security-overlay');
            if (overlay) {
                updateOverlayContent(overlay, cookieData);
            }
            newDomains.clear();
        }
    }, 1000);

    // 设置性能观察器监听新的请求
    const observer = new PerformanceObserver((list) => {
        list.getEntries().forEach(entry => {
            if (entry.entryType === 'resource' || entry.entryType === 'navigation') {
                try {
                    const url = new URL(entry.name);
                    newDomains.add(url.hostname);
                    debouncedUpdate();
                } catch (e) {
                    console.error('解析资源URL失败:', entry.name);
                }
            }
        });
    });

    observer.observe({ 
        entryTypes: ['resource', 'navigation']
    });

    // 监听新的 fetch 请求
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
        try {
            const url = new URL(args[0], window.location.href);
            newDomains.add(url.hostname);
            debouncedUpdate();
        } catch (e) {
            console.error('解析 fetch URL 失败:', args[0]);
        }
        return originalFetch.apply(this, args);
    };

    // 监听新的 XMLHttpRequest
    const originalXHROpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function(method, url, ...args) {
        try {
            const parsedUrl = new URL(url, window.location.href);
            newDomains.add(parsedUrl.hostname);
            debouncedUpdate();
        } catch (e) {
            console.error('解析 XHR URL 失败:', url);
        }
        return originalXHROpen.apply(this, [method, url, ...args]);
    };
}

// 修改初始化函数，移除定期更新
async function init() {
    // 检查是否启用了 cookie 检测
    const settings = await chrome.storage.sync.get(['cookieDetectionEnabled']);
    if (!settings.cookieDetectionEnabled) {
        console.log('Cookie 检测已禁用，跳过初始化');
        return;
    }

    // 检查是否拥有 cookies 权限
    const hasPermission = await chrome.permissions.contains({
        permissions: ['cookies']
    });
    if (!hasPermission) {
        console.log('缺少 cookies 权限，跳过初始化');
        return;
    }

    const overlay = createSecurityOverlay();
    
    // 延迟显示浮层
    setTimeout(() => {
        overlay.classList.add('show');
    }, 1000);
    
    let retryCount = 0;
    const maxRetries = 3;
    
    const updateWithRetry = async () => {
        try {
            const cookieData = await getAllCookies();
            updateOverlayContent(overlay, cookieData);
            retryCount = 0;
        } catch (error) {
            console.error('更新 Cookie 信息失败:', error);
            retryCount++;
            
            if (retryCount < maxRetries) {
                setTimeout(updateWithRetry, 2000);
            } else {
                updateOverlayContent(overlay, {
                    currentDomain: window.location.hostname,
                    currentMainDomain: getMainDomain(window.location.hostname),
                    cookies: [],
                    error: '无法获取 Cookie 信息，请刷新页面重试'
                });
            }
        }
    };
    
    // 首次更新
    await updateWithRetry();
    
    // 设置网络监控
    setupNetworkMonitoring();
    
    // 移除定期更新
    // setInterval(async () => {
    //     await updateWithRetry();
    // }, 5000);
}

// 监听设置变更
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'sync' && changes.cookieDetectionEnabled) {
        const isEnabled = changes.cookieDetectionEnabled.newValue;
        const overlay = document.querySelector('.security-overlay');
        
        if (isEnabled && !overlay) {
            // 如果启用了 cookie 检测且没有弹层，则初始化
            init();
        } else if (!isEnabled && overlay) {
            // 如果禁用了 cookie 检测且有弹层，则移除弹层
            overlay.remove();
        }
    }
});

// 初始化时检查设置
chrome.storage.sync.get(['cookieDetectionEnabled'], (settings) => {
    if (settings.cookieDetectionEnabled) {
        init();
    }
});

// 修改全屏切换处理函数
function handleFullscreenToggle(overlay, fullscreenBtn) {
    return async () => {
        const isFullscreen = !overlay.classList.contains('fullscreen');
        
        // 添加过渡类
        overlay.classList.add('transitioning');
        
        // 如果要进入全屏
        if (isFullscreen) {
            overlay.classList.add('fullscreen');
            fullscreenBtn.textContent = '退出全屏';
            
            // 等待 DOM 更新
            await new Promise(resolve => requestAnimationFrame(resolve));
            
            // 触发重排以确保动画正确执行
            overlay.offsetHeight;
            
            // 更新内容布局
            const cookieList = overlay.querySelector('.cookie-list');
            cookieList.style.opacity = '0';
            await new Promise(resolve => setTimeout(resolve, 150));
            updateOverlayContent(overlay, await getAllCookies());
            cookieList.style.opacity = '1';
        } else {
            // 如果要退出全屏
            const cookieList = overlay.querySelector('.cookie-list');
            cookieList.style.opacity = '0';
            await new Promise(resolve => setTimeout(resolve, 150));
            
            overlay.classList.remove('fullscreen');
            fullscreenBtn.textContent = '全屏';
            
            // 更新内容布局
            updateOverlayContent(overlay, await getAllCookies());
            cookieList.style.opacity = '1';
        }
        
        // 移除过渡类
        setTimeout(() => {
            overlay.classList.remove('transitioning');
        }, 300);
    };
}

// 添加 updateOverlayContent 函数
function updateOverlayContent(overlay, cookieData) {
    const cookieList = overlay.querySelector('.cookie-list');
    cookieList.innerHTML = '';
    
    // 如果有错误，显示错误信息
    if (cookieData.error) {
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = 'grid-column: 1/-1; padding: 16px; text-align: center; color: #E74C3C;';

        const errorText = document.createTextNode('获取 Cookie 信息失败: ');
        errorDiv.appendChild(errorText);

        const errorMsg = document.createElement('span');
        errorMsg.textContent = cookieData.error;
        errorDiv.appendChild(errorMsg);

        errorDiv.appendChild(document.createElement('br'));

        const reloadBtn = document.createElement('button');
        reloadBtn.textContent = '刷新页面';
        reloadBtn.style.cssText = 'margin-top: 8px; padding: 4px 12px; border: 1px solid #E74C3C; border-radius: 4px; background: transparent; color: #E74C3C; cursor: pointer;';
        reloadBtn.addEventListener('click', () => location.reload());
        errorDiv.appendChild(reloadBtn);

        cookieList.appendChild(errorDiv);
        return;
    }

    if (overlay.classList.contains('fullscreen')) {
        // 全屏模式：按一级域名分组显示
        const domainGroups = new Map();
        
        // 对 cookies 按一级域名分组
        cookieData.cookies.forEach(cookie => {
            const cookieDomain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
            const mainDomain = getMainDomain(cookieDomain);
            
            if (!domainGroups.has(mainDomain)) {
                domainGroups.set(mainDomain, {
                    isSameOrigin: cookie.isSameOrigin,
                    cookies: []
                });
            }
            domainGroups.get(mainDomain).cookies.push(cookie);
        });

        // 创建分组视图
        domainGroups.forEach((group, mainDomain) => {
            const groupContainer = document.createElement('div');
            groupContainer.className = 'cookie-group';
            
            const groupHeader = document.createElement('div');
            groupHeader.className = `cookie-group-header ${group.isSameOrigin ? 'same-origin' : 'different-origin'}`;
            groupHeader.innerHTML = `
                <h3>${mainDomain}</h3>
                <span class="cookie-count">${group.cookies.length} cookies</span>
            `;
            
            const groupContent = document.createElement('div');
            groupContent.className = 'cookie-group-content';
            
            group.cookies.forEach(cookie => {
                const cookieItem = createCookieItem(cookie, cookieData.currentMainDomain);
                groupContent.appendChild(cookieItem);
            });
            
            groupContainer.appendChild(groupHeader);
            groupContainer.appendChild(groupContent);
            cookieList.appendChild(groupContainer);
        });
    } else {
        // 非全屏模式：平铺显示
        cookieData.cookies.forEach(cookie => {
            const cookieItem = createCookieItem(cookie, cookieData.currentMainDomain);
            cookieList.appendChild(cookieItem);
        });
    }
} 