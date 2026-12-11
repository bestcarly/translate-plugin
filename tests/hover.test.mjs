import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { MAX_IMAGE_BYTES, validImageSource } from '../ocr/service.js';

const script = await readFile(new URL('../content/translate.js', import.meta.url), 'utf8');

class Element {
    constructor(tag, attrs = {}) {
        this.tag = tag;
        this.attrs = attrs;
        this.childNodes = [];
        this.dataset = {};
        this.style = { removeProperty() {} };
        this.classList = { add() {}, remove() {} };
        this.isConnected = true;
    }
    matches(selector) { return selector.split(', ').includes(this.tag); }
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
    getRootNode() { return this.root || {}; }
    getBoundingClientRect() { return { width: 320, height: 120 }; }
    getAttribute(name) { return this.attrs[name]; }
    setAttribute() {}
    attachShadow() { return new Element(); }
    querySelector(selector) {
        if (selector === '.close') return new Element();
        if (selector === ':scope > title') selector = 'title';
        return this.childNodes.find((child) => child.matches?.(selector)) || null;
    }
    addEventListener() {}
    append() {}
    replaceChildren() {}
}

class ImageElement extends Element {
    constructor() {
        super('img', { alt: 'Alternative label' });
        this.complete = true;
        this.naturalWidth = 320;
        this.naturalHeight = 120;
        this.currentSrc = 'https://example.test/image.png';
    }
}

class VideoElement extends Element {
    constructor(playback = {}) {
        super('video');
        this.poster = 'data:image/png;base64,Yg==';
        Object.assign(this, { paused: true, currentTime: 0, played: { length: 0 } }, playback);
    }
}

class SvgElement extends Element {
    querySelectorAll(selector) {
        return this.childNodes.flatMap((child) => child instanceof SvgElement
            ? [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)] : []);
    }
}

class SvgRoot extends SvgElement {
    constructor() { super('svg'); }
    cloneNode() { return new SvgRoot(); }
}

async function fixture(settings = {}, imageType = 'image/png', rasterData, translation) {
    const events = new Map();
    const created = [];
    const requests = [];
    const fetches = [];
    const timers = new Map();
    let nextTimer = 0;
    class ShadowRoot {}
    const document = {
        documentElement: new Element('html'),
        createElement: (tag) => tag === 'canvas' && rasterData
            ? { getContext: () => ({ drawImage() {} }), toDataURL: () => rasterData }
            : created[created.push(new Element(tag)) - 1],
        addEventListener: (type, callback) => events.set(type, callback)
    };
    runInNewContext(script, {
        AbortController, AbortSignal, Blob, URL, document, Element, ShadowRoot,
        MutationObserver: class { observe() {} disconnect() {} },
        FileReader: class {
            async readAsDataURL(blob) {
                this.result = 'data:' + blob.type + ';base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
                this.onload();
            }
        },
        fetch: async (url, options) => {
            fetches.push({ url: String(url), options });
            return new Response('b', { headers: { 'content-type': imageType } });
        },
        SVGElement: SvgElement,
        SVGSVGElement: SvgRoot,
        Image: class { naturalWidth = 320; naturalHeight = 120; async decode() {} },
        XMLSerializer: class { serializeToString() { return '<svg />'; } },
        HTMLImageElement: ImageElement,
        HTMLCanvasElement: class extends Element {},
        HTMLVideoElement: VideoElement,
        Node: { TEXT_NODE: 3 },
        location: { origin: 'https://example.test', pathname: '/' },
        window: { addEventListener() {} },
        getComputedStyle: (node, pseudo) => ({
            content: pseudo === '::before' && node.generated || 'none',
            backgroundImage: node.backgroundImage || 'none',
            display: node.display || 'inline'
        }),
        setTimeout: (callback, delay) => {
            timers.set(++nextTimer, { callback, delay });
            return nextTimer;
        },
        clearTimeout: (timer) => timers.delete(timer),
        chrome: {
            dom: { openOrClosedShadowRoot: (node) => node.closedRoot },
            runtime: {
                onMessage: { addListener() {} },
                async sendMessage(message) {
                    requests.push(message);
                    if (message.type === 'ocr:recognize') return { text: 'Recognized text' };
                    if (message.type === 'translate') return translation;
                }
            },
            storage: {
                sync: { get: async () => settings },
                onChanged: { addListener() {} }
            }
        }
    });
    await Promise.resolve();
    await Promise.resolve();
    return {
        requests,
        fetches,
        part: (name) => created.find((node) => node.className === name),
        ShadowRoot,
        move(element, isTrusted = true) {
            events.get('mousemove')({ isTrusted, clientX: 40, clientY: 40, composedPath: () => [element] });
        },
        key(type, key, isTrusted = true) { events.get(type)({ key, isTrusted }); },
        async trigger(delay) {
            for (const [id, timer] of timers) {
                if (timer.delay !== delay) continue;
                timers.delete(id);
                timer.callback();
            }
            await new Promise(setImmediate);
        }
    };
}

const translated = ({ requests }) => requests.filter(({ type }) => type === 'translate').map(({ text }) => text);
const ocr = ({ requests }) => requests.filter(({ type }) => type === 'ocr:recognize').map(({ source }) => source);

test('hover reads text rendered after the pointer arrives inside a shadow root', async () => {
    const f = await fixture();
    const host = new Element('custom-widget');
    const inner = new Element('span');
    inner.root = Object.assign(new f.ShadowRoot(), { host, elementFromPoint: () => inner });
    host.shadowRoot = inner.root;
    f.move(host);
    inner.innerText = 'Dynamically rendered';
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['Dynamically rendered']);
    assert.deepEqual(ocr(f), []);
});

test('moving between blocks in a closed shadow root restarts hover translation', async () => {
    const f = await fixture({ translationCooldown: 0 });
    const host = new Element('custom-widget');
    const first = new Element('p');
    first.innerText = 'First shadow block';
    const second = new Element('p');
    second.innerText = 'Second shadow block';
    let hit = first;
    host.closedRoot = Object.assign(new f.ShadowRoot(), { host, elementFromPoint: () => hit });
    first.root = second.root = host.closedRoot;
    f.move(host);
    await f.trigger(2000);
    hit = second;
    f.move(host);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['First shadow block', 'Second shadow block']);
});

test('hover reads CSS-generated text without OCR', async () => {
    const f = await fixture();
    const target = new Element('div');
    target.generated = '"Generated text"';
    f.move(target);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['Generated text']);
    assert.deepEqual(ocr(f), []);
});

test('direct text in a layout container is readable without aggregating its descendants', async () => {
    for (const tag of ['body', 'main', 'article', 'section', 'nav']) {
        const f = await fixture();
        const target = new Element(tag);
        target.childNodes = [{ nodeType: 3, nodeValue: 'Direct layout text' }, new Element('span')];
        target.innerText = 'Direct layout text and unrelated child text';
        f.move(target);
        await f.trigger(2000);
        assert.deepEqual(translated(f), ['Direct layout text'], tag);
    }
});

test('hovering a code wrapper does not translate its nested code block', async () => {
    const f = await fixture();
    const wrapper = new Element('div');
    wrapper.childNodes = [new Element('pre')];
    wrapper.innerText = 'npm ci && npm test';
    f.move(wrapper);
    await f.trigger(2000);
    assert.deepEqual(translated(f), []);
});

test('hovering a checkbox label preserves its visible inline text', async () => {
    const f = await fixture();
    const label = new Element('label');
    const emphasis = new Element('strong');
    emphasis.innerText = 'image translation';
    const hidden = new Element('span');
    hidden.display = 'none';
    hidden.innerText = 'Hidden note';
    label.childNodes = [new Element('input'), { nodeType: 3, nodeValue: 'Enable ' }, emphasis, hidden];
    f.move(label);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['Enable image translation']);
});

test('a long descendant list does not suppress short direct hover text', async () => {
    const f = await fixture();
    const wrapper = new Element('div');
    const list = new Element('ul');
    list.display = 'block';
    list.innerText = 'Long list item. '.repeat(150);
    wrapper.childNodes = [new Element('input'), { nodeType: 3, nodeValue: 'List heading' }, list];
    f.move(wrapper);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['List heading']);
});

test('a checkbox label keeps line breaks even without adjacent spaces', async () => {
    const f = await fixture();
    const label = new Element('label');
    label.childNodes = [
        new Element('input'), { nodeType: 3, nodeValue: 'First' },
        new Element('br'), { nodeType: 3, nodeValue: 'second' }
    ];
    f.move(label);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['First\nsecond']);
});

test('default image hover reads the alt label, without OCR', async () => {
    const f = await fixture();
    f.move(new ImageElement());
    await f.trigger(2000);
    assert.deepEqual(ocr(f), []);
    assert.deepEqual(translated(f), ['Alternative label']);
});

test('a background-image tile reaches OCR rather than translating a sibling caption', async () => {
    const f = await fixture({ hoverOcrEnabled: true });
    const tile = new Element('div');
    const parent = new Element('div');
    parent.innerText = 'Neighboring caption';
    tile.parentElement = parent;
    tile.backgroundImage = 'url("data:image/png;base64,Yg==")';
    f.move(tile);
    await f.trigger(2000);
    assert.deepEqual(ocr(f), ['data:image/png;base64,Yg==']);
    assert.deepEqual(translated(f), ['Recognized text']);
});

test('the card shows recognized image text beside its translation, or alone when no translation is needed', async () => {
    const tile = () => Object.assign(new Element('div'), { backgroundImage: 'url("data:image/png;base64,Yg==")' });
    let f = await fixture({ hoverOcrEnabled: true }, 'image/png', undefined,
        { ok: true, translation: '识别的文字', fromLabel: 'English', toLabel: '中文' });
    f.move(tile());
    await f.trigger(2000);
    assert.equal(f.requests.at(-1).ocr, true);
    assert.equal(f.part('source').textContent, 'Recognized text');
    assert.equal(f.part('source').hidden, false);
    assert.equal(f.part('body').textContent, '识别的文字');

    f = await fixture({ hoverOcrEnabled: true }, 'image/png', undefined, { ok: true, skipped: true, fromLabel: 'English' });
    f.move(tile());
    await f.trigger(2000);
    assert.equal(f.part('source').hidden, true);
    assert.equal(f.part('body').textContent, 'Recognized text');
    assert.equal(f.part('dir').textContent, 'English');

    f = await fixture({}, 'image/png', undefined, { ok: true, translation: '文本', toLabel: '中文' });
    f.move(Object.assign(new Element('p'), { innerText: 'Plain text' }));
    await f.trigger(2000);
    assert.equal(f.requests.at(-1).ocr, false);
    assert.equal(f.part('source').hidden, true);
});

test('a small background icon still allows translation of its button text', async () => {
    const f = await fixture({ hoverOcrEnabled: true });
    const icon = new Element('span');
    icon.getBoundingClientRect = () => ({ width: 16, height: 16 });
    icon.backgroundImage = 'url("data:image/png;base64,Yg==")';
    icon.parentElement = new Element('button');
    icon.parentElement.innerText = 'Translate page';
    f.move(icon);
    await f.trigger(2000);
    assert.deepEqual(ocr(f), []);
    assert.deepEqual(translated(f), ['Translate page']);
});

test('only a video that has not started can send its poster to OCR', async () => {
    for (const playback of [{ paused: false }, { currentTime: 4 }, { played: { length: 1 } }]) {
        const f = await fixture({ hoverOcrEnabled: true });
        f.move(new VideoElement(playback));
        await f.trigger(2000);
        assert.deepEqual(ocr(f), []);
    }
    const f = await fixture({ hoverOcrEnabled: true });
    f.move(new VideoElement());
    await f.trigger(2000);
    assert.deepEqual(ocr(f), ['data:image/png;base64,Yg==']);
});

test('an SVG title is a fallback label, not visible text that bypasses OCR', async () => {
    const root = new SvgRoot();
    const title = Object.assign(new SvgElement('title'), { textContent: 'Accessible image title', parentElement: root });
    const path = Object.assign(new SvgElement('path'), { parentElement: root });
    root.childNodes = [title, path];
    root.textContent = title.textContent;

    const withoutOcr = await fixture();
    withoutOcr.move(root);
    await withoutOcr.trigger(2000);
    assert.deepEqual(translated(withoutOcr), ['Accessible image title']);

    const withOcr = await fixture({ hoverOcrEnabled: true }, 'image/png', 'data:image/png;base64,Yg==');
    withOcr.move(path);
    await withOcr.trigger(2000);
    assert.deepEqual(ocr(withOcr), ['data:image/png;base64,Yg==']);
    assert.deepEqual(translated(withOcr), ['Recognized text']);
});

test('a shape title takes precedence over the SVG root title without OCR', async () => {
    const f = await fixture();
    const root = new SvgRoot();
    const shape = Object.assign(new SvgElement('path'), { parentElement: root });
    shape.childNodes = [Object.assign(new SvgElement('title'), { textContent: 'Shape tooltip' })];
    root.childNodes = [Object.assign(new SvgElement('title'), { textContent: 'Whole diagram' }), shape];
    f.move(shape);
    await f.trigger(2000);
    assert.deepEqual(translated(f), ['Shape tooltip']);
    assert.deepEqual(ocr(f), []);
});

test('hovering an unlabeled decorative SVG can translate its button text', async () => {
    for (const hoverOcrEnabled of [false, true]) {
        const f = await fixture({ hoverOcrEnabled });
        const button = new Element('button');
        button.innerText = 'Save changes';
        const root = new SvgRoot();
        root.parentElement = button;
        root.getBoundingClientRect = () => ({ width: 16, height: 16 });
        const path = Object.assign(new SvgElement('path'), { parentElement: root });
        root.childNodes = [path];
        button.childNodes = [root];
        f.move(path);
        await f.trigger(2000);
        assert.deepEqual(translated(f), ['Save changes']);
        assert.deepEqual(ocr(f), []);
    }
});

test('rendered SVG text is translated directly without OCR', async () => {
    const f = await fixture({ hoverOcrEnabled: true });
    const root = new SvgRoot();
    const text = Object.assign(new SvgElement('text'), {
        parentElement: root, childNodes: [{ nodeType: 3, nodeValue: 'Visible SVG text' }]
    });
    root.childNodes = [text];
    f.move(root);
    await f.trigger(2000);
    assert.deepEqual(ocr(f), []);
    assert.deepEqual(translated(f), ['Visible SVG text']);
});

test('opt-in image OCR respects the modifier and translates recognized text', async () => {
    const f = await fixture({ hoverOcrEnabled: true, hoverModifier: 'alt' });
    f.move(new ImageElement());
    await f.trigger(2000);
    f.key('keydown', 'Alt');
    f.key('keyup', 'Alt');
    await f.trigger(120);
    assert.deepEqual(ocr(f), []);
    f.key('keydown', 'Alt');
    await f.trigger(120);
    assert.deepEqual(ocr(f), ['data:image/png;base64,Yg==']);
    assert.deepEqual(translated(f), ['Recognized text']);
});

test('synthetic mouse and modifier events cannot schedule image OCR', async () => {
    const image = new ImageElement();
    const auto = await fixture({ hoverOcrEnabled: true });
    auto.move(image, false);
    await auto.trigger(2000);
    assert.deepEqual(ocr(auto), []);

    const manual = await fixture({ hoverOcrEnabled: true, hoverModifier: 'alt' });
    manual.move(image);
    manual.key('keydown', 'Alt', false);
    await manual.trigger(120);
    assert.deepEqual(ocr(manual), []);
});

test('an oversized PNG raster falls back to the smaller original image', async () => {
    const raster = 'data:image/png;base64,' + 'A'.repeat(MAX_IMAGE_BYTES);
    const f = await fixture({ hoverOcrEnabled: true }, 'image/jpeg', raster);
    const image = new ImageElement();
    f.move(image);
    await f.trigger(2000);
    assert.deepEqual(f.fetches.map(({ url }) => url), [image.currentSrc]);
    assert.deepEqual(ocr(f), ['data:image/jpeg;base64,Yg==']);
});

test('the privileged OCR context accepts only bounded image data, never URLs', () => {
    assert.equal(validImageSource('data:image/png;base64,Yg=='), true);
    for (const source of ['data:text/html,<p>text</p>', 'file:///image.png', 'http://example.test/logo.png',
        'https://example.test/logo.png', 'https://user:pass@example.test/image.png', 'chrome-extension://id/image.png',
        'blob:https://example.test/id', 'data:image/png;base64,' + 'A'.repeat(8 * 1024 * 1024)]) {
        assert.equal(validImageSource(source), false);
    }
});

test('hover image fetch blocks private destinations and does not forward non-image responses', async () => {
    for (const source of ['http://127.1/logo.png', 'https://localhost./logo.png', 'http://10.0.0.1/logo.png',
        'http://[::1]/logo.png', 'https://assets.internal/logo.png']) {
        const f = await fixture({ hoverOcrEnabled: true });
        const image = new ImageElement();
        image.currentSrc = source;
        f.move(image);
        await f.trigger(2000);
        assert.deepEqual(f.fetches, [], source);
        assert.deepEqual(ocr(f), [], source);
    }
    const f = await fixture({ hoverOcrEnabled: true }, 'text/html');
    f.move(new ImageElement());
    await f.trigger(2000);
    assert.equal(f.fetches[0].options.mode, 'cors');
    assert.equal(f.fetches[0].options.credentials, 'omit');
    assert.equal(f.fetches[0].options.redirect, 'error');
    assert.deepEqual(ocr(f), []);
});
