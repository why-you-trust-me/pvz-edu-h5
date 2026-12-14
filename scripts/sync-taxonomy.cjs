const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const source = path.resolve(process.argv[2] || path.join(__dirname, '../../cn-math-taxonomy'));
const target = path.resolve(__dirname, '..');
const read = file => JSON.parse(fs.readFileSync(path.join(source, 'data', file), 'utf8'));
const topics = new Map(read('topics.json').map(topic => [topic.id, topic]));
const manifest = read('questions/index.json');
const names = { math: '数学', chinese: '语文', english: '英语', physics: '物理', chemistry: '化学', biology: '生物', history: '历史', geography: '地理', morality: '道德与法治', science: '科学', politics: '思想政治', ai_literacy: '人工智能素养' };
const primary = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级'];
const subjects = {};
const questions = [];
const seen = new Set();

for (const [subject, entry] of Object.entries(manifest.subjects)) {
  const items = read('questions/' + entry.file);
  assert.equal(items.length, entry.count, subject + ' 题量与清单不一致');
  const grades = {};
  for (const question of items) {
    const topic = topics.get(question.topicId);
    assert.ok(topic, question.id + ' 找不到知识点');
    assert.ok(!seen.has(question.id), question.id + ' 题号重复');
    seen.add(question.id);
    assert.ok(['choice', 'numeric', 'short', 'self'].includes(question.type), question.id + ' 未知题型');
    assert.ok(question.prompt && question.answer !== undefined, question.id + ' 缺少题目或答案');
    if (question.type === 'choice') {
      assert.ok(question.choices?.length >= 2, question.id + ' 选项不足');
      assert.ok(question.choices.some(choice => choice.key === question.answer), question.id + ' 答案不在选项中');
    }
    const grade = topic.grade;
    const chapterPrefix = topic.chapter.split(/\s/)[0];
    grades[grade] = primary[grade - 1] || chapterPrefix;
    const item = { ...question, subject, grade, kp: topic.name, chapter: topic.chapter };
    if (typeof item.figure === 'string' && !item.figure.trim().startsWith('<svg')) {
      const imagePath = path.resolve(source, item.figure.replace(/^\/+/, ''));
      const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' }[path.extname(imagePath)];
      item.sourceFigure = item.figure;
      if (imagePath.startsWith(source + path.sep) && mime && fs.existsSync(imagePath)) {
        item.figure = 'data:' + mime + ';base64,' + fs.readFileSync(imagePath).toString('base64');
      } else {
        item.figure = '';
        item.figureMissing = true;
      }
    }
    questions.push(item);
  }
  subjects[subject] = { name: names[subject], grades, count: items.length };
}

assert.equal(questions.length, manifest.total, '总题量与清单不一致');
const payload = { subjects, questions };
fs.writeFileSync(path.join(target, 'js/taxonomy-bank.js'), "'use strict';\nconst TAXONOMY_BANK = " + JSON.stringify(payload).replace(/</g, '\\u003c') + ';\n');
fs.mkdirSync(path.join(target, 'data'), { recursive: true });
fs.copyFileSync(path.join(source, 'LICENSE'), path.join(target, 'data/TAXONOMY-LICENSE.txt'));
console.log('已同步 ' + questions.length + ' 题，' + Object.keys(subjects).length + ' 个学科。');
console.log('自评题（保留但不参与自动判分）：' + questions.filter(question => question.type === 'self').length);
console.log('缺少本地题图（保留但暂不出题）：' + questions.filter(question => question.figureMissing).length);