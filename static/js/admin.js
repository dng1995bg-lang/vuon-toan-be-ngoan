/**
 * Admin Portal — Cô Trang Kids (Duyệt tài khoản đăng ký & Cấp hạn mức thời gian học).
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml, formatDateVN } from './curriculum.js';

function getDaysRemaining(isoStr) {
  if (!isoStr) return null;
  const ms = new Date(isoStr).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

function renderStatusBadge(u) {
  if (u.role === 'admin') {
    return '<span class="pill pill-plum">👑 Quản trị viên</span>';
  }
  if (u.approval_status === 'pending') {
    return '<span class="pill" style="background:#FFF3CD;color:#9A5B00;border:1.5px solid #F7C948;">⏳ Chờ duyệt</span>';
  }
  if (u.approval_status === 'suspended' || u.approval_status === 'rejected') {
    return '<span class="pill" style="background:#FFE4E6;color:#BE123C;border:1.5px solid #FDA4AF;">🔒 Tạm khóa</span>';
  }
  if (u.is_expired) {
    return '<span class="pill" style="background:#FFEDD5;color:#C2410C;border:1.5px solid #FDBA74;">⌛ Hết hạn</span>';
  }
  return '<span class="pill pill-mint">✅ Đang học</span>';
}

function renderExpiryInfo(u) {
  if (u.role === 'admin') return 'Không giới hạn';
  if (u.approval_status === 'pending') return 'Chưa kích hoạt';
  if (u.approval_status === 'suspended' || u.approval_status === 'rejected') return 'Đã thu hồi phiên';
  if (!u.access_expires_at) return '<strong style="color:#047857;">∞ Không giới hạn</strong>';
  const days = getDaysRemaining(u.access_expires_at);
  const dateTxt = formatDateVN(u.access_expires_at);
  if (days <= 0) {
    return `<strong style="color:#C2410C;">Hết hạn ngày ${dateTxt}</strong>`;
  }
  return `<strong style="color:#0369A1;">Đến ${dateTxt}</strong> <span style="font-size:0.78rem;color:var(--ink-500);">(còn ${days} ngày)</span>`;
}

export async function renderAdminPortal(container, callbacks) {
  let filter = 'all';
  let query = '';
  let data = { stats: { total: 0, pending: 0, active: 0, expired: 0, suspended: 0 }, users: [] };

  const loadAndRender = async () => {
    container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:38px;">⏳ Đang tải danh sách tài khoản học viên...</div></div>`;
    try {
      data = await api.adminListUsers();
      if (callbacks.onStatsUpdated) callbacks.onStatsUpdated(data.stats);
      paint();
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="panel-card"><div class="form-error">⚠️ ${escapeHtml(err.message)}</div></div></div>`;
    }
  };

  const paint = () => {
    const stats = data.stats || { total: 0, pending: 0, active: 0, expired: 0, suspended: 0 };
    const nonAdmins = (data.users || []).filter((u) => u.role !== 'admin');
    const q = query.trim().toLowerCase();

    const filtered = nonAdmins.filter((u) => {
      if (filter === 'pending' && u.approval_status !== 'pending') return false;
      if (filter === 'active' && (u.approval_status !== 'approved' || u.is_expired)) return false;
      if (filter === 'expired' && !u.is_expired) return false;
      if (filter === 'suspended' && u.approval_status !== 'suspended' && u.approval_status !== 'rejected') return false;
      if (q) {
        const hay = `${u.full_name} ${u.email} ${u.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const defaultDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    container.innerHTML = `
      <div class="container anim-pop">
        <div class="section-head">
          <div>
            <span class="pill pill-plum" style="margin-bottom:8px;">🛡️ Trang Quản Trị Cô Trang Kids</span>
            <h1>Duyệt Học Viên &amp; Hạn Mức Thời Gian Học</h1>
            <p style="color:var(--ink-500);margin-top:4px;">
              Mọi tài khoản đăng ký mới sẽ ở trạng thái <strong>Chờ duyệt</strong>. Quản trị viên phê duyệt và cài hạn mức 7 ngày, 1 tháng, 3 tháng, 1 năm hoặc tùy chọn ngày bất kỳ.
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="admin-refresh-btn">🔄 Làm mới</button>
            <button type="button" class="btn btn-ghost btn-sm" id="admin-back-hub-btn">🎮 Về góc học</button>
          </div>
        </div>

        <div class="dash-grid">
          <div class="kpi-card" style="border-color:#F7C948;background:#FFFDF4;">
            <div class="kpi-label">⏳ Chờ Duyệt Mới</div>
            <div class="kpi-value" style="color:#B45309;">${stats.pending}</div>
          </div>
          <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
            <div class="kpi-label">✅ Đang Hoạt Động</div>
            <div class="kpi-value" style="color:#047857;">${stats.active}</div>
          </div>
          <div class="kpi-card" style="border-color:#FDBA74;">
            <div class="kpi-label">⌛ Đã Hết Hạn</div>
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
              <button type="button" class="stage-filter-pill ${filter === 'all' ? 'active' : ''}" data-af="all">Tất cả (${stats.total})</button>
              <button type="button" class="stage-filter-pill ${filter === 'pending' ? 'active' : ''}" data-af="pending">⏳ Chờ duyệt (${stats.pending})</button>
              <button type="button" class="stage-filter-pill ${filter === 'active' ? 'active' : ''}" data-af="active">✅ Đang học (${stats.active})</button>
              <button type="button" class="stage-filter-pill ${filter === 'expired' ? 'active' : ''}" data-af="expired">⌛ Hết hạn (${stats.expired})</button>
              <button type="button" class="stage-filter-pill ${filter === 'suspended' ? 'active' : ''}" data-af="suspended">🔒 Tạm khóa (${stats.suspended})</button>
            </div>
            <input type="search" id="admin-search-input" class="form-control admin-search-input" placeholder="🔍 Tìm tên, email, SĐT..." value="${escapeHtml(query)}" />
          </div>

          ${
            filtered.length === 0
              ? `<div style="text-align:center;padding:34px 16px;color:var(--ink-500);font-weight:700;">
                  ${stats.total === 0 ? 'Chưa có phụ huynh / giáo viên nào đăng ký mới. Khi có người đăng ký tại trang chủ, yêu cầu sẽ hiện ngay tại đây!' : 'Không có tài khoản nào khớp bộ lọc hiện tại.'}
                </div>`
              : `<div class="admin-user-list">
                  ${filtered
                    .map(
                      (u) => `
                    <article class="admin-user-card ${u.approval_status === 'pending' ? 'is-pending' : ''}" data-user-card="${u.id}">
                      <div class="admin-user-head">
                        <div>
                          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:1.12rem;color:var(--ink-900);">${escapeHtml(u.full_name)}</strong>
                            ${renderStatusBadge(u)}
                            <span class="pill pill-sky" style="font-size:0.74rem;padding:3px 9px;">${u.role === 'teacher' ? '👩‍🏫 Giáo viên' : '👨‍👩‍👧 Phụ huynh'} • ${u.children_count || 0} bé</span>
                          </div>
                          <div class="admin-user-meta">
                            <span>📧 ${escapeHtml(u.email)}</span>
                            ${u.phone ? `<span>📞 ${escapeHtml(u.phone)}</span>` : ''}
                            <span>📅 Đăng ký: ${formatDateVN(u.created_at)}</span>
                          </div>
                          <div class="admin-user-expiry">
                            ⏱️ Hạn mức học: ${renderExpiryInfo(u)}
                          </div>
                        </div>
                      </div>

                      <div class="admin-action-bar">
                        <select class="form-control admin-plan-select" data-plan-for="${u.id}">
                          <option value="1m">1 tháng (30 ngày)</option>
                          <option value="7d">7 ngày dùng thử</option>
                          <option value="3m">3 tháng (90 ngày)</option>
                          <option value="6m">6 tháng (180 ngày)</option>
                          <option value="1y">1 năm (365 ngày)</option>
                          <option value="unlimited">∞ Không giới hạn</option>
                          <option value="custom_days">🔢 Nhập số ngày...</option>
                          <option value="custom_date">📅 Chọn ngày hết hạn...</option>
                        </select>

                        <input type="number" min="1" max="3650" value="45" class="form-control admin-custom-input" data-days-for="${u.id}" placeholder="Số ngày" style="display:none;" />
                        <input type="date" value="${defaultDate}" class="form-control admin-custom-input" data-date-for="${u.id}" style="display:none;" />

                        <div class="admin-btn-group">
                          <button type="button" class="btn btn-success btn-sm" data-admin-act="approve" data-uid="${u.id}">
                            ${u.approval_status === 'approved' && !u.is_expired ? '⏱️ Cấp lại / Gia hạn' : '✅ Duyệt cho học'}
                          </button>
                          ${
                            u.approval_status === 'approved' && !u.is_expired
                              ? `<button type="button" class="btn btn-sun btn-sm" data-admin-act="extend" data-uid="${u.id}">➕ Cộng thêm hạn</button>`
                              : ''
                          }
                          ${
                            u.approval_status !== 'suspended'
                              ? `<button type="button" class="btn btn-ghost btn-sm" data-admin-act="suspend" data-uid="${u.id}">🔒 Khóa</button>`
                              : ''
                          }
                          <button type="button" class="btn btn-ghost btn-sm" data-admin-del="${u.id}" title="Xóa tài khoản">🗑️</button>
                        </div>
                      </div>
                    </article>`
                    )
                    .join('')}
                </div>`
          }
        </div>
      </div>
    `;

    container.querySelector('#admin-refresh-btn')?.addEventListener('click', () => {
      sound.playTap();
      loadAndRender();
    });
    container.querySelector('#admin-back-hub-btn')?.addEventListener('click', () => {
      sound.playTap();
      callbacks.navigate('hub');
    });

    container.querySelectorAll('[data-af]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        filter = btn.dataset.af;
        paint();
      });
    });

    const searchEl = container.querySelector('#admin-search-input');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        query = searchEl.value;
        paint();
        const next = container.querySelector('#admin-search-input');
        if (next) {
          next.focus();
          next.setSelectionRange(query.length, query.length);
        }
      });
    }

    container.querySelectorAll('[data-plan-for]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const uid = sel.dataset.planFor;
        const daysInput = container.querySelector(`[data-days-for="${uid}"]`);
        const dateInput = container.querySelector(`[data-date-for="${uid}"]`);
        if (daysInput) daysInput.style.display = sel.value === 'custom_days' ? 'block' : 'none';
        if (dateInput) dateInput.style.display = sel.value === 'custom_date' ? 'block' : 'none';
      });
    });

    container.querySelectorAll('[data-admin-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.uid);
        const action = btn.dataset.adminAct;
        const plan = container.querySelector(`[data-plan-for="${uid}"]`)?.value || '1m';
        const daysVal = container.querySelector(`[data-days-for="${uid}"]`)?.value;
        const dateVal = container.querySelector(`[data-date-for="${uid}"]`)?.value;
        if (action !== 'suspend') {
          if (plan === 'custom_date' && !dateVal) {
            callbacks.showToast('Vui lòng chọn ngày hết hạn trước khi duyệt!', 'error');
            return;
          }
          if (plan === 'custom_days' && (!daysVal || Number(daysVal) < 1)) {
            callbacks.showToast('Vui lòng nhập số ngày hợp lệ (>= 1)!', 'error');
            return;
          }
        }
        btn.disabled = true;
        try {
          const payload = { action, plan };
          if (plan === 'custom_days') payload.custom_days = Number(daysVal || 30);
          if (plan === 'custom_date') payload.custom_date = dateVal;
          const res = await api.adminUpdateAccess(uid, payload);
          data = { stats: res.stats, users: res.users };
          if (callbacks.onStatsUpdated) callbacks.onStatsUpdated(data.stats);
          sound.playCorrect();
          callbacks.showToast(
            action === 'suspend'
              ? '🔒 Đã tạm khóa tài khoản và đăng xuất ngay phiên hoạt động.'
              : '✅ Đã cập nhật duyệt học & hạn mức thời gian thành công!',
            'success'
          );
          paint();
        } catch (err) {
          sound.playRetry();
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    container.querySelectorAll('[data-admin-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.adminDel);
        const target = nonAdmins.find((x) => x.id === uid);
        if (!target) return;
        if (!window.confirm(`Xóa vĩnh viễn tài khoản "${target.full_name}" (${target.email}) cùng toàn bộ hồ sơ bé?`)) {
          return;
        }
        try {
          const res = await api.adminDeleteUser(uid);
          data = { stats: res.stats, users: res.users };
          if (callbacks.onStatsUpdated) callbacks.onStatsUpdated(data.stats);
          callbacks.showToast(`🗑️ Đã xóa tài khoản ${target.full_name}.`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  await loadAndRender();
}
