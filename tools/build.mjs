import { cp, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const vendor = 'dist/ocr/vendor/';
const copy = (from, to) => cp(new URL(from, root), new URL(to, root), { recursive: true });
const runtime = [
    '_locales', 'assets', 'bookmarks', 'content', 'cookies', 'history', 'ocr',
    'options', 'popup', 'shared', 'translator', 'background.js', 'manifest.json', 'LICENSE'
];
await Promise.all(runtime.map((path) => copy(path, `dist/${path}`)));
await mkdir(new URL(vendor, root), { recursive: true });
await Promise.all([
    ...['tesseract.esm.min.js', 'worker.min.js', 'worker.min.js.LICENSE.txt']
        .map((file) => copy(`node_modules/tesseract.js/dist/${file}`, vendor + file)),
    ...['tesseract-core-lstm.wasm.js', 'LICENSE']
        .map((file) => copy(`node_modules/tesseract.js-core/${file}`, vendor + file)),
    ...['eng', 'chi_sim', 'jpn'].map((lang) => copy(
        `node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`,
        `${vendor}${lang}.traineddata.gz`
    ))
]);
console.log('Built unpacked extension in dist/');
