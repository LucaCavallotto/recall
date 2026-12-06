const quizHashPrefix = /^#\/(?:quiz|pack)(?:\/|$)/;

export const isQuizHash = hash => quizHashPrefix.test(hash);

export function makeQuizHash(fileId, { pack = false, subQuizSlug } = {}) {
    const root = `#/${pack ? 'pack' : 'quiz'}/${encodeURIComponent(fileId)}`;
    return subQuizSlug ? `${root}/${encodeURIComponent(subQuizSlug)}` : root;
}

export function parseQuizHash(hash) {
    const match = hash.match(/^#\/(quiz|pack)\/([^/]+)(?:\/([^/]+))?$/);
    if (!match) return null;

    const [, kind, fileId, subQuizSlug] = match;
    if (kind === 'pack' && subQuizSlug) return null;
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

export function getSubQuizLinks(subQuizzes) {
    const groups = new Map([...subQuizzes.keys()].map(name => [name, slugify(name)]));
    const counts = new Map();
    for (const slug of groups.values()) counts.set(slug, (counts.get(slug) ?? 0) + 1);
    for (const [name, slug] of groups) {
        // Encode the original name if a slug is empty or shared by multiple groups.
        if (!slug || counts.get(slug) > 1) groups.set(name, `~${name}`);
    }
    return groups;
}
