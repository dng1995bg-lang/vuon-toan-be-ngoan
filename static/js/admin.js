/**
 * Admin Portal — Cô Trang Kids v5:
 *  Tab 1: 👥 Duyệt học viên & Cấp hạn mức thời gian (7d/1m/3m/6m/1y/Vĩnh viễn/Tùy chỉnh)
 *  Tab 2: 💳 Đơn thanh toán VietQR BIDV (99k/399k/999k) + Chế độ vào học luôn vs Duyệt Admin + Webhook SePay/Casso
 *  Tab 3: 🖼️ Quản Lý Ảnh (Chỉ việc Up Ảnh là tự thay nền web, nền Phiếu Bé Ngoan, QR & ảnh bìa từng Thẻ Chủ Đề!)
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { TOPICS, escapeHtml, formatDateVN } from './curriculum.js';
import { compressImageFile, siteMedia } from './media.js';
import { renderIconSvg } from './svg-art.js';

function getDaysRemaining(isoStr) {
  if (!isoStr) return null;
  const ms = new Date(isoStr).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

function renderStatusBadge(u) {
  if (u.role === 'admin') return '<span class="pill pill-plum">👑 Quản trị viên</span>';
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
  return `<strong style="color:#0369A1;">Đến ${dateTxt}</strong> <span style="font-size:0.78rem;color:var(--ink-500);">(còn ${days} ngày)</span>`;
}

export async function renderAdminPortal(container, callbacks) {
  let activeTab = 'users'; // users | payments | media
  let filter = 'all';
  let query = '';
  let userData = { stats: { total: 0, pending: 0, active: 0, expired: 0, suspended: 0 }, users: [] };
  let payData = { stats: { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 }, orders: [], payment_mode: 'strict', webhook_configured: false };

  const loadAll = async () => {
    container.innerHTML = `<div class="container"><div class="panel-card" style="text-align:center;padding:38px;">⏳ Đang tải trung tâm Quản trị Cô Trang Kids...</div></div>`;
    try {
      const [uRes, pRes] = await Promise.all([api.adminListUsers(), api.adminListPayments(), siteMedia.load()]);
      userData = uRes;
      payData = pRes;
      if (callbacks.onStatsUpdated) {
        callbacks.onStatsUpdated({
          ...userData.stats,
          pending: (userData.stats?.pending || 0) + (payData.stats?.reported || 0),
        });
      }
      paint();
    } catch (err) {
      container.innerHTML = `<div class="container"><div class="panel-card"><div class="form-error">⚠️ ${escapeHtml(err.message)}</div></div></div>`;
    }
  };

  const paint = () => {
    const uStats = userData.stats || { total: 0, pending: 0, active: 0, expired: 0, suspended: 0 };
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };

    container.innerHTML = `
      <div class="container anim-pop">
        <div class="section-head">
          <div>
            <span class="pill pill-plum" style="margin-bottom:8px;">🛡️ Trung Tâm Quản Trị Cô Trang Kids v5</span>
            <h1>Quản Trị Học Viên, Thanh Toán VietQR &amp; Ảnh Giao Diện</h1>
            <p style="color:var(--ink-500);margin-top:4px;">
              Duyệt học viên, xác nhận đơn chuyển khoản BIDV (Zalo 0355346135), chọn chế độ mở khóa tức thì và tự up ảnh thay nền/thẻ/Phiếu Bé Ngoan chỉ bằng 1 chạm!
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="admin-refresh-btn">🔄 Làm mới</button>
            <button type="button" class="btn btn-ghost btn-sm" id="admin-back-hub-btn">🎮 Về góc học</button>
          </div>
        </div>

        <!-- 3 Main Admin Tabs -->
        <div class="admin-main-tabs">
          <button type="button" class="btn ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}" data-atab="users">
            👥 Học Viên (${uStats.total}) ${uStats.pending > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${uStats.pending}</span>` : ''}
          </button>
          <button type="button" class="btn ${activeTab === 'payments' ? 'btn-coral' : 'btn-ghost'}" data-atab="payments">
            💳 Đơn Thanh Toán (${pStats.total}) ${pStats.reported > 0 ? `<span class="pending-count-badge" style="display:inline-flex;">${pStats.reported}</span>` : ''}
          </button>
          <button type="button" class="btn ${activeTab === 'media' ? 'btn-sun' : 'btn-ghost'}" data-atab="media">
            🖼️ Up Ảnh Nền, Thẻ &amp; Phiếu Bé Ngoan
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
    else if (activeTab === 'payments') paintPaymentsTab(body);
    else paintMediaTab(body);
  };

  /* -------------------- TAB 1: USERS & ACCESS QUOTAS -------------------- */
  const paintUsersTab = (body) => {
    const stats = userData.stats || { total: 0, pending: 0, active: 0, expired: 0, suspended: 0 };
    const nonAdmins = (userData.users || []).filter((u) => u.role !== 'admin');
    const q = query.trim().toLowerCase();
    const filtered = nonAdmins.filter((u) => {
      if (filter === 'pending' && u.approval_status !== 'pending') return false;
      if (filter === 'active' && (u.approval_status !== 'approved' || u.is_expired)) return false;
      if (filter === 'expired' && !u.is_expired) return false;
      if (filter === 'suspended' && u.approval_status !== 'suspended' && u.approval_status !== 'rejected') return false;
      if (q && !`${u.full_name} ${u.email} ${u.phone || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const defaultDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

    body.innerHTML = `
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
            ? `<div style="text-align:center;padding:30px;color:var(--ink-500);font-weight:700;">Không có tài khoản nào trong mục này.</div>`
            : `<div class="admin-user-list">
                ${filtered
                  .map(
                    (u) => `
                  <article class="admin-user-card ${u.approval_status === 'pending' ? 'is-pending' : ''}">
                    <div class="admin-user-head">
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <strong style="font-size:1.1rem;color:var(--ink-900);">${escapeHtml(u.full_name)}</strong>
                          ${renderStatusBadge(u)}
                          <span class="pill pill-sky" style="font-size:0.74rem;padding:3px 9px;">${u.role === 'teacher' ? '👩‍🏫 Giáo viên' : '👨‍👩‍👧 Phụ huynh'} • ${u.children_count || 0} bé</span>
                        </div>
                        <div class="admin-user-meta">
                          <span>📧 ${escapeHtml(u.email)}</span>
                          ${u.phone ? `<span>📞 ${escapeHtml(u.phone)}</span>` : ''}
                          <span>📅 Đăng ký: ${formatDateVN(u.created_at)}</span>
                        </div>
                        <div class="admin-user-expiry">⏱️ Hạn mức học: ${renderExpiryInfo(u)}</div>
                      </div>
                    </div>

                    <div class="admin-action-bar">
                      <select class="form-control admin-plan-select" data-plan-for="${u.id}">
                        <option value="1m">1 tháng (30 ngày • 99k)</option>
                        <option value="1y">1 năm (365 ngày • 399k)</option>
                        <option value="unlimited">∞ Vĩnh viễn (999k)</option>
                        <option value="7d">7 ngày dùng thử</option>
                        <option value="3m">3 tháng (90 ngày)</option>
                        <option value="6m">6 tháng (180 ngày)</option>
                        <option value="custom_days">🔢 Nhập số ngày...</option>
                        <option value="custom_date">📅 Chọn ngày hết hạn...</option>
                      </select>

                      <input type="number" min="1" max="3650" value="45" class="form-control admin-custom-input" data-days-for="${u.id}" placeholder="Số ngày" style="display:none;" />
                      <input type="date" value="${defaultDate}" class="form-control admin-custom-input" data-date-for="${u.id}" style="display:none;" />

                      <div class="admin-btn-group">
                        <button type="button" class="btn btn-success btn-sm" data-admin-act="approve" data-uid="${u.id}">
                          ${u.approval_status === 'approved' && !u.is_expired ? '⏱️ Cấp lại / Gia hạn' : '✅ Duyệt cho học'}
                        </button>
                        ${u.approval_status === 'approved' && !u.is_expired ? `<button type="button" class="btn btn-sun btn-sm" data-admin-act="extend" data-uid="${u.id}">➕ Cộng thêm hạn</button>` : ''}
                        ${u.approval_status !== 'suspended' ? `<button type="button" class="btn btn-ghost btn-sm" data-admin-act="suspend" data-uid="${u.id}">🔒 Khóa</button>` : ''}
                        <button type="button" class="btn btn-ghost btn-sm" data-admin-del="${u.id}" title="Xóa tài khoản">🗑️</button>
                      </div>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelectorAll('[data-af]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        filter = btn.dataset.af;
        paintUsersTab(body);
      });
    });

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
        if (dIn) dIn.style.display = sel.value === 'custom_days' ? 'block' : 'none';
        if (dtIn) dtIn.style.display = sel.value === 'custom_date' ? 'block' : 'none';
      });
    });

    body.querySelectorAll('[data-admin-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.uid);
        const action = btn.dataset.adminAct;
        const plan = body.querySelector(`[data-plan-for="${uid}"]`)?.value || '1m';
        const daysVal = body.querySelector(`[data-days-for="${uid}"]`)?.value;
        const dateVal = body.querySelector(`[data-date-for="${uid}"]`)?.value;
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
          userData = { stats: res.stats, users: res.users };
          sound.playCorrect();
          callbacks.showToast(action === 'suspend' ? '🔒 Đã khóa tài khoản.' : '✅ Đã cập nhật quyền học thành công!', 'success');
          paint();
        } catch (err) {
          sound.playRetry();
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    body.querySelectorAll('[data-admin-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.adminDel);
        const target = nonAdmins.find((x) => x.id === uid);
        if (!target || !window.confirm(`Xóa vĩnh viễn tài khoản "${target.full_name}" (${target.email})?`)) return;
        try {
          const res = await api.adminDeleteUser(uid);
          userData = { stats: res.stats, users: res.users };
          callbacks.showToast(`🗑️ Đã xóa tài khoản ${target.full_name}.`, 'success');
          paint();
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });
  };

  /* -------------------- TAB 2: VIETQR PAYMENTS & UNLOCK MODE -------------------- */
  const paintPaymentsTab = (body) => {
    const pStats = payData.stats || { total: 0, reported: 0, pending: 0, paid: 0, revenue: 0 };
    const orders = payData.orders || [];
    const mode = payData.payment_mode || 'strict';
    const webhookUrl = `${window.location.origin}/api/payments/webhook`;

    body.innerHTML = `
      <div class="dash-grid">
        <div class="kpi-card" style="border-color:#F7C948;background:#FFFDF4;">
          <div class="kpi-label">🔔 Khách Báo Đã CK</div>
          <div class="kpi-value" style="color:#B45309;">${pStats.reported}</div>
        </div>
        <div class="kpi-card" style="border-color:#86EFAC;background:#F4FFF8;">
          <div class="kpi-label">✅ Đơn Đã Thu Tiền</div>
          <div class="kpi-value" style="color:#047857;">${pStats.paid}</div>
        </div>
        <div class="kpi-card" style="border-color:#93C5FD;">
          <div class="kpi-label">💰 Tổng Doanh Thu</div>
          <div class="kpi-value" style="color:#1D4ED8;font-size:1.55rem;">${Number(pStats.revenue || 0).toLocaleString('vi-VN')}đ</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📱 Zalo Nhận Bill</div>
          <div class="kpi-value" style="color:#0284C7;font-size:1.35rem;">0355346135</div>
        </div>
      </div>

      <!-- Mode Switcher: Instant 24h vs Strict Admin/Webhook -->
      <div class="panel-card" style="margin-bottom:18px;">
        <h3>⚙️ Chế Độ Mở Khóa Sau Khi Phụ Huynh Thanh Toán</h3>
        <div class="payment-mode-grid">
          <button type="button" class="payment-mode-card ${mode === 'strict' ? 'active' : ''}" data-set-pmode="strict">
            <strong>🛡️ Duyệt Qua Quản Trị Viên / Tự Động Webhook</strong>
            <p>Khách chuyển khoản BIDV &amp; nhắn Zalo 0355346135 → Admin bấm 1 chạm Xác Nhận (hoặc SePay tự duyệt trong 3 giây) mới mở khóa.</p>
          </button>
          <button type="button" class="payment-mode-card ${mode === 'instant24h' ? 'active' : ''}" data-set-pmode="instant24h">
            <strong>⚡ Cho Bé Vào Học LUÔN 24h (Chờ Admin Đối Soát)</strong>
            <p>Ngay khi phụ huynh bấm “Tôi đã chuyển khoản”, hệ thống mở tạm 24h (1 lần duy nhất/tài khoản) để bé học ngay, Admin đối soát sau!</p>
          </button>
        </div>

        <details style="margin-top:14px;background:#F4F9FF;padding:12px 14px;border-radius:14px;border:1.5px solid #CFE3FA;">
          <summary style="cursor:pointer;font-weight:800;color:#0369A1;">⚡ Hướng dẫn bật Tự Động Duyệt 100% trong 3 giây qua SePay / Casso (Miễn phí cho BIDV 2562236522)</summary>
          <ol style="margin:10px 0 0 18px;font-size:0.86rem;color:var(--ink-700);line-height:1.6;">
            <li>Đăng ký tài khoản tại <strong>SePay.vn</strong> (hoặc <strong>Casso.vn</strong>) và liên kết tài khoản <strong>BIDV 2562236522 (THAN VAN DUNG)</strong>.</li>
            <li>Đặt biến môi trường <code>PAYMENT_WEBHOOK_SECRET</code> trên Render (ví dụ một chuỗi bí mật bất kỳ).</li>
            <li>Dán Webhook URL này vào SePay/Casso: <code>${escapeHtml(webhookUrl)}</code> (Header: <code>Authorization: Apikey &lt;SECRET&gt;</code>).</li>
            <li>Trạng thái hiện tại: <strong>${payData.webhook_configured ? '✅ Đã cấu hình PAYMENT_WEBHOOK_SECRET sẵn sàng tự động mở khóa!' : 'ℹ️ Chưa đặt PAYMENT_WEBHOOK_SECRET (đang dùng chế độ duyệt 1 chạm qua Admin & Zalo 0355346135).'}</strong></li>
          </ol>
        </details>
      </div>

      <div class="panel-card">
        <h3>💳 Danh Sách Đơn Thanh Toán VietQR (${orders.length})</h3>
        ${
          orders.length === 0
            ? `<div style="text-align:center;padding:30px;color:var(--ink-500);font-weight:700;">Chưa có đơn thanh toán nào. Khi phụ huynh chọn gói 99k / 399k / 999k, đơn sẽ hiện ngay tại đây!</div>`
            : `<div class="admin-user-list">
                ${orders
                  .map(
                    (o) => `
                  <article class="admin-user-card ${o.status === 'reported' ? 'is-pending' : ''}">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="font-size:1.08rem;color:#7C3AED;">${escapeHtml(o.code)}</strong>
                        ${renderOrderBadge(o.status)}
                        <span class="pill pill-sun" style="font-size:0.76rem;">${escapeHtml(o.plan_name)} • ${Number(o.amount).toLocaleString('vi-VN')}đ</span>
                      </div>
                      <span style="font-size:0.8rem;color:var(--ink-500);font-weight:700;">Tạo: ${formatDateVN(o.created_at)}</span>
                    </div>
                    <div class="admin-user-meta">
                      <span>👤 <strong>${escapeHtml(o.user_name)}</strong></span>
                      <span>📧 ${escapeHtml(o.user_email)}</span>
                      ${o.user_phone ? `<span>📞 ${escapeHtml(o.user_phone)}</span>` : ''}
                      ${o.grant_until ? `<span>⚡ Đã mở tạm 24h</span>` : ''}
                    </div>
                    ${o.payer_note ? `<div style="font-size:0.84rem;color:#0369A1;font-weight:700;">💬 Ghi chú khách: ${escapeHtml(o.payer_note)}</div>` : ''}
                    ${
                      o.status !== 'paid'
                        ? `<div class="admin-btn-group" style="margin-top:6px;">
                            <button type="button" class="btn btn-success btn-sm" data-pay-resolve="approve" data-oid="${o.id}">
                              ✅ Xác Nhận Đã Thu ${Number(o.amount).toLocaleString('vi-VN')}đ &amp; Mở Khóa
                            </button>
                            ${
                              o.status !== 'rejected'
                                ? `<button type="button" class="btn btn-ghost btn-sm" data-pay-resolve="reject" data-oid="${o.id}">❌ Từ chối / Thu hồi</button>`
                                : ''
                            }
                          </div>`
                        : `<div style="font-size:0.84rem;color:#047857;font-weight:800;">✓ Đã kích hoạt ngày ${formatDateVN(o.paid_at)} ${o.provider_txn_id ? `(Mã GD: ${escapeHtml(o.provider_txn_id)})` : ''}</div>`
                    }
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </div>
    `;

    body.querySelectorAll('[data-set-pmode]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextMode = btn.dataset.setPmode;
        sound.playTap();
        try {
          await api.adminUpdateSettings({ payment_mode: nextMode });
          payData.payment_mode = nextMode;
          sound.playCorrect();
          callbacks.showToast(
            nextMode === 'instant24h'
              ? '⚡ Đã BẬT chế độ cho bé vào học luôn 24h sau khi báo đã chuyển khoản!'
              : '🛡️ Đã chuyển về chế độ duyệt qua Admin / Webhook SePay!',
            'success'
          );
          paintPaymentsTab(body);
        } catch (err) {
          callbacks.showToast(err.message, 'error');
        }
      });
    });

    body.querySelectorAll('[data-pay-resolve]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const oid = Number(btn.dataset.oid);
        const action = btn.dataset.payResolve;
        btn.disabled = true;
        try {
          const res = await api.adminResolvePayment(oid, { action });
          payData = { ...payData, stats: res.stats, orders: res.orders };
          sound.playCorrect();
          callbacks.showToast(
            action === 'approve'
              ? '🎉 Đã xác nhận thanh toán & tự động mở khóa đúng gói thời hạn cho bé!'
              : '🔒 Đã từ chối đơn & thu hồi quyền truy cập tạm thời (nếu có).',
            'success'
          );
          await loadAll();
        } catch (err) {
          sound.playRetry();
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  };

  /* -------------------- TAB 3: ONE-CLICK IMAGE UPLOAD CMS -------------------- */
  const paintMediaTab = (body) => {
    const coreSlots = [
      {
        slot: 'site_bg',
        title: '🌄 Ảnh Nền Bên Ngoài Trang Web',
        desc: 'Thay phông nền ngoài trang chủ & khu vực học (mặc định đang dùng nền hoạt hình cầu vồng – mây – hoa ngộ nghĩnh).',
      },
      {
        slot: 'cert_bg',
        title: '🏅 Ảnh Khung / Nền Phiếu Bé Ngoan',
        desc: 'Tự động lồng vào nền Phiếu Bé Ngoan khi bé hoàn thành trò chơi & khi tải ảnh PNG in tặng bé!',
      },
      {
        slot: 'payment_qr',
        title: '💳 Ảnh Mã VietQR Thanh Toán',
        desc: 'Thay ảnh mã QR dự phòng (mặc định đang dùng mã VietQR BIDV 2562236522 – THAN VAN DUNG của bạn).',
      },
    ];

    const renderSlotCard = (slot, title, desc, fallbackIcon = null) => {
      const url = siteMedia.get(slot);
      return `
        <article class="media-slot-card">
          <div class="media-slot-preview">
            ${
              url
                ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(title)}" />`
                : fallbackIcon
                  ? `<div class="media-slot-default">${renderIconSvg(fallbackIcon, 64)}<span>Mặc định hệ thống</span></div>`
                  : `<div class="media-slot-default"><span style="font-size:2rem;">✨</span><span>Đang dùng mẫu mặc định</span></div>`
            }
          </div>
          <div style="flex:1;">
            <strong style="font-size:0.98rem;color:var(--ink-900);display:block;">${escapeHtml(title)}</strong>
            <p style="font-size:0.8rem;color:var(--ink-500);margin:4px 0 10px;">${escapeHtml(desc)}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                📤 Chọn Ảnh Up Lên
                <input type="file" accept="image/png,image/jpeg,image/webp" data-upload-slot="${escapeHtml(slot)}" style="display:none;" />
              </label>
              ${url ? `<button type="button" class="btn btn-ghost btn-sm" data-reset-slot="${escapeHtml(slot)}">🔄 Về mặc định</button>` : ''}
            </div>
          </div>
        </article>
      `;
    };

    body.innerHTML = `
      <div class="panel-card" style="margin-bottom:20px;">
        <h3>🎨 Ảnh Nền Trang, Phiếu Bé Ngoan &amp; Mã QR (Chỉ Việc Chọn Ảnh Từ Máy / iPad!)</h3>
        <p style="font-size:0.88rem;color:var(--ink-500);margin-bottom:14px;">
          Hệ thống tự động nén tối ưu kích thước ảnh sắc nét và cập nhật lập tức trên toàn trang web!
        </p>
        <div class="media-cms-grid">
          ${coreSlots.map((s) => renderSlotCard(s.slot, s.title, s.desc)).join('')}
        </div>
      </div>

      <div class="panel-card">
        <h3>🃏 Ảnh Bìa Từng Thẻ Thế Giới Học Tập (${TOPICS.length} Thế Giới)</h3>
        <p style="font-size:0.88rem;color:var(--ink-500);margin-bottom:14px;">
          Muốn thay ảnh bìa của bất kỳ thẻ chủ đề nào, bạn chỉ cần bấm <strong>“📤 Chọn Ảnh Up Lên”</strong> ngay dưới thẻ đó!
        </p>
        <div class="media-cms-grid">
          ${TOPICS.map((t) =>
            renderSlotCard(`world_card:${t.id}`, `${t.emoji || '🌟'} ${t.shortTitle}`, t.title, t.icon)
          ).join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-upload-slot]').forEach((input) => {
      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const slot = input.dataset.uploadSlot;
        try {
          callbacks.showToast('⏳ Đang tối ưu và tải ảnh lên...', 'info');
          const blob = await compressImageFile(file, 1400);
          const res = await api.adminUploadMedia(slot, blob);
          siteMedia.setMap(res.media || {});
          sound.playCorrect();
          callbacks.showToast('✅ Đã cập nhật ảnh mới thành công!', 'success');
          paintMediaTab(body);
        } catch (err) {
          sound.playRetry();
          callbacks.showToast(err.message, 'error');
        } finally {
          input.value = '';
        }
      });
    });

    body.querySelectorAll('[data-reset-slot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slot = btn.dataset.resetSlot;
        btn.disabled = true;
        try {
          const res = await api.adminDeleteMedia(slot);
          siteMedia.setMap(res.media || {});
          sound.playTap();
          callbacks.showToast('🔄 Đã khôi phục ảnh mặc định!', 'success');
          paintMediaTab(body);
        } catch (err) {
          callbacks.showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });
  };

  await loadAll();
}
