import { getSettings, migrateSettings, llmConfig, isConfigured, onSettingsChanged } from './shared/settings.js';
import { initI18n, t, uiLocale } from './shared/i18n.js';
import { translate, analyzePage } from './shared/llm.js';
import { describeError } from './shared/errors.js';
import { detectLanguage, sameLanguage, languageLabel, promptName } from './shared/languages.js';
import { addHistory, findCached } from './shared/history.js';
import { addBookmark, updateBookmark } from './shared/bookmarks.js';
import { recognizeImage, ocrSourceLanguage } from './ocr/service.js';

const MENU_TRANSLATE = 'translate-selection';
const MENU_BOOKMARK = 'bookmark-page';
const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 300;

let i18nReady = initI18n();

chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })?.catch(() => {});

async function setupMenus() {
    await i18nReady;
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({ id: MENU_TRANSLATE, title: t('menu_translate'), contexts: ['selection'] });
    chrome.contextMenus.create({ id: MENU_BOOKMARK, title: t('menu_bookmark'), contexts: ['page', 'link'] });
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
    await migrateSettings();
    i18nReady = initI18n();
    await setupMenus();
    if (reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.runtime.onStartup.addListener(setupMenus);

onSettingsChanged((patch) => {
    if (!('uiLanguage' in patch)) return;
    i18nReady = initI18n(patch.uiLanguage);
    setupMenus();
});

async function withKeepAlive(task) {
    const timer = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
    try {
        return await task();
    } finally {
        clearInterval(timer);
    }
}

function notify(message, tab) {
    if (!chrome.notifications) {
        chrome.tabs.sendMessage(tab.id, { type: 'notice', text: message }, { frameId: 0 }).catch(() => {});
        return;
    }
    chrome.notifications.create({
        type: 'basic',
        iconUrl: chrome.runtime.getURL('assets/icon-128.png'),
        title: 'Translate-AI',
        message
    });
}

async function handleTranslate(request) {
    const text = String(request.text || '').trim();
    if (!text) return { ok: true, skipped: true };

    const settings = await getSettings();
    const to = settings.pageTargetLanguage;
    const detected = (request.ocr && ocrSourceLanguage(settings.hoverOcrLanguage)) || await detectLanguage(text);
    const locale = uiLocale();
    if (!request.force && sameLanguage(detected, to)) {
        return { ok: true, skipped: true, fromLabel: languageLabel(detected, locale) };
    }

    const result = {
        ok: true,
        from: detected,
        to,
        fromLabel: detected ? languageLabel(detected, locale) : '',
        toLabel: languageLabel(to, locale)
    };

    const cached = await findCached(text, to);
    if (cached) return { ...result, translation: cached.translation, cached: true };

    if (!isConfigured(settings)) return { ok: false, code: 'not_configured', error: t('err_not_configured') };

    const translation = await withKeepAlive(() => translate(
        llmConfig(settings),
        { text, to: promptName(to), source: detected, target: to },
        { onText: () => {} }
    ));
    if (settings.historyEnabled) {
        await addHistory({
            original: text,
            translation,
            from: detected || 'auto',
            to,
            source: request.trigger || 'selection',
            url: request.url || ''
        });
    }
    return { ...result, translation };
}

function extractPageText() {
    const root = document.querySelector('article') || document.querySelector('main') || document.body;
    const blocks = Array.from(root.querySelectorAll('h1, h2, h3, p, li'))
        .map((el) => el.textContent.trim())
        .filter(Boolean)
        .join('\n');
    return (blocks || root.innerText || '').slice(0, 2000);
}

async function captureThumbnail(windowId) {
    const shot = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 80 });
    const bitmap = await createImageBitmap(await (await fetch(shot)).blob());
    const sourceHeight = Math.min(bitmap.height, Math.round(bitmap.width * THUMB_HEIGHT / THUMB_WIDTH));
    const canvas = new OffscreenCanvas(THUMB_WIDTH, THUMB_HEIGHT);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, bitmap.width, sourceHeight, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
}

async function tagBookmark(url, title, content) {
    const settings = await getSettings();
    if (!isConfigured(settings)) return;
    try {
        const analysis = await withKeepAlive(() => analyzePage(llmConfig(settings), {
            title,
            content: content || title,
            language: promptName(uiLocale())
        }));
        await updateBookmark(url, analysis);
    } catch (error) {
        console.warn('[Translate-AI] bookmark analysis failed:', describeError(error).message);
    }
}

async function bookmarkTab(tab, link) {
    const url = link?.url || tab?.url || '';
    if (!/^https?:/.test(url)) return 'unsupported';

    if (link) return addBookmark({ title: link.text || url, url });

    const [thumbnail, content] = await Promise.all([
        tab.active ? captureThumbnail(tab.windowId).catch(() => null) : null,
        chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractPageText })
            .then((frames) => frames[0]?.result || '')
            .catch(() => '')
    ]);
    const title = tab.title || url;
    const status = await addBookmark({ title, url, thumbnail });
    if (status === 'saved') tagBookmark(url, title, content);
    return status;
}

async function translateSelectionInTab(info, tab) {
    try {
        await chrome.tabs.sendMessage(
            tab.id,
            { type: 'translate-selection', text: info.selectionText },
            { frameId: info.frameId || 0 }
        );
    } catch {
        await chrome.storage.session.set({ pendingText: info.selectionText });
        chrome.tabs.create({ url: chrome.runtime.getURL('translator/translator.html') });
    }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    await i18nReady;
    if (info.menuItemId === MENU_TRANSLATE) {
        await translateSelectionInTab(info, tab);
    } else if (info.menuItemId === MENU_BOOKMARK) {
        const link = info.linkUrl ? { url: info.linkUrl, text: info.selectionText } : null;
        notify(t(`bookmark_${await bookmarkTab(tab, link)}`), tab);
    }
});

const handlers = {
    translate: handleTranslate,
    'ocr:recognize': async (request, sender) => {
        if (!sender.tab) return null;
        const { hoverEnabled, hoverOcrEnabled, hoverOcrLanguage } = await getSettings();
        if (!hoverEnabled || !hoverOcrEnabled) return null;
        return withKeepAlive(() => recognizeImage(request.source, hoverOcrLanguage));
    },
    'ui:strings': () => ({
        copy: t('copy'),
        copied: t('copied'),
        close: t('close'),
        translating: t('translating'),
        recognizing: t('ocr_recognizing'),
        ocrUnsupported: t('ocr_host_unsupported'),
        ocrUnavailable: t('ocr_host_unavailable'),
        ocrFailed: t('ocr_failed'),
        openSettings: t('open_settings')
    }),
    'open:options': () => {
        chrome.runtime.openOptionsPage();
        return { ok: true };
    },
    'bookmark:add': async () => {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        return { status: await bookmarkTab(tab) };
    }
};

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    const handler = handlers[request?.type];
    if (!handler || sender.id !== chrome.runtime.id) return false;
    i18nReady
        .then(() => handler(request, sender))
        .then(sendResponse, (error) => {
            const { code, message } = describeError(error);
            sendResponse({ ok: false, code, error: message });
        });
    return true;
});
