(() => {
    if (globalThis.translateAiLoaded) return;
    globalThis.translateAiLoaded = true;
    const MAX_TEXT = 2000;
    const MAX_OCR_SOURCE_LENGTH = 8 * 1024 * 1024;
    const MAX_FETCHED_IMAGE_BYTES = MAX_OCR_SOURCE_LENGTH * 3 / 4 - 32;
    const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
    const NOT_HOVERABLE = `${EDITABLE}, script, style, noscript, audio, iframe, pre`;
    const TOP_LAYER = 'dialog:modal, :popover-open';
    const LAYOUT_CONTAINERS = 'html, body, main, article, section, nav';
    const MODIFIER_FLAG = { alt: 'altKey', ctrl: 'ctrlKey', shift: 'shiftKey' };
    const MODIFIER_KEY = { alt: 'Alt', ctrl: 'Control', shift: 'Shift' };
    const HEX = /^#[0-9a-f]{6}$/i;

    const DEFAULTS = {
        selectionEnabled: true,
        hoverEnabled: true,
        hoverModifier: 'none',
        hoverDelay: 2000,
        hoverOcrEnabled: false,
        translationCooldown: 2000,
        overlayTheme: 'auto',
        overlayBg: '#ffffff',
        overlayText: '#14171c',
        overlayOpacity: 1
    };
    const settings = { ...DEFAULTS };
    let strings = { copy: 'Copy', copied: 'Copied', close: 'Close', translating: 'Translating',
        recognizing: 'Reading image text', openSettings: 'Open settings',
        ocrUnsupported: 'Image OCR requires macOS 13 or later.',
        ocrUnavailable: 'Install the macOS OCR helper and check its status in Settings.',
        ocrFailed: 'The macOS OCR helper could not read this image.' };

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
        .source {
            padding: 8px 12px;
            max-height: min(120px, 22vh);
            overflow: auto;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            font-size: 12px;
            color: var(--muted);
            border-bottom: 1px solid var(--line);
        }
        .bar {
            display: flex;
            align-items: center;
            gap: 2px;
            padding: 4px 6px 4px 12px;
            border-top: 1px solid var(--line);
            font-size: 12px;
            color: var(--muted);
        }
        .bar[hidden], .source[hidden], button[hidden] { display: none; }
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
    let host, card, sourceEl, bodyEl, barEl, dirEl, copyBtn, settingsBtn;
    let sequence = 0;
    let visible = null;
    let anchorRect = null;
    let hoverEl = null;
    let hoverTimer = 0;
    let hideTimer = 0;
    let loadingTimer = 0;
    let lastHoverRequest = 0;
    let pointer = { x: 0, y: 0 };
    let modifierHeld = false;
    let holdingImage = false;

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
        host.setAttribute('popover', 'manual');
        host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; z-index: 2147483647;';
        const root = host.attachShadow({ mode: 'closed' });
        const style = el('style');
        style.textContent = STYLE;

        card = el('div', 'card');
        card.setAttribute('role', 'status');
        sourceEl = el('div', 'source');
        sourceEl.hidden = true;
        bodyEl = el('div', 'body');
        barEl = el('div', 'bar');
        dirEl = el('span', 'dir');
        settingsBtn = el('button', 'link');
        copyBtn = el('button');
        const closeBtn = el('button', 'close', '\u00d7');
        barEl.append(dirEl, settingsBtn, copyBtn, closeBtn);
        card.append(sourceEl, bodyEl, barEl);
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

        applyStrings();
        applyAppearance();
        send({ type: 'ui:strings' }).then((result) => {
            if (!result?.copy) return;
            strings = result;
            applyStrings();
        });
    }

    function mount(origin) {
        let parent = document.documentElement;
        for (let node = origin; node; node = composedParent(node)) {
            if (!node.matches(TOP_LAYER)) continue;
            parent = node;
            break;
        }
        if (host.parentNode !== parent) parent.append(host);
        try {
            if (host.matches(':popover-open')) host.hidePopover();
            host.showPopover();
        } catch {}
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

    function showSource(text) {
        sourceEl.textContent = text;
        sourceEl.hidden = !text;
        sourceEl.scrollTop = 0;
    }

    function renderLoading(label, source = '') {
        const dots = el('span', 'dots');
        dots.setAttribute('aria-label', label);
        dots.append(el('i'), el('i'), el('i'));
        showSource(source);
        bodyEl.className = 'body';
        bodyEl.replaceChildren(dots);
        barEl.hidden = true;
        reveal();
    }

    function renderResult(result, source = '') {
        showSource(source);
        bodyEl.className = 'body';
        bodyEl.textContent = result.translation;
        bodyEl.scrollTop = 0;
        dirEl.textContent = result.fromLabel ? `${result.fromLabel} \u2192 ${result.toLabel}` : result.toLabel;
        copyBtn.hidden = false;
        settingsBtn.hidden = true;
        barEl.hidden = false;
        reveal();
    }

    function renderError(result, source = '') {
        showSource(source);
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
        holdingImage = false;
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

    async function run(text, rect, trigger, origin, force = false, image = null) {
        if (!host) build();
        mount(origin);
        const id = ++sequence;
        clearTimeout(hideTimer);
        clearTimeout(loadingTimer);
        anchorRect = rect;
        visible = { text, trigger };
        holdingImage = Boolean(image);
        loadingTimer = setTimeout(() => {
            if (id === sequence) renderLoading(image ? strings.recognizing : strings.translating);
        }, 200);

        let ocrText = '';
        if (image) {
            const source = await image();
            if (id !== sequence) return;
            const recognized = source && await send({ type: 'ocr:recognize', source });
            if (id !== sequence) return;
            holdingImage = false;
            if (usable(recognized?.text)) text = ocrText = recognized.text;
            if (!usable(text)) {
                const error = recognized?.code === 'unsupported' ? strings.ocrUnsupported
                    : recognized?.code === 'unavailable' ? strings.ocrUnavailable
                    : recognized?.code === 'failed' ? strings.ocrFailed : null;
                if (error) {
                    clearTimeout(loadingTimer);
                    renderError({ error });
                } else hide();
                return;
            }
            visible.text = text;
            if (ocrText) {
                clearTimeout(loadingTimer);
                renderLoading(strings.translating, ocrText);
            }
        }

        const result = await send({
            type: 'translate',
            text,
            trigger,
            force,
            ocr: Boolean(ocrText),
            url: location.origin + location.pathname
        });
        if (id !== sequence) return;
        clearTimeout(loadingTimer);
        if (!result) hide();
        else if (result.skipped) {
            if (ocrText) renderResult({ translation: ocrText, toLabel: result.fromLabel || '' });
            else hide();
        } else if (result.ok) renderResult(result, ocrText);
        else renderError(result, ocrText);
    }

    function usable(text) {
        if (!text || text.length > MAX_TEXT) return false;
        return text.length > 1 || /[^\x00-\x7f]/.test(text);
    }

    function composedParent(node) {
        return node.assignedSlot || node.parentElement || node.getRootNode().host;
    }

    function blocked(node) {
        for (let item = node; item; item = composedParent(item)) {
            if (item === host || item.isContentEditable || item.matches(NOT_HOVERABLE)) return true;
        }
        return false;
    }

    function hitTarget(target) {
        let root = target.shadowRoot || chrome.dom?.openOrClosedShadowRoot(target);
        while (root) {
            const hit = root.elementFromPoint(pointer.x, pointer.y);
            if (!hit || hit === target || hit.getRootNode() !== root) break;
            target = hit;
            root = target.shadowRoot || chrome.dom?.openOrClosedShadowRoot(target);
        }
        return target;
    }

    function caretElement(target) {
        const shadowRoots = [];
        for (let node = target; node; node = composedParent(node)) {
            const root = node.getRootNode();
            if (root instanceof ShadowRoot && !shadowRoots.includes(root)) shadowRoots.push(root);
        }
        const node = document.caretPositionFromPoint?.(pointer.x, pointer.y, { shadowRoots })?.offsetNode
            || document.caretRangeFromPoint?.(pointer.x, pointer.y)?.startContainer;
        if (node?.nodeType !== Node.TEXT_NODE) return null;
        for (let item = node.parentElement; item; item = composedParent(item)) {
            if (item === target) return node.parentElement;
        }
        return null;
    }

    function svgText(node) {
        if (node.closest('title, desc, metadata, defs, symbol')) return '';
        if (!node.closest('text')) return Array.from(node.querySelectorAll('text'), svgText).join('\n');
        return Array.from(node.childNodes, (child) => {
            if (child.nodeType === Node.TEXT_NODE) return child.nodeValue;
            return child instanceof SVGElement ? svgText(child) : '';
        }).join('');
    }

    function unblockedText(node) {
        if (node instanceof SVGElement) return svgText(node);
        if (!node.querySelector(NOT_HOVERABLE)) {
            return node.innerText ?? '';
        }
        return Array.from(node.childNodes, (child) => {
            if (child.nodeType === Node.TEXT_NODE) return child.nodeValue;
            if (!(child instanceof Element) || child.matches(NOT_HOVERABLE)) return '';
            const { display } = getComputedStyle(child);
            if (display === 'none') return '';
            if (child.matches('br')) return '\n';
            const text = unblockedText(child);
            return display.startsWith('inline') || display === 'contents' ? text : `\n${text}\n`;
        }).join('');
    }

    function directText(node) {
        return Array.from(node.childNodes).filter((child) => child.nodeType === Node.TEXT_NODE)
            .map((child) => child.nodeValue).join(' ').trim();
    }

    function renderedText(target, localOnly) {
        const caret = caretElement(target);
        for (let node = caret && !blocked(caret) ? caret : target, depth = 0;
            node && depth < 4; node = composedParent(node), depth++) {
            const layout = node.matches(LAYOUT_CONTAINERS);
            if (layout && node !== target) break;
            const text = layout ? directText(node) : unblockedText(node).trim();
            if (usable(text)) return text;
            if (!layout && text.length > MAX_TEXT) {
                const direct = directText(node);
                if (usable(direct)) return direct;
            }
            if (node === target) {
                const generated = ['::before', '::after'].map((pseudo) => {
                    const content = getComputedStyle(node, pseudo).content;
                    return /^"[^"]*"$/.test(content) ? content.slice(1, -1) : '';
                }).join(' ').trim();
                if (usable(generated)) return generated;
            }
            if (layout || text || node instanceof SVGSVGElement
                || node === target && (localOnly || target.childElementCount)) break;
        }
        return '';
    }

    function labelText(target) {
        const label = ['aria-label', 'title', 'alt'].map((name) => target.getAttribute(name)?.trim()).find(usable);
        if (label) return label;
        for (let node = target; node instanceof SVGElement; node = node.parentElement) {
            const title = node.querySelector(':scope > title')?.textContent.trim();
            if (usable(title)) return title;
            if (node instanceof SVGSVGElement) break;
        }
        return '';
    }

    function rasterSource(element, width, height) {
        if (!width || !height) return null;
        const scale = Math.min(1, 2000 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        try {
            canvas.getContext('2d').drawImage(element, 0, 0, canvas.width, canvas.height);
            const source = canvas.toDataURL('image/png');
            return source.startsWith('data:image/') && source.length <= MAX_OCR_SOURCE_LENGTH ? source : null;
        } catch {
            return null;
        }
    }

    async function rasterizeSvg(source) {
        const url = typeof source === 'string' ? source : URL.createObjectURL(source);
        try {
            const image = new Image();
            image.src = url;
            await image.decode();
            return rasterSource(image, image.naturalWidth, image.naturalHeight);
        } catch {
            return null;
        } finally {
            if (typeof source !== 'string') URL.revokeObjectURL(url);
        }
    }

    async function fetchImageSource(source) {
        try {
            const url = new URL(source);
            if (url.protocol === 'data:') {
                if (source.length > MAX_OCR_SOURCE_LENGTH) return null;
                return /^data:image\/svg\+xml[;,]/i.test(source) ? rasterizeSvg(source)
                    : /^data:image\//i.test(source) ? source : null;
            }
            if (url.protocol !== 'blob:') {
                const host = url.hostname.replace(/\.$/, '');
                if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
                    || host.includes(':') || !host.includes('.') || /\.(?:localhost|local|internal)$/.test(host)
                    || /^(?:0|10|127|169\.254|172\.(?:1[6-9]|2\d|3[01])|192\.168|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(host)) {
                    return null;
                }
            }
            const response = await fetch(url, {
                mode: 'cors',
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                redirect: 'error',
                signal: AbortSignal.timeout(5000)
            });
            const type = response.headers.get('content-type') || '';
            if (!response.ok || !/^image\//i.test(type) || !response.body
                || Number(response.headers.get('content-length')) > MAX_FETCHED_IMAGE_BYTES) return null;
            const reader = response.body.getReader();
            const chunks = [];
            let size = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    size += value.byteLength;
                    if (size > MAX_FETCHED_IMAGE_BYTES) return null;
                    chunks.push(value);
                }
            } finally {
                await reader.cancel();
            }
            const blob = new Blob(chunks, { type });
            if (/^image\/svg\+xml(?:;|$)/i.test(type)) return rasterizeSvg(blob);
            return await new Promise((resolve, reject) => {
                const file = new FileReader();
                file.onload = () => resolve(file.result);
                file.onerror = () => reject(file.error);
                file.readAsDataURL(blob);
            });
        } catch {
            return null;
        }
    }

    function validImageSize({ width, height }) {
        return width >= 24 && height >= 16;
    }

    function imageSource(target, text, background) {
        const media = target.closest('img, canvas, svg, video');
        if (!media) return background && !text ? () => fetchImageSource(background) : null;
        const box = media.getBoundingClientRect();
        if (!validImageSize(box)) return null;
        if (media instanceof HTMLImageElement && media.complete && media.naturalWidth) {
            return () => rasterSource(media, media.naturalWidth, media.naturalHeight) || fetchImageSource(media.currentSrc);
        }
        if (media instanceof HTMLCanvasElement) {
            return () => rasterSource(media, media.width, media.height);
        }
        if (media instanceof HTMLVideoElement) {
            return media.poster && media.paused && media.currentTime === 0 && !media.played.length
                ? () => fetchImageSource(media.poster) : null;
        }
        if (media instanceof SVGSVGElement && !text) {
            return () => {
                const svg = media.cloneNode(true);
                svg.setAttribute('width', Math.min(2000, box.width));
                svg.setAttribute('height', Math.min(2000, box.height));
                return rasterizeSvg(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
            };
        }
        return null;
    }

    function triggerHover() {
        if (!settings.hoverEnabled || !hoverEl?.isConnected || (visible && visible.trigger !== 'hover')) return;
        const manual = settings.hoverModifier in MODIFIER_FLAG;
        if (manual && !modifierHeld) return;
        const now = Date.now();
        if (!manual && now - lastHoverRequest < settings.translationCooldown) return;
        const target = hitTarget(hoverEl);
        if (blocked(target)) return;
        let background = settings.hoverOcrEnabled
            ? getComputedStyle(target).backgroundImage.match(/^url\("([^"]+)"\)$/)?.[1] : null;
        if (background && !validImageSize(target.getBoundingClientRect())) background = null;
        const domText = target.matches('img, canvas, video') ? '' : renderedText(target, Boolean(background));
        const image = settings.hoverOcrEnabled ? imageSource(target, domText, background) : null;
        let text = domText || labelText(target);
        if (!text && !image && target instanceof SVGElement) {
            const button = target.closest('button, [role="button"]');
            if (button) text = unblockedText(button).trim();
        }
        if (!image && !usable(text)) return;
        if (!image && visible?.text === text) {
            clearTimeout(hideTimer);
            return;
        }
        lastHoverRequest = now;
        const box = target.getBoundingClientRect();
        const rect = box.height <= 160
            ? box
            : { left: pointer.x, top: pointer.y - 12, bottom: pointer.y + 16, width: 0, height: 28 };
        run(text, rect, 'hover', target, false, image);
    }

    function onMouseMove(event) {
        if (!event.isTrusted) return;
        pointer = { x: event.clientX, y: event.clientY };
        const flag = MODIFIER_FLAG[settings.hoverModifier];
        modifierHeld = Boolean(event[flag]);
        if (!settings.hoverEnabled) return;
        const hit = event.composedPath()[0];
        const target = hit instanceof Element && hit !== host ? hitTarget(hit) : null;
        if (target === hoverEl) return;
        clearTimeout(hoverTimer);
        hoverEl = target;
        if (holdingImage) hide();
        else if (visible?.trigger === 'hover' && hit !== host) scheduleHide();
        if (!target) return;
        if (!flag) hoverTimer = setTimeout(triggerHover, settings.hoverDelay);
        else if (modifierHeld) hoverTimer = setTimeout(triggerHover, 120);
    }

    function onMouseOut(event) {
        if (event.relatedTarget) return;
        clearTimeout(hoverTimer);
        hoverEl = null;
        if (holdingImage) hide();
        else if (visible?.trigger === 'hover') scheduleHide();
    }

    function onKeyDown(event) {
        if (!event.isTrusted) return;
        if (event.key === 'Escape') {
            clearTimeout(hoverTimer);
            if (visible) hide();
            return;
        }
        if (!settings.hoverEnabled || !hoverEl || event.repeat) return;
        if (event.key === MODIFIER_KEY[settings.hoverModifier]) {
            modifierHeld = true;
            clearTimeout(hoverTimer);
            hoverTimer = setTimeout(triggerHover, 120);
        }
    }

    function onKeyUp(event) {
        if (event.key !== MODIFIER_KEY[settings.hoverModifier]) return;
        modifierHeld = false;
        clearTimeout(hoverTimer);
    }

    function editable(node) {
        for (let item = node; item; item = composedParent(item)) {
            if (item.isContentEditable || item.matches(EDITABLE)) return true;
        }
        return false;
    }

    function focused() {
        let active = document.activeElement;
        for (let root; active && (root = active.shadowRoot || chrome.dom?.openOrClosedShadowRoot(active));) {
            if (!root.activeElement) break;
            active = root.activeElement;
        }
        return active;
    }

    function translateSelection(hit, x, y) {
        const selection = getSelection();
        if (!selection?.rangeCount) return;
        const text = selection.toString().trim();
        if (!usable(text) || visible?.text === text) return;
        const anchor = selection.anchorNode;
        let origin = anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement;
        let rect = selection.getRangeAt(0).getBoundingClientRect();
        if (selection.isCollapsed) {
            if (editable(focused())) return;
            if (hit instanceof Element) origin = hit;
            rect = { left: x, top: y - 12, bottom: y + 16, width: 0, height: 28 };
        }
        if (editable(origin)) return;
        clearTimeout(hoverTimer);
        run(text, rect, 'selection', origin);
    }

    function onMouseUp(event) {
        if (!settings.selectionEnabled || event.button !== 0 || event.target === host) return;
        const hit = event.composedPath()[0];
        const { clientX, clientY } = event;
        setTimeout(() => translateSelection(hit, clientX, clientY), 10);
    }

    function onMouseDown(event) {
        if (visible && event.target !== host) hide();
    }

    function onScroll(event) {
        clearTimeout(hoverTimer);
        hoverEl = null;
        if (visible && event.target !== host) hide();
    }

    function onMessage(message, sender, sendResponse) {
        if (message?.type === 'notice' && typeof message.text === 'string') {
            if (!host) build();
            mount();
            sequence++;
            clearTimeout(hideTimer);
            clearTimeout(loadingTimer);
            anchorRect = { left: window.innerWidth / 2, top: 72, bottom: 72, width: 0, height: 0 };
            visible = { text: message.text, trigger: 'hover' };
            showSource('');
            bodyEl.className = 'body';
            bodyEl.textContent = message.text;
            barEl.hidden = true;
            reveal();
            hideTimer = setTimeout(hide, 2400);
            return;
        }
        if (message?.type !== 'translate-selection') return;
        const selection = getSelection();
        const text = (message.text || selection?.toString() || '').trim().slice(0, MAX_TEXT);
        if (text) {
            let rect = selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null;
            if (!rect || (!rect.width && !rect.height)) {
                rect = { left: window.innerWidth / 2, top: 72, bottom: 72, width: 0, height: 0 };
            }
            run(text, rect, 'menu', selection?.anchorNode?.parentElement, true);
        }
        sendResponse({ ok: true });
    }

    function onStorageChanged(changes, area) {
        if (area !== 'sync') return;
        for (const key of Object.keys(DEFAULTS)) {
            if (key in changes) settings[key] = changes[key].newValue ?? DEFAULTS[key];
        }
        if ((!settings.hoverEnabled || !settings.hoverOcrEnabled) && holdingImage) hide();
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
    const capture = { signal: listeners.signal, capture: true };
    const passive = { signal: listeners.signal, passive: true, capture: true };
    function listen() {
        document.addEventListener('mouseover', onMouseMove, passive);
        document.addEventListener('mouseout', onMouseOut, passive);
        document.addEventListener('mouseup', onMouseUp, capture);
        document.addEventListener('mousedown', onMouseDown, capture);
        document.addEventListener('keydown', onKeyDown, options);
        document.addEventListener('keyup', onKeyUp, options);
        document.addEventListener('mousemove', onMouseMove, passive);
        window.addEventListener('scroll', onScroll, passive);
        window.addEventListener('resize', onScroll, options);
    }
    listen();
    const rewritten = new MutationObserver(listen);
    rewritten.observe(document, { childList: true });
    listeners.signal.addEventListener('abort', () => rewritten.disconnect());

    chrome.runtime.onMessage.addListener(onMessage);
    chrome.storage.onChanged.addListener(onStorageChanged);
    chrome.storage.sync.get(Object.keys(DEFAULTS)).then((stored) => {
        for (const [key, value] of Object.entries(stored)) {
            if (value !== undefined) settings[key] = value;
        }
    }).catch(() => {});
})();
