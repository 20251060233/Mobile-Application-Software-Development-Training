/* =========================================================
 * storage.js  ——  数据持久化层（同学 A / B 共用）
 * =========================================================
 * 存储方案选择：
 *   作业要求简易版 → localStorage（键值对，自动 JSON 序列化）
 *   进阶加分版    → cordova-sqlite-storage（关系型数据库，支持 SQL 查询）
 *
 * 本文件默认用 localStorage，因为：
 *   1) 零配置，浏览器和真机都能跑
 *   2) 笔记数据量小（单条图片转 base64 后 ≤ 2MB，localStorage 上限 5MB 够放 2~3 本）
 *   3) 同学 A 直接调 saveNote()，同学 B 直接调 getAllNotes()，不用各自写存储逻辑
 *
 * 每一条笔记的数据结构：
 *   {
 *     id:         String,   // 唯一 ID，用时间戳+随机数生成
 *     bookName:   String,   // 书名
 *     author:     String,   // 作者
 *     tag:        String,   // 标签（文学/计算机/历史...）
 *     date:       String,   // 阅读日期 "YYYY-MM-DD"
 *     excerpt:    String,   // 摘抄
 *     feeling:    String,   // 心得体会
 *     imgBase64:  String,   // 书籍封面/书页照片 base64 数据
 *     rating:     Number,   // 推荐指数 1~5（加分项）
 *     status:     String,   // "读完" / "在读" / "未开始"（加分项）
 *     createdAt:  Number    // 保存时的时间戳（毫秒）
 *   }
 * ========================================================= */

const STORAGE_KEY = 'reading_notes_list';   // localStorage 里的键名
const SQLite = window.SQLitePlugin;          // sqlite 插件入口（如果有）

/* ---------- 生成唯一 ID ---------- */
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ---------- 读取全部笔记 ---------- */
function getAllNotes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error('读取笔记失败', e);
    return [];
  }
}

/* ---------- 保存全部笔记数组（覆盖写） ---------- */
function saveAllNotes(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

/* ---------- 新增一条笔记 ---------- */
function saveNote(noteObj) {
  const list = getAllNotes();
  if (!noteObj.id) noteObj.id = genId();
  noteObj.createdAt = Date.now();
  list.push(noteObj);
  saveAllNotes(list);
  return noteObj.id;
}

/* ---------- 根据 ID 查单条笔记 ---------- */
function getNoteById(id) {
  return getAllNotes().find(n => n.id === id) || null;
}

/* ---------- 根据 ID 删除 ---------- */
function deleteNoteById(id) {
  const list = getAllNotes().filter(n => n.id !== id);
  saveAllNotes(list);
}

/* ---------- 更新一条已有笔记 ---------- */
function updateNoteById(id, patch) {
  const list = getAllNotes();
  const idx = list.findIndex(n => n.id === id);
  if (idx !== -1) {
    list[idx] = Object.assign(list[idx], patch);
    saveAllNotes(list);
  }
}

/* =========================================================
 * 轻量 Toast 提示（纯 JS + CSS）
 * 为什么不用 cordova-plugin-toast？
 *   它不是 Cordova 官方插件，多个第三方版本维护状态都很差，
 *   而且只在 Android 真机能用，浏览器调试时会报错。
 *   这里 CSS 写了动画，JS 只需要 push 一个 div 进去就行。
 * ========================================================= */
function toast(msg, type = '') {
  const box = document.getElementById('toastBox');
  const el = document.createElement('div');
  el.className = 'toast-msg ' + type;
  el.textContent = msg;
  box.appendChild(el);
  // 2 秒后自动移除（CSS 动画 1.75s 已经淡出了，这里保险一下）
  setTimeout(() => el.remove(), 2000);
}
