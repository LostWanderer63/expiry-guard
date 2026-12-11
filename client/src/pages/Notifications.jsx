import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { dateTime } from '../format.js';
import { useStore } from '../components/Layout.jsx';
import PushToggle from '../components/PushToggle.jsx';

export default function Notifications() {
  const navigate = useNavigate();
  const { stores, store, setStoreId, refreshUnread, notify } = useStore();
  const { data, error, reload } = useFetch('/notifications');
  const showStoreName = stores.length > 1;

  async function open(n) {
    try {
      if (!n.read) await api(`/notifications/${n.id}/read`, { method: 'POST' });
      refreshUnread();
      if (n.storeId !== store.id) setStoreId(n.storeId);
      navigate(`/products/${n.productId}`);
    } catch (err) {
      notify(err.message);
    }
  }

  async function markAllRead() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      refreshUnread();
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  const list = data?.notifications || [];
  const hasUnread = list.some((n) => !n.read);

  return (
    <div className="page narrow">
      <header className="page-head row">
        <div>
          <h1>Notifications</h1>
          <p className="muted">Stock that has started to expire or has passed its date. Checked every morning.</p>
        </div>
        {hasUnread && <button type="button" className="button secondary" onClick={markAllRead}>Mark all as read</button>}
      </header>

      <PushToggle notify={notify} />

      {error && <p className="error-text">{error}</p>}
      {data && list.length === 0 && (
        <div className="empty"><p>Nothing yet. You’ll see stock here when it gets close to its date.</p></div>
      )}

      {list.length > 0 && (
        <ul className="notice-list">
          {list.map((n) => (
            <li key={n.id}>
              <button type="button" className={`notice${n.read ? '' : ' is-unread'}`} onClick={() => open(n)}>
                <span className={`notice-kind kind-${n.kind}`}>{n.kind === 'expired' ? 'Past date' : 'Expiring'}</span>
                <span className="notice-text">
                  {n.message}
                  <small className="muted">
                    {dateTime(n.createdAt)}
                    {showStoreName && `, ${n.storeName}`}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
