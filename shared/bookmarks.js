const KEY = 'bookmarks';
const MAX_BOOKMARKS = 100;

let queue = Promise.resolve();
const serial = (task) => {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
};

export async function listBookmarks() {
    const { [KEY]: bookmarks = [] } = await chrome.storage.local.get(KEY);
    return bookmarks;
}

export function addBookmark({ title, url, thumbnail = null }) {
    return serial(async () => {
        const bookmarks = await listBookmarks();
        if (bookmarks.some((b) => b.url === url)) return 'exists';
        const thumbnailId = thumbnail ? `thumbnail_${Date.now()}` : null;
        if (thumbnailId) await chrome.storage.local.set({ [thumbnailId]: thumbnail });
        bookmarks.unshift({ title, url, thumbnailId, date: new Date().toISOString(), tags: [], sentiment: null });
        const dropped = bookmarks.splice(MAX_BOOKMARKS).map((b) => b.thumbnailId).filter(Boolean);
        if (dropped.length) await chrome.storage.local.remove(dropped);
        await chrome.storage.local.set({ [KEY]: bookmarks });
        return 'saved';
    });
}

export function updateBookmark(url, patch) {
    return serial(async () => {
        const bookmarks = await listBookmarks();
        const bookmark = bookmarks.find((b) => b.url === url);
        if (!bookmark) return;
        Object.assign(bookmark, patch);
        await chrome.storage.local.set({ [KEY]: bookmarks });
    });
}

export function removeBookmark(url) {
    return serial(async () => {
        const bookmarks = await listBookmarks();
        const target = bookmarks.find((b) => b.url === url);
        if (target?.thumbnailId) await chrome.storage.local.remove(target.thumbnailId);
        await chrome.storage.local.set({ [KEY]: bookmarks.filter((b) => b.url !== url) });
    });
}

export async function getThumbnail(thumbnailId) {
    if (!thumbnailId) return null;
    const result = await chrome.storage.local.get(thumbnailId);
    return result[thumbnailId] || null;
}

export function onBookmarksChanged(callback) {
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[KEY]) callback();
    });
}
