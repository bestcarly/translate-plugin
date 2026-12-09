export const OCR_LANGUAGES = Object.freeze({ en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', ja: '日本語' });
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const HOST = 'org.translate_ai.ocr';
const legacyLanguages = Object.freeze({ eng: 'en', chi_sim: 'zh-Hans', jpn: 'ja' });

const cache = new Map();
let busy = false;

export function ocrLanguage(value) {
    const language = Object.hasOwn(legacyLanguages, value) ? legacyLanguages[value] : value;
    return Object.hasOwn(OCR_LANGUAGES, language) ? language : 'auto';
}

export function ocrSourceLanguage(value) {
    return { en: 'en', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', ja: 'ja' }[ocrLanguage(value)] || null;
}

export const OCR_BROWSERS = Object.freeze({
    chrome: 'Google Chrome', edge: 'Microsoft Edge', brave: 'Brave', sunbrowser: 'SunBrowser (AdsPower)',
    chromium: 'Chromium', vivaldi: 'Vivaldi', opera: 'Opera', arc: 'Arc'
});

export function detectOcrBrowser(brands = []) {
    const names = brands.map(({ brand }) => brand).join(' ');
    return Object.keys(OCR_BROWSERS).find((id) => id !== 'chrome' && id !== 'chromium' && new RegExp(id, 'i').test(names))
        || (/Google Chrome/.test(names) ? 'chrome' : /Chromium/.test(names) ? 'chromium' : 'chrome');
}

async function packed(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return btoa(String.fromCharCode(...new Uint8Array(await new Response(stream).arrayBuffer())));
}

export async function ocrInstallCommand({ id, browser, installer, source }) {
    if (!/^[a-p]{32}$/.test(id) || !Object.hasOwn(OCR_BROWSERS, browser)) return '';
    const unpack = (data, name) => `echo ${data} | base64 --decode | gunzip > "$d/${name}"`;
    return `d=$(mktemp -d) && ${unpack(await packed(installer), 'install.sh')} && ${unpack(await packed(source), 'ocr.swift')}`
        + ` && sh "$d/install.sh" ${id} ${browser}; rm -rf "$d"`;
}

export function validImageSource(source) {
    return typeof source === 'string' && source.length <= MAX_IMAGE_BYTES
        && /^data:image\/(?:png|jpe?g|webp|gif|bmp|tiff|avif|hei[cf]|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/]+={0,2}$/i.test(source);
}

async function requestHost(message) {
    let timeout;
    try {
        if ((await chrome.runtime.getPlatformInfo()).os !== 'mac') return { code: 'unsupported' };
        const reply = await Promise.race([
            chrome.runtime.sendNativeMessage(HOST, message),
            new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error('OCR helper timed out')), 20000);
            })
        ]);
        if (reply?.ok !== true) return { code: 'failed' };
        if (message.type === 'status') return { ok: true };
        return typeof reply.text === 'string' ? { ok: true, text: reply.text.slice(0, 2000) } : { code: 'failed' };
    } catch {
        return { code: 'unavailable' };
    } finally {
        clearTimeout(timeout);
    }
}

export async function ocrHostStatus() {
    const result = await requestHost({ type: 'status' });
    return result.ok ? 'ready' : result.code === 'unsupported' ? 'unsupported' : 'unavailable';
}

export async function recognizeImage(source, language) {
    if (busy || !validImageSource(source)) return null;
    busy = true;
    try {
        const image = source.slice(source.indexOf(',') + 1);
        const lang = ocrLanguage(language);
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(image));
        const key = `${lang}:${new Uint8Array(hash).join(',')}`;
        if (cache.has(key)) return { text: cache.get(key) };
        const result = await requestHost({ type: 'recognize', image, language: lang });
        if (result.ok) {
            if (cache.size >= 32) cache.delete(cache.keys().next().value);
            cache.set(key, result.text);
        }
        return result;
    } finally {
        busy = false;
    }
}
