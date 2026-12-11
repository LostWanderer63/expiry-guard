import { createContext, useContext, useEffect, useState } from 'react';
import { api, clearToken, getToken, setToken } from './api.js';
import { turnOffPush } from './push.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => clearToken())
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    const onSignedOut = () => setUser(null);
    window.addEventListener('expiryguard:signed-out', onSignedOut);
    return () => window.removeEventListener('expiryguard:signed-out', onSignedOut);
  }, []);

  async function signIn(email, password) {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(data.token);
    setUser(data.user);
  }

  async function register(fields) {
    const data = await api('/auth/register', { method: 'POST', body: fields });
    setToken(data.token);
    setUser(data.user);
  }

  async function signOut() {
    // the next person on this device shouldn't get this person's alerts
    await turnOffPush().catch(() => {});
    // ends the session on the server too, so a copied token stops working
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    clearToken();
    localStorage.removeItem('expiryguard.store');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, ready, signIn, register, signOut }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
