import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseWorkshopText, serializeWorkshop, validateQuestions } from '../assets/js/modules/workshopFormat.js';
import { getSubQuizzes, validateQuizFile } from '../assets/js/modules/dataLoader.js';
import { wrapQuestionsWithMetadata } from '../assets/js/modules/utils.js';
const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const examples = [...readme.matchAll(/```text\n([\s\S]*?)```/g)].map(m => m[1]);
test('README text examples parse with the production parser', () => {
    assert.ok(examples.length >= 6);
    examples.forEach(text => assert.ok(parseWorkshopText(text).length));
});
test('README JSON examples validate', () => {
    for (const m of readme.matchAll(/```json\n([\s\S]*?)```/g)) validateQuizFile(JSON.parse(m[1]));
});
test('each type and mixed quiz preserve every field across edit/export/reload', () => {
    const mixed = parseWorkshopText(examples.at(-1));
    assert.equal(new Set(mixed.map(q => q.type)).size, 5);
    mixed.forEach((q, i) => { q.id = 20 + i * 3; q.extra = { note: 'kept' }; q.explanation = 'First\n\nSecond = 42\n```js\nx < 2\n```'; });
    for (const questions of [...mixed.map(q => [q]), mixed]) {
        const edited = parseWorkshopText(serializeWorkshop(questions));
        edited[0].question += ' edited';
        const expected = structuredClone(questions); expected[0].question += ' edited';
        const metadata = { id: 'mixed', name: 'Mixed', language: 'IT', category: 'Test', extra: 42 };
        const file = JSON.parse(JSON.stringify(wrapQuestionsWithMetadata(edited, null, 'mixed', metadata)));
        assert.deepEqual(file.metadata, metadata);
        assert.deepEqual(validateQuizFile(file), expected);
        assert.deepEqual(parseWorkshopText(serializeWorkshop(file.questions)), expected);
    }
});
test('all catalog files remain valid and lossless', () => {
    for (const name of JSON.parse(fs.readFileSync(new URL('../data/quizzes.json', import.meta.url)))) {
        const data = JSON.parse(fs.readFileSync(new URL(`../data/${name}.json`, import.meta.url)));
        const questions = validateQuizFile(data);
        assert.deepEqual(parseWorkshopText(serializeWorkshop(questions)), questions);
    }
});
test('invalid inputs identify the question', () => {
    for (const text of ['Only a prompt', 'Q\nb', 'Q\nb\n2', 'Q\nA\nB\n9', 'Q\nm\nA\nB\n0,9', 'Q\nm\nA\nB\n0,0', 'Q\nmatch\n[a] A\n--\nLeft = missing', 'Q\nmatch\n[a] A', 'Q\nmatch\n[a] A\n--', '@json\n{}']) {
        assert.throws(() => parseWorkshopText(text), /Q1/);
    }
    assert.throws(() => validateQuestions([{ id: 1, type: 'unknown', question: 'Q' }]), /Q1/);
});
test('numeric explanations are not mistaken for answers; no five-option limit', () => {
    assert.equal(parseWorkshopText('Q\nA\nB\n0\n2026')[0].explanation, '2026');
    assert.equal(parseWorkshopText('Q\nA\nB\nC\nD\nE\nF\n5')[0].answer, 5);
});

test('pack directives work with all text types and preserve question data through export', () => {
    const example = examples.at(-1);
    assert.deepEqual([...getSubQuizzes(parseWorkshopText(example)).keys()], ['General', 'Science']);
    const untagged = example.replace(/^@pack .+\n/gm, '');
    const blocks = untagged.split('\n\n');
    const tags = ['Places', 'Space', 'Space', 'Art', 'Programming'];
    const questions = parseWorkshopText(blocks.map((block, index) => `@pack ${tags[index]}\n${block}`).join('\n\n'), 8);
    const afterQuestion = blocks.map((block, index) => block.replace(/^.+\n/, line => `${line}@pack ${tags[index]}\n`));
    assert.deepEqual(parseWorkshopText(afterQuestion.join('\n\n'), 8), questions);
    assert.deepEqual(questions.map(question => question.pack), tags);
    assert.deepEqual(questions.map(question => question.id), [8, 9, 10, 11, 12]);
    assert.deepEqual(questions.map(({ pack, ...question }) => question), parseWorkshopText(untagged, 8));

    questions[0].extra = { description: 'Preserve arbitrary fields' };
    questions[4].pack = 'Multi\nline';
    const editorText = serializeWorkshop(questions);
    assert.match(editorText, /^@pack Places\n@json\n/);
    const exported = wrapQuestionsWithMetadata(parseWorkshopText(editorText), null, 'Pack');
    assert.deepEqual(validateQuizFile(JSON.parse(JSON.stringify(exported))), questions);
});

test('pack directives stay in the question header and invalid tags identify the question', () => {
    const [question] = parseWorkshopText('Question\nFirst option\n@pack An option\n1\n@pack An explanation');
    assert.equal(question.pack, undefined);
    assert.equal(question.options[1], '@pack An option');
    assert.equal(question.explanation, '@pack An explanation');
    assert.throws(() => parseWorkshopText('@pack\nQuestion\nb\n1'), /Q1.*sub-quiz name/);
    assert.throws(() => parseWorkshopText('Question\n@pack\nb\n1'), /Q1.*sub-quiz name/);
    assert.throws(() => parseWorkshopText('@pack A\nQuestion\n@pack B\nb\n1'), /Q1.*one @pack/);
    assert.throws(() => validateQuizFile([{ ...question, pack: 42 }]), /Q1.*pack must/);
    assert.throws(() => parseWorkshopText('@pack A\n@json\n' + JSON.stringify({ ...question, pack: 'B' })), /Q1.*either/);
});

test('catalog grouping keeps order, includes untagged questions, and leaves singles intact', () => {
    const [question] = parseWorkshopText('Earth orbits the Sun.\nb\n1');
    const questions = [
        question,
        { ...question, id: 2, pack: ' Space ' },
        { ...question, id: 3, pack: 'Space' },
        { ...question, id: 4, pack: 'General' },
        { ...question, id: 5, pack: 'Physics' },
        { ...question, id: 6, pack: '' },
        { ...question, id: 7, pack: '  ' }
    ];
    assert.equal(getSubQuizzes([question, ...questions.slice(-2)]).size, 0);
    const roundTrip = parseWorkshopText(serializeWorkshop(validateQuizFile({ questions })));
    assert.deepEqual(Array.from(getSubQuizzes(roundTrip), ([name, group]) => [name, group.map(item => item.id)]), [
        ['General', [1, 4, 6, 7]],
        ['Space', [2, 3]],
        ['Physics', [5]]
    ]);
    assert.deepEqual(roundTrip, questions);
});
