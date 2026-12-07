export function installChrome({ sync = {}, local = {}, uiLanguage = 'en-US' } = {}) {
    const area = (store) => ({
        store,
        async get(keys) {
            if (keys == null) return { ...store };
            const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
            return Object.fromEntries(list.filter((key) => key in store).map((key) => [key, store[key]]));
        },
        async set(items) {
            Object.assign(store, structuredClone(items));
        },
        async remove(keys) {
            for (const key of [].concat(keys)) delete store[key];
        },
        async clear() {
            for (const key of Object.keys(store)) delete store[key];
        }
    });
    globalThis.chrome = {
        storage: {
            sync: area(sync),
            local: area(local),
            onChanged: { addListener() {}, removeListener() {} }
        },
        i18n: { getUILanguage: () => uiLanguage, getMessage: (key) => key }
    };
    return globalThis.chrome;
}

export function mockFetch(handler) {
    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
        const call = { url: String(url), init, body: init.body ? JSON.parse(init.body) : null };
        calls.push(call);
        return handler(call, calls.length);
    };
    return calls;
}

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' }
});

export const stream = (chunks, type) => new Response(chunks.join(''), { headers: { 'content-type': type } });
