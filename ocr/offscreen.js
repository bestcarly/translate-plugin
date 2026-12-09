import Tesseract from './vendor/tesseract.esm.min.js';
import { MAX_IMAGE_BYTES } from './service.js';

const vendor = chrome.runtime.getURL('ocr/vendor/');
const cache = new Map();
let worker;
let workerLanguage;
let idleTimer;
let busy = false;

async function stopWorker() {
    const active = worker;
    worker = null;
    await active?.terminate();
}

async function fetchImage(source) {
    const response = await fetch(source, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: AbortSignal.timeout(5000)
    });
    const type = response.headers.get('content-type') || '';
    const reader = response.body?.getReader();
    if (!reader) return null;
    try {
        if (!response.ok || !type.startsWith('image/')) return null;
        const chunks = [];
        let size = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) return new Blob(chunks, { type });
            size += value.byteLength;
            if (size > MAX_IMAGE_BYTES) return null;
            chunks.push(value);
        }
    } finally {
        await reader.cancel();
    }
}

async function rasterize(blob) {
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const { naturalWidth: width, naturalHeight: height } = image;
        const scale = Math.min(1, 2000 / Math.max(width, height));
        const canvas = new OffscreenCanvas(
            Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))
        );
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
    } finally {
        URL.revokeObjectURL(url);
    }
}

async function recognize(source, lang) {
    const image = await fetchImage(source);
    if (!image) return null;
    const digest = await crypto.subtle.digest('SHA-256', await image.arrayBuffer());
    const key = `${lang}:${new Uint8Array(digest).join(',')}`;
    if (cache.has(key)) return { text: cache.get(key) };

    const pixels = await rasterize(image);
    if (!worker || workerLanguage !== lang) {
        await stopWorker();
        worker = await Tesseract.createWorker(lang, Tesseract.OEM.LSTM_ONLY, {
            workerPath: vendor + 'worker.min.js',
            workerBlobURL: false,
            corePath: vendor + 'tesseract-core-lstm.wasm.js',
            langPath: vendor,
            cacheMethod: 'none',
            errorHandler: () => {}
        });
        workerLanguage = lang;
        await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SPARSE_TEXT });
    }
    const { data } = await worker.recognize(pixels);
    const text = data.text.trim().slice(0, 2000);
    if (cache.size >= 32) cache.delete(cache.keys().next().value);
    cache.set(key, text);
    return { text };
}

chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (request?.type !== 'ocr:process' || sender.id !== chrome.runtime.id || sender.tab) return false;
    if (busy) {
        reply(null);
        return false;
    }
    busy = true;
    clearTimeout(idleTimer);
    recognize(request.source, request.lang).then(reply, async () => {
        await stopWorker();
        reply(null);
    }).finally(() => {
        busy = false;
        idleTimer = setTimeout(stopWorker, 45000);
    });
    return true;
});
