/* ============================================
 * main.js — 界面导航 / 配置 / 题库管理 / 统计 / 结算
 * ============================================ */
'use strict';

// ---------------- 屏幕切换 ----------------
const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

function show(id) {
  $$('.screen').forEach(s => s.classList.add('hidden'));
  $('#screen-' + id).classList.remove('hidden');
}

// 通用导航按钮
$$('[data-nav]').forEach(b => b.onclick = () => {
  show(b.dataset.nav);
  if (b.dataset.nav === 'stats') renderStats();
  if (b.dataset.nav === 'bank') renderBankInfo();
});

// ---------------- 全屏切换 ----------------
function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else {
    (document.documentElement.requestFullscreen && document.documentElement.requestFullscreen() || Promise.resolve()).catch(() => {});
  }
}
window.toggleFullscreen = toggleFullscreen;
document.addEventListener('fullscreenchange', () => {
  $$('.fs-btn').forEach(b => b.textContent = document.fullscreenElement ? '⛶ 取消全屏' : '⛶ 全屏');
  setTimeout(() => { if (window.gameInstance) gameInstance._fitScale(); }, 60);
});
$$('.fs-btn').forEach(b => b.onclick = toggleFullscreen);

// ---------------- 分段选择器 ----------------
function segInit(id, onChange) {
  const box = $(id);
  box.querySelectorAll('button').forEach(b => b.onclick = () => {
    box.querySelectorAll('button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    if (onChange) onChange(b.dataset.v);
  });
}
const segVal = id => $(id).querySelector('.active').dataset.v;

// ---------------- 配置页 ----------------
const CFG = {
  subject: 'math', mode: 'solo', grade: 2, difficulty: 'all',
  zspeed: 1, ppower: 1, answer: 'choice', duration: 180,
};

function fillSubjects(selector, value) {
  const select = $(selector);
  Object.entries(names()).forEach(([subject, name]) => select.add(new Option(name, subject)));
  select.value = value;
}

function fillGrades(selector, subject, value, includeAll = false) {
  const select = $(selector);
  select.replaceChildren();
  if (includeAll) select.add(new Option('全部年级 / 册次', 'all'));
  const grades = subject === 'pinyin' ? [1, 2, 3, 4, 5, 6] : [...new Set([
    ...Object.keys(TAXONOMY_BANK.subjects[subject].grades).map(Number),
    ...QuestionEngine.custom.taxonomyQuestions.filter(question => question.subject === subject).map(question => question.grade),
  ])].sort((first, second) => first - second);
  grades.forEach(grade => select.add(new Option(QuestionEngine.gradeName(subject, grade), grade)));
  select.value = String(value);
  if (!select.value) select.selectedIndex = 0;
}

function updateQuestionCount() {
  const count = CFG.subject === 'pinyin' ? null : QuestionEngine.pool(CFG.subject, CFG.grade, CFG.difficulty).length;
  $('#row-difficulty').classList.toggle('hidden', CFG.subject === 'pinyin');
  $('#cfg-question-count').textContent = count === null ? '' : `当前可用 ${count} 题`;
  $('#btn-start').disabled = count === 0;
  $('#row-answer').style.display = 'none';
}

function updateConfigSubject() {
  CFG.subject = $('#cfg-subject').value;
  fillGrades('#cfg-grade', CFG.subject, CFG.grade);
  CFG.grade = Number($('#cfg-grade').value);
  updateQuestionCount();
}

fillSubjects('#cfg-subject', CFG.subject);
$('#cfg-subject').onchange = updateConfigSubject;
$('#cfg-grade').onchange = () => { CFG.grade = Number($('#cfg-grade').value); updateQuestionCount(); };
segInit('#cfg-difficulty', value => { CFG.difficulty = value; updateQuestionCount(); });
segInit('#cfg-mode', v => {
  CFG.mode = v;
  $('#mode-hint').textContent = v === 'solo'
    ? '单人生存：答题种植物、答对强化攻击，守住 5 行草坪！'
    : '双人对战：左屏玩家1（植物方）、右屏玩家2（僵尸方），同题竞速，快者获得战场优势！';
  updateQuestionCount();
});
segInit('#cfg-zspeed', v => { CFG.zspeed = +v; });
segInit('#cfg-ppower', v => { CFG.ppower = +v; });
segInit('#cfg-answer', v => { CFG.answer = v; });
segInit('#cfg-duration', v => { CFG.duration = +v; });

$('#btn-start').onclick = () => startGame();
updateConfigSubject();

function startGame() {
  QuestionEngine.config.difficulty = CFG.difficulty;
  if (CFG.subject !== 'pinyin' && !QuestionEngine.pool(CFG.subject, CFG.grade, CFG.difficulty).length) {
    alert('当前科目、年级和难度没有可用题目，请调整筛选。');
    return;
  }
  show('game');
  const opts = {
    mode: CFG.mode, subject: CFG.subject, grade: CFG.grade,
    zombieSpeedMul: CFG.zspeed, plantPowerMul: CFG.ppower,
    answerMode: CFG.answer, duration: CFG.duration,
    onFinish: showResult,
    onQuit: () => show('menu'),
  };
  gameInstance = new EduGame($('#game-root'), opts);
}
let gameInstance = null;

// ---------------- 结算报告 ----------------
function showResult(rep) {
  show('result');
  const box = $('#result-body');
  const winText = rep.mode === 'battle'
    ? (rep.win === 'p1' ? '🛡 玩家1（植物方）获胜！基地守住了！' : '🧟 玩家2（僵尸方）获胜！攻陷了基地！')
    : (rep.win ? '🎉 挑战成功！你守住了草坪！' : '😢 僵尸吃掉了你的脑子…再试一次！');
  const subjName = names()[rep.subject];

  let html = `<h2>📋 对局报告</h2>
    <p style="font-size:22px;margin:10px 0;"><b>${winText}</b></p>
    <p>科目：${subjName} · 年级 / 册次：${QuestionEngine.gradeName(rep.subject, rep.grade)} · 难度：${difficultyNames[CFG.difficulty]} · 时长：${Math.floor(rep.duration / 60)} 分 ${rep.duration % 60} 秒 · 击杀僵尸：${rep.kills}</p>`;

  if (rep.mode === 'battle' && rep.battle) {
    const b = rep.battle;
    html += `<table class="stat-table"><tr><th></th><th>玩家1 · 植物方</th><th>玩家2 · 僵尸方</th></tr>
      <tr><td><b>得分</b></td><td>${b.p1.score}</td><td>${b.p2.score}</td></tr>
      <tr><td><b>答题数</b></td><td>${b.p1.total}</td><td>${b.p2.total}</td></tr>
      <tr><td><b>正确率</b></td><td>${b.p1.acc}%</td><td>${b.p2.acc}%</td></tr>
      <tr><td><b>平均答题速度</b></td><td>${b.p1.avgT} 秒</td><td>${b.p2.avgT} 秒</td></tr>
      <tr><td><b>召唤单位</b></td><td>${b.p1.summons} 个植物</td><td>${b.p2.summons} 个僵尸</td></tr>
      <tr><td><b>基地剩余血量</b></td><td colspan="2">${b.baseHp} / 5</td></tr></table>`;
    html += `<p class="cfg-hint">速度更快的一方：${(b.p1.avgT && (!b.p2.avgT || b.p1.avgT <= b.p2.avgT)) ? '玩家1' : '玩家2'}（平均答题用时更短，获得的战场优势次数更多）</p>`;
  } else {
    html += `<p style="margin-top:12px;font-size:18px;">答题统计：共 <b>${rep.questions.total}</b> 题，正确 <b>${rep.questions.right}</b> 题，正确率 <span class="acc-big">${rep.questions.acc}%</span></p>`;
  }

  html += `<div class="btn-row">
    <button class="mbtn big" id="btn-again">🔄 再来一局</button>
    <button class="mbtn ghost" id="btn-home">🏠 返回主页</button>
  </div>`;
  box.innerHTML = html;
  $('#btn-again').onclick = () => startGame();
  $('#btn-home').onclick = () => show('menu');
}

// ---------------- 题库管理 ----------------
const difficultyNames = { all: '全部', basic: '基础', standard: '标准', challenge: '挑战' };
let bankSubject = 'math';
fillSubjects('#bank-subject', bankSubject);
fillGrades('#bank-grade', bankSubject, 'all', true);
$('#bank-subject').onchange = () => {
  bankSubject = $('#bank-subject').value;
  fillGrades('#bank-grade', bankSubject, 'all', true);
  renderBankInfo();
};
$('#bank-grade').onchange = renderBankInfo;
$('#bank-difficulty').onchange = renderBankInfo;

function renderBankInfo() {
  const c = QuestionEngine.customCount();
  const grade = $('#bank-grade').value;
  const difficulty = $('#bank-difficulty').value;
  const builtIn = TAXONOMY_BANK.questions.filter(question => question.subject === bankSubject);
  const filtered = builtIn.concat(QuestionEngine.custom.taxonomyQuestions.filter(question => question.subject === bankSubject))
    .filter(question => (grade === 'all' || question.grade === Number(grade)) && (difficulty === 'all' || question.difficulty === difficulty));
  $('#bank-count').textContent =
    `内置多学科题库 ${TAXONOMY_BANK.questions.length} 题 · ${names()[bankSubject]}内置 ${builtIn.length} 题 · 自定义 ${c[bankSubject]} 条 · 筛选 ${filtered.length} 题（可用于游戏 ${filtered.filter(question => question.type !== 'self' && !question.figureMissing).length} 题）`;
  const escape = value => QuestionEngine._escape(value);
  $('#bank-preview').innerHTML = bankSubject === 'pinyin' ? '<p class="cfg-hint">拼音使用内置拼读规则和汉字题库。</p>' :
    `<p class="cfg-hint">题目预览（前 20 题）</p><table class="stat-table"><tr><th>知识点 / 年级</th><th>题目</th><th>难度</th></tr>${filtered.slice(0, 20).map(question =>
      `<tr><td>${escape(question.kp)}<br>${escape(QuestionEngine.gradeName(bankSubject, question.grade))}</td><td>${escape(question.prompt)}${question.type === 'self' ? '（自评，不参与游戏）' : ''}${question.figureMissing ? '（源题图缺失，暂不出题）' : ''}</td><td>${difficultyNames[question.difficulty]}</td></tr>`).join('')}</table>`;
  const t = BANK_TEMPLATE[bankSubject] || { desc: '自定义题：提供 subject、grade、difficulty、type、prompt、answer；选择题使用 choices 和选项 key。', example: [{ id: 'custom-1', subject: bankSubject, grade: Number(Object.keys(TAXONOMY_BANK.subjects[bankSubject].grades)[0]), difficulty: 'basic', type: 'choice', prompt: '在此填写题目', choices: [{ key: 'A', text: '正确选项' }, { key: 'B', text: '干扰选项' }], answer: 'A', kp: '知识点' }] };
  $('#bank-template').textContent =
    `${t.desc}\n示例：\n` + JSON.stringify(t.example, null, 2) + '\n也支持 cn-math-taxonomy 原始题目数组；已有 topicId 可自动补全年级。';
}

$('#btn-bank-import').onclick = () => {
  try {
    const raw = $('#bank-text').value.trim();
    if (!raw) return alert('请先选择 JSON 文件或粘贴题库内容');
    const data = JSON.parse(raw);
    const n = QuestionEngine.importBank(bankSubject, data);
    alert(`✅ 导入成功！${names()[bankSubject]}题库新增 ${n} 条`);
    $('#bank-text').value = '';
    fillGrades('#bank-grade', bankSubject, $('#bank-grade').value, true);
    updateConfigSubject();
    renderBankInfo();
  } catch (e) {
    alert('❌ 导入失败：' + e.message);
  }
};
function names() { return QuestionEngine.subjectNames(); }

$('#btn-bank-clear').onclick = () => {
  if (confirm('确定清空' + names()[bankSubject] + '的自定义题库吗？')) {
    QuestionEngine.clearCustom(bankSubject);
    fillGrades('#bank-grade', bankSubject, $('#bank-grade').value, true);
    updateConfigSubject();
    renderBankInfo();
  }
};

$('#bank-file').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => { $('#bank-text').value = reader.result; };
  reader.readAsText(f, 'utf-8');
};

// ---------------- 学习统计 ----------------
function renderStats() {
  const box = $('#stats-body');
  const rep = StatStore.report();
  if (!rep.total) {
    box.innerHTML = '<h2>📊 学习统计</h2><p style="margin:16px 0;color:#888;">还没有答题记录，快去玩一局吧！</p><div class="btn-row"><button class="mbtn ghost" data-nav2="menu">返回</button></div>';
    bindBack(box); return;
  }
  let html = `<h2>📊 学习统计</h2>
    <p style="margin:12px 0;">累计答题 <b>${rep.total}</b> 次 · 总正确率 <span class="acc-big">${rep.acc}%</span></p>`;
  if (rep.weak.length) {
    html += `<p><b>⚠️ 薄弱知识点（正确率 &lt; 70%）：</b></p><div>${rep.weak.map(w => `<span class="weak-tag">${w.kp}（${w.acc}%）</span>`).join('')}</div>`;
  } else {
    html += '<p>✅ 暂无明显薄弱知识点，继续加油！</p>';
  }
  html += `<table class="stat-table"><tr><th>知识点</th><th>答题数</th><th>正确率</th><th>平均用时</th></tr>`;
  rep.kps.forEach(k => {
    html += `<tr><td>${k.kp}</td><td>${k.total}</td><td>${k.acc}%</td><td>${k.avgT} 秒</td></tr>`;
  });
  html += `</table><div class="btn-row">
    <button class="mbtn ghost" id="btn-stats-clear">🗑 清空统计数据</button>
    <button class="mbtn ghost" data-nav2="menu">返回</button></div>`;
  box.innerHTML = html;
  bindBack(box);
  $('#btn-stats-clear').onclick = () => { if (confirm('确定清空所有学习统计数据吗？')) { StatStore.clear(); renderStats(); } };
}
function bindBack(box) {
  box.querySelectorAll('[data-nav2]').forEach(b => b.onclick = () => show(b.dataset.nav2));
}

// ---------------- 初始化 ----------------
renderBankInfo();
show('menu');
