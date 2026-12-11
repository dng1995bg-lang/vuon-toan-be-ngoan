/**
 * REST API Client for Cô Trang Kids backend.
 */

async function request(url, options = {}) {
  const opts = {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  };
  if (opts.body && typeof opts.body !== 'string') {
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

  // Admin Approval & Access Quota Management
  adminListUsers: () => request('/api/admin/users', { method: 'GET' }),
  adminUpdateAccess: (userId, payload) =>
    request(`/api/admin/users/${userId}/access`, { method: 'POST', body: payload }),
  adminDeleteUser: (userId) => request(`/api/admin/users/${userId}`, { method: 'DELETE' }),
};
