import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const localesDir = join(root, '_locales');
const SKIP_DIRS = new Set(['_locales', 'dist', 'safari', 'node_modules', 'tests', 'tools', '.git', '.omc', '.claude', '.vscode']);
const MAX_DESCRIPTION = 132;

const load = (locale) => JSON.parse(readFileSync(join(localesDir, locale, 'messages.json'), 'utf8'));
const locales = readdirSync(localesDir).filter((name) => statSync(join(localesDir, name)).isDirectory());
const base = load('en');
const baseKeys = Object.keys(base);
const errors = [];

function walk(dir, files = []) {
    for (const name of readdirSync(dir)) {
        if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path, files);
        else if (['.js', '.html', '.json'].includes(extname(name))) files.push(path);
    }
    return files;
}

const sources = walk(root).map((path) => [path.slice(root.length), readFileSync(path, 'utf8')]);
const referenced = new Set();
for (const [path, text] of sources) {
    const explicit = [
        ...text.matchAll(/\bt\(\s*'([a-z0-9_]+)'/g),
        ...text.matchAll(/data-i18n(?:-[a-z-]+)?="([a-z0-9_]+)"/g),
        ...text.matchAll(/__MSG_([a-z0-9_]+)__/g)
    ];
    for (const [, key] of explicit) {
        referenced.add(key);
        if (!(key in base)) errors.push(`${path}: unknown message key "${key}"`);
    }
    for (const [, key] of text.matchAll(/'([a-z0-9]+(?:_[a-z0-9]+)+)'/g)) {
        if (key in base) referenced.add(key);
    }
    for (const [, args] of text.matchAll(/\bt\(([^()]*)\)/g)) {
        for (const [, key] of args.matchAll(/'([a-z0-9_]+)'/g)) {
            if (key in base) referenced.add(key);
        }
    }
    for (const [, prefix] of text.matchAll(/t\(`([a-z_]+_)\$\{/g)) {
        for (const key of baseKeys) if (key.startsWith(prefix)) referenced.add(key);
    }
}

for (const key of baseKeys) {
    if (!referenced.has(key)) errors.push(`en: message "${key}" is never used`);
}

const placeholders = (message) => [...new Set(message.match(/\$\d/g) || [])].sort().join(',');
for (const locale of locales) {
    const messages = load(locale);
    for (const key of baseKeys) {
        const entry = messages[key];
        if (!entry?.message?.trim()) {
            errors.push(`${locale}: missing "${key}"`);
        } else if (placeholders(entry.message) !== placeholders(base[key].message)) {
            errors.push(`${locale}: placeholders differ in "${key}"`);
        }
    }
    for (const key of Object.keys(messages)) {
        if (!(key in base)) errors.push(`${locale}: extra key "${key}"`);
    }
    if ((messages.app_desc?.message.length || 0) > MAX_DESCRIPTION) {
        errors.push(`${locale}: app_desc is longer than ${MAX_DESCRIPTION} characters`);
    }
}

if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(`${locales.length} locales, ${baseKeys.length} messages, all consistent.`);
