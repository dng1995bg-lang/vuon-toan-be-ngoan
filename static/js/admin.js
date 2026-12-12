/**
 * Self-Serve Pro Admin Studio — Cô Trang Kids v6 (6 Tabs):
 *  1. 👥 Học Viên, Điểm & Ảnh Riêng (Trial, Access Quotas, Per-Account Bg/Avatar, Child Photo & ±Points)
 *  2. 💳 Đơn Hàng, Giá Gói & Dùng Thử (Live Editable Prices 99k/399k/999k, Trial Days, VietQR Orders)
 *  3. 🏦 Ngân Hàng, Zalo & Tự Động (Live Bank/BIN/Account/Zalo Editor + Live QR + Instant24h + Webhook)
 *  4. 🎨 Trang Bìa, Màu Sắc & Giao Diện (5 Theme Presets, Cover Copy, 2 Cô Trang Cover Photos, Site Bg)
 *  5. 🏅 Phiếu Bé Ngoan & Điểm Thưởng (Live Certificate Config + Preview + Cert Frame Upload + Points Rules)
 *  6. 📅 Sự Kiện, Thông Báo & Ảnh 13 Thế Giới (Events CRUD + Image Upload + RSVP Stats + 13 World Cards)
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { TOPICS, escapeHtml, formatDateVN } from './curriculum.js';
import { EVENT_CATEGORIES, renderChildAvatarHtml } from './events.js';
import { THEME_PRESETS, compressImageFile, siteConfig, siteMedia } from './media.js';
import { renderCertificateSvg, renderIconSvg } from './svg-art.js';

const BANK_PRESETS = [
  { bin: '970418', short: 'BIDV', name: 'BIDV' },
  { bin: '970436', short: 'VCB', name: 'Vietcombank' },
  { bin: '970422', short: 'MB', name: 'MB Bank' },
  { bin: '970407', short: 'TCB', name: 'Techcombank' },
  { bin: '970415', short: 'CTG', name: 'VietinBank' },
  { bin: '970416', short: 'ACB', name: 'ACB' },
  { bin: '970432', short: 'VPB', name: 'VPBank' },
  { bin: '970405', short: 'AGR', name: 'Agribank' },
  { bin: '970423', short: 'TPB', name: 'TPBank' },
];

function getDaysRemaining(isoStr) {
  if (!isoStr) return null;
  const ms = new Date(isoStr).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

function renderStatusBadge(u) {
  if (u.role === 'admin') return '<span class="pill pill-plum">👑 Quản trị viên</span>';
  if (u.access_state === 'pending' || u.approval_status === 'pending') {
    return '<span class="pill" style="background:#FFF3CD;color:#9A5B00;border:1.5px solid #F7C948;">⏳ Chờ duyệt</span>';
  }
  if (u.access_state === 'suspended' || u.approval_status === 'suspended' || u.approval_status === 'rejected') {
    return '<span class="pill" style="background:#FFE4E6;color:#BE123C;border:1.5px solid #FDA4AF;">🔒 Tạm khóa</span>';
  }
  if (u.access_state === 'trial_expired') {
    return '<span class="pill" style="background:#FFEDD5;color:#C2410C;border:1.5px solid #FDBA74;">⌛ Hết dùng thử</span>';
  }
  if (u.is_expired || u.access_state === 'access_expired') {
    return '<span class="pill" style="background:#FFEDD5;color:#C2410C;border:1.5px solid #FDBA74;">⌛ Hết hạn</span>';
  }
  if (u.is_trial) {
    return '<span class="pill" style="background:#FEF3C7;color:#92400E;border:1.5px solid #F59E0B;">🎁 Dùng thử</span>';
  }
  return '<span class="pill pill-mint">✅ Đang học</span>';
}

function renderOrderBadge(st) {
  if (st === 'reported') return '<span class="pill" style="background:#FFF3CD;color:#9A5B00;border:1.5px solid #F7C948;">🔔 Khách báo đã CK</span>';
  if (st === 'paid') return '<span class="pill pill-mint">✅ Đã thanh toán</span>';
  if (st === 'rejected') return '<span class="pill" style="background:#FFE4E6;color:#BE123C;">❌ Đã từ chối</span>';
  return '<span class="pill pill-sky">⏳ Chờ chuyển khoản</span>';
}

function renderExpiryInfo(u) {
  if (u.role === 'admin') return 'Không giới hạn';
  if (u.approval_status === 'pending') return 'Chưa kích hoạt';
  if (u.approval_status === 'suspended' || u.approval_status === 'rejected') return 'Đã thu hồi phiên';
  if (!u.access_expires_at) return '<strong style="color:#047857;">∞ Vĩnh viễn</strong>';
  const days = getDaysRemaining(u.access_expires_at);
  const dateTxt = formatDateVN(u.access_expires_at);
  if (days <= 0) return `<strong style="color:#C2410C;">Hết hạn ngày ${dateTxt}</strong>`;
  return `<strong style="color:#0369A1;">Đến ${dateTxt}</strong> <span style="font-size:0.78rem;color:var(--ink-500);">(còn ${days} ngày${u.is_trial ? ' dùng thử' : ''})</span>`;
}

export async function renderAdminPortal(container, callbacks) {
  let activeTab = 'users'; // users | pricing | bank | design | cert | events
  let filter = 'all';
  let query = '';
  let editingEventId = null;
  let userData = { stats: { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0 }, users: [] };
  let payData = { stats: { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 }, orders: [], payment_mode: 'strict', webhook_configured: false };
  let fullConfig = siteConfig.data;
  let eventsList = [];

  const loadAll = async () => {
    container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:38px;">⏳ Đang mở Studio Quản Trị Chuyên Sâu Cô Trang Kids v6...</div></div>`;
    try {
      const [uRes, pRes, cfgRes, evRes] = await Promise.all([
        api.adminListUsers(),
        api.adminListPayments(),
        api.adminGetSiteConfig(),
        api.adminListEvents(),
        siteMedia.load(),
      ]);
      userData = uRes;
      payData = pRes;
      fullConfig = cfgRes.config || fullConfig;
      if (cfgRes.public_config) siteConfig.setConfig(cfgRes.public_config);
      eventsList = evRes.events || [];
      if (callbacks.onStatsUpdated) {
        callbacks.onStatsUpdated({
          ...userData.stats,
          pending: (userData.stats?.pending || 0) + (payData.stats?.reported || 0),
        });
      }
      if (callbacks.onSiteUpdated) callbacks.onSiteUpdated();
      paint();
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="panel-card"><div class="form-error">⚠️ ${escapeHtml(err.message)}</div></div></div>`;
    }
  };

  const saveConfigPatch = async (patch, successMsg) => {
    try {
      const res = await api.adminSaveSiteConfig(patch);
      fullConfig = res.config || fullConfig;
      if (res.public_config) siteConfig.setConfig(res.public_config);
      siteMedia.applyGlobalBackground();
      if (callbacks.onSiteUpdated) callbacks.onSiteUpdated();
      sound.playCorrect();
      callbacks.showToast(successMsg || '✨ Đã lưu cài đặt thành công!', 'success');
      paint();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const uploadAdminSlot = async (slot, file, maxSide = 1400, onDone = null) => {
    try {
      callbacks.showToast('⏳ Đang nén và tải ảnh lên máy chủ...', 'info');
      const blob = await compressImageFile(file, maxSide);
      const res = await api.adminUploadMedia(slot, blob);
      if (res?.media) siteMedia.setMap(res.media);
      sound.playCorrect();
      callbacks.showToast('✨ Đã cập nhật ảnh thành công!', 'success');
      if (onDone) await onDone(res);
      else await loadAll();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const deleteAdminSlot = async (slot, onDone = null) => {
    try {
      const res = await api.adminDeleteMedia(slot);
      if (res?.media) siteMedia.setMap(res.media);
      callbacks.showToast('↩️ Đã khôi phục ảnh mặc định!', 'info');
      if (onDone) await onDone(res);
      else await loadAll();
    } catch (err) {
      callbacks.showToast(err.message, 'error');
    }
  };

  const paint = () => {
    const uStats = userData.stats || { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0 };
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };

    container.innerHTML = `
      <div class="container anim-pop">
        <div class="section-head">
          <div>
            <span class="pill pill-plum" style="margin-bottom:8px;">🛡️ Studio Quản Trị Chuyên Sâu • Tự Sửa Mọi Thứ Trên Web</span>
            <h1>Trung Tâm Quản Trị ${escapeHtml(siteConfig.brand.site_title || 'Cô Trang Kids')}</h1>
            <p style="color:var(--ink-500);margin-top:4px;">
              Sửa giá gói, bật/tắt dùng thử 3 ngày, đổi ảnh bìa Cô Trang, up ảnh nền riêng cho từng tài khoản, cộng điểm bé, sửa Phiếu Bé Ngoan và đăng Sự Kiện gửi thông báo phụ huynh ngay tại đây!
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="admin-refresh-btn">🔄 Làm mới</button>
            <button type="button" class="btn btn-ghost btn-sm" id="admin-back-hub-btn">🎮 Về góc học</button>
          </div>
        </div>

        <!-- 6 Pro Self-Serve Admin Studio Tabs -->
        <div class="admin-main-tabs">
          <button type="button" class="btn btn-sm ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}" data-atab="users">
            👥 Học Viên &amp; Điểm (${uStats.total}) ${uStats.pending > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${uStats.pending}</span>` : ''}
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'pricing' ? 'btn-coral' : 'btn-ghost'}" data-atab="pricing">
            💳 Đơn &amp; Bảng Giá ${pStats.reported > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${pStats.reported}</span>` : ''}
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'bank' ? 'btn-success' : 'btn-ghost'}" data-atab="bank">
            🏦 Ngân Hàng &amp; Zalo
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'design' ? 'btn-sun' : 'btn-ghost'}" data-atab="design">
            🎨 Giao Diện &amp; Trang Bìa
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'cert' ? 'btn-primary' : 'btn-ghost'}" data-atab="cert">
            🏅 Phiếu Bé Ngoan &amp; Điểm
          </button>
          <button type="button" class="btn btn-sm ${activeTab === 'events' ? 'btn-coral' : 'btn-ghost'}" data-atab="events">
            📅 Sự Kiện (${eventsList.length}) &amp; Ảnh Thẻ
          </button>
        </div>

        <div id="admin-tab-body"></div>
      </div>
    `;

    container.querySelector('#admin-refresh-btn')?.addEventListener('click', () => {
      sound.playTap();
      loadAll();
    });
    container.querySelector('#admin-back-hub-btn')?.addEventListener('click', () => {
      sound.playTap();
      callbacks.navigate('hub');
    });
    container.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        activeTab = btn.dataset.atab;
        paint();
      });
    });

    const body = container.querySelector('#admin-tab-body');
    if (activeTab === 'users') paintUsersTab(body);
    else if (activeTab === 'pricing') paintPricingAndOrdersTab(body);
    else if (activeTab === 'bank') paintBankTab(body);
    else if (activeTab === 'design') paintDesignAndCoverTab(body);
    else if (activeTab === 'cert') paintCertAndPointsTab(body);
    else paintEventsAndWorldsTab(body);
  };

  /* -------------------- TAB 1: USERS, TRIALS, PER-ACCOUNT MEDIA & CHILD POINTS -------------------- */
  const paintUsersTab = (body) => {
    const stats = userData.stats || { total: 0, pending: 0, trial: 0, active: 0, expired: 0, suspended: 0 };
    const allUsers = userData.users || [];
    const q = query.trim().toLowerCase();
    const filtered = allUsers.filter((u) => {
      if (filter === 'pending' && u.access_state !== 'pending') return false;
      if (filter === 'trial' && (!u.is_trial || u.is_expired)) return false;
      if (filter === 'active' && (u.access_state !== 'ok' || u.role === 'admin')) return false;
      if (filter === 'expired' && !u.is_expired) return false;
      if (filter === 'suspended' && u.access_state !== 'suspended') return false;
      if (q && !`${u.full_name} ${u.email} ${u.phone || ''} ${u.children_summary || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const defaultDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const trialDaysCfg = fullConfig?.trial?.days ?? 3;

    body.innerHTML = `
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#F59E0B;background:#FFFBEB;">
          <div class="kpi-label">🎁 Đang Dùng Thử</div>
          <div class="kpi-value" style="color:#B45309;">${stats.trial || 0}</div>
        </div>
        <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
          <div class="kpi-label">✅ Đang Hoạt Động</div>
          <div class="kpi-value" style="color:#047857;">${stats.active}</div>
        </div>
        <div class="kpi-card" style="border-color:#FDBA74;">
          <div class="kpi-label">⌛ Hết Hạn / Hết Thử</div>
          <div class="kpi-value" style="color:#C2410C;">${stats.expired}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">👥 Tổng Học Viên</div>
          <div class="kpi-value" style="color:#1D4ED8;">${stats.total}</div>
        </div>
      </div>

      <div class="panel-card">
        <div class="admin-toolbar">
          <div class="admin-filter-tabs">
            <button type="button" class="stage-filter-pill ${filter === 'all' ? 'active' : ''}" data-af="all">Tất cả (${allUsers.length})</button>
            <button type="button" class="stage-filter-pill ${filter === 'trial' ? 'active' : ''}" data-af="trial">🎁 Dùng thử (${stats.trial || 0})</button>
            <button type="button" class="stage-filter-pill ${filter === 'pending' ? 'active' : ''}" data-af="pending">⏳ Chờ duyệt (${stats.pending})</button>
            <button type="button" class="stage-filter-pill ${filter === 'active' ? 'active' : ''}" data-af="active">✅ Đang học (${stats.active})</button>
            <button type="button" class="stage-filter-pill ${filter === 'expired' ? 'active' : ''}" data-af="expired">⌛ Hết hạn (${stats.expired})</button>
            <button type="button" class="stage-filter-pill ${filter === 'suspended' ? 'active' : ''}" data-af="suspended">🔒 Khóa (${stats.suspended})</button>
          </div>
          <input type="search" id="admin-search-input" class="form-control admin-search-input" placeholder="🔍 Tìm tên phụ huynh, tên bé, email, SĐT..." value="${escapeHtml(query)}" />
        </div>

        ${
          filtered.length === 0
            ? `<div style="text-align:center;padding:30px;color:var(--ink-500);font-weight:700;">Không có tài khoản nào trong mục này.</div>`
            : `<div class="admin-user-list">
                ${filtered
                  .map(
                    (u) => `
                  <article class="admin-user-card ${u.access_state === 'pending' ? 'is-pending' : ''}">
                    <div class="admin-user-head" style="align-items:flex-start;gap:12px;">
                      <div style="display:flex;gap:12px;align-items:flex-start;flex:1;">
                        <div style="width:52px;height:52px;border-radius:50%;overflow:hidden;border:2.5px solid var(--sky-500);background:#F0F9FF;display:grid;place-items:center;flex-shrink:0;font-size:1.3rem;">
                          ${u.user_avatar_url ? `<img src="${escapeHtml(u.user_avatar_url)}" class="avatar-photo-img" alt="Avatar" />` : u.role === 'admin' ? '👑' : '👤'}
                        </div>
                        <div style="flex:1;">
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:1.08rem;color:var(--ink-900);">${escapeHtml(u.full_name)}</strong>
                            ${renderStatusBadge(u)}
                            <span class="pill pill-sky" style="font-size:0.74rem;padding:3px 9px;">${u.role === 'admin' ? 'Quản trị' : u.role === 'teacher' ? '👩‍🏫 Giáo viên' : '👨‍👩‍👧 Phụ huynh'} • ${u.children_count || 0} bé</span>
                            ${u.user_bg_url ? '<span class="pill pill-mint" style="font-size:0.72rem;padding:3px 8px;">🌄 Có ảnh nền riêng</span>' : ''}
                          </div>
                          <div class="admin-user-meta">
                            <span>📧 ${escapeHtml(u.email)}</span>
                            ${u.phone ? `<span>📞 ${escapeHtml(u.phone)}</span>` : ''}
                            <span>📅 Đăng ký: ${formatDateVN(u.created_at)}</span>
                          </div>
                          <div class="admin-user-expiry">⏱️ Hạn mức học: ${renderExpiryInfo(u)}</div>
                        </div>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.76rem;padding:5px 9px;" title="Up ảnh nền riêng cho tài khoản này">
                          🌄 Nền riêng
                          <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="user_bg:${u.id}" style="display:none;" />
                        </label>
                        ${u.user_bg_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="user_bg:${u.id}" style="font-size:0.74rem;padding:5px 7px;" title="Xóa ảnh nền riêng">✖ Nền</button>` : ''}
                        <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.76rem;padding:5px 9px;" title="Up ảnh đại diện tài khoản">
                          👤 Ảnh ĐD
                          <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="user_avatar:${u.id}" style="display:none;" />
                        </label>
                        ${u.user_avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="user_avatar:${u.id}" style="font-size:0.74rem;padding:5px 7px;" title="Xóa ảnh đại diện">✖ ĐD</button>` : ''}
                      </div>
                    </div>

                    ${
                      u.role !== 'admin'
                        ? `<div class="admin-action-bar">
                            <select class="form-control admin-plan-select" data-plan-for="${u.id}">
                              <option value="1m">1 tháng (30 ngày)</option>
                              <option value="1y">1 năm (365 ngày)</option>
                              <option value="unlimited">∞ Vĩnh viễn</option>
                              <option value="3d">3 ngày dùng thử</option>
                              <option value="7d">7 ngày</option>
                              <option value="3m">3 tháng (90 ngày)</option>
                              <option value="6m">6 tháng (180 ngày)</option>
                              <option value="custom_days">🔢 Nhập số ngày...</option>
                              <option value="custom_date">📅 Chọn ngày hết hạn...</option>
                            </select>
                            <input type="number" min="1" max="3650" value="45" class="form-control admin-custom-input" data-days-for="${u.id}" placeholder="Số ngày" style="display:none;" />
                            <input type="date" value="${defaultDate}" class="form-control admin-custom-input" data-date-for="${u.id}" style="display:none;" />

                            <div class="admin-btn-group">
                              <button type="button" class="btn btn-success btn-sm" data-admin-act="approve" data-uid="${u.id}">
                                ${u.access_state === 'ok' && !u.is_trial ? '⏱️ Cấp lại hạn' : '✅ Duyệt trả phí'}
                              </button>
                              ${u.access_state === 'ok' && !u.is_trial ? `<button type="button" class="btn btn-sun btn-sm" data-admin-act="extend" data-uid="${u.id}">➕ Cộng hạn</button>` : ''}
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-act="grant_trial" data-uid="${u.id}" title="Tặng ${trialDaysCfg} ngày dùng thử">🎁 Thử ${trialDaysCfg}ng</button>
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-act="revoke" data-uid="${u.id}" title="Cho hết hạn ngay để hiện bảng đóng phí">⛔ Hết hạn</button>
                              ${u.approval_status !== 'suspended' ? `<button type="button" class="btn btn-ghost btn-sm" data-admin-act="suspend" data-uid="${u.id}">🔒 Khóa</button>` : ''}
                              <button type="button" class="btn btn-ghost btn-sm" data-admin-del="${u.id}" title="Xóa tài khoản">🗑️</button>
                            </div>
                          </div>`
                        : ''
                    }

                    <!-- Children Points & Photo Avatars -->
                    ${
                      (u.children || []).length > 0
                        ? `<div style="margin-top:8px;">
                            ${(u.children || [])
                              .map(
                                (c) => `
                              <div class="admin-child-points-row">
                                <div style="display:flex;align-items:center;gap:10px;">
                                  <div style="width:40px;height:40px;border-radius:50%;overflow:hidden;border:2px solid #F59E0B;background:#FFF;display:grid;place-items:center;flex-shrink:0;">
                                    ${renderChildAvatarHtml(c, 36)}
                                  </div>
                                  <div>
                                    <strong style="font-size:0.92rem;">${escapeHtml(c.name)}</strong>
                                    <span style="font-size:0.78rem;color:var(--ink-500);font-weight:700;"> (${c.age} tuổi)</span>
                                    <div style="font-size:0.8rem;font-weight:800;color:#B45309;">
                                      ${c.rank?.icon || '🌱'} ${escapeHtml(c.rank?.label || 'Mầm Non')} • <strong>${c.bonus_points || 0} điểm</strong> • ⭐ ${c.stars || 0} sao
                                    </div>
                                  </div>
                                  <label class="btn btn-ghost btn-sm" style="cursor:pointer;font-size:0.74rem;padding:4px 8px;" title="Up ảnh đại diện thật cho bé">
                                    📸 Ảnh bé
                                    <input type="file" accept="image/png,image/jpeg,image/webp" data-acct-upload="child_avatar:${c.id}" style="display:none;" />
                                  </label>
                                  ${c.avatar_url ? `<button type="button" class="btn btn-ghost btn-sm" data-acct-del="child_avatar:${c.id}" style="font-size:0.72rem;padding:4px 6px;">↩️</button>` : ''}
                                </div>
                                <div class="points-quick-chips">
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="10">+10đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="20">+20đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="50">+50đ</button>
                                  <button type="button" class="pts-chip-btn" data-quick-pts="${c.id}" data-delta="100">+100đ</button>
                                  <button type="button" class="btn btn-ghost btn-sm" data-custom-pts="${c.id}" data-cname="${escapeHtml(c.name)}" style="font-size:0.76rem;padding:4px 9px;">✏️ Cộng/Trừ tùy chọn</button>
                                </div>
                              </div>`
                              )
                              .join('')}
                           </div>`
                        : ''
                    }
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelectorAll('[data-af]').forEach((btn) =>
      btn.addEventListener('click', () => {
        filter = btn.dataset.af;
        paintUsersTab(body);
      })
    );

    const searchEl = body.querySelector('#admin-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        query = searchEl.value;
        paintUsersTab(body);
        const next = body.querySelector('#admin-search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(query.length, query.length);
        }
      });
    }

    body.querySelectorAll('[data-plan-for]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const uid = sel.dataset.planFor;
        const dIn = body.querySelector(`[data-days-for="${uid}"]`);
        const dtIn = body.querySelector(`[data-date-for="${uid}"]`);
        if (dIn) dIn.style.display = sel.value === 'custom_days' ? '' : 'none';
        if (dtIn) dtIn.style.display = sel.value === 'custom_date' ? '' : 'none';
      });
    });

    body.querySelectorAll('[data-admin-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.uid);
        const action = btn.dataset.adminAct;
        const sel = body.querySelector(`[data-plan-for="${uid}"]`);
        const plan = sel ? sel.value : '1m';
        const payload = { action };
        if (action === 'approve' || action === 'extend') {
          payload.plan = plan;
          if (plan === 'custom_days') payload.custom_days = Number(body.querySelector(`[data-days-for="${uid}"]`)?.value || 30);
          if (plan === 'custom_date') payload.custom_date = body.querySelector(`[data-date-for="${uid}"]`)?.value || '';
        }
        btn.disabled = true;
        try {
          const res = await api.adminUpdateAccess(uid, payload);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast('✅ Đã cập nhật quyền truy cập tài khoản!', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-admin-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.adminDel);
        if (!window.confirm('Xóa vĩnh viễn tài khoản này cùng hồ sơ bé và ảnh riêng?')) return;
        try {
          const res = await api.adminDeleteUser(uid);
          userData = { stats: res.stats, users: res.users };
          callbacks.showToast('🗑️ Đã xóa tài khoản.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('[data-acct-upload]').forEach((input) => {
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        const slot = input.dataset.acctUpload;
        const maxSide = slot.startsWith('user_bg:') ? 1400 : 600;
        await uploadAdminSlot(slot, file, maxSide);
      });
    });

    body.querySelectorAll('[data-acct-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.acctDel));
    });

    body.querySelectorAll('[data-quick-pts]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.quickPts);
        const delta = Number(btn.dataset.delta);
        btn.disabled = true;
        try {
          const res = await api.adminAdjustPoints(cid, delta, `Cô Trang thưởng +${delta} điểm chăm ngoan!`);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast(`🏆 Đã cộng +${delta} điểm cho ${res.result.child_name}!`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-custom-pts]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.customPts);
        const cname = btn.dataset.cname || 'bé';
        const rawDelta = window.prompt(`Nhập số điểm muốn cộng (+) hoặc trừ (-) cho ${cname} (VD: 30 hoặc -10):`, '30');
        if (rawDelta === null) return;
        const delta = Number(rawDelta.trim());
        if (!Number.isInteger(delta) || delta === 0) {
          callbacks.showToast('Số điểm phải là số nguyên khác 0.', 'error');
          return;
        }
        const reason = window.prompt(`Nhập lời khen / lý do cho ${cname}:`, delta > 0 ? 'Bé ngoan, hoàn thành xuất sắc bài học trên lớp!' : 'Điều chỉnh điểm thưởng');
        if (reason === null) return;
        try {
          const res = await api.adminAdjustPoints(cid, delta, reason);
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast(`✨ Đã cập nhật ${delta > 0 ? '+' : ''}${delta} điểm cho ${cname}!`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 2: LIVE EDITABLE PRICING, 3-DAY TRIAL & PAYMENT ORDERS -------------------- */
  const paintPricingAndOrdersTab = (body) => {
    const plans = fullConfig.plans || siteConfig.data.all_plans || {};
    const trial = fullConfig.trial || { enabled: true, days: 3, banner_text: '' };
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };
    const orders = payData.orders || [];

    body.innerHTML = `
      <!-- Live Editable Pricing & Trial Panel -->
      <form id="admin-pricing-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-coral">💰 Chỉnh Sửa Giá Trực Tiếp &amp; Dùng Thử 3 Ngày</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Sửa Giá 99k / 399k / 999k &amp; Quy Định Dùng Thử Ngay Trên Web</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Bảng Giá &amp; Dùng Thử</button>
        </div>

        <!-- 3-Day Free Trial Box -->
        <div style="padding:14px 16px;border-radius:18px;background:#FFFBEB;border:2px solid #F59E0B;margin-bottom:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:900;color:#78350F;cursor:pointer;">
              <input type="checkbox" id="cfg-trial-enabled" ${trial.enabled ? 'checked' : ''} style="width:20px;height:20px;" />
              🎁 Bật Dùng Thử Miễn Phí (hết hạn tự động khóa toàn bộ tính năng &amp; mở bảng thu phí)
            </label>
            <div style="display:flex;align-items:center;gap:8px;">
              <label for="cfg-trial-days" style="font-weight:800;font-size:0.86rem;color:#78350F;">Số ngày dùng thử:</label>
              <input id="cfg-trial-days" type="number" min="0" max="60" value="${Number(trial.days ?? 3)}" class="form-control" style="width:90px;padding:7px 10px;" />
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label for="cfg-trial-banner" style="font-size:0.82rem;">Lời nhắc trên thanh đếm ngược dùng thử (dùng <code>{days}</code> để tự điền số ngày)</label>
            <input id="cfg-trial-banner" type="text" maxlength="200" value="${escapeHtml(trial.banner_text || '')}" class="form-control" />
          </div>
        </div>

        <!-- 3 Editable Plan Cards -->
        <div class="admin-plan-editor-grid">
          ${['monthly', 'yearly', 'lifetime']
            .map((pid) => {
              const p = plans[pid] || {};
              return `
                <div style="border:2px solid ${p.popular ? '#EC4899' : 'var(--border-soft)'};border-radius:20px;padding:14px;background:${p.popular ? '#FFF5F8' : '#FAFBFD'};">
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                    <strong style="color:var(--ink-900);">${pid === 'monthly' ? '🗓️ Gói Tháng' : pid === 'yearly' ? '🔥 Gói Năm' : '👑 Gói Vĩnh Viễn'}</strong>
                    <label style="display:flex;align-items:center;gap:5px;font-size:0.8rem;font-weight:800;">
                      <input type="checkbox" data-pfield="${pid}:enabled" ${p.enabled !== false ? 'checked' : ''} /> Hiển thị
                    </label>
                  </div>
                  <div class="form-group">
                    <label>Tên hiển thị</label>
                    <input type="text" class="form-control" data-pfield="${pid}:name" value="${escapeHtml(p.name || '')}" maxlength="60" required />
                  </div>
                  <div class="form-group">
                    <label>Giá bán (VNĐ)</label>
                    <input type="number" min="1000" max="100000000" step="1000" class="form-control" data-pfield="${pid}:amount" value="${Number(p.amount || 99000)}" required />
                  </div>
                  <div class="form-group">
                    <label>Giá gốc gạch ngang (bỏ trống nếu không giảm)</label>
                    <input type="number" min="0" max="200000000" step="1000" class="form-control" data-pfield="${pid}:original_amount" value="${p.original_amount ? Number(p.original_amount) : ''}" placeholder="VD: 199000" />
                  </div>
                  ${
                    pid !== 'lifetime'
                      ? `<div class="form-group">
                          <label>Thời hạn (số ngày)</label>
                          <input type="number" min="1" max="3650" class="form-control" data-pfield="${pid}:days" value="${Number(p.days || (pid === 'yearly' ? 365 : 30))}" required />
                        </div>`
                      : `<div class="form-group"><label>Thời hạn</label><input type="text" class="form-control" value="∞ Vĩnh viễn (trọn đời)" disabled /></div>`
                  }
                  <div class="form-group">
                    <label>Nhãn nổi bật</label>
                    <input type="text" class="form-control" data-pfield="${pid}:badge" value="${escapeHtml(p.badge || '')}" maxlength="40" />
                  </div>
                  <div class="form-group" style="margin-bottom:0;">
                    <label>Mô tả ngắn</label>
                    <input type="text" class="form-control" data-pfield="${pid}:subtitle" value="${escapeHtml(p.subtitle || '')}" maxlength="160" />
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </form>

      <!-- Payment Orders KPI & List -->
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#F7C948;background:#FFFDF4;">
          <div class="kpi-label">🔔 Khách Báo Đã CK</div>
          <div class="kpi-value" style="color:#B45309;">${pStats.reported}</div>
        </div>
        <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
          <div class="kpi-label">✅ Đơn Đã Thu Tiền</div>
          <div class="kpi-value" style="color:#047857;">${pStats.paid}</div>
        </div>
        <div class="kpi-card" style="border-color:#FDA4AF;background:#FFF1F2;">
          <div class="kpi-label">💰 Tổng Doanh Thu</div>
          <div class="kpi-value" style="color:#BE123C;font-size:1.4rem;">${(pStats.revenue || 0).toLocaleString('vi-VN')}đ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📄 Tổng Đơn VietQR</div>
          <div class="kpi-value" style="color:#1D4ED8;">${pStats.total}</div>
        </div>
      </div>

      <div class="panel-card">
        <h3 style="margin-bottom:12px;">📋 Danh Sách Đơn Thanh Toán VietQR</h3>
        ${
          orders.length === 0
            ? `<div style="text-align:center;padding:28px;color:var(--ink-500);font-weight:700;">Chưa có đơn thanh toán nào.</div>`
            : `<div class="admin-user-list">
                ${orders
                  .map(
                    (o) => `
                  <article class="admin-user-card ${o.status === 'reported' ? 'is-pending' : ''}">
                    <div class="admin-user-head">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <strong style="font-size:1.06rem;color:#7C3AED;">${escapeHtml(o.code)}</strong>
                          ${renderOrderBadge(o.status)}
                          <span class="pill pill-coral">${escapeHtml(o.plan_name)} • ${escapeHtml(o.price_label)}</span>
                        </div>
                        <div class="admin-user-meta">
                          <span>👤 ${escapeHtml(o.user_name)} (${escapeHtml(o.user_email)})</span>
                          ${o.user_phone ? `<span>📞 ${escapeHtml(o.user_phone)}</span>` : ''}
                          <span>📅 Tạo: ${formatDateVN(o.created_at)}</span>
                        </div>
                      </div>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${
                          o.status !== 'paid'
                            ? `<button type="button" class="btn btn-success btn-sm" data-pay-act="approve" data-oid="${o.id}">✅ Xác Nhận Đã Thu ${escapeHtml(o.price_label)} &amp; Mở Khóa</button>
                               <button type="button" class="btn btn-ghost btn-sm" data-pay-act="reject" data-oid="${o.id}">❌ Từ chối</button>`
                            : `<span style="color:#047857;font-weight:900;font-size:0.86rem;">✓ Đã kích hoạt ${formatDateVN(o.paid_at)}</span>`
                        }
                      </div>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelector('#admin-pricing-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextPlans = {};
      for (const pid of ['monthly', 'yearly', 'lifetime']) {
        const getVal = (f) => body.querySelector(`[data-pfield="${pid}:${f}"]`);
        const origRaw = getVal('original_amount')?.value?.trim();
        nextPlans[pid] = {
          enabled: Boolean(getVal('enabled')?.checked),
          name: getVal('name')?.value?.trim() || pid,
          amount: Number(getVal('amount')?.value || 99000),
          original_amount: origRaw ? Number(origRaw) : null,
          badge: getVal('badge')?.value?.trim() || '',
          subtitle: getVal('subtitle')?.value?.trim() || '',
        };
        if (pid !== 'lifetime') {
          nextPlans[pid].days = Number(getVal('days')?.value || 30);
        }
      }
      await saveConfigPatch(
        {
          plans: nextPlans,
          trial: {
            enabled: Boolean(body.querySelector('#cfg-trial-enabled')?.checked),
            days: Number(body.querySelector('#cfg-trial-days')?.value || 0),
            banner_text: body.querySelector('#cfg-trial-banner')?.value?.trim() || '',
          },
        },
        '💰 Đã cập nhật bảng giá & chế độ dùng thử trên toàn trang web!'
      );
    });

    body.querySelectorAll('[data-pay-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = Number(btn.dataset.oid);
        const action = btn.dataset.payAct;
        btn.disabled = true;
        try {
          const res = await api.adminResolvePayment(oid, { action });
          payData = { stats: res.stats, orders: res.orders, payment_mode: res.payment_mode, webhook_configured: res.webhook_configured };
          userData = await api.adminListUsers();
          sound.playCorrect();
          callbacks.showToast(action === 'approve' ? '✅ Đã xác nhận thanh toán & mở khóa tài khoản!' : 'Đã từ chối đơn thanh toán.', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  };

  /* -------------------- TAB 3: BANK, VIETQR, ZALO & AUTO MODE -------------------- */
  const paintBankTab = (body) => {
    const bank = fullConfig.bank || siteConfig.bank;
    const sampleQr = `https://img.vietqr.io/image/${encodeURIComponent(bank.bank_bin)}-${encodeURIComponent(bank.account_no)}-compact2.png?amount=${encodeURIComponent(fullConfig.plans?.monthly?.amount || 99000)}&addInfo=CTKDEMO1&accountName=${encodeURIComponent(bank.account_name)}`;
    const customQr = siteMedia.get('payment_qr');

    body.innerHTML = `
      <form id="admin-bank-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-mint">🏦 Cấu Hình VietQR Ngân Hàng &amp; Zalo</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Thông Tin Nhận Tiền &amp; Liên Hệ Hỗ Trợ</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Ngân Hàng &amp; Zalo</button>
        </div>

        <div class="pay-checkout-grid">
          <div class="admin-config-grid" style="grid-template-columns:1fr;">
            <div class="form-group">
              <label for="cfg-bank-preset">Chọn nhanh ngân hàng phổ biến (tự điền mã BIN VietQR)</label>
              <select id="cfg-bank-preset" class="form-control">
                <option value="">-- Giữ nguyên hiện tại (${escapeHtml(bank.bank_short)} · ${escapeHtml(bank.bank_bin)}) --</option>
                ${BANK_PRESETS.map((b) => `<option value="${b.bin}|${b.short}|${b.name}">${b.name} (${b.short} • BIN ${b.bin})</option>`).join('')}
              </select>
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-bank-bin">Mã BIN VietQR (6 số)</label>
                <input id="cfg-bank-bin" type="text" class="form-control" value="${escapeHtml(bank.bank_bin || '970418')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-bank-short">Tên viết tắt</label>
                <input id="cfg-bank-short" type="text" class="form-control" value="${escapeHtml(bank.bank_short || 'BIDV')}" required />
              </div>
            </div>
            <div class="form-group">
              <label for="cfg-bank-name">Tên ngân hàng &amp; chi nhánh hiển thị</label>
              <input id="cfg-bank-name" type="text" class="form-control" value="${escapeHtml(bank.bank_name || '')}" required />
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-account-no">Số tài khoản</label>
                <input id="cfg-account-no" type="text" class="form-control" value="${escapeHtml(bank.account_no || '')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-account-name">Chủ tài khoản (IN HOA không dấu)</label>
                <input id="cfg-account-name" type="text" class="form-control" value="${escapeHtml(bank.account_name || '')}" required />
              </div>
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-zalo-phone">Số Zalo nhận thông báo CK</label>
                <input id="cfg-zalo-phone" type="text" class="form-control" value="${escapeHtml(bank.zalo_phone || '0355346135')}" required />
              </div>
              <div class="form-group">
                <label for="cfg-hotline">Hotline hỗ trợ phụ huynh</label>
                <input id="cfg-hotline" type="text" class="form-control" value="${escapeHtml(bank.support_hotline || '')}" />
              </div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label for="cfg-facebook">Link trang Facebook / Nhóm Zalo lớp học (tùy chọn)</label>
              <input id="cfg-facebook" type="url" class="form-control" value="${escapeHtml(bank.support_facebook || '')}" placeholder="https://facebook.com/..." />
            </div>
          </div>

          <div class="pay-qr-col">
            <strong style="font-size:0.9rem;color:var(--ink-700);margin-bottom:6px;display:block;">👁️ Xem trước mã VietQR tự động</strong>
            <div class="pay-qr-frame">
              <img src="${escapeHtml(sampleQr)}" alt="Xem trước VietQR" />
            </div>
            <div style="margin-top:12px;width:100%;border-top:1.5px dashed var(--border-soft);padding-top:10px;">
              <strong style="font-size:0.86rem;">📱 Hoặc up ảnh QR dự phòng từ máy tính:</strong>
              <div style="display:flex;gap:8px;margin-top:8px;justify-content:center;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  📤 Up ảnh QR
                  <input type="file" accept="image/png,image/jpeg,image/webp" id="upload-qr-slot" style="display:none;" />
                </label>
                ${customQr ? `<button type="button" class="btn btn-ghost btn-sm" id="del-qr-slot">↩️ Mặc định</button>` : ''}
              </div>
            </div>
          </div>
        </div>
      </form>

      <!-- Approval Mode & SePay/Casso Webhook -->
      <div class="panel-card">
        <h3 style="margin-bottom:8px;">⚙️ Chế Độ Kích Hoạt Tài Khoản Khi Phụ Huynh Chuyển Khoản</h3>
        <div class="payment-mode-grid">
          <button type="button" class="payment-mode-card ${payData.payment_mode === 'strict' ? 'active' : ''}" data-set-pmode="strict">
            <strong>🛡️ Duyệt Qua Quản Trị Viên / Tự Động Webhook</strong>
            <p>Phụ huynh quét VietQR + nhắn Zalo ${escapeHtml(bank.zalo_phone)}. Bạn bấm 1 nút duyệt (hoặc tự động duyệt qua SePay/Casso trong 3 giây).</p>
          </button>
          <button type="button" class="payment-mode-card ${payData.payment_mode === 'instant24h' ? 'active' : ''}" data-set-pmode="instant24h">
            <strong>⚡ Cho Bé Vào Học LUÔN 24h Sau Khi Báo CK</strong>
            <p>Phụ huynh bấm “Tôi đã chuyển khoản” là bé vào học NGAY trong 24h trong lúc bạn đối soát giao dịch ngân hàng.</p>
          </button>
        </div>
        <div style="margin-top:12px;padding:10px 14px;border-radius:14px;background:#F8FAFC;border:1.5px dashed #CBD5E1;font-size:0.82rem;color:var(--ink-700);">
          <strong>🤖 Tự động duyệt 24/7 qua SePay / Casso:</strong> Trỏ Webhook về <code>${escapeHtml(window.location.origin)}/api/payments/webhook</code>
          (Trạng thái: ${payData.webhook_configured ? '<strong style="color:#047857;">✅ Đã cấu hình Secret</strong>' : '<strong style="color:#B45309;">⚙️ Chưa đặt biến PAYMENT_WEBHOOK_SECRET</strong>'}).
        </div>
      </div>
    `;

    body.querySelector('#cfg-bank-preset')?.addEventListener('change', (e) => {
      if (!e.target.value) return;
      const [bin, short, name] = e.target.value.split('|');
      body.querySelector('#cfg-bank-bin').value = bin;
      body.querySelector('#cfg-bank-short').value = short;
      body.querySelector('#cfg-bank-name').value = name;
    });

    body.querySelector('#admin-bank-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          bank: {
            bank_bin: body.querySelector('#cfg-bank-bin').value.trim(),
            bank_short: body.querySelector('#cfg-bank-short').value.trim(),
            bank_name: body.querySelector('#cfg-bank-name').value.trim(),
            account_no: body.querySelector('#cfg-account-no').value.trim(),
            account_name: body.querySelector('#cfg-account-name').value.trim(),
            zalo_phone: body.querySelector('#cfg-zalo-phone').value.trim(),
            support_hotline: body.querySelector('#cfg-hotline').value.trim(),
            support_facebook: body.querySelector('#cfg-facebook').value.trim(),
          },
        },
        '🏦 Đã lưu thông tin ngân hàng VietQR & Zalo mới!'
      );
    });

    body.querySelector('#upload-qr-slot')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) uploadAdminSlot('payment_qr', f, 1000);
    });
    body.querySelector('#del-qr-slot')?.addEventListener('click', () => deleteAdminSlot('payment_qr'));

    body.querySelectorAll('[data-set-pmode]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api.adminUpdateSettings({ payment_mode: btn.dataset.setPmode });
          payData.payment_mode = res.payment_mode;
          sound.playCorrect();
          callbacks.showToast('⚙️ Đã đổi chế độ kích hoạt thanh toán!', 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 4: COVER SHOWCASE, THEME PALETTES & SITE BACKDROP -------------------- */
  const paintDesignAndCoverTab = (body) => {
    const br = fullConfig.brand || siteConfig.brand;
    const coverSlots = [
      { slot: 'cover_hero_1', title: '👩‍🏫 Ảnh Chính Cô Trang (Trang Bìa)', hint: 'Khung đứng bên phải trang bìa — mặc định ảnh Cô Trang áo dài hồng', fallback: '/images/co-trang-portrait.jpg', max: 1200 },
      { slot: 'cover_hero_2', title: '🏫 Ảnh Lớp Học Thực Tế (Trang Bìa)', hint: 'Khung tròn/bo góc lồng ghép — mặc định ảnh Cô Trang dạy chữ cái', fallback: '/images/co-trang-classroom.jpg', max: 1200 },
      { slot: 'cover_bg', title: '🌈 Ảnh Nền Khu Vực Trang Bìa', hint: 'Nền riêng sau khung bìa chào mừng (tùy chọn)', fallback: null, max: 1400 },
      { slot: 'teacher_avatar', title: '🌸 Ảnh Đại Diện Cô Trang', hint: 'Hiển thị ở lời chào cô giáo trong các màn hình', fallback: '/images/co-trang-portrait.jpg', max: 600 },
      { slot: 'site_bg', title: '🖼️ Ảnh Nền Chung Toàn Trang Web', hint: 'Hiển thị cho mọi tài khoản chưa đặt ảnh nền riêng', fallback: null, max: 1400 },
    ];

    body.innerHTML = `
      <form id="admin-design-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-sun">🎨 Tùy Chỉnh Trang Bìa, Tông Màu &amp; Nội Dung Thương Hiệu</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Sửa Chữ Trang Bìa, Đổi Bảng Màu &amp; Độ Mờ Ảnh Nền</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Giao Diện</button>
        </div>

        <label style="font-weight:900;font-size:0.9rem;display:block;margin-bottom:8px;">🌈 Chọn bảng màu chủ đạo toàn trang (xem thay đổi ngay lập tức):</label>
        <div class="theme-swatch-grid" style="margin-bottom:16px;">
          ${THEME_PRESETS.map(
            (tp) => `
            <button type="button" class="theme-swatch-btn ${br.theme_preset === tp.id ? 'active' : ''}" data-pick-theme="${tp.id}">
              <span class="theme-swatch-dot" style="background:${tp.swatch};"></span>
              <span>${escapeHtml(tp.name)}</span>
            </button>`
          ).join('')}
        </div>
        <input type="hidden" id="cfg-theme-preset" value="${escapeHtml(br.theme_preset || 'sky_pastel')}" />

        <div class="admin-config-grid">
          <div class="form-group">
            <label for="cfg-site-title">Tên thương hiệu (trên thanh menu)</label>
            <input id="cfg-site-title" type="text" maxlength="50" class="form-control" value="${escapeHtml(br.site_title || '')}" required />
          </div>
          <div class="form-group">
            <label for="cfg-school-name">Tên lớp học / Trường mầm non</label>
            <input id="cfg-school-name" type="text" maxlength="100" class="form-control" value="${escapeHtml(br.school_name || '')}" />
          </div>
          <div class="form-group">
            <label for="cfg-teacher-name">Tên cô giáo hiển thị</label>
            <input id="cfg-teacher-name" type="text" maxlength="60" class="form-control" value="${escapeHtml(br.teacher_name || '')}" required />
          </div>
          <div class="form-group">
            <label for="cfg-teacher-title">Chức danh / Giới thiệu ngắn về cô giáo</label>
            <input id="cfg-teacher-title" type="text" maxlength="120" class="form-control" value="${escapeHtml(br.teacher_title || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label for="cfg-announce-bar">📢 Dải thông báo nổi bật trên đầu trang bìa (bỏ trống để ẩn)</label>
          <input id="cfg-announce-bar" type="text" maxlength="220" class="form-control" value="${escapeHtml(br.announcement_bar || '')}" />
        </div>
        <div class="form-group">
          <label for="cfg-hero-badge">Nhãn nhỏ phía trên tiêu đề trang bìa</label>
          <input id="cfg-hero-badge" type="text" maxlength="100" class="form-control" value="${escapeHtml(br.hero_badge || '')}" />
        </div>
        <div class="form-group">
          <label for="cfg-hero-title">Tiêu đề chính trang bìa</label>
          <input id="cfg-hero-title" type="text" maxlength="140" class="form-control" value="${escapeHtml(br.hero_title || '')}" required />
        </div>
        <div class="form-group">
          <label for="cfg-hero-sub">Đoạn mô tả giới thiệu trang bìa</label>
          <textarea id="cfg-hero-sub" rows="2" maxlength="320" class="form-control">${escapeHtml(br.hero_subtitle || '')}</textarea>
        </div>

        <div class="admin-config-grid" style="background:#F8FAFC;padding:12px 14px;border-radius:16px;border:1.5px solid var(--border-soft);">
          <div class="form-group" style="margin-bottom:0;">
            <label for="cfg-bg-opacity">Độ sáng phủ trắng lên ảnh nền: <strong id="cfg-bg-op-lbl">${Number(br.bg_overlay_opacity ?? 20)}%</strong></label>
            <input id="cfg-bg-opacity" type="range" min="0" max="85" step="5" value="${Number(br.bg_overlay_opacity ?? 20)}" style="width:100%;margin-top:6px;" />
          </div>
          <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
            <div class="form-group" style="margin-bottom:0;flex:1;">
              <label for="cfg-bg-fit">Kiểu căn ảnh nền</label>
              <select id="cfg-bg-fit" class="form-control">
                <option value="cover" ${br.bg_fit !== 'contain' ? 'selected' : ''}>Phủ kín màn hình (Cover)</option>
                <option value="contain" ${br.bg_fit === 'contain' ? 'selected' : ''}>Hiển thị trọn ảnh (Contain)</option>
              </select>
            </div>
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.86rem;cursor:pointer;margin-top:18px;">
              <input type="checkbox" id="cfg-sky-anim" ${br.show_sky_animation !== false ? 'checked' : ''} /> ☀️ Hoạt ảnh bầu trời mây nắng
            </label>
          </div>
        </div>
      </form>

      <!-- Upload Cover Photos & Global Site Background from Computer -->
      <div class="panel-card">
        <h3 style="margin-bottom:4px;">📤 Upload Ảnh Trang Bìa Cô Trang &amp; Ảnh Nền Từ Máy Tính</h3>
        <p style="font-size:0.86rem;color:var(--ink-500);margin-bottom:14px;">
          Chọn ảnh PNG/JPG/WebP từ máy tính hoặc iPad — hệ thống tự nén nhẹ và thay ngay trên trang bìa!
        </p>
        <div class="media-cms-grid">
          ${coverSlots
            .map((s) => {
              const uploaded = siteMedia.get(s.slot);
              const preview = uploaded || s.fallback;
              return `
                <div class="media-slot-card">
                  <div class="media-slot-preview" style="height:145px;">
                    ${preview ? `<img src="${escapeHtml(preview)}" alt="${escapeHtml(s.title)}" style="object-position:center top;" />` : `<div class="media-slot-default"><span style="font-size:1.8rem;">🖼️</span><span>Chưa up ảnh</span></div>`}
                  </div>
                  <strong style="font-size:0.9rem;">${escapeHtml(s.title)}</strong>
                  <div style="font-size:0.76rem;color:var(--ink-500);font-weight:700;">${escapeHtml(s.hint)}</div>
                  <div style="display:flex;gap:6px;margin-top:auto;">
                    <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;">
                      📤 Up từ máy
                      <input type="file" accept="image/png,image/jpeg,image/webp" data-design-upload="${s.slot}" data-max="${s.max}" style="display:none;" />
                    </label>
                    ${uploaded ? `<button type="button" class="btn btn-ghost btn-sm" data-design-del="${s.slot}">↩️ Mặc định</button>` : ''}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-pick-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tp = btn.dataset.pickTheme;
        body.querySelector('#cfg-theme-preset').value = tp;
        document.documentElement.dataset.theme = tp;
        body.querySelectorAll('[data-pick-theme]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const opSlider = body.querySelector('#cfg-bg-opacity');
    const opLbl = body.querySelector('#cfg-bg-op-lbl');
    opSlider?.addEventListener('input', () => {
      if (opLbl) opLbl.textContent = `${opSlider.value}%`;
      document.body.style.setProperty('--custom-bg-overlay', (Number(opSlider.value) / 100).toFixed(2));
    });

    body.querySelector('#admin-design-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          brand: {
            theme_preset: body.querySelector('#cfg-theme-preset').value,
            site_title: body.querySelector('#cfg-site-title').value.trim(),
            school_name: body.querySelector('#cfg-school-name').value.trim(),
            teacher_name: body.querySelector('#cfg-teacher-name').value.trim(),
            teacher_title: body.querySelector('#cfg-teacher-title').value.trim(),
            announcement_bar: body.querySelector('#cfg-announce-bar').value.trim(),
            hero_badge: body.querySelector('#cfg-hero-badge').value.trim(),
            hero_title: body.querySelector('#cfg-hero-title').value.trim(),
            hero_subtitle: body.querySelector('#cfg-hero-sub').value.trim(),
            bg_overlay_opacity: Number(body.querySelector('#cfg-bg-opacity').value || 20),
            bg_fit: body.querySelector('#cfg-bg-fit').value,
            show_sky_animation: Boolean(body.querySelector('#cfg-sky-anim').checked),
          },
        },
        '🎨 Đã lưu giao diện & nội dung trang bìa thành công!'
      );
    });

    body.querySelectorAll('[data-design-upload]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(inp.dataset.designUpload, f, Number(inp.dataset.max || 1400));
      });
    });
    body.querySelectorAll('[data-design-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.designDel));
    });
  };

  /* -------------------- TAB 5: CERTIFICATE STUDIO & BONUS POINTS RULES -------------------- */
  const paintCertAndPointsTab = (body) => {
    const cc = fullConfig.certificate || siteConfig.certificate;
    const pts = fullConfig.points || siteConfig.points;
    const certBg = siteMedia.get('cert_bg');
    const previewCert = {
      id: 'preview',
      title: cc.cert_title || 'PHIẾU BÉ NGOAN',
      reason: 'Hoàn thành xuất sắc thử thách học tập cùng Cô Trang Kids',
      praise_note: cc.cert_default_note || 'Con rất ngoan, tập trung và hoàn thành xuất sắc bài học hôm nay!',
      issuer_name: cc.cert_signer_role ? `${cc.cert_signer_name || 'Cô Trang'} • ${cc.cert_signer_role}` : cc.cert_signer_name || 'Cô Trang',
      theme: 'rose',
      flowers: 3,
      awarded_at: new Date().toISOString(),
    };

    body.innerHTML = `
      <form id="admin-cert-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <span class="pill pill-pink">🏅 Studio Thiết Kế Phiếu Bé Ngoan &amp; Luật Điểm Thưởng</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">Tùy Chỉnh Mẫu Phiếu Bé Ngoan, Up Khung Từ Máy &amp; Cài Điểm</h2>
          </div>
          <button type="submit" class="btn btn-success btn-sm">💾 Lưu Cài Đặt Phiếu &amp; Điểm</button>
        </div>

        <div class="pay-checkout-grid">
          <div>
            <div class="form-group">
              <label for="cfg-cert-org">Dòng chữ trên dải ruy-băng đầu phiếu</label>
              <input id="cfg-cert-org" type="text" maxlength="90" class="form-control" value="${escapeHtml(cc.cert_org || '')}" />
            </div>
            <div class="form-group">
              <label for="cfg-cert-title">Tiêu đề chính Phiếu Bé Ngoan</label>
              <input id="cfg-cert-title" type="text" maxlength="60" class="form-control" value="${escapeHtml(cc.cert_title || '')}" />
            </div>
            <div class="admin-config-grid">
              <div class="form-group">
                <label for="cfg-cert-signer">Tên cô giáo / người ký</label>
                <input id="cfg-cert-signer" type="text" maxlength="60" class="form-control" value="${escapeHtml(cc.cert_signer_name || '')}" />
              </div>
              <div class="form-group">
                <label for="cfg-cert-role">Chức danh</label>
                <input id="cfg-cert-role" type="text" maxlength="80" class="form-control" value="${escapeHtml(cc.cert_signer_role || '')}" />
              </div>
            </div>
            <div class="form-group">
              <label for="cfg-cert-note">Lời khen mặc định</label>
              <textarea id="cfg-cert-note" rows="2" maxlength="240" class="form-control">${escapeHtml(cc.cert_default_note || '')}</textarea>
            </div>
            <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;margin-bottom:10px;">
              <input type="checkbox" id="cfg-cert-photo" ${cc.show_child_photo !== false ? 'checked' : ''} /> 📸 Tự động in ảnh đại diện thật của bé lên góc Phiếu Bé Ngoan
            </label>

            <div style="padding:12px;border-radius:16px;background:#FFFBEB;border:2px solid #FDE68A;">
              <strong style="font-size:0.9rem;color:#92400E;">🖼️ Thay Ảnh Nền / Khung Phiếu Bé Ngoan Từ Máy Tính</strong>
              <p style="font-size:0.78rem;color:#78350F;margin:4px 0 8px;">Up ảnh khung hoa, ảnh trường lớp hoặc thiết kế Canva PNG/JPG từ máy tính — tự áp dụng vào cả bản tải về in!</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <label class="btn btn-coral btn-sm" style="cursor:pointer;">
                  📤 Up Ảnh Phiếu Bé Ngoan Từ Máy
                  <input type="file" accept="image/png,image/jpeg,image/webp" id="upload-cert-bg" style="display:none;" />
                </label>
                ${certBg ? `<button type="button" class="btn btn-ghost btn-sm" id="del-cert-bg">↩️ Khôi phục khung mặc định</button>` : ''}
              </div>
            </div>
          </div>

          <div>
            <strong style="font-size:0.9rem;color:var(--ink-700);display:block;margin-bottom:8px;">👁️ Xem trước trực tiếp Phiếu Bé Ngoan</strong>
            <div class="cert-svg-wrap" style="border-radius:18px;overflow:hidden;border:2px solid var(--border-soft);">
              ${renderCertificateSvg(previewCert, 'Bé Bông', certBg, {
                certOrg: cc.cert_org,
                certTitle: cc.cert_title,
                signerName: cc.cert_signer_name,
                signerRole: cc.cert_signer_role,
                childPhotoUrl: cc.show_child_photo !== false ? siteMedia.getTeacherAvatar() : null,
              })}
            </div>
          </div>
        </div>

        <hr style="border:none;border-top:2px dashed var(--border-soft);margin:18px 0;" />

        <h3 style="margin-bottom:10px;">🏆 Luật Cộng Điểm Thưởng Tự Động &amp; Quyền Tự Đổi Ảnh Của Phụ Huynh</h3>
        <div class="admin-plan-editor-grid">
          <div class="form-group">
            <label for="cfg-pts-game">Điểm mỗi khi bé chơi xong 1 trò</label>
            <input id="cfg-pts-game" type="number" min="0" max="200" class="form-control" value="${Number(pts.points_per_game ?? 10)}" />
          </div>
          <div class="form-group">
            <label for="cfg-pts-bonus3">Thưởng thêm khi đạt 3 Hoa Bé Ngoan</label>
            <input id="cfg-pts-bonus3" type="number" min="0" max="500" class="form-control" value="${Number(pts.points_bonus_3flowers ?? 20)}" />
          </div>
          <div class="form-group">
            <label for="cfg-pts-checkin">Điểm khi bé điểm danh mỗi ngày</label>
            <input id="cfg-pts-checkin" type="number" min="0" max="200" class="form-control" value="${Number(pts.daily_checkin_points ?? 5)}" />
          </div>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:6px;">
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;">
            <input type="checkbox" id="cfg-allow-pbg" ${pts.allow_parent_custom_bg !== false ? 'checked' : ''} /> 🌄 Cho phép phụ huynh tự up ảnh nền riêng cho tài khoản của mình
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:0.88rem;cursor:pointer;">
            <input type="checkbox" id="cfg-allow-pav" ${pts.allow_parent_avatar_upload !== false ? 'checked' : ''} /> 📸 Cho phép phụ huynh tự up ảnh đại diện tài khoản &amp; ảnh bé
          </label>
        </div>
      </form>
    `;

    body.querySelector('#upload-cert-bg')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) uploadAdminSlot('cert_bg', f, 1400);
    });
    body.querySelector('#del-cert-bg')?.addEventListener('click', () => deleteAdminSlot('cert_bg'));

    body.querySelector('#admin-cert-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfigPatch(
        {
          certificate: {
            cert_org: body.querySelector('#cfg-cert-org').value.trim(),
            cert_title: body.querySelector('#cfg-cert-title').value.trim(),
            cert_signer_name: body.querySelector('#cfg-cert-signer').value.trim(),
            cert_signer_role: body.querySelector('#cfg-cert-role').value.trim(),
            cert_default_note: body.querySelector('#cfg-cert-note').value.trim(),
            show_child_photo: Boolean(body.querySelector('#cfg-cert-photo').checked),
          },
          points: {
            points_per_game: Number(body.querySelector('#cfg-pts-game').value || 0),
            points_bonus_3flowers: Number(body.querySelector('#cfg-pts-bonus3').value || 0),
            daily_checkin_points: Number(body.querySelector('#cfg-pts-checkin').value || 0),
            allow_parent_custom_bg: Boolean(body.querySelector('#cfg-allow-pbg').checked),
            allow_parent_avatar_upload: Boolean(body.querySelector('#cfg-allow-pav').checked),
          },
        },
        '🏅 Đã lưu mẫu Phiếu Bé Ngoan & luật điểm thưởng!'
      );
    });
  };

  /* -------------------- TAB 6: SCHOOL EVENTS CALENDAR + 13 WORLD CARDS MEDIA -------------------- */
  const paintEventsAndWorldsTab = (body) => {
    const editingEv = editingEventId ? eventsList.find((x) => x.id === editingEventId) : null;
    const todayIso = new Date().toISOString().slice(0, 10);

    body.innerHTML = `
      <!-- Create / Edit School Event Form -->
      <form id="admin-event-form" class="panel-card" style="margin-bottom:18px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <span class="pill pill-coral">📅 Đăng Sự Kiện Theo Ngày Tháng &amp; Gửi Thông Báo Phụ Huynh</span>
            <h2 style="font-size:1.3rem;margin-top:6px;">${editingEv ? `✏️ Đang sửa sự kiện: ${escapeHtml(editingEv.title)}` : '➕ Tạo Sự Kiện / Thông Báo Mới'}</h2>
          </div>
          <div style="display:flex;gap:8px;">
            ${editingEv ? `<button type="button" class="btn btn-ghost btn-sm" id="cancel-edit-ev">Hủy sửa</button>` : ''}
            <button type="submit" class="btn btn-success btn-sm">${editingEv ? '💾 Cập nhật sự kiện' : '🚀 Đăng Sự Kiện & Gửi Thông Báo'}</button>
          </div>
        </div>

        <div class="admin-config-grid">
          <div class="form-group">
            <label for="ev-title">Tiêu đề sự kiện / thông báo *</label>
            <input id="ev-title" type="text" maxlength="120" class="form-control" required placeholder="VD: 🎉 Lễ Hội Trung Thu & Thi Vẽ Tranh Cho Bé" value="${escapeHtml(editingEv?.title || '')}" />
          </div>
          <div class="admin-config-grid">
            <div class="form-group">
              <label for="ev-category">Phân loại</label>
              <select id="ev-category" class="form-control">
                ${Object.entries(EVENT_CATEGORIES)
                  .map(([k, v]) => `<option value="${k}" ${(editingEv?.category || 'festival') === k ? 'selected' : ''}>${v.label}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="ev-date">Ngày diễn ra *</label>
              <input id="ev-date" type="date" class="form-control" required value="${escapeHtml(editingEv?.event_date || todayIso)}" />
            </div>
          </div>
          <div class="form-group">
            <label for="ev-time">Khung giờ (tùy chọn)</label>
            <input id="ev-time" type="text" maxlength="40" class="form-control" placeholder="VD: 08:30 - 11:00" value="${escapeHtml(editingEv?.event_time || '')}" />
          </div>
          <div class="form-group">
            <label for="ev-location">Địa điểm</label>
            <input id="ev-location" type="text" maxlength="140" class="form-control" placeholder="VD: Lớp Học Mầm Non Cô Trang Kids" value="${escapeHtml(editingEv?.location || '')}" />
          </div>
        </div>

        <div class="form-group">
          <label for="ev-summary">Tóm tắt ngắn (hiện trên chuông thông báo &amp; thẻ sự kiện)</label>
          <input id="ev-summary" type="text" maxlength="240" class="form-control" placeholder="1-2 câu ngắn gọn để phụ huynh nắm ngay nội dung..." value="${escapeHtml(editingEv?.summary || '')}" />
        </div>
        <div class="form-group">
          <label for="ev-content">Nội dung chi tiết sự kiện</label>
          <textarea id="ev-content" rows="3" maxlength="2500" class="form-control" placeholder="Viết lịch trình chi tiết, đồ dùng bé cần chuẩn bị, phần thưởng...">${escapeHtml(editingEv?.content || '')}</textarea>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div style="display:flex;gap:16px;flex-wrap:wrap;">
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
              <input type="checkbox" id="ev-pinned" ${editingEv?.pinned ? 'checked' : ''} /> 📌 Ghim nổi bật lên đầu trang chủ phụ huynh
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-weight:800;font-size:0.88rem;cursor:pointer;">
              <input type="checkbox" id="ev-notify" ${editingEv ? (editingEv.notify_parents ? 'checked' : '') : 'checked'} /> 🔔 Bật thông báo chuông đỏ cho phụ huynh
            </label>
          </div>
          <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
            🖼️ Đính kèm ảnh minh họa (tùy chọn)
            <input type="file" accept="image/png,image/jpeg,image/webp" id="ev-img-file" style="display:none;" />
          </label>
        </div>
      </form>

      <!-- Existing Events List -->
      <div class="panel-card" style="margin-bottom:18px;">
        <h3 style="margin-bottom:12px;">📋 Danh Sách Sự Kiện Đã Đăng (${eventsList.length})</h3>
        ${
          eventsList.length === 0
            ? `<div style="text-align:center;padding:26px;color:var(--ink-500);font-weight:700;">Chưa có sự kiện nào. Tạo sự kiện đầu tiên ở khung trên để gửi thông báo tới phụ huynh nhé!</div>`
            : `<div class="admin-user-list">
                ${eventsList
                  .map((ev) => {
                    const cat = EVENT_CATEGORIES[ev.category] || EVENT_CATEGORIES.notice;
                    return `
                      <article class="admin-user-card ${ev.pinned ? 'is-pending' : ''}">
                        <div class="admin-user-head" style="gap:12px;">
                          <div style="display:flex;gap:12px;align-items:center;flex:1;">
                            ${ev.image_url ? `<img src="${escapeHtml(ev.image_url)}" alt="" style="width:76px;height:60px;object-fit:cover;border-radius:12px;border:1.5px solid var(--border-soft);flex-shrink:0;" />` : ''}
                            <div>
                              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span class="pill" style="background:${cat.bg};color:${cat.color};font-size:0.74rem;padding:2px 8px;">${cat.label}</span>
                                ${ev.pinned ? '<span class="pill pill-sun" style="font-size:0.72rem;padding:2px 8px;">📌 Ghim</span>' : ''}
                                <strong style="font-size:1rem;">${escapeHtml(ev.title)}</strong>
                              </div>
                              <div class="admin-user-meta">
                                <span>📅 ${formatDateVN(ev.event_date)} ${ev.event_time ? `(${escapeHtml(ev.event_time)})` : ''}</span>
                                <span>👁️ ${ev.read_count || 0} phụ huynh đã đọc</span>
                                <span style="color:#047857;font-weight:900;">✅ ${ev.going_count || 0} bé đăng ký tham gia</span>
                              </div>
                            </div>
                          </div>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                              🖼️ Ảnh
                              <input type="file" accept="image/png,image/jpeg,image/webp" data-ev-upload="${ev.id}" style="display:none;" />
                            </label>
                            <button type="button" class="btn btn-primary btn-sm" data-ev-edit="${ev.id}">✏️ Sửa</button>
                            <button type="button" class="btn btn-ghost btn-sm" data-ev-del="${ev.id}">🗑️</button>
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </div>

      <!-- 13 World Card Covers -->
      <div class="panel-card">
        <h3 style="margin-bottom:4px;">🗺️ Tùy Chỉnh Ảnh Bìa Cho 13 Thế Giới Trò Chơi (128 Trò)</h3>
        <p style="font-size:0.84rem;color:var(--ink-500);margin-bottom:12px;">Bấm chọn ảnh trên bất kỳ thế giới nào để thay hình minh họa cho thẻ chủ đề.</p>
        <div class="media-cms-grid">
          ${TOPICS.map((t) => {
            const slot = `world_card:${t.id}`;
            const cur = siteMedia.get(slot);
            return `
              <div class="media-slot-card">
                <div class="media-slot-preview" style="height:98px;">
                  ${cur ? `<img src="${escapeHtml(cur)}" alt="${escapeHtml(t.title)}" />` : `<div class="media-slot-default">${renderIconSvg(t.icon, 42)}<span>Mặc định</span></div>`}
                </div>
                <strong style="font-size:0.86rem;">${escapeHtml(t.title)}</strong>
                <div style="display:flex;gap:6px;margin-top:auto;">
                  <label class="btn btn-primary btn-sm" style="flex:1;text-align:center;cursor:pointer;font-size:0.78rem;">
                    📤 Đổi ảnh
                    <input type="file" accept="image/png,image/jpeg,image/webp" data-world-upload="${slot}" style="display:none;" />
                  </label>
                  ${cur ? `<button type="button" class="btn btn-ghost btn-sm" data-world-del="${slot}">↩️</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    body.querySelector('#cancel-edit-ev')?.addEventListener('click', () => {
      editingEventId = null;
      paintEventsAndWorldsTab(body);
    });

    body.querySelector('#admin-event-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: body.querySelector('#ev-title').value.trim(),
        category: body.querySelector('#ev-category').value,
        event_date: body.querySelector('#ev-date').value,
        event_time: body.querySelector('#ev-time').value.trim(),
        location: body.querySelector('#ev-location').value.trim(),
        summary: body.querySelector('#ev-summary').value.trim(),
        content: body.querySelector('#ev-content').value.trim(),
        pinned: Boolean(body.querySelector('#ev-pinned').checked),
        notify_parents: Boolean(body.querySelector('#ev-notify').checked),
      };
      const imgFile = body.querySelector('#ev-img-file')?.files?.[0] || null;
      try {
        const res = editingEventId
          ? await api.adminUpdateEvent(editingEventId, payload)
          : await api.adminCreateEvent(payload);
        const savedId = res.event?.id || editingEventId;
        if (savedId) editingEventId = savedId;
        if (imgFile && savedId) {
          const blob = await compressImageFile(imgFile, 1200);
          await api.adminUploadMedia(`event_img:${savedId}`, blob);
        }
        editingEventId = null;
        const fresh = await api.adminListEvents();
        eventsList = fresh.events || [];
        if (callbacks.onEventsRefresh) await callbacks.onEventsRefresh();
        sound.playCorrect();
        callbacks.showToast('📅 Đã đăng sự kiện & gửi thông báo tới phụ huynh!', 'success');
        paint();
      } catch (err) {
        callbacks.showToast(err.message, 'error');
      }
    });

    body.querySelectorAll('[data-ev-edit]').forEach((btn) =>
      btn.addEventListener('click', () => {
        editingEventId = Number(btn.dataset.evEdit);
        paintEventsAndWorldsTab(body);
        body.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
    );

    body.querySelectorAll('[data-ev-del]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const eid = Number(btn.dataset.evDel);
        if (!window.confirm('Xóa sự kiện này?')) return;
        try {
          const res = await api.adminDeleteEvent(eid);
          eventsList = res.events || [];
          if (editingEventId === eid) editingEventId = null;
          if (callbacks.onEventsRefresh) await callbacks.onEventsRefresh();
          callbacks.showToast('🗑️ Đã xóa sự kiện.', 'info');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      })
    );

    body.querySelectorAll('[data-ev-upload]').forEach((inp) =>
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(`event_img:${inp.dataset.evUpload}`, f, 1200);
      })
    );

    body.querySelectorAll('[data-world-upload]').forEach((inp) =>
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAdminSlot(inp.dataset.worldUpload, f, 1000);
      })
    );
    body.querySelectorAll('[data-world-del]').forEach((btn) =>
      btn.addEventListener('click', () => deleteAdminSlot(btn.dataset.worldDel))
    );
  };

  loadAll();
}
