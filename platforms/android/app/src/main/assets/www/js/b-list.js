/* ================================================================
 * b-list.js  ——  同学 B 负责的【浏览与检索模块】
 *
 * 本模块职责（报告"实现部分"可直接引用）：
 *   1) 从 localStorage 读取全部笔记数组
 *   2) 用 Array.filter() 实现关键词搜索（书名/作者/摘抄/感悟）
 *   3) 用标签胶囊按钮实现分类筛选
 *   4) 循环渲染笔记卡片（HTML 字符串拼接 + innerHTML）
 *   5) 点击卡片跳转详情页，完整渲染笔记
 *   6) 长按 / 按钮删除笔记（带确认弹窗）
 * ================================================================ */

// 当前筛选状态（模块级变量，页面切换回来不丢）
let currentKeyword = '';
let currentTag = '全部';
let noteListCache = [];  // 本地缓存，避免每次渲染都重新读 localStorage

/* ---------- 初始化入口 ---------- */
function initListModule() {
  bindSearchInput();
  bindTagFilter();
  bindBackButton();
  renderList();
}

/* ---------- 渲染笔记卡片列表 ---------- */
function renderList() {
  noteListCache = getAllNotes();

  // ====== 先筛选：搜索词 + 标签 ======
  let filtered = noteListCache;

  if (currentKeyword.trim()) {
    const kw = currentKeyword.trim().toLowerCase();
    filtered = filtered.filter(function (n) {
      return (
        (n.bookName || '').toLowerCase().includes(kw) ||
        (n.author || '').toLowerCase().includes(kw) ||
        (n.excerpt || '').toLowerCase().includes(kw) ||
        (n.feeling || '').toLowerCase().includes(kw) ||
        (n.tag || '').toLowerCase().includes(kw)
      );
    });
  }

  if (currentTag !== '全部') {
    filtered = filtered.filter(n => n.tag === currentTag);
  }

  // 按创建时间倒序（最新的在最前）
  filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  // ====== 渲染 ======
  const container = document.getElementById('noteCardList');
  const empty = document.getElementById('listEmpty');

  if (filtered.length === 0) {
    container.innerHTML = '';
    empty.classList.remove('d-none');
    return;
  }
  empty.classList.add('d-none');

  container.innerHTML = filtered.map(function (n) {
    return `
      <div class="card note-card" data-id="${n.id}">
        <div class="card-body d-flex gap-3" style="align-items:flex-start">
          ${n.imgBase64 ? `<img src="${n.imgBase64}" class="rounded" style="width:60px;height:60px;object-fit:cover;flex-shrink:0" alt="">` : ''}
          <div class="flex-grow-1" style="min-width:0">
            <div class="d-flex justify-content-between gap-2">
              <div class="card-title text-truncate mb-0">${escapeHtml(n.bookName)}</div>
              <span class="tag-badge flex-shrink-0">${escapeHtml(n.tag || '')}</span>
            </div>
            <div class="text-muted small mb-1">
              ${escapeHtml(n.author || '佚名')} · ${escapeHtml(n.date || '')}
              ${n.rating ? ' <span style="color:#f59e0b">' + '★'.repeat(n.rating) + '</span>' : ''}
              ${n.status ? ' <span class="badge bg-secondary">' + escapeHtml(n.status) + '</span>' : ''}
            </div>
            <div class="text-truncate small text-secondary mb-1">${escapeHtml(n.excerpt || n.feeling || '（无内容）')}</div>
            <button class="btn btn-sm btn-outline-danger delete-btn" data-id="${n.id}">🗑 删除</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  // 卡片点击 → 详情
  container.querySelectorAll('.note-card').forEach(function (card) {
    card.addEventListener('click', function (e) {
      // 点删除按钮不触发跳转
      if (e.target.closest('.delete-btn')) return;
      openDetail(this.dataset.id);
    });
  });

  // 删除按钮
  container.querySelectorAll('.delete-btn').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const id = this.dataset.id;
      if (confirm('确定要删除这条笔记吗？')) {
        deleteNoteById(id);
        toast('🗑 已删除', 'success');
        renderList();  // 删完立即刷新
      }
    });
  });
}

/* ---------- 搜索框：防抖监听 input 事件 ----------
 * 为什么防抖？用户每敲一个字母就 filter 一次太频繁，
 * 300ms 后没新输入才执行，体验更流畅。
 */
function bindSearchInput() {
  const input = document.getElementById('searchInput');
  let timer = null;
  input.addEventListener('input', function () {
    clearTimeout(timer);
    const kw = this.value;
    timer = setTimeout(function () {
      currentKeyword = kw;
      renderList();
    }, 300);
  });
}

/* ---------- 标签筛选胶囊 ---------- */
function bindTagFilter() {
  const bar = document.getElementById('tagFilterBar');
  // 硬编码 + 从已有笔记里收集自定义标签
  const baseTags = ['全部', '文学', '计算机', '历史', '哲学', '小说', '科技', '其他'];
  const existing = new Set(noteListCache.map(n => n.tag).filter(Boolean));
  const allTags = [...new Set([...baseTags, ...existing])];

  bar.innerHTML = allTags.map(function (t) {
    const active = t === currentTag ? ' active' : '';
    return `<button class="tag-chip${active}" data-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`;
  }).join('');

  bar.querySelectorAll('.tag-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      currentTag = this.dataset.tag;
      bindTagFilter();   // 重新渲染胶囊（刷新 active 状态）
      renderList();      // 刷新卡片
    });
  });
}

/* ---------- 详情页 ---------- */
function openDetail(id) {
  const note = getNoteById(id);
  if (!note) { toast('笔记不存在', 'error'); switchPage('page-list'); return; }

  const html = `
    <button class="btn btn-sm btn-outline-danger float-end" id="btnDeleteDetail">🗑 删除</button>
    <h4 class="fw-bold">${escapeHtml(note.bookName)}</h4>
    <div class="text-muted small mb-2">
      ${escapeHtml(note.author || '佚名')} · ${escapeHtml(note.date || '')}
      <span class="tag-badge">${escapeHtml(note.tag || '')}</span>
      ${note.rating ? '<span style="color:#f59e0b">' + '★'.repeat(note.rating) + '</span>' : ''}
      ${note.status ? '<span class="badge bg-secondary">' + escapeHtml(note.status) + '</span>' : ''}
    </div>
    ${note.imgBase64 ? `<img src="${note.imgBase64}" class="detail-img w-100 mb-3" alt="">` : ''}
    ${note.excerpt ? `
      <div class="mb-3">
        <h6 class="text-primary">📝 摘抄</h6>
        <p class="mb-0" style="white-space:pre-wrap">${escapeHtml(note.excerpt)}</p>
      </div>` : ''}
    ${note.feeling ? `
      <div class="mb-3">
        <h6 class="text-success">💭 心得体会</h6>
        <p class="mb-0" style="white-space:pre-wrap">${escapeHtml(note.feeling)}</p>
      </div>` : ''}
  `;

  document.getElementById('detailContent').innerHTML = html;
  document.getElementById('btnDeleteDetail').addEventListener('click', function () {
    if (confirm('确定要删除这条笔记吗？')) {
      deleteNoteById(id);
      toast('🗑 已删除', 'success');
      switchPage('page-list');
      renderList();
    }
  });
  switchPage('page-detail');
}

/* 返回按钮（详情页 → 列表） */
function bindBackButton() {
  document.getElementById('btnBackToList').addEventListener('click', function () {
    switchPage('page-list');
    renderList();
  });
}

/* 防 XSS：把笔记内容里的 HTML 标签转义掉 */
function escapeHtml(s) {
  if (!s) return '';
  const div = document.createElement('div');
  div.textContent = String(s);
  return div.innerHTML;
}

/* 页面跳转（定义在 app.js 里，这里引用即可） */
function switchPage(targetId) {
  if (typeof window.switchPage === 'function') {
    window.switchPage(targetId);
  }
}

document.addEventListener('deviceready', initListModule, false);
document.addEventListener('DOMContentLoaded', initListModule, false);
