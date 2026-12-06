import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSubQuizLinks, isQuizHash, makeQuizHash, parseQuizHash } from '../assets/js/modules/quizLinks.js';

test('quiz links distinguish pack browsing, full setup, and sub-quiz setup', () => {
    assert.deepEqual(parseQuizHash(makeQuizHash('f1', { pack: true })), {
        fileId: 'f1', pack: true, subQuizSlug: null
    });
    assert.deepEqual(parseQuizHash(makeQuizHash('f1')), { fileId: 'f1', pack: false, subQuizSlug: null });
    assert.deepEqual(parseQuizHash(makeQuizHash('f1', { subQuizSlug: 'campioni-del-mondo-piloti' })), {
        fileId: 'f1', pack: false, subQuizSlug: 'campioni-del-mondo-piloti'
    });
    for (const hash of ['#/quiz', '#/quiz/x/%zz', '#/pack/f1/extra', '#/quiz/f1/a/b']) {
        assert.equal(isQuizHash(hash), true);
        assert.equal(parseQuizHash(hash), null);
    }
    assert.equal(isQuizHash('#settings'), false);
});

test('sub-quiz links keep unique slugs across punctuation, accents, and collisions', () => {
    const names = ['Campioni del mondo piloti', 'Formula E!', 'Fórmula E', '🏎️', '湿地/地形'];
    const subQuizLinks = getSubQuizLinks(new Map(names.map(name => [name, []])));
    assert.deepEqual([...subQuizLinks.values()], [
        'campioni-del-mondo-piloti', '~Formula E!', '~Fórmula E', '~🏎️', '湿地-地形'
    ]);
    for (const subQuizSlug of subQuizLinks.values()) {
        const hash = makeQuizHash('catalog file', { subQuizSlug });
        assert.deepEqual(parseQuizHash(hash), { fileId: 'catalog file', pack: false, subQuizSlug });
    }
});
