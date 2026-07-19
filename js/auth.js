/**
 * auth.js — JWT authentication helpers
 *
 * Token stored in:
 *   1. localStorage['token']  (primary)
 *   2. document.cookie "Authorization=<token>"  (interop with original app)
 *
 * User info stored in localStorage['user'] (JSON)
 */

const Auth = {
  // ---- Token management ----
  getToken() {
    return localStorage.getItem('token') || this._getCookie('Authorization');
  },

  setToken(token) {
    localStorage.setItem('token', token);
    // Also set as cookie (expires in 7 days)
    const exp = new Date(Date.now() + 7 * 86400 * 1000).toUTCString();
    document.cookie = `Authorization=${token}; expires=${exp}; path=/; SameSite=Lax`;
  },

  removeToken() {
    localStorage.removeItem('token');
    document.cookie = 'Authorization=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
  },

  // ---- User info ----
  getUser() {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
  },

  setUser(user) {
    localStorage.setItem('user', JSON.stringify(user));
  },

  removeUser() {
    localStorage.removeItem('user');
  },

  // ---- Auth state ----
  isLoggedIn() {
    const token = this.getToken();
    if (!token) return false;
    // Check expiry if JWT
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload.exp * 1000 > Date.now();
    } catch {
      return !!token; // If not a JWT, just check presence
    }
  },

  // ---- Login / Register ----
  async login(username, password) {
    const url = getServerUrl();
    const res = await fetch(`${url}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Login failed');
    }
    const data = await res.json();
    const token = data.access_token || data.token;
    if (!token) throw new Error('No token in response');
    this.setToken(token);

    // Decode user info from JWT payload
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      this.setUser({ id: payload.sub, username: payload.username || username, role: payload.role });
    } catch {
      this.setUser({ username });
    }
    return token;
  },

  async register(username, password) {
    const url = getServerUrl();
    const res = await fetch(`${url}/user/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Registration failed');
    }
    return res.json();
  },

  logout() {
    this.removeToken();
    this.removeUser();
  },

  // ---- Auth header ----
  authHeader() {
    const token = this.getToken();
    if (!token) return {};
    return { Authorization: 'Bearer ' + token };
  },

  // ---- Cookie helper ----
  _getCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  },

  // ---- Redirect to login if not authenticated ----
  requireLogin(redirectBack = true) {
    if (!this.isLoggedIn()) {
      const back = redirectBack ? '?next=' + encodeURIComponent(location.pathname + location.search) : '';
      location.href = 'login.html' + back;
      return false;
    }
    return true;
  },
};

/* ---- Server URL ---- */
function getServerUrl() {
  return localStorage.getItem('serverUrl') || 'http://localhost:3000';
}
