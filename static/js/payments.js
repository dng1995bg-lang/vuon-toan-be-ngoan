/**
 * VietQR BIDV Payment & Zalo 0355346135 Confirmation Flow for Cô Trang Kids v5.
 * Plans: 99k / 1 tháng • 399k / 1 năm • 999k / Vĩnh viễn
 */

import { api } from './api.js';
import { sound } from './audio.js';
import { escapeHtml } from './curriculum.js';

export const DEFAULT_PLANS = [
  {
    id: 'monthly',
    name: 'Gói 1 Tháng',
    price_label: '99.000đ',
    period_label: '/ 30 ngày',
    amount: 99000,
    badge: '🌟 Linh hoạt',
    perks: ['Trọn bộ 128 trò chơi (2–5 tuổi)', '6 Giọng AI đọc chậm + 5 nhạc nền', 'Phiếu Bé Ngoan in PNG sắc nét'],
  },
  {
    id: 'yearly',
    name: 'Gói 1 Năm',
    price_label: '399.000đ',
    period_label: '/ 365 ngày',
    amount: 399000,
    badge: '🔥 Tiết kiệm 66%',
    popular: true,
    perks: ['Chỉ ~33.000đ / tháng học trọn năm', 'Mở khóa toàn bộ iPad Vẽ, Lái Xe & Camera', 'Hỗ trợ nhiều hồ sơ bé trong gia đình'],
  },
  {
    id: 'lifetime',
    name: 'Gói Vĩnh Viễn',
    price_label: '999.000đ',
    period_label: 'trọn đời VIP',
    amount: 999000,
    badge: '👑 VIP Trọn Đời',
    perks: ['Thanh toán 1 lần — Học mãi mãi', 'Miễn phí mọi trò chơi & nhân vật mới', 'Ưu tiên hỗ trợ trực tiếp qua Zalo Cô Trang'],
  },
];

export function renderPricingSectionHtml() {
  return `
    <section class="pricing-showcase anim-pop" id="pricing-section">
      <div class="pricing-head">
        <span class="pill pill-sun">💳 Gói Học Toàn Diện • Quét Mã VietQR Kích Hoạt Nhanh</span>
        <h2>Chọn Gói Học Phù Hợp Cho Bé Yêu</h2>
        <p>Thanh toán trực tiếp qua mã <strong>VietQR BIDV (THAN VAN DUNG · 2562236522)</strong> &amp; xác nhận siêu tốc qua <strong>Zalo 0355346135</strong>.</p>
      </div>
      <div class="pricing-grid">
        ${DEFAULT_PLANS.map(
          (p) => `
          <article class="pricing-card ${p.popular ? 'is-popular' : ''}">
            <div class="pricing-badge">${p.badge}</div>
            <h3>${escapeHtml(p.name)}</h3>
            <div class="pricing-price">
              <strong>${escapeHtml(p.price_label)}</strong>
              <span>${escapeHtml(p.period_label)}</span>
            </div>
            <ul class="pricing-perks">
              ${p.perks.map((x) => `<li>✓ ${escapeHtml(x)}</li>`).join('')}
            </ul>
            <button type="button" class="btn ${p.popular ? 'btn-coral' : 'btn-primary'}" data-select-plan="${p.id}" style="width:100%;">
              🚀 Chọn ${escapeHtml(p.name)}
            </button>
          </article>`
        ).join('')}
      </div>
    </section>
  `;
}

export async function openPaymentCheckoutModal({
  initialPlan = 'yearly',
  initialOrder = null,
  checkoutToken = '',
  userEmail = '',
  userName = '',
  showToast,
  onInstantGranted = null,
}) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  let cfg;
  try {
    cfg = await api.getPaymentConfig();
  } catch {
    cfg = {
      plans: DEFAULT_PLANS,
      bank: {
        bank_name: 'BIDV - CN Kinh Bắc',
        account_no: '2562236522',
        account_name: 'THAN VAN DUNG',
        zalo_phone: '0355346135',
        zalo_url: 'https://zalo.me/0355346135',
        static_qr_url: '/images/vietqr-bidv.jpg',
      },
      payment_mode: 'strict',
    };
  }

  let selectedPlan = initialOrder?.plan || initialPlan || 'yearly';
  let order = initialOrder || null;

  let orderReqSeq = 0;
  let closed = false;

  // Returns the order, or null if a newer request superseded this one (or modal closed).
  const ensureOrder = async (planId) => {
    const mySeq = ++orderReqSeq;
    const res = await api.createPaymentOrder(planId, checkoutToken);
    if (mySeq !== orderReqSeq || closed) return null;
    selectedPlan = planId;
    order = res.order;
    if (res.config) cfg = res.config;
    return order;
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape' || e.key === 'Esc') close();
  };

  function close() {
    if (closed) return;
    closed = true;
    orderReqSeq++;
    document.removeEventListener('keydown', onKeyDown);
    modalRoot.innerHTML = '';
  }

  // Legacy offscreen-textarea copy: works on iOS Safari when the async Clipboard API is missing/blocked.
  const execCopy = (txt) => {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;font-size:16px;';
    document.body.appendChild(ta);
    let ok = false;
    try {
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, txt.length);
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  };

  const copyText = async (txt, msg) => {
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(txt);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) ok = execCopy(txt);
    if (showToast) {
      if (ok) showToast(msg, 'success');
      else showToast(`Hãy giữ chạm để sao chép: ${txt}`, 'info');
    }
    return ok;
  };

  const saveQr = async (src) => {
    try {
      const resp = await fetch(src);
      const blob = await resp.blob();
      const ext = blob.type.includes('jpeg') ? 'jpg' : 'png';
      const file = new File([blob], `vietqr-cotrang-kids.${ext}`, { type: blob.type || 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Mã VietQR Cô Trang Kids' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (showToast) showToast('💾 Đã tải mã QR! Mở app ngân hàng → Quét QR từ ảnh nhé.', 'success');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      window.open(src, '_blank', 'noopener');
      if (showToast) showToast('🖼️ Giữ chạm vào ảnh QR → “Lưu vào Ảnh” rồi nhập trong app ngân hàng nhé!', 'info');
    }
  };

  document.addEventListener('keydown', onKeyDown);

  const render = () => {
    const bank = cfg.bank;
    const planMeta = (cfg.plans || DEFAULT_PLANS).find((x) => x.id === selectedPlan) || DEFAULT_PLANS[1];
    const code = order?.code || 'CTK...';
    const amountFmt = Number(order?.amount || planMeta.amount).toLocaleString('vi-VN') + 'đ';
    const qrSrc = order?.vietqr_url || bank.static_qr_url;
    const zaloText = `Chào Cô Trang Kids! Mình vừa chuyển khoản ${amountFmt} (${planMeta.name}). Mã đơn: ${code}. Email tài khoản: ${userEmail || '(đã đăng ký)'}. Nhờ Cô kích hoạt giúp bé nhé!`;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pay-modal-bg">
        <div class="modal-box payment-modal-box" role="dialog" aria-modal="true" aria-label="Thanh toán VietQR Cô Trang Kids">
          <button type="button" class="modal-close" id="pay-modal-close" aria-label="Đóng">×</button>

          <div style="text-align:center;margin-bottom:14px;">
            <span class="pill pill-sun">💳 Thanh Toán VietQR Siêu Nhanh • BIDV</span>
            <h2 style="font-size:1.48rem;margin-top:6px;">Kích Hoạt Tài Khoản Cô Trang Kids</h2>
            ${userEmail ? `<p style="font-size:0.86rem;color:var(--ink-500);font-weight:700;">Tài khoản: <strong>${escapeHtml(userEmail)}</strong> ${userName ? `(${escapeHtml(userName)})` : ''}</p>` : ''}
          </div>

          <div class="pay-plan-tabs">
            ${(cfg.plans || DEFAULT_PLANS)
              .map(
                (p) => `
              <button type="button" class="pay-plan-tab ${p.id === selectedPlan ? 'active' : ''}" data-pay-plan="${p.id}">
                <strong>${escapeHtml(p.name)}</strong>
                <span>${escapeHtml(p.price_label)}</span>
              </button>`
              )
              .join('')}
          </div>

          <div class="pay-checkout-grid">
            <div class="pay-qr-col">
              <div class="pay-qr-frame">
                <img id="pay-qr-img" src="${escapeHtml(qrSrc)}" alt="Mã VietQR BIDV ${escapeHtml(bank.account_no)}" />
              </div>
              <div style="font-size:0.78rem;color:var(--ink-500);font-weight:700;margin-top:6px;">
                Quét bằng App Ngân hàng bất kỳ (tự điền sẵn số tiền &amp; mã đơn)
              </div>
              <a href="${escapeHtml(qrSrc)}" id="pay-qr-save" download="vietqr-cotrang-kids.png" class="btn btn-ghost btn-sm" style="margin-top:8px;display:inline-block;text-decoration:none;">💾 Lưu / Tải mã QR</a>
              <div style="font-size:0.74rem;color:var(--ink-500);font-weight:700;margin-top:4px;">
                📱 Đang dùng chính điện thoại này? Bấm “Lưu / Tải mã QR” (hoặc giữ chạm vào ảnh), rồi mở app BIDV / MB / VCB → Quét QR từ ảnh.
              </div>
            </div>

            <div class="pay-info-col">
              <div class="pay-info-row">
                <span>Ngân hàng</span>
                <strong>${escapeHtml(bank.bank_name)}</strong>
              </div>
              <div class="pay-info-row">
                <span>Chủ tài khoản</span>
                <strong>${escapeHtml(bank.account_name)}</strong>
              </div>
              <div class="pay-info-row">
                <span>Số tài khoản</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <strong style="color:var(--sky-600);font-size:1.08rem;">${escapeHtml(bank.account_no)}</strong>
                  <button type="button" class="btn btn-ghost btn-sm" id="copy-stk-btn" style="padding:4px 8px;font-size:0.74rem;">📋 Copy</button>
                </div>
              </div>
              <div class="pay-info-row">
                <span>Số tiền</span>
                <strong style="color:#E11D48;font-size:1.18rem;">${escapeHtml(amountFmt)}</strong>
              </div>
              <div class="pay-info-row is-highlight">
                <span>Nội dung CK (Bắt buộc)</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <strong style="color:#7C3AED;font-size:1.12rem;">${escapeHtml(code)}</strong>
                  <button type="button" class="btn btn-ghost btn-sm" id="copy-code-btn" style="padding:4px 8px;font-size:0.74rem;">📋 Copy</button>
                </div>
              </div>

              <div class="pay-mode-tip">
                ${
                  cfg.payment_mode === 'instant24h'
                    ? '⚡ <strong>Chế độ vào học ngay đang BẬT:</strong> Chuyển khoản xong bấm nút xanh bên dưới là bé được <strong>vào học ngay lập tức</strong> trong khi Cô Trang đối soát!'
                    : '🛡️ <strong>Duyệt siêu tốc:</strong> Bấm “Tôi đã chuyển khoản” và nhắn Zalo <strong>0355346135</strong> (hoặc hệ thống tự duyệt trong 3 giây nếu kết nối SePay) để mở khóa ngay!'
                }
              </div>

              <div id="pay-status-box"></div>

              <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;">
                <button type="button" class="btn btn-success" id="btn-report-paid" style="width:100%;">
                  ✅ Tôi Đã Chuyển Khoản Xong
                </button>
                <button type="button" class="btn btn-sky" id="btn-open-zalo" style="width:100%;">
                  💬 Copy Nội Dung &amp; Nhắn Zalo 0355346135
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Fallback to bundled static BIDV VietQR image if dynamic VietQR CDN is offline
    const qrImg = modalRoot.querySelector('#pay-qr-img');
    if (qrImg) {
      qrImg.addEventListener('error', () => {
        if (!qrImg.dataset.fallback) {
          qrImg.dataset.fallback = '1';
          qrImg.src = bank.static_qr_url || '/images/vietqr-bidv.jpg';
        }
      });
    }

    modalRoot.querySelector('#pay-modal-close')?.addEventListener('click', close);
    modalRoot.querySelector('#pay-modal-bg')?.addEventListener('click', (e) => {
      if (e.target.id === 'pay-modal-bg') close();
    });

    modalRoot.querySelectorAll('[data-pay-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextPlan = btn.dataset.payPlan;
        if (nextPlan === selectedPlan) return;
        sound.playTap();
        btn.disabled = true;
        try {
          const o = await ensureOrder(nextPlan);
          if (o && !closed) render();
        } catch (err) {
          if (closed) return;
          // Only surface the error if no newer request has taken over.
          if (showToast) showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    modalRoot.querySelector('#pay-qr-save')?.addEventListener('click', (e) => {
      e.preventDefault();
      saveQr(modalRoot.querySelector('#pay-qr-img')?.src || qrSrc);
    });

    modalRoot.querySelector('#copy-stk-btn')?.addEventListener('click', () => {
      copyText(bank.account_no, `📋 Đã copy số TK BIDV: ${bank.account_no}`);
    });
    modalRoot.querySelector('#copy-code-btn')?.addEventListener('click', () => {
      copyText(code, `📋 Đã copy nội dung chuyển khoản: ${code}`);
    });

    modalRoot.querySelector('#btn-open-zalo')?.addEventListener('click', () => {
      // Open synchronously inside the tap so iOS Safari doesn't block the popup,
      // then copy (the copy starts in the same tick; no await precedes window.open).
      window.open(bank.zalo_url || 'https://zalo.me/0355346135', '_blank', 'noopener');
      copyText(zaloText, '📋 Đã copy mẫu tin nhắn! Dán vào Zalo 0355346135 và gửi kèm ảnh chuyển khoản nhé!');
    });

    modalRoot.querySelector('#btn-report-paid')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '⏳ Đang gửi thông báo tới Cô Trang...';
      try {
        const res = await api.reportPaymentOrder(code, `Đã CK ${amountFmt} gói ${planMeta.name}`, checkoutToken);
        sound.playCorrect();
        const box = modalRoot.querySelector('#pay-status-box');
        if (box) {
          box.innerHTML = `<div class="pending-success-box" style="margin-top:8px;padding:12px;">
            <strong style="color:#047857;">${escapeHtml(res.message)}</strong>
          </div>`;
        }
        btn.textContent = '✓ Đã báo chuyển khoản';
        if (res.instant_granted && typeof onInstantGranted === 'function') {
          if (showToast) showToast('🎉 Đã kích hoạt cho bé vào học ngay!', 'success');
          setTimeout(() => {
            close();
            onInstantGranted();
          }, 1100);
        } else if (showToast) {
          showToast('📩 Đã báo chuyển khoản! Bấm nút Zalo 0355346135 để Cô Trang duyệt trong 1 phút nhé!', 'success');
        }
      } catch (err) {
        sound.playRetry();
        if (showToast) showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = '✅ Tôi Đã Chuyển Khoản Xong';
      }
    });
  };

  try {
    if (!order) {
      await ensureOrder(selectedPlan);
    }
    if (!closed) render();
  } catch (err) {
    close();
    if (showToast) showToast(err.message, 'error');
  }
}
