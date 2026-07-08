const BASE = '/api/manager';

let token = localStorage.getItem('manager_token');

export function setManagerAuth(t) {
  token = t;
  if (t) localStorage.setItem('manager_token', t);
  else localStorage.removeItem('manager_token');
}

export function getToken() {
  return token;
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (res.status === 401 || res.status === 403) {
    setManagerAuth(null);
    window.location.href = '/manager/login';
    throw new Error('Auth failed');
  }

  if (path.includes('/export')) return res;
  return res.json();
}

export const api = {
  auth: {
    login: (email, password) => request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    })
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
    }
  },
  products: {
    list: () => request('/products'),
    create: (data) => request('/products', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => request(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
  },
  clients: {
    list: () => request('/clients'),
    update: (id, data) => request(`/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    })
  },
  promotions: {
    list: () => request('/promotions'),
    create: (data) => request('/promotions', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
    update: (id, data) => request(`/promotions/${id}`, {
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
  sync: {
    status: () => request('/sync/status'),
    run: () => request('/sync/run', { method: 'POST' })
  }
};
