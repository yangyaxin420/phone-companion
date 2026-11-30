/* ==================== 10. 记账 ==================== */
let expType = 'expense';
let expenseActiveTab = 'expense';
const EXPENSE_CATS = ['餐饮','交通','购物','娱乐','学习','日用','通讯','其他'];
const INCOME_CATS = ['生活费','兼职','红包','理财','报销','其他收入'];

/* ---------- 存款：配置与计算 ---------- */
const EXP_SAVINGS_KEY = 'expense_savings';
let expViewMonth = expMonthKey(new Date());

function expMonthKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}
function expMonthDate(key) {
  const p = String(key).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, 1);
}
function expRound2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}
function fmtMoney(n) {
  const v = expRound2(n);
  return (v < 0 ? '-¥' : '¥') + Math.abs(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtMoneyShort(n) {
  return (n < 0 ? '-¥' : '¥') + Math.abs(Math.round(n)).toLocaleString('zh-CN');
}

function getExpSavings() {
  try {
    const s = JSON.parse(localStorage.getItem(EXP_SAVINGS_KEY) || '{}') || {};
    return {
      base: Number(s.base) || 0,
      offsetNet: Number(s.offsetNet) || 0,
      // 固定不能花的金额；旧数据只有 lockedPct，读取时会折算成固定金额并保存
      lockedAmount: s.lockedAmount == null ? null : Math.max(0, Number(s.lockedAmount) || 0),
      lockedPct: s.lockedPct == null ? 30 : Math.max(0, Math.min(100, Number(s.lockedPct))),
      goal: Number(s.goal) || 0,
      configured: !!s.configured
    };
  } catch (e) {
    return { base: 0, offsetNet: 0, lockedAmount: null, lockedPct: 30, goal: 0, configured: false };
  }
}
function saveExpSavings(cfg) {
  localStorage.setItem(EXP_SAVINGS_KEY, JSON.stringify(cfg));
}
function expNet(records) {
  return records.reduce(function(s, r) {
    return s + (r.type === 'income' ? Number(r.amount) || 0 : -(Number(r.amount) || 0));
  }, 0);
}
/* 存款总额 = 设定的当前存款 + 设定之后记账产生的净变动 */
function getSavingsSnapshot() {
  const cfg = getExpSavings();
  const net = expRound2(expNet(getExpRecords()));
  const total = expRound2(cfg.base + net - cfg.offsetNet);
  let locked;
  if (cfg.lockedAmount == null) {
    // 兼容旧版按比例锁定的数据：折算成固定金额并落盘，之后不再随存款浮动
    locked = expRound2(total > 0 ? total * cfg.lockedPct / 100 : 0);
    if (cfg.configured) {
      cfg.lockedAmount = locked;
      try { saveExpSavings(cfg); } catch (e) {}
    }
  } else {
    locked = expRound2(cfg.lockedAmount);
  }
  const available = expRound2(total - locked);
  const goal = expRound2(cfg.goal);
  const progress = goal > 0 ? Math.max(0, Math.min(100, total / goal * 100)) : 0;
  const remain = goal > 0 ? Math.max(0, expRound2(goal - total)) : 0;
  return { cfg: cfg, net: net, total: total, locked: locked, available: available, goal: goal, progress: progress, remain: remain };
}

function renderSavingsStrip() {
  const el = document.getElementById('expSavingsStrip');
  if (!el) return;
  const s = getSavingsSnapshot();
  if (!s.cfg.configured) {
    el.innerHTML = '<span class="ess-empty">💰 设置存款，开始记录你的存钱目标</span><span class="ess-right">去设置 ›</span>';
    return;
  }
  el.innerHTML = '<span>存款 <b>' + fmtMoney(s.total) + '</b></span>' +
    '<span class="ess-right">可用 ' + fmtMoney(s.available) + '</span>';
}

function openSavingsFromStrip() {
  switchExpenseTab('stats');
  if (!getExpSavings().configured) openSavingsSettings();
}

function renderSavingsCard() {
  const card = document.getElementById('savingsCard');
  if (!card) return;
  const s = getSavingsSnapshot();
  if (!s.cfg.configured) {
    card.innerHTML = '<div class="sc-head"><span>我的存款</span></div>' +
      '<div class="sc-empty"><div class="t">还没有设置存款和存钱目标</div>' +
      '<button class="sc-set" onclick="openSavingsSettings()">现在设置</button></div>';
    return;
  }
  let goalHtml = '';
  if (s.goal > 0) {
    goalHtml = '<div class="sc-goal">' +
      '<div class="sc-goal-top"><span>存钱目标 <b>' + fmtMoney(s.goal) + '</b></span><span>' + s.progress.toFixed(0) + '%</span></div>' +
      '<div class="sc-bar"><i style="width:' + s.progress.toFixed(1) + '%"></i></div>' +
      '<div class="sc-goal-bottom"><span>' + (s.remain > 0 ? '还差 ' + fmtMoney(s.remain) : '目标已达成 🎉') + '</span>' +
      '<span>锁定 ' + fmtMoney(s.locked) + '</span></div></div>';
  } else {
    goalHtml = '<div class="sc-goal"><div class="sc-goal-bottom"><span>还没设存钱目标</span>' +
      '<span>锁定 ' + fmtMoney(s.locked) + '</span></div></div>';
  }
  card.innerHTML =
    '<div class="sc-head"><span>我的存款</span><button class="sc-set" onclick="openSavingsSettings()">⚙ 设置</button></div>' +
    '<div class="sc-total">' + fmtMoney(s.total) + '</div>' +
    '<div class="sc-sub">存款总额 · 随记账自动增减</div>' +
    '<div class="sc-split">' +
      '<div class="sc-cell locked"><div class="k">固定不能花</div><div class="v">' + fmtMoney(s.locked) + '</div></div>' +
      '<div class="sc-cell avail"><div class="k">可用余额</div><div class="v' + (s.available < 0 ? ' neg' : '') + '">' + fmtMoney(s.available) + '</div></div>' +
    '</div>' + goalHtml;
}

function openSavingsSettings() {
  const box = document.getElementById('savingsSettings');
  if (!box) return;
  const s = getSavingsSnapshot();
  document.getElementById('svBase').value = s.cfg.configured ? s.total.toFixed(2) : '';
  document.getElementById('svLocked').value = s.cfg.configured ? s.locked : '';
  document.getElementById('svGoal').value = s.goal > 0 ? s.goal : '';
  box.style.display = 'block';
  if (box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function closeSavingsSettings() {
  const box = document.getElementById('savingsSettings');
  if (box) box.style.display = 'none';
}
function saveSavingsSettings() {
  const base = parseFloat(document.getElementById('svBase').value);
  const locked = parseFloat(document.getElementById('svLocked').value || '0');
  const goal = parseFloat(document.getElementById('svGoal').value || '0');
  if (!isFinite(base) || base < 0) { alert('请输入有效的当前存款金额'); return; }
  if (!isFinite(locked) || locked < 0) { alert('固定不能花的金额请填 0 或正数'); return; }
  if (!isFinite(goal) || goal < 0) { alert('存钱目标请填 0 或正数'); return; }
  saveExpSavings({
    base: expRound2(base),
    offsetNet: expRound2(expNet(getExpRecords())),
    lockedAmount: expRound2(locked),
    goal: expRound2(goal),
    configured: true
  });
  closeSavingsSettings();
  renderSavingsCard();
  renderSavingsStrip();
  if (expenseActiveTab === 'stats') renderExpenseStats();
}

/* ---------- 页面与列表 ---------- */
function renderExpense() {
  renderSavingsStrip();
  if (typeof renderExpenseList === 'function') renderExpenseList(expType);
}

function expSetType(type) {
  expType = type;
  renderExpenseCats();
}

function switchExpenseTab(tab) {
  expenseActiveTab = tab;
  document.querySelectorAll('.expense-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelector('.expense-tab[data-tab="' + tab + '"]').classList.add('active');
  const form = document.querySelector('#page-expense .expense-form');
  const strip = document.getElementById('expSavingsStrip');
  if (tab === 'stats') {
    // 统计页专看数据，收起记账表单和顶部存款条
    if (form) form.style.display = 'none';
    if (strip) strip.style.display = 'none';
    document.getElementById('expenseListArea').style.display = 'none';
    document.getElementById('expenseStatsArea').style.display = 'block';
    renderExpenseStats();
  } else {
    if (form) form.style.display = 'block';
    if (strip) strip.style.display = 'flex';
    document.getElementById('expenseListArea').style.display = 'block';
    document.getElementById('expenseStatsArea').style.display = 'none';
    // 切换类型时也更新表单的分类按钮
    expSetType(tab);
    renderExpenseList(tab);
    renderSavingsStrip();
  }
}

function switchStatsTab(tab) {
  document.querySelectorAll('.expense-stats-tab').forEach(function(t) { t.classList.remove('active'); });
  document.querySelector('.expense-stats-tab[data-stab="' + tab + '"]').classList.add('active');
  renderExpenseStats();
}

function renderExpenseList(type) {
  const records = getExpRecords();
  const filtered = records.filter(function(r) { return type === 'income' ? r.type === 'income' : r.type !== 'income'; });
  if (filtered.length === 0) {
    document.getElementById('expDetailList').innerHTML = '<div style="text-align:center;color:#ccc;padding:40px;font-size:13px;">还没有' + (type==='income'?'收入':'支出') + '记录</div>';
    return;
  }
  const sorted = [...filtered].sort(function(a,b) { return (a.date||'') > (b.date||'') ? -1 : 1; });
  const groups = {};
  sorted.forEach(function(r) {
    if (!groups[r.date]) groups[r.date] = [];
    groups[r.date].push(r);
  });
  let h = '';
  Object.keys(groups).forEach(function(date) {
    const items = groups[date];
    h += '<div class="expense-date-group">' + escHtml(date) + '</div>';
    items.forEach(function(r) {
      h += '<div class="expense-detail-item">' +
        '<div class="edi-left"><span class="edi-cat">' + escHtml(r.category) + '</span>' +
        (r.note ? '<span class="edi-note">' + escHtml(r.note) + '</span>' : '') + '</div>' +
        '<div><span class="edi-amount ' + r.type + '">' + (r.type==='income'?'+':'-') + r.amount.toFixed(2) + '</span>' +
        '<span class="edi-del" onclick="delExpense(\'' + r.id + '\')">✕</span></div></div>';
    });
    const dayTotal = items.reduce(function(s,r) { return s + r.amount; }, 0);
    h += '<div style="font-size:11px;color:#999;text-align:right;padding:2px 8px 8px;border-bottom:1px solid #f0f0f0;">小计：' + dayTotal.toFixed(2) + '</div>';
  });
  document.getElementById('expDetailList').innerHTML = h;
}

function expEarliestMonth() {
  const records = getExpRecords();
  let min = null;
  records.forEach(function(r) {
    if (!r.date) return;
    const k = String(r.date).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(k) && (!min || k < min)) min = k;
  });
  if (min) return expMonthDate(min);
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function expShiftMonth(delta) {
  const d = expMonthDate(expViewMonth);
  d.setMonth(d.getMonth() + delta);
  const now = new Date();
  const cur = new Date(now.getFullYear(), now.getMonth(), 1);
  const earliest = expEarliestMonth();
  if (d > cur || d < earliest) return;
  expViewMonth = expMonthKey(d);
  renderExpenseStats();
}

function expSetMonth(key) {
  if (!/^\d{4}-\d{2}$/.test(key)) return;
  expViewMonth = key;
  renderExpenseStats();
}

function renderExpenseStats() {
  const records = getExpRecords();
  const monthPrefix = expViewMonth;
  const monthRecs = records.filter(function(r) { return r.date && r.date.startsWith(monthPrefix); });
  const expenseRecs = monthRecs.filter(function(r) { return r.type !== 'income'; });
  const totalExpense = expenseRecs.reduce(function(s,r) { return s + r.amount; }, 0);
  const totalIncome = monthRecs.filter(function(r) { return r.type === 'income'; }).reduce(function(s,r) { return s + r.amount; }, 0);

  const d = expMonthDate(monthPrefix);
  const label = d.getFullYear() + '年' + (d.getMonth() + 1) + '月';
  const labelEl = document.getElementById('expMonthLabel');
  if (labelEl) labelEl.textContent = label;

  const now = new Date();
  const isCur = monthPrefix === expMonthKey(now);
  const nextBtn = document.getElementById('expMonthNext');
  if (nextBtn) nextBtn.disabled = isCur;
  const prevBtn = document.getElementById('expMonthPrev');
  if (prevBtn) prevBtn.disabled = monthPrefix <= expMonthKey(expEarliestMonth());

  document.getElementById('expSummary').innerHTML =
    '<div class="expense-summary-item"><div class="amount expense">' + (totalExpense > 0 ? '-' + totalExpense.toFixed(2) : '0.00') + '</div><div class="label">支出</div></div>' +
    '<div class="expense-summary-item"><div class="amount income">' + (totalIncome > 0 ? '+' + totalIncome.toFixed(2) : '0.00') + '</div><div class="label">收入</div></div>' +
    '<div class="expense-summary-item"><div class="amount">' + (totalIncome - totalExpense).toFixed(2) + '</div><div class="label">结余</div></div>';

  const meta = document.getElementById('expMonthMeta');
  if (meta) {
    if (expenseRecs.length === 0) {
      meta.textContent = '这个月还没有支出记录';
    } else {
      const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const elapsed = isCur ? Math.min(now.getDate(), daysInMonth) : daysInMonth;
      const avg = totalExpense / Math.max(1, elapsed);
      meta.textContent = '共 ' + expenseRecs.length + ' 笔支出 · 日均 ' + fmtMoney(avg);
    }
  }

  renderMonthlyTrend();
  renderExpensePieChart();
  renderSavingsCard();
  renderSavingsStrip();
}

function renderMonthlyTrend() {
  const el = document.getElementById('expMonthlyList');
  if (!el) return;
  const end = expMonthDate(expViewMonth);
  const records = getExpRecords();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1);
    const key = expMonthKey(d);
    const total = records.filter(function(r) {
      return r.type !== 'income' && r.date && r.date.startsWith(key);
    }).reduce(function(s, r) { return s + r.amount; }, 0);
    months.push({ key: key, label: (d.getMonth() + 1) + '月', total: total });
  }
  const max = Math.max(1, ...months.map(function(m) { return m.total; }));
  let h = '<div class="em-title"><span>每月花费</span><span>近 6 个月</span></div>';
  months.forEach(function(m) {
    const on = m.key === expViewMonth;
    const w = m.total > 0 ? Math.max(3, m.total / max * 100) : 0;
    h += '<div class="em-row' + (on ? ' on' : '') + '" onclick="expSetMonth(\'' + m.key + '\')">' +
      '<span class="m">' + m.label + '</span>' +
      '<span class="bar"><i class="' + (on ? 'on' : '') + '" style="width:' + w.toFixed(1) + '%"></i></span>' +
      '<span class="amt">' + (m.total > 0 ? fmtMoneyShort(m.total) : '—') + '</span>' +
      '</div>';
  });
  el.innerHTML = h;
}

function renderExpensePieChart() {
  const canvas = document.getElementById('expChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const records = getExpRecords();
  const monthRecs = records.filter(function(r) { return r.date && r.date.startsWith(expViewMonth); });
  const statsType = document.querySelector('.expense-stats-tab.active')?.dataset?.stab || 'expense';
  const filtered = monthRecs.filter(function(r) { return statsType === 'income' ? r.type === 'income' : r.type !== 'income'; });
  if (filtered.length === 0) {
    ctx.fillStyle = '#ccc'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('暂无数据', w/2, h/2);
    return;
  }
  const catTotals = {};
  filtered.forEach(function(r) { if (!catTotals[r.category]) catTotals[r.category] = 0; catTotals[r.category] += r.amount; });
  const cats = Object.keys(catTotals);
  const total = filtered.reduce(function(s,r) { return s + r.amount; }, 0);
  const pieColors = ['#e76f51','#f4a261','#e9c46a','#2a9d8f','#264653','#a855f7','#ec4899','#f97316','#06b6d4','#84cc16'];
  var cx = 70, cy = 90, radius = 65;
  var angle = -Math.PI / 2;
  cats.forEach(function(cat, i) {
    var slice = (catTotals[cat] / total) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = pieColors[i % pieColors.length];
    ctx.fill();
    angle += slice;
  });
  var lx = 150, ly = 8;
  cats.forEach(function(cat, i) {
    ctx.fillStyle = pieColors[i % pieColors.length];
    ctx.fillRect(lx, ly + i * 18, 12, 12);
    ctx.fillStyle = '#555';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    var pct = (catTotals[cat] / total * 100).toFixed(0);
    ctx.fillText(cat + ' ' + catTotals[cat].toFixed(0) + '元 (' + pct + '%)', lx + 16, ly + i * 18 + 10);
  });
}

function renderExpenseCats() {
  const grid = document.getElementById('expCatGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const cats = expType === 'expense' ? EXPENSE_CATS : INCOME_CATS;
  cats.forEach(function(c) {
    const btn = document.createElement('button');
    btn.className = 'expense-cat-btn' + (c === '其他' ? ' selected' : '');
    btn.textContent = c;
    btn.onclick = function() {
      grid.querySelectorAll('.expense-cat-btn').forEach(function(b) { b.classList.remove('selected'); });
      btn.classList.add('selected');
    };
    grid.appendChild(btn);
  });
  renderSavingsStrip();
}

function addExpense() {
  const amount = parseFloat(document.getElementById('expAmount').value);
  if (!amount || amount <= 0) { alert('请输入有效金额'); return; }
  const date = document.getElementById('expDate').value || new Date().toISOString().split('T')[0];
  const recordType = expType; // 直接用当前选中的类型
  const selectedCat = document.getElementById('expCatGrid').querySelector('.expense-cat-btn.selected');
  const category = selectedCat ? selectedCat.textContent : '其他';
  const note = document.getElementById('expNote').value.trim();

  // 固定存款保护：花超可用余额时提醒（不阻止记录）
  if (recordType !== 'income') {
    const s = getSavingsSnapshot();
    if (s.cfg.configured) {
      if (s.available >= 0 && amount > s.available) {
        if (!confirm('这笔 ' + fmtMoney(amount) + ' 会动用固定存款。\n\n可用余额：' + fmtMoney(s.available) + '\n固定不能花：' + fmtMoney(s.locked) + '\n\n确定要记吗？')) return;
      } else if (s.available < 0) {
        if (!confirm('可用余额已经是 ' + fmtMoney(s.available) + '，这笔支出会继续动用固定存款。\n\n确定要记吗？')) return;
      }
    }
  }

  const records = getExpRecords();
  records.push({ id: Date.now() + '_' + Math.random().toString(36).slice(2,6), amount, type: recordType, category, note, date });
  saveExpRecords(records);
  document.getElementById('expAmount').value = '';
  document.getElementById('expNote').value = '';
  renderExpense();
  addChatSystem('💰 已记录' + (recordType==='expense'?'支出':'收入') + '：' + category + ' ' + amount.toFixed(2) + '元' + (note?' ('+note+')':''));
}

function getExpRecords() { try { var r = JSON.parse(localStorage.getItem('expense_records')) || []; var changed = false; r.forEach(function(rec, i) { if (!rec.id) { rec.id = Date.now() + '_' + Math.random().toString(36).slice(2,8); changed = true; } }); if (changed) localStorage.setItem('expense_records', JSON.stringify(r)); return r; } catch(e) { return []; } }
function saveExpRecords(v) { localStorage.setItem('expense_records', JSON.stringify(v)); }

function delExpense(id) {
  var records = getExpRecords();
  records = records.filter(function(r) { return r.id !== id; });
  saveExpRecords(records);
  renderExpense();
  if (expenseActiveTab === 'stats') renderExpenseStats();
}

function exportExpense() {
  const records = getExpRecords();
  const blob = new Blob([JSON.stringify(records, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = '记账数据_' + new Date().toISOString().split('T')[0] + '.json';
  a.click(); URL.revokeObjectURL(url);
}

function clearAllExpense() {
  if (!confirm('确认清空所有记账数据？删除后不可恢复。建议先导出备份。')) return;
  if (!confirm('真的全部删除？')) return;
  saveExpRecords([]);
  // 清空后净变动归零，存款回到你设定的基数
  const cfg = getExpSavings();
  if (cfg.configured) { cfg.offsetNet = 0; saveExpSavings(cfg); }
  expViewMonth = expMonthKey(new Date());
  renderExpense();
  if (expenseActiveTab === 'stats') renderExpenseStats();
  addChatSystem('🗑 所有记账数据已清空');
}

function importExpense(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data)) { alert('文件格式不对，请选择正确的记账数据文件'); return; }
      const existing = getExpRecords();
      const merged = [...data, ...existing];
      saveExpRecords(merged);
      // 导入的是历史数据，不应改变当前存款：把基线对齐到导入后的净额
      const cfg = getExpSavings();
      if (cfg.configured) { cfg.offsetNet = expRound2(expNet(merged)); saveExpSavings(cfg); }
      renderExpense();
      if (expenseActiveTab === 'stats') renderExpenseStats();
      addChatSystem('✅ 已导入 ' + data.length + ' 条记账数据');
    } catch(err) {
      alert('导入失败：' + err.message);
    }
  };
  reader.readAsText(file);
}
