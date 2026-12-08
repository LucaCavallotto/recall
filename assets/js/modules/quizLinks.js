const quizHashPrefix = /^#\/(?:quiz|pack)(?:\/|$)/;

export const isQuizHash = hash => quizHashPrefix.test(hash);
export const ALL_PACK_QUESTIONS = 'all';

export function makeQuizHash(fileId, { pack = false, subQuizSlug, subQuizSlugs } = {}) {
    const root = `#/${pack ? 'pack' : 'quiz'}/${encodeURIComponent(fileId)}`;
    if (subQuizSlugs?.length) {
        const query = new URLSearchParams(subQuizSlugs.map(slug => ['chapter', slug]));
        return `${root}?${query}`;
    }
    return subQuizSlug ? `${root}/${encodeURIComponent(subQuizSlug)}` : root;
}

export function parseQuizHash(hash) {
    const match = hash.match(/^#\/(quiz|pack)\/([^/?]+)(?:\/([^/?]+))?(?:\?(.+))?$/);
    if (!match) return null;

    const [, kind, fileId, subQuizSlug, query] = match;
    try {
        const route = {
            fileId: decodeURIComponent(fileId),
            pack: kind === 'pack',
            subQuizSlug: subQuizSlug ? decodeURIComponent(subQuizSlug) : null
        };
        if (query) {
            const params = [...new URLSearchParams(query)];
            if (!route.pack || route.subQuizSlug || !params.length || params.some(([key, value]) => key !== 'chapter' || !value)) {
                return null;
            }
            route.subQuizSlugs = [...new Set(params.map(([, slug]) => slug))];
        }
        return route;
    } catch {
        return null;
    }
}

const slugify = name => name.normalize('NFKD').toLowerCase()
    .replace(/\p{Mark}/gu, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-|-$/g, '');

export function getSubQuizLinks(subQuizzes, { legacy = false } = {}) {
    const groups = new Map([...subQuizzes.keys()].map(name => [name, slugify(name)]));
    const counts = new Map();
    for (const slug of groups.values()) counts.set(slug, (counts.get(slug) ?? 0) + 1);
    for (const [name, slug] of groups) {
        // Encode the original name if the slug is empty, shared, or reserved for Play All.
        if (!slug || counts.get(slug) > 1 || (!legacy && slug === ALL_PACK_QUESTIONS)) {
            groups.set(name, `~${name}`);
        }
    }
    return groups;
}
