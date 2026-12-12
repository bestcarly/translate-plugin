import { cp, rm, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const safari = process.argv.includes('--safari');
const out = safari ? 'safari/Translate-AI Extension/Resources' : 'dist';
const copy = (from, to) => cp(new URL(from, root), new URL(to, root), { recursive: true });
const runtime = [
    '_locales', 'assets', 'bookmarks', 'content', 'cookies', 'history', 'ocr',
    'options', 'popup', 'shared', 'translator', 'background.js', 'LICENSE',
    ...(safari ? [] : ['native', 'manifest.json'])
];
await rm(new URL(`${out}/`, root), { recursive: true, force: true });
await Promise.all(runtime.map((path) => copy(path, `${out}/${path}`)));

if (safari) {
    const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
    delete manifest.minimum_chrome_version;
    delete manifest.side_panel;
    manifest.permissions = manifest.permissions.filter((name) => !['sidePanel', 'notifications'].includes(name));
    manifest.background = { page: 'background.html', persistent: false };
    manifest.browser_specific_settings = { safari: { strict_min_version: '18.0' } };
    await writeFile(new URL(`${out}/manifest.json`, root), `${JSON.stringify(manifest, null, 2)}\n`);
    await writeFile(new URL(`${out}/background.html`, root),
        '<!DOCTYPE html>\n<meta charset="utf-8">\n<script type="module" src="background.js"></script>\n');
}
console.log(`Built ${safari ? 'Safari extension resources' : 'unpacked extension'} in ${out}/`);
