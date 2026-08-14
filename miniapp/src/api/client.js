const API = '/api';
const TOKEN_KEY = 'bakery_token';
const REFRESH_KEY = 'bakery_refresh_token';
const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const isDevelopment = import.meta.env.DEV;
const asParam = query.get('as');
const isDirectPreview = !!asParam;

function getMaxWebApp() {
  return typeof window !== 'undefined' ? (window.WebApp || window.Max?.WebApp) : null;
}

function getHashParams() {
  return typeof window !== 'undefined'
    ? new URLSearchParams(window.location.hash.replace(/^#/, ''))
    : new URLSearchParams();
}

function hasMaxLaunchParams() {
  const hash = getHashParams();
  return hash.has('WebAppData') || hash.has('WebAppPlatform') || hash.has('WebAppVersion');
}

export function getMaxInitData() {
  return getMaxWebApp()?.initData || getHashParams().get('WebAppData') || '';
}

export function hasMaxContext() {
  if (getMaxInitData()) return true;
  if (typeof window === 'undefined') return false;
  return hasMaxLaunchParams();
}

function getInviteParam(initData = getMaxInitData()) {
  return query.get('invite')
    || query.get('WebAppStartParam')
    || getHashParams().get('WebAppStartParam')
    || getMaxWebApp()?.initDataUnsafe?.start_param
    || new URLSearchParams(initData).get('start_param')
    || null;
}

async function waitForMaxInitData(timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const initData = getMaxInitData();
    if (initData) return initData;
    try {
      getMaxWebApp()?.ready?.();
    } catch {
      // MAX bridge can appear late in mobile WebView.
    }
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  return getMaxInitData();
}

if (asParam) {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let token = localStorage.getItem(TOKEN_KEY) || null;
let refreshToken = localStorage.getItem(REFRESH_KEY) || null;
let authPromise = null;
let refreshPromise = null;
let maxSessionAuthenticated = false;

export class NeedsRegistration extends Error {
  constructor(maxUserId) {
    super('needs_registration');
    this.maxUserId = maxUserId;
  }
}

export function setAuth(accessToken, nextRefreshToken = refreshToken) {
  token = accessToken || null;
  refreshToken = nextRefreshToken || null;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
  else localStorage.removeItem(REFRESH_KEY);
}

export function clearAuth() {
  maxSessionAuthenticated = false;
  setAuth(null, null);
}

export function getToken() {
  return token;
}

async function maxLogin(initialInitData = '') {
  const initData = initialInitData || await waitForMaxInitData();
  if (!initData) throw new Error('MAX Bridge не передал initData');
  const res = await fetch(`${API}/auth/max`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData, inviteCode: getInviteParam(initData) })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && data.needsRegistration) throw new NeedsRegistration(data.maxUserId);
  if (!res.ok) {
    const error = new Error(data.error || 'MAX auth failed');
    error.code = data.code;
    throw error;
  }
  setAuth(data.accessToken, data.refreshToken);
  maxSessionAuthenticated = true;
  return data.accessToken;
}

async function devLogin() {
  const res = await fetch(`${API}/auth/dev`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ externalId: asParam || undefined })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 404 && data.needsRegistration) throw new NeedsRegistration(data.maxUserId);
  if (!res.ok) throw new Error(data.error || 'auth failed');
  setAuth(data.accessToken, data.refreshToken);
  return data.accessToken;
}

export async function ensureToken() {
  if (token && maxSessionAuthenticated) return token;
  if (!authPromise) {
    authPromise = (async () => {
      if (hasMaxContext() || hasMaxLaunchParams()) {
        const initData = await waitForMaxInitData();
        if (initData) return maxLogin(initData);
      }
      if (token) return token;
      if (!isDevelopment && !isDirectPreview) throw new Error('MAX_REQUIRED');
      return devLogin();
    })().finally(() => { authPromise = null; });
  }
  return authPromise;
}

async function refreshAccess() {
  if (!refreshToken) throw new Error('Нет refresh-токена');
  if (!refreshPromise) {
    refreshPromise = fetch(`${API}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken })
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'refresh failed');
      setAuth(data.accessToken, data.refreshToken);
      return data.accessToken;
    }).finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function register({ maxUserId, name, inn, description }) {
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      maxUserId,
      initData: getMaxInitData() || null,
      name,
      inn,
      description
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Не удалось отправить заявку');
  setAuth(data.accessToken, data.refreshToken);
  return data.client;
}

async function request(path, options = {}, retry = true) {
  await ensureToken();

  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if ((res.status === 401 || res.status === 403) && retry) {
    if (data.status === 'pending' || data.status === 'rejected') {
      const err = new Error(data.error || 'not_active');
      err.clientStatus = data.status;
      throw err;
    }
    try {
      await refreshAccess();
    } catch {
      clearAuth();
      await ensureToken();
    }
    return request(path, options, false);
  }

  if (res.status === 401 || res.status === 403) throw new Error(data.error || 'Auth failed');
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  auth: {
    register,
    logout: () => fetch(`${API}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ refreshToken })
    }).finally(() => clearAuth())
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
