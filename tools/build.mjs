import { cp, rm } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const copy = (from, to) => cp(new URL(from, root), new URL(to, root), { recursive: true });
const runtime = [
    '_locales', 'assets', 'bookmarks', 'content', 'cookies', 'history', 'native', 'ocr',
    'options', 'popup', 'shared', 'translator', 'background.js', 'manifest.json', 'LICENSE'
];
await rm(new URL('dist/ocr/', root), { recursive: true, force: true });
await Promise.all(runtime.map((path) => copy(path, `dist/${path}`)));
console.log('Built unpacked extension in dist/');
