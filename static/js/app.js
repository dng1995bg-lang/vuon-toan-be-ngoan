/**
 * Main SPA Application Controller — Cô Trang Kids v4
 * Comprehensive Vietnamese Preschool Platform (Ages 2–5):
 * - Flagship Cover Page ("Hãy để bé phát triển toàn diện nhất cùng Cô Trang Kids")
 * - Zero exposed demo credentials + Admin approval & time-limited access quota workflow
 * - 4-Stage Learning Roadmap (2–5 tuổi) × 12 Learning Worlds = 112 Hands-Free Games
 * - 6 Studio AI Voices with independent Per-Voice 7-Step Speed Bar + Playful Kids BGM + Applause
 */

import { api } from './api.js';
import { sound, SPEED_STEPS, VOICE_PERSONAS } from './audio.js';
import {
  ALL_GAMES,
  AVATARS,
  DIFFICULTY_META,
  STAGES,
  STICKERS,
  TOPICS,
  escapeHtml,
  formatDateVN,
  getGameById,
  getStageById,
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
import { buildTemplateGameRounds } from './games/world_pack.js';
import { openCertificateModal } from './certificate.js';
import {
  openChildFormModal,
  openParentGateModal,
  renderParentDashboard,
} from './dashboard.js';
import { renderAdminPortal } from './admin.js';

const ACTIVE_CHILD_KEY = 'vtbn_active_child_id';

const state = {
  user: null,
  children: [],
  activeChildId: Number(localStorage.getItem(ACTIVE_CHILD_KEY)) || null,
  dashboard: null,
  view: 'landing', // landing | profiles | hub | topic | play | rewards | dashboard | admin
  selectedTopicId: TOPICS[0].id,
  activeGameId: null,
  rewardsTab: 'certs', // certs | stickers
  authTab: 'login',
  pendingRegisterMsg: '',
  selectedStage: 'all', // 'all' | 1 | 2 | 3 | 4
  selectedDifficulty: 'all', // 'all' | 'easy' | 'medium' | 'hard'
  topicDiffFilter: 'all', // inside topic view
  parentUnlocked: false,
  adminPendingCount: 0,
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
  setTimeout(() => el.remove(), 3600);
}

function stopRunner() {
  if (state.runner) {
    state.runner.destroy();
    state.runner = null;
  }
}

async function refreshAdminPendingCount() {
  if (!state.user || state.user.role !== 'admin') {
    state.adminPendingCount = 0;
    return;
  }
  try {
    const res = await api.adminListUsers();
    state.adminPendingCount = res?.stats?.pending || 0;
    const badge = document.querySelector('#admin-pending-badge');
    if (badge) {
      badge.textContent = state.adminPendingCount > 0 ? String(state.adminPendingCount) : '';
      badge.style.display = state.adminPendingCount > 0 ? 'inline-flex' : 'none';
    }
  } catch {}
}

async function loadChildDashboard(childId) {
  if (!childId) return null;
  const seq = ++state.dashboardLoadSeq;
  const data = await api.getChildDashboard(childId);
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
  if (extra.topicId) {
    state.selectedTopicId = extra.topicId;
    state.topicDiffFilter = 'all';
  }
  if (extra.gameId) state.activeGameId = extra.gameId;
  if (extra.rewardsTab) state.rewardsTab = extra.rewardsTab;
  state.view = nextView;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderApp();
}

function buildRoundsForGame(gameId, childAge) {
  const game = getGameById(gameId);
  if (!game) return [];
  if (game.engine === 'template') {
    return buildTemplateGameRounds(game, childAge);
  }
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
      return buildTemplateGameRounds(game, childAge);
  }
}

function startGame(gameId) {
  const game = getGameById(gameId);
  if (!game) return;
  sound.unlockFromGesture();
  state.selectedTopicId = game.topicId;
  state.activeGameId = game.id;
  state.view = 'play';
  renderApp();
}

/* ==================== Topbar Renderer ==================== */

function renderTopbar() {
  const child = getActiveChild();
  const isAdmin = state.user?.role === 'admin';
  return `
    <header class="topbar">
      <div class="topbar-inner">
        <button type="button" class="brand" id="nav-brand-home">
          <div class="brand-mark">${renderIconSvg('hero-flash', 34)}</div>
          <div>
            <div class="brand-title">Cô Trang Kids</div>
            <div class="brand-sub">PHÁT TRIỂN TOÀN DIỆN 2–5 TUỔI • 112 TRÒ CHƠI</div>
          </div>
        </button>

        ${
          (child && state.view !== 'profiles') || isAdmin
            ? `<nav class="nav-links" aria-label="Điều hướng chính">
                ${
                  child
                    ? `<button type="button" class="nav-tab ${state.view === 'hub' || state.view === 'topic' || state.view === 'play' ? 'active' : ''}" data-nav="hub">🗺️ Lộ Trình</button>
                       <button type="button" class="nav-tab ${state.view === 'rewards' ? 'active' : ''}" data-nav="rewards">🏅 Phiếu Bé Ngoan</button>
                       <button type="button" class="nav-tab ${state.view === 'dashboard' ? 'active' : ''}" data-nav="dashboard">👨‍👩‍👧 Phụ Huynh</button>`
                    : ''
                }
                ${
                  isAdmin
                    ? `<button type="button" class="nav-tab nav-tab-admin ${state.view === 'admin' ? 'active' : ''}" data-nav="admin">
                        🛡️ Quản Trị
                        <span id="admin-pending-badge" class="pending-count-badge" style="display:${state.adminPendingCount > 0 ? 'inline-flex' : 'none'};">${state.adminPendingCount || ''}</span>
                      </button>`
                    : ''
                }
              </nav>`
            : ''
        }

        <div class="topbar-controls">
          <button type="button" class="audio-toggle ${sound.voiceEnabled ? 'is-on' : ''}" id="toggle-voice-btn" title="Bật/tắt giọng đọc Cô Trang">
            ${sound.voiceEnabled ? '🔊 Cô Trang' : '🔇 Tắt giọng'}
          </button>
          <button type="button" class="audio-toggle" id="open-voice-settings-btn" title="Chọn 6 giọng đọc AI & tốc độ từng giọng">
            🎙️ Giọng
          </button>
          <button type="button" class="audio-toggle ${sound.bgmEnabled ? 'is-on' : ''}" id="toggle-bgm-btn" title="Bật/tắt nhạc nền vui nhộn cho bé">
            ${sound.bgmEnabled ? '🎶 Nhạc nền' : '🔕 Tắt nhạc'}
          </button>
          ${
            child
              ? `<button type="button" class="child-chip" id="switch-profile-btn" title="Đổi hồ sơ bé">
                  <span class="child-chip-avatar">${renderIconSvg(child.avatar, 28)}</span>
                  <span class="child-chip-name">${escapeHtml(child.name)}</span>
                  <span style="font-size:0.72rem;">▼</span>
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
      navigate(getActiveChild() ? 'hub' : state.user?.role === 'admin' ? 'admin' : 'profiles');
    });
  }

  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      const target = btn.dataset.nav;
      if (target === 'dashboard' && !state.parentUnlocked && state.user?.role !== 'admin') {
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
      sound.unlockFromGesture();
      const on = sound.toggleVoice();
      voiceBtn.classList.toggle('is-on', on);
      voiceBtn.textContent = on ? '🔊 Cô Trang' : '🔇 Tắt giọng';
      showToast(on ? `🔊 Đã bật giọng đọc dịu dàng của ${TEACHER_NAME}` : '🔇 Đã tắt giọng đọc');
    });
  }

  const voiceSettingsBtn = root.querySelector('#open-voice-settings-btn');
  if (voiceSettingsBtn) {
    voiceSettingsBtn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      openVoiceSettingsModal();
    });
  }

  const bgmBtn = root.querySelector('#toggle-bgm-btn');
  if (bgmBtn) {
    bgmBtn.addEventListener('click', () => {
      sound.unlockFromGesture();
      const on = sound.toggleBgm();
      bgmBtn.classList.toggle('is-on', on);
      bgmBtn.textContent = on ? '🎶 Nhạc nền' : '🔕 Tắt nhạc';
      showToast(on ? '🎶 Đã bật nhạc nền vui nhộn cho bé!' : '🔕 Đã tắt nhạc nền');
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
      sound.stopBgm();
      stopRunner();
      await api.logout().catch(() => {});
      state.user = null;
      state.children = [];
      state.dashboard = null;
      state.parentUnlocked = false;
      state.adminPendingCount = 0;
      state.view = 'landing';
      showToast('Đã đăng xuất an toàn.', 'success');
      renderApp();
    });
  }
}

/* ==================== View 1: Flagship Cover & Clean Auth (Zero Exposed Credentials) ==================== */

function renderLanding(root) {
  const isRegister = state.authTab === 'register';

  root.innerHTML = `
    <div class="landing-shell cover-flagship">
      <header class="landing-header">
        <div class="brand">
          <div class="brand-mark">${renderIconSvg('hero-flash', 34)}</div>
          <div>
            <div class="brand-title">Cô Trang Kids</div>
            <div class="brand-sub">LỘ TRÌNH PHÁT TRIỂN TOÀN DIỆN CHO TRẺ 2–5 TUỔI</div>
          </div>
        </div>
        <div class="trust-strip">
          <span class="pill pill-mint">📷 Camera nghiêng đầu chuẩn</span>
          <span class="pill pill-sun">🎮 112 Trò Chơi Từ Dễ Đến Khó</span>
          <span class="pill pill-pink">🎙️ 6 Giọng AI &amp; Nhạc Vui</span>
        </div>
      </header>

      <main class="landing-grid">
        <section class="hero-card cover-hero-panel anim-pop">
          <div class="hero-eyebrow">✨ Biệt Đội Siêu Nhân 2026 • Tiếng Anh Babilala • Toán Tư Duy • Chữ Việt • EQ</div>

          <h1 class="hero-title cover-main-title">
            Hãy để bé phát triển toàn diện nhất cùng <span>Cô Trang Kids</span>
          </h1>

          <p class="hero-desc">
            Nền tảng học tập tương tác <strong>112 trò chơi 2 đáp án không chạm máy tính</strong> thiết kế khoa học cho trẻ từ <strong>2 đến 5 tuổi</strong>. Bé chỉ cần nghiêng đầu nhẹ sang <strong>Trái ⬅️</strong> hoặc <strong>Phải ➡️</strong> trước camera (hoặc chạm mượt trên iPhone/iPad) cùng giọng đọc 6 nhân vật AI ngọt ngào, nhạc nền vui nhộn và tiếng vỗ tay khen thưởng!
          </p>

          <!-- Floating 2026 Hot Characters Showcase -->
          <div class="cover-mascot-stage" aria-label="Nhân vật Siêu Nhân & Bạn Hot 2026">
            <div class="cover-mascot-chip anim-float">${renderTeacherSvg(58)}<span>Cô Trang</span></div>
            <div class="cover-mascot-chip anim-float" style="animation-delay:0.25s;">${renderIconSvg('hero-flash', 56)}<span>Siêu Nhân Chớp</span></div>
            <div class="cover-mascot-chip anim-float" style="animation-delay:0.5s;">${renderIconSvg('capybara', 56)}<span>Capybara Cam</span></div>
            <div class="cover-mascot-chip anim-float" style="animation-delay:0.75s;">${renderIconSvg('cloud-bunny', 56)}<span>Thỏ Mây Bông</span></div>
            <div class="cover-mascot-chip anim-float" style="animation-delay:1s;">${renderIconSvg('hero-ice', 56)}<span>Siêu Nhân Băng</span></div>
            <div class="cover-mascot-chip anim-float" style="animation-delay:1.25s;">${renderIconSvg('dino', 56)}<span>Khủng Long</span></div>
          </div>

          <div class="hero-pillars">
            <div class="pillar-card">
              <div style="font-size:1.75rem;">🦸</div>
              <h4>112 Trò • 12 Thế Giới</h4>
              <p>Toán 1–10, Tách Gộp, Ma trận, Tiếng Anh Babilala, Chữ Việt &amp; Siêu Nhân 2026.</p>
            </div>
            <div class="pillar-card">
              <div style="font-size:1.75rem;">📷</div>
              <h4>Camera Chuẩn Mượt</h4>
              <p>Khung camera 4:3 rộng rõ, chống nhầm khi bé xoay đầu, tối ưu cực tốt trên iPhone.</p>
            </div>
            <div class="pillar-card">
              <div style="font-size:1.75rem;">🎙️</div>
              <h4>6 Giọng AI &amp; Vỗ Tay</h4>
              <p>Tùy chỉnh thanh tốc độ chậm riêng cho từng giọng đọc, nhạc nền êm &amp; vỗ tay hoan hô.</p>
            </div>
          </div>

          <!-- 4-Stage Comprehensive 2-5yo Roadmap Preview -->
          <div class="hero-curriculum-preview">
            <h3 style="font-size:1.18rem;margin-bottom:10px;">🗺️ Lộ Trình Phát Triển Toàn Diện 4 Chặng (2 – 5 Tuổi)</h3>
            <div class="cover-roadmap-grid">
              ${STAGES.map(
                (st) => `
                <div class="cover-stage-card" style="background:${st.bg};border-color:${st.color}44;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                    <strong style="color:${st.color};font-size:0.95rem;">${escapeHtml(st.title)}</strong>
                    <span class="pill" style="background:#FFF;color:${st.color};font-size:0.74rem;padding:3px 9px;">${escapeHtml(st.ageLabel)}</span>
                  </div>
                  <p style="font-size:0.81rem;color:var(--ink-700);margin-top:5px;">${escapeHtml(st.desc)}</p>
                </div>`
              ).join('')}
            </div>
          </div>
        </section>

        <!-- Clean Secure Login / Registration Card (ZERO exposed credentials!) -->
        <section class="auth-card anim-pop">
          <div class="auth-card-badge">🌸 Cổng Học Viên Cô Trang Kids</div>

          <div class="auth-tabs" role="tablist">
            <button type="button" class="auth-tab ${!isRegister ? 'active' : ''}" data-auth-tab="login">Đăng nhập</button>
            <button type="button" class="auth-tab ${isRegister ? 'active' : ''}" data-auth-tab="register">Đăng ký học</button>
          </div>

          <div id="auth-error-box"></div>

          ${
            state.pendingRegisterMsg
              ? `<div class="pending-success-box">
                  <div style="font-size:2.1rem;margin-bottom:6px;">📩</div>
                  <h3 style="color:#0E6B3E;margin-bottom:6px;">Đăng ký thành công — Đang chờ duyệt!</h3>
                  <p style="font-size:0.9rem;color:#1F2A44;margin-bottom:12px;">${escapeHtml(state.pendingRegisterMsg)}</p>
                  <button type="button" class="btn btn-primary btn-sm" id="back-to-login-after-reg">Quay lại Đăng nhập</button>
                </div>`
              : !isRegister
                ? `<form id="login-form" autocomplete="on">
                    <div class="form-group">
                      <label for="login-email">Email tài khoản</label>
                      <input id="login-email" class="form-control" type="email" required placeholder="Nhập email của bạn..." autocomplete="username" />
                    </div>
                    <div class="form-group">
                      <label for="login-password">Mật khẩu</label>
                      <input id="login-password" class="form-control" type="password" required placeholder="Nhập mật khẩu..." autocomplete="current-password" />
                    </div>
                    <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:6px;">🚀 Đăng Nhập Vào Học</button>
                  </form>
                  <div class="auth-security-note">
                    🛡️ Tài khoản học viên được bảo mật và kích hoạt theo thời hạn bởi Quản trị viên <strong>Cô Trang Kids</strong>. Phụ huynh chưa có tài khoản hãy chọn mục <strong>“Đăng ký học”</strong> bên trên để gửi yêu cầu duyệt nhé!
                  </div>`
                : `<form id="register-form">
                    <div class="form-row-2">
                      <div class="form-group">
                        <label for="reg-name">Họ tên Phụ huynh / GV</label>
                        <input id="reg-name" class="form-control" type="text" required placeholder="Ví dụ: Mẹ Lan..." />
                      </div>
                      <div class="form-group">
                        <label for="reg-role">Vai trò</label>
                        <select id="reg-role" class="form-control">
                          <option value="parent">Phụ huynh</option>
                          <option value="teacher">Giáo viên mầm non</option>
                        </select>
                      </div>
                    </div>
                    <div class="form-row-2">
                      <div class="form-group">
                        <label for="reg-email">Email đăng nhập</label>
                        <input id="reg-email" class="form-control" type="email" required placeholder="tenban@email.com" />
                      </div>
                      <div class="form-group">
                        <label for="reg-phone">Số điện thoại (Zalo)</label>
                        <input id="reg-phone" class="form-control" type="tel" placeholder="09xx xxx xxx" />
                      </div>
                    </div>
                    <div class="form-group">
                      <label for="reg-password">Mật khẩu (tối thiểu 6 ký tự)</label>
                      <input id="reg-password" class="form-control" type="password" required minlength="6" placeholder="Tạo mật khẩu dễ nhớ" />
                    </div>
                    <div class="form-row-2">
                      <div class="form-group">
                        <label for="reg-child-name">Tên bé yêu</label>
                        <input id="reg-child-name" class="form-control" type="text" required placeholder="Bé Bông, Bé Bin..." />
                      </div>
                      <div class="form-group">
                        <label for="reg-child-age">Độ tuổi của bé</label>
                        <select id="reg-child-age" class="form-control">
                          <option value="2">2 tuổi (Nhà Trẻ • Dễ)</option>
                          <option value="3">3 tuổi (Lớp Mầm)</option>
                          <option value="4" selected>4 tuổi (Lớp Chồi)</option>
                          <option value="5">5 tuổi (Lớp Lá • Tiền Tiểu Học)</option>
                        </select>
                      </div>
                    </div>
                    <button type="submit" class="btn btn-success btn-lg" style="width:100%;margin-top:4px;">📩 Gửi Đăng Ký Chờ Duyệt</button>
                    <p style="font-size:0.8rem;color:var(--ink-500);text-align:center;margin-top:10px;font-weight:700;">
                      Sau khi đăng ký, Cô Trang sẽ phê duyệt và cấp thời hạn học (1 tháng, 3 tháng, 1 năm...) cho bé.
                    </p>
                  </form>`
          }
        </section>
      </main>

      <footer class="landing-footer">
        🌸 <strong>Cô Trang Kids</strong> — Hãy để bé phát triển toàn diện nhất (2–5 tuổi) • 112 Trò chơi tương tác an toàn, không quảng cáo
      </footer>
    </div>
  `;

  root.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authTab = btn.dataset.authTab;
      state.pendingRegisterMsg = '';
      renderApp();
    });
  });

  root.querySelector('#back-to-login-after-reg')?.addEventListener('click', () => {
    state.authTab = 'login';
    state.pendingRegisterMsg = '';
    renderApp();
  });

  const showAuthErr = (msg) => {
    const box = root.querySelector('#auth-error-box');
    if (box) box.innerHTML = `<div class="form-error">⚠️ ${escapeHtml(msg)}</div>`;
  };

  const handleAuthSuccess = async (res, welcomeMsg) => {
    sound.unlockFromGesture();
    state.user = res.user;
    state.children = res.children || [];
    sound.playCorrect();
    showToast(welcomeMsg, 'success');
    await refreshAdminPendingCount();
    if (state.children.length === 1) {
      await selectChild(state.children[0].id, 'hub');
    } else if (state.children.length > 1) {
      navigate('profiles');
    } else if (state.user.role === 'admin') {
      navigate('admin');
    } else {
      navigate('profiles');
    }
  };

  const loginForm = root.querySelector('#login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      sound.unlockFromGesture();
      const email = root.querySelector('#login-email').value.trim();
      const password = root.querySelector('#login-password').value;
      try {
        const res = await api.login(email, password);
        await handleAuthSuccess(res, `Chào mừng ${res.user.full_name} đến với Cô Trang Kids!`);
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
      sound.unlockFromGesture();
      try {
        const res = await api.register({
          full_name: root.querySelector('#reg-name').value.trim(),
          role: root.querySelector('#reg-role').value,
          email: root.querySelector('#reg-email').value.trim(),
          phone: root.querySelector('#reg-phone')?.value.trim() || '',
          password: root.querySelector('#reg-password').value,
          child_name: root.querySelector('#reg-child-name').value.trim(),
          child_age: Number(root.querySelector('#reg-child-age').value),
          child_avatar: AVATARS[Math.floor(Math.random() * 8)].id,
        });
        if (res.pending_approval) {
          sound.playCorrect();
          state.pendingRegisterMsg =
            res.message ||
            'Tài khoản đã được gửi tới Quản trị viên Cô Trang Kids! Vui lòng chờ phê duyệt và cấp thời gian học.';
          renderApp();
        } else {
          await handleAuthSuccess(res, `Tạo tài khoản thành công! Chào mừng ${res.user.full_name}!`);
        }
      } catch (err) {
        sound.playRetry();
        showAuthErr(err.message);
      }
    });
  }
}

/* ==================== View 2: Child Profile Picker ==================== */

function renderProfilesView(root) {
  root.innerHTML = `
    ${renderTopbar()}
    <main class="container">
      <div class="profile-stage anim-pop">
        <span class="pill pill-sun">👋 Xin chào ${escapeHtml(state.user.full_name)}!</span>
        <h1 style="font-size:2rem;margin-top:10px;">Hôm nay bé nào cùng phiêu lưu ở Cô Trang Kids?</h1>
        <p style="color:var(--ink-500);margin-top:6px;">Mỗi bé (2–5 tuổi) có lộ trình riêng, kho Sticker Siêu Nhân 2026 và Sổ Phiếu Bé Ngoan riêng biệt.</p>

        <div class="profile-grid">
          ${state.children
            .map(
              (c) => `
            <button type="button" class="profile-card" data-pick-child="${c.id}">
              <div class="profile-avatar-lg">${renderIconSvg(c.avatar, 68)}</div>
              <h3 style="font-size:1.38rem;">${escapeHtml(c.name)}</h3>
              <span class="pill pill-sky">${c.age} tuổi • ${escapeHtml(c.class_name)}</span>
              <div style="display:flex;gap:12px;font-weight:800;font-size:0.88rem;color:var(--ink-700);margin-top:4px;">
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
            <p style="font-size:0.88rem;color:var(--ink-500);">Hỗ trợ đầy đủ bé 2, 3, 4 &amp; 5 tuổi</p>
          </button>
        </div>
      </div>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelectorAll('[data-pick-child]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      selectChild(Number(btn.dataset.pickChild), 'hub');
    });
  });

  root.querySelector('#profiles-add-btn').addEventListener('click', () => {
    sound.playTap();
    openChildFormModal(null, getDashboardCallbacks());
  });
}

/* ==================== View 3: Kid Hub (4-Stage 2–5yo Roadmap & 12 Learning Worlds) ==================== */

function renderHubView(root) {
  const child = getActiveChild();
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const certs = state.dashboard?.certificates || [];
  const stickers = state.dashboard?.stickers || [];
  const totalDone = ALL_GAMES.filter((g) => (progressMap.get(g.id)?.best_flowers || 0) >= 1).length;

  const isFiltered = state.selectedStage !== 'all' || state.selectedDifficulty !== 'all';
  const filteredGames = ALL_GAMES.filter((g) => {
    if (state.selectedStage !== 'all' && g.stage !== Number(state.selectedStage)) return false;
    if (state.selectedDifficulty !== 'all' && g.difficultyKey !== state.selectedDifficulty) return false;
    return true;
  });

  const recommendedStage = child.age <= 2 ? 1 : child.age === 3 ? 2 : child.age === 4 ? 3 : 4;

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <section class="kid-banner">
        <div class="kid-mascot-wrap anim-float">${renderTeacherSvg(72)}</div>
        <div>
          <h1>${TEACHER_NAME} chào ${escapeHtml(child.name)} (${child.age} tuổi)! Cùng khám phá 112 trò chơi nhé! 🌸</h1>
          <p style="opacity:0.95;font-weight:700;">
            ${escapeHtml(child.class_name)} • Nghiêng đầu 2 đáp án qua Camera hoặc chạm trực tiếp trên iPhone — có nhạc nền vui &amp; vỗ tay khen thưởng!
          </p>
          <div class="kid-stats-row">
            <span class="kid-stat-badge">⭐ ${child.stars} Sao</span>
            <span class="kid-stat-badge">🎯 ${totalDone}/${ALL_GAMES.length} Trò</span>
            <span class="kid-stat-badge">🏅 ${certs.length} Phiếu Bé Ngoan</span>
            <span class="kid-stat-badge">🎁 ${stickers.length}/${STICKERS.length} Sticker</span>
            <span class="kid-stat-badge">🔥 ${child.streak_days} ngày</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;z-index:1;">
          <button type="button" class="btn btn-sun btn-sm" id="hub-open-rewards">🏅 Phiếu Bé Ngoan</button>
          <button type="button" class="btn btn-ghost btn-sm" id="hub-match-age-btn" style="background:rgba(255,255,255,0.92);">✨ Đúng tuổi bé (${child.age}t)</button>
        </div>
      </section>

      <!-- 4-Stage Comprehensive 2–5yo Learning Roadmap -->
      <section class="roadmap-section">
        <div class="section-head" style="margin-bottom:12px;">
          <div>
            <h2>🗺️ Lộ Trình Học Tập Toàn Diện (2 – 5 Tuổi • Từ Dễ Đến Khó)</h2>
            <p style="color:var(--ink-500);">Chọn 1 trong 4 chặng độ tuổi hoặc xem tất cả 12 Thế Giới Học Tập bên dưới!</p>
          </div>
        </div>

        <div class="roadmap-cards">
          ${STAGES.map((st) => {
            const stGames = ALL_GAMES.filter((g) => g.stage === st.id);
            const stDone = stGames.filter((g) => (progressMap.get(g.id)?.best_flowers || 0) >= 1).length;
            const active = Number(state.selectedStage) === st.id;
            return `
              <button type="button" class="roadmap-stage-card ${active ? 'active' : ''}" data-pick-stage="${st.id}" style="--st-color:${st.color};--st-bg:${st.bg};">
                <div class="roadmap-stage-top">
                  <span class="pill" style="background:${st.bg};color:${st.color};border:1.5px solid ${st.color}55;font-size:0.76rem;padding:4px 10px;">${escapeHtml(st.badge)}</span>
                  <span style="font-weight:900;font-size:0.82rem;color:${st.color};">${escapeHtml(st.ageLabel)}</span>
                </div>
                <h3>${escapeHtml(st.title)}</h3>
                <p>${escapeHtml(st.desc)}</p>
                <div class="roadmap-stage-foot">
                  <span>🎮 ${stGames.length} trò chơi</span>
                  <span>✅ ${stDone}/${stGames.length}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Difficulty & Reset Filter Bar -->
        <div class="filter-strip">
          <button type="button" class="stage-filter-pill ${state.selectedStage === 'all' && state.selectedDifficulty === 'all' ? 'active' : ''}" data-reset-filters="1">🌈 Tất cả 12 Thế Giới (${ALL_GAMES.length} trò)</button>
          <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'easy' ? 'active' : ''}" data-pick-diff="easy">🍼 Mức Dễ</button>
          <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'medium' ? 'active' : ''}" data-pick-diff="medium">🌟 Trung Bình</button>
          <button type="button" class="stage-filter-pill ${state.selectedDifficulty === 'hard' ? 'active' : ''}" data-pick-diff="hard">👑 Nâng Cao</button>
        </div>
      </section>

      ${
        isFiltered
          ? `<section style="margin-top:20px;">
              <div class="section-head">
                <div>
                  <h2>
                    ${state.selectedStage !== 'all' ? escapeHtml(getStageById(state.selectedStage)?.title || '') : 'Bộ Lọc Trò Chơi'}
                    ${state.selectedDifficulty !== 'all' ? ` • ${escapeHtml(DIFFICULTY_META[state.selectedDifficulty]?.label || '')}` : ''}
                    (${filteredGames.length} trò)
                  </h2>
                  <p style="color:var(--ink-500);">Chạm vào bất kỳ trò chơi nào để bắt đầu học ngay cùng Cô Trang!</p>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-reset-filters="1">← Xem lại 12 Thế Giới</button>
              </div>
              <div class="games-grid">
                ${filteredGames.map((g, idx) => renderGameCardHtml(g, idx, progressMap)).join('')}
              </div>
            </section>`
          : `<section style="margin-top:24px;">
              <div class="section-head">
                <div>
                  <h2>🌍 12 Thế Giới Học Tập Cô Trang Kids (${ALL_GAMES.length} Trò Chơi)</h2>
                  <p style="color:var(--ink-500);">Bao gồm <strong>Biệt Đội Siêu Nhân 2026</strong>, <strong>Tiếng Anh chuẩn Babilala</strong>, Toán Tư Duy, Chữ Việt &amp; Cảm Xúc EQ!</p>
                </div>
              </div>

              <div class="topics-grid">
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
                  const pct = topic.games.length ? Math.round((done / topic.games.length) * 100) : 0;
                  const maxFl = topic.games.length * 3;

                  return `
                    <button type="button" class="topic-card ${topic.featured ? 'topic-featured' : ''}" data-open-topic="${topic.id}" style="border-color:${topic.border};">
                      ${topic.featured ? '<span class="featured-ribbon">🔥 HOT 2026</span>' : ''}
                      <div class="topic-top">
                        <div class="topic-icon-box" style="background:${topic.softBg};border:2px solid ${topic.border};">
                          ${renderIconSvg(topic.icon, 48)}
                        </div>
                        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px;">
                          <span class="pill" style="background:${topic.softBg};color:${topic.color};border:1.5px solid ${topic.border};font-size:0.76rem;padding:4px 10px;">
                            🌸 ${flowers}/${maxFl}
                          </span>
                          <span style="font-size:0.75rem;font-weight:800;color:var(--ink-500);">${escapeHtml(topic.ageTag)} • ${topic.games.length} trò</span>
                        </div>
                      </div>
                      <h3>${escapeHtml(topic.title)}</h3>
                      <p class="topic-desc">${escapeHtml(topic.subtitle)}</p>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${pct}%;background:${topic.color};"></div>
                      </div>
                      <div class="topic-meta-row">
                        <span>${done}/${topic.games.length} trò hoàn thành</span>
                        <span style="color:${topic.color};">Khám phá →</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </section>`
      }
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#hub-open-rewards')?.addEventListener('click', () => {
    sound.playTap();
    navigate('rewards', { rewardsTab: 'certs' });
  });

  root.querySelector('#hub-match-age-btn')?.addEventListener('click', () => {
    sound.playTap();
    state.selectedStage = recommendedStage;
    state.selectedDifficulty = 'all';
    renderApp();
  });

  root.querySelectorAll('[data-pick-stage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const s = Number(btn.dataset.pickStage);
      state.selectedStage = Number(state.selectedStage) === s ? 'all' : s;
      renderApp();
    });
  });

  root.querySelectorAll('[data-pick-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      const d = btn.dataset.pickDiff;
      state.selectedDifficulty = state.selectedDifficulty === d ? 'all' : d;
      renderApp();
    });
  });

  root.querySelectorAll('[data-reset-filters]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.selectedStage = 'all';
      state.selectedDifficulty = 'all';
      renderApp();
    });
  });

  root.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      navigate('topic', { topicId: btn.dataset.openTopic });
    });
  });

  root.querySelectorAll('[data-play-game]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      startGame(btn.dataset.playGame);
    });
  });
}

function renderGameCardHtml(g, idx, progressMap) {
  const p = progressMap.get(g.id);
  const bestFl = p?.best_flowers || 0;
  const plays = p?.plays_count || 0;
  return `
    <article class="game-select-card">
      <div class="game-art-preview" style="background:${g.bg};">
        ${renderIconSvg(g.art, 84)}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <span class="pill" style="background:${g.difficultyBg};color:${g.difficultyColor};font-size:0.76rem;padding:4px 10px;">
          ${escapeHtml(g.difficultyBadge)} • ${escapeHtml(g.ageLabel)}
        </span>
        <div class="flowers-row" title="Thành tích cao nhất: ${bestFl}/3 Hoa Bé Ngoan">
          ${[0, 1, 2].map((i) => renderFlowerBadge(i < bestFl, 22)).join('')}
        </div>
      </div>
      <h3 style="font-size:1.22rem;">${escapeHtml(g.title)}</h3>
      <p style="font-size:0.9rem;color:var(--ink-500);flex:1;">${escapeHtml(g.shortDesc)}</p>
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.82rem;font-weight:800;color:var(--ink-500);">
        <span>${plays > 0 ? `Đã chơi ${plays} lượt • ${p.best_score}/5` : `Chặng ${g.stage} • ${escapeHtml(g.skillTag || '')}`}</span>
      </div>
      <button type="button" class="btn btn-success" data-play-game="${g.id}" style="width:100%;">
        ▶ Chơi Ngay
      </button>
    </article>
  `;
}

/* ==================== View 4: Topic Detail (World Games Sorted Easy → Hard) ==================== */

function renderTopicView(root) {
  const topic = getTopicById(state.selectedTopicId);
  const progressMap = new Map((state.dashboard?.progress || []).map((p) => [p.game_id, p]));
  const sortedGames = [...topic.games].sort((a, b) => a.stage - b.stage);
  const shownGames =
    state.topicDiffFilter === 'all'
      ? sortedGames
      : sortedGames.filter((g) => g.difficultyKey === state.topicDiffFilter);

  root.innerHTML = `
    ${renderTopbar()}
    <main class="container anim-pop">
      <div style="margin-bottom:14px;">
        <button type="button" class="btn btn-ghost btn-sm" id="topic-back-hub">← Quay lại 12 Thế Giới Học Tập</button>
      </div>

      <section class="topic-hero" style="background:${topic.softBg};border-color:${topic.border};">
        <div style="display:flex;align-items:center;gap:18px;">
          <div class="topic-icon-box" style="width:82px;height:82px;background:#FFF;border:3px solid ${topic.border};">
            ${renderIconSvg(topic.icon, 56)}
          </div>
          <div>
            <span class="pill" style="background:#FFF;color:${topic.color};border:1.5px solid ${topic.border};margin-bottom:6px;">
              ${escapeHtml(topic.ageTag)} • ${topic.games.length} trò chơi từ Dễ đến Khó
            </span>
            <h1 style="font-size:1.78rem;color:var(--ink-900);">${escapeHtml(topic.title)}</h1>
            <p style="color:var(--ink-700);margin-top:4px;">${escapeHtml(topic.desc || topic.subtitle)}</p>
          </div>
        </div>
        <div class="anim-float">${renderIconSvg(topic.mascot, 72)}</div>
      </section>

      <div class="filter-strip" style="margin-bottom:18px;">
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'all' ? 'active' : ''}" data-tdiff="all">Tất cả (${sortedGames.length})</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'easy' ? 'active' : ''}" data-tdiff="easy">🍼 Dễ</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'medium' ? 'active' : ''}" data-tdiff="medium">🌟 Trung Bình</button>
        <button type="button" class="stage-filter-pill ${state.topicDiffFilter === 'hard' ? 'active' : ''}" data-tdiff="hard">👑 Nâng Cao</button>
      </div>

      <section class="games-grid">
        ${
          shownGames.length
            ? shownGames.map((g, idx) => renderGameCardHtml(g, idx, progressMap)).join('')
            : `<div class="panel-card" style="grid-column:1/-1;text-align:center;color:var(--ink-500);font-weight:700;">Chưa có trò chơi ở mức độ này trong thế giới ${escapeHtml(topic.shortTitle)}. Hãy chọn "Tất cả" nhé!</div>`
        }
      </section>
    </main>
  `;

  bindTopbarEvents(root);

  root.querySelector('#topic-back-hub').addEventListener('click', () => {
    sound.playTap();
    navigate('hub');
  });

  root.querySelectorAll('[data-tdiff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playTap();
      state.topicDiffFilter = btn.dataset.tdiff;
      renderApp();
    });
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
            Mỗi lần hoàn thành trò chơi, bé nhận ngay Phiếu Bé Ngoan Cô Trang Kids có thể tải ảnh PNG hoặc in tặng bé!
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
                <p style="color:var(--ink-500);margin:8px 0 18px;">Hãy vào chơi ngay một trò chơi vui để nhận Phiếu Bé Ngoan đầu tiên nhé!</p>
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
                    <div style="font-weight:800;font-size:0.86rem;">${escapeHtml(s.name)}</div>
                    <div style="font-size:0.75rem;font-weight:800;color:${unlocked ? '#138750' : 'var(--ink-500)'};">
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

/* ==================== View 7 & 8: Parent Dashboard & Admin Portal ==================== */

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

function renderAdminView(root) {
  if (state.user?.role !== 'admin') {
    navigate('hub');
    return;
  }
  root.innerHTML = `${renderTopbar()}<main id="admin-mount"></main>`;
  bindTopbarEvents(root);
  const mount = root.querySelector('#admin-mount');
  renderAdminPortal(mount, {
    navigate,
    showToast,
    onStatsUpdated: (stats) => {
      state.adminPendingCount = stats?.pending || 0;
      const badge = root.querySelector('#admin-pending-badge');
      if (badge) {
        badge.textContent = state.adminPendingCount > 0 ? String(state.adminPendingCount) : '';
        badge.style.display = state.adminPendingCount > 0 ? 'inline-flex' : 'none';
      }
    },
  });
}

/* ==================== 6-Voice Studio Modal with Independent Per-Voice 7-Step Speed Bar ==================== */

async function openVoiceSettingsModal() {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;
  await sound.refreshVbeeStatus();
  const voices = sound.listVietnameseVoices();
  const activeName = sound.preferredVoiceName || '';
  const activePersona = sound.getPersona();
  const currentRate = sound.getRateForPersona(activePersona.id);
  const vbee = sound.vbeeStatus || { connected: false, can_configure: false };

  const close = () => {
    sound.stopSpeech();
    modalRoot.innerHTML = '';
  };

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="voice-modal-bg">
      <div class="modal-box" style="max-width:720px;" role="dialog" aria-modal="true" aria-label="Cài đặt 6 giọng đọc AI & tốc độ từng giọng">
        <button type="button" class="modal-close" id="voice-modal-close">×</button>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;">
          <div class="teacher-avatar">${renderTeacherSvg(52)}</div>
          <div>
            <h2 style="font-size:1.38rem;">🎙️ 6 Giọng Đọc AI Phòng Thu &amp; Tốc Độ Riêng Từng Giọng</h2>
            <p style="font-size:0.86rem;color:var(--ink-500);">
              ${
                vbee.engine === 'local_neural'
                  ? '✨ <strong style="color:#0E6B3E;">Đang bật 6 giọng AI phòng thu MIỄN PHÍ 100%</strong> — mỗi giọng lưu tốc độ chậm riêng từ 0.55× đến 1.15×!'
                  : 'Chọn 1 trong 6 phong cách giọng đọc & chỉnh tốc độ đọc chậm riêng cho từng giọng.'
              }
            </p>
          </div>
        </div>

        <div class="voice-persona-grid" id="voice-persona-grid">
          ${VOICE_PERSONAS.map((p) => {
            const pRate = sound.getRateForPersona(p.id);
            return `
              <div class="voice-persona-card ${sound.personaId === p.id ? 'selected' : ''}" data-persona="${p.id}" style="--persona-accent:${p.accentColor};">
                <div class="voice-persona-top">
                  <span class="voice-persona-icon">${p.icon}</span>
                  <div style="min-width:0;flex:1;">
                    <div class="voice-persona-cat">${escapeHtml(p.category)}</div>
                    <div class="voice-persona-name">${escapeHtml(p.name)}</div>
                  </div>
                </div>
                <div class="voice-persona-sub">${escapeHtml(p.subtitle)}</div>
                <div class="voice-card-speed-row">
                  <span class="voice-rate-chip" data-rate-badge="${p.id}">🐢 ${pRate.toFixed(2)}×</span>
                  <button type="button" class="btn btn-ghost btn-sm voice-preview-btn" data-preview="${p.id}">▶ Nghe thử</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Dedicated Per-Voice Multi-Step Speed Bar -->
        <div class="per-voice-speed-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <label for="voice-rate" style="font-weight:900;font-size:0.95rem;color:var(--ink-900);margin:0;">
              🐢 Tốc độ riêng cho <span id="speed-persona-name" style="color:var(--sky-600);">${escapeHtml(activePersona.name)}</span>:
              <strong id="voice-rate-val" style="color:#E11D48;">${currentRate.toFixed(2)}×</strong>
              <span id="voice-rate-desc" style="font-size:0.84rem;color:var(--ink-500);">(${escapeHtml(sound.getSpeedLabel(currentRate))})</span>
            </label>
          </div>

          <div class="speed-steps-bar" id="speed-steps-bar">
            ${SPEED_STEPS.map(
              (s) => `
              <button type="button" class="speed-step-btn ${Math.abs(currentRate - s.val) < 0.03 ? 'active' : ''}" data-step-val="${s.val}">
                <strong>${s.short}</strong>
                <span>${s.val <= 0.65 ? 'Rất chậm' : s.val <= 0.75 ? 'Chậm dịu' : s.val <= 0.85 ? 'Vừa dịu' : s.val <= 0.95 ? 'Tự nhiên' : s.val <= 1.05 ? 'Nhanh' : 'Hoạt bát'}</span>
              </button>`
            ).join('')}
          </div>

          <input id="voice-rate" type="range" min="0.55" max="1.15" step="0.05" value="${currentRate.toFixed(2)}" style="width:100%;margin-top:8px;" />
          <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--ink-500);font-weight:700;">
            <span>🐢 Siêu chậm cho bé 2–3t (0.55×)</span>
            <span>✨ Dịu dàng (0.85×)</span>
            <span>⚡ Hoạt bát (1.15×)</span>
          </div>
        </div>

        <!-- Audio Toggles Inside Modal -->
        <div class="modal-audio-switches">
          <button type="button" class="audio-toggle ${sound.bgmEnabled ? 'is-on' : ''}" id="modal-toggle-bgm">
            ${sound.bgmEnabled ? '🎶 Nhạc nền trẻ em: BẬT' : '🔕 Nhạc nền trẻ em: TẮT'}
          </button>
          <button type="button" class="audio-toggle ${sound.sfxEnabled ? 'is-on' : ''}" id="modal-toggle-sfx">
            ${sound.sfxEnabled ? '👏 Tiếng vỗ tay & Hiệu ứng: BẬT' : '🔕 Hiệu ứng: TẮT'}
          </button>
        </div>

        <details style="margin-top:10px;margin-bottom:14px;font-size:0.84rem;">
          <summary style="cursor:pointer;font-weight:800;color:var(--ink-700);">⚙️ Giọng trình duyệt dự phòng (${voices.length} giọng tiếng Việt)</summary>
          <div class="form-group" style="margin-top:8px;margin-bottom:0;">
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
        </details>

        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sun btn-sm" id="btn-test-voice">🔊 Nghe thử tốc độ này</button>
          <button type="button" class="btn btn-success btn-sm" id="btn-save-voice">✅ Lưu &amp; Đóng</button>
        </div>
      </div>
    </div>
  `;

  const rateInput = modalRoot.querySelector('#voice-rate');
  const rateVal = modalRoot.querySelector('#voice-rate-val');
  const rateDesc = modalRoot.querySelector('#voice-rate-desc');
  const personaNameEl = modalRoot.querySelector('#speed-persona-name');
  const voiceSelect = modalRoot.querySelector('#voice-select');

  const syncSpeedUi = (pid) => {
    const p = VOICE_PERSONAS.find((x) => x.id === pid) || sound.getPersona();
    const r = sound.getRateForPersona(p.id);
    if (personaNameEl) personaNameEl.textContent = p.name;
    if (rateInput) rateInput.value = r.toFixed(2);
    if (rateVal) rateVal.textContent = `${r.toFixed(2)}×`;
    if (rateDesc) rateDesc.textContent = `(${sound.getSpeedLabel(r)})`;
    modalRoot.querySelectorAll('.speed-step-btn').forEach((btn) => {
      const v = Number(btn.dataset.stepVal);
      btn.classList.toggle('active', Math.abs(v - r) < 0.03);
    });
    const badge = modalRoot.querySelector(`[data-rate-badge="${p.id}"]`);
    if (badge) badge.textContent = `${r <= 0.75 ? '🐢' : '✨'} ${r.toFixed(2)}×`;
  };

  const selectPersonaCard = (pid) => {
    const p = sound.setPersona(pid);
    modalRoot.querySelectorAll('.voice-persona-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.persona === p.id);
    });
    syncSpeedUi(p.id);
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

  modalRoot.querySelectorAll('.speed-step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlockFromGesture();
      sound.playTap();
      const v = Number(btn.dataset.stepVal);
      sound.setRateForPersona(sound.personaId, v);
      syncSpeedUi(sound.personaId);
      const p = sound.getPersona();
      sound.speakScript(p.sampleLine, { force: true, gentle: false });
    });
  });

  rateInput.addEventListener('input', () => {
    const r = Number(rateInput.value);
    sound.setRateForPersona(sound.personaId, r);
    syncSpeedUi(sound.personaId);
  });

  modalRoot.querySelector('#modal-toggle-bgm')?.addEventListener('click', (e) => {
    sound.unlockFromGesture();
    const on = sound.toggleBgm();
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.textContent = on ? '🎶 Nhạc nền trẻ em: BẬT' : '🔕 Nhạc nền trẻ em: TẮT';
  });

  modalRoot.querySelector('#modal-toggle-sfx')?.addEventListener('click', (e) => {
    sound.unlockFromGesture();
    const on = sound.toggleSfx();
    e.currentTarget.classList.toggle('is-on', on);
    e.currentTarget.textContent = on ? '👏 Tiếng vỗ tay & Hiệu ứng: BẬT' : '🔕 Hiệu ứng: TẮT';
    if (on) sound.playApplause(false);
  });

  if (voiceSelect) {
    voiceSelect.addEventListener('change', () => {
      sound.setPreferredVoice(voiceSelect.value);
    });
  }

  modalRoot.querySelector('#btn-test-voice').addEventListener('click', () => {
    sound.unlockFromGesture();
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    sound.setRateForPersona(sound.personaId, Number(rateInput.value));
    const p = sound.getPersona();
    sound.speakScript(p.sampleLine, { force: true, gentle: false });
  });

  modalRoot.querySelector('#btn-save-voice').addEventListener('click', () => {
    if (voiceSelect) sound.setPreferredVoice(voiceSelect.value);
    const saved = sound.setRateForPersona(sound.personaId, Number(rateInput.value));
    const p = sound.getPersona();
    showToast(`✨ Đã lưu giọng ${p.name} tốc độ ${saved.toFixed(2)}×!`, 'success');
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
  if (state.view === 'admin' && state.user.role === 'admin') {
    renderAdminView(root);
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
      await refreshAdminPendingCount();
      const active = getActiveChild();
      if (active) {
        state.activeChildId = active.id;
        await loadChildDashboard(active.id);
        state.view = 'hub';
      } else if (state.user.role === 'admin') {
        state.view = 'admin';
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
