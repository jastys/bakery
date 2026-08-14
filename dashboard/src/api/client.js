const BASE = '/api/manager';

let token = localStorage.getItem('manager_token');

export function setManagerAuth(t, manager = null) {
  token = t;
  if (t) {
    localStorage.setItem('manager_token', t);
    if (manager) localStorage.setItem('manager_profile', JSON.stringify(manager));
  } else {
    localStorage.removeItem('manager_token');
    localStorage.removeItem('manager_profile');
  }
}

export function getToken() {
  return token;
}

async function request(path, options = {}) {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = { ...(isFormData ? {} : { 'Content-Type': 'application/json' }), ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const isExport = path.includes('/export') || path.endsWith('/xml');

  if (res.status === 401) {
    const data = await res.json().catch(() => ({}));
    if (path !== '/auth/login') {
      setManagerAuth(null);
      window.location.href = '/manager/login';
    }
    throw new Error(data.error || 'Auth failed');
  }

  if (!res.ok) {
    const data = isExport ? {} : await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  if (isExport) return res;
  return res.json();
}

export const api = {
  auth: {
    login: (email, password) => request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    }),
    me: () => request('/auth/me')
  },
  orders: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/orders${qs ? '?' + qs : ''}`);
    },
    update: (id, data) => request(`/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
    exportExcel: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/orders/export${qs ? '?' + qs : ''}`);
    },
    exportOneExcel: (id) => request(`/orders/${id}/export`),
    exportXml: (id) => request(`/orders/${id}/xml`)
  },
  products: {
    list: () => request('/products'),
    create: (data) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => request(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  },
  clients: {
    list: () => request('/clients'),
    create: (data) => request('/clients', { method: 'POST', body: JSON.stringify(data) }),
    importList: (file, data = {}) => {
      const form = new FormData();
      form.append('file', file);
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') form.append(key, String(value));
      });
      return request('/upload/clients', { method: 'POST', body: form });
    },
    remove: (id) => request(`/clients/${id}`, { method: 'DELETE' }),
    addresses: (id) => request(`/clients/${id}/addresses`),
    createAddress: (id, data) => request(`/clients/${id}/addresses`, { method: 'POST', body: JSON.stringify(data) }),
    updateAddress: (clientId, addressId, data) => request(`/clients/${clientId}/addresses/${addressId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
    removeAddress: (clientId, addressId) => request(`/clients/${clientId}/addresses/${addressId}`, { method: 'DELETE' }),
    users: (id) => request(`/clients/${id}/users`),
    updateUser: (clientId, userId, data) => request(`/clients/${clientId}/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
    removeUser: (clientId, userId) => request(`/clients/${clientId}/users/${userId}`, { method: 'DELETE' }),
    priceTemplates: () => request('/price-templates'),
    invites: (id) => request(`/clients/${id}/invites`),
    createInvite: (id, data = {}) => request(`/clients/${id}/invites`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
    revokeInvite: (clientId, inviteId) => request(`/clients/${clientId}/invites/${inviteId}`, { method: 'DELETE' }),
    update: (id, data) => request(`/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
  },
  managers: {
    list: () => request('/managers'),
    create: (data) => request('/managers', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => request('/managers/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id) => request('/managers/' + id, { method: 'DELETE' })
  },
  companies: {
    list: () => request('/companies'),
    create: (data) => request('/companies', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => request('/companies/' + id, { method: 'PATCH', body: JSON.stringify(data) })
  },
  sync: {
    status: () => request('/sync/status'),
    run: () => request('/sync/run', { method: 'POST' })
  }
};
