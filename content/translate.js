(() => {
    const MAX_TEXT = 2000;
    const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
    const NOT_HOVERABLE = `${EDITABLE}, script, style, noscript, canvas, video, audio, iframe, pre`;
    const MODIFIER_FLAG = { alt: 'altKey', ctrl: 'ctrlKey', shift: 'shiftKey' };
    const MODIFIER_KEY = { alt: 'Alt', ctrl: 'Control', shift: 'Shift' };
    const HEX = /^#[0-9a-f]{6}$/i;

    const DEFAULTS = {
        selectionEnabled: true,
        hoverEnabled: true,
        hoverModifier: 'none',
        hoverDelay: 2000,
        translationCooldown: 2000,
        overlayTheme: 'auto',
        overlayBg: '#ffffff',
        overlayText: '#14171c',
        overlayOpacity: 1
    };
    const settings = { ...DEFAULTS };
    let strings = { copy: 'Copy', copied: 'Copied', close: 'Close', translating: 'Translating', openSettings: 'Open settings' };

    const STYLE = `
        .card {
            color-scheme: light dark;
            --bg: light-dark(#ffffff, #1b1f25);
            --fg: light-dark(#14171c, #e9ebee);
            --accent: light-dark(#002fa7, #9db2ff);
            --danger: light-dark(#b42318, #ff8f80);
            --line: color-mix(in srgb, var(--fg) 13%, transparent);
            --muted: color-mix(in srgb, var(--fg) 64%, transparent);
            position: fixed;
            top: 0;
            left: 0;
            box-sizing: border-box;
            width: max-content;
            min-width: 96px;
            max-width: min(420px, calc(100vw - 16px));
            font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans",
                "Noto Sans CJK SC", "Microsoft YaHei", "Malgun Gothic", sans-serif;
            text-align: start;
            color: var(--fg);
            background: var(--bg);
            border: 1px solid var(--line);
            border-radius: 10px;
            box-shadow: 0 10px 32px rgba(0, 0, 0, 0.18), 0 1px 3px rgba(0, 0, 0, 0.1);
            opacity: 0;
            visibility: hidden;
            transform: translateY(4px);
            transition: opacity 0.14s ease, transform 0.14s ease, visibility 0s 0.14s;
        }
        .card[data-theme="light"] { color-scheme: light; }
        .card[data-theme="dark"] { color-scheme: dark; }
        .card[data-theme="custom"] { backdrop-filter: blur(10px); }
        .card.show { opacity: 1; visibility: visible; transform: none; transition-delay: 0s; }
        .body {
            padding: 10px 12px;
            max-height: min(320px, 50vh);
            overflow: auto;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }
        .body.error { color: var(--danger); }
        .bar {
            display: flex;
            align-items: center;
            gap: 2px;
            padding: 4px 6px 4px 12px;
            border-top: 1px solid var(--line);
            font-size: 12px;
            color: var(--muted);
        }
        .bar[hidden], button[hidden] { display: none; }
        .dir { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        button {
            all: unset;
            box-sizing: border-box;
            height: 24px;
            padding: 0 8px;
            border-radius: 5px;
            color: var(--muted);
            white-space: nowrap;
            cursor: pointer;
        }
        button:hover { background: color-mix(in srgb, var(--fg) 9%, transparent); color: var(--fg); }
        button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
        .link { color: var(--accent); }
        .close { width: 24px; padding: 0; text-align: center; font-size: 16px; line-height: 22px; }
        .dots { display: inline-flex; gap: 4px; padding: 7px 0; }
        .dots i {
            width: 5px;
            height: 5px;
            border-radius: 50%;
            background: var(--muted);
            animation: pulse 1s infinite ease-in-out;
        }
        .dots i:nth-child(2) { animation-delay: 0.15s; }
        .dots i:nth-child(3) { animation-delay: 0.3s; }
        @keyframes pulse {
            0%, 80%, 100% { opacity: 0.25; transform: scale(0.8); }
            40% { opacity: 1; transform: scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
            .card { transition: none; }
            .dots i { animation: none; }
        }
    `;

    const listeners = new AbortController();
    let host, card, bodyEl, barEl, dirEl, copyBtn, settingsBtn;
    let sequence = 0;
    let visible = null;
    let anchorRect = null;
    let hoverEl = null;
    let hoverTimer = 0;
    let hideTimer = 0;
    let loadingTimer = 0;
    let lastHoverRequest = 0;
    let pointer = { x: 0, y: 0 };

    function teardown() {
        listeners.abort();
        clearTimeout(hoverTimer);
        clearTimeout(hideTimer);
        clearTimeout(loadingTimer);
        host?.remove();
    }

    async function send(message) {
        try {
            return await chrome.runtime.sendMessage(message);
        } catch {
            if (!chrome.runtime?.id) teardown();
            return null;
        }
    }

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function applyStrings() {
        if (!card) return;
        copyBtn.textContent = strings.copy;
        settingsBtn.textContent = strings.openSettings;
        card.querySelector('.close').setAttribute('aria-label', strings.close);
    }

    function applyAppearance() {
        if (!card) return;
        const custom = settings.overlayTheme === 'custom' && HEX.test(settings.overlayBg) && HEX.test(settings.overlayText);
        card.dataset.theme = custom || settings.overlayTheme !== 'custom' ? settings.overlayTheme : 'auto';
        if (custom) {
            const alpha = Math.round(Math.min(1, Math.max(0.3, Number(settings.overlayOpacity) || 1)) * 100);
            card.style.setProperty('--bg', `color-mix(in srgb, ${settings.overlayBg} ${alpha}%, transparent)`);
            card.style.setProperty('--fg', settings.overlayText);
        } else {
            card.style.removeProperty('--bg');
            card.style.removeProperty('--fg');
        }
    }

    function build() {
        host = el('div');
        host.setAttribute('data-translate-ai', '');
        host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647;';
        const root = host.attachShadow({ mode: 'closed' });
        const style = el('style');
        style.textContent = STYLE;

        card = el('div', 'card');
        card.setAttribute('role', 'status');
        bodyEl = el('div', 'body');
        barEl = el('div', 'bar');
        dirEl = el('span', 'dir');
        settingsBtn = el('button', 'link');
        copyBtn = el('button');
        const closeBtn = el('button', 'close', '\u00d7');
        barEl.append(dirEl, settingsBtn, copyBtn, closeBtn);
        card.append(bodyEl, barEl);
        root.append(style, card);

        barEl.addEventListener('mousedown', (e) => e.preventDefault());
        closeBtn.addEventListener('click', hide);
        copyBtn.addEventListener('click', copy);
        settingsBtn.addEventListener('click', () => {
            send({ type: 'open:options' });
            hide();
        });
        card.addEventListener('mouseenter', () => clearTimeout(hideTimer));
        card.addEventListener('mouseleave', () => {
            if (visible?.trigger === 'hover') scheduleHide();
        });

        document.documentElement.append(host);
        applyStrings();
        applyAppearance();
        send({ type: 'ui:strings' }).then((result) => {
            if (!result?.copy) return;
            strings = result;
            applyStrings();
        });
    }

    function place() {
        if (!anchorRect) return;
        const width = card.offsetWidth;
        const height = card.offsetHeight;
        const viewWidth = document.documentElement.clientWidth || window.innerWidth;
        const viewHeight = window.innerHeight;
        const gap = 8;
        const edge = 8;

        let left = anchorRect.left + anchorRect.width / 2 - width / 2;
        left = Math.max(edge, Math.min(left, viewWidth - width - edge));

        const below = viewHeight - anchorRect.bottom - gap - edge;
        const above = anchorRect.top - gap - edge;
        let top = height <= below || below >= above ? anchorRect.bottom + gap : anchorRect.top - gap - height;
        top = Math.max(edge, Math.min(top, viewHeight - height - edge));

        card.style.left = `${Math.round(left)}px`;
        card.style.top = `${Math.round(top)}px`;
    }

    function reveal() {
        place();
        card.classList.add('show');
    }

    function renderLoading() {
        const dots = el('span', 'dots');
        dots.setAttribute('aria-label', strings.translating);
        dots.append(el('i'), el('i'), el('i'));
        bodyEl.className = 'body';
        bodyEl.replaceChildren(dots);
        barEl.hidden = true;
        reveal();
    }

    function renderResult(result) {
        bodyEl.className = 'body';
        bodyEl.textContent = result.translation;
        bodyEl.scrollTop = 0;
        dirEl.textContent = result.fromLabel ? `${result.fromLabel} \u2192 ${result.toLabel}` : result.toLabel;
        copyBtn.hidden = false;
        settingsBtn.hidden = true;
        barEl.hidden = false;
        reveal();
    }

    function renderError(result) {
        bodyEl.className = 'body error';
        bodyEl.textContent = result.error || 'Error';
        dirEl.textContent = '';
        copyBtn.hidden = true;
        settingsBtn.hidden = false;
        barEl.hidden = false;
        reveal();
    }

    function hide() {
        clearTimeout(hideTimer);
        clearTimeout(loadingTimer);
        sequence++;
        visible = null;
        card?.classList.remove('show');
    }

    function scheduleHide() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hide, 400);
    }

    async function copy() {
        const text = bodyEl.textContent;
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const area = el('textarea');
            area.value = text;
            area.style.cssText = 'position: fixed; top: -1000px; opacity: 0;';
            document.documentElement.append(area);
            area.select();
            document.execCommand('copy');
            area.remove();
        }
        copyBtn.textContent = strings.copied;
        setTimeout(() => {
            copyBtn.textContent = strings.copy;
        }, 1200);
    }

    async function run(text, rect, trigger, force = false) {
        if (!host) build();
        const id = ++sequence;
        clearTimeout(hideTimer);
        clearTimeout(loadingTimer);
        anchorRect = rect;
        visible = { text, trigger };
        loadingTimer = setTimeout(() => {
            if (id === sequence) renderLoading();
        }, 200);

        const result = await send({
            type: 'translate',
            text,
            trigger,
            force,
            url: location.origin + location.pathname
        });
        clearTimeout(loadingTimer);
        if (id !== sequence) return;
        if (!result || result.skipped) hide();
        else if (result.ok) renderResult(result);
        else renderError(result);
    }

    function usable(text) {
        if (!text || text.length > MAX_TEXT) return false;
        return text.length > 1 || /[^\x00-\x7f]/.test(text);
    }

    function isHoverable(node) {
        if (!(node instanceof Element) || node === host || node.closest(NOT_HOVERABLE)) return false;
        for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE && child.nodeValue.trim().length > 1) return true;
        }
        return false;
    }

    function triggerHover() {
        const target = hoverEl;
        if (!target?.isConnected || (visible && visible.trigger !== 'hover')) return;
        const manual = settings.hoverModifier in MODIFIER_FLAG;
        const now = Date.now();
        if (!manual && now - lastHoverRequest < settings.translationCooldown) return;
        const text = (target.innerText || target.textContent || '').trim();
        if (!usable(text) || visible?.text === text) return;
        lastHoverRequest = now;
        const box = target.getBoundingClientRect();
        const rect = box.height <= 160
            ? box
            : { left: pointer.x, top: pointer.y - 12, bottom: pointer.y + 16, width: 0, height: 28 };
        run(text, rect, 'hover');
    }

    function onMouseOver(event) {
        if (!settings.hoverEnabled) return;
        const target = isHoverable(event.target) ? event.target : null;
        if (target === hoverEl) return;
        clearTimeout(hoverTimer);
        hoverEl = target;
        if (!target) return;
        const flag = MODIFIER_FLAG[settings.hoverModifier];
        if (!flag) hoverTimer = setTimeout(triggerHover, settings.hoverDelay);
        else if (event[flag]) hoverTimer = setTimeout(triggerHover, 120);
    }

    function onMouseOut(event) {
        if (event.target !== hoverEl) return;
        clearTimeout(hoverTimer);
        hoverEl = null;
        if (visible?.trigger === 'hover') scheduleHide();
    }

    function onKeyDown(event) {
        if (event.key === 'Escape') {
            if (visible) hide();
            return;
        }
        if (!settings.hoverEnabled || !hoverEl || event.repeat) return;
        if (event.key === MODIFIER_KEY[settings.hoverModifier]) {
            clearTimeout(hoverTimer);
            hoverTimer = setTimeout(triggerHover, 120);
        }
    }

    function translateSelection() {
        const selection = getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return;
        const text = selection.toString().trim();
        if (!usable(text) || visible?.text === text) return;
        const anchor = selection.anchorNode;
        const parent = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
        if (parent?.closest(EDITABLE)) return;
        clearTimeout(hoverTimer);
        run(text, selection.getRangeAt(0).getBoundingClientRect(), 'selection');
    }

    function onMouseUp(event) {
        if (!settings.selectionEnabled || event.button !== 0 || event.target === host) return;
        setTimeout(translateSelection, 10);
    }

    function onMouseDown(event) {
        if (visible && event.target !== host) hide();
    }

    function onScroll(event) {
        if (visible && event.target !== host) hide();
    }

    function onMessage(message, sender, sendResponse) {
        if (message?.type !== 'translate-selection') return;
        const selection = getSelection();
        const text = (message.text || selection?.toString() || '').trim().slice(0, MAX_TEXT);
        if (text) {
            let rect = selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null;
            if (!rect || (!rect.width && !rect.height)) {
                rect = { left: window.innerWidth / 2, top: 72, bottom: 72, width: 0, height: 0 };
            }
            run(text, rect, 'menu', true);
        }
        sendResponse({ ok: true });
    }

    function onStorageChanged(changes, area) {
        if (area !== 'sync') return;
        for (const key of Object.keys(DEFAULTS)) {
            if (key in changes) settings[key] = changes[key].newValue ?? DEFAULTS[key];
        }
        applyAppearance();
        if ('uiLanguage' in changes && host) {
            send({ type: 'ui:strings' }).then((result) => {
                if (!result?.copy) return;
                strings = result;
                applyStrings();
            });
        }
    }

    const options = { signal: listeners.signal };
    const passive = { signal: listeners.signal, passive: true, capture: true };
    document.addEventListener('mouseover', onMouseOver, options);
    document.addEventListener('mouseout', onMouseOut, options);
    document.addEventListener('mouseup', onMouseUp, options);
    document.addEventListener('mousedown', onMouseDown, options);
    document.addEventListener('keydown', onKeyDown, options);
    document.addEventListener('mousemove', (event) => {
        pointer = { x: event.clientX, y: event.clientY };
    }, passive);
    window.addEventListener('scroll', onScroll, passive);
    window.addEventListener('resize', () => visible && hide(), options);

    chrome.runtime.onMessage.addListener(onMessage);
    chrome.storage.onChanged.addListener(onStorageChanged);
    chrome.storage.sync.get(Object.keys(DEFAULTS)).then((stored) => {
        for (const [key, value] of Object.entries(stored)) {
            if (value !== undefined) settings[key] = value;
        }
    }).catch(() => {});
})();
