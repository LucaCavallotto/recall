import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_PACK_QUESTIONS, getSubQuizLinks, isQuizHash, makeQuizHash, parseQuizHash } from '../assets/js/modules/quizLinks.js';

test('quiz links distinguish pack browsing, full setup, and sub-quiz setup', () => {
    assert.deepEqual(parseQuizHash(makeQuizHash('f1', { pack: true })), {
        fileId: 'f1', pack: true, subQuizSlug: null
    });
    assert.deepEqual(parseQuizHash(makeQuizHash('f1')), { fileId: 'f1', pack: false, subQuizSlug: null });
    assert.equal(makeQuizHash('f1', { pack: true, subQuizSlug: ALL_PACK_QUESTIONS }), '#/pack/f1/all');
    assert.deepEqual(parseQuizHash('#/pack/f1/all'), { fileId: 'f1', pack: true, subQuizSlug: 'all' });
    const subQuizHash = makeQuizHash('f1', { pack: true, subQuizSlug: 'campioni-del-mondo-piloti' });
    assert.equal(subQuizHash, '#/pack/f1/campioni-del-mondo-piloti');
    assert.deepEqual(parseQuizHash(subQuizHash), {
        fileId: 'f1', pack: true, subQuizSlug: 'campioni-del-mondo-piloti'
    });
    assert.deepEqual(parseQuizHash('#/quiz/f1/campioni-del-mondo-piloti'), {
        fileId: 'f1', pack: false, subQuizSlug: 'campioni-del-mondo-piloti'
    });
    for (const hash of ['#/quiz', '#/quiz/x/%zz', '#/pack/f1/one/two', '#/quiz/f1/a/b']) {
        assert.equal(isQuizHash(hash), true);
        assert.equal(parseQuizHash(hash), null);
    }
    assert.equal(isQuizHash('#settings'), false);
});

test('sub-quiz links keep unique slugs across punctuation, accents, and collisions', () => {
    const names = ['Campioni del mondo piloti', 'Formula E!', 'Fórmula E', '🏎️', '湿地/地形', 'All'];
    const subQuizLinks = getSubQuizLinks(new Map(names.map(name => [name, []])));
    assert.deepEqual([...subQuizLinks.values()], [
        'campioni-del-mondo-piloti', '~Formula E!', '~Fórmula E', '~🏎️', '湿地-地形', '~All'
    ]);
    for (const subQuizSlug of subQuizLinks.values()) {
        const hash = makeQuizHash('catalog file', { pack: true, subQuizSlug });
        assert.deepEqual(parseQuizHash(hash), { fileId: 'catalog file', pack: true, subQuizSlug });
    }
    assert.equal(getSubQuizLinks(new Map([['All', []]]), { legacy: true }).get('All'), 'all');
});
