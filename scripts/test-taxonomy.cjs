const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const context = vm.createContext({ console, assert });
for (const file of ['banks.js', 'taxonomy-bank.js', 'questions.js', 'game.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), context);
}
vm.runInContext(`
assert.equal(Object.keys(TAXONOMY_BANK.subjects).length, 12);
assert.equal(TAXONOMY_BANK.questions.length, Object.values(TAXONOMY_BANK.subjects).reduce((sum, subject) => sum + subject.count, 0));
for (const [subject, metadata] of Object.entries(TAXONOMY_BANK.subjects)) {
  for (const grade of Object.keys(metadata.grades)) {
    for (const difficulty of ['all', 'basic', 'standard', 'challenge']) {
      QuestionEngine.beginSession();
      QuestionEngine.config.difficulty = difficulty;
      const pool = QuestionEngine.pool(subject, grade);
      assert.ok(pool.every(question => question.subject === subject && question.grade === Number(grade) && question.type !== 'self' && !question.figureMissing));
      if (difficulty !== 'all') assert.ok(pool.every(question => question.difficulty === difficulty));
      if (!pool.length) { assert.throws(() => QuestionEngine.gen(subject, Number(grade))); continue; }
      const generated = QuestionEngine.gen(subject, Number(grade));
      assert.equal(generated.subject, subject);
      assert.equal(generated.grade, Number(grade));
      QuestionEngine.beginSession();
      const pair = QuestionEngine.genPair(subject, Number(grade));
      assert.ok(pair.length >= 1 && pair.length <= 2);
      for (const question of pair) if (!question.input) assert.ok(question.options.includes(question.answer));
    }
  }
}
for (const original of TAXONOMY_BANK.questions.filter(question => question.type !== 'self')) {
  const question = QuestionEngine._fromTaxonomy(original);
  if (!question.input) assert.equal(question.answer, original.choices.find(choice => choice.key === original.answer).text);
  else assert.equal(question.answer, String(original.answer));
  if (original.figure) assert.equal(question.figure, original.figure);
}
assert.equal(QuestionEngine.gradeName('math', 12), '选必一');
assert.equal(QuestionEngine.gradeName('english', 12), '必修第三册');
QuestionEngine.beginSession();
assert.ok(QuestionEngine.gen('pinyin', 2).answer);
const original = TAXONOMY_BANK.questions.find(question => question.subject === 'physics');
const nativePool = QuestionEngine.pool;
QuestionEngine.pool = () => [
  { ...original, id: 'session-a', prompt: 'Repeated prompt' },
  { ...original, id: 'session-b', prompt: 'Repeated prompt' },
  { ...original, id: 'session-c', prompt: 'Other prompt' },
];
QuestionEngine.beginSession();
const first = QuestionEngine.gen('physics', 8);
const second = QuestionEngine.gen('physics', 8);
assert.notEqual(first.text, second.text);
assert.equal(QuestionEngine.gen('physics', 8), null);
QuestionEngine.beginSession();
assert.equal(QuestionEngine.genPair('physics', 8).length, 2);
assert.equal(QuestionEngine.genPair('physics', 8).length, 0);
QuestionEngine.pool = () => [{ ...original, id: 'session-only' }];
QuestionEngine.beginSession();
assert.equal(QuestionEngine.genPair('physics', 8).length, 1);
assert.equal(QuestionEngine.gen('physics', 8), null);
QuestionEngine.beginSession();
assert.equal(QuestionEngine.gen('physics', 8).id, 'session-only');
QuestionEngine.pool = nativePool;
QuestionEngine.beginSession();
QuestionEngine.config.difficulty = 'all';
const seen = new Set();
let question;
while ((question = QuestionEngine.gen('physics', 8))) {
  const key = QuestionEngine._questionKey(question);
  assert.ok(!seen.has(key));
  seen.add(key);
  assert.ok(seen.size <= QuestionEngine.pool('physics', 8).length);
}
assert.ok(seen.size > 100);
const nativePinyin = QuestionEngine._genPinyin;
QuestionEngine._genPinyin = () => ({ text: 'Same pinyin prompt', answer: 'a', input: true });
QuestionEngine.beginSession();
assert.ok(QuestionEngine.gen('pinyin', 2));
assert.equal(QuestionEngine.gen('pinyin', 2), null);
QuestionEngine._genPinyin = nativePinyin;
QuestionEngine.beginSession();
assert.equal(QuestionEngine.importBank('physics', [original]), 1);
assert.equal(QuestionEngine.importBank('physics', [original]), 0);
assert.equal(QuestionEngine.pool('physics', original.grade, 'all').filter(question => question.id === original.id).length, 1);
const custom = { id: 'custom-zero', subject: 'physics', grade: 8, difficulty: 'basic', type: 'numeric', prompt: '测试零答案', answer: 0 };
assert.equal(QuestionEngine.importBank('physics', [custom]), 1);
assert.ok(QuestionEngine.pool('physics', 8, 'basic').some(question => question.id === 'custom-zero'));
const missing = TAXONOMY_BANK.questions.find(question => question.figureMissing);
assert.ok(missing && missing.sourceFigure && !missing.figure);
assert.equal(QuestionEngine.pool(missing.subject, missing.grade, 'all').some(question => question.id === missing.id), false);
assert.equal(QuestionEngine.importBank('physics', [{ ...custom, id: 'custom-missing', figure: '/assets/fig/missing.webp' }]), 1);
assert.equal(QuestionEngine.pool('physics', 8, 'basic').some(question => question.id === 'custom-missing'), false);
const embedded = 'data:image/png;base64,iVBORw0KGgo=';
assert.equal(QuestionEngine._fromTaxonomy({ ...custom, figure: embedded }).figure, embedded);
const before = QuestionEngine.customCount().physics;
assert.throws(() => QuestionEngine.importBank('physics', [{ ...custom, id: 'valid-first' }, { ...custom, id: 'invalid-second', type: 'choice', choices: [] }]));
assert.equal(QuestionEngine.customCount().physics, before);
assert.throws(() => QuestionEngine.importBank('chemistry', [custom]));
assert.throws(() => QuestionEngine.importBank('physics', [{ ...custom, accept: 'invalid' }]));
QuestionEngine._loadCustom();
assert.equal(QuestionEngine.customCount().physics, before);
QuestionEngine.clearCustom('physics');
assert.equal(QuestionEngine.customCount().physics, 0);
assert.equal(QuestionEngine.importBank('math', [{ q: '1-1=?', a: 0 }]), 1);
assert.equal(QuestionEngine.importBank('english', [{ en: 'test', zh: '测试', grade: 3 }]), 1);
assert.equal(QuestionEngine.importBank('pinyin', [{ h: '明', p: 'míng' }]), 1);
const matches = EduGame.prototype._eqAnswer;
assert.equal(matches('1/2', '1'), false);
assert.equal(matches('1x', '1'), false);
assert.equal(matches('0.50', '0.5'), true);
assert.equal(matches('2*x', '2x', ['2*x']), true);
assert.equal(matches('-2', '-2'), true);
assert.equal(matches(' APPLE ', 'apple'), true);
console.log('Taxonomy import, filters, figures, pairs, legacy banks and grading passed.');
`, context);