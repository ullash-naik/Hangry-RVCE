/* Hangry RVCE - Authentication & API Client (Isolated Student & Canteen Sessions) */

const Auth = (() => {
  const CUST_TOKEN_KEY = 'hg_customer_token';
  const CUST_USER_KEY = 'hg_customer_user';
  const CANT_TOKEN_KEY = 'hg_canteen_token';
  const CANT_USER_KEY = 'hg_canteen_user';

  function isServerMode() {
    return true;
  }

  function getApiBase() {
    return (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ? ''
      : 'http://127.0.0.1:8080';
  }

  function getCustomerToken() {
    try { return localStorage.getItem(CUST_TOKEN_KEY); } catch { return null; }
  }

  function getCustomerUser() {
    try {
      const raw = localStorage.getItem(CUST_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function setCustomerSession(token, user) {
    try {
      localStorage.setItem(CUST_TOKEN_KEY, token);
      localStorage.setItem(CUST_USER_KEY, JSON.stringify(user));
    } catch {}
  }

  function clearCustomerSession() {
    try {
      localStorage.removeItem(CUST_TOKEN_KEY);
      localStorage.removeItem(CUST_USER_KEY);
    } catch {}
  }

  function getCanteenToken() {
    try { return localStorage.getItem(CANT_TOKEN_KEY); } catch { return null; }
  }

  function getCanteenUser() {
    try {
      const raw = localStorage.getItem(CANT_USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function setCanteenSession(token, user) {
    try {
      localStorage.setItem(CANT_TOKEN_KEY, token);
      localStorage.setItem(CANT_USER_KEY, JSON.stringify(user));
    } catch {}
  }

  function clearCanteenSession() {
    try {
      localStorage.removeItem(CANT_TOKEN_KEY);
      localStorage.removeItem(CANT_USER_KEY);
    } catch {}
  }

  async function apiFetch(url, options = {}, roleType = 'customer') {
    const token = roleType === 'canteen' ? getCanteenToken() : getCustomerToken();
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      options.headers || {}
    );
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let res;
    try {
      res = await fetch(`${getApiBase()}${url}`, {
        ...options,
        headers,
      });
    } catch {
      throw new Error('Cannot connect to Hangry Server. Please double-click start.bat in your Hangry-RVCE folder to start the server, then try again.');
    }

    let data = {};
    try {
      data = await res.json();
    } catch {}

    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function verifyCustomer() {
    if (!isServerMode() || !getCustomerToken()) return null;
    try {
      const data = await apiFetch('/api/auth/me', { method: 'GET' }, 'customer');
      if (data.user && data.user.role === 'customer') {
        setCustomerSession(getCustomerToken(), data.user);
        return data.user;
      }
      clearCustomerSession();
      return null;
    } catch {
      clearCustomerSession();
      return null;
    }
  }

  async function verifyCanteen() {
    if (!isServerMode() || !getCanteenToken()) return null;
    try {
      const data = await apiFetch('/api/auth/me', { method: 'GET' }, 'canteen');
      if (data.user && data.user.role === 'canteen_owner') {
        setCanteenSession(getCanteenToken(), data.user);
        return data.user;
      }
      clearCanteenSession();
      return null;
    } catch {
      clearCanteenSession();
      return null;
    }
  }

  async function logoutCustomer() {
    try {
      if (isServerMode() && getCustomerToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST' }, 'customer');
      }
    } catch {}
    clearCustomerSession();
  }

  async function logoutCanteen() {
    try {
      if (isServerMode() && getCanteenToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST' }, 'canteen');
      }
    } catch {}
    clearCanteenSession();
  }

  return {
    isServerMode,
    getCustomerToken,
    getCustomerUser,
    setCustomerSession,
    clearCustomerSession,
    getCanteenToken,
    getCanteenUser,
    setCanteenSession,
    clearCanteenSession,
    apiFetch,
    verifyCustomer,
    verifyCanteen,
    logoutCustomer,
    logoutCanteen,
  };
})();
