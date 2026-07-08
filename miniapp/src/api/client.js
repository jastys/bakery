const API = '/api';
const TOKEN_KEY = 'bakery_token';
const isTelegram = typeof window !== 'undefined' && !!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);

if (isTelegram) {
  localStorage.removeItem(TOKEN_KEY);
}

const asParam = !isTelegram && new URLSearchParams(window.location.search).get('as');
if (asParam) localStorage.removeItem(TOKEN_KEY);

let token = localStorage.getItem(TOKEN_KEY) || null;
let authPromise = null;

export class NeedsRegistration extends Error {
  constructor(maxUserId) {
    super('needs_registration');
    this.maxUserId = maxUserId;
  }
}

export function setAuth(t) {
  token = t;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getToken() {
  return token;
}

async function devLogin() {
  const res = await fetch(`${API}/auth/dev`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ externalId: asParam || undefined })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && data.needsRegistration) {
    throw new NeedsRegistration(data.maxUserId);
  }
  if (!res.ok) throw new Error(data.error || 'auth failed');
  setAuth(data.accessToken);
  return data.accessToken;
}

async function tgLogin() {
  const initData = window.Telegram.WebApp.initData;
  const res = await fetch(`${API}/auth/tg`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && data.needsRegistration) {
    throw new NeedsRegistration(data.maxUserId);
  }
  if (!res.ok) throw new Error(data.error || 'tg auth failed');
  setAuth(data.accessToken);
  return data.accessToken;
}

export async function ensureToken() {
  if (token) return token;
  if (!authPromise) {
    const login = isTelegram ? tgLogin : devLogin;
    authPromise = login().finally(() => { authPromise = null; });
  }
  return authPromise;
}

export async function register({ maxUserId, name, inn, description }) {
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxUserId, name, inn, description })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Не удалось отправить заявку');
  setAuth(data.accessToken);
  return data.client;
}

async function request(path, options = {}, retry = true) {
  if (!path.startsWith('/auth')) await ensureToken();

  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API}${path}`, { ...options, headers });

  if ((res.status === 401 || res.status === 403) && retry && !path.startsWith('/auth')) {
    const body = await res.clone().json().catch(() => ({}));
    if (body.status === 'pending' || body.status === 'rejected') {
      const err = new Error(body.error || 'not_active');
      err.clientStatus = body.status;
      throw err;
    }
    setAuth(null);
    await ensureToken();
    return request(path, options, false);
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error('Auth failed');
  }

  return res.json();
}

export const api = {
  auth: {
    register,
    link: (inn, maxUserId) => request('/auth/link', { method: 'POST', body: JSON.stringify({ inn, maxUserId }) })
  },
  catalog: {
    list: () => request('/catalog'),
    categories: () => request('/catalog/categories')
  },
  orders: {
    list: () => request('/orders'),
    get: (id) => request(`/orders/${id}`),
    create: (data) => request('/orders', { method: 'POST', body: JSON.stringify(data) })
  },
  promotions: {
    active: () => request('/promotions/active'),
    check: (items) => request('/promotions/check', { method: 'POST', body: JSON.stringify({ items }) })
  },
  profile: () => request('/auth/profile'),
  addresses: {
    list: () => request('/addresses'),
    create: (data) => request('/addresses', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => request('/addresses/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
    remove: (id) => request('/addresses/' + id, { method: 'DELETE' })
  },
  templates: {
    list: () => request('/templates'),
    create: (data) => request('/templates', { method: 'POST', body: JSON.stringify(data) }),
    remove: (id) => request('/templates/' + id, { method: 'DELETE' })
  }
};
