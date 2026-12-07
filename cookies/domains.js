const MULTI_PART_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
    'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn',
    'com.au', 'net.au', 'org.au',
    'co.jp', 'ne.jp', 'or.jp',
    'co.kr', 'or.kr',
    'com.hk', 'com.tw', 'com.sg', 'com.br', 'com.mx', 'com.tr',
    'co.in', 'co.nz', 'co.za'
]);

export function siteOf(hostname) {
    const host = String(hostname || '').replace(/^\./, '').toLowerCase();
    if (host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':')) return host;
    const parts = host.split('.');
    if (parts.length <= 2) return host;
    const size = MULTI_PART_SUFFIXES.has(parts.slice(-2).join('.')) ? 3 : 2;
    return parts.slice(-size).join('.');
}

export function domainMatches(hostname, cookieDomain, hostOnly = false) {
    const host = String(hostname || '').toLowerCase();
    const domain = String(cookieDomain || '').replace(/^\./, '').toLowerCase();
    return host === domain || (!hostOnly && host.endsWith(`.${domain}`));
}
