import axios from 'axios';

const TOKEN_KEY = 'vaultly_token';
export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const API_BASE = `${API_ORIGIN}/api`;

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* Storage may be blocked in private mode. The session still works in memory. */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const url = error.config?.url || '';
    const isAuthEndpoint = url.startsWith('/auth/login') || url.startsWith('/auth/register') || url.includes('/auth/change-password');
    if (status === 401 && !isAuthEndpoint && tokenStore.get() && ['AUTH_INVALID', 'SESSION_ENDED', 'AUTH_REQUIRED'].includes(code)) {
      window.dispatchEvent(new Event('vaultly:session-expired'));
    }
    return Promise.reject(error);
  }
);

export function apiUrl(path) {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ERR_NETWORK' || error?.message === 'Network Error') {
    return 'We could not reach the server. Check your connection and try again.';
  }
  if (error?.code === 'ECONNABORTED') return 'The request took too long. Please try again.';
  return error?.message || fallback;
}
