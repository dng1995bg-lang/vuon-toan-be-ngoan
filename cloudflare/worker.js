/**
 * Vườn Toán Bé Ngoan — Cloudflare Worker + D1 Production API & Static Assets Handler.
 * Follows Cloudflare Workers best practices:
 * - Zero module-level mutable request state
 * - Web Crypto PBKDF2-SHA256 (100,000 iterations) + crypto.subtle.timingSafeEqual
 * - Cryptographically secure session tokens stored as SHA-256 hashes in D1
 * - Atomic D1 batch writes, play_id idempotency, strict topic/game validation, Same-Origin CSRF checks
 * - Structured JSON logging & explicit error handling
 */

const SESSION_COOKIE = 'vtbn_session';
const SESSION_TTL_SEC = 14 * 86400;
const PBKDF2_ITERATIONS = 100000;
const MAX_BODY_BYTES = 128 * 1024;

const ALL_STICKER_IDS = [
  'stk-apple', 'stk-bunny', 'stk-star', 'stk-rose',
  'stk-bear', 'stk-sun', 'stk-butterfly', 'stk-rainbow',
  'stk-cat', 'stk-cupcake', 'stk-rocket', 'stk-owl',
  'stk-fox', 'stk-frog', 'stk-crown', 'stk-train',
  'stk-clock', 'stk-giraffe', 'stk-bee', 'stk-balloon',
  'stk-trophy', 'stk-unicorn', 'stk-castle', 'stk-diamond',
];

const VALID_AVATARS = new Set(['bear', 'bunny', 'cat', 'fox', 'owl', 'frog', 'duck', 'bee']);
const VALID_CERT_THEMES = new Set(['rose', 'star', 'crown', 'garden']);
const VALID_GAMES_BY_TOPIC = new Map([
  ['numbers', new Set(['num-count-garden', 'num-fill-jar', 'num-compare', 'num-find-group', 'num-more-less-one'])],
  ['split_merge', new Set(['sm-share-cakes', 'sm-magic-merge', 'sm-number-house', 'sm-five-fingers', 'sm-hidden-box'])],
  ['thinking', new Set(['think-odd-one', 'think-sort-baskets', 'think-clue-detective', 'think-shadow-match', 'think-logic-pair'])],
  ['measurement', new Set(['meas-compare', 'meas-order', 'meas-blocks', 'meas-heavy-light', 'meas-full-empty'])],
  ['time_daily', new Set(['time-day-parts', 'time-sequence', 'time-clock-week', 'time-day-night', 'time-week-seasons'])],
  ['patterns', new Set(['pat-train', 'pat-color-chain', 'pat-matrix-2x2', 'pat-matrix-3x3', 'pat-symmetry'])],
]);

const THEME_MAP = {
  numbers: 'rose',
  split_merge: 'star',
  thinking: 'crown',
  measurement: 'garden',
  time_daily: 'star',
  patterns: 'crown',
};

const encoder = new TextEncoder();

function utcNowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function vnDateStr(offsetDays = 0) {
  // Vietnam UTC+7 date string YYYY-MM-DD
  const ms = Date.now() + 7 * 3600 * 1000 + offsetDays * 86400 * 1000;
  return new Date(ms).toISOString().slice(0, 10);
}

function cleanStr(val, maxLen = 200) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function parseIntStrict(val, fallback = null) {
  if (val === undefined || val === null || typeof val === 'boolean') return fallback;
  if (typeof val === 'number' && Number.isInteger(val)) return val;
  if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
    const n = Number(val.trim());
    if (Number.isSafeInteger(n)) return n;
  }
  return fallback;
}

function validId(raw) {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlRandom(byteLen = 32) {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  let bin = '';
  for (const b of buf) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return bytesToHex(new Uint8Array(digest));
}

async function hashPassword(password) {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 100000 || !salt || !expected) {
    return false;
  }
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    expected.byteLength * 8
  );
  const actual = new Uint8Array(bits);
  if (actual.byteLength !== expected.byteLength) return false;
  return crypto.subtle.timingSafeEqual(actual, expected);
}

function getCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function checkSameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    const reqUrl = new URL(request.url);
    const origUrl = new URL(origin);
    return origUrl.host.toLowerCase() === reqUrl.host.toLowerCase();
  } catch {
    return false;
  }
}

function jsonResponse(payload, status = 200, request = null, cookieOpts = null) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(self)',
  });
  const isHttps = request ? new URL(request.url).protocol === 'https:' : true;
  const securePart = isHttps ? '; Secure' : '';
  if (cookieOpts?.set) {
    headers.set(
      'Set-Cookie',
      `${SESSION_COOKIE}=${cookieOpts.set}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SEC}${securePart}`
    );
  } else if (cookieOpts?.clear) {
    headers.set(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${securePart}`
    );
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readJsonBody(request) {
  if (!checkSameOrigin(request)) {
    return { error: 'Yêu cầu bị từ chối do khác nguồn (Origin mismatch).', status: 403 };
  }
  const ct = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/json') {
    return { error: 'Yêu cầu Content-Type: application/json.', status: 415 };
  }
  const cl = request.headers.get('Content-Length');
  if (cl && Number(cl) > MAX_BODY_BYTES) {
    return { error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.', status: 413 };
  }
  let raw = '';
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {}
        return { error: 'Dữ liệu gửi lên vượt quá giới hạn cho phép.', status: 413 };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  }
  if (!raw.trim()) return { data: {} };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Payload phải là JSON object.', status: 400 };
    }
    return { data: parsed };
  } catch {
    return { error: 'Định dạng JSON không hợp lệ.', status: 400 };
  }
}

async function getCurrentUser(request, db) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token || token.length > 128) return null;
  const tokenHash = await sha256Hex(token);
  const nowIso = utcNowIso();
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.role, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (row.expires_at < nowIso) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    created_at: row.created_at,
  };
}

async function createSession(db, userId) {
  const rawToken = base64UrlRandom(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SEC * 1000);
  const nowIso = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const expIso = expires.toISOString().replace(/\.\d{3}Z$/, 'Z');
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(nowIso),
    db
      .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(tokenHash, userId, nowIso, expIso),
  ]);
  return rawToken;
}

async function listChildren(db, userId) {
  const res = await db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM certificates cert WHERE cert.child_id = c.id) AS certificates_count,
              (SELECT COUNT(*) FROM unlocked_stickers stk WHERE stk.child_id = c.id) AS stickers_count,
              (SELECT COUNT(*) FROM game_progress gp WHERE gp.child_id = c.id AND gp.best_flowers >= 1) AS completed_games
       FROM children c
       WHERE c.user_id = ?
       ORDER BY c.id ASC`
    )
    .bind(userId)
    .all();
  return res.results || [];
}

async function ensureSeeded(db) {
  const countRow = await db.prepare('SELECT COUNT(*) AS c FROM users').first();
  if (countRow && countRow.c > 0) return;

  const now = utcNowIso();
  const today = vnDateStr(0);
  const yesterday = vnDateStr(-1);
  const parentHash = await hashPassword('123456');
  const teacherHash = await hashPassword('123456');

  // Insert demo parent idempotently (UNIQUE email guards concurrent cold starts)
  const pRes = await db
    .prepare('INSERT OR IGNORE INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind('phuhuynh@vuontoan.vn', 'Mẹ Minh Anh', 'parent', parentHash, now)
    .run();
  if (!pRes.meta?.changes) return;
  const parentId = pRes.meta.last_row_id;

  // Child 1: Bé Bông
  const c1Res = await db
    .prepare(
      `INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(parentId, 'Bé Bông', 4, 'Lớp Chồi 1 (4-5 tuổi)', 'bunny', 68, 4, today, now)
    .run();
  const c1 = c1Res.meta.last_row_id;

  // Child 2: Bé Bin
  const c2Res = await db
    .prepare(
      `INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(parentId, 'Bé Bin', 5, 'Lớp Lá 2 (4-5 tuổi)', 'bear', 112, 6, yesterday, now)
    .run();
  const c2 = c2Res.meta.last_row_id;

  const stmts = [];
  const bongProg = [
    ['numbers', 'num-count-garden', 5, 3, 3, 14, 15],
    ['numbers', 'num-fill-jar', 4, 2, 2, 8, 10],
    ['split_merge', 'sm-share-cakes', 5, 3, 2, 9, 10],
    ['measurement', 'meas-compare', 5, 3, 2, 10, 10],
    ['time_daily', 'time-day-parts', 4, 2, 1, 4, 5],
    ['patterns', 'pat-train', 5, 3, 1, 5, 5],
  ];
  for (const [tid, gid, bs, bf, pl, tc, tq] of bongProg) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(c1, tid, gid, bs, bf, pl, tc, tq, now)
    );
  }
  const bongHist = [
    ['numbers', 'num-count-garden', 'Đếm Quả Vườn Xanh', 5, 5, 3, 20, 72],
    ['split_merge', 'sm-share-cakes', 'Chia Bánh Cho Hai Bạn', 5, 5, 3, 20, 85],
    ['measurement', 'meas-compare', 'Thám Tử Kích Thước', 5, 5, 3, 20, 64],
    ['patterns', 'pat-train', 'Đoàn Tàu Quy Luật', 5, 5, 3, 20, 90],
  ];
  for (const [tid, gid, title, sc, tot, fl, st, dur] of bongHist) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO play_history (child_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(c1, tid, gid, title, sc, tot, fl, st, dur, now)
    );
  }
  const bongCerts = [
    [
      'numbers', 'num-count-garden', 'Phiếu Bé Ngoan Xuất Sắc',
      'Hoàn thành trò chơi Đếm Quả Vườn Xanh (5/5 ngay lần đầu)',
      'Bé Bông đếm số trong phạm vi 10 rất rõ ràng và tự tin! Cả nhà khen bé nhé!',
      'Vườn Toán Bé Ngoan • Cô Thỏ Ngọc', 'rose', 3,
    ],
    [
      'split_merge', 'sm-share-cakes', 'Phiếu Bé Ngoan Thông Minh',
      'Hoàn thành trò chơi Chia Bánh Cho Hai Bạn (Tách số phạm vi 5)',
      'Bé tách nhóm đồ vật rất khéo léo và biết chia sẻ cùng bạn bè!',
      'Vườn Toán Bé Ngoan • Thầy Gấu Nâu', 'star', 3,
    ],
    [
      'patterns', 'pat-train', 'Phiếu Bé Ngoan Siêu Tư Duy',
      'Hoàn thành xuất sắc Đoàn Tàu Quy Luật',
      'Bé phát hiện quy luật lặp lại cực nhanh! Chúc bé luôn chăm ngoan học giỏi!',
      'Mẹ Minh Anh & Vườn Toán Bé Ngoan', 'garden', 3,
    ],
  ];
  for (const [tid, gid, title, reason, note, issuer, theme, fl] of bongCerts) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(c1, tid, gid, title, reason, note, issuer, theme, fl, now)
    );
  }
  for (const stk of ALL_STICKER_IDS.slice(0, 7)) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(c1, stk, now)
    );
  }

  const binProg = [
    ['numbers', 'num-count-garden', 5, 3, 2, 10, 10],
    ['numbers', 'num-fill-jar', 5, 3, 2, 9, 10],
    ['numbers', 'num-compare', 5, 3, 1, 5, 5],
    ['split_merge', 'sm-magic-merge', 5, 3, 2, 10, 10],
    ['thinking', 'think-odd-one', 5, 3, 2, 9, 10],
    ['patterns', 'pat-matrix-2x2', 5, 3, 2, 10, 10],
  ];
  for (const [tid, gid, bs, bf, pl, tc, tq] of binProg) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(c2, tid, gid, bs, bf, pl, tc, tq, now)
    );
  }
  stmts.push(
    db
      .prepare(
        `INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        c2, 'patterns', 'pat-matrix-2x2', 'Phiếu Bé Ngoan Vương Miện Vàng',
        'Chinh phục Ma Trận 2×2 Kỳ Diệu với điểm tuyệt đối 5/5',
        'Bé Bin có tư duy hàng ngang - cột dọc tuyệt vời! Xứng đáng nhận Vương Miện Toán Học!',
        'Vườn Toán Bé Ngoan • Cú Mèo Thông Thái', 'crown', 3, now
      )
  );
  for (const stk of ALL_STICKER_IDS.slice(0, 10)) {
    stmts.push(
      db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(c2, stk, now)
    );
  }
  await db.batch(stmts);

  // Demo Teacher
  const tRes = await db
    .prepare('INSERT OR IGNORE INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind('giaovien@vuontoan.vn', 'Cô Lan Hương', 'teacher', teacherHash, now)
    .run();
  if (tRes.meta?.changes) {
    const teacherId = tRes.meta.last_row_id;
    for (const [name, age, cls, av, stars] of [
      ['Bé Na', 4, 'Lớp Chồi A', 'cat', 45],
      ['Bé Tôm', 5, 'Lớp Chồi A', 'fox', 82],
      ['Bé Sóc', 5, 'Lớp Chồi A', 'owl', 60],
    ]) {
      const cr = await db
        .prepare(
          `INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(teacherId, name, age, cls, av, stars, 3, today, now)
        .run();
      const cid = cr.meta.last_row_id;
      await db.batch(
        ALL_STICKER_IDS.slice(0, 4).map((stk) =>
          db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cid, stk, now)
        )
      );
    }
  }
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const db = env.DB;

  if (method === 'GET' && path === '/api/health') {
    return jsonResponse({ ok: true, app: 'Vườn Toán Bé Ngoan', runtime: 'cloudflare-workers-d1', version: '2.2' }, 200, request);
  }

  if (env.SEED_DEMO !== '0') {
    await ensureSeeded(db);
  }

  // ---- Auth ----
  if (method === 'GET' && path === '/api/auth/me') {
    const user = await getCurrentUser(request, db);
    if (!user) return jsonResponse({ authenticated: false, user: null, children: [] }, 200, request);
    const children = await listChildren(db, user.id);
    return jsonResponse({ authenticated: true, user, children }, 200, request);
  }

  if (method === 'POST' && path === '/api/auth/register') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const fullName = cleanStr(body.full_name, 80);
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role === 'teacher' ? 'teacher' : 'parent';
    const childAge = parseIntStrict(body.child_age, 4);
    const childAvatar = VALID_AVATARS.has(body.child_avatar) ? body.child_avatar : 'bear';
    const childName = cleanStr(body.child_name, 40) || 'Bé Yêu';

    if (!email || !email.includes('@') || !email.split('@').pop().includes('.')) {
      return jsonResponse({ error: 'Email không hợp lệ. Vui lòng nhập đúng định dạng email.' }, 400, request);
    }
    if (fullName.length < 2) {
      return jsonResponse({ error: 'Họ tên cần từ 2 đến 80 ký tự.' }, 400, request);
    }
    if (password.length < 6 || password.length > 100) {
      return jsonResponse({ error: 'Mật khẩu cần từ 6 đến 100 ký tự.' }, 400, request);
    }
    if (childAge !== 4 && childAge !== 5) {
      return jsonResponse({ error: 'Độ tuổi của bé phải là 4 hoặc 5 tuổi.' }, 400, request);
    }

    const now = utcNowIso();
    const pwHash = await hashPassword(password);
    let userId;
    try {
      const r = await db
        .prepare('INSERT INTO users (email, full_name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(email, fullName, role, pwHash, now)
        .run();
      userId = r.meta.last_row_id;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/UNIQUE/i.test(msg)) {
        return jsonResponse({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.' }, 400, request);
      }
      throw err;
    }

    try {
      const cr = await db
        .prepare(
          `INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 1, ?, ?)`
        )
        .bind(
          userId,
          childName,
          childAge,
          childAge === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)',
          childAvatar,
          vnDateStr(0),
          now
        )
        .run();
      await db
        .prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)')
        .bind(cr.meta.last_row_id, ALL_STICKER_IDS[0], now)
        .run();
    } catch (err) {
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run().catch(() => {});
      throw err;
    }

    const token = await createSession(db, userId);
    const children = await listChildren(db, userId);
    return jsonResponse(
      { user: { id: userId, email, full_name: fullName, role, created_at: now }, children },
      201,
      request,
      { set: token }
    );
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password || password.length > 100) {
      return jsonResponse({ error: 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.' }, 401, request);
    }
    const row = await db
      .prepare('SELECT id, email, full_name, role, password_hash, created_at FROM users WHERE email = ?')
      .bind(email)
      .first();
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      return jsonResponse({ error: 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.' }, 401, request);
    }
    const token = await createSession(db, row.id);
    const children = await listChildren(db, row.id);
    return jsonResponse(
      {
        user: { id: row.id, email: row.email, full_name: row.full_name, role: row.role, created_at: row.created_at },
        children,
      },
      200,
      request,
      { set: token }
    );
  }

  if (method === 'POST' && path === '/api/auth/logout') {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const raw = getCookie(request, SESSION_COOKIE);
    if (raw) {
      const th = await sha256Hex(raw);
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(th).run();
    }
    return jsonResponse({ ok: true }, 200, request, { clear: true });
  }

  // ---- Authenticated routes below ----
  const user = await getCurrentUser(request, db);
  if (!user) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);

  if (method === 'GET' && path === '/api/children') {
    return jsonResponse({ children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'POST' && path === '/api/children') {
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const name = cleanStr(body.name, 40);
    const age = parseIntStrict(body.age, 4);
    const avatar = VALID_AVATARS.has(body.avatar) ? body.avatar : 'bear';
    const className = cleanStr(body.class_name, 50) || (age === 4 ? 'Lớp Chồi (4-5 tuổi)' : 'Lớp Lá (4-5 tuổi)');
    if (!name) return jsonResponse({ error: 'Tên bé cần từ 1 đến 40 ký tự.' }, 400, request);
    if (age !== 4 && age !== 5) return jsonResponse({ error: 'Độ tuổi của bé phải là 4 hoặc 5.' }, 400, request);

    const now = utcNowIso();
    const cr = await db
      .prepare(
        `INSERT INTO children (user_id, name, age, class_name, avatar, stars, streak_days, last_played_date, created_at)
         SELECT ?, ?, ?, ?, ?, 0, 1, ?, ?
         WHERE (SELECT COUNT(*) FROM children WHERE user_id = ?) < 30`
      )
      .bind(user.id, name, age, className, avatar, vnDateStr(0), now, user.id)
      .run();
    if (!cr.meta?.changes) {
      return jsonResponse({ error: 'Đã đạt giới hạn 30 hồ sơ bé cho mỗi tài khoản.' }, 400, request);
    }
    const cid = cr.meta.last_row_id;
    await db
      .prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)')
      .bind(cid, ALL_STICKER_IDS[0], now)
      .run();
    const child = await db.prepare('SELECT * FROM children WHERE id = ?').bind(cid).first();
    return jsonResponse({ child, children: await listChildren(db, user.id) }, 201, request);
  }

  let m;
  if (method === 'GET' && (m = path.match(/^\/api\/children\/(\d+)\/dashboard$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    const [prog, hist, certs, stks] = await db.batch([
      db.prepare('SELECT * FROM game_progress WHERE child_id = ?').bind(cid),
      db.prepare('SELECT * FROM play_history WHERE child_id = ? ORDER BY played_at DESC, id DESC LIMIT 30').bind(cid),
      db.prepare('SELECT * FROM certificates WHERE child_id = ? ORDER BY awarded_at DESC, id DESC').bind(cid),
      db.prepare('SELECT sticker_id FROM unlocked_stickers WHERE child_id = ? ORDER BY unlocked_at ASC').bind(cid),
    ]);
    return jsonResponse(
      {
        child,
        progress: prog.results || [],
        history: hist.results || [],
        certificates: certs.results || [],
        stickers: (stks.results || []).map((r) => r.sticker_id),
      },
      200,
      request
    );
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const existing = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!existing) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);

    const sets = [];
    const vals = [];
    if ('name' in body && body.name !== undefined) {
      const n = cleanStr(body.name, 40);
      if (!n) return jsonResponse({ error: 'Tên bé không hợp lệ.' }, 400, request);
      sets.push('name = ?');
      vals.push(n);
    }
    if ('age' in body && body.age !== undefined && body.age !== null) {
      const a = parseIntStrict(body.age);
      if (a !== 4 && a !== 5) return jsonResponse({ error: 'Độ tuổi bé phải là 4 hoặc 5.' }, 400, request);
      sets.push('age = ?');
      vals.push(a);
    }
    if ('class_name' in body && body.class_name !== undefined) {
      const cl = cleanStr(body.class_name, 50);
      if (cl) {
        sets.push('class_name = ?');
        vals.push(cl);
      }
    }
    if ('avatar' in body && body.avatar !== undefined) {
      if (!VALID_AVATARS.has(body.avatar)) return jsonResponse({ error: 'Avatar không hợp lệ.' }, 400, request);
      sets.push('avatar = ?');
      vals.push(body.avatar);
    }
    if (sets.length > 0) {
      vals.push(cid, user.id);
      await db.prepare(`UPDATE children SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).bind(...vals).run();
    }
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    return jsonResponse({ child, children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'DELETE' && (m = path.match(/^\/api\/children\/(\d+)$/))) {
    if (!checkSameOrigin(request)) return jsonResponse({ error: 'Origin không hợp lệ.' }, 403, request);
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const r = await db
      .prepare(
        `DELETE FROM children
         WHERE id = ? AND user_id = ?
           AND (SELECT COUNT(*) FROM children WHERE user_id = ?) > 1`
      )
      .bind(cid, user.id, user.id)
      .run();
    if (!r.meta?.changes) {
      const still = await db.prepare('SELECT COUNT(*) AS c FROM children WHERE user_id = ?').bind(user.id).first();
      if ((still?.c || 0) <= 1) {
        return jsonResponse({ error: 'Cần giữ lại ít nhất 1 hồ sơ bé trong tài khoản.' }, 400, request);
      }
      return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
    }
    return jsonResponse({ ok: true, children: await listChildren(db, user.id) }, 200, request);
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/sessions$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;

    const topicId = typeof body.topic_id === 'string' ? body.topic_id : '';
    const gameId = typeof body.game_id === 'string' ? body.game_id : '';
    const allowedGames = VALID_GAMES_BY_TOPIC.get(topicId);
    if (!allowedGames || !allowedGames.has(gameId)) {
      return jsonResponse({ error: 'Chủ đề hoặc mã trò chơi không hợp lệ.' }, 400, request);
    }
    const scoreRaw = parseIntStrict(body.score);
    const totalRaw = parseIntStrict(body.total, 5);
    const firstRaw = parseIntStrict(body.first_try_correct, scoreRaw);
    const durRaw = parseIntStrict(body.duration_sec, 0);
    if (scoreRaw === null || totalRaw === null || firstRaw === null || durRaw === null) {
      return jsonResponse({ error: 'Tham số điểm số không hợp lệ.' }, 400, request);
    }

    const total = Math.max(1, Math.min(20, totalRaw));
    const score = Math.max(0, Math.min(total, scoreRaw));
    const firstTry = Math.max(0, Math.min(score, firstRaw));
    const durationSec = Math.max(0, Math.min(3600, durRaw));
    const playId = typeof body.play_id === 'string' ? cleanStr(body.play_id, 64) || null : null;

    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);

    if (playId) {
      const dup = await db
        .prepare('SELECT * FROM play_history WHERE child_id = ? AND play_id = ?')
        .bind(cid, playId)
        .first();
      if (dup) {
        const dupCert = await db
          .prepare('SELECT * FROM certificates WHERE child_id = ? AND play_id = ? ORDER BY id DESC LIMIT 1')
          .bind(cid, playId)
          .first();
        return jsonResponse(
          {
            stars_earned: dup.stars_earned,
            total_stars: child.stars,
            flowers: dup.flowers,
            streak_days: child.streak_days,
            certificate: dupCert || null,
            newly_unlocked_stickers: [],
            deduplicated: true,
          },
          201,
          request
        );
      }
    }

    const firstRatio = firstTry / total;
    const flowers = score === total && firstRatio >= 0.8 ? 3 : score >= total * 0.8 && firstRatio >= 0.6 ? 2 : 1;
    const starsEarned = firstTry * 3 + (score - firstTry) + (flowers === 3 ? 5 : flowers === 2 ? 2 : 1);

    const now = utcNowIso();
    const today = vnDateStr(0);
    const yesterday = vnDateStr(-1);

    const titleClean = cleanStr(body.game_title, 80) || 'Trò chơi toán vui';
    const issuerClean = cleanStr(body.issuer_name, 80) || 'Cô Trang • Vườn Toán Bé Ngoan';
    const chosenTheme = VALID_CERT_THEMES.has(body.cert_theme) ? body.cert_theme : THEME_MAP[topicId] || 'rose';

    const certTitle =
      flowers === 3 ? 'Phiếu Bé Ngoan Xuất Sắc' : flowers === 2 ? 'Phiếu Bé Ngoan Chăm Chỉ' : 'Phiếu Bé Ngoan Cố Gắng';
    const defaultPraise =
      flowers === 3
        ? `${child.name} hoàn thành xuất sắc trò chơi ${titleClean}! Bé thật thông minh và tập trung!`
        : `${child.name} làm bài rất chăm chỉ ở trò chơi ${titleClean}! Cố gắng thêm chút nữa nhé!`;
    const finalPraise = cleanStr(body.praise_note, 240) || defaultPraise;

    const batchStmts = [
      db
        .prepare(
          `UPDATE children
           SET stars = stars + ?,
               streak_days = CASE
                 WHEN last_played_date IS NULL THEN 1
                 WHEN last_played_date >= ? THEN MAX(1, streak_days)
                 WHEN last_played_date = ? THEN streak_days + 1
                 ELSE 1
               END,
               last_played_date = CASE
                 WHEN last_played_date IS NULL OR last_played_date < ? THEN ?
                 ELSE last_played_date
               END
           WHERE id = ? AND user_id = ?`
        )
        .bind(starsEarned, today, yesterday, today, today, cid, user.id),
      db
        .prepare(
          `INSERT INTO game_progress (child_id, topic_id, game_id, best_score, best_flowers, plays_count, total_correct, total_questions, last_played_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
           ON CONFLICT(child_id, game_id) DO UPDATE SET
             topic_id = excluded.topic_id,
             best_score = MAX(game_progress.best_score, excluded.best_score),
             best_flowers = MAX(game_progress.best_flowers, excluded.best_flowers),
             plays_count = game_progress.plays_count + 1,
             total_correct = game_progress.total_correct + excluded.total_correct,
             total_questions = game_progress.total_questions + excluded.total_questions,
             last_played_at = excluded.last_played_at`
        )
        .bind(cid, topicId, gameId, firstTry, flowers, firstTry, total, now),
      db
        .prepare(
          `INSERT INTO play_history (child_id, play_id, topic_id, game_id, game_title, score, total, flowers, stars_earned, duration_sec, played_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(cid, playId, topicId, gameId, titleClean, firstTry, total, flowers, starsEarned, durationSec, now),
    ];

    if (score >= total * 0.6) {
      batchStmts.push(
        db
          .prepare(
            `INSERT INTO certificates (child_id, play_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            cid,
            playId,
            topicId,
            gameId,
            certTitle,
            `Hoàn thành ${titleClean} (${firstTry}/${total} câu đúng ngay lần đầu)`,
            finalPraise,
            issuerClean,
            chosenTheme,
            flowers,
            now
          )
      );
    }

    let batchResults;
    try {
      batchResults = await db.batch(batchStmts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (playId && /UNIQUE/i.test(msg)) {
        const dup = await db.prepare('SELECT * FROM play_history WHERE child_id = ? AND play_id = ?').bind(cid, playId).first();
        if (dup) {
          const dupCert = await db
            .prepare('SELECT * FROM certificates WHERE child_id = ? AND play_id = ? ORDER BY id DESC LIMIT 1')
            .bind(cid, playId)
            .first();
          const latestChild = await db.prepare('SELECT stars, streak_days FROM children WHERE id = ?').bind(cid).first();
          return jsonResponse(
            {
              stars_earned: dup.stars_earned,
              total_stars: latestChild?.stars ?? child.stars,
              flowers: dup.flowers,
              streak_days: latestChild?.streak_days ?? child.streak_days,
              certificate: dupCert || null,
              newly_unlocked_stickers: [],
              deduplicated: true,
            },
            201,
            request
          );
        }
      }
      if (/FOREIGN KEY/i.test(msg)) {
        return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);
      }
      throw err;
    }

    const updatedChild = await db.prepare('SELECT stars, streak_days FROM children WHERE id = ?').bind(cid).first();
    const newStars = updatedChild ? updatedChild.stars : child.stars + starsEarned;
    const newStreak = updatedChild ? updatedChild.streak_days : 1;

    let certificate = null;
    if (score >= total * 0.6) {
      const certId = batchResults[3]?.meta?.last_row_id;
      if (certId) {
        certificate = await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(certId).first();
      }
    }

    // Unlock stickers and report ONLY actually-inserted stickers (meta.changes > 0)
    const ownedRes = await db.prepare('SELECT sticker_id FROM unlocked_stickers WHERE child_id = ?').bind(cid).all();
    const ownedSet = new Set((ownedRes.results || []).map((r) => r.sticker_id));
    const targetStickers = Math.min(ALL_STICKER_IDS.length, 1 + Math.floor(newStars / 12));
    const candidateIds = [];
    for (const stkId of ALL_STICKER_IDS) {
      if (ownedSet.size >= targetStickers && (flowers < 3 || candidateIds.length >= 1)) break;
      if (!ownedSet.has(stkId)) {
        ownedSet.add(stkId);
        candidateIds.push(stkId);
        if (ownedSet.size >= targetStickers && candidateIds.length >= 1) break;
      }
    }
    const newlyUnlocked = [];
    if (candidateIds.length > 0) {
      const stkResults = await db.batch(
        candidateIds.map((stkId) =>
          db.prepare('INSERT OR IGNORE INTO unlocked_stickers (child_id, sticker_id, unlocked_at) VALUES (?, ?, ?)').bind(cid, stkId, now)
        )
      );
      stkResults.forEach((res, idx) => {
        if ((res.meta?.changes || 0) > 0) newlyUnlocked.push(candidateIds[idx]);
      });
    }

    return jsonResponse(
      {
        stars_earned: starsEarned,
        total_stars: newStars,
        flowers,
        streak_days: newStreak,
        certificate,
        newly_unlocked_stickers: newlyUnlocked,
      },
      201,
      request
    );
  }

  if (method === 'POST' && (m = path.match(/^\/api\/children\/(\d+)\/certificates$/))) {
    const cid = validId(m[1]);
    if (!cid) return jsonResponse({ error: 'Mã hồ sơ bé không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const child = await db.prepare('SELECT * FROM children WHERE id = ? AND user_id = ?').bind(cid, user.id).first();
    if (!child) return jsonResponse({ error: 'Không tìm thấy hồ sơ bé.' }, 404, request);

    const title = cleanStr(body.title, 80) || 'Phiếu Bé Ngoan Đặc Biệt';
    const reason = cleanStr(body.reason, 160) || 'Bé chăm ngoan, lễ phép và ham học toán';
    const note = cleanStr(body.praise_note, 240) || `Khen tặng ${child.name} luôn chăm ngoan, học giỏi!`;
    const issuer = cleanStr(body.issuer_name, 80) || user.full_name;
    const theme = VALID_CERT_THEMES.has(body.theme) ? body.theme : 'rose';
    const flowers = Math.max(1, Math.min(3, parseIntStrict(body.flowers, 3) ?? 3));
    const now = utcNowIso();

    const [ins] = await db.batch([
      db
        .prepare(
          `INSERT INTO certificates (child_id, topic_id, game_id, title, reason, praise_note, issuer_name, theme, flowers, awarded_at)
           VALUES (?, 'custom', NULL, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(cid, title, reason, note, issuer, theme, flowers, now),
      db.prepare('UPDATE children SET stars = stars + 10 WHERE id = ?').bind(cid),
    ]);
    const cert = await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(ins.meta.last_row_id).first();
    return jsonResponse({ certificate: cert }, 201, request);
  }

  if (method === 'PUT' && (m = path.match(/^\/api\/certificates\/(\d+)$/))) {
    const certId = validId(m[1]);
    if (!certId) return jsonResponse({ error: 'Mã phiếu không hợp lệ.' }, 400, request);
    const parsed = await readJsonBody(request);
    if (parsed.error) return jsonResponse({ error: parsed.error }, parsed.status, request);
    const body = parsed.data;
    const note = cleanStr(body.praise_note, 240);
    if (!note) return jsonResponse({ error: 'Lời khen không được để trống.' }, 400, request);
    const issuer = cleanStr(body.issuer_name, 80);

    const existing = await db
      .prepare(
        `SELECT cert.* FROM certificates cert
         JOIN children c ON c.id = cert.child_id
         WHERE cert.id = ? AND c.user_id = ?`
      )
      .bind(certId, user.id)
      .first();
    if (!existing) return jsonResponse({ error: 'Không tìm thấy Phiếu Bé Ngoan.' }, 404, request);

    if (issuer) {
      await db.prepare('UPDATE certificates SET praise_note = ?, issuer_name = ? WHERE id = ?').bind(note, issuer, certId).run();
    } else {
      await db.prepare('UPDATE certificates SET praise_note = ? WHERE id = ?').bind(note, certId).run();
    }
    const updated = await db.prepare('SELECT * FROM certificates WHERE id = ?').bind(certId).first();
    return jsonResponse({ certificate: updated }, 200, request);
  }

  return jsonResponse({ error: 'API endpoint không tồn tại.' }, 404, request);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) {
        console.log(JSON.stringify({ message: 'api_request', method: request.method, path: url.pathname }));
        return await handleApi(request, env, ctx);
      }
      if (env.ASSETS) {
        return await env.ASSETS.fetch(request);
      }
      return new Response('Not Found', { status: 404 });
    } catch (err) {
      console.error(
        JSON.stringify({
          message: 'worker_unhandled_error',
          method: request.method,
          path: url.pathname,
          error: err instanceof Error ? err.message : String(err),
        })
      );
      return jsonResponse({ error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại.' }, 500, request);
    }
  },
};
