const quizHashPrefix = /^#\/(?:quiz|pack)(?:\/|$)/;

export const isQuizHash = hash => quizHashPrefix.test(hash);
export const ALL_PACK_QUESTIONS = 'all';

export function makeQuizHash(fileId, { pack = false, subQuizSlug } = {}) {
    const root = `#/${pack ? 'pack' : 'quiz'}/${encodeURIComponent(fileId)}`;
    return subQuizSlug ? `${root}/${encodeURIComponent(subQuizSlug)}` : root;
}

export function parseQuizHash(hash) {
    const match = hash.match(/^#\/(quiz|pack)\/([^/]+)(?:\/([^/]+))?$/);
    if (!match) return null;

    const [, kind, fileId, subQuizSlug] = match;
    try {
        return {
            fileId: decodeURIComponent(fileId),
            pack: kind === 'pack',
            subQuizSlug: subQuizSlug ? decodeURIComponent(subQuizSlug) : null
        };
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
