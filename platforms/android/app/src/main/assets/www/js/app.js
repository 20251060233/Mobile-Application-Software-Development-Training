/* ================================================================
 * app.js  ——  主控制层（胶水代码）
 *
 * 职责：
 *   1) 底部 tab bar 切换四个页面
 *   2) 切换时更新顶部标题
 *   3) 首页统计渲染（笔记总数 + 本月新增 + 最近阅读）
 *   4) 把 switchPage 暴露到 window 上，供 b-list.js 跨模块调用
 * ================================================================ */

const PAGE_TITLE_MAP = {
  'page-home':   '📚 阅读笔记',
  'page-input':  '✍️ 新增笔记',
  'page-list':   '📋 我的笔记',
  'page-detail': 'ℹ️ 笔记详情'
};

/* ---------- Tab Bar 切换 ---------- */
function initTabBar() {
  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const target = this.dataset.target;
      switchPage(target);
    });
  });
}

/* 核心切换函数：隐藏所有 .page → 显示目标 → 高亮 tab → 更新标题 */
function switchPage(targetId) {
  // 隐藏所有页面
  document.querySelectorAll('.page').forEach(p => p.classList.add('d-none'));
  // 显示目标
  const target = document.getElementById(targetId);
  if (target) {
    target.classList.remove('d-none');
  }

  // tab bar 高亮（详情页没有 tab，跳过）
  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    if (btn.hidden) return;
    btn.classList.toggle('active', btn.dataset.target === targetId);
  });

  // 更新顶部标题
  document.getElementById('pageTitle').textContent = PAGE_TITLE_MAP[targetId] || '阅读笔记';

  // 切到列表页时刷新（避免 A 新增后 B 不刷新）
  if (targetId === 'page-list' && typeof renderList === 'function') {
    currentKeyword = document.getElementById('searchInput').value;
    renderList();
  }

  // 切到首页时刷新统计
  if (targetId === 'page-home') {
    renderHome();
  }
}

// 暴露到 window，让 b-list.js 里也能调
window.switchPage = switchPage;

/* ---------- 首页统计渲染 ---------- */
function renderHome() {
  const list = getAllNotes();
  document.getElementById('statTotal').textContent = list.length;

  // 本月新增
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthCount = list.filter(function (n) {
    const t = n.createdAt ? new Date(n.createdAt) : new Date(n.date || 0);
    return t >= monthStart;
  }).length;
  document.getElementById('statMonth').textContent = monthCount;

  // 最近阅读（按 createdAt 倒序取前 3 条）
  const recent = [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3);
  const recentList = document.getElementById('recentList');
  const recentEmpty = document.getElementById('recentEmpty');

  if (recent.length === 0) {
    recentList.innerHTML = '';
    recentList.classList.add('d-none');
    recentEmpty.classList.remove('d-none');
    return;
  }
  recentList.classList.remove('d-none');
  recentEmpty.classList.add('d-none');

  recentList.innerHTML = recent.map(function (n) {
    return `
      <div class="list-group-item d-flex gap-2 align-items-center">
        ${n.imgBase64 ? `<img src="${n.imgBase64}" class="rounded" style="width:40px;height:40px;object-fit:cover;flex-shrink:0" alt="">` : ''}
        <div class="flex-grow-1" style="min-width:0">
          <div class="fw-bold text-truncate">${escapeHtml(n.bookName)}</div>
          <div class="small text-muted text-truncate">${escapeHtml(n.author || '')} · ${escapeHtml(n.date || '')}</div>
        </div>
        <button class="btn btn-sm btn-outline-primary" onclick="window.switchPage('page-list'); setTimeout(renderList,0)">查看</button>
      </div>
    `;
  }).join('');
}

/* ---------- 初始化 ---------- */
function initApp() {
  initTabBar();
  renderHome();
}

document.addEventListener('deviceready', initApp, false);
document.addEventListener('DOMContentLoaded', initApp, false);

/* 跨模块 escapeHtml 兜底（b-list.js 也定义了一份，不影响，独立作用域） */
function escapeHtml(s) {
  if (!s) return '';
  const div = document.createElement('div');
  div.textContent = String(s);
  return div.innerHTML;
}
