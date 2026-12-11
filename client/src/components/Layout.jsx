import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Stores from '../pages/Stores.jsx';

const STORE_KEY = 'expiryguard.store';
const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);

// managerOnly links are hidden from staff
const NAV = [
  { to: '/', label: 'Today', end: true },
  { to: '/sell', label: 'Sell' },
  { to: '/products', label: 'Products' },
  { to: '/stock/new', label: 'Add stock' },
  { to: '/import', label: 'Import', managerOnly: true },
  { to: '/reports', label: 'Reports', managerOnly: true },
  { to: '/notifications', label: 'Notifications' },
  { to: '/stores', label: 'Shops and team' },
];

export default function Layout() {
  const { user, signOut } = useAuth();
  const [stores, setStores] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [storeId, setStoreId] = useState(() => Number(localStorage.getItem(STORE_KEY)) || null);
  const [toast, setToast] = useState(null);
  const [unread, setUnread] = useState(0);

  const reloadStores = useCallback(async () => {
    try {
      const data = await api('/stores');
      setStores(data.stores);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    }
  }, []);

  useEffect(() => {
    reloadStores();
  }, [reloadStores]);

  const refreshUnread = useCallback(async () => {
    try {
      const data = await api('/notifications/unread-count');
      setUnread(data.unread);
    } catch {
      // not worth bothering anyone about, it tries again in a minute
    }
  }, []);

  useEffect(() => {
    refreshUnread();
    const timer = setInterval(refreshUnread, 60 * 1000);
    return () => clearInterval(timer);
  }, [refreshUnread]);

  const store = stores?.find((s) => s.id === storeId) || stores?.[0] || null;
  const canManage = store?.role === 'owner' || store?.role === 'manager';

  useEffect(() => {
    if (store) localStorage.setItem(STORE_KEY, String(store.id));
  }, [store]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message) => setToast({ message, id: Date.now() }), []);

  const context = { stores: stores || [], store, canManage, setStoreId, reloadStores, notify, refreshUnread };

  let main;
  if (loadError && !stores) main = <p className="error-text">{loadError}</p>;
  else if (!stores) main = <p className="muted">Loading your stores…</p>;
  else if (!store) main = <Stores firstRun />;
  else main = <Outlet key={store.id} />;

  return (
    <StoreContext.Provider value={context}>
      <div className="shell">
        <a className="skip-link" href="#main">Skip to content</a>
        <aside className="rail">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            ExpiryGuard
          </div>

          {stores && stores.length > 1 ? (
            <label className="store-switch">
              <span className="visually-hidden">Store</span>
              <select value={store?.id || ''} onChange={(e) => setStoreId(Number(e.target.value))}>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          ) : (
            store && <p className="store-name">{store.name}</p>
          )}

          {store && (
            <nav aria-label="Main">
              {NAV.filter((item) => canManage || !item.managerOnly).map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                  {item.label}
                  {item.to === '/notifications' && unread > 0 && (
                    <span className="badge" aria-label={`${unread} unread`}>{unread}</span>
                  )}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="rail-foot">
            <span>{user.name}</span>
            <button type="button" className="link-button" onClick={signOut}>Sign out</button>
          </div>
        </aside>

        <main id="main" className="main">{main}</main>
      </div>

      <div className="toast-region" role="status" aria-live="polite">
        {toast && <div key={toast.id} className="toast">{toast.message}</div>}
      </div>
    </StoreContext.Provider>
  );
}
