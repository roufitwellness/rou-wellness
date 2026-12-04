import { EXERCISES, EXERCISE_GROUPS } from "./exercises.js";
import { SCHEDULE } from "./schedule.js";
// Cloudflare Worker：文章留言與按讚（留言直接公開，老師可隱藏）、學員回饋（先存「待審核」，Rou 確認後才公開）與學員預約（老師開時段，學員用 Google 或 Email 登入後選時段，並寄確認信）。其他網址交給靜態網站。
const SCHEMA = `CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  ip_hash TEXT
)`;
const BOOKING_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL,
  room_id INTEGER,
  starts_at TEXT NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 60,
  capacity INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS slots_start ON slots (starts_at)`,
  `CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slot_id INTEGER NOT NULL,
  user_id INTEGER,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'booked',
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  cancelled_at TEXT,
  reminded_at TEXT,
  seats INTEGER NOT NULL DEFAULT 1,
  partners TEXT NOT NULL DEFAULT '',
  terms_version TEXT,
  agreed_at TEXT,
  paid_at TEXT,
  ip_hash TEXT
)`,
  `CREATE INDEX IF NOT EXISTS bookings_slot ON bookings (slot_id, status)`,
  `CREATE INDEX IF NOT EXISTS bookings_user ON bookings (user_id, status)`,
  `CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_login TEXT
)`,
  `CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  guide_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS login_links (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT
)`,
  `CREATE TABLE IF NOT EXISTS admin_fails (ip_hash TEXT NOT NULL, at TEXT NOT NULL)`,
  // 堂數卡：學員買的包堂方案（老師在 /admin/students 登記）
  `CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  plan TEXT NOT NULL,
  service TEXT NOT NULL,
  total INTEGER NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  installments INTEGER NOT NULL DEFAULT 1,
  paid1_at TEXT,
  paid2_at TEXT,
  starts_on TEXT NOT NULL,
  expires_on TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  expiry_notified_at TEXT,
  created_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS packages_email ON packages (email, status)`,
  // 手動調整堂數：delta = 1 扣一堂（例如臨時取消），-1 補回一堂
  // 候補名單：status = waiting（等待中）、offered（已通知、位子保留中）、booked、expired、left
  `CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slot_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  seats INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at TEXT NOT NULL,
  offered_at TEXT,
  offer_expires_at TEXT
)`,
  `CREATE INDEX IF NOT EXISTS waitlist_slot ON waitlist (slot_id, status)`,
  // 學員基本資料與上課紀錄（只有老師在管理頁看得到）
  `CREATE TABLE IF NOT EXISTS students (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  birthday TEXT NOT NULL DEFAULT '',
  goals TEXT NOT NULL DEFAULT '',
  health TEXT NOT NULL DEFAULT '',
  cautions TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
  // kind = class（上課紀錄）或 assess（體態評估）；data 是各欄位內容的 JSON
  `CREATE TABLE IF NOT EXISTS student_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  kind TEXT NOT NULL,
  date TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS student_notes_email ON student_notes (email, kind, date)`,
  `CREATE TABLE IF NOT EXISTS package_adjust (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  package_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
)`,
];
// 文章留言與按讚。留言送出就公開，老師可以在 /admin/comments 隱藏或刪除
const POST_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post TEXT NOT NULL,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'shown',
  reply TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  ip_hash TEXT
)`,
  `CREATE INDEX IF NOT EXISTS comments_post ON comments (post, status)`,
  `CREATE TABLE IF NOT EXISTS likes (
  post TEXT NOT NULL,
  visitor TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip_hash TEXT,
  PRIMARY KEY (post, visitor)
)`,
];
// 已經上線的資料表，之後新增的欄位在這裡補上
async function migrate(env) {
  const add = [["slots", "room_id", "INTEGER"], ["bookings", "reminded_at", "TEXT"],
    ["bookings", "seats", "INTEGER NOT NULL DEFAULT 1"], ["bookings", "partners", "TEXT NOT NULL DEFAULT ''"],
    ["bookings", "terms_version", "TEXT"], ["bookings", "agreed_at", "TEXT"], ["bookings", "paid_at", "TEXT"],
    ["bookings", "package_id", "INTEGER"], ["bookings", "phone_norm", "TEXT"], ["bookings", "partner_phones", "TEXT"],
    ["bookings", "trial_price", "INTEGER"], ["bookings", "new_student", "INTEGER"]];
  for (const [table, col, type] of add) {
    const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
    if (!(results || []).some((c) => c.name === col)) await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`).run();
  }
  await env.DB.batch(Object.entries(RENAMED).map(([a, b]) => env.DB.prepare("UPDATE slots SET service = ? WHERE service = ?").bind(b, a)));
  // 舊的預約補上統一寫法的電話，用來判斷是不是第一次上課
  const { results: nb } = await env.DB.prepare("SELECT id, contact, partners FROM bookings WHERE phone_norm IS NULL LIMIT 1000").all();
  if (nb && nb.length) await env.DB.batch(nb.map((b) => env.DB.prepare("UPDATE bookings SET phone_norm = ?, partner_phones = ? WHERE id = ?")
    .bind(normPhone(b.contact), "," + parsePartners(b.partners).map((x) => normPhone(x.phone)).filter(Boolean).join(",") + ",", b.id)));
  // 登入期限縮短時，已經登入的人也照新的期限：超過 SESSION_DAYS 天的登入狀態一律縮短
  await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE expires_at > ?")
    .bind(new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString(), new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString()).run();
}
async function getSetting(env, key) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return r ? r.value : "";
}
const setSetting = (env, key, value) =>
  env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, value).run();
// 訂金制度開啟的時間（ISO 字串）；空字串代表關閉。只有開啟之後的預約需要付訂金
const depositSince = (env) => getSetting(env, "deposit_since");
let ready = null;
async function init(env) {
  if (!ready) {
    const stmts = [SCHEMA, ...BOOKING_SCHEMA, ...POST_SCHEMA].map((q) => env.DB.prepare(q));
    ready = env.DB.batch(stmts).then(() => migrate(env)).catch((e) => { ready = null; throw e; });
  }
  await ready;
}

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function authed(req, env) {
  if (!env.ADMIN_PASSWORD) return "missing";
  const h = req.headers.get("authorization") || "";
  if (!h.startsWith("Basic ")) return false;
  let pass = "";
  try {
    const raw = atob(h.slice(6));
    pass = new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
    pass = pass.slice(pass.indexOf(":") + 1);
  } catch { return false; }
  return safeEqual(pass, env.ADMIN_PASSWORD);
}

// 管理頁防猜密碼：同一個網路位址 15 分鐘內打錯 10 次，就先擋 15 分鐘（期間打對也進不去）
const ADMIN_MAX_FAILS = 10, ADMIN_LOCK_MINUTES = 15;
async function adminGate(req, env) {
  const state = authed(req, env);
  if (state === "missing" || !env.DB) return state === true ? true : needAuth(state);
  await init(env);
  const ipHash = await sha256("admin:" + (req.headers.get("cf-connecting-ip") || "unknown"));
  const since = new Date(Date.now() - ADMIN_LOCK_MINUTES * 60 * 1000).toISOString();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM admin_fails WHERE ip_hash = ? AND at > ?").bind(ipHash, since).first();
  if (r && r.n >= ADMIN_MAX_FAILS) {
    return new Response(`密碼錯誤太多次，請 ${ADMIN_LOCK_MINUTES} 分鐘後再試。`, { status: 429, headers: { "content-type": "text/plain; charset=utf-8", "retry-after": String(ADMIN_LOCK_MINUTES * 60) } });
  }
  if (state === true) {
    await env.DB.prepare("DELETE FROM admin_fails WHERE ip_hash = ? OR at <= ?").bind(ipHash, since).run();
    return true;
  }
  // 沒帶密碼（瀏覽器第一次開頁面）不算打錯
  if ((req.headers.get("authorization") || "").startsWith("Basic ")) {
    await env.DB.prepare("INSERT INTO admin_fails (ip_hash, at) VALUES (?, ?)").bind(ipHash, new Date().toISOString()).run();
  }
  return needAuth(state);
}

function needAuth(state) {
  if (state === "missing") return new Response("管理密碼還沒有設定。", { status: 503 });
  return new Response("需要密碼", { status: 401, headers: { "www-authenticate": 'Basic realm="Rou Wellness Admin", charset="UTF-8"' } });
}

async function submit(req, env) {
  let data;
  try { data = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  if (data.hp) return json({ ok: true }); // 機器人欄位被填寫：假裝成功
  const name = String(data.name || "").trim().slice(0, 20) || "學員";
  const message = String(data.message || "").trim();
  if (message.length < 5) return json({ ok: false, error: "再多寫幾個字吧" }, 400);
  if (message.length > 600) return json({ ok: false, error: "字數有點多，請縮短在 600 字內" }, 400);
  await init(env);
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  const ipHash = await sha256("rou:" + ip);
  const since = new Date(Date.now() - 3600 * 1000).toISOString();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback WHERE ip_hash = ? AND created_at > ?").bind(ipHash, since).first();
  if (recent && recent.n >= 3) return json({ ok: false, error: "送出太頻繁，請稍後再試" }, 429);
  const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'").first();
  if (pending && pending.n >= 300) return json({ ok: false, error: "目前暫時無法送出" }, 503);
  await env.DB.prepare("INSERT INTO feedback (name, message, status, created_at, ip_hash) VALUES (?, ?, 'pending', ?, ?)")
    .bind(name, message, new Date().toISOString(), ipHash).run();
  return json({ ok: true });
}

async function listApproved(env) {
  await init(env);
  const { results } = await env.DB.prepare("SELECT name, message FROM feedback WHERE status = 'approved' ORDER BY id DESC LIMIT 50").all();
  return json({ items: results || [] }, 200, { "cache-control": "public, max-age=60" });
}

const LABEL = { pending: "待確認", approved: "公開中", hidden: "已隱藏" };

async function adminPage(env) {
  await init(env);
  const { results } = await env.DB.prepare("SELECT id, name, message, status, created_at FROM feedback ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, id DESC LIMIT 300").all();
  const rows = (results || []).map((r) => {
    const btns = r.status === "approved"
      ? `<button data-a="hide" data-id="${r.id}">取消公開</button>`
      : `<button class="go" data-a="approve" data-id="${r.id}">公開</button>`;
    return `<article class="s-${r.status}"><div class="top"><span class="tag">${LABEL[r.status] || r.status}</span><span class="when">${esc(r.created_at.slice(0, 10))}</span></div>
<p class="msg">${esc(r.message)}</p><p class="who">— ${esc(r.name)}</p>
<div class="btns">${btns}<button class="del" data-a="delete" data-id="${r.id}">刪除</button></div></article>`;
  }).join("") || "<p>目前還沒有回饋。</p>";
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>回饋管理</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:640px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 4px}.hint{color:#736861;font-size:14px;margin:0 0 20px}
article{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:16px 18px;margin-bottom:14px}.s-pending{border-color:#A25D69}.top{display:flex;justify-content:space-between;font-size:13px;color:#736861}.tag{color:#A25D69}.msg{margin:8px 0 2px;white-space:pre-wrap;word-break:break-word}.who{margin:0;color:#736861;font-size:14px}
.btns{display:flex;gap:10px;margin-top:12px}button{font:inherit;font-size:14px;padding:6px 16px;border-radius:999px;border:1px solid #A25D69;background:#fff;color:#A25D69}button.go{background:#A25D69;color:#fff}button.del{border-color:#C9B8B0;color:#736861}</style></head>
<body><main>${ADMIN_NAV("fb")}<h1>學員回饋管理</h1><p class="hint">只有按「公開」的回饋會顯示在網站上。這個頁面不會被搜尋到。</p>${rows}</main>
<script>document.addEventListener("click",async e=>{const b=e.target.closest("button[data-a]");if(!b)return;if(b.dataset.a==="delete"&&!confirm("確定要刪除這則回饋嗎？"))return;b.disabled=true;
const r=await fetch("/admin/action",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify({id:Number(b.dataset.id),action:b.dataset.a})});if(r.ok)location.reload();else{alert("失敗了，請再試一次");b.disabled=false}});</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

async function adminAction(req, env, url) {
  if (req.headers.get("x-requested-with") !== "admin") return json({ ok: false }, 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ ok: false }, 403);
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  const id = Number(d.id);
  if (!Number.isInteger(id)) return json({ ok: false }, 400);
  await init(env);
  if (d.action === "approve") await env.DB.prepare("UPDATE feedback SET status = 'approved' WHERE id = ?").bind(id).run();
  else if (d.action === "hide") await env.DB.prepare("UPDATE feedback SET status = 'hidden' WHERE id = ?").bind(id).run();
  else if (d.action === "delete") await env.DB.prepare("DELETE FROM feedback WHERE id = ?").bind(id).run();
  else return json({ ok: false }, 400);
  return json({ ok: true });
}

// ---------------- 文章留言與按讚 ----------------
// 留言送出就直接公開；老師在 /admin/comments 可以隱藏、恢復、刪除，也可以用「柔柔老師」的名義回覆。
const COMMENT_MAX = 500;
const COMMENTS_PER_HOUR = 5; // 同一個網路一小時最多留幾則
const LIKES_PER_HOUR = 60;
const TEACHER_NAME = "柔柔老師";

// 文章清單（slug → 標題）由 build.py 產生在 /posts.json，用來確認留言和按讚的文章真的存在
let postCache = null;
async function postTitles(env, url) {
  if (postCache && Date.now() - postCache.at < 5 * 60 * 1000) return postCache.map;
  let map = {};
  try {
    const r = await assetText(env, url.origin, "/posts.json"); // 排程中的文章到了那天才算存在
    if (r) map = await r.json();
  } catch {}
  postCache = { at: Date.now(), map };
  return map;
}
async function postTitle(env, url, slug) {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const map = await postTitles(env, url);
  return Object.prototype.hasOwnProperty.call(map, slug) ? map[slug] : null;
}

async function postInfo(env, url) {
  const slug = url.searchParams.get("slug");
  if ((await postTitle(env, url, slug)) === null) return json({ ok: false }, 404);
  await init(env);
  const like = await env.DB.prepare("SELECT COUNT(*) AS n FROM likes WHERE post = ?").bind(slug).first();
  const { results } = await env.DB.prepare(
    "SELECT id, name, message, reply, created_at FROM comments WHERE post = ? AND status = 'shown' ORDER BY id ASC LIMIT 300").bind(slug).all();
  return json({
    ok: true, likes: (like && like.n) || 0, comments: results || [], teacher: TEACHER_NAME,
    turnstileSiteKey: env.TURNSTILE_SECRET ? env.TURNSTILE_SITE_KEY || "" : "",
  }, 200, { "cache-control": "no-store" });
}

async function addComment(req, env, ctx, url) {
  let d; try { d = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  if (d.hp) return json({ ok: true, comment: null }); // 機器人欄位被填寫：假裝成功
  const title = await postTitle(env, url, d.post);
  if (title === null) return json({ ok: false, error: "找不到這篇文章" }, 404);
  const name = String(d.name || "").trim().replace(/\s+/g, " ").slice(0, 20) || "訪客";
  const message = String(d.message || "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (message.length < 2) return json({ ok: false, error: "再多寫幾個字吧" }, 400);
  if (message.length > COMMENT_MAX) return json({ ok: false, error: `字數有點多，請縮短在 ${COMMENT_MAX} 字內` }, 400);
  if (/https?:\/\/|www\.|\.(com|net|org|tw|cc|xyz|top)\b/i.test(message + " " + name)) return json({ ok: false, error: "留言裡不能放網址喔" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  if (!(await verifyTurnstile(env, d.turnstile, ip, url.hostname))) return json({ ok: false, error: "請先完成下方的機器人驗證", turnstile: true }, 400);
  await init(env);
  const ipHash = await sha256("rou:" + ip);
  const hour = new Date(Date.now() - 3600 * 1000).toISOString();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE ip_hash = ? AND created_at > ?").bind(ipHash, hour).first();
  if (recent && recent.n >= COMMENTS_PER_HOUR) return json({ ok: false, error: "留言太頻繁了，請稍後再試" }, 429);
  const day = new Date(Date.now() - 86400 * 1000).toISOString();
  const all = await env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE created_at > ?").bind(day).first();
  if (all && all.n >= 300) return json({ ok: false, error: "目前暫時無法留言，請明天再試" }, 503);
  const now = new Date().toISOString();
  const r = await env.DB.prepare("INSERT INTO comments (post, name, message, status, created_at, ip_hash) VALUES (?, ?, ?, 'shown', ?, ?) RETURNING id")
    .bind(d.post, name, message, now, ipHash).first();
  sendMail(env, ctx, {
    teacherSubject: `新留言：${title}（${name}）`,
    teacherBody: `文章「${title}」有一則新留言，已經公開顯示。\n\n${name}：\n${message}\n\n文章：${url.origin}/posts/${d.post}/#comments\n要隱藏或回覆，請到留言管理：${url.origin}/admin/comments`,
  });
  return json({ ok: true, comment: { id: r.id, name, message, reply: "", created_at: now } });
}

async function toggleLike(req, env, url) {
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  if ((await postTitle(env, url, d.post)) === null) return json({ ok: false }, 404);
  const visitor = String(d.visitor || "");
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(visitor)) return json({ ok: false }, 400);
  await init(env);
  if (d.on) {
    const ipHash = await sha256("rou:" + (req.headers.get("cf-connecting-ip") || "unknown"));
    const hour = new Date(Date.now() - 3600 * 1000).toISOString();
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM likes WHERE ip_hash = ? AND created_at > ?").bind(ipHash, hour).first();
    if (!recent || recent.n < LIKES_PER_HOUR) {
      await env.DB.prepare("INSERT OR IGNORE INTO likes (post, visitor, created_at, ip_hash) VALUES (?, ?, ?, ?)")
        .bind(d.post, visitor, new Date().toISOString(), ipHash).run();
    }
  } else {
    await env.DB.prepare("DELETE FROM likes WHERE post = ? AND visitor = ?").bind(d.post, visitor).run();
  }
  const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM likes WHERE post = ?").bind(d.post).first();
  return json({ ok: true, likes: (c && c.n) || 0 });
}

async function commentAdminPage(env, url) {
  await init(env);
  const titles = await postTitles(env, url);
  const { results } = await env.DB.prepare("SELECT id, post, name, message, status, reply, created_at FROM comments ORDER BY id DESC LIMIT 300").all();
  if (results && results.length) await setSetting(env, "comments_seen", String(results[0].id)); // 首頁用來算「新留言」
  const { results: likeRows } = await env.DB.prepare("SELECT post, COUNT(*) AS n FROM likes GROUP BY post ORDER BY n DESC").all();
  const twTime = (iso) => new Date(Date.parse(iso) + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  const rows = (results || []).map((r) => {
    const t = titles[r.post] || r.post;
    const shown = r.status === "shown";
    return `<article class="${shown ? "" : "off"}"><div class="top"><a href="/posts/${esc(r.post)}/#comments" target="_blank">${esc(t)}</a><span>${esc(twTime(r.created_at))}</span></div>
${shown ? "" : '<p class="tag">已隱藏（網站上看不到）</p>'}<p class="who">${esc(r.name)}</p><p class="msg">${esc(r.message)}</p>
<details${r.reply ? " open" : ""}><summary>${r.reply ? "老師的回覆" : "回覆這則留言"}</summary><textarea rows="3" maxlength="${COMMENT_MAX}" data-reply="${r.id}">${esc(r.reply)}</textarea><button class="go" data-a="reply" data-id="${r.id}">儲存回覆</button><span class="hint2">清空再儲存就是刪除回覆</span></details>
<div class="btns">${shown ? `<button data-a="hide" data-id="${r.id}">隱藏</button>` : `<button class="go" data-a="show" data-id="${r.id}">恢復顯示</button>`}<button class="del" data-a="delete" data-id="${r.id}">刪除</button></div></article>`;
  }).join("") || "<p>目前還沒有留言。</p>";
  const likes = (likeRows || []).filter((r) => titles[r.post]).map((r) => `<li><span>${esc(titles[r.post])}</span><b>♥ ${r.n}</b></li>`).join("");
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>留言管理</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:640px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:32px 0 10px}.hint{color:#736861;font-size:14px;margin:0 0 20px}
article{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:16px 18px;margin-bottom:14px}article.off{background:#F3EEEB;opacity:.85}.top{display:flex;justify-content:space-between;gap:12px;font-size:13px;color:#736861}.top a{color:#A25D69;text-decoration:none}.tag{margin:6px 0 0;color:#B4472F;font-size:13px}.who{margin:8px 0 0;font-weight:500}.msg{margin:2px 0 0;white-space:pre-wrap;word-break:break-word}
details{margin-top:10px;font-size:14px}summary{cursor:pointer;color:#A25D69}textarea{display:block;width:100%;box-sizing:border-box;font:inherit;border:1px solid #EBD7D9;border-radius:12px;padding:8px 12px;margin:8px 0}.hint2{margin-left:10px;color:#736861;font-size:13px}
.btns{display:flex;gap:10px;margin-top:12px}button{font:inherit;font-size:14px;padding:6px 16px;border-radius:999px;border:1px solid #A25D69;background:#fff;color:#A25D69;cursor:pointer}button.go{background:#A25D69;color:#fff}button.del{border-color:#C9B8B0;color:#736861}
ul.likes{list-style:none;padding:0;margin:0;background:#fff;border:1px solid #EBD7D9;border-radius:16px}ul.likes li{display:flex;justify-content:space-between;gap:12px;padding:8px 18px;border-top:1px solid #F3E6E7;font-size:15px}ul.likes li:first-child{border-top:0}ul.likes b{color:#A25D69;font-weight:500;white-space:nowrap}</style></head>
<body><main>${ADMIN_NAV("cm")}<h1>文章留言管理</h1><p class="hint">留言送出後會直接顯示在文章底下。不適合的留言按「隱藏」，網站上就看不到了，之後還可以恢復。有新留言時會寄信通知你。</p>${rows}
${likes ? `<h2>文章按讚數</h2><ul class="likes">${likes}</ul>` : ""}</main>
<script>document.addEventListener("click",async e=>{const b=e.target.closest("button[data-a]");if(!b)return;const a=b.dataset.a,id=Number(b.dataset.id);if(a==="delete"&&!confirm("確定要永久刪除這則留言嗎？（只想先藏起來，可以按「隱藏」）"))return;
const body={id,action:a};if(a==="reply")body.reply=document.querySelector('[data-reply="'+id+'"]').value;b.disabled=true;
const r=await fetch("/admin/comments/action",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify(body)});if(r.ok)location.reload();else{alert("失敗了，請再試一次");b.disabled=false}});</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

async function commentAdminAction(req, env, url) {
  if (req.headers.get("x-requested-with") !== "admin") return json({ ok: false }, 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ ok: false }, 403);
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  const id = Number(d.id);
  if (!Number.isInteger(id)) return json({ ok: false }, 400);
  await init(env);
  if (d.action === "hide") await env.DB.prepare("UPDATE comments SET status = 'hidden' WHERE id = ?").bind(id).run();
  else if (d.action === "show") await env.DB.prepare("UPDATE comments SET status = 'shown' WHERE id = ?").bind(id).run();
  else if (d.action === "delete") await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  else if (d.action === "reply") {
    const reply = String(d.reply || "").replace(/\r\n?/g, "\n").trim().slice(0, COMMENT_MAX);
    await env.DB.prepare("UPDATE comments SET reply = ? WHERE id = ?").bind(reply, id).run();
  } else return json({ ok: false }, 400);
  return json({ ok: true });
}

// ---------------- 管理首頁 ----------------
// 一打開就看到今天、明天的課，以及有沒有新留言、待公開的回饋、待付訂金的預約
async function adminHome(env, url) {
  await init(env);
  const today = twNow().slice(0, 10), tomorrow = twNow(24).slice(0, 10), after = twNow(48).slice(0, 10);
  const since = await depositSince(env);
  const { results: rows } = await env.DB.prepare(
    `SELECT s.id, s.service, s.starts_at, s.minutes, s.status AS slot_status, r.name AS room, b.name, b.email, b.seats, b.partners, b.paid_at, b.created_at
     FROM slots s ${ROOM_JOIN} JOIN bookings b ON b.slot_id = s.id AND b.status = 'booked'
     WHERE s.starts_at >= ? AND s.starts_at < ? ORDER BY s.starts_at, b.id`).bind(today, after).all();
  const days = { [today]: [], [tomorrow]: [] };
  for (const r of rows || []) {
    const list = days[r.starts_at.slice(0, 10)];
    if (!list) continue;
    let slot = list.find((x) => x.id === r.id);
    if (!slot) { slot = { ...r, people: [] }; list.push(slot); }
    const friends = parsePartners(r.partners).map((f) => f.name).filter(Boolean);
    const unpaid = since && !r.paid_at && r.created_at >= since && !isOnline(r.service);
    slot.people.push(`${r.email ? studentLink(r.email, r.name) : esc(r.name)}${friends.length ? `＋${esc(friends.join("、"))}` : ""}${unpaid ? ' <span class="due">未付訂金</span>' : ""}`);
  }
  const dayBox = (date, label) => {
    const list = days[date];
    const body = list.length ? list.map((x) => `<li><b>${esc(zhWhen(x.starts_at, x.minutes).split("）")[1])}</b>　${esc(x.service)}${x.room ? `　📍${esc(x.room)}` : ""}<br><span class="ppl">${x.people.join("、")}</span></li>`).join("")
      : '<li class="none">沒有課</li>';
    return `<section class="card"><h2>${label}<small>${esc(zhWhen(date + " 00:00", 0).split("）")[0])}）</small></h2><ul class="classes">${body}</ul></section>`;
  };
  const one = async (q, ...b) => ((await env.DB.prepare(q).bind(...b).first()) || {}).n || 0;
  const seen = Number(await getSetting(env, "comments_seen")) || 0;
  const newComments = await one("SELECT COUNT(*) AS n FROM comments WHERE id > ?", seen);
  const { results: latest } = await env.DB.prepare("SELECT post, name, message FROM comments WHERE id > ? ORDER BY id DESC LIMIT 3").bind(seen).all();
  const pendingFb = await one("SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'");
  const upcoming = await one(`SELECT COUNT(*) AS n FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.status = 'booked' AND s.starts_at >= ? AND s.starts_at < ?`, twNow(), twNow(24 * 7));
  const unpaid = since ? await one(`SELECT COUNT(*) AS n FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.status = 'booked' AND b.paid_at IS NULL AND b.created_at >= ? AND s.starts_at > ?${NOT_ONLINE_SQL}`, since, twNow()) : 0;
  const rooms = await one("SELECT COUNT(*) AS n FROM rooms");
  const students = await studentSummaries(env);
  const todo = [];
  if (unpaid) todo.push(["/admin/booking", `${unpaid} 筆預約還沒付訂金`, "到預約頁標記「已付訂金」"]);
  for (const t of await packageTodos(env)) todo.push(t);
  if (newComments) todo.push(["/admin/comments", `${newComments} 則新留言`, "看看有沒有要回覆或隱藏的"]);
  if (pendingFb) todo.push(["/admin/feedback", `${pendingFb} 則學員回饋等你公開`, "按「公開」才會顯示在網站上"]);
  const setup = [!mailOn(env), !googleOn(env) && !mailOn(env), !rooms, !env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY].filter(Boolean).length;
  if (setup) todo.push(["/admin/booking", `預約系統有 ${setup} 項設定還沒完成`, "詳細在預約頁最上面的黃色提醒"]);
  const titles = latest && latest.length ? await postTitles(env, url) : {};
  const preview = (latest || []).map((c) => `<li><span class="ppl">${esc(titles[c.post] || c.post)}</span><br><b>${esc(c.name)}</b>：${esc(c.message.length > 60 ? c.message.slice(0, 60) + "…" : c.message)}</li>`).join("");
  const todoHtml = todo.length
    ? todo.map(([href, t, sub]) => `<a class="todo" href="${href}"><b>${esc(t)}</b><span>${esc(sub)}</span></a>`).join("")
    : '<p class="ok">目前沒有待處理的事 ✓</p>';
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>管理首頁</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:680px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 16px}
.card{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:14px 18px;margin-bottom:14px}.card h2{font-size:17px;margin:0 0 6px;display:flex;align-items:baseline;gap:10px}.card h2 small{font-size:13px;font-weight:400;color:#736861}
ul{list-style:none;padding:0;margin:0}ul li{padding:8px 0;border-top:1px solid #F3E6E7;font-size:15px;overflow-wrap:anywhere}ul li:first-child{border-top:0}.none{color:#736861}.ppl{color:#736861;font-size:14px}.due{display:inline-block;font-size:12px;line-height:1.6;padding:0 8px;border-radius:999px;background:#FCEBDD;color:#9B4022}
.todo{display:block;text-decoration:none;color:inherit;background:#F8E5E9;border:1px solid #EBCAD0;border-radius:14px;padding:10px 16px;margin-bottom:8px}.todo b{display:block;color:#A25D69;font-weight:500}.todo span{font-size:13.5px;color:#736861}.ok{margin:0;color:#2F6F5E}
.stat{font-size:15px;margin:0}.stat b{color:#A25D69;font-size:20px;font-weight:500;margin:0 4px}
.links{display:flex;flex-wrap:wrap;gap:8px}.links a{padding:6px 14px;border-radius:999px;border:1px solid #EBD7D9;background:#fff;color:#A25D69;text-decoration:none;font-size:14px}.more{display:inline-block;margin-top:6px;font-size:14px;color:#A25D69}.stl li{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.stl a{color:#A25D69;text-decoration:none;font-weight:500}</style></head>
<body><main>${ADMIN_NAV("home")}<h1>管理首頁</h1>
<section class="card"><h2>待處理</h2>${todoHtml}</section>
${dayBox(today, "今天的課")}${dayBox(tomorrow, "明天的課")}
<section class="card"><p class="stat">接下來 7 天共有<b>${upcoming}</b>筆預約</p><a class="more" href="/admin/booking">看全部時段、開新時段 →</a></section>
${preview ? `<section class="card"><h2>最新留言</h2><ul>${preview}</ul><a class="more" href="/admin/comments">到留言管理 →</a></section>` : ""}
<section class="card"><h2>學員<small>${students.length} 位</small></h2>${students.length ? `<ul class="stl">${students.map((x) => `<li>${studentLink(x.email, x.name || x.email)}<span class="ppl">${x.next ? `下一堂 ${esc(shortWhen(x.next))}` : "沒有預約"}${x.left !== null ? `・方案剩 ${x.left} 堂` : ""}</span></li>`).join("")}</ul>` : '<p class="none" style="margin:0">還沒有學員。</p>'}<a class="more" href="/admin/students">看學員名單、上課紀錄 →</a></section>
<section class="card"><h2>資料備份</h2><p class="stat" style="font-size:14px;color:#736861">下載一個 Excel 檔，裡面有學員、上課紀錄、預約、方案、候補和學員回饋。建議每個月下載一次，存在安全的地方：檔案裡有學員的健康資料，不要傳給別人。</p><a class="more" href="/admin/export">⬇ 下載資料備份（Excel）</a></section>
<section class="card"><h2>常用連結</h2><div class="links"><a href="/booking/" target="_blank">學員預約頁（傳給學員）</a><a href="/" target="_blank">網站首頁</a><a href="/posts/" target="_blank">全部文章</a></div></section>
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

// ---------------- 學員預約 ----------------
// 服務項目與預設人數上限（管理頁新增時段時可以再改人數）
// capacity：人數上限；friends：學員要自己找幾位朋友一起來（預約時要填朋友的姓名和電話）。
// 有 friends 的服務是「一組包下整個時段」，人數上限固定是 1 + friends。
const SERVICES = {
  "客製一對一器械式皮拉提斯課程": { capacity: 1 },
  "一對二器械式皮拉提斯課程": { capacity: 2, friends: 1 },
  // online：線上課程。不用教室、不收訂金（不會因為沒付訂金被自動取消），信裡改附線上上課的準備事項和付款說明
  "線上墊上皮拉提斯一對一課程": { capacity: 1, online: true },
  "線上墊上皮拉提斯一對二課程": { capacity: 2, friends: 1, online: true },
};
const isOnline = (service) => Boolean(SERVICES[service] && SERVICES[service].online);
// 訂金相關的 SQL 要排除線上課程（名稱都是上面寫死的，直接放進 SQL 沒有安全問題）
const NOT_ONLINE_SQL = (() => { const n = Object.keys(SERVICES).filter(isOnline); return n.length ? ` AND s.service NOT IN (${n.map((x) => `'${x.replace(/'/g, "''")}'`).join(",")})` : ""; })();
// 改過名字的服務：舊名稱 → 新名稱（已經開好的時段會自動換成新名稱）
const RENAMED = {
  "一對一皮拉提斯": "客製一對一器械式皮拉提斯課程", "基礎客製一對一器械式皮拉提斯課程": "客製一對一器械式皮拉提斯課程",
  "小團體皮拉提斯": "一對二器械式皮拉提斯課程",
};

// 訂金制度（在管理頁開關）：開啟後，預約要在 DEPOSIT_HOURS 小時內付訂金，老師在管理頁標記「已付訂金」，沒標記的會自動取消
const DEPOSIT_AMOUNT = 500;
const DEPOSIT_HOURS = 24;
const LINE_URL = "https://lin.ee/RPa9rku";
const SITE_ORIGIN = "https://rou-wellness.roufitwellness.workers.dev"; // 排程寄信時沒有網址可參考，用這個
const depositNote = () => `請於 ${DEPOSIT_HOURS} 小時內至官方 LINE（${LINE_URL}）取得付款資訊並支付訂金 ${DEPOSIT_AMOUNT} 元，再於 LINE 回傳後五碼或截圖。逾期未付款，預約將自動取消。`;
const friendsFor = (service) => (SERVICES[service] && SERVICES[service].friends) || 0;
const needsPartners = (service) => friendsFor(service) > 0;
const BOOK_BEFORE_HOURS = 12; // 開課前幾小時停止線上預約
const CANCEL_BEFORE_HOURS = 30; // 開課前幾小時內不能線上取消（跟預約條款第四條一致，改這裡也要改條款）
const PREP_NOTE = "請穿舒適運動服和止滑襪，並攜帶水壺與毛巾。"; // 預約成功信和上課提醒信都會附上
const PREP_ONLINE = "這是線上視訊課程，老師會在上課前傳視訊連結給你。請穿舒適運動服，準備一張瑜伽墊和可以躺下的空間，並在上課前 5 分鐘把手機或電腦架好，讓鏡頭可以拍到全身。";
const prepFor = (service) => (isOnline(service) ? PREP_ONLINE : PREP_NOTE);
const onlinePayNote = () => `線上課程不收訂金，請於預約後 ${DEPOSIT_HOURS} 小時內至官方 LINE（${LINE_URL}）取得付款資訊並付清這堂課的費用，再於 LINE 回傳後五碼或截圖。`;
// 上課前一天晚上 8 點（台灣時間）寄提醒信，時間設定在 wrangler.jsonc 的 triggers（"0 12 * * *" 是世界時間中午 12 點）

const ADMIN_TABS = [["home", "/admin", "首頁"], ["bk", "/admin/booking", "預約"], ["st", "/admin/students", "學員"], ["cm", "/admin/comments", "留言"], ["fb", "/admin/feedback", "回饋"]];
const ADMIN_NAV = (on) => `<nav class="anav">${ADMIN_TABS.map(([k, href, label]) => `<a href="${href}"${on === k ? ' class="on"' : ""}>${label}</a>`).join("")}</nav>`;
const NAV_CSS = `.anav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}.anav a{padding:4px 14px;border-radius:999px;border:1px solid #EBD7D9;color:#736861;text-decoration:none;font-size:14px}.anav a.on{background:#A25D69;border-color:#A25D69;color:#fff}.sub{display:flex;gap:16px;font-size:15px;margin:0 0 18px}.sub a{color:#736861;text-decoration:none;padding-bottom:2px}.sub a.on{color:#A25D69;border-bottom:2px solid #A25D69;font-weight:500}`;

// 台灣時間，格式 "YYYY-MM-DD HH:MM"，字串可以直接比大小
const twNow = (plusHours = 0) => new Date(Date.now() + (8 + plusHours) * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
const WEEK = "日一二三四五六";
function zhWhen(startsAt, minutes) {
  const [d, t] = startsAt.split(" ");
  const [y, m, day] = d.split("-").map(Number);
  const wd = WEEK[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  const [hh, mm] = t.split(":").map(Number);
  const end = hh * 60 + mm + minutes;
  const endT = `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
  return `${m}月${day}日（${wd}）${t}–${endT}`;
}
function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// 寄信：交給柔柔老師 Gmail 裡的 Google Apps Script 寄出（設定方法見 mail/apps-script.gs）。
// 沒設定 MAIL_URL 時就不寄，預約照常成功。用 waitUntil 在背景寄，學員不用等。
function sendMail(env, ctx, msg) {
  if (!env.MAIL_URL || !env.MAIL_SECRET) return;
  const job = fetch(env.MAIL_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret: env.MAIL_SECRET, ...msg }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}
const SIGN = "\n\n柔柔老師\nRou Wellness\n\n（這封信由預約系統自動寄出，有任何問題直接回覆這封信就可以了。）";
const ROOM_JOIN = "LEFT JOIN rooms r ON r.id = s.room_id";
// 已經被預約的人數（一筆預約可能包含同行夥伴，所以用 seats 加總）
const TAKEN = "(SELECT COALESCE(SUM(b.seats), 0) FROM bookings b WHERE b.slot_id = s.id AND b.status = 'booked')";
function parsePartners(text) { try { const a = JSON.parse(text || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } }
const partnerText = (list, sep = "、") => list.map((x) => `${x.name}（${x.phone}${x.email ? "，" + x.email : ""}）`).join(sep);
const ROOM_COLS = "r.name AS room_name, r.address AS room_address, r.guide_url AS room_url";

// 地點說明：b 裡有 room_name、room_address、room_url（教室在管理頁設定）
const atRoom = (b) => (b.room_name ? `於${b.room_name}的` : "的");
function placeLines(b) {
  const out = [];
  if (b.room_address && b.room_url) out.push(`門市地址：${b.room_address}`, `交通指引請參考：${b.room_url}`);
  else if (b.room_url) out.push(`門市地址與指引請參考：${b.room_url}`);
  else if (b.room_address) out.push(`門市地址：${b.room_address}`);
  return out.length ? "\n" + out.join("\n") : "";
}

function partnerLines(b) {
  const list = b.partners || [];
  if (!list.length) return "";
  const allMail = list.every((x) => x.email);
  return `同行朋友：${list.map((x) => x.name).join("、")}（共 ${list.length + 1} 人）\n`
    + (allMail ? "朋友也會收到確認信和上課提醒。\n\n" : "朋友沒有留 Email，不會另外收到信，麻煩幫忙轉告上課時間與地點喔！\n\n");
}

// 寄給朋友的信（朋友有留 Email 才會寄）
function friendMail(kind, b, f, byTeacher) {
  const what = `${b.when} ${atRoom(b)}${b.service}`;
  if (kind === "booked") return { to: f.email, subject: `預約完成：${b.when} ${b.service}`,
    body: `${f.name} 您好，\n\n${b.name} 已為兩位預約好 ${what}！\n${prepFor(b.service)}${placeLines(b)}\n\n期待當天見面！\n\n需要取消或改時間，請和 ${b.name} 討論，或直接回覆這封信。${SIGN}` };
  if (kind === "reminder") return { to: f.email, subject: `明天上課提醒：${b.when} ${b.service}`,
    body: `${f.name} 您好，\n\n提醒您明天和 ${b.name} 一起上課：${what}。\n${prepFor(b.service)}${placeLines(b)}\n\n臨時需要取消或改時間，請直接回覆這封信。期待明天見面！${SIGN}` };
  return { to: f.email, subject: `已取消預約：${b.when} ${b.service}`,
    body: `${f.name} 您好，\n\n${byTeacher ? "很抱歉，以下這堂課老師這邊需要取消" : `${b.name} 已取消以下這堂課`}：\n\n課程：${b.service}\n時間：${b.when}\n\n有任何問題，直接回覆這封信就可以了。${SIGN}` };
}
function mailUnpaid(origin, b) {
  return {
    to: b.email,
    subject: `預約已取消（未收到訂金）：${b.when} ${b.service}`,
    body: `${b.name} 您好，\n\n很抱歉，因為預約後 ${DEPOSIT_HOURS} 小時內沒有收到訂金，以下預約已自動取消，時段也已經釋出：\n\n課程：${b.service}\n時間：${b.when}\n\n如果您其實已經付款，請直接回覆這封信或傳 LINE 給我，我會盡快為您處理。想重新預約，可以到 ${origin}/booking/ 選時段。${SIGN}`,
    teacherSubject: `未付訂金，已自動取消：${b.when} ${b.service}（${b.name}）`,
    teacherBody: `這筆預約在 ${DEPOSIT_HOURS} 小時內沒有被標記「已付訂金」，系統已自動取消並通知學員。\n\n課程：${b.service}\n時間：${b.when}\n姓名：${b.name}\nEmail：${b.email}\n電話／LINE：${b.contact || "（未填）"}\n\n如果其實有收到款項，請聯絡學員重新預約。`,
  };
}
// 寄給預約人，朋友有留 Email 的話也一起寄。b.partners 要是已解析的陣列
function notify(env, ctx, kind, origin, b, byTeacher = false) {
  const main = kind === "booked" ? mailBooked(origin, b) : kind === "reminder" ? mailReminder(b)
    : kind === "unpaid" ? mailUnpaid(origin, b) : mailCancelled(origin, b, byTeacher);
  sendMail(env, ctx, main);
  for (const f of b.partners || []) if (f.email) sendMail(env, ctx, friendMail(kind === "unpaid" ? "cancelled" : kind, b, f, kind === "unpaid" || byTeacher));
}

// 每小時：訂金制度開啟時，把超過時限還沒標記「已付訂金」的預約自動取消
async function cancelUnpaid(env, ctx) {
  if (!env.DB) return;
  await init(env);
  const since = await depositSince(env);
  if (!since) return;
  const deadline = new Date(Date.now() - DEPOSIT_HOURS * 3600 * 1000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT b.*, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id
     WHERE b.status = 'booked' AND b.paid_at IS NULL AND b.created_at >= ? AND b.created_at < ? AND s.starts_at > ?${NOT_ONLINE_SQL}`
  ).bind(since, deadline, twNow()).all();
  for (const b of results || []) {
    const r = await env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'booked' AND paid_at IS NULL")
      .bind(new Date().toISOString(), b.id).run();
    if (r.meta && r.meta.changes === 1 && mailOn(env))
      notify(env, ctx, "unpaid", SITE_ORIGIN, { ...b, partners: parsePartners(b.partners), when: zhWhen(b.starts_at, b.minutes) });
    if (r.meta && r.meta.changes === 1) calSync(env, ctx, "delete", b);
  }
}

function mailBooked(origin, b) {
  const link = `${origin}/booking/?cancel=${encodeURIComponent(b.token)}`;
  return {
    to: b.email,
    subject: `預約完成：${b.when} ${b.service}`,
    body: `${b.name} 您好，\n\n已為您預約好 ${b.when} ${atRoom(b)}${b.service}！\n${b.trial ? `\n【首次體驗】${trialPayNote(b.trial)}\n\n` : b.pkg ? `\n${pkgNote(b.pkg)}` : isOnline(b.service) ? `\n【付款】${onlinePayNote()}\n\n` : b.deposit ? `\n【訂金】${depositNote()}\n\n` : ""}${partnerLines(b)}${prepFor(b.service)}${placeLines(b)}\n\n加入行事曆：\nGoogle 日曆：${googleCalLink(b)}\niPhone／Outlook：${icsLink(origin, b.token)}\n\n期待當天見面！\n\n如需取消，請在開課前 ${CANCEL_BEFORE_HOURS} 小時以前使用這個連結：\n${link}\n開課前 ${CANCEL_BEFORE_HOURS} 小時內需要取消或改時間，請直接回覆這封信或傳訊息給我。${SIGN}`,
    teacherSubject: `新預約：${b.when} ${b.service}（${b.name}）`,
    teacherBody: `新預約\n\n課程：${b.service}\n時間：${b.when}\n教室：${b.room_name || "（未設定）"}\n人數：${1 + (b.partners || []).length} 人\n${b.trial ? `🆕 新學員：${b.trial.desc}\n${b.sameName ? "⚠️ 已經有同名的學員，付款時請確認是不是同一個人\n" : ""}` : ""}${b.healthSaved ? `已填健康問卷（內容在學員頁）：${origin}/admin/students/one?email=${encodeURIComponent(String(b.email || "").toLowerCase())}\n` : ""}${b.pkg ? `方案：${b.pkg.plan} 第 ${b.pkg.n} 堂，之後剩 ${b.pkg.left} 堂${b.pkg.due2 ? `（第二期 ${money(b.pkg.due2)} 還沒付）` : ""}\n` : ""}姓名：${b.name}\nEmail：${b.email}\n電話／LINE：${b.contact || "（未填）"}\n${(b.partners || []).length ? `同行朋友：${partnerText(b.partners)}\n` : ""}備註：${b.note || "（無）"}\n\n管理頁：${origin}/admin/booking`,
  };
}
function mailReminder(b) {
  return {
    to: b.email,
    subject: `明天上課提醒：${b.when} ${b.service}`,
    body: `${b.name} 您好，\n\n提醒您明天有課：${b.when} ${atRoom(b)}${b.service}。\n${b.pkg && b.pkg.due2 && b.pkg.n >= SECOND_DUE_AT ? `\n${pkgNote(b.pkg)}` : ""}${partnerLines(b)}${prepFor(b.service)}${placeLines(b)}\n\n臨時需要取消或改時間，請直接回覆這封信或傳訊息給我。期待明天見面！${SIGN}`,
  };
}
function mailCancelled(origin, b, byTeacher) {
  return {
    to: b.email,
    subject: `已取消預約：${b.when} ${b.service}`,
    body: byTeacher
      ? `${b.name} 您好，\n\n很抱歉，以下這堂課老師這邊需要取消${b.seats > 1 ? `（含朋友共 ${b.seats} 人，麻煩幫忙轉告）` : ""}：\n\n課程：${b.service}\n時間：${b.when}\n\n可以到 ${origin}/booking/ 看看其他時段，或直接回覆這封信跟我討論。${SIGN}`
      : `${b.name} 您好，\n\n已為您取消這堂課${b.seats > 1 ? `（含朋友共 ${b.seats} 人）` : ""}：\n\n課程：${b.service}\n時間：${b.when}\n\n謝謝您提早告知。之後想再預約，可以到 ${origin}/booking/ 選時段。${SIGN}`,
    ...(byTeacher ? {} : {
      teacherSubject: `學員取消：${b.when} ${b.service}（${b.name}）`,
      teacherBody: `學員自己取消了預約\n\n課程：${b.service}\n時間：${b.when}\n人數：${b.seats || 1} 人\n姓名：${b.name}\nEmail：${b.email}\n\n管理頁：${origin}/admin/booking`,
    }),
  };
}

// 每天晚上 8 點：寄提醒信給明天有課、還沒收過提醒的學員，並寄明天的課表給老師
async function sendReminders(env, ctx) {
  if (!env.DB || !mailOn(env)) return;
  await init(env);
  const from = twNow(24).slice(0, 10) + " 00:00", to = twNow(48).slice(0, 10) + " 00:00";
  const { results: slots } = await env.DB.prepare(
    `SELECT s.*, ${ROOM_COLS} FROM slots s ${ROOM_JOIN} WHERE s.starts_at >= ? AND s.starts_at < ? ORDER BY s.starts_at`
  ).bind(from, to).all();
  if (!slots || !slots.length) return;
  const { results: bookings } = await env.DB.prepare(
    `SELECT * FROM bookings WHERE status = 'booked' AND slot_id IN (${slots.map(() => "?").join(",")}) ORDER BY id`
  ).bind(...slots.map((x) => x.id)).all();
  const bySlot = {};
  for (const b of bookings || []) (bySlot[b.slot_id] ||= []).push(b);

  // 學員提醒（每筆預約只寄一次）
  const todo = (bookings || []).filter((b) => !b.reminded_at);
  if (todo.length) {
    const now = new Date().toISOString();
    await env.DB.batch(todo.map((b) => env.DB.prepare("UPDATE bookings SET reminded_at = ? WHERE id = ?").bind(now, b.id)));
    const slotById = Object.fromEntries(slots.map((x) => [x.id, x]));
    const pkgIds = [...new Set(todo.map((b) => b.package_id).filter(Boolean))];
    const pkgs = pkgIds.length ? ((await env.DB.prepare(`SELECT * FROM packages WHERE id IN (${pkgIds.map(() => "?").join(",")})`).bind(...pkgIds).all()).results || []) : [];
    const pstats = await packageStats(env, pkgs);
    const pkgById = Object.fromEntries(pkgs.map((x) => [x.id, x]));
    for (const b of todo) {
      const sl = slotById[b.slot_id];
      const pk = b.package_id && pkgById[b.package_id] ? pkgInfo(pkgById[b.package_id], pstats[b.package_id], b.id) : null;
      notify(env, ctx, "reminder", "", { ...sl, ...b, pkg: pk, partners: parsePartners(b.partners), when: zhWhen(sl.starts_at, sl.minutes) });
    }
  }

  // 老師的明日課表：開放中的時段，或已經有人預約的時段
  const show = slots.filter((x) => x.status === "open" || (bySlot[x.id] || []).length);
  if (!show.length) return;
  const day = zhWhen(show[0].starts_at, show[0].minutes).split("）")[0] + "）";
  const lines = show.map((x) => {
    const bs = bySlot[x.id] || [];
    const seats = bs.reduce((n, b) => n + (b.seats || 1), 0);
    const head = `${zhWhen(x.starts_at, x.minutes).split("）")[1]}　${x.service}${x.room_name ? "　📍" + x.room_name : ""}（${seats}/${x.capacity} 人）${x.status === "closed" ? "［已關閉］" : ""}`;
    const people = bs.map((b) => {
      const ps = parsePartners(b.partners);
      return `  ・${b.name}　${b.contact || b.email}` + (ps.length ? `\n    朋友：${partnerText(ps, "、")}` : "") + (b.note ? `\n    備註：${b.note}` : "");
    });
    return [head, ...(people.length ? people : ["  （還沒有人預約）"])].join("\n");
  });
  sendMail(env, ctx, {
    teacherSubject: `明天的課表：${day}，共 ${show.length} 堂`,
    teacherBody: `明天 ${day} 的課表\n\n${lines.join("\n\n")}\n\n（這封信每天晚上 8 點自動寄出，明天沒課就不會寄。）`,
  });
}

// ---------------- 候補名單 ----------------
// 時段額滿時，學員可以加入候補。有人取消、空出位子時，依加入順序通知第一位候補，
// 並把位子保留給他 OFFER_HOURS 小時（不超過線上預約截止時間）；時間內沒預約就換下一位。
const OFFER_HOURS = 6;
const WAITLIST_MAX = 5; // 每個時段最多幾組候補
// 正在保留給候補學員的位子（第一個參數：現在時間 ISO）
const HELD = "(SELECT COALESCE(SUM(w.seats), 0) FROM waitlist w WHERE w.slot_id = s.id AND w.status = 'offered' AND w.offer_expires_at > ?)";
// 不算某位學員自己的保留（參數：現在時間 ISO、user_id）
const HELD_OTHERS = "(SELECT COALESCE(SUM(w.seats), 0) FROM waitlist w WHERE w.slot_id = s.id AND w.status = 'offered' AND w.offer_expires_at > ? AND w.user_id != ?)";
const twShort = (iso) => { const t = new Date(Date.parse(iso) + 8 * 3600 * 1000); return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${t.toISOString().slice(11, 16)}`; };
const slotCloseAt = (startsAt) => Date.parse(startsAt.replace(" ", "T") + ":00+08:00") - BOOK_BEFORE_HOURS * 3600 * 1000;

function mailOffer(origin, w, s, until) {
  const when = zhWhen(s.starts_at, s.minutes);
  return {
    to: w.email,
    subject: `候補有空位了：${when} ${s.service}`,
    body: `${w.name} 您好，\n\n您候補的這堂課有空位了：\n\n課程：${s.service}\n時間：${when}\n\n這個位子會為您保留到 ${twShort(until)}，請在這之前到 ${origin}/booking/ 登入，選這個時段完成預約。超過時間沒有預約，位子就會讓給下一位候補的同學。\n\n如果不需要了，也可以在預約頁的「我的預約」退出候補。${SIGN}`,
    teacherSubject: `已通知候補：${w.name}（${when} ${s.service}）`,
    teacherBody: `${when} ${s.service} 空出位子，已通知候補的 ${w.name}（${w.email}），保留到 ${twShort(until)}。\n\n管理頁：${origin}/admin/booking`,
  };
}

// 檢查某個時段有沒有空位可以給候補；有的話依序通知
async function promoteWaitlist(env, ctx, slotId, origin = SITE_ORIGIN) {
  const nowIso = new Date().toISOString();
  await env.DB.prepare("UPDATE waitlist SET status = 'expired' WHERE slot_id = ? AND status = 'offered' AND offer_expires_at <= ?").bind(slotId, nowIso).run();
  const s = await env.DB.prepare(`SELECT s.*, ${TAKEN} AS taken, ${HELD} AS held FROM slots s WHERE s.id = ?`).bind(nowIso, slotId).first();
  if (!s || s.status !== "open") return;
  const closeAt = slotCloseAt(s.starts_at);
  if (closeAt <= Date.now() + 10 * 60 * 1000) return; // 快截止了，來不及通知
  let free = s.capacity - s.taken - s.held;
  if (free <= 0) return;
  const { results: q } = await env.DB.prepare("SELECT * FROM waitlist WHERE slot_id = ? AND status = 'waiting' ORDER BY id").bind(slotId).all();
  const until = new Date(Math.min(Date.now() + OFFER_HOURS * 3600 * 1000, closeAt)).toISOString();
  for (const w of q || []) {
    if (free <= 0) break;
    if (w.seats > free) continue;
    const r = await env.DB.prepare("UPDATE waitlist SET status = 'offered', offered_at = ?, offer_expires_at = ? WHERE id = ? AND status = 'waiting'").bind(nowIso, until, w.id).run();
    if (!r.meta || r.meta.changes !== 1) continue;
    free -= w.seats;
    sendMail(env, ctx, mailOffer(origin, w, s, until));
  }
}

// 每小時：保留時間到了的換下一位，其他有空位的時段也補通知
async function promoteAll(env, ctx) {
  if (!env.DB) return;
  await init(env);
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT w.slot_id FROM waitlist w JOIN slots s ON s.id = w.slot_id WHERE w.status IN ('waiting', 'offered') AND s.starts_at > ?"
  ).bind(twNow()).all();
  for (const r of results || []) await promoteWaitlist(env, ctx, r.slot_id);
}

// 學員加入或退出候補
async function waitlistAction(req, env, ctx, url, user) {
  let d; try { d = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  const slotId = Number(d.slot_id);
  if (!Number.isInteger(slotId)) return json({ ok: false, error: "請先選擇時段" }, 400);
  if (d.action === "leave") {
    const w = await env.DB.prepare("SELECT * FROM waitlist WHERE slot_id = ? AND user_id = ? AND status IN ('waiting', 'offered')").bind(slotId, user.id).first();
    if (!w) return json({ ok: true });
    await env.DB.prepare("UPDATE waitlist SET status = 'left' WHERE id = ?").bind(w.id).run();
    if (w.status === "offered") await promoteWaitlist(env, ctx, slotId, url.origin);
    return json({ ok: true });
  }
  const nowIso = new Date().toISOString();
  const s = await env.DB.prepare(`SELECT s.id, s.service, s.starts_at, s.minutes, s.capacity, s.status, ${TAKEN} AS taken, ${HELD} AS held FROM slots s WHERE s.id = ?`)
    .bind(nowIso, slotId).first();
  if (!s || s.status !== "open" || s.starts_at <= twNow(BOOK_BEFORE_HOURS)) return json({ ok: false, error: "這個時段已經截止或關閉了。" }, 409);
  const seats = 1 + friendsFor(s.service);
  if (s.capacity - s.taken - s.held >= seats) return json({ ok: false, error: "這個時段現在有空位，可以直接預約喔！", free: true }, 409);
  const mine = await env.DB.prepare("SELECT id FROM bookings WHERE slot_id = ? AND user_id = ? AND status = 'booked'").bind(slotId, user.id).first();
  if (mine) return json({ ok: false, error: "你已經預約這個時段了。" }, 409);
  const dup = await env.DB.prepare("SELECT id FROM waitlist WHERE slot_id = ? AND user_id = ? AND status IN ('waiting', 'offered')").bind(slotId, user.id).first();
  if (dup) return json({ ok: false, error: "你已經在這個時段的候補名單上了。" }, 409);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE slot_id = ? AND status IN ('waiting', 'offered')").bind(slotId).first();
  if (n && n.n >= WAITLIST_MAX) return json({ ok: false, error: "這個時段的候補已經滿了，請選其他時段。" }, 409);
  const name = String(d.name || user.name || "").trim().slice(0, 30) || user.email.split("@")[0];
  const r = await env.DB.prepare("INSERT INTO waitlist (slot_id, user_id, email, name, seats, status, created_at) VALUES (?, ?, ?, ?, ?, 'waiting', ?)")
    .bind(slotId, user.id, user.email, name, seats, nowIso).run();
  const id = r.meta && r.meta.last_row_id;
  const pos = await env.DB.prepare("SELECT COUNT(*) AS n FROM waitlist WHERE slot_id = ? AND status IN ('waiting', 'offered') AND id <= ?").bind(slotId, id).first();
  const when = zhWhen(s.starts_at, s.minutes);
  sendMail(env, ctx, {
    teacherSubject: `新候補：${when} ${s.service}（${name}）`,
    teacherBody: `${name}（${user.email}）加入了候補，目前是第 ${pos.n} 位。\n\n課程：${s.service}\n時間：${when}\n\n有人取消時，系統會自動依序通知候補的學員。\n\n管理頁：${url.origin}/admin/booking`,
  });
  return json({ ok: true, position: pos.n, offerHours: OFFER_HOURS });
}

// ---------------- 學員上課紀錄 ----------------
// 只有老師登入管理頁才看得到。學員用 Email 對應：預約、方案、紀錄都用同一個 Email 串起來。
// 學員依條款要求刪除個人資料時，學員頁最下面可以一鍵刪除基本資料和所有紀錄（預約和方案紀錄不會刪）。
const CLASS_FIELDS = [["content", "今天練了什麼", 4], ["response", "學員的反應、身體狀況", 3], ["next", "下次要加強的地方", 2]];
const ASSESS_FIELDS = [
  ["overall", "整體姿勢（Neutral／Kyphosis-Lordosis／Swayback／Flatback）"],
  ["pelvis", "骨盆（前傾／後傾、旋轉、左右高低）"],
  ["spine", "脊椎與肋骨（腰椎、胸椎曲度，肋骨上提／旋轉，脊椎捲動）"],
  ["shoulder", "肩胛與肩膀（前引／後縮、上提／下壓、旋轉、winging）"],
  ["head", "頭頸（前引、側傾、旋轉）"],
  ["lower", "下肢（足踝內外翻、X／O 腿、膝超伸、股骨旋轉）"],
  ["other", "其他觀察、這次的目標"],
];
const PROFILE_FIELDS = [["goals", "想達成的目標", 2], ["health", "健康狀況（舊傷、手術、慢性病、用藥、懷孕等）", 3], ["cautions", "上課注意事項（避免的動作、需要調整的地方）", 2]];
const STUDENT_CSS = `body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:720px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 4px}.hint{color:#736861;font-size:14px;margin:0 0 16px}
a{color:#A25D69}input,select,textarea{font:inherit;color:#554F49;background:#fff;border:1px solid #EBD7D9;border-radius:10px;padding:7px 10px;min-width:0;width:100%;box-sizing:border-box}textarea{resize:vertical}
.card{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:14px 18px;margin-bottom:14px}.card h2{font-size:17px;margin:0 0 8px;display:flex;justify-content:space-between;align-items:baseline;gap:10px}.card h2 small{font-size:13px;font-weight:400;color:#736861}
.x{font-size:13px;color:#736861}.pre{white-space:pre-wrap;overflow-wrap:anywhere}.empty{color:#736861;font-size:15px;margin:0}
button{font:inherit;font-size:14px;padding:5px 14px;border-radius:999px;border:1px solid #A25D69;background:#fff;color:#A25D69;cursor:pointer;white-space:nowrap}button.go{background:#A25D69;color:#fff}button.del{border-color:#C9B8B0;color:#736861}button.link{border:0;background:none;color:#736861;text-decoration:underline;padding:0}
form.f{display:grid;gap:10px}form.f label{display:grid;gap:4px;font-size:14px;color:#736861}.row2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
details.add>summary{cursor:pointer;color:#A25D69;font-weight:500;margin:4px 0 10px}
@media (max-width:520px){.row2{grid-template-columns:1fr}}`;
const SUBNAV = (on) => `<nav class="sub"><a href="/admin/students"${on === "list" ? ' class="on"' : ""}>學員名單</a><a href="/admin/students?view=packages"${on === "packages" ? ' class="on"' : ""}>方案（堂數卡）</a></nav>`;
const studentLink = (email, name) => `<a href="/admin/students/one?email=${encodeURIComponent(email)}">${esc(name)}</a>`;
const normEmail = (e) => String(e || "").trim().toLowerCase().slice(0, 100);
const parseData = (t) => { try { const o = JSON.parse(t || "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } };
const adminHtml = (title, body) => new Response(`<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${STUDENT_CSS}</style></head><body><main>${body}</main></body></html>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });

// 學員名單：有預約、方案或紀錄的人都列出來
async function studentSummaries(env) {
  const now = twNow();
  const people = new Map();
  const get = (email) => { const k = normEmail(email); if (!k) return null; if (!people.has(k)) people.set(k, { email: k, name: "", next: "", last: "", count: 0, left: null, noteAt: "" }); return people.get(k); };
  const { results: bs } = await env.DB.prepare(
    `SELECT b.email, b.name, s.starts_at FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.status = 'booked' AND b.email != '' ORDER BY s.starts_at`).all();
  for (const b of bs || []) {
    const p = get(b.email); if (!p) continue;
    p.name = b.name || p.name;
    if (b.starts_at > now) { if (!p.next) p.next = b.starts_at; } else { p.last = b.starts_at; p.count++; }
  }
  const { results: pk } = await env.DB.prepare("SELECT * FROM packages WHERE status = 'active'").all();
  const pst = await packageStats(env, pk || []);
  for (const x of pk || []) { const p = get(x.email); if (!p) continue; if (!p.name) p.name = x.name; p.left = (p.left || 0) + pst[x.id].left; }
  const { results: st } = await env.DB.prepare("SELECT email, name FROM students").all();
  for (const x of st || []) { const p = get(x.email); if (p && x.name) p.name = x.name; }
  const { results: ns } = await env.DB.prepare("SELECT email, MAX(date) AS d FROM student_notes GROUP BY email").all();
  for (const x of ns || []) { const p = get(x.email); if (p) p.noteAt = x.d; }
  return [...people.values()].sort((a, b) => (a.next || "9") < (b.next || "9") ? -1 : (a.next || "9") > (b.next || "9") ? 1 : a.name.localeCompare(b.name, "zh-Hant"));
}
const shortWhen = (t) => (t ? zhWhen(t, 0).replace(/–.*$/, "") : "");

async function studentListPage(env) {
  await init(env);
  const list = await studentSummaries(env);
  const short = (t) => (t ? zhWhen(t, 0).replace(/–.*$/, "") : "");
  const rows = list.map((p) => `<a class="st" href="/admin/students/one?email=${encodeURIComponent(p.email)}" data-q="${esc((p.name + " " + p.email).toLowerCase())}">
<b>${esc(p.name || p.email)}</b><span class="x">${esc(p.email)}</span>
<span class="meta">${p.next ? `📅 下一堂 ${esc(short(p.next))}` : "沒有預約"}${p.count ? `・上過 ${p.count} 堂` : ""}${p.left !== null ? `・方案剩 ${p.left} 堂` : ""}${p.noteAt ? `・最近紀錄 ${esc(ymd(p.noteAt))}` : ""}</span></a>`).join("");
  return adminHtml("學員名單", `${ADMIN_NAV("st")}<h1>學員</h1>${SUBNAV("list")}
<p class="hint">有預約、方案或紀錄的學員都會列在這裡，依下一堂課的時間排序。點進去可以看上課紀錄、體態評估和基本資料，只有你看得到。</p>
<input id="q" type="search" placeholder="搜尋姓名或 Email" style="margin-bottom:12px">
<style>.st{display:grid;gap:0;text-decoration:none;color:inherit;background:#fff;border:1px solid #EBD7D9;border-radius:14px;padding:10px 16px;margin-bottom:8px}.st:hover{border-color:#A25D69}.st b{color:#A25D69;font-weight:500}.st .meta{font-size:13.5px;color:#736861}</style>
${rows || '<p class="empty">還沒有學員。學員預約課程、或你登記方案之後，就會出現在這裡。</p>'}
<details class="add card" style="margin-top:18px"><summary>＋ 新增學員（還沒預約過的）</summary><form class="f" id="new"><div class="row2"><label>姓名<input name="name" maxlength="30" required></label><label>Email<input name="email" type="email" maxlength="100" required></label></div><div><button class="go">新增，並打開學員頁</button></div></form></details>
<script>
const q=document.getElementById("q");q.addEventListener("input",()=>{const v=q.value.trim().toLowerCase();document.querySelectorAll(".st").forEach(a=>{a.hidden=v&&!a.dataset.q.includes(v)})});
const f=document.getElementById("new");f.addEventListener("submit",async e=>{e.preventDefault();const r=await fetch("/admin/students/records",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify({action:"student-save",email:f.email.value,name:f.name.value})});const j=await r.json().catch(()=>({}));if(r.ok&&j.ok)location.href="/admin/students/one?email="+encodeURIComponent(f.email.value.trim().toLowerCase());else alert(j.error||"失敗了，請再試一次")});
</script>`);
}

async function studentDetailPage(env, url) {
  await init(env);
  const email = normEmail(url.searchParams.get("email"));
  if (!EMAIL_RE.test(email)) return adminHtml("找不到學員", `${ADMIN_NAV("st")}<p class="empty">找不到這位學員。<a href="/admin/students">回學員名單</a></p>`);
  const now = twNow();
  const prof = (await env.DB.prepare("SELECT * FROM students WHERE email = ?").bind(email).first()) || {};
  const { results: bs } = await env.DB.prepare(
    `SELECT b.id, b.name, b.contact, b.note, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id
     WHERE b.status = 'booked' AND lower(b.email) = ? ORDER BY s.starts_at`).bind(email).all();
  const { results: pk } = await env.DB.prepare("SELECT * FROM packages WHERE lower(email) = ? ORDER BY status, expires_on").bind(email).all();
  const pst = await packageStats(env, pk || []);
  const { results: notes } = await env.DB.prepare("SELECT * FROM student_notes WHERE email = ? ORDER BY date DESC, id DESC").bind(email).all();
  const latestBooking = (bs || []).slice().reverse().find((b) => b.name) || {};
  const name = prof.name || latestBooking.name || ((pk || [])[0] || {}).name || email;
  const phone = prof.phone || latestBooking.contact || "";
  const past = (bs || []).filter((b) => b.starts_at <= now).reverse();
  const future = (bs || []).filter((b) => b.starts_at > now);
  const classNotes = (notes || []).filter((n) => n.kind === "class");
  const assess = (notes || []).filter((n) => n.kind === "assess");
  const homework = (notes || []).filter((n) => n.kind === "homework");
  const today = now.slice(0, 10);
  const notedDates = new Set(classNotes.map((n) => n.date));
  const suggestDate = (past.find((b) => !notedDates.has(b.starts_at.slice(0, 10))) || {}).starts_at;
  const field = (f, label, rows, val = "") => `<label>${esc(label)}<textarea name="${f}" rows="${rows}" maxlength="2000">${esc(val)}</textarea></label>`;
  const noteBody = (n, fields) => { const d = parseData(n.data); return fields.filter(([f]) => d[f]).map(([f, label]) => `<p style="margin:6px 0 0"><span class="x">${esc(label.replace(/（.*$/, ""))}</span><br><span class="pre">${esc(d[f])}</span></p>`).join("") || '<p class="empty">（沒有內容）</p>'; };
  const editForm = (n, fields, rows) => { const d = parseData(n.data); return `<details><summary class="x" style="cursor:pointer;margin-top:6px">修改或刪除</summary><form class="f note" data-id="${n.id}" data-kind="${n.kind}" style="margin-top:8px"><label>日期<input type="date" name="date" value="${esc(n.date)}" required></label>${fields.map(([f, label, r]) => field(f, label, r || rows, d[f] || "")).join("")}<div style="display:flex;gap:8px"><button class="go">儲存</button><button type="button" class="del" data-del="${n.id}">刪除這筆</button></div></form></details>`; };
  const last = classNotes[0];
  const lastBox = last ? `<section class="card" style="border-color:#A25D69"><h2>上次上課<small>${esc(ymd(last.date))}</small></h2>${noteBody(last, CLASS_FIELDS)}</section>` : "";
  const cautionBox = prof.cautions || prof.health ? `<section class="card" style="background:#FCEBDD;border-color:#F0D2BC"><h2>⚠️ 注意事項</h2>${prof.cautions ? `<p class="pre" style="margin:0">${esc(prof.cautions)}</p>` : ""}${prof.health ? `<p style="margin:6px 0 0"><span class="x">健康狀況</span><br><span class="pre">${esc(prof.health)}</span></p>` : ""}</section>` : "";
  const classList = classNotes.map((n) => `<div style="border-top:1px dashed #EBD7D9;padding:10px 0"><b>${esc(ymd(n.date))}</b>${noteBody(n, CLASS_FIELDS)}${editForm(n, CLASS_FIELDS, 3)}</div>`).join("");
  const assessList = assess.map((n) => `<div style="border-top:1px dashed #EBD7D9;padding:10px 0"><b>${esc(ymd(n.date))}</b>${noteBody(n, ASSESS_FIELDS)}${editForm(n, ASSESS_FIELDS, 2)}</div>`).join("");
  let compare = "";
  if (assess.length >= 2) {
    const [a, b] = [parseData(assess[1].data), parseData(assess[0].data)];
    const rowsCmp = ASSESS_FIELDS.filter(([f]) => a[f] || b[f]).map(([f, label]) => `<tr><th>${esc(label.replace(/（.*$/, ""))}</th><td class="pre">${esc(a[f] || "—")}</td><td class="pre">${esc(b[f] || "—")}</td></tr>`).join("");
    compare = `<details class="add"><summary>比較最近兩次評估（${esc(ymd(assess[1].date))} → ${esc(ymd(assess[0].date))}）</summary><div style="overflow-x:auto"><table class="cmp"><tr><th></th><th>${esc(ymd(assess[1].date))}</th><th>${esc(ymd(assess[0].date))}</th></tr>${rowsCmp}</table></div></details>`;
  }
  const pkHtml = (pk || []).map((p) => `<li><a href="/admin/students?view=packages#p${p.id}">${esc(p.plan)}</a>　${p.status === "active" ? `剩 ${pst[p.id].left} 堂・${esc(ymd(p.expires_on))} 到期` : '<span class="x">已結束</span>'}${p.installments === 2 && !p.paid2_at && p.status === "active" ? '　<span class="x">第二期未付</span>' : ""}</li>`).join("");
  const bkLine = (b) => `<li>${esc(zhWhen(b.starts_at, b.minutes))}　<span class="x">${esc(b.service)}</span>${b.note ? `<br><span class="x pre">學員備註：${esc(b.note)}</span>` : ""}</li>`;
  const body = `${ADMIN_NAV("st")}<p class="x" style="margin:0 0 6px"><a href="/admin/students">← 學員名單</a></p>
<h1>${esc(name)}</h1><p class="hint"><a href="mailto:${esc(email)}">${esc(email)}</a>${phone ? `　${esc(phone)}` : ""}${prof.birthday ? `　🎂 ${esc(ymd(prof.birthday))}` : ""}</p>
${cautionBox}${lastBox}
<section class="card"><h2>課程<small>上過 ${past.length} 堂</small></h2>
${future.length ? `<p class="x" style="margin:0">接下來</p><ul style="margin:2px 0 8px;padding-left:20px">${future.map(bkLine).join("")}</ul>` : '<p class="empty">目前沒有預約。</p>'}
${past.length ? `<details><summary class="x" style="cursor:pointer">上過的課（${past.length}）</summary><ul style="margin:4px 0 0;padding-left:20px">${past.slice(0, 30).map(bkLine).join("")}</ul></details>` : ""}
${pkHtml ? `<p class="x" style="margin:10px 0 0">方案</p><ul style="margin:2px 0 0;padding-left:20px">${pkHtml}</ul>` : ""}</section>
<section class="card"><h2>上課紀錄<small>${classNotes.length} 筆</small></h2>
<details class="add"${classNotes.length ? "" : " open"}><summary>＋ 新增上課紀錄</summary><form class="f note" data-kind="class"><label>日期<input type="date" name="date" value="${esc((suggestDate || now).slice(0, 10))}" max="${today}" required></label>${CLASS_FIELDS.map(([f, label, r]) => field(f, label, r)).join("")}<div><button class="go">儲存紀錄</button></div></form></details>
${classList || '<p class="empty">還沒有上課紀錄。</p>'}</section>
<section class="card"><h2>回家練習<small>寄過 ${homework.length} 份</small></h2>${homeworkPicker()}${homeworkHistory(homework)}</section>
<section class="card"><h2>體態評估<small>${assess.length} 筆</small></h2>${compare}
<details class="add"${assess.length ? "" : ""}><summary>＋ 新增體態評估</summary><form class="f note" data-kind="assess"><label>日期<input type="date" name="date" value="${today}" required></label>${ASSESS_FIELDS.map(([f, label]) => field(f, label, 2)).join("")}<div><button class="go">儲存評估</button></div></form></details>
${assessList || '<p class="empty">還沒有體態評估。</p>'}</section>
<section class="card"><h2>基本資料</h2><form class="f" id="prof"><div class="row2"><label>姓名<input name="name" maxlength="30" value="${esc(prof.name || name)}"></label><label>電話<input name="phone" maxlength="30" value="${esc(phone)}"></label></div>
<label>生日<input type="date" name="birthday" value="${esc(prof.birthday || "")}"></label>
${PROFILE_FIELDS.map(([f, label, r]) => field(f, label, r, prof[f] || "")).join("")}<div><button class="go">儲存基本資料</button></div></form></section>
<details style="margin-top:28px"><summary class="x" style="cursor:pointer">刪除這位學員的資料</summary><p class="x">學員依隱私政策要求刪除個人資料時使用。會刪除基本資料、上課紀錄和體態評估；預約紀錄和方案不會刪除。</p><button class="del" id="wipe">刪除基本資料與所有紀錄</button></details>
<style>.cmp{border-collapse:collapse;width:100%;font-size:14px;margin:4px 0 10px}.cmp th,.cmp td{border:1px solid #EBD7D9;padding:6px 8px;text-align:left;vertical-align:top}.cmp th{background:#FAF4F1;font-weight:500;color:#736861}</style>
<script>
const EMAIL=${JSON.stringify(email)};
async function send(body){const r=await fetch("/admin/students/records",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify({email:EMAIL,...body})});let j={};try{j=await r.json()}catch{}if(r.ok&&j.ok)return true;alert(j.error||"失敗了，請再試一次");return false}
document.querySelectorAll("form.note").forEach(f=>f.addEventListener("submit",async e=>{e.preventDefault();const data={};f.querySelectorAll("textarea").forEach(t=>data[t.name]=t.value);const b=f.querySelector("button.go");b.disabled=true;
if(await send({action:f.dataset.id?"note-update":"note-add",id:Number(f.dataset.id)||0,kind:f.dataset.kind,date:f.date.value,data}))location.reload();else b.disabled=false}));
document.querySelectorAll("[data-del]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("確定要刪除這筆紀錄嗎？刪除後沒辦法復原。"))return;if(await send({action:"note-delete",id:Number(b.dataset.del)}))location.reload()}));
const pf=document.getElementById("prof");pf.addEventListener("submit",async e=>{e.preventDefault();const d={action:"student-save"};pf.querySelectorAll("input,textarea").forEach(i=>d[i.name]=i.value);const b=pf.querySelector("button");b.disabled=true;if(await send(d))location.reload();else b.disabled=false});
${HW_SCRIPT}
document.getElementById("wipe").addEventListener("click",async()=>{if(!confirm("確定要刪除這位學員的基本資料、上課紀錄和體態評估嗎？刪除後沒辦法復原。"))return;if(await send({action:"student-delete"}))location.href="/admin/students"});
</script>`;
  return adminHtml(`${name}｜學員`, body);
}

async function studentRecordAction(req, env, ctx, url) {
  if (req.headers.get("x-requested-with") !== "admin") return json({ ok: false }, 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ ok: false }, 403);
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  await init(env);
  const email = normEmail(d.email);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "Email 格式不正確" }, 400);
  const now = new Date().toISOString();
  const txt = (v, n = 2000) => String(v || "").replace(/\r\n?/g, "\n").trim().slice(0, n);
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  if (d.action === "homework-send") return sendHomework(env, ctx, url, email, d);
  if (d.action === "student-save") {
    const birthday = DATE.test(d.birthday || "") ? d.birthday : "";
    await env.DB.prepare(
      `INSERT INTO students (email, name, phone, birthday, goals, health, cautions, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET name = excluded.name, phone = excluded.phone, birthday = excluded.birthday, goals = excluded.goals, health = excluded.health, cautions = excluded.cautions, updated_at = excluded.updated_at`
    ).bind(email, txt(d.name, 30), txt(d.phone, 30), birthday, txt(d.goals), txt(d.health), txt(d.cautions), now, now).run();
    return json({ ok: true });
  }
  if (d.action === "note-add" || d.action === "note-update") {
    const kind = d.kind === "assess" ? "assess" : "class";
    const fields = kind === "assess" ? ASSESS_FIELDS : CLASS_FIELDS;
    if (!DATE.test(d.date || "")) return json({ ok: false, error: "請填寫日期" }, 400);
    const data = {};
    for (const [f] of fields) { const v = txt(d.data && d.data[f]); if (v) data[f] = v; }
    if (!Object.keys(data).length) return json({ ok: false, error: "請至少填一個欄位" }, 400);
    if (d.action === "note-add") {
      await env.DB.prepare("INSERT INTO student_notes (email, kind, date, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").bind(email, kind, d.date, JSON.stringify(data), now, now).run();
    } else {
      const r = await env.DB.prepare("UPDATE student_notes SET date = ?, data = ?, updated_at = ? WHERE id = ? AND email = ?").bind(d.date, JSON.stringify(data), now, Number(d.id), email).run();
      if (!r.meta || r.meta.changes !== 1) return json({ ok: false, error: "找不到這筆紀錄，請重新整理頁面。" }, 404);
    }
    return json({ ok: true });
  }
  if (d.action === "note-delete") {
    await env.DB.prepare("DELETE FROM student_notes WHERE id = ? AND email = ?").bind(Number(d.id), email).run();
    return json({ ok: true });
  }
  if (d.action === "student-delete") {
    await env.DB.batch([env.DB.prepare("DELETE FROM student_notes WHERE email = ?").bind(email), env.DB.prepare("DELETE FROM students WHERE email = ?").bind(email)]);
    return json({ ok: true });
  }
  return json({ ok: false }, 400);
}

// ---------------- 新學員：體驗價與健康問卷 ----------------
// 老師在預約管理頁打開「開放新學員」之後才會生效（2027 年 3 月前保持關閉）。
// 首次：這個 Email 或這支電話（包含當過一對二的朋友）沒有任何有效預約，也沒有方案。取消的預約不算。
// 姓名只用來提醒老師「已有同名學員」，不直接擋，因為同名的人很多。
const TRIAL_PRICES = { // 一對二是每人的價格
  "客製一對一器械式皮拉提斯課程": 999,
  "一對二器械式皮拉提斯課程": 699,
  "線上墊上皮拉提斯一對一課程": 699,
  "線上墊上皮拉提斯一對二課程": 399,
};
const HEALTH_CONDITIONS = ["高血壓", "心臟疾病", "糖尿病", "骨質疏鬆", "青光眼", "容易頭暈", "呼吸容易喘", "懷孕中", "產後一年內"];
// 勾選這些狀況時，自動加到學員頁的「上課注意事項」（參考老師 Notion「教學」頁的體驗課注意事項）
const CONDITION_CAUTIONS = {
  "高血壓": "高血壓：不可以憋氣，姿勢轉換和倒掛要特別注意",
  "容易頭暈": "容易頭暈：姿勢轉換要慢，起身前先停一下",
  "呼吸容易喘": "呼吸容易喘：要留意，可能和心臟有關，必要時請學員先就醫",
  "骨質疏鬆": "骨質疏鬆：要特別小心，避免脊椎大幅前彎和負重扭轉",
  "青光眼": "青光眼：趴姿容易不舒服（眼壓），時間不要太長",
  "心臟疾病": "心臟疾病：先確認醫師的運動建議，強度循序漸進",
  "懷孕中": "懷孕中：先確認醫師的運動建議，依孕期調整動作",
  "產後一年內": "產後一年內：留意傷口恢復、腹直肌分離與骨盆底狀況",
};
const newStudentsOpen = async (env) => (await getSetting(env, "new_students")) === "1";

// 電話統一寫法：只留數字，+886 開頭換成 0；太短的不算電話
function normPhone(s) {
  let d = String(s || "").replace(/\D/g, "");
  if (d.startsWith("886")) d = "0" + d.slice(3);
  if (d.startsWith("00")) d = d.slice(1);
  return d.length >= 8 ? d : "";
}
const isMobile = (p) => /^09\d{8}$/.test(p);

// 這個人以前有沒有上過課（有效預約或方案）
async function hasHistory(env, email, phone) {
  email = String(email || "").trim().toLowerCase();
  if (email) {
    const b = await env.DB.prepare("SELECT 1 FROM bookings WHERE status = 'booked' AND (lower(email) = ? OR instr(lower(partners), ?) > 0) LIMIT 1").bind(email, `"${email}"`).first();
    if (b) return true;
    const p = await env.DB.prepare("SELECT 1 FROM packages WHERE lower(email) = ? LIMIT 1").bind(email).first();
    if (p) return true;
  }
  if (phone) {
    const b = await env.DB.prepare("SELECT 1 FROM bookings WHERE status = 'booked' AND (phone_norm = ? OR instr(partner_phones, ?) > 0) LIMIT 1").bind(phone, `,${phone},`).first();
    if (b) return true;
    const s = await env.DB.prepare("SELECT 1 FROM students WHERE phone != '' AND replace(replace(replace(phone, '-', ''), ' ', ''), '+886', '0') = ? LIMIT 1").bind(phone).first();
    if (s) return true;
  }
  return false;
}
async function sameNameElsewhere(env, name, email) {
  if (!name) return false;
  const r = await env.DB.prepare("SELECT 1 FROM bookings WHERE status = 'booked' AND name = ? AND lower(email) != ? LIMIT 1").bind(name, String(email || "").toLowerCase()).first();
  return Boolean(r);
}

// 預約時計算體驗價：每個人分開判斷（一對二兩人都看）
async function trialFor(env, service, me, partners) {
  const per = TRIAL_PRICES[service];
  if (!per) return null;
  const people = [{ name: me.name, isNew: !(await hasHistory(env, me.email, me.phone)) }];
  for (const x of partners) people.push({ name: x.name, isNew: !(await hasHistory(env, x.email, normPhone(x.phone))) });
  const newOnes = people.filter((x) => x.isNew);
  if (!newOnes.length) return null;
  const total = per * newOnes.length;
  const others = people.filter((x) => !x.isNew).map((x) => x.name);
  let desc;
  if (people.length === 1) desc = `首次體驗價 ${money(per)}`;
  else if (!others.length) desc = `首次體驗價每人 ${money(per)}，${people.length} 人共 ${money(total)}`;
  else desc = `${newOnes.map((x) => x.name).join("、")}是第一次上課，首次體驗價 ${money(per)}；${others.join("、")}以前上過課，費用請跟老師確認`;
  return { per, total, desc, newNames: newOnes.map((x) => x.name), others, meNew: people[0].isNew };
}
const trialPayNote = (t) => `${t.desc}。請於預約後 ${DEPOSIT_HOURS} 小時內至官方 LINE（${LINE_URL}）取得付款資訊並付清，再於 LINE 回傳後五碼或截圖。`;

// 健康問卷：存進學員頁的健康狀況、目標，勾選的狀況自動加到注意事項
function cleanQuestionnaire(h) {
  if (!h || typeof h !== "object") return null;
  const t = (v, n = 300) => String(v || "").replace(/\r\n?/g, "\n").trim().slice(0, n);
  const conds = (Array.isArray(h.conditions) ? h.conditions : []).map(String).filter((c) => HEALTH_CONDITIONS.includes(c));
  return { pain: t(h.pain), injury: t(h.injury), conditions: conds, conditionOther: t(h.conditionOther, 100), meds: t(h.meds), doctor: t(h.doctor),
    lifestyle: t(h.lifestyle, 30), exercise: t(h.exercise), goals: t(h.goals) };
}
async function saveQuestionnaire(env, email, name, phone, q) {
  const today = ymd(twNow().slice(0, 10));
  const conds = [...q.conditions, q.conditionOther].filter(Boolean);
  const health = [`【健康問卷 ${today}】`, `目前疼痛：${q.pain || "無"}`, `受傷或手術：${q.injury || "無"}`, `身體狀況：${conds.join("、") || "無"}`,
    `用藥：${q.meds || "無"}`, `醫師叮嚀：${q.doctor || "無"}`, `生活型態：${q.lifestyle || "未填"}`, `運動經驗：${q.exercise || "未填"}`].join("\n");
  const cautions = q.conditions.map((c) => CONDITION_CAUTIONS[c]).filter(Boolean).join("\n");
  const old = (await env.DB.prepare("SELECT * FROM students WHERE email = ?").bind(email).first()) || {};
  const join = (a, b) => [a, b].filter(Boolean).join("\n\n");
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO students (email, name, phone, birthday, goals, health, cautions, created_at, updated_at) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET name = CASE WHEN students.name = '' THEN excluded.name ELSE students.name END,
       phone = CASE WHEN students.phone = '' THEN excluded.phone ELSE students.phone END,
       goals = excluded.goals, health = excluded.health, cautions = excluded.cautions, updated_at = excluded.updated_at`
  ).bind(email, name, phone, join(old.goals, q.goals), join(old.health, health), join(old.cautions, cautions), now, now).run();
}

// ---------------- 行事曆 ----------------
// 1. 老師的日曆：每次預約或取消，請寄信用的 Apps Script（品牌 Gmail）順便在日曆建立或刪除活動。
//    舊版 Apps Script 不認得 calendar 欄位，會直接忽略，所以還沒更新也不會出錯。
// 2. 學員的日曆：確認信和預約完成頁附「加入 Google 日曆」連結和 .ics 檔（iPhone、Outlook 用）。
const twToDate = (startsAt) => new Date(Date.parse(startsAt.replace(" ", "T") + ":00+08:00"));
const icsStamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const placeText = (b) => (isOnline(b.service) ? "線上視訊課程" : [b.room_name, b.room_address].filter(Boolean).join(" "));

function calSync(env, ctx, action, b) {
  if (!env.MAIL_URL || !env.MAIL_SECRET || !b || !b.id) return;
  const start = twToDate(b.starts_at), end = new Date(start.getTime() + (b.minutes || 60) * 60000);
  const partners = b.partners || [];
  const ev = { action, id: String(b.id), start: start.toISOString(), end: end.toISOString() };
  if (action === "create") {
    ev.title = `${b.name}${partners.length ? "＋" + partners.map((x) => x.name).join("、") : ""}｜${b.service}`;
    ev.location = placeText(b);
    ev.description = [
      `學員：${b.name}（${b.email}）`, b.contact ? `電話／LINE：${b.contact}` : "",
      partners.length ? `同行朋友：${partnerText(partners)}` : "",
      b.pkg ? `方案：${b.pkg.plan} 第 ${b.pkg.n} 堂，之後剩 ${b.pkg.left} 堂` : "",
      b.note ? `學員備註：${b.note}` : "",
      `學員頁：${SITE_ORIGIN}/admin/students/one?email=${encodeURIComponent(String(b.email || "").toLowerCase())}`,
    ].filter(Boolean).join("\n");
  }
  const job = fetch(env.MAIL_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: env.MAIL_SECRET, calendar: ev }) }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}

// 學員用的「加入 Google 日曆」連結
function googleCalLink(b) {
  const start = twToDate(b.starts_at), end = new Date(start.getTime() + (b.minutes || 60) * 60000);
  const q = new URLSearchParams({
    action: "TEMPLATE", text: `${b.service}｜Rou Wellness`, dates: `${icsStamp(start)}/${icsStamp(end)}`,
    details: `${prepFor(b.service)}\n\n取消或改期請在開課前 ${CANCEL_BEFORE_HOURS} 小時以前，到 ${SITE_ORIGIN}/booking/ 的「我的預約」操作。`,
    location: placeText(b),
  });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}
const icsLink = (origin, token) => `${origin}/api/booking/ics?t=${encodeURIComponent(token)}`;

// .ics 檔：用預約的取消代碼找到預約（只有收到確認信的人有這個代碼）
async function bookingIcs(env, url) {
  const t = url.searchParams.get("t") || "";
  if (!t || t.length < 20 || t.length > 40) return new Response("Not found", { status: 404 });
  await init(env);
  const b = await env.DB.prepare(
    `SELECT b.id, b.status, s.service, s.starts_at, s.minutes, ${ROOM_COLS} FROM bookings b JOIN slots s ON s.id = b.slot_id ${ROOM_JOIN} WHERE b.token = ?`
  ).bind(t).first();
  if (!b || b.status !== "booked") return new Response("這筆預約已經取消或找不到了。", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  const start = twToDate(b.starts_at), end = new Date(start.getTime() + (b.minutes || 60) * 60000);
  const escIcs = (v) => String(v || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Rou Wellness//Booking//ZH", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:booking-${b.id}@rou-wellness`, `DTSTAMP:${icsStamp(new Date())}`, `DTSTART:${icsStamp(start)}`, `DTEND:${icsStamp(end)}`,
    `SUMMARY:${escIcs(b.service + "｜Rou Wellness")}`, `LOCATION:${escIcs(placeText(b))}`,
    `DESCRIPTION:${escIcs(prepFor(b.service) + "\n\n取消或改期請到 " + SITE_ORIGIN + "/booking/ 的「我的預約」。")}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${escIcs(b.service)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return new Response(lines.join("\r\n") + "\r\n", { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="rou-wellness.ics"', "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

// ---------------- 回家練習單 ----------------
// 老師在學員頁勾選動作、填次數，系統寄信給學員，信裡附一個練習單網頁（/practice/代碼，不用登入，只有拿到連結的人看得到）。
// 動作內容在 exercises.js。
const EX_BY_ID = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
const stars = (n) => "★".repeat(n) + "☆".repeat(Math.max(0, 4 - n));

function homeworkPicker() {
  const groups = EXERCISE_GROUPS.map((g) => {
    const items = EXERCISES.filter((e) => e.group === g).map((e) => `<label class="hw-ex"><input type="checkbox" value="${esc(e.id)}"><span><b>${esc(e.name)}</b><span class="x">${esc(e.position)}・${stars(e.level)}</span></span>
<input class="dose" type="text" maxlength="40" value="${esc(e.dose)}" aria-label="${esc(e.name)} 次數"></label>`).join("");
    return `<fieldset class="hw-g"><legend>${esc(g)}</legend>${items}</fieldset>`;
  }).join("");
  return `<details class="add"><summary>＋ 寄回家練習單</summary><form class="f" id="hw">
<p class="x" style="margin:0">勾選動作，次數可以改。全部不需要器材。學員會收到一封信，裡面有練習單的連結，打開就能看到每個動作的做法。</p>
${groups}
<label>給學員的話（選填，例如這週的重點）<textarea name="note" rows="2" maxlength="500"></textarea></label>
<p class="x" id="hw-count" style="margin:0">還沒選動作</p>
<div><button class="go">寄給學員</button></div></form></details>
<style>.hw-g{border:1px solid #EBD7D9;border-radius:12px;padding:6px 12px 10px;margin:0}.hw-g legend{color:#A25D69;font-size:14px;padding:0 6px}
.hw-ex{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:start;padding:6px 0;border-top:1px dashed #F3E6E7;color:#554F49!important;font-size:15px!important}.hw-ex:first-of-type{border-top:0}.hw-ex input[type=checkbox]{width:auto;margin-top:6px}.hw-ex b{font-weight:500;display:block}
.hw-ex .dose{grid-column:2;display:none;font-size:14px;padding:4px 8px}.hw-ex:has(input:checked) .dose{display:block}.hw-ex:has(input:checked) b{color:#A25D69}</style>`;
}

function homeworkHistory(list) {
  if (!list.length) return '<p class="empty">還沒有寄過練習單。</p>';
  return list.map((n) => {
    const d = parseData(n.data);
    const names = (d.items || []).map((it) => (EX_BY_ID[it.id] || {}).name).filter(Boolean);
    return `<div style="border-top:1px dashed #EBD7D9;padding:8px 0"><b>${esc(ymd(n.date))}</b>　<a href="/practice/${encodeURIComponent(d.token || "")}" target="_blank" rel="noopener">打開練習單</a>
<br><span class="x">${esc(names.join("、"))}</span>${d.note ? `<br><span class="x pre">給學員的話：${esc(d.note)}</span>` : ""}</div>`;
  }).join("");
}

const HW_SCRIPT = `const hw=document.getElementById("hw");
if(hw){const cnt=()=>{const n=hw.querySelectorAll("input[type=checkbox]:checked").length;document.getElementById("hw-count").textContent=n?"已選 "+n+" 個動作":"還沒選動作"};hw.addEventListener("change",cnt);
hw.addEventListener("submit",async e=>{e.preventDefault();const items=[...hw.querySelectorAll(".hw-ex")].filter(l=>l.querySelector("input[type=checkbox]").checked).map(l=>({id:l.querySelector("input[type=checkbox]").value,dose:l.querySelector(".dose").value}));
if(!items.length){alert("請至少選一個動作");return}if(!confirm("要把 "+items.length+" 個動作的練習單寄給學員嗎？"))return;const b=hw.querySelector("button.go");b.disabled=true;
if(await send({action:"homework-send",items,note:hw.note.value})){alert("已寄出");location.reload()}else b.disabled=false})}`;

async function sendHomework(env, ctx, url, email, d) {
  const items = (Array.isArray(d.items) ? d.items : []).slice(0, 15)
    .filter((it) => it && EX_BY_ID[it.id])
    .map((it) => ({ id: String(it.id), dose: String(it.dose || "").trim().slice(0, 40) || EX_BY_ID[it.id].dose }));
  if (!items.length) return json({ ok: false, error: "請至少選一個動作" }, 400);
  if (!mailOn(env)) return json({ ok: false, error: "寄信功能還沒設定好，沒辦法寄出。" }, 503);
  const note = String(d.note || "").replace(/\r\n?/g, "\n").trim().slice(0, 500);
  const token = randomToken();
  const now = new Date().toISOString();
  const today = twNow().slice(0, 10);
  await env.DB.prepare("INSERT INTO student_notes (email, kind, date, data, created_at, updated_at) VALUES (?, 'homework', ?, ?, ?, ?)")
    .bind(email, today, JSON.stringify({ items, note, token }), now, now).run();
  const prof = (await env.DB.prepare("SELECT name FROM students WHERE email = ?").bind(email).first()) || {};
  const last = (await env.DB.prepare("SELECT name FROM bookings WHERE lower(email) = ? ORDER BY id DESC LIMIT 1").bind(email).first()) || {};
  const name = prof.name || last.name || "同學";
  const link = `${url.origin}/practice/${encodeURIComponent(token)}`;
  const list = items.map((it, i) => `${i + 1}. ${EX_BY_ID[it.id].name}（${it.dose}）`).join("\n");
  sendMail(env, ctx, {
    to: email,
    subject: "這週的回家練習",
    body: `${name} 您好，\n\n今天辛苦了！這是這週可以在家練習的動作，都不需要器材，鋪一張瑜伽墊或地毯就可以做：\n\n${list}\n${note ? `\n${note}\n` : ""}\n每個動作的做法、呼吸和要注意的地方，都在這個練習單裡：\n${link}\n\n練習時有任何疼痛、麻、頭暈，或原本的不舒服變嚴重，請先停下來，下次上課跟我說。${SIGN}`,
  });
  return json({ ok: true });
}

// 學員打開的練習單網頁
async function practicePage(env, token) {
  await init(env);
  const n = token && token.length >= 20 && token.length <= 60
    ? await env.DB.prepare("SELECT * FROM student_notes WHERE kind = 'homework' AND json_extract(data, '$.token') = ?").bind(token).first()
    : null;
  const head = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>回家練習｜Rou Wellness</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:17px/1.85 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:640px;margin:0 auto;padding:28px 18px 64px}
.brand{font-family:"Cormorant Garamond",Georgia,serif;font-style:italic;color:#A25D69;font-size:20px;margin:0}h1{font-family:"Noto Serif TC",serif;font-weight:500;font-size:28px;margin:4px 0 2px}.sub{color:#736861;font-size:15px;margin:0 0 18px}
.note{background:#F8E5E9;border-radius:16px;padding:12px 16px;margin:0 0 18px;white-space:pre-wrap}
.ex{background:#fff;border:1px solid #EBD7D9;border-radius:18px;padding:16px 18px;margin:0 0 14px}.ex h2{font-size:19px;font-weight:500;margin:0;color:#A25D69}.meta{color:#736861;font-size:14px;margin:2px 0 8px}.dose{display:inline-block;background:#F8E5E9;color:#A25D69;border-radius:999px;padding:1px 12px;font-size:15px;margin-bottom:6px}
.ex h3{font-size:15px;font-weight:500;margin:12px 0 2px}.ex p,.ex ul,.ex ol{margin:0}.ex ul,.ex ol{padding-left:1.3em}.ex li+li{margin-top:2px}.tip{font-size:15px;color:#736861}
.safe{background:#FCEBDD;border-radius:16px;padding:12px 16px;font-size:15px;margin-top:22px}</style></head><body><main><p class="brand">Rou Wellness</p>`;
  const send = (body, status = 200) => new Response(head + body + "</main></body></html>", { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
  if (!n) return send('<h1>找不到這份練習單</h1><p class="sub">連結可能不完整，請直接傳訊息給老師。</p>', 404);
  const d = parseData(n.data);
  const ul = (arr) => (arr && arr.length ? `<ul>${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  const ol = (arr) => (arr && arr.length ? `<ol>${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : "");
  const cards = (d.items || []).filter((it) => EX_BY_ID[it.id]).map((it, i) => {
    const e = EX_BY_ID[it.id];
    return `<section class="ex"><h2>${i + 1}. ${esc(e.name)}</h2><p class="meta">${esc(e.position)}・${esc(e.group)}</p><span class="dose">${esc(it.dose || e.dose)}</span>
<p>${esc(e.purpose)}</p>
<h3>起始姿勢</h3>${ul(e.setup)}<h3>動作</h3>${ol(e.steps)}<h3>呼吸</h3><p>${esc(e.breath)}</p>
${e.cues && e.cues.length ? `<h3>注意事項</h3>${ul(e.cues)}` : ""}${e.mistakes && e.mistakes.length ? `<h3>常見錯誤</h3>${ul(e.mistakes)}` : ""}
${e.easier ? `<h3>覺得太難</h3><p class="tip">${esc(e.easier)}</p>` : ""}${e.harder ? `<h3>覺得太簡單</h3><p class="tip">${esc(e.harder)}</p>` : ""}</section>`;
  }).join("");
  return send(`<h1>回家練習</h1><p class="sub">${esc(ymd(n.date))}・柔柔老師</p>
${d.note ? `<div class="note">${esc(d.note)}</div>` : ""}
<p class="sub">全部不需要器材，鋪一張瑜伽墊或地毯就可以做。慢慢做、配合呼吸，比做很多下更重要。</p>
${cards}
<div class="safe">練習時有任何疼痛、麻、頭暈，或原本的不舒服變嚴重，請先停下來，下次上課跟我說。這份練習單是依照你的上課狀況安排的，請不要轉傳給別人照著做。</div>`);
}

// ---------------- 資料備份（下載 Excel）----------------
// 管理頁一鍵下載 .xlsx：學員、上課紀錄、預約、方案、方案調整、候補、學員回饋。檔案裡有健康資料，請存在安全的地方。
// Worker 裡沒有 Excel 套件，所以自己組 xlsx（其實就是幾個 XML 檔打包成 zip，不壓縮）。
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) { // files: [{ name, data: Uint8Array }]
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + size;
  }
  const cdSize = central.reduce((n, a) => n + a.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
const xmlEsc = (v) => String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const colName = (i) => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function sheetXml(header, rows) {
  const cell = (v, r, c, bold) => {
    const ref = colName(c) + r;
    if (v === null || v === undefined || v === "") return "";
    if (typeof v === "number" && isFinite(v)) return `<c r="${ref}"${bold ? ' s="1"' : ""}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  };
  const lines = [header, ...rows].map((row, i) => `<row r="${i + 1}">${row.map((v, c) => cell(v, i + 1, c, i === 0)).join("")}</row>`);
  // 欄寬依內容自動調整（中文字算兩格），最寬 60
  const w = (v) => { let n = 0; for (const ch of String(v ?? "").split("\n")[0]) n += ch.charCodeAt(0) > 255 ? 2 : 1; return n; };
  const cols = header.map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(8, ...[header, ...rows].map((r) => w(r[i]))) + 2)}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${lines.join("")}</sheetData></worksheet>`;
}
function buildXlsx(sheets) { // sheets: [{ name, header, rows }]
  const enc = new TextEncoder();
  const files = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.header, s.rows)]),
  ];
  return zipStore(files.map(([name, xml]) => ({ name, data: enc.encode(xml) })));
}

const isoTw = (iso) => (iso ? new Date(Date.parse(iso) + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ") : "");
async function backupExport(env) {
  await init(env);
  const all = async (q) => (await env.DB.prepare(q).all()).results || [];
  const students = await all("SELECT * FROM students ORDER BY name, email");
  const notes = await all("SELECT * FROM student_notes ORDER BY date, id");
  const bookings = await all(`SELECT b.*, s.service, s.starts_at, s.minutes, r.name AS room FROM bookings b JOIN slots s ON s.id = b.slot_id ${ROOM_JOIN} ORDER BY s.starts_at, b.id`);
  const pkgs = await all("SELECT * FROM packages ORDER BY status, expires_on, id");
  const pst = await packageStats(env, pkgs);
  const adj = await all("SELECT a.*, p.name, p.email FROM package_adjust a LEFT JOIN packages p ON p.id = a.package_id ORDER BY a.id");
  const wl = await all("SELECT w.*, s.service, s.starts_at, s.minutes FROM waitlist w JOIN slots s ON s.id = w.slot_id ORDER BY s.starts_at, w.id");
  const fb = await all("SELECT * FROM feedback ORDER BY id");
  const KIND = { class: "上課紀錄", assess: "體態評估", homework: "回家練習" };
  const STATUS = { booked: "已預約", cancelled: "已取消" };
  const WSTATUS = { waiting: "等待中", offered: "已通知", booked: "已預約", expired: "保留過期", left: "已退出" };
  const noteText = (n) => {
    const d = parseData(n.data);
    if (n.kind === "homework") return [(d.items || []).map((it) => `${(EX_BY_ID[it.id] || {}).name || it.id}（${it.dose || ""}）`).join("\n"), d.note ? `給學員的話：${d.note}` : ""].filter(Boolean).join("\n");
    const fields = n.kind === "assess" ? ASSESS_FIELDS : CLASS_FIELDS;
    return fields.filter(([f]) => d[f]).map(([f, label]) => `${label.replace(/（.*$/, "")}：${d[f]}`).join("\n");
  };
  const sheets = [
    { name: "學員", header: ["Email", "姓名", "電話", "生日", "目標", "健康狀況", "上課注意事項", "建立時間", "更新時間"],
      rows: students.map((s) => [s.email, s.name, s.phone, s.birthday, s.goals, s.health, s.cautions, isoTw(s.created_at), isoTw(s.updated_at)]) },
    { name: "上課紀錄與評估", header: ["日期", "Email", "類型", "內容"],
      rows: notes.map((n) => [n.date, n.email, KIND[n.kind] || n.kind, noteText(n)]) },
    { name: "預約", header: ["上課時間", "分鐘", "課程", "教室", "狀態", "姓名", "Email", "電話", "人數", "同行朋友", "學員備註", "付款標記", "方案編號", "首次體驗價", "預約時間", "取消時間"],
      rows: bookings.map((b) => [b.starts_at, b.minutes, b.service, b.room || "", STATUS[b.status] || b.status, b.name, b.email, b.contact, b.seats || 1, partnerText(parsePartners(b.partners)), b.note, isoTw(b.paid_at), b.package_id || "", b.trial_price || "", isoTw(b.created_at), isoTw(b.cancelled_at)]) },
    { name: "方案", header: ["編號", "姓名", "Email", "方案", "總堂數", "已上", "已預約", "剩餘", "總金額", "付款方式", "第一期付款", "第二期付款", "開始", "到期", "狀態", "備註"],
      rows: pkgs.map((p) => [p.id, p.name, p.email, p.plan, p.total, pst[p.id].used, pst[p.id].future, pst[p.id].left, p.price, p.installments === 2 ? "分兩期" : "一次付清", isoTw(p.paid1_at), p.installments === 2 ? isoTw(p.paid2_at) : "", p.starts_on, p.expires_on, p.status === "active" ? "使用中" : "已結束", p.note]) },
    { name: "方案調整", header: ["方案編號", "姓名", "Email", "調整", "原因", "時間"],
      rows: adj.map((a) => [a.package_id, a.name || "", a.email || "", a.delta > 0 ? "扣一堂" : "補回一堂", a.note, isoTw(a.created_at)]) },
    { name: "候補", header: ["上課時間", "課程", "姓名", "Email", "人數", "狀態", "加入時間", "通知時間", "保留到"],
      rows: wl.map((w) => [w.starts_at, w.service, w.name, w.email, w.seats, WSTATUS[w.status] || w.status, isoTw(w.created_at), isoTw(w.offered_at), isoTw(w.offer_expires_at)]) },
    { name: "學員回饋", header: ["時間", "稱呼", "內容", "狀態"],
      rows: fb.map((f) => [isoTw(f.created_at), f.name, f.message, LABEL[f.status] || f.status]) },
  ];
  const file = buildXlsx(sheets);
  const day = twNow().slice(0, 10).replace(/-/g, "");
  return new Response(file, { headers: {
    "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "content-disposition": `attachment; filename="rou-wellness-backup-${day}.xlsx"`,
    "cache-control": "no-store", "x-robots-tag": "noindex",
  } });
}

// ---------------- 堂數卡（包堂方案）----------------
// 老師在 /admin/students 登記學員買的方案。學員用同一個 Email 預約方案對應的課程時，這堂會自動算進方案。
// 已上 = 方案裡已經上過的課 + 手動扣的堂數；已預約 = 方案裡還沒上的課；剩餘 = 總堂數 − 已上 − 已預約。
// 學員在時限前自己取消，堂數會自動退回；30 小時內臨時取消要扣堂的話，老師在學員頁按「扣一堂」。
const PLANS = {
  "一對一器械 6 堂": { service: "客製一對一器械式皮拉提斯課程", total: 6, months: 2, price: 10200 },
};
const SECOND_DUE_AT = 4; // 分兩期付款時，第二期要在第幾堂課前付清
const EXPIRY_NOTICE_DAYS = 14; // 方案到期前幾天寄信提醒學員（還有剩堂數才寄）

function addMonths(date, months) {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
const ymd = (date) => String(date || "").replace(/-/g, "/");
const money = (n) => "$" + Number(n || 0).toLocaleString("en-US");
const firstPart = (p) => (p.installments === 2 ? Math.ceil((p.price || 0) / 2) : p.price || 0);
const secondPart = (p) => (p.installments === 2 ? (p.price || 0) - firstPart(p) : 0);
const secondDueText = (p) => (p.installments === 2 && !p.paid2_at ? `第二期 ${money(secondPart(p))} 請在第 ${SECOND_DUE_AT} 堂課前付清` : "");

// 一次算好多個方案的堂數，classes 依上課時間排序
async function packageStats(env, pkgs) {
  const out = {};
  for (const p of pkgs) out[p.id] = { past: 0, future: 0, adjust: 0, classes: [], adjusts: [] };
  const ids = pkgs.map((p) => p.id);
  if (ids.length) {
    const q = ids.map(() => "?").join(",");
    const now = twNow();
    const { results: bs } = await env.DB.prepare(
      `SELECT b.id, b.package_id, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id
       WHERE b.status = 'booked' AND b.package_id IN (${q}) ORDER BY s.starts_at`).bind(...ids).all();
    for (const b of bs || []) { const o = out[b.package_id]; if (b.starts_at <= now) o.past++; else o.future++; o.classes.push(b); }
    const { results: adj } = await env.DB.prepare(`SELECT * FROM package_adjust WHERE package_id IN (${q}) ORDER BY id`).bind(...ids).all();
    for (const a of adj || []) { const o = out[a.package_id]; o.adjust += a.delta; o.adjusts.push(a); }
  }
  for (const p of pkgs) { const o = out[p.id]; o.used = o.past + o.adjust; o.left = p.total - o.used - o.future; }
  return out;
}

// 某一堂課在方案裡是第幾堂、之後還剩幾堂
function pkgInfo(p, st, bookingId) {
  const i = st.classes.findIndex((c) => c.id === bookingId);
  return { plan: p.plan, n: Math.max(0, st.adjust) + (i < 0 ? st.classes.length : i) + 1, left: st.left, expires: p.expires_on,
    due2: p.installments === 2 && !p.paid2_at ? secondPart(p) : 0 };
}
function pkgNote(k) {
  if (!k) return "";
  let t = `【方案】這堂課是「${k.plan}」的第 ${k.n} 堂，之後還剩 ${k.left} 堂（${ymd(k.expires)} 到期）。`;
  if (k.due2 && k.n >= SECOND_DUE_AT) t += `\n第二期款項 ${money(k.due2)} 請在這堂課前付清，可以到官方 LINE（${LINE_URL}）取得付款資訊。`;
  return t + "\n\n";
}

// 預約成功後：學員有適用、還有剩堂數的方案，就把這堂算進去（先用快到期的）
async function linkPackage(env, bookingId, email, service, startsAt) {
  const day = startsAt.slice(0, 10);
  const { results } = await env.DB.prepare(
    "SELECT * FROM packages WHERE status = 'active' AND lower(email) = lower(?) AND service = ? AND starts_on <= ? AND expires_on >= ? ORDER BY expires_on, id"
  ).bind(email, service, day, day).all();
  if (!results || !results.length) return null;
  const stats = await packageStats(env, results);
  const p = results.find((x) => stats[x.id].left > 0);
  if (!p) return null;
  await env.DB.prepare("UPDATE bookings SET package_id = ?, paid_at = COALESCE(paid_at, ?) WHERE id = ?").bind(p.id, new Date().toISOString(), bookingId).run();
  const st = (await packageStats(env, [p]))[p.id];
  return pkgInfo(p, st, bookingId);
}

// 管理首頁的待辦：第二期快到期、剩一堂、方案快到期
async function packageTodos(env) {
  const { results: pk } = await env.DB.prepare("SELECT * FROM packages WHERE status = 'active' ORDER BY expires_on").all();
  if (!pk || !pk.length) return [];
  const st = await packageStats(env, pk);
  const today = twNow().slice(0, 10);
  const limit = new Date(Date.parse(today) + EXPIRY_NOTICE_DAYS * 86400000).toISOString().slice(0, 10);
  const out = [];
  for (const p of pk) {
    const o = st[p.id];
    const link = `/admin/students?view=packages#p${p.id}`;
    if (p.installments === 2 && !p.paid2_at && o.used + o.future >= SECOND_DUE_AT - 1) {
      const fourth = o.classes[SECOND_DUE_AT - 1 - Math.max(0, o.adjust)];
      out.push([link, `${p.name} 的第二期 ${money(secondPart(p))} 還沒付`, fourth ? `第 ${SECOND_DUE_AT} 堂是 ${zhWhen(fourth.starts_at, fourth.minutes)}` : `下一堂就是第 ${SECOND_DUE_AT} 堂`]);
    }
    if (o.left <= 0 && !o.future) out.push([link, `${p.name} 的「${p.plan}」用完了`, "可以問問看要不要續約，或按「結束方案」"]);
    else if (o.left === 1) out.push([link, `${p.name} 的「${p.plan}」只剩 1 堂`, "可以提醒學員續約"]);
    if (o.left > 0 && p.expires_on <= limit) out.push([link, `${p.name} 的方案 ${ymd(p.expires_on)} 到期，還剩 ${o.left} 堂`, "提醒學員預約，或依條款延展"]);
  }
  return out;
}

// 每天晚上 8 點：方案快到期、還有剩堂數的學員，寄一次提醒信
async function packageNotices(env, ctx) {
  if (!env.DB || !mailOn(env)) return;
  await init(env);
  const today = twNow().slice(0, 10);
  const limit = new Date(Date.parse(today) + EXPIRY_NOTICE_DAYS * 86400000).toISOString().slice(0, 10);
  const { results: pk } = await env.DB.prepare(
    "SELECT * FROM packages WHERE status = 'active' AND expiry_notified_at IS NULL AND expires_on >= ? AND expires_on <= ?").bind(today, limit).all();
  if (!pk || !pk.length) return;
  const st = await packageStats(env, pk);
  for (const p of pk) {
    const o = st[p.id];
    if (o.left <= 0) continue;
    await env.DB.prepare("UPDATE packages SET expiry_notified_at = ? WHERE id = ?").bind(new Date().toISOString(), p.id).run();
    sendMail(env, ctx, {
      to: p.email,
      subject: `方案即將到期：${p.plan}（${ymd(p.expires_on)}）`,
      body: `${p.name} 您好，\n\n提醒您，「${p.plan}」將在 ${ymd(p.expires_on)} 到期，目前還有 ${o.left} 堂還沒預約。\n\n可以到 ${SITE_ORIGIN}/booking/ 選時段；到期後沒有上完的堂數會失效。如果因為受傷、懷孕等狀況沒辦法上課，請在到期前跟我說，我們一起看看怎麼安排。${SIGN}`,
      teacherSubject: `方案到期提醒已寄出：${p.name}（${ymd(p.expires_on)}，剩 ${o.left} 堂）`,
      teacherBody: `已寄信提醒 ${p.name}（${p.email}）：「${p.plan}」${ymd(p.expires_on)} 到期，還剩 ${o.left} 堂沒預約。\n\n學員方案：${SITE_ORIGIN}/admin/students?view=packages`,
    });
  }
}

async function studentAdminPage(env) {
  await init(env);
  const { results: pk } = await env.DB.prepare("SELECT * FROM packages ORDER BY status, expires_on, id").all();
  const st = await packageStats(env, pk || []);
  const today = twNow().slice(0, 10);
  const soon = new Date(Date.parse(today) + EXPIRY_NOTICE_DAYS * 86400000).toISOString().slice(0, 10);
  const card = (p) => {
    const o = st[p.id];
    const pct = (n) => Math.max(0, Math.min(100, (n / p.total) * 100)).toFixed(1);
    const pay = p.installments === 2
      ? [[1, "第一期", firstPart(p), p.paid1_at], [2, "第二期", secondPart(p), p.paid2_at]]
      : [[1, "一次付清", p.price, p.paid1_at]];
    const payHtml = pay.map(([w, label, amt, at]) => at
      ? `<span class="ok">✓ ${label} ${money(amt)} 已付 <button class="link" data-a="pkg-pay" data-w="${w}" data-on="0" data-id="${p.id}">取消標記</button></span>`
      : `<span class="due">${label} ${money(amt)} 未付${w === 2 ? `（第 ${SECOND_DUE_AT} 堂前）` : ""} <button class="go" data-a="pkg-pay" data-w="${w}" data-on="1" data-id="${p.id}">標記已付</button></span>`).join("");
    const now = twNow();
    const rows = [
      ...o.classes.map((c) => ({ at: c.starts_at, html: `${c.starts_at <= now ? "✓" : "📅"} ${esc(zhWhen(c.starts_at, c.minutes))}${c.starts_at <= now ? "" : "（已預約）"}` })),
      ...o.adjusts.map((a) => ({ at: "", html: `${a.delta > 0 ? "➖ 扣一堂" : "➕ 補回一堂"}${a.note ? "：" + esc(a.note) : ""}<span class="x">（${esc(a.created_at.slice(0, 10).replace(/-/g, "/"))}）</span>` })),
    ];
    const warn = [];
    if (p.status === "active") {
      if (o.left > 0 && p.expires_on < today) warn.push("已經過了到期日");
      else if (o.left > 0 && p.expires_on <= soon) warn.push(`${ymd(p.expires_on)} 到期，還剩 ${o.left} 堂`);
      if (o.left === 1) warn.push("只剩 1 堂");
      if (o.left <= 0 && !o.future) warn.push("堂數用完了");
    }
    return `<article id="p${p.id}" class="${p.status === "active" ? "" : "closed"}">
<div class="top"><div><b>${esc(p.name)}</b>　<a class="x" href="mailto:${esc(p.email)}">${esc(p.email)}</a></div><span class="tag">${esc(p.plan)}</span></div>
<div class="bar" title="已上 ${o.used}・已預約 ${o.future}・剩 ${o.left}"><span class="u" style="width:${pct(o.used)}%"></span><span class="f" style="width:${pct(o.future)}%"></span></div>
<p class="cnt">已上 ${o.used} 堂・已預約 ${o.future} 堂・<b>剩 ${o.left} 堂</b>　｜　${ymd(p.starts_on)} – ${ymd(p.expires_on)}</p>
${warn.length ? `<p class="warn">⚠️ ${warn.join("・")}</p>` : ""}
<div class="pay">${payHtml}</div>
${p.note ? `<p class="note">${esc(p.note)}</p>` : ""}
${rows.length ? `<ul class="cls">${rows.map((r) => `<li>${r.html}</li>`).join("")}</ul>` : '<p class="cnt">還沒有預約紀錄。學員用這個 Email 預約時會自動算進來。</p>'}
<div class="btns">${p.status === "active"
      ? `<button data-a="pkg-use" data-id="${p.id}">扣一堂</button><button data-a="pkg-return" data-id="${p.id}">補回一堂</button><button data-a="pkg-extend" data-id="${p.id}" data-d="${p.expires_on}">延展到期日</button><button data-a="pkg-close" data-id="${p.id}">結束方案</button>`
      : `<button data-a="pkg-open" data-id="${p.id}">重新啟用</button>`}<button class="del" data-a="pkg-delete" data-id="${p.id}">刪除</button></div>
</article>`;
  };
  const active = (pk || []).filter((p) => p.status === "active");
  const closed = (pk || []).filter((p) => p.status !== "active");
  const planOpts = Object.entries(PLANS).map(([n, c]) => `<option value="${esc(n)}" data-total="${c.total}" data-price="${c.price}" data-months="${c.months}">${esc(n)}（${c.total} 堂 ${money(c.price)}，${c.months} 個月內）</option>`).join("");
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>學員方案</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:680px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 4px}.hint{color:#736861;font-size:14px;margin:0 0 20px}
details.add{background:#fff;border:1px solid #EBD7D9;border-radius:16px;margin:0 0 24px}details.add summary{cursor:pointer;font-weight:500;padding:14px 18px;color:#A25D69}form.add .g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:0 18px 16px}form.add label{display:grid;gap:4px;font-size:14px;color:#736861}form.add .full{grid-column:1/-1}form.add .chk{display:flex;align-items:center;gap:8px}
input,select,textarea{font:inherit;color:#554F49;background:#fff;border:1px solid #EBD7D9;border-radius:10px;padding:7px 10px;min-width:0}
h2.sec{font-size:16px;margin:26px 0 8px;color:#A25D69}
article{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:14px 18px;margin-bottom:12px;scroll-margin-top:16px}article.closed{opacity:.7}article:target{border-color:#A25D69;box-shadow:0 0 0 2px #F8E5E9}
.top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.tag{font-size:13px;color:#2F6F5E}.x{font-size:13px;color:#736861}a{color:#A25D69}
.bar{display:flex;height:10px;border-radius:999px;background:#F3E6E7;overflow:hidden;margin:10px 0 4px}.bar .u{background:#A25D69}.bar .f{background:#EBCAD0}
.cnt{margin:2px 0;font-size:14px;color:#736861}.cnt b{color:#A25D69;font-weight:500}.warn{margin:6px 0 0;font-size:14px;color:#9B4022;background:#FCEBDD;border-radius:10px;padding:4px 12px}
.pay{display:flex;flex-direction:column;gap:4px;font-size:14px;margin-top:8px}.pay .ok{color:#2F6F5E}.pay .due{color:#A25D69}.note{font-size:14px;color:#736861;white-space:pre-wrap;margin:6px 0 0}
ul.cls{list-style:none;margin:8px 0 0;padding:0;font-size:14px}ul.cls li{padding:4px 0;border-top:1px dashed #EBD7D9}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}button{font:inherit;font-size:14px;padding:5px 14px;border-radius:999px;border:1px solid #A25D69;background:#fff;color:#A25D69;cursor:pointer;white-space:nowrap}button.go{background:#A25D69;color:#fff}button.del{border-color:#C9B8B0;color:#736861}.pay button{font-size:13px;padding:1px 10px}button.link{border:0;background:none;color:#736861;text-decoration:underline;padding:0}
details.old{margin-top:24px}details.old summary{cursor:pointer;color:#736861;font-size:15px}.empty{color:#736861;font-size:15px}
@media (max-width:520px){form.add .g{grid-template-columns:1fr}}</style></head>
<body><main>${ADMIN_NAV("st")}<h1>學員</h1>${SUBNAV("packages")}
<p class="hint">學員買了包堂方案後，在這裡登記。之後學員用同一個 Email 預約「${esc(Object.values(PLANS)[0].service)}」，就會自動算進方案；學員在時限前自己取消，堂數會自動退回。30 小時內臨時取消要扣堂的話，請按「扣一堂」。</p>
<details class="add"${active.length ? "" : " open"}><summary>＋ 登記新方案</summary><form id="add"><div class="g">
<label>學員姓名<input name="name" maxlength="30" required></label>
<label>學員 Email<span class="x">（要跟學員登入預約用的一樣）</span><input name="email" type="email" maxlength="100" required></label>
<label class="full">方案<select name="plan">${planOpts}</select></label>
<label>總堂數<input name="total" type="number" min="1" max="50" required></label>
<label>總金額<input name="price" type="number" min="0" max="200000" step="1" required></label>
<label>付款日（開始日）<input name="starts_on" type="date" value="${today}" required></label>
<label>到期日<input name="expires_on" type="date" required></label>
<label class="full">付款方式<select name="installments"><option value="1">一次付清</option><option value="2">分兩期（第二期在第 ${SECOND_DUE_AT} 堂前付清）</option></select></label>
<label class="full chk"><input type="checkbox" name="paid1" checked><span id="paid1-label">已收到款項</span></label>
<label class="full">備註（只有你看得到）<textarea name="note" rows="2" maxlength="300"></textarea></label>
<div class="full"><button class="go" type="submit">登記方案</button></div></div></form></details>
<h2 class="sec">使用中（${active.length}）</h2>
${active.length ? active.map(card).join("") : '<p class="empty">目前沒有使用中的方案。</p>'}
${closed.length ? `<details class="old"><summary>已結束的方案（${closed.length}）</summary>${closed.map(card).join("")}</details>` : ""}
</main>
<script>
const f=document.getElementById("add");
const addM=(d,m)=>{const [y,mo,da]=d.split("-").map(Number);const last=new Date(Date.UTC(y,mo-1+m+1,0)).getUTCDate();return new Date(Date.UTC(y,mo-1+m,Math.min(da,last))).toISOString().slice(0,10)};
const sync=(all)=>{const o=f.plan.selectedOptions[0];if(all){f.total.value=o.dataset.total;f.price.value=o.dataset.price}if(f.starts_on.value)f.expires_on.value=addM(f.starts_on.value,Number(o.dataset.months))};
f.plan.addEventListener("change",()=>sync(true));f.starts_on.addEventListener("change",()=>sync(false));sync(true);
f.installments.addEventListener("change",()=>{document.getElementById("paid1-label").textContent=f.installments.value==="2"?"已收到第一期":"已收到款項"});
async function send(body){const r=await fetch("/admin/students/action",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify(body)});let j={};try{j=await r.json()}catch{}if(r.ok&&j.ok){if(j.msg)alert(j.msg);location.reload()}else alert(j.error||"失敗了，請再試一次");}
f.addEventListener("submit",async e=>{e.preventDefault();const b=f.querySelector("button");b.disabled=true;
await send({action:"pkg-add",name:f.name.value,email:f.email.value,plan:f.plan.value,total:Number(f.total.value),price:Number(f.price.value),starts_on:f.starts_on.value,expires_on:f.expires_on.value,installments:Number(f.installments.value),paid1:f.paid1.checked,note:f.note.value});b.disabled=false});
document.addEventListener("click",async e=>{const b=e.target.closest("button[data-a]");if(!b)return;const a=b.dataset.a,id=Number(b.dataset.id);const body={action:a,id};
if(a==="pkg-use"||a==="pkg-return"){const n=prompt(a==="pkg-use"?"扣一堂的原因（例如：12/5 臨時取消）":"補回一堂的原因","");if(n===null)return;body.note=n}
if(a==="pkg-extend"){const d=prompt("新的到期日（例如 2027-03-31）",b.dataset.d);if(!d)return;body.expires_on=d.trim().replace(/\\//g,"-")}
if(a==="pkg-pay"){body.which=Number(b.dataset.w);body.on=b.dataset.on==="1"}
if(a==="pkg-close"&&!confirm("結束這個方案嗎？之後學員預約不會再算進這個方案（隨時可以重新啟用）。"))return;
if(a==="pkg-delete"&&!confirm("確定要刪除這個方案嗎？方案紀錄會刪掉，已經預約的課會保留，但不再算進方案。登記錯誤時才需要刪除。"))return;
b.disabled=true;await send(body);b.disabled=false});
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

async function studentAdminAction(req, env, url) {
  if (req.headers.get("x-requested-with") !== "admin") return json({ ok: false }, 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ ok: false }, 403);
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  await init(env);
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const now = new Date().toISOString();
  if (d.action === "pkg-add") {
    const name = String(d.name || "").trim().slice(0, 30);
    const email = String(d.email || "").trim().toLowerCase().slice(0, 100);
    const plan = PLANS[d.plan];
    const total = Number(d.total), price = Number(d.price), inst = Number(d.installments) === 2 ? 2 : 1;
    if (!name) return json({ ok: false, error: "請填寫學員姓名" }, 400);
    if (!EMAIL_RE.test(email)) return json({ ok: false, error: "Email 格式不正確" }, 400);
    if (!plan) return json({ ok: false, error: "方案不正確" }, 400);
    if (!Number.isInteger(total) || total < 1 || total > 50) return json({ ok: false, error: "總堂數請填 1–50" }, 400);
    if (!Number.isInteger(price) || price < 0 || price > 200000) return json({ ok: false, error: "總金額不正確" }, 400);
    if (!DATE.test(d.starts_on || "") || !DATE.test(d.expires_on || "") || d.expires_on < d.starts_on) return json({ ok: false, error: "請確認付款日和到期日" }, 400);
    const r = await env.DB.prepare(
      `INSERT INTO packages (email, name, plan, service, total, price, installments, paid1_at, starts_on, expires_on, note, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    ).bind(email, name, String(d.plan), plan.service, total, price, inst, d.paid1 ? now : null, d.starts_on, d.expires_on, String(d.note || "").trim().slice(0, 300), now).run();
    const pkgId = r.meta && r.meta.last_row_id;
    // 學員在登記之前就已經預約的課（付款日以後、還沒算進其他方案的），一起算進來
    const { results: old } = await env.DB.prepare(
      `SELECT b.id FROM bookings b JOIN slots s ON s.id = b.slot_id
       WHERE b.status = 'booked' AND b.package_id IS NULL AND lower(b.email) = ? AND s.service = ? AND s.starts_at >= ? AND substr(s.starts_at, 1, 10) <= ?
       ORDER BY s.starts_at LIMIT ?`
    ).bind(email, plan.service, d.starts_on + " 00:00", d.expires_on, total).all();
    if (pkgId && old && old.length) await env.DB.batch(old.map((b) => env.DB.prepare("UPDATE bookings SET package_id = ?, paid_at = COALESCE(paid_at, ?) WHERE id = ?").bind(pkgId, now, b.id)));
    return json({ ok: true, msg: old && old.length ? `已登記。${name} 已經預約的 ${old.length} 堂課也一起算進方案了。` : "" });
  }
  const id = Number(d.id);
  if (!Number.isInteger(id)) return json({ ok: false }, 400);
  const p = await env.DB.prepare("SELECT * FROM packages WHERE id = ?").bind(id).first();
  if (!p) return json({ ok: false, error: "找不到這個方案，請重新整理頁面。" }, 404);
  if (d.action === "pkg-use" || d.action === "pkg-return") {
    await env.DB.prepare("INSERT INTO package_adjust (package_id, delta, note, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, d.action === "pkg-use" ? 1 : -1, String(d.note || "").trim().slice(0, 100), now).run();
  } else if (d.action === "pkg-pay") {
    const col = Number(d.which) === 2 ? "paid2_at" : "paid1_at";
    await env.DB.prepare(`UPDATE packages SET ${col} = ? WHERE id = ?`).bind(d.on ? now : null, id).run();
  } else if (d.action === "pkg-extend") {
    if (!DATE.test(d.expires_on || "") || d.expires_on < p.starts_on) return json({ ok: false, error: "日期格式請寫成 2027-03-31，而且要在付款日之後" }, 400);
    await env.DB.prepare("UPDATE packages SET expires_on = ?, expiry_notified_at = NULL WHERE id = ?").bind(d.expires_on, id).run();
  } else if (d.action === "pkg-close" || d.action === "pkg-open") {
    await env.DB.prepare("UPDATE packages SET status = ? WHERE id = ?").bind(d.action === "pkg-close" ? "closed" : "active", id).run();
  } else if (d.action === "pkg-delete") {
    await env.DB.batch([
      env.DB.prepare("UPDATE bookings SET package_id = NULL WHERE package_id = ?").bind(id),
      env.DB.prepare("DELETE FROM package_adjust WHERE package_id = ?").bind(id),
      env.DB.prepare("DELETE FROM packages WHERE id = ?").bind(id),
    ]);
  } else return json({ ok: false }, 400);
  return json({ ok: true });
}

// ---------------- 學員帳號（Google 登入／Email 登入連結）----------------
const SESSION_DAYS = 30; // 登入後保持幾天（老師 2026-12 決定從 60 天改成 30 天）
const LINK_MINUTES = 15;
const COOKIE = "rou_s";
// 平常就是 Google 的正式網址；測試時可以用環境變數換成假的伺服器
const googleUrls = (env) => ({
  auth: env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth",
  token: env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token",
  userinfo: env.GOOGLE_USERINFO_URL || "https://openidconnect.googleapis.com/v1/userinfo",
});
const googleOn = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const mailOn = (env) => Boolean(env.MAIL_URL && env.MAIL_SECRET);

function getCookie(req, name) {
  const m = (req.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : "";
}
function cookie(name, value, maxAge, secure) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}
const isSecure = (url) => url.protocol === "https:";

async function currentUser(req, env) {
  const t = getCookie(req, COOKIE);
  if (!t || t.length > 60) return null;
  await init(env);
  return env.DB.prepare(
    "SELECT u.id, u.email, u.name, u.phone FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(await sha256("s:" + t), new Date().toISOString()).first();
}

async function startSession(env, email, name, url, redirect = "/booking/") {
  email = email.trim().toLowerCase();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO users (email, name, phone, created_at, last_login) VALUES (?, ?, '', ?, ?)
     ON CONFLICT(email) DO UPDATE SET last_login = excluded.last_login, name = CASE WHEN users.name = '' THEN excluded.name ELSE users.name END`
  ).bind(email, (name || "").trim().slice(0, 30), now, now).run();
  const u = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  const t = randomToken();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(await sha256("s:" + t), u.id, new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString()),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now),
    env.DB.prepare("DELETE FROM login_links WHERE expires_at < ?").bind(now),
  ]);
  const h = new Headers({ location: redirect, "cache-control": "no-store" });
  h.append("set-cookie", cookie(COOKIE, t, SESSION_DAYS * 86400, isSecure(url)));
  h.append("set-cookie", cookie("rou_g", "", 0, isSecure(url)));
  return new Response(null, { status: 303, headers: h });
}

const loginFail = (reason) => new Response(null, { status: 303, headers: { location: "/booking/?login=" + reason, "cache-control": "no-store" } });

// Google 登入：先導到 Google，回來時用 state cookie 確認是同一個人發起的
function googleStart(env, url) {
  if (!googleOn(env)) return loginFail("off");
  const state = randomToken();
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + "/auth/google/callback",
    response_type: "code", scope: "openid email profile", state, prompt: "select_account",
  });
  return new Response(null, { status: 302, headers: {
    location: googleUrls(env).auth + "?" + q, "cache-control": "no-store",
    "set-cookie": cookie("rou_g", state, 600, isSecure(url)),
  } });
}

async function googleCallback(req, env, url) {
  if (!googleOn(env)) return loginFail("off");
  const state = url.searchParams.get("state") || "";
  const saved = getCookie(req, "rou_g");
  const code = url.searchParams.get("code");
  if (!code || !saved || !safeEqual(state, saved)) return loginFail("fail");
  const g = googleUrls(env);
  const tr = await fetch(g.token, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({
    code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: url.origin + "/auth/google/callback", grant_type: "authorization_code",
  }) });
  if (!tr.ok) return loginFail("fail");
  const tok = await tr.json();
  const ur = await fetch(g.userinfo, { headers: { authorization: "Bearer " + tok.access_token } });
  if (!ur.ok) return loginFail("fail");
  const info = await ur.json();
  if (!info.email || info.email_verified === false || info.email_verified === "false") return loginFail("fail");
  await init(env);
  return startSession(env, info.email, info.name || "", url);
}

async function verifyTurnstile(env, token, ip, host) {
  if (!env.TURNSTILE_SECRET) return true; // 還沒設定就先不檢查
  if (!token) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    });
    const d = await r.json();
    // 確認驗證是在我們自己的網站上完成的，不是別的網站拿來用的
    return Boolean(d.success) && (!d.hostname || d.hostname === host);
  } catch { return false; }
}

// Email 登入連結：寄一封有登入連結的信，15 分鐘內有效、只能用一次
async function emailLinkRequest(req, env, ctx, url) {
  if (!mailOn(env)) return json({ ok: false, error: "Email 登入還沒有開放，請用 Google 登入。" }, 503);
  let d; try { d = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  const email = String(d.email || "").trim().toLowerCase().slice(0, 100);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "請填寫正確的 Email" }, 400);
  const ip = req.headers.get("cf-connecting-ip") || "unknown";
  if (!(await verifyTurnstile(env, d.turnstile, ip, url.hostname))) return json({ ok: false, error: "驗證沒有通過，請重新整理頁面再試一次。", retry: true }, 403);
  await init(env);
  const ipHash = await sha256("rou:" + ip);
  const hour = new Date(Date.now() - 3600 * 1000).toISOString();
  const a = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_links WHERE ip_hash = ? AND created_at > ?").bind(ipHash, hour).first();
  const b = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_links WHERE email = ? AND created_at > ?").bind(email, hour).first();
  if ((a && a.n >= 6) || (b && b.n >= 3)) return json({ ok: false, error: "寄送太頻繁，請稍後再試，或先看看信箱裡有沒有之前的登入信。" }, 429);
  const t = randomToken();
  await env.DB.prepare("INSERT INTO login_links (token_hash, email, created_at, expires_at, ip_hash) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256("l:" + t), email, new Date().toISOString(), new Date(Date.now() + LINK_MINUTES * 60 * 1000).toISOString(), ipHash).run();
  sendMail(env, ctx, {
    to: email, subject: "Rou Wellness 預約登入連結",
    body: `你好，\n\n點下面的連結就能登入預約系統（${LINK_MINUTES} 分鐘內有效，只能使用一次）：\n\n${url.origin}/auth/email?t=${encodeURIComponent(t)}\n\n如果不是你本人要求的，不用理會這封信。${SIGN}`,
  });
  return json({ ok: true });
}

// 點信裡的連結會先看到一個「登入」按鈕，按下去才真的登入（避免信箱的安全掃描先把連結用掉）
function emailLinkPage(url) {
  const t = url.searchParams.get("t") || "";
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>登入預約系統｜Rou Wellness</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;display:grid;place-items:center;min-height:100vh}main{max-width:360px;padding:24px 16px;text-align:center}h1{font-size:22px;font-weight:500}button{font:inherit;padding:11px 32px;border-radius:999px;border:0;background:#A25D69;color:#fff;cursor:pointer}</style></head>
<body><main><h1>登入 Rou Wellness 預約系統</h1><form method="post" action="/auth/email"><input type="hidden" name="t" value="${esc(t)}"><button type="submit">登入</button></form></main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
}

async function emailLinkLogin(req, env, url) {
  let t = "";
  try { t = String((await req.formData()).get("t") || ""); } catch {}
  if (!t || t.length > 60) return loginFail("expired");
  await init(env);
  const h = await sha256("l:" + t);
  const r = await env.DB.prepare("UPDATE login_links SET used = 1 WHERE token_hash = ? AND used = 0 AND expires_at > ? RETURNING email")
    .bind(h, new Date().toISOString()).first();
  if (!r) return loginFail("expired");
  return startSession(env, r.email, "", url);
}

async function logout(req, env, url) {
  const t = getCookie(req, COOKIE);
  if (t) { await init(env); await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256("s:" + t)).run(); }
  return json({ ok: true }, 200, { "set-cookie": cookie(COOKIE, "", 0, isSecure(url)) });
}

async function me(req, env) {
  const u = await currentUser(req, env);
  if (env.DB) await init(env);
  const open = env.DB ? await newStudentsOpen(env) : false;
  return json({
    user: u ? { name: u.name, email: u.email, phone: u.phone } : null,
    newOpen: open, newStudent: Boolean(open && u && !(await hasHistory(env, u.email, ""))), trialPrices: open ? TRIAL_PRICES : {},
    google: googleOn(env), emailLogin: mailOn(env), turnstileSiteKey: env.TURNSTILE_SECRET ? env.TURNSTILE_SITE_KEY || "" : "",
  }, 200, { "cache-control": "no-store" });
}

async function myBookings(env, user) {
  const { results } = await env.DB.prepare(
    `SELECT b.id, b.status, b.seats, s.service, s.starts_at, s.minutes, r.name AS room FROM bookings b JOIN slots s ON s.id = b.slot_id ${ROOM_JOIN}
     WHERE b.user_id = ? AND b.status = 'booked' AND s.starts_at > ? ORDER BY s.starts_at LIMIT 50`
  ).bind(user.id, twNow()).all();
  const cut = twNow(CANCEL_BEFORE_HOURS);
  const nowIso = new Date().toISOString();
  const { results: wl } = await env.DB.prepare(
    `SELECT w.slot_id, w.status, w.offer_expires_at, s.service, s.starts_at, s.minutes,
       (SELECT COUNT(*) FROM waitlist x WHERE x.slot_id = w.slot_id AND x.status IN ('waiting', 'offered') AND x.id <= w.id) AS pos
     FROM waitlist w JOIN slots s ON s.id = w.slot_id
     WHERE w.user_id = ? AND w.status IN ('waiting', 'offered') AND s.status = 'open' AND s.starts_at > ? ORDER BY s.starts_at`
  ).bind(user.id, twNow(BOOK_BEFORE_HOURS)).all();
  const waits = (wl || []).filter((w) => w.status === "waiting" || w.offer_expires_at > nowIso).map((w) => ({
    slot_id: w.slot_id, service: w.service, when: zhWhen(w.starts_at, w.minutes), offered: w.status === "offered", until: w.offer_expires_at ? twShort(w.offer_expires_at) : "", pos: w.pos,
  }));
  const { results: pk } = await env.DB.prepare("SELECT * FROM packages WHERE lower(email) = lower(?) AND status = 'active' ORDER BY expires_on").bind(user.email).all();
  const st = await packageStats(env, pk || []);
  return json({ ok: true, items: (results || []).map((b) => ({
    id: b.id, service: b.service, when: zhWhen(b.starts_at, b.minutes), room: b.room || "", seats: b.seats || 1, canCancel: b.starts_at > cut,
  })), packages: (pk || []).map((p) => ({ plan: p.plan, used: st[p.id].used, future: st[p.id].future, left: st[p.id].left, expires: ymd(p.expires_on),
    due: secondDueText(p) })), waits, offerHours: OFFER_HOURS }, 200, { "cache-control": "no-store" });
}

async function myCancel(req, env, ctx, url, user) {
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  const b = await env.DB.prepare(
    "SELECT b.id, b.slot_id, b.name, b.email, b.status, b.seats, b.partners, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.id = ? AND b.user_id = ?"
  ).bind(Number(d.id), user.id).first();
  if (!b) return json({ ok: false, error: "找不到這筆預約。" }, 404);
  return doCancel(env, ctx, url, b);
}

// 登入後的 API 只接受從本站送出的請求
function sameSite(req, url) {
  if (req.headers.get("x-requested-with") !== "rou") return false;
  const o = req.headers.get("origin");
  return !o || new URL(o).host === url.host;
}

async function listSlots(env) {
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.service, s.starts_at, s.minutes, s.capacity, r.name AS room, ${TAKEN} AS taken, ${HELD} AS held
     FROM slots s ${ROOM_JOIN} WHERE s.status = 'open' AND s.starts_at > ? ORDER BY s.starts_at LIMIT 200`
  ).bind(new Date().toISOString(), twNow(BOOK_BEFORE_HOURS)).all();
  const items = (results || []).map((r) => ({
    id: r.id, service: r.service, date: r.starts_at.slice(0, 10), when: zhWhen(r.starts_at, r.minutes),
    left: Math.max(0, r.capacity - r.taken - r.held), room: r.room || "", group: needsPartners(r.service), friends: friendsFor(r.service),
  }));
  return json({ ok: true, items, bookBeforeHours: BOOK_BEFORE_HOURS, cancelBeforeHours: CANCEL_BEFORE_HOURS }, 200, { "cache-control": "no-store" });
}

async function book(req, env, ctx, url, user) {
  let d; try { d = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  const slotId = Number(d.slot_id);
  const name = String(d.name || "").trim().slice(0, 30);
  const contact = String(d.contact || "").trim().slice(0, 60);
  const note = String(d.note || "").trim().slice(0, 300);
  const email = user.email;
  if (!Number.isInteger(slotId)) return json({ ok: false, error: "請先選擇時段" }, 400);
  if (!name) return json({ ok: false, error: "請填寫姓名" }, 400);
  if (d.agree !== true) return json({ ok: false, error: "請先閱讀預約須知與條款，並勾選同意" }, 400);
  const termsVersion = String(d.terms || "").replace(/[^0-9a-f]/g, "").slice(0, 20);
  const slot = await env.DB.prepare("SELECT service FROM slots WHERE id = ?").bind(slotId).first();
  if (!slot) return json({ ok: false, error: "找不到這個時段，請重新整理頁面。", full: true }, 404);
  let partners = [];
  const need = friendsFor(slot.service);
  if (need) {
    if (contact.length < 6) return json({ ok: false, error: `${slot.service}請填寫你的聯絡電話` }, 400);
    const raw = Array.isArray(d.partners) ? d.partners.slice(0, need + 2) : [];
    partners = raw.map((x) => ({ name: String((x && x.name) || "").trim().slice(0, 30), phone: String((x && x.phone) || "").trim().slice(0, 30),
      email: String((x && x.email) || "").trim().toLowerCase().slice(0, 100) }))
      .filter((x) => x.name || x.phone || x.email);
    if (partners.length !== need || partners.some((x) => !x.name || x.phone.length < 6))
      return json({ ok: false, error: `${slot.service}是 ${need + 1} 人一起上課，請填寫朋友的姓名和電話` }, 400);
    if (partners.some((x) => x.email && !EMAIL_RE.test(x.email))) return json({ ok: false, error: "朋友的 Email 格式不正確，不確定的話可以先空著" }, 400);
    partners = partners.map((x) => (x.email ? x : { name: x.name, phone: x.phone }));
  }
  const seats = 1 + partners.length;
  // 開放新學員時：第一次預約要填完整姓名、手機和健康問卷
  const open = await newStudentsOpen(env);
  const myPhone = normPhone(contact);
  const emailNew = open && !(await hasHistory(env, email, ""));
  const health = cleanQuestionnaire(d.health);
  if (emailNew) {
    if (name.length < 2) return json({ ok: false, error: "第一次預約，請填寫完整姓名" }, 400);
    if (!isMobile(myPhone)) return json({ ok: false, error: "第一次預約，請填寫手機號碼（例如 0912345678），方便老師聯絡你" }, 400);
    if (!health) return json({ ok: false, error: "第一次預約，請填寫健康問卷" }, 400);
  }
  const trial = open ? await trialFor(env, slot.service, { name, email, phone: myPhone }, partners) : null;
  const since = new Date(Date.now() - 86400 * 1000).toISOString();
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM bookings WHERE user_id = ? AND created_at > ?").bind(user.id, since).first();
  if (recent && recent.n >= 10) return json({ ok: false, error: "今天預約太多次了，請直接傳訊息給老師" }, 429);
  const dup = await env.DB.prepare("SELECT id FROM bookings WHERE slot_id = ? AND status = 'booked' AND user_id = ?").bind(slotId, user.id).first();
  if (dup) return json({ ok: false, error: "你已經預約過這個時段了" }, 409);
  const token = randomToken();
  // 一個指令內同時檢查「時段開放、還沒截止、還有名額」，避免兩個人同時搶到最後一個位子
  const r = await env.DB.prepare(
    `INSERT INTO bookings (slot_id, user_id, name, email, contact, note, status, token, created_at, seats, partners, terms_version, agreed_at)
     SELECT s.id, ?, ?, ?, ?, ?, 'booked', ?, ?, ?, ?, ?, ? FROM slots s
     WHERE s.id = ? AND s.status = 'open' AND s.starts_at > ?
       AND ${TAKEN} + ? + ${HELD_OTHERS} <= s.capacity`
  ).bind(user.id, name, email, contact, note, token, new Date().toISOString(), seats, partners.length ? JSON.stringify(partners) : "", termsVersion, new Date().toISOString(),
    slotId, twNow(BOOK_BEFORE_HOURS), seats, new Date().toISOString(), user.id).run();
  if (!r.meta || r.meta.changes !== 1) {
    const left = await env.DB.prepare(`SELECT s.capacity - ${TAKEN} AS n FROM slots s WHERE s.id = ? AND s.status = 'open' AND s.starts_at > ?`)
      .bind(slotId, twNow(BOOK_BEFORE_HOURS)).first();
    if (left && left.n > 0 && left.n < seats) return json({ ok: false, error: `這個時段只剩 ${left.n} 個名額，不夠 ${seats} 個人，請選其他時段。`, full: true }, 409);
    return json({ ok: false, error: "這個時段剛好額滿或已關閉，請選其他時段。", full: true }, 409);
  }
  await env.DB.prepare("UPDATE users SET name = ?, phone = ? WHERE id = ?").bind(name, contact, user.id).run();
  await env.DB.prepare("UPDATE waitlist SET status = 'booked' WHERE slot_id = ? AND user_id = ? AND status IN ('waiting', 'offered')").bind(slotId, user.id).run();
  const s = await env.DB.prepare(`SELECT s.service, s.starts_at, s.minutes, ${ROOM_COLS} FROM slots s ${ROOM_JOIN} WHERE s.id = ?`).bind(slotId).first();
  const when = zhWhen(s.starts_at, s.minutes);
  const bookingId = (r.meta && r.meta.last_row_id) || ((await env.DB.prepare("SELECT id FROM bookings WHERE token = ?").bind(token).first()) || {}).id;
  const pkg = bookingId && !trial ? await linkPackage(env, bookingId, email, s.service, s.starts_at) : null; // 有方案的話，這堂算進方案堂數
  if (bookingId) await env.DB.prepare("UPDATE bookings SET phone_norm = ?, partner_phones = ?, trial_price = ?, new_student = ? WHERE id = ?")
    .bind(myPhone, "," + partners.map((x) => normPhone(x.phone)).filter(Boolean).join(",") + ",", trial ? trial.total : null, trial && trial.meNew ? 1 : 0, bookingId).run();
  if (health) await saveQuestionnaire(env, email, name, myPhone, health);
  const sameName = Boolean(trial && trial.meNew && (await sameNameElsewhere(env, name, email)));
  const deposit = Boolean(await depositSince(env)) && !isOnline(s.service) && !pkg && !trial;
  notify(env, ctx, "booked", url.origin, { ...s, token, when, name, email, contact, note, partners, deposit, pkg, trial, sameName, healthSaved: Boolean(health) });
  calSync(env, ctx, "create", { ...s, id: bookingId, name, email, contact, note, partners, pkg }); // 老師的日曆
  return json({ ok: true, service: s.service, when, email, mail: mailOn(env), prep: prepFor(s.service), pkg: pkgNote(pkg).trim(),
    calGoogle: googleCalLink(s), calIcs: icsLink(url.origin, token),
    deposit: trial ? trialPayNote(trial) : pkg ? "" : isOnline(s.service) ? onlinePayNote() : deposit ? depositNote() : "", payLabel: trial ? "首次體驗：" : isOnline(s.service) ? "付款：" : "訂金：", lineUrl: LINE_URL, partners: partners.map((x) => x.name), friendMail: partners.length > 0 && partners.every((x) => x.email) && mailOn(env),
    room: s.room_name || "", roomAddress: s.room_address || "", roomUrl: s.room_url || "" });
}

async function bookingByToken(env, token) {
  if (!token || token.length < 20 || token.length > 40) return null;
  await init(env);
  return env.DB.prepare(
    `SELECT b.id, b.slot_id, b.name, b.email, b.status, b.seats, b.partners, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.token = ?`
  ).bind(token).first();
}

async function cancelInfo(env, url) {
  const b = await bookingByToken(env, url.searchParams.get("t") || "");
  if (!b) return json({ ok: false, error: "找不到這筆預約，連結可能不完整。" }, 404);
  const canCancel = b.status === "booked" && b.starts_at > twNow(CANCEL_BEFORE_HOURS);
  return json({ ok: true, name: b.name, service: b.service, when: zhWhen(b.starts_at, b.minutes), status: b.status, canCancel, cancelBeforeHours: CANCEL_BEFORE_HOURS }, 200, { "cache-control": "no-store" });
}

async function cancelBooking(req, env, ctx, url) {
  let d; try { d = await req.json(); } catch { return json({ ok: false, error: "格式不正確" }, 400); }
  const b = await bookingByToken(env, String(d.token || ""));
  if (!b) return json({ ok: false, error: "找不到這筆預約。" }, 404);
  return doCancel(env, ctx, url, b);
}

async function doCancel(env, ctx, url, b) {
  if (b.status !== "booked") return json({ ok: true });
  if (b.starts_at <= twNow(CANCEL_BEFORE_HOURS)) return json({ ok: false, error: `開課前 ${CANCEL_BEFORE_HOURS} 小時內無法線上取消，請直接傳訊息給老師。` }, 409);
  const r = await env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'booked'").bind(new Date().toISOString(), b.id).run();
  if (r.meta && r.meta.changes === 1) {
    notify(env, ctx, "cancelled", url.origin, { ...b, partners: parsePartners(b.partners), when: zhWhen(b.starts_at, b.minutes) }, false);
    calSync(env, ctx, "delete", b);
    if (b.slot_id) await promoteWaitlist(env, ctx, b.slot_id, url.origin); // 空出來的位子通知候補
  }
  return json({ ok: true });
}

async function bookingAdminPage(env, url) {
  await init(env);
  const past = url.searchParams.get("past") === "1";
  const today = twNow().slice(0, 10);
  const q = past
    ? `SELECT s.*, r.name AS room FROM slots s ${ROOM_JOIN} WHERE s.starts_at < ? ORDER BY s.starts_at DESC LIMIT 200`
    : `SELECT s.*, r.name AS room FROM slots s ${ROOM_JOIN} WHERE s.starts_at >= ? ORDER BY s.starts_at LIMIT 300`;
  const { results: slots } = await env.DB.prepare(q).bind(today).all();
  const ids = (slots || []).map((s) => s.id);
  const bySlot = {};
  if (ids.length) {
    const { results: bs } = await env.DB.prepare(
      `SELECT id, slot_id, name, email, contact, note, status, created_at, seats, partners, paid_at, package_id, trial_price, new_student FROM bookings WHERE slot_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`
    ).bind(...ids).all();
    for (const b of bs || []) (bySlot[b.slot_id] ||= []).push(b);
  }
  const wlBySlot = {};
  if (ids.length) {
    const { results: ws } = await env.DB.prepare(
      `SELECT * FROM waitlist WHERE status IN ('waiting', 'offered') AND slot_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`).bind(...ids).all();
    for (const w of ws || []) (wlBySlot[w.slot_id] ||= []).push(w);
  }
  const nowIsoAdmin = new Date().toISOString();
  const waitInfo = (sid) => {
    const ws = wlBySlot[sid] || [];
    if (!ws.length) return "";
    return `<p class="wl">候補：${ws.map((w, i) => `${"①②③④⑤⑥⑦⑧⑨⑩"[i] || i + 1 + "."} ${esc(w.name)}${w.seats > 1 ? `（${w.seats} 人）` : ""}${w.status === "offered" ? (w.offer_expires_at > nowIsoAdmin ? `<span class="x">（已通知，保留到 ${esc(twShort(w.offer_expires_at))}）</span>` : '<span class="x">（保留時間已過）</span>') : ""}`).join("　")}</p>`;
  };
  const since = await depositSince(env);
  const payInfo = (b, online) => {
    if (b.package_id && b.status === "booked") return `<div class="pay paid">📦 用方案堂數 <a href="/admin/students?view=packages#p${b.package_id}">看方案</a></div>`;
    if (online) { // 線上課程：付全額，不會自動取消，只讓老師標記有沒有收到款
      if (b.status !== "booked") return "";
      if (b.paid_at) return `<div class="pay paid">💰 已付款 <button class="link" data-a="unpaid" data-id="${b.id}">取消標記</button></div>`;
      return `<div class="pay due">⏳ 等待付款（線上課程不會自動取消）<button class="go" data-a="paid" data-id="${b.id}">標記已付款</button></div>`;
    }
    if (!since || b.status !== "booked" || b.created_at < since) return "";
    if (b.paid_at) return `<div class="pay paid">💰 已付訂金 <button class="link" data-a="unpaid" data-id="${b.id}">取消標記</button></div>`;
    const due = new Date(Date.parse(b.created_at) + (DEPOSIT_HOURS + 8) * 3600 * 1000).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");
    return `<div class="pay due">⏳ 等待訂金（${due} 前，沒標記會自動取消）<button class="go" data-a="paid" data-id="${b.id}">標記已付訂金</button></div>`;
  };
  let lastDate = "";
  const cards = (slots || []).map((s) => {
    const bs = bySlot[s.id] || [];
    const active = bs.filter((b) => b.status === "booked");
    const taken = active.reduce((n, b) => n + (b.seats || 1), 0);
    const head = s.starts_at.slice(0, 10) !== lastDate ? `<h2 class="day">${esc(zhWhen(s.starts_at, s.minutes).split("）")[0])}）</h2>` : "";
    lastDate = s.starts_at.slice(0, 10);
    const people = bs.map((b) => `<li class="b-${b.status}"><div><b>${b.email ? studentLink(b.email, b.name) : esc(b.name)}</b>${(b.seats || 1) > 1 ? `（${b.seats} 人）` : ""}　<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>${b.contact ? "　" + esc(b.contact) : ""}${b.status === "cancelled" ? '　<span class="x">已取消</span>' : ""}
${parsePartners(b.partners).map((x) => `<div class="note">朋友：${esc(x.name)}　${esc(x.phone)}${x.email ? "　" + esc(x.email) : ""}</div>`).join("")}${b.note ? `<div class="note">${esc(b.note)}</div>` : ""}${b.trial_price && b.status === "booked" ? `<div class="pay due">🎁 首次體驗價 ${money(b.trial_price)}${b.new_student ? "・新學員" : ""}</div>` : ""}${payInfo(b, isOnline(s.service))}</div>${b.status === "booked" ? `<button class="del" data-a="cancel-booking" data-id="${b.id}">取消</button>` : ""}</li>`).join("");
    const full = taken >= s.capacity;
    const state = s.status === "closed" ? '<span class="tag closed">已關閉</span>' : full ? '<span class="tag full">額滿</span>' : '<span class="tag">開放中</span>';
    const toggle = s.status === "closed"
      ? `<button class="go" data-a="open" data-id="${s.id}">重新開放</button>`
      : `<button data-a="close" data-id="${s.id}">關閉時段</button>`;
    return `${head}<article class="${s.status === "closed" ? "s-closed" : ""}"><div class="top"><span><b>${esc(zhWhen(s.starts_at, s.minutes).split("）")[1])}</b>　${esc(s.service)}${s.room ? `　<span class="room">📍${esc(s.room)}</span>` : ""}</span>${state}</div>
<p class="cnt">已預約 ${taken} / ${s.capacity} 人</p>${people ? `<ul>${people}</ul>` : ""}${waitInfo(s.id)}
<div class="btns">${toggle}<button class="del" data-a="delete" data-id="${s.id}" data-n="${active.length}">刪除</button></div></article>`;
  }).join("") || `<p class="hint">${past ? "沒有過去的時段。" : "還沒有開放的時段，用上面的表單新增吧。"}</p>`;
  const { results: rooms = [] } = await env.DB.prepare("SELECT * FROM rooms ORDER BY id").all();
  const roomOpts = rooms.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join("");
  const roomField = rooms.length
    ? `<label class="full">教室<select name="room" required>${rooms.length > 1 ? '<option value="">請選擇教室</option>' : ""}${roomOpts}</select></label>`
    : `<p class="full hint" style="margin:0">還沒有教室，學員會看不到上課地點。可以先到最下面的「教室設定」新增。</p>`;
  const roomForm = (r) => `<form class="room-f" data-id="${r ? r.id : ""}">
<label>教室名稱<input name="name" maxlength="40" required value="${r ? esc(r.name) : ""}" placeholder="例如：樂彼皮拉提斯 北屯店"></label>
<label>地址<input name="address" maxlength="120" value="${r ? esc(r.address) : ""}" placeholder="選填"></label>
<label>地址與交通指引連結<input name="url" maxlength="300" inputmode="url" value="${r ? esc(r.guide_url) : ""}" placeholder="選填，例如 Google 地圖或門市說明的網址"></label>
<div class="btns"><button class="go" type="submit">${r ? "儲存" : "新增教室"}</button>${r ? `<button class="del" type="button" data-a="room-delete" data-id="${r.id}">刪除</button>` : ""}</div></form>`;
  const roomSection = `<details class="rooms"${rooms.length ? "" : " open"}><summary>教室設定（${rooms.length} 間）</summary>
<p class="hint">學員會在預約頁、預約成功信和上課提醒信看到這裡填的教室名稱、地址和指引連結。</p>
${rooms.map(roomForm).join("")}<h3>新增教室</h3>${roomForm(null)}</details>`;
  const svcOpts = Object.entries(SERVICES).map(([n, c]) => `<option value="${esc(n)}" data-cap="${c.capacity}"${c.friends ? ` data-fixed="1"` : ""}>${esc(n)}</option>`).join("");
  const warns = [];
  if (!mailOn(env)) warns.push("還沒有設定寄信（MAIL_URL、MAIL_SECRET）：學員收不到確認信，也不能用 Email 登入。");
  if (!googleOn(env)) warns.push("還沒有設定 Google 登入（GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET）。");
  if (!mailOn(env) && !googleOn(env)) warns.push("目前沒有任何登入方式，學員無法預約。");
  if (!rooms.length) warns.push("還沒有新增教室：請到最下面的「教室設定」新增，學員才看得到上課地點。");
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) warns.push("還沒有設定 Turnstile 機器人驗證（TURNSTILE_SITE_KEY、TURNSTILE_SECRET）。");
  const mailHint = warns.map((w) => `<p class="warn">⚠️ ${esc(w)}</p>`).join("");
  const depositBox = since
    ? `<div class="dep on"><div><b>訂金制度：開啟中</b><p>預約後 ${DEPOSIT_HOURS} 小時內沒有被標記「已付訂金」的預約，會自動取消並寄信通知學員。確認信會附上付款說明。</p></div><button data-a="deposit-off" data-id="0">關閉</button></div>`
    : `<div class="dep"><div><b>訂金制度：關閉中</b><p>開啟後，新預約的確認信會附上 LINE 付款說明（訂金 ${DEPOSIT_AMOUNT} 元），你在下面的預約旁按「標記已付訂金」；${DEPOSIT_HOURS} 小時內沒標記的會自動取消。開啟前的預約不受影響。</p></div><button class="go" data-a="deposit-on" data-id="0">開啟</button></div>`;
  const newBox = (await newStudentsOpen(env))
    ? `<div class="dep on"><div><b>開放新學員：開啟中</b><p>第一次預約要填健康問卷，並套用首次體驗價。</p></div><button data-a="newstu-off" data-id="0">關閉</button></div>`
    : `<div class="dep"><div><b>開放新學員：關閉中</b><p>開啟後，第一次預約要填健康問卷，並套用首次體驗價。</p></div><button class="go" data-a="newstu-on" data-id="0">開啟</button></div>`;
  const html = `<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>預約管理</title>
<style>body{margin:0;background:#FAF4F1;color:#554F49;font:16px/1.8 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:680px;margin:0 auto;padding:24px 16px 60px}${NAV_CSS}h1{font-size:22px;margin:0 0 4px}.hint{color:#736861;font-size:14px;margin:0 0 20px}.warn{background:#FCEBDD;border-radius:12px;padding:8px 14px;font-size:14px;margin:0 0 8px}
form.add{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:16px 18px;margin:0 0 24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}form.add h2{grid-column:1/-1;font-size:17px;margin:0}form.add label{display:grid;gap:4px;font-size:14px;color:#736861}form.add .full{grid-column:1/-1}
input,select{font:inherit;color:#554F49;background:#fff;border:1px solid #EBD7D9;border-radius:10px;padding:7px 10px;min-width:0}
.tabs{display:flex;gap:14px;font-size:14px;margin:0 0 8px}.tabs a{color:#736861}.tabs a.on{color:#A25D69;font-weight:500}
h2.day{font-size:16px;margin:26px 0 8px;color:#A25D69}
article{background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:14px 18px;margin-bottom:12px}.s-closed{opacity:.65}.top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}.tag{font-size:13px;color:#2F6F5E}.tag.full{color:#A25D69}.tag.closed{color:#736861}.cnt{margin:2px 0;font-size:14px;color:#736861}
ul{list-style:none;margin:8px 0 0;padding:0}li{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:8px 0;border-top:1px dashed #EBD7D9;word-break:break-word}li.b-cancelled{color:#A99D96}li a{color:#A25D69}.x{font-size:13px}.note{font-size:14px;color:#736861;white-space:pre-wrap}
.btns{display:flex;gap:10px;margin-top:10px}button{font:inherit;font-size:14px;padding:5px 14px;border-radius:999px;border:1px solid #A25D69;background:#fff;color:#A25D69;cursor:pointer;white-space:nowrap}button.go{background:#A25D69;color:#fff}button.del{border-color:#C9B8B0;color:#736861}
.room{font-size:14px;color:#736861}.wl{margin:8px 0 0;font-size:14px;color:#A25D69;background:#F8E5E9;border-radius:10px;padding:4px 12px}
.dep{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:12px 16px;margin:0 0 16px}.dep.on{border-color:#2F6F5E}.dep p{margin:2px 0 0;font-size:13.5px;color:#736861}
.pay{font-size:14px;margin-top:4px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pay.paid{color:#2F6F5E}.pay.due{color:#A25D69}.pay button{font-size:13px;padding:2px 12px}button.link{border:0;background:none;color:#736861;text-decoration:underline;padding:0}
details.rooms{margin-top:36px;background:#fff;border:1px solid #EBD7D9;border-radius:16px;padding:14px 18px}details.rooms summary{cursor:pointer;font-weight:500}details.rooms h3{font-size:15px;margin:18px 0 6px}
.room-f{display:grid;gap:8px;padding:12px 0;border-top:1px dashed #EBD7D9}.room-f label{display:grid;gap:4px;font-size:14px;color:#736861}
@media (max-width:520px){form.add{grid-template-columns:1fr}}</style></head>
<body><main>${ADMIN_NAV("bk")}<h1>學員預約管理</h1><p class="hint">在這裡開放時段，學員登入後就能在 <a href="/booking/">/booking/</a> 頁面選時段（這個網址沒有放在網站選單上，請自己傳給學員），預約和取消都會寄信通知學員和你。開課前 ${BOOK_BEFORE_HOURS} 小時停止線上預約，${CANCEL_BEFORE_HOURS} 小時內學員不能自行取消。</p>${mailHint}${depositBox}${newBox}
<form class="add" id="add"><h2>新增時段</h2>
<label class="full">服務<select name="service">${svcOpts}</select></label>
${roomField}
<label>日期<input type="date" name="date" required min="${today}"></label>
<label>開始時間<input type="time" name="time" required step="300"></label>
<label>課程長度（分鐘）<input type="number" name="minutes" value="60" min="15" max="240" step="5" required></label>
<label>人數上限<input type="number" name="capacity" value="1" min="1" max="20" required></label>
<label class="full">每週重複<select name="weeks"><option value="1">只有這一次</option>${[2, 4, 8, 12].map((n) => `<option value="${n}">連續 ${n} 週（同一天同時間）</option>`).join("")}</select></label>
<div class="full"><button class="go" type="submit">新增時段</button></div></form>
<div class="tabs"><a href="/admin/booking"${past ? "" : ' class="on"'}>今天以後</a><a href="/admin/booking?past=1"${past ? ' class="on"' : ""}>過去的時段</a></div>
${cards}${roomSection}</main>
<script>
const f=document.getElementById("add");
const syncCap=()=>{const o=f.service.selectedOptions[0];f.capacity.value=o.dataset.cap;f.capacity.readOnly=!!o.dataset.fixed;f.capacity.title=o.dataset.fixed?"這個服務固定 "+o.dataset.cap+" 人一起上課":""};
f.service.addEventListener("change",syncCap);syncCap();
async function send(body){const r=await fetch("/admin/booking/action",{method:"POST",headers:{"content-type":"application/json","x-requested-with":"admin"},body:JSON.stringify(body)});let j={};try{j=await r.json()}catch{}if(r.ok&&j.ok)location.reload();else alert(j.error||"失敗了，請再試一次");}
f.addEventListener("submit",async e=>{e.preventDefault();const b=f.querySelector("button");b.disabled=true;
await send({action:"add",service:f.service.value,room:f.room?Number(f.room.value)||0:0,date:f.date.value,time:f.time.value,minutes:Number(f.minutes.value),capacity:Number(f.capacity.value),weeks:Number(f.weeks.value)});b.disabled=false});
document.querySelectorAll(".room-f").forEach(rf=>rf.addEventListener("submit",async e=>{e.preventDefault();const b=rf.querySelector("button");b.disabled=true;
await send({action:rf.dataset.id?"room-save":"room-add",id:Number(rf.dataset.id)||0,name:rf.name.value,address:rf.address.value,url:rf.url.value});b.disabled=false}));
document.addEventListener("click",async e=>{const b=e.target.closest("button[data-a]");if(!b)return;const a=b.dataset.a;
if(a==="deposit-on"&&!confirm("開啟訂金制度後，從現在起的新預約都要在 24 小時內被標記「已付訂金」，否則會自動取消。確定開啟嗎？"))return;
if(a==="newstu-on"&&!confirm("開啟後，第一次預約的人要填健康問卷，並自動套用首次體驗價。確定開放新學員嗎？"))return;
if(a==="newstu-off"&&!confirm("關閉後，不會再出現健康問卷和體驗價。確定嗎？"))return;
if(a==="deposit-off"&&!confirm("關閉後，不會再自動取消未付訂金的預約，確認信也不會附付款說明。確定關閉嗎？"))return;
if(a==="room-delete"&&!confirm("確定要刪除這間教室嗎？已經開的時段會變成沒有地點，學員收到的信也不會有地址。"))return;
if(a==="delete"&&!confirm(Number(b.dataset.n)>0?"這個時段還有學員預約，刪除後會寄取消通知給這些學員，預約紀錄也會一起刪掉。確定嗎？":"確定要刪除這個時段嗎？"))return;
if(a==="cancel-booking"&&!confirm("確定要取消這位學員的預約嗎？系統會寄信通知學員。"))return;
b.disabled=true;await send({action:a,id:Number(b.dataset.id)});b.disabled=false});
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

async function bookingAdminAction(req, env, ctx, url) {
  if (req.headers.get("x-requested-with") !== "admin") return json({ ok: false }, 403);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ ok: false }, 403);
  let d; try { d = await req.json(); } catch { return json({ ok: false }, 400); }
  await init(env);
  if (d.action === "add") {
    if (!Object.hasOwn(SERVICES, d.service)) return json({ ok: false, error: "服務項目不正確" }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "") || !/^\d{2}:\d{2}$/.test(d.time || "")) return json({ ok: false, error: "請填寫日期與時間" }, 400);
    const minutes = Number(d.minutes), capacity = Number(d.capacity), weeks = Number(d.weeks) || 1;
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 240) return json({ ok: false, error: "課程長度請填 15–240 分鐘" }, 400);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) return json({ ok: false, error: "人數上限請填 1–20" }, 400);
    if (friendsFor(d.service) && capacity !== SERVICES[d.service].capacity) return json({ ok: false, error: `${d.service}固定 ${SERVICES[d.service].capacity} 人一起上課` }, 400);
    if (!Number.isInteger(weeks) || weeks < 1 || weeks > 12) return json({ ok: false, error: "重複週數不正確" }, 400);
    const roomCount = await env.DB.prepare("SELECT COUNT(*) AS n FROM rooms").first();
    let roomId = null;
    if (roomCount && roomCount.n > 0) {
      const room = await env.DB.prepare("SELECT id FROM rooms WHERE id = ?").bind(Number(d.room) || 0).first();
      if (!room) return json({ ok: false, error: "請選擇教室" }, 400);
      roomId = room.id;
    }
    const [y, m, day] = d.date.split("-").map(Number);
    const now = new Date().toISOString();
    const stmts = [];
    const clash = [];
    for (let i = 0; i < weeks; i++) {
      const dt = new Date(Date.UTC(y, m - 1, day + i * 7)).toISOString().slice(0, 10);
      const startsAt = `${dt} ${d.time}`;
      if (startsAt <= twNow()) continue;
      const same = await env.DB.prepare("SELECT id FROM slots WHERE starts_at = ? AND status = 'open'").bind(startsAt).first();
      if (same) { clash.push(dt); continue; }
      stmts.push(env.DB.prepare("INSERT INTO slots (service, room_id, starts_at, minutes, capacity, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)")
        .bind(d.service, roomId, startsAt, minutes, capacity, now));
    }
    if (!stmts.length) return json({ ok: false, error: clash.length ? "這些時間已經有開放的時段了：" + clash.join("、") : "時間已經過了，請選之後的時間" }, 400);
    await env.DB.batch(stmts);
    return json({ ok: true, added: stmts.length, skipped: clash });
  }
  if (d.action === "room-add" || d.action === "room-save") {
    const name = String(d.name || "").trim().slice(0, 40);
    const address = String(d.address || "").trim().slice(0, 120);
    const guide = String(d.url || "").trim().slice(0, 300);
    if (!name) return json({ ok: false, error: "請填寫教室名稱" }, 400);
    if (guide && !/^https?:\/\/\S+$/.test(guide)) return json({ ok: false, error: "指引連結要是 https:// 開頭的完整網址" }, 400);
    if (d.action === "room-add") await env.DB.prepare("INSERT INTO rooms (name, address, guide_url, created_at) VALUES (?, ?, ?, ?)").bind(name, address, guide, new Date().toISOString()).run();
    else await env.DB.prepare("UPDATE rooms SET name = ?, address = ?, guide_url = ? WHERE id = ?").bind(name, address, guide, Number(d.id)).run();
    return json({ ok: true });
  }
  if (d.action === "deposit-on") { if (!(await depositSince(env))) await setSetting(env, "deposit_since", new Date().toISOString()); return json({ ok: true }); }
  if (d.action === "deposit-off") { await setSetting(env, "deposit_since", ""); return json({ ok: true }); }
  if (d.action === "newstu-on" || d.action === "newstu-off") { await setSetting(env, "new_students", d.action === "newstu-on" ? "1" : ""); return json({ ok: true }); }
  const id = Number(d.id);
  if (!Number.isInteger(id)) return json({ ok: false }, 400);
  if (d.action === "paid") await env.DB.prepare("UPDATE bookings SET paid_at = ? WHERE id = ?").bind(new Date().toISOString(), id).run();
  else if (d.action === "unpaid") await env.DB.prepare("UPDATE bookings SET paid_at = NULL WHERE id = ?").bind(id).run();
  else if (d.action === "room-delete") await env.DB.prepare("DELETE FROM rooms WHERE id = ?").bind(id).run();
  else if (d.action === "close") await env.DB.prepare("UPDATE slots SET status = 'closed' WHERE id = ?").bind(id).run();
  else if (d.action === "open") { await env.DB.prepare("UPDATE slots SET status = 'open' WHERE id = ?").bind(id).run(); await promoteWaitlist(env, ctx, id, url.origin); }
  else if (d.action === "delete") {
    const { results: bs } = await env.DB.prepare(
      "SELECT b.id, b.name, b.email, b.seats, b.partners, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.slot_id = ? AND b.status = 'booked'"
    ).bind(id).all();
    await env.DB.batch([
    env.DB.prepare("DELETE FROM bookings WHERE slot_id = ?").bind(id),
      env.DB.prepare("DELETE FROM waitlist WHERE slot_id = ?").bind(id),
      env.DB.prepare("DELETE FROM slots WHERE id = ?").bind(id),
    ]);
    for (const b of bs || []) if (b.starts_at > twNow()) notify(env, ctx, "cancelled", url.origin, { ...b, partners: parsePartners(b.partners), when: zhWhen(b.starts_at, b.minutes) }, true);
    for (const b of bs || []) calSync(env, ctx, "delete", b);
  }
  else if (d.action === "cancel-booking") {
    const b = await env.DB.prepare(
      "SELECT b.slot_id, b.name, b.email, b.seats, b.partners, s.service, s.starts_at, s.minutes FROM bookings b JOIN slots s ON s.id = b.slot_id WHERE b.id = ? AND b.status = 'booked'"
    ).bind(id).first();
    const r = await env.DB.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status = 'booked'").bind(new Date().toISOString(), id).run();
    if (b && r.meta && r.meta.changes === 1 && b.starts_at > twNow()) notify(env, ctx, "cancelled", url.origin, { ...b, partners: parsePartners(b.partners), when: zhWhen(b.starts_at, b.minutes) }, true);
    if (b && r.meta && r.meta.changes === 1) { calSync(env, ctx, "delete", { ...b, id }); await promoteWaitlist(env, ctx, b.slot_id, url.origin); }
  }
  else return json({ ok: false }, 400);
  return json({ ok: true });
}

export default {
  async scheduled(event, env, ctx) {
    if (event.cron === "0 12 * * *") { ctx.waitUntil(sendReminders(env, ctx)); ctx.waitUntil(packageNotices(env, ctx)); ctx.waitUntil(scheduleNotices(env, ctx)); } // 每天晚上 8 點
    else ctx.waitUntil(cancelUnpaid(env, ctx).then(() => promoteAll(env, ctx))); // 每小時：檢查訂金，再看候補有沒有位子
  },
  async fetch(req, env, ctx) {
    return withSecurityHeaders(await route(req, env, ctx));
  },
};

// 每個回應都加上安全標頭：不准被別的網站用 iframe 嵌入（防止騙點擊管理頁的按鈕）、瀏覽器不要猜檔案類型
function withSecurityHeaders(res) {
  const r = new Response(res.body, res);
  r.headers.set("x-frame-options", "DENY");
  r.headers.set("x-content-type-options", "nosniff");
  if (!r.headers.has("referrer-policy")) r.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  if ((r.headers.get("content-type") || "").includes("text/html")) r.headers.set("content-security-policy", "frame-ancestors 'none'");
  return r;
}

async function route(req, env, ctx) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === "/api/feedback") {
        if (!env.DB) return json({ items: [], error: "not-configured" }, 503);
        if (req.method === "POST") return await submit(req, env);
        if (req.method === "GET") return await listApproved(env);
        return json({ ok: false }, 405);
      }
      if (p.startsWith("/auth/") || p === "/api/me" || p === "/api/logout" || p === "/api/login-link" || p.startsWith("/api/my/") || p === "/api/booking/slots" || p === "/api/booking") {
        if (!env.DB) return json({ ok: false, error: "線上預約還沒有開放。" }, 503);
        if (p === "/auth/google") return googleStart(env, url);
        if (p === "/auth/google/callback") return await googleCallback(req, env, url);
        if (p === "/auth/email") return req.method === "POST" ? await emailLinkLogin(req, env, url) : emailLinkPage(url);
        if (p === "/api/me") return await me(req, env);
        if (p === "/api/booking/slots") { await init(env); return await listSlots(env); }
        if (req.method !== "GET" && !sameSite(req, url)) return json({ ok: false }, 403);
        if (p === "/api/login-link") return req.method === "POST" ? await emailLinkRequest(req, env, ctx, url) : json({ ok: false }, 405);
        if (p === "/api/logout") return req.method === "POST" ? await logout(req, env, url) : json({ ok: false }, 405);
        const user = await currentUser(req, env);
        if (!user) return json({ ok: false, error: "請先登入。", login: true }, 401);
        if (p === "/api/booking") return req.method === "POST" ? await book(req, env, ctx, url, user) : json({ ok: false }, 405);
        if (p === "/api/my/bookings") return await myBookings(env, user);
        if (p === "/api/my/waitlist") return req.method === "POST" ? await waitlistAction(req, env, ctx, url, user) : json({ ok: false }, 405);
        if (p === "/api/my/cancel") return req.method === "POST" ? await myCancel(req, env, ctx, url, user) : json({ ok: false }, 405);
        return json({ ok: false }, 404);
      }
      if (p === "/api/booking/ics") return env.DB ? await bookingIcs(env, url) : new Response("Not found", { status: 404 });
      if (p === "/api/booking/cancel") {
        if (!env.DB) return json({ ok: false, error: "線上預約還沒有開放。" }, 503);
        if (req.method === "GET") return await cancelInfo(env, url);
        if (req.method === "POST") return await cancelBooking(req, env, ctx, url);
        return json({ ok: false }, 405);
      }
      if (p === "/api/post" || p === "/api/comment" || p === "/api/like") {
        if (!env.DB) return json({ ok: false, error: "目前暫時無法使用。" }, 503);
        if (p === "/api/post") return req.method === "GET" ? await postInfo(env, url) : json({ ok: false }, 405);
        if (req.method !== "POST") return json({ ok: false }, 405);
        if (!sameSite(req, url)) return json({ ok: false }, 403);
        if (p === "/api/comment") return await addComment(req, env, ctx, url);
        return await toggleLike(req, env, url);
      }
      if (p === "/admin/comments" || p === "/admin/comments/" || p === "/admin/comments/action") {
        const a = await adminGate(req, env);
        if (a !== true) return a;
        if (!env.DB) return new Response("資料庫還沒有連上。", { status: 503 });
        if (p === "/admin/comments/action") return req.method === "POST" ? await commentAdminAction(req, env, url) : json({ ok: false }, 405);
        return await commentAdminPage(env, url);
      }
      if (p.startsWith("/practice/")) {
        if (!env.DB) return new Response("Not found", { status: 404 });
        return await practicePage(env, decodeURIComponent(p.slice("/practice/".length)).replace(/\/$/, ""));
      }
      if (p === "/admin/students" || p === "/admin/students/" || p === "/admin/students/action" || p === "/admin/students/one" || p === "/admin/students/records") {
        const a = await adminGate(req, env);
        if (a !== true) return a;
        if (!env.DB) return new Response("資料庫還沒有連上。", { status: 503 });
        if (p === "/admin/students/action") return req.method === "POST" ? await studentAdminAction(req, env, url) : json({ ok: false }, 405);
        if (p === "/admin/students/records") return req.method === "POST" ? await studentRecordAction(req, env, ctx, url) : json({ ok: false }, 405);
        if (p === "/admin/students/one") return await studentDetailPage(env, url);
        return url.searchParams.get("view") === "packages" ? await studentAdminPage(env) : await studentListPage(env);
      }
      if (p === "/admin/booking" || p === "/admin/booking/" || p === "/admin/booking/action") {
        const a = await adminGate(req, env);
        if (a !== true) return a;
        if (!env.DB) return new Response("資料庫還沒有連上。", { status: 503 });
        if (p === "/admin/booking/action") return req.method === "POST" ? await bookingAdminAction(req, env, ctx, url) : json({ ok: false }, 405);
        return await bookingAdminPage(env, url);
      }
      if (p === "/admin/export") {
        const a = await adminGate(req, env);
        if (a !== true) return a;
        if (!env.DB) return new Response("資料庫還沒有連上。", { status: 503 });
        return await backupExport(env);
      }
      if (p === "/admin" || p === "/admin/" || p === "/admin/feedback" || p === "/admin/feedback/" || p === "/admin/action") {
        const a = await adminGate(req, env);
        if (a !== true) return a;
        if (!env.DB) return new Response("資料庫還沒有連上。", { status: 503 });
        if (p === "/admin/action") return req.method === "POST" ? await adminAction(req, env, url) : json({ ok: false }, 405);
        if (p.startsWith("/admin/feedback")) return await adminPage(env);
        return await adminHome(env, url);
      }
    } catch (e) {
      return json({ ok: false, error: "server-error" }, 500);
    }
    if (env.ASSETS) return await scheduledAsset(req, env);
    return new Response("Not found", { status: 404 });
}

// ---------------------------------------------------------------- 排程發文
// build.py 替每個排程日先做好那天的網站版本，放在 site/_v/日期/，排程表在 schedule.js。
// 讀者打開網頁時，依台灣的日期拿「最近一個已經到的排程日」的版本；還沒到的文章不會被看到。
const twDate = (env) => (env.SCHEDULE_TODAY || twNow().slice(0, 10)); // SCHEDULE_TODAY 只有測試時會設定
function snapshotFor(env, path) {
  const today = twDate(env);
  let hit = null;
  for (const s of SCHEDULE) if (s.date <= today && s.files.includes(path)) hit = s.date;
  return hit;
}
async function scheduledAsset(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  // 排程版本只給 worker 內部用，直接打網址一律當作找不到
  if (path === "/_v" || path.startsWith("/_v/")) return env.ASSETS.fetch(new Request(url.origin + "/__not-found__", req));
  let day = snapshotFor(env, path);
  if (!day && !path.endsWith("/") && !path.split("/").pop().includes(".") && snapshotFor(env, path + "/")) {
    return Response.redirect(url.origin + path + "/" + url.search, 307); // /posts/abc → /posts/abc/
  }
  if (!day) return env.ASSETS.fetch(req);
  const res = await env.ASSETS.fetch(new Request(url.origin + "/_v/" + day + path + url.search, req));
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "public, max-age=0, must-revalidate"); // 換日時馬上看到新文章
  return out;
}
async function assetText(env, origin, path) {
  const day = snapshotFor(env, path);
  const r = await env.ASSETS.fetch(new Request(origin + (day ? "/_v/" + day : "") + path));
  return r.ok ? r : null;
}

// 每天晚上 8 點檢查排程：剩 3 篇時先提醒，最後一篇發出的那天再通知「排程沒有文章了」
async function scheduleNotices(env, ctx) {
  if (!SCHEDULE.length || !env.DB || !mailOn(env)) return;
  await init(env);
  const today = twDate(env);
  const left = SCHEDULE.filter((s) => s.date > today);
  const last = SCHEDULE[SCHEDULE.length - 1].date;
  let kind = null;
  if (last === today) kind = "empty";
  else if (left.length === 3) kind = "low";
  if (!kind) return;
  const key = kind + ":" + last;
  if ((await getSetting(env, "schedule_notice")) === key) return;
  await setSetting(env, "schedule_notice", key);
  const list = left.map((s) => `${ymd(s.date)}　${s.titles.join("、")}`).join("\n");
  if (kind === "empty") sendMail(env, ctx, {
    teacherSubject: "排程文章已經發完了",
    teacherBody: `今天（${ymd(today)}）發出的「${SCHEDULE[SCHEDULE.length - 1].titles.join("、")}」是排程裡的最後一篇，明天開始就沒有新文章了。\n\n想繼續每天發文的話，再跟 Claude 說要寫新的文章就可以了。`,
  });
  else sendMail(env, ctx, {
    teacherSubject: `排程文章只剩 ${left.length} 篇`,
    teacherBody: `提醒您，排程中的文章只剩 ${left.length} 篇，最後一篇在 ${ymd(last)} 發出：\n\n${list}\n\n想繼續每天發文的話，可以開始準備下一批文章了。`,
  });
}
