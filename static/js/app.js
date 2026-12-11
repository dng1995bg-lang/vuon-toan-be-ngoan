/**
 * Main SPA Application Controller — Vườn Toán Bé Ngoan (Toán Mầm Non 4-5 tuổi).
 */

import { api } from './api.js';
import { sound, VOICE_PERSONAS } from './audio.js';
import {
  ALL_GAMES,
  AVATARS,
  STICKERS,
  TOPICS,
  escapeHtml,
  formatDateVN,
  getGameById,
  getTopicById,
} from './curriculum.js';
import {
  renderCertificateSvg,
  renderFlowerBadge,
  renderIconSvg,
  renderTeacherSvg,
} from './svg-art.js';
import { COACH_LINES, TEACHER_NAME, TEACHER_SIGNATURE } from './coach-lines.js';
import { GameSessionRunner } from './games/engine.js';
import { buildNumberGameRounds } from './games/numbers.js';
import { buildSplitMergeRounds } from './games/split_merge.js';
import { buildThinkingRounds } from './games/thinking.js';
import { buildMeasurementRounds } from './games/measurement.js';
import { buildTimeRounds } from './games/time_daily.js';
import { buildPatternMatrixRounds } from './games/patterns.js';
import { openCertificateModal } from './certificate.js';
import {
  openChildFormModal,
  openParentGateModal,
  renderParentDashboard,
} from './dashboard.js';

const ACTIVE_CHILD_KEY = 'vtbn_active_child_id';

const state = {
  user: null,
  children: [],
  activeChildId: Number(localStorage.getItem(ACTIVE_CHILD_KEY)) || null,
  dashboard: null,
  view: 'landing', // landing | profiles | hub | topic | play | rewards | dashboard
  selectedTopicId: TOPICS[0].id,
  activeGameId: null,
  rewardsTab: 'certs', // certs | stickers
  authTab: 'login',
  parentUnlocked: false,
  runner: null,
  dashboardLoadSeq: 0,
};

function getActiveChild() {
  return state.children.find((c) => c.id === state.activeChildId) || state.children[0] || null;
}

function showToast(message, kind = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'success' ? 'toast-success' : kind === 'error' ? 'toast-error' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function stopRunner() {
  if (state.runner) {
    state.runner.destroy();
    state.runner = null;
  }
}

async function loadChildDashboard(childId) {
  if (!childId) return null;
  const seq = ++state.dashboardLoadSeq;
  const data = await api.getChildDashboard(childId);
  // Ignore stale responses if user rapidly switched to another child profile
  if (seq !== state.dashboardLoadSeq || state.activeChildId !== childId) {
    return null;
  }
  state.dashboard = data;
  if (state.dashboard?.child) {
    const idx = state.children.findIndex((c) => c.id === childId);
    if (idx >= 0) {
      state.children[idx] = { ...state.children[idx], ...state.dashboard.child };
    }
  }
  return state.dashboard;
}

async function selectChild(childId, targetView = 'hub') {
  state.activeChildId = childId;
  localStorage.setItem(ACTIVE_CHILD_KEY, String(childId));
  const data = await loadChildDashboard(childId);
  if (!data || state.activeChildId !== childId) return;
  navigate(targetView);
}

function navigate(nextView, extra = {}) {
  stopRunner();
  if (extra.topicId) state.selectedTopicId = extra.topicId;
  if (extra.gameId) state.activeGameId = extra.gameId;
  if (extra.rewardsTab) state.rewardsTab = extra.rewardsTab;
  state.view = nextView;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderApp();
}

function buildRoundsForGame(gameId, childAge) {
  const game = getGameById(gameId);
  if (!game) return [];
  switch (game.topicId) {
    case 'numbers':
      return buildNumberGameRounds(gameId, childAge);
    case 'split_merge':
      return buildSplitMergeRounds(gameId, childAge);
    case 'thinking':
      return buildThinkingRounds(gameId, childAge);
    case 'measurement':
      return buildMeasurementRounds(gameId, childAge);
    case 'time_daily':
      return buildTimeRounds(gameId, childAge);
    case 'patterns':
      return buildPatternMatrixRounds(gameId, childAge);
    default:
      return buildNumberGameRounds('num-count-garden', childAge);
  }
}

function startGame(gameId) {
  const game = getGameById(gameId);
  if (!game) return;
  state.selectedTopicId = game.topicId;
  state.activeGameId = game.id;
  state.view = 'play';
  renderApp();
}

/* ==================== Topbar Renderer ==================== */

function renderTopbar() {
  const child = getActiveChild();
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <button type="button" class="brand" id="nav-brand-home">
          <div class="brand-mark">${renderIconSvg('bear', 34)}</div>
          <div>
            <div class="brand-title">Vườn Toán Bé Ngoan</div>
            <div class="brand-sub">CHƯƠNG TRÌNH MẦM NON 4–5 TUỔI</div>
          </div>
        </button>

        ${
          child && state.view !== 'profiles'
            ? `<nav class="nav-links" aria-label="Điều hướng chính">
                <button type="button" class="nav-tab ${state.view === 'hub' || state.view === 'topic' || state.view === 'play' ? 'active' : ''}" data-nav="hub">🗺️ Đảo Toán Học</button>
                <button type="button" class="nav-tab ${state.view === 'rewards' ? 'active' : ''}" data-nav="rewards">🏅 Phiếu Bé Ngoan</button>
                <button type="button" class="nav-tab ${state.view === 'dashboard' ? 'active' : ''}" data-nav="dashboard">👨‍👩‍👧 Góc Phụ Huynh</button>
              </nav>`
            : ''
        }

        <div class="topbar-controls">
          <button type="button" class="audio-toggle ${sound.voiceEnabled ? 'is-on' : ''}" id="toggle-voice-btn" title="Bật/tắt giọng đọc Cô Trang">
            ${sound.voiceEnabled ? '🔊 Cô Trang' : '🔇 Tắt giọng'}
          </button>
          <button type="button" class="audio-toggle" id="open-voice-settings-btn" title="Chọn giọng đọc tự nhiên cho Cô Trang">
            🎙️ Giọng
          </button>
          <button type="button" class="audio-toggle ${sound.sfxEnabled ? 'is-on' : ''}" id="toggle-sfx-btn" title="Bật/tắt âm thanh trò chơi">
            ${sound.sfxEnabled ? '🎵 Nhạc' : '🔕 Tắt nhạc'}
          </button>
          ${
            child
              ? `<button type="button" class="child-chip" id="switch-profile-btn" title="Đổi hồ sơ bé">
                  <span class="child-chip-avatar">${renderIconSvg(child.avatar, 28)}</span>
                  <span>${escapeHtml(child.name)}</span>
                  <span style="font-size:0.75rem;">▼</span>
                </button>`
              : ''
          }
          <button type="button" class="btn btn-ghost btn-sm" id="logout-btn">Đăng xuất</button>
        </div>
      </div>
    </header>
  `;
}

function bindTopbarEvents(root) {
  const brandBtn = root.querySelector('#nav-brand-home');
  if (brandBtn) {
    brandBtn.addEventListener('click', () => {
      sound.playTap();
      navigate('hub');
    });
  }

  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const target = btn.dataset.nav;
      if (target === 'dashboard' && !state.parentUnlocked) {
        openParentGateModal(() => {
          state.parentUnlocked = true;
          navigate('dashboard');
        });
      } else {
        navigate(target);
      }
    });
  });

  const voiceBtn = root.querySelector('#toggle-voice-btn');
  if (voiceBtn) {
    voiceBtn.addEventListener('click', () => {
      const on = sound.toggleVoice();
      voiceBtn.classList.toggle('is-on', on);
      voiceBtn.textContent = on ? '🔊 Cô Trang' : '🔇 Tắt giọng';
      showToast(on ? `🔊 Đã bật giọng đọc dịu dàng của ${TEACHER_NAME}` : '🔇 Đã tắt giọng đọc');
    });
  }

  const voiceSettingsBtn = root.querySelector('#open-voice-settings-btn');
  if (voiceSettingsBtn) {
    voiceSettingsBtn.addEventListener('click', () => {
      sound.playTap();
      openVoiceSettingsModal();
    });
  }

  const sfxBtn = root.querySelector('#toggle-sfx-btn');
  if (sfxBtn) {
    sfxBtn.addEventListener('click', () => {
      const on = sound.toggleSfx();
      sfxBtn.classList.toggle('is-on', on);
      sfxBtn.textContent = on ? '🎵 Nhạc' : '🔕 Tắt nhạc';
      showToast(on ? '🎵 Đã bật âm thanh trò chơi' : '🔕 Đã tắt hiệu ứng âm thanh');
    });
  }

  const switchBtn = root.querySelector('#switch-profile-btn');
  if (switchBtn) {
    switchBtn.addEventListener('click', () => {
      sound.playTap();
      navigate('profiles');
    });
  }

  const logoutBtn = root.querySelector('#logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      sound.playTap();
      stopRunner();
      await api.logout().catch(() => {});
      state.user = null;
      state.children = [];
      state.dashboard = null;
      state.parentUnlocked = false;
      state.view = 'landing';
      showToast('Đã đăng xuất an toàn.', 'success');
      renderApp();
    });
  }
}

/* ==================== View 1: Landing & Auth ==================== */

function renderLanding(root) {
  const isRegister = state.authTab === 'register';

  root.innerHTML = `
    <div class="landing-shell">
      <header class="landing-header">
        <div class="brand">
          <div class="brand-mark">${renderIconSvg('bear', 34)}</div>
          <div>
            <div class="brand-title">Vườn Toán Bé Ngoan</div>
            <div class="brand-sub">HỌC TOÁN TƯ DUY MẦM NON 4–5 TUỔI • TỪ 2018</div>
          </div>
        </div>
        <div class="trust-strip">
          <span class="pill pill-mint">📷 Nghiêng đầu qua Camera không chạm máy</span>
          <span class="pill pill-sun">🏅 30 Trò Chơi &amp; Phiếu Bé Ngoan</span>
          <span class="pill pill-pink">👩‍🏫 Cô Trang giảng dịu dàng</span>
        </div>
      </header>

      <main class="landing-grid">
        <section class="hero-card anim-pop">
          <div class="hero-eyebrow">🌟 30 trò chơi toán 4–5 tuổi • Chọn 2 đáp án bằng nghiêng đầu</div>
          <h1 class="hero-title">
            Bé Nghiêng Đầu Học Toán Cùng <span>Cô Trang</span> — Nhận Phiếu Bé Ngoan!
          </h1>
          <p class="hero-desc">
            Thiết kế riêng cho trẻ mầm non 4–5 tuổi <strong>không cần chạm tay vào máy tính</strong>: chỉ cần nghiêng đầu sang <strong>Trái ⬅️</strong> hoặc <strong>Phải ➡️</strong> trước camera laptop để chọn 1 trong 2 đáp án lớn. Đầy đủ <strong>Số &amp; Lượng 1–10</strong>, <strong>Tách Gộp ≤5</strong>, <strong>Toán tư duy</strong>, <strong>Kích thước</strong>, <strong>Thời gian</strong> và <strong>Quy luật – Ma trận 2×2, 3×3</strong>.
          </p>

          <div class="hero-pillars">
            <div class="pillar-card">
              <div style="font-size:1.8rem;">📷</div>
              <h4>Nghiêng Đầu Chọn</h4>
              <p>Camera laptop nhận diện góc nghiêng Trái/Phải êm mượt, chỉ 2 đáp án cực rõ.</p>
            </div>
            <div class="pillar-card">
              <div style="font-size:1.8rem;">👩‍🏫</div>
              <h4>Giọng Cô Trang</h4>
              <p>Cô Trang đọc câu hỏi chậm rãi, dịu dàng, khen thưởng &amp; ký tặng Phiếu Bé Ngoan.</p>
            </div>
            <div class="pillar-card">
              <div style="font-size:1.8rem;">🎮</div>
              <h4>30 Trò Chơi Hay</h4>
              <p>6 chủ đề chuẩn mầm non × 5 trò chơi tương tác mỗi chủ đề, lưu tiến độ từng bé.</p>
            </div>
          </div>

          <div class="hero-curriculum-preview">
            <h3 style="font-size:1.18rem;">📚 Lộ trình 6 Chủ Đề × 5 Trò Chơi (30 Trò)</h3>
            <div class="curriculum-chip-grid">
              ${TOPICS.map(
                (t) => `
                <div class="curriculum-chip" style="border-color:${t.border};background:${t.softBg};">
                  ${renderIconSvg(t.icon, 36)}
                  <div>
                    <div style="color:var(--ink-900);">${t.shortTitle}</div>
                    <div style="font-size:0.78rem;color:var(--ink-500);font-weight:700;">5 trò nghiêng đầu 2 đáp án</div>
                  </div>
                </div>`
              ).join('')}
            </div>
          </div>
        </section>

        <section class="auth-card anim-pop">
          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab ${!isRegister ? 'active' : ''}" data-auth-tab="login">Đăng nhập</button>
            <button type="button" class="auth-tab ${isRegister ? 'active' : ''}" data-auth-tab="register">Tạo tài khoản mới</button>
          </div>

          <div id="auth-error-box"></div>

          ${
            !isRegister
              ? `<form id="login-form">
                  <div class="form-group">
                    <label for="login-email">Email đăng nhập</label>
                    <input id="login-email" class="form-control" type="email" required placeholder="phuhuynh@vuontoan.vn" autocomplete="username" />
                  </div>
                  <div class="form-group">
                    <label for="login-password">Mật khẩu</label>
                    <input id="login-password" class="form-control" type="password" required placeholder="••••••" autocomplete="current-password" />
                  </div>
                  <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:4px;">🚀 Vào Vườn Toán Ngay</button>
                </form>`
              : `<form id="register-form">
                  <div class="form-row-2">
                    <div class="form-group">
                      <label for="reg-name">Họ tên Phụ huynh / GV</label>
                      <input id="reg-name" class="form-control" type="text" required placeholder="Mẹ Lan / Cô Hoa" />
                    </div>
                    <div class="form-group">
                      <label for="reg-role">Vai trò</label>
                      <select id="reg-role" class="form-control">
                        <option value="parent">Phụ huynh</option>
                        <option value="teacher">Giáo viên mầm non</option>
                      </select>
                    </div>
                  </div>
                  <div class="form-group">
                    <label for="reg-email">Email</label>
                    <input id="reg-email" class="form-control" type="email" required placeholder="tenban@email.com" />
                  </div>
                  <div class="form-group">
                    <label for="reg-password">Mật khẩu (ít nhất 6 ký tự)</label>
                    <input id="reg-password" class="form-control" type="password" required minlength="6" placeholder="Nhập mật khẩu" />
                  </div>
                  <div class="form-row-2">
                    <div class="form-group">
                      <label for="reg-child-name">Tên bé đầu tiên</label>
                      <input id="reg-child-name" class="form-control" type="text" required placeholder="Bé Bông, Bé Bin..." />
                    </div>
                    <div class="form-group">
                      <label for="reg-child-age">Độ tuổi của bé</label>
                      <select id="reg-child-age" class="form-control">
                        <option value="4">4 tuổi (Lớp Chồi)</option>
                        <option value="5">5 tuổi (Lớp Lá)</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" class="btn btn-success btn-lg" style="width:100%;margin-top:4px;">✨ Đăng Ký &amp; Bắt Đầu Học</button>
                </form>`
          }

          <div class="demo-box">
            <div class="demo-box-title">⚡ Tài khoản trải nghiệm nhanh (Bấm 1 chạm để vào)</div>
            <div class="demo-cards">
              <button type="button" class="demo-quick-btn" data-demo-email="phuhuynh@vuontoan.vn" data-demo-pass="123456">
                <strong>👨‍👩‍👧 Phụ Huynh Mẫu</strong>
                <span>phuhuynh@vuontoan.vn</span>
                <span>MK: 123456 • 2 hồ sơ bé</span>
              </button>
              <button type="button" class="demo-quick-btn" data-demo-email="giaovien@vuontoan.vn" data-demo-pass="123456">
                <strong>👩‍🏫 Giáo Viên Lớp Chồi</strong>
                <span>giaovien@vuontoan.vn</span>
                <span>MK: 123456 • 3 học sinh</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer class="landing-footer">
        🌸 Vườn Toán Bé Ngoan • Chương trình học toán tư duy trực quan cho trẻ mầm non 4–5 tuổi • Thiết kế an toàn, không quảng cáo
      </footer>
    </div>
  `;

  root.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authTab = btn.dataset.authTab;
      renderApp();
    });
  });

  const showAuthErr = (msg) => {
    const box = root.querySelector('#auth-error-box');
    if (box) box.innerHTML = `<div class="form-error">⚠️ ${escapeHtml(msg)}</div>`;
  };

  const handleAuthSuccess = async (res, welcomeMsg) => {
    state.user = res.user;
    state.children = res.children || [];
    sound.playCorrect();
    showToast(welcomeMsg, 'success');
    if (state.children.length === 1) {
      await selectChild(state.children[0].id, 'hub');
    } else {
      navigate('profiles');
    }
  };

  const loginForm = root.querySelector('#login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = root.querySelector('#login-email').value.trim();
      const password = root.querySelector('#login-password').value;
      try {
        const res = await api.login(email, password);
        await handleAuthSuccess(res, `Chào mừng ${res.user.full_name} trở lại!`);
      } catch (err) {
        sound.playRetry();
        showAuthErr(err.message);
      }
    });
  }

  const regForm = root.querySelector('#register-form');
  if (regForm) {
    regForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.register({
          full_name: root.querySelector('#reg-name').value.trim(),
          role: root.querySelector('#reg-role').value,
          email: root.querySelector('#reg-email').value.trim(),
          password: root.querySelector('#reg-password').value,
          child_name: root.querySelector('#reg-child-name').value.trim(),
          child_age: Number(root.querySelector('#reg-child-age').value),
          child_avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)].id,
        });
        await handleAuthSuccess(res, `Tạo tài khoản thành công! Chào mừng ${res.user.full_name}!`);
      } catch (err) {
        sound.playRetry();
        showAuthErr(err.message);
      }
    });
  }

  root.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.demoEmail;
      const pass = btn.dataset.demoPass;
      try {
        const res = await api.login(email, pass);
        await handleAuthSuccess(res, `Đăng nhập nhanh thành công (${res.user.full_name})!`);
      } catch (err) {
        showAuthErr(err.message);
      }
    });
  });
}

/* ==================== View 2: Child Profile Picker ==================== */

function renderProfilesView(root) {
  root.innerHTML = `
    ${renderTopbar()}
    <main class="container">
      <div class="profile-stage anim-pop">
        <span class="pill pill-sun">👋 Xin chào ${escapeHtml(state.user.full_name)}!</span>
        <h1 style="font-size:2.1rem;margin-top:10px;">Hôm nay bé nào cùng vào học toán nhỉ?</h1>
        <p style="color:var(--ink-500);margin-top:6px;">Mỗi bé có khu vườn sao, bộ sticker và Sổ Phiếu Bé Ngoan riêng biệt.</p>

        <div class="profile-grid">
          ${state.children
            .map(
              (c) => `
            <button type="button" class="profile-card" data-pick-child="${c.id}">
              <div class="profile-avatar-lg">${renderIconSvg(c.avatar, 68)}</div>
              <h3 style="font-size:1.4rem;">${escapeHtml(c.name)}</h3>
              <span class="pill pill-sky">${c.age} tuổi • ${escapeHtml(c.class_name)}</span>
              <div style="display:flex;gap:12px;font-weight:800;font-size:0.9rem;color:var(--ink-700);margin-top:4px;">
                <span>⭐ ${c.stars}</span>
                <span>🏅 ${c.certificates_count ?? 0} phiếu</span>
                <span>🎯 ${c.completed_games ?? 0}/${ALL_GAMES.length}</span>
              </div>
              <span class="btn btn-primary btn-sm" style="margin-top:8px;">Vào học ngay ▶</span>
            </button>`
            )
            .join('')}

          <button type="button" class="profile-card profile-card-add" id="profiles-add-btn">
            <div style="font-size:2.6rem;">➕</div>
            <h3>Thêm Hồ Sơ Bé</h3>
            <p style="font-size:0.88rem;color:var(--ink-500);">Tạo thêm hồ sơ cho bé 4–5 tuổi</p>
          </button>
        </div>
      </div>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-pick-child]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      selectChild(Number(btn.dataset.pickChild), 'hub');
    });
  });

  root.querySelector('#profiles-add-btn').addEventListener('click', () => {
    sound.playTap();
    openChildFormModal(null, getDashboardCallbacks());
  });
}

/* ==================== View 3: Kid Hub (6 Islands Map) ==================== */

function renderHubView(root) {
  const child = getActiveChild();
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const certs = state.dashboard?.certificates || [];
  const stickers = state.dashboard?.stickers || [];

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <section class="kid-banner">
        <div class="kid-mascot-wrap anim-float">${renderTeacherSvg(72)}</div>
        <div>
          <h1>${TEACHER_NAME} chào ${escapeHtml(child.name)} yêu! Mình cùng nghiêng đầu học toán nhé! 🌸</h1>
          <p style="opacity:0.94;font-weight:700;">
            ${escapeHtml(child.class_name)} • 30 trò chơi không chạm máy tính — chọn 1 trong 6 Đảo Toán Học để nhận Phiếu Bé Ngoan của ${TEACHER_NAME}!
          </p>
          <div class="kid-stats-row">
            <span class="kid-stat-badge">⭐ ${child.stars} Sao</span>
            <span class="kid-stat-badge">🏅 ${certs.length} Phiếu Bé Ngoan</span>
            <span class="kid-stat-badge">🎁 ${stickers.length}/${STICKERS.length} Sticker</span>
            <span class="kid-stat-badge">🔥 Chuỗi ${child.streak_days} ngày</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;z-index:1;">
          <button type="button" class="btn btn-sun" id="hub-open-rewards">🏅 Xem Phiếu Bé Ngoan</button>
        </div>
      </section>

      <div class="section-head">
        <div>
          <h2>🗺️ 6 Đảo Toán Học Mầm Non (30 Trò Chơi Nghiêng Đầu)</h2>
          <p style="color:var(--ink-500);">Mỗi chủ đề gồm 5 trò chơi 2 đáp án lớn — bé chỉ cần nghiêng đầu sang Trái hoặc Phải trước camera!</p>
        </div>
      </div>

      <section class="topics-grid">
        ${TOPICS.map((topic) => {
          let done = 0;
          let flowers = 0;
          topic.games.forEach((g) => {
            const p = progressMap.get(g.id);
            if (p) {
              if (p.best_flowers >= 1) done += 1;
              flowers += p.best_flowers || 0;
            }
          });
          const pct = Math.round((done / topic.games.length) * 100);
          const maxFl = topic.games.length * 3;

          return `
            <button type="button" class="topic-card" data-open-topic="${topic.id}" style="border-color:${topic.border};">
              <div class="topic-top">
                <div class="topic-icon-box" style="background:${topic.softBg};border:2px solid ${topic.border};">
                  ${renderIconSvg(topic.icon, 48)}
                </div>
                <span class="pill" style="background:${topic.softBg};color:${topic.color};border:1.5px solid ${topic.border};">
                  🌸 ${flowers}/${maxFl} Hoa
                </span>
              </div>
              <h3>${escapeHtml(topic.title)}</h3>
              <p class="topic-desc">${escapeHtml(topic.subtitle)}</p>
              <div class="progress-track">
                <div class="progress-fill" style="width:${pct}%;background:${topic.color};"></div>
              </div>
              <div class="topic-meta-row">
                <span>${done}/${topic.games.length} trò đã chinh phục</span>
                <span style="color:${topic.color};">Khám phá →</span>
              </div>
            </button>
          `;
        }).join('')}
      </section>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#hub-open-rewards').addEventListener('click', () => {
    sound.playTap();
    navigate('rewards', { rewardsTab: 'certs' });
  });

  root.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      navigate('topic', { topicId: btn.dataset.openTopic });
    });
  });
}

/* ==================== View 4: Topic Detail (3 Games) ==================== */

function renderTopicView(root) {
  const topic = getTopicById(state.selectedTopicId);
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div style="margin-bottom:14px;">
        <button type="button" class="btn btn-ghost btn-sm" id="topic-back-hub">← Quay lại 6 Đảo Toán Học</button>
      </div>

      <section class="topic-hero" style="background:${topic.softBg};border-color:${topic.border};">
        <div style="display:flex;align-items:center;gap:18px;">
          <div class="topic-icon-box" style="width:82px;height:82px;background:#FFF;border:3px solid ${topic.border};">
            ${renderIconSvg(topic.icon, 56)}
          </div>
          <div>
            <span class="pill" style="background:#FFF;color:${topic.color};border:1.5px solid ${topic.border};margin-bottom:6px;">Chủ đề Mầm Non 4–5 tuổi</span>
            <h1 style="font-size:1.85rem;color:var(--ink-900);">${escapeHtml(topic.title)}</h1>
            <p style="color:var(--ink-700);margin-top:4px;">${escapeHtml(topic.subtitle)}</p>
          </div>
        </div>
        <div class="anim-float">${renderIconSvg(topic.mascot, 72)}</div>
      </section>

      <section class="games-grid">
        ${topic.games
          .map((g, idx) => {
            const p = progressMap.get(g.id);
            const bestFl = p?.best_flowers || 0;
            const plays = p?.plays_count || 0;

            return `
              <article class="game-select-card">
                <div class="game-art-preview" style="background:${g.bg};">
                  ${renderIconSvg(g.art, 84)}
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span class="pill pill-sky" style="font-size:0.78rem;padding:4px 10px;">Trò ${idx + 1} • ${escapeHtml(g.difficulty)}</span>
                  <div class="flowers-row" title="Thành tích cao nhất: ${bestFl}/3 Hoa Bé Ngoan">
                    ${[0, 1, 2].map((i) => renderFlowerBadge(i < bestFl, 24)).join('')}
                  </div>
                </div>
                <h3 style="font-size:1.3rem;">${escapeHtml(g.title)}</h3>
                <p style="font-size:0.92rem;color:var(--ink-500);flex:1;">${escapeHtml(g.shortDesc)}</p>
                <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.84rem;font-weight:800;color:var(--ink-500);">
                  <span>${plays > 0 ? `Đã chơi ${plays} lượt • Cao nhất ${p.best_score}/5` : 'Chưa thử sức'}</span>
                </div>
                <button type="button" class="btn btn-success" data-play-game="${g.id}" style="width:100%;">
                  ▶ Chơi Ngay
                </button>
              </article>
            `;
          })
          .join('')}
      </section>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#topic-back-hub').addEventListener('click', () => {
    sound.playTap();
    navigate('hub');
  });

  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
}

/* ==================== View 5: Live Interactive Game Stage ==================== */

function renderPlayView(root) {
  stopRunner();
  const child = getActiveChild();
  const game = getGameById(state.activeGameId);
  const topic = getTopicById(game.topicId);

  root.innerHTML = `
    ${renderTopbar()}
    <main id="game-mount-point"></main>
  `;
  bindTopbarEvents(root);

  const mount = root.querySelector('#game-mount-point');
  const rounds = buildRoundsForGame(game.id, child.age);

  const runner = new GameSessionRunner(mount, {
    game,
    topic,
    child,
    rounds,
    onExit: () => navigate('topic', { topicId: topic.id }),
    onComplete: async ({ playId, score, total, firstTryCorrect, durationSec }) => {
      try {
        const res = await api.recordSession(child.id, {
          play_id: playId,
          topic_id: topic.id,
          game_id: game.id,
          game_title: game.title,
          score,
          total,
          first_try_correct: firstTryCorrect,
          duration_sec: durationSec,
          issuer_name: TEACHER_SIGNATURE,
          cert_theme: topic.certTheme,
        });
        if (state.view !== 'play' || state.runner !== runner || state.activeChildId !== child.id) {
          return;
        }
        await loadChildDashboard(child.id);
        if (state.view !== 'play' || state.runner !== runner) return;

        if (res.certificate) {
          openCertificateModal({
            cert: res.certificate,
            childName: child.name,
            celebration: true,
            rewardSummary: res,
            showToast,
            onUpdated: () => loadChildDashboard(child.id),
            onPlayAgain: () => startGame(game.id),
            onBackToTopic: () => navigate('topic', { topicId: topic.id }),
          });
        } else {
          showToast(`🎉 Bé hoàn thành trò chơi và nhận +${res.stars_earned} sao!`, 'success');
          navigate('topic', { topicId: topic.id });
        }
      } catch (err) {
        showToast(err.message, 'error');
        navigate('topic', { topicId: topic.id });
      }
    },
  });

  state.runner = runner;
  runner.start();
}

/* ==================== View 6: Phiếu Bé Ngoan & Sticker Book ==================== */

function renderRewardsView(root) {
  const child = getActiveChild();
  const certs = state.dashboard?.certificates || [];
  const ownedStickers = new Set(state.dashboard?.stickers || []);
  const isStickers = state.rewardsTab === 'stickers';

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div class="section-head">
        <div>
          <h1>🏅 Sổ Phiếu Bé Ngoan &amp; Kho Sticker của ${escapeHtml(child.name)}</h1>
          <p style="color:var(--ink-500);margin-top:4px;">
            Mỗi lần hoàn thành trò chơi, bé nhận ngay Phiếu Bé Ngoan có thể tải ảnh PNG hoặc in tặng bé!
          </p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <span class="pill pill-sun">⭐ ${child.stars} sao</span>
          <span class="pill pill-pink">🏅 ${certs.length} Phiếu Bé Ngoan</span>
          <span class="pill pill-mint">🎁 ${ownedStickers.size}/${STICKERS.length} Sticker</span>
        </div>
      </div>

      <div class="rewards-tabs">
        <button type="button" class="btn ${!isStickers ? 'btn-coral' : 'btn-ghost'}" data-rtab="certs">
          🏅 Sổ Phiếu Bé Ngoan (${certs.length})
        </button>
        <button type="button" class="btn ${isStickers ? 'btn-sun' : 'btn-ghost'}" data-rtab="stickers">
          🎁 Bộ Sưu Tập Sticker (${ownedStickers.size}/${STICKERS.length})
        </button>
      </div>

      ${
        !isStickers
          ? certs.length === 0
            ? `<div class="panel-card" style="text-align:center;padding:42px 20px;">
                <div style="font-size:3rem;margin-bottom:10px;">🌸</div>
                <h3>Bé chưa có Phiếu Bé Ngoan nào!</h3>
                <p style="color:var(--ink-500);margin:8px 0 18px;">Hãy vào chơi ngay một trò chơi toán vui để nhận Phiếu Bé Ngoan đầu tiên nhé!</p>
                <button type="button" class="btn btn-primary" id="rewards-go-play">🎮 Vào Chơi Ngay</button>
              </div>`
            : `<div class="cert-grid">
                ${certs
                  .map(
                    (c) => `
                  <article class="cert-thumb-card">
                    <div class="cert-svg-wrap" style="margin:0;cursor:pointer;" data-open-cert="${c.id}">
                      ${renderCertificateSvg(c, child.name)}
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                      <div>
                        <div style="font-weight:800;font-size:0.95rem;">${escapeHtml(c.title)}</div>
                        <div style="font-size:0.8rem;color:var(--ink-500);">${formatDateVN(c.awarded_at)}</div>
                      </div>
                      <button type="button" class="btn btn-primary btn-sm" data-open-cert="${c.id}">Xem / Tải</button>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
          : `<div class="sticker-grid">
              ${STICKERS.map((s, idx) => {
                const unlocked = ownedStickers.has(s.id);
                const needStars = idx * 12;
                return `
                  <div class="sticker-tile ${unlocked ? 'unlocked' : 'locked'}">
                    <div style="width:74px;height:74px;border-radius:50%;background:${s.color};display:grid;place-items:center;">
                      ${renderIconSvg(s.art, 52)}
                    </div>
                    <div style="font-weight:800;font-size:0.88rem;">${escapeHtml(s.name)}</div>
                    <div style="font-size:0.76rem;font-weight:800;color:${unlocked ? '#138750' : 'var(--ink-500)'};">
                      ${unlocked ? '✓ Đã sưu tập' : `🔒 Cần ${needStars} ⭐`}
                    </div>
                  </div>`;
              }).join('')}
            </div>`
      }
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-rtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.rewardsTab = btn.dataset.rtab;
      renderApp();
    });
  });

  const goPlay = root.querySelector('#rewards-go-play');
  if (goPlay) goPlay.addEventListener('click', () => navigate('hub'));

  root.querySelectorAll('[data-open-cert]').forEach((el) => {
    el.addEventListener('click', () => {
      sound.playTap();
      const cert = certs.find((c) => c.id === Number(el.dataset.openCert));
      if (!cert) return;
      openCertificateModal({
        cert,
        childName: child.name,
        celebration: false,
        showToast,
        onUpdated: async () => {
          await loadChildDashboard(child.id);
          renderApp();
        },
      });
    });
  });
}

/* ==================== View 7: Parent Dashboard ==================== */

function getDashboardCallbacks() {
  return {
    navigate,
    selectChild,
    startGame,
    showToast,
    setActiveChildId: (id) => {
      state.activeChildId = id;
      localStorage.setItem(ACTIVE_CHILD_KEY, String(id));
    },
    reloadDashboard: async () => {
      const c = getActiveChild();
      if (c) await loadChildDashboard(c.id);
      renderApp();
    },
    refreshAccount: async (stayOnDashboard = false) => {
      const me = await api.me();
      state.children = me.children || [];
      const active = getActiveChild();
      if (active) {
        state.activeChildId = active.id;
        localStorage.setItem(ACTIVE_CHILD_KEY, String(active.id));
        await loadChildDashboard(active.id);
      }
      if (stayOnDashboard) state.view = 'dashboard';
      renderApp();
    },
  };
}

function renderDashboardView(root) {
  root.innerHTML = `${renderTopbar()}<main id="dashboard-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#dashboard-mount');
  renderParentDashboard(
    mount,
    {
      user: state.user,
      children: state.children,
      activeChild: getActiveChild(),
      dashboard: state.dashboard,
    },
    getDashboardCallbacks()
  );
}

async function openVoiceSettingsModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  await sound.refreshVbeeStatus();
  const voices = sound.listVietnameseVoices();
  const activeName = sound.preferredVoiceName || '';
  const currentRate = sound.getEffectiveRate(false);
  const vbee = sound.vbeeStatus || { connected: false, can_configure: false };

  const close = () => {
    sound.stopSpeech();
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="voice-modal-bg">
      <div class="modal-box" style="max-width:660px;" role="dialog" aria-modal="true" aria-label="Cài đặt 3 giọng đọc Vườn Toán Bé Ngoan">
        <button type="button" class="modal-close" id="voice-modal-close">×</button>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
          <div class="teacher-avatar">${renderTeacherSvg(52)}</div>
          <div>
            <h2 style="font-size:1.42rem;">🎙️ 6 Giọng Đọc AI Phòng Thu (${TEACHER_NAME})</h2>
            <p style="font-size:0.87rem;color:var(--ink-500);">
              ${
                vbee.engine === 'local_neural'
                  ? '✨ <strong style="color:#0E6B3E;">Đang bật 6 giọng AI phòng thu MIỄN PHÍ 100%</strong> (5 giọng Nữ Trò chuyện / Kể chuyện + 1 giọng Nam) — không cần VIP!'
                  : vbee.vbee_connected
                    ? '✨ <strong style="color:#0E6B3E;">Đã kết nối Vbee AIVoice</strong> — đang phát giọng AI phòng thu.'
                    : 'Chọn 1 trong 6 phong cách giọng đọc dưới đây cho bé.'
              }
            </p>
          </div>
        </div>

        <div class="voice-persona-grid" id="voice-persona-grid">
          ${VOICE_PERSONAS.map(
            (p) => `
              <div class="voice-persona-card ${sound.personaId === p.id ? 'selected' : ''}" data-persona="${p.id}" style="--persona-accent:${p.accentColor};">
                <div class="voice-persona-top">
                  <span class="voice-persona-icon">${p.icon}</span>
                  <div>
                    <div class="voice-persona-cat">${escapeHtml(p.category)}</div>
                    <div class="voice-persona-name">${escapeHtml(p.name)}</div>
                  </div>
                </div>
                <div class="voice-persona-sub">${escapeHtml(p.subtitle)}</div>
                <button type="button" class="btn btn-ghost btn-sm voice-preview-btn" data-preview="${p.id}">▶ Nghe thử</button>
              </div>
            `
          ).join('')}
        </div>

        <div class="form-group" style="margin-top:14px;">
          <label for="voice-rate">Tốc độ đọc dịu dàng: <strong id="voice-rate-val">${currentRate.toFixed(2)}×</strong></label>
          <input id="voice-rate" type="range" min="0.78" max="1.08" step="0.02" value="${currentRate.toFixed(2)}" style="width:100%;" />
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--ink-500);font-weight:700;">
            <span>Chậm thật dịu (0.78×)</span>
            <span>Tự nhiên (0.92×)</span>
            <span>Nhanh vừa (1.08×)</span>
          </div>
        </div>

        ${
          vbee.can_configure
            ? `
              <details class="vbee-connect-box" ${vbee.connected ? '' : 'open'}>
                <summary>
                  ${
                    vbee.vbee_connected
                      ? `✅ Vbee AIVoice VIP đã kết nối (App: ${escapeHtml(vbee.app_id_masked || '***')})`
                      : vbee.local_neural_ready
                        ? '🔌 Tùy chọn nâng cao: Kết nối thêm Vbee API VIP (không bắt buộc — giọng AI miễn phí đã hoạt động!)'
                        : '🔗 Kết nối Vbee AIVoice chính chủ (nếu bạn có gói API)'
                  }
                </summary>
                <div style="margin-top:10px;display:flex;flex-direction:column;gap:10px;">
                  <p style="font-size:0.83rem;color:var(--ink-700);margin:0;">
                    Lấy miễn phí <strong>App ID</strong> và <strong>Access Token</strong> tại
                    <a href="https://studio.vbee.vn/apps" target="_blank" rel="noopener" style="color:var(--sky-600);font-weight:800;">studio.vbee.vn/apps</a>.
                    Mỗi câu đọc xong được lưu đệm MP3 trên máy để tiết kiệm tối đa ký tự Vbee.
                  </p>
                  <div class="form-row-2">
                    <input id="vbee-app-id" class="form-control" type="text" placeholder="Dán Vbee App ID..." autocomplete="off" />
                    <input id="vbee-token" class="form-control" type="password" placeholder="Dán Vbee Access Token..." autocomplete="off" />
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <button type="button" class="btn btn-primary btn-sm" id="btn-vbee-connect">✨ Kết nối &amp; Kiểm tra 3 giọng Vbee</button>
                    ${
                      vbee.connected
                        ? '<button type="button" class="btn btn-ghost btn-sm" id="btn-vbee-disconnect">Ngắt kết nối Vbee</button>'
                        : ''
                    }
                    <span id="vbee-conn-msg" style="font-size:0.82rem;font-weight:700;"></span>
                  </div>
                </div>
              </details>
            `
            : ''
        }

        <details style="margin-top:10px;margin-bottom:14px;font-size:0.85rem;">
          <summary style="cursor:pointer;font-weight:800;color:var(--ink-700);">⚙️ Giọng trình duyệt dự phòng (${voices.length} giọng tiếng Việt trên máy)</summary>
          <div class="form-group" style="margin-top:8px;margin-bottom:8px;">
            <select id="voice-select" class="form-control">
              <option value="">✨ Tự động chọn giọng khớp nhân vật (${escapeHtml(sound.viVoice?.name || 'Mặc định')})</option>
              ${voices
                .map(
                  (v) => `<option value="${escapeHtml(v.name)}" ${v.name === activeName ? 'selected' : ''}>
                    ${escapeHtml(v.name)} (${escapeHtml(v.lang)})
                  </option>`
                )
                .join('')}
            </select>
          </div>
          <div style="background:#FFF8E6;border:1.5px solid #F7DCA0;border-radius:12px;padding:9px 12px;color:#6E4200;font-size:0.81rem;">
            💡 Trên macOS, tải thêm giọng <strong>Linh (Nâng cao / Enhanced)</strong> trong <em>System Settings → Accessibility → Spoken Content → Tiếng Việt</em> để giọng dự phòng tự nhiên hơn.
          </div>
        </details>

        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sun btn-sm" id="btn-test-voice">🔊 Nghe thử giọng đang chọn</button>
          <button type="button" class="btn btn-success btn-sm" id="btn-save-voice">✅ Lưu &amp; Đóng</button>
        </div>
      </div>
    </div>
  `;

  const rateInput = modalRoot.querySelector('#voice-rate');
  const rateVal = modalRoot.querySelector('#voice-rate-val');
  const voiceSelect = modalRoot.querySelector('#voice-select');

  const selectPersonaCard = (pid) => {
    const p = sound.setPersona(pid);
    modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.persona === p.id);
    });
    if (!sound.customRate) {
      rateInput.value = p.localRate.toFixed(2);
      rateVal.textContent = `${p.localRate.toFixed(2)}×`;
    }
    return p;
  };

  modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.voice-preview-btn')) return;
      sound.playTap();
      selectPersonaCard(card.dataset.persona);
    });
  });

  modalRoot.querySelectorAll('.voice-preview-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.unlockFromGesture();
      const p = selectPersonaCard(btn.dataset.preview);
      sound.speakScript(p.sampleLine, { force: true, gentle: false });
    });
  });

  rateInput.addEventListener('input', () => {
    const r = Number(rateInput.value);
    rateVal.textContent = `${r.toFixed(2)}×`;
    sound.setRate(r);
  });

  if (voiceSelect) {
    voiceSelect.addEventListener('change', () => {
      sound.setPreferredVoice(voiceSelect.value);
    });
  }

  const vbeeBtn = modalRoot.querySelector('#btn-vbee-connect');
  if (vbeeBtn) {
    vbeeBtn.addEventListener('click', async () => {
      const appId = (modalRoot.querySelector('#vbee-app-id')?.value || '').trim();
      const token = (modalRoot.querySelector('#vbee-token')?.value || '').trim();
      const msgEl = modalRoot.querySelector('#vbee-conn-msg');
      if (!appId || !token) {
        if (msgEl) {
          msgEl.style.color = '#C0392B';
          msgEl.textContent = '⚠️ Vui lòng nhập đủ App ID và Access Token từ studio.vbee.vn/apps.';
        }
        return;
      }
      vbeeBtn.disabled = true;
      vbeeBtn.textContent = '⏳ Đang xác thực Vbee...';
      if (msgEl) {
        msgEl.style.color = '#0D559B';
        msgEl.textContent = 'Đang dò 3 giọng Ngọc Huyền, Minh Quân, Tường Vy...';
      }
      try {
        await sound.configureVbee({ appId, token });
        showToast('✨ Kết nối Vbee AIVoice thành công! Đã sẵn sàng 3 giọng AI phòng thu.', 'success');
        await openVoiceSettingsModal();
        const p = sound.getPersona();
        sound.speakScript(p.sampleLine, { force: true, gentle: false });
      } catch (err) {
        if (msgEl) {
          msgEl.style.color = '#C0392B';
          msgEl.textContent = `❌ ${err.message}`;
        }
        vbeeBtn.disabled = false;
        vbeeBtn.textContent = '✨ Kết nối & Kiểm tra 3 giọng Vbee';
      }
    });
  }

  const discBtn = modalRoot.querySelector('#btn-vbee-disconnect');
  if (discBtn) {
    discBtn.addEventListener('click', async () => {
      await sound.configureVbee({ clear: true });
      showToast('Đã ngắt kết nối Vbee API (chuyển về giọng đọc trên máy).', 'info');
      openVoiceSettingsModal();
    });
  }

  modalRoot.querySelector('#btn-test-voice').addEventListener('click', () => {
    sound.unlockFromGesture();
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    sound.setRate(Number(rateInput.value));
    const p = sound.getPersona();
    sound.speakScript(p.sampleLine, { force: true, gentle: false });
  });

  modalRoot.querySelector('#btn-save-voice').addEventListener('click', () => {
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    sound.setRate(Number(rateInput.value));
    const p = sound.getPersona();
    showToast(`✨ Đã chọn giọng ${p.name} (${p.category})!`, 'success');
    close();
  });

  modalRoot.querySelector('#voice-modal-close').addEventListener('click', close);
  modalRoot.querySelector('#voice-modal-bg').addEventListener('click', (e) => {
    if (e.target.id === 'voice-modal-bg') close();
  });
}

/* ==================== Main Render & Boot ==================== */

function renderApp() {
  const root = document.getElementById('app');
  if (!root) return;

  if (!state.user) {
    renderLanding(root);
    return;
  }
  if (!getActiveChild() || state.view === 'profiles') {
    renderProfilesView(root);
    return;
  }
  switch (state.view) {
    case 'hub':
      renderHubView(root);
      break;
    case 'topic':
      renderTopicView(root);
      break;
    case 'play':
      renderPlayView(root);
      break;
    case 'rewards':
      renderRewardsView(root);
      break;
    case 'dashboard':
      renderDashboardView(root);
      break;
    default:
      renderHubView(root);
  }
}

async function boot() {
  try {
    const me = await api.me();
    if (me.authenticated && me.user) {
      state.user = me.user;
      state.children = me.children || [];
      const active = getActiveChild();
      if (active) {
        state.activeChildId = active.id;
        await loadChildDashboard(active.id);
        state.view = 'hub';
      } else {
        state.view = 'profiles';
      }
    } else {
      state.view = 'landing';
    }
  } catch {
    state.view = 'landing';
  }
  renderApp();
}

boot();
