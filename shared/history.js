import { legacyToCode } from './languages.js';

const KEY = 'translationHistory';
const MAX_ENTRIES = 1000;

let queue = Promise.resolve();
const serial = (task) => {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
};

export function normalizeEntry(entry, index = 0) {
    if (entry.id && entry.to) return entry;
    const timestamp = Number(entry.timestamp) || Date.now();
    return {
        id: `${timestamp}-${index}`,
        original: entry.original || '',
        translation: entry.translation || '',
        from: legacyToCode(entry.fromLang) || 'auto',
        to: legacyToCode(entry.toLang) || entry.toLang || '',
        source: 'page',
        url: entry.url || '',
        timestamp
    };
}

export async function listHistory() {
    const { [KEY]: stored = [] } = await chrome.storage.local.get(KEY);
    return stored.map(normalizeEntry);
}

export async function findCached(text, to, from = 'auto') {
    const entries = await listHistory();
    return entries.find((e) => e.original === text && e.to === to && (from === 'auto' || e.from === from)) || null;
}

export function addHistory({ original, translation, from = 'auto', to, source = 'page', url = '' }) {
    return serial(async () => {
        const entries = (await listHistory()).filter((e) => !(e.original === original && e.to === to));
        const timestamp = Date.now();
        entries.unshift({ id: `${timestamp}-${Math.random().toString(36).slice(2, 8)}`, original, translation, from, to, source, url, timestamp });
        await chrome.storage.local.set({ [KEY]: entries.slice(0, MAX_ENTRIES) });
    });
}

export function removeHistory(id) {
    return serial(async () => {
        const entries = await listHistory();
        await chrome.storage.local.set({ [KEY]: entries.filter((e) => e.id !== id) });
    });
}

export function clearHistory() {
    return serial(() => chrome.storage.local.set({ [KEY]: [] }));
}

export function onHistoryChanged(callback) {
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[KEY]) callback();
    });
}
