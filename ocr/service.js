export const OCR_LANGUAGES = Object.freeze({ eng: 'English', chi_sim: '简体中文', jpn: '日本語' });
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const OFFSCREEN_PATH = 'ocr/offscreen.html';

let busy = false;

export function validImageSource(source, securePage) {
    if (typeof source !== 'string' || !source || source.length > MAX_IMAGE_BYTES) return false;
    if (/^data:image\/[\w.+-]+(?:;[^,]*)?,/i.test(source)) return true;
    if (source.length > 8192) return false;
    try {
        const url = new URL(source);
        return (url.protocol === 'https:' || (!securePage && url.protocol === 'http:')) && !url.username && !url.password;
    } catch {
        return false;
    }
}

export async function recognizeImage(source, securePage, language) {
    if (busy || !validImageSource(source, securePage)) return null;
    busy = true;
    let timeout;
    try {
        const contexts = await chrome.runtime.getContexts({
            contextTypes: ['OFFSCREEN_DOCUMENT'],
            documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)]
        });
        if (!contexts.length) {
            await chrome.offscreen.createDocument({
                url: OFFSCREEN_PATH,
                reasons: ['WORKERS'],
                justification: 'Read text in hovered images using a locally bundled OCR worker.'
            });
        }
        return await Promise.race([
            chrome.runtime.sendMessage({
                type: 'ocr:process', source, lang: Object.hasOwn(OCR_LANGUAGES, language) ? language : 'eng'
            }),
            new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error('OCR timed out')), 20000);
            })
        ]);
    } catch {
        await chrome.offscreen.closeDocument().catch(() => {});
        return null;
    } finally {
        clearTimeout(timeout);
        busy = false;
    }
}
