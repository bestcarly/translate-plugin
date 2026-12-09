import { DEFAULTS, getSettings, setSettings } from './settings.js';
import { listHistory, mergeHistory } from './history.js';
import { listBookmarks, mergeBookmarks, getThumbnail } from './bookmarks.js';

export const BACKUP_FORMAT = 'translate-ai-backup';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
const MAX_THUMBNAIL_LENGTH = 512 * 1024;

const text = (value, max = 50000) => (typeof value === 'string' ? value.slice(0, max) : '');

export async function exportData({ includeApiKey = false } = {}) {
    const { apiKey, ...settings } = await getSettings();
    const bookmarks = await Promise.all((await listBookmarks()).map(async ({ thumbnailId, ...bookmark }) => ({
        ...bookmark,
        thumbnail: await getThumbnail(thumbnailId)
    })));
    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        settings,
        ...(includeApiKey && apiKey ? { apiKey } : {}),
        history: await listHistory(),
        bookmarks
    };
}

function cleanSettings(settings) {
    const patch = {};
    for (const [key, value] of Object.entries(settings || {})) {
        if (key !== 'schemaVersion' && key in DEFAULTS && typeof value === typeof DEFAULTS[key]) patch[key] = value;
    }
    return patch;
}

function cleanHistory(entry) {
    return {
        id: text(entry?.id, 64),
        original: text(entry?.original),
        translation: text(entry?.translation),
        from: text(entry?.from, 64) || 'auto',
        to: text(entry?.to, 64),
        source: text(entry?.source, 32) || 'page',
        url: text(entry?.url, 2048),
        timestamp: Number(entry?.timestamp) || Date.now()
    };
}

function cleanBookmark(bookmark) {
    const thumbnail = text(bookmark?.thumbnail, MAX_THUMBNAIL_LENGTH + 1);
    return {
        title: text(bookmark?.title, 500),
        url: text(bookmark?.url, 2048),
        date: Number.isNaN(Date.parse(bookmark?.date)) ? new Date().toISOString() : bookmark.date,
        tags: Array.isArray(bookmark?.tags) ? bookmark.tags.map((tag) => text(tag, 64)).filter(Boolean).slice(0, 20) : [],
        sentiment: text(bookmark?.sentiment, 32) || null,
        thumbnail: /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(thumbnail)
            && thumbnail.length <= MAX_THUMBNAIL_LENGTH ? thumbnail : null
    };
}

export async function importData(data) {
    if (data?.format !== BACKUP_FORMAT || !(data.version <= BACKUP_VERSION)) throw new Error('invalid backup');
    const patch = cleanSettings(data.settings);
    if (typeof data.apiKey === 'string' && data.apiKey) patch.apiKey = data.apiKey.slice(0, 1000);
    await setSettings(patch);
    const history = Array.isArray(data.history) ? data.history.map(cleanHistory).filter((e) => e.id) : [];
    const bookmarks = Array.isArray(data.bookmarks)
        ? data.bookmarks.map(cleanBookmark).filter((b) => /^https?:/.test(b.url)) : [];
    return { history: await mergeHistory(history), bookmarks: await mergeBookmarks(bookmarks) };
}
