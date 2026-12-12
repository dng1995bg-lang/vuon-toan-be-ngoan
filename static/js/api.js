/**
 * REST API Client for Cô Trang Kids v5 backend.
 */

async function request(url, options = {}) {
  const { headers: extraHeaders, ...restOptions } = options;
  const opts = {
    credentials: 'same-origin',
    ...restOptions,
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
  };
  if (opts.body && typeof opts.body !== 'string' && !(opts.body instanceof Blob)) {
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(url, opts);
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi máy chủ (${res.status})`);
    err.status = res.status;
    err.code = data.code || '';
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  me: () => request('/api/auth/me', { method: 'GET' }),
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password } }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: {} }),

  listChildren: () => request('/api/children', { method: 'GET' }),
  createChild: (payload) => request('/api/children', { method: 'POST', body: payload }),
  updateChild: (childId, payload) => request(`/api/children/${childId}`, { method: 'PUT', body: payload }),
  deleteChild: (childId) => request(`/api/children/${childId}`, { method: 'DELETE' }),

  getChildDashboard: (childId) => request(`/api/children/${childId}/dashboard`, { method: 'GET' }),
  recordSession: (childId, payload) =>
    request(`/api/children/${childId}/sessions`, { method: 'POST', body: payload }),
  createCertificate: (childId, payload) =>
    request(`/api/children/${childId}/certificates`, { method: 'POST', body: payload }),
  updateCertificate: (certId, payload) =>
    request(`/api/certificates/${certId}`, { method: 'PUT', body: payload }),

  // Payments (VietQR BIDV + Zalo + SePay/Casso Webhook)
  getPaymentConfig: () => request('/api/payments/config', { method: 'GET' }),
  createPaymentOrder: (plan, checkoutToken = '') =>
    request('/api/payments/orders', {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { plan, checkout_token: checkoutToken || undefined },
    }),
  reportPaymentOrder: (code, note = '', checkoutToken = '') =>
    request(`/api/payments/orders/${encodeURIComponent(code)}/report`, {
      method: 'POST',
      headers: checkoutToken ? { 'X-Checkout-Token': checkoutToken } : {},
      body: { note, checkout_token: checkoutToken || undefined },
    }),

  // Admin Approval, Payments & Settings
  adminListUsers: () => request('/api/admin/users', { method: 'GET' }),
  adminUpdateAccess: (userId, payload) =>
    request(`/api/admin/users/${userId}/access`, { method: 'POST', body: payload }),
  adminDeleteUser: (userId) => request(`/api/admin/users/${userId}`, { method: 'DELETE' }),

  adminListPayments: () => request('/api/admin/payments', { method: 'GET' }),
  adminResolvePayment: (orderId, payload) =>
    request(`/api/admin/payments/${orderId}/resolve`, { method: 'POST', body: payload }),
  adminUpdateSettings: (payload) =>
    request('/api/admin/settings', { method: 'POST', body: payload }),

  // Site Media CMS (Background, Certificate Frame, World Cards, Custom QR)
  getSiteMedia: () => request('/api/site-media', { method: 'GET' }),
  adminUploadMedia: async (slot, blob) => {
    const res = await fetch(`/api/admin/media/${encodeURIComponent(slot)}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': blob.type || 'image/webp' },
      body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Lỗi tải ảnh (${res.status})`);
    return data;
  },
  adminDeleteMedia: (slot) =>
    request(`/api/admin/media/${encodeURIComponent(slot)}`, { method: 'DELETE' }),
};
