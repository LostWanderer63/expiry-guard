import { useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../components/Layout.jsx';
import Team from '../components/Team.jsx';

const ROLE_NAMES = { owner: 'Owner', manager: 'Manager', staff: 'Staff' };

const BLANK = { name: '', type: 'grocery', address: '', alertDays: 7, alertEmail: '', whatsappNumber: '', currency: 'INR' };

// empty strings instead of nulls so the inputs stay controlled
function startingFields(initial = {}) {
  return {
    ...BLANK,
    ...initial,
    address: initial.address || '',
    alertEmail: initial.alertEmail || '',
    whatsappNumber: initial.whatsappNumber ? `+${initial.whatsappNumber}` : '',
  };
}

function StoreForm({ initial, submitLabel, busyLabel, onSubmit }) {
  const [fields, setFields] = useState(() => startingFields(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit({ ...fields, alertDays: Number(fields.alertDays) });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card-form" onSubmit={submit}>
      <div className="field-row">
        <label className="field grow">
          <span>Shop name</span>
          <input required value={fields.name} onChange={set('name')} />
        </label>
        <label className="field">
          <span>Type</span>
          <select value={fields.type} onChange={set('type')}>
            <option value="grocery">Grocery</option>
            <option value="supermarket">Supermarket</option>
            <option value="pharmacy">Pharmacy</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>
      <label className="field">
        <span>Address</span>
        <input value={fields.address} onChange={set('address')} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Days of warning</span>
          <input type="number" min="1" max="90" required value={fields.alertDays} onChange={set('alertDays')} />
        </label>
        <label className="field">
          <span>Currency</span>
          <input value={fields.currency} onChange={set('currency')} maxLength={3} required pattern="[A-Za-z]{3}" title="Three-letter code, like INR or USD" />
        </label>
      </div>
      <div className="field-row">
        <label className="field grow">
          <span>Email daily alerts to</span>
          <input type="email" value={fields.alertEmail} onChange={set('alertEmail')} placeholder="Your login email" />
        </label>
        <label className="field grow">
          <span>WhatsApp daily alerts to</span>
          <input type="tel" autoComplete="tel" value={fields.whatsappNumber} onChange={set('whatsappNumber')} placeholder="+91 98765 43210" />
        </label>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? busyLabel : submitLabel}</button>
    </form>
  );
}

export default function Stores({ firstRun = false }) {
  const { stores, store: current, setStoreId, reloadStores, notify } = useStore();
  const [adding, setAdding] = useState(firstRun);
  const [alertResult, setAlertResult] = useState({});

  async function create(fields) {
    const { store } = await api('/stores', { method: 'POST', body: fields });
    await reloadStores();
    setStoreId(store.id);
    setAdding(false);
    notify(`Added ${store.name}`);
  }

  async function update(store, fields) {
    await api(`/stores/${store.id}`, { method: 'PATCH', body: fields });
    await reloadStores();
    notify(`Saved ${fields.name}`);
  }

  async function remove(store) {
    const typed = window.prompt(
      `This deletes ${store.name} and all its products, batches and history. It can’t be undone.\n\nType the shop name to confirm.`
    );
    if (typed === null) return;
    if (typed.trim() !== store.name) {
      notify('The name didn’t match, so nothing was deleted.');
      return;
    }
    await api(`/stores/${store.id}`, { method: 'DELETE' });
    await reloadStores();
    notify(`Deleted ${store.name}`);
  }

  async function sendAlert(store) {
    setAlertResult({ ...alertResult, [store.id]: 'Sending…' });
    try {
      const result = await api(`/stores/${store.id}/alerts/send`, { method: 'POST' });
      setAlertResult((r) => ({ ...r, [store.id]: result.message }));
    } catch (err) {
      setAlertResult((r) => ({ ...r, [store.id]: err.message }));
    }
  }

  if (firstRun) {
    return (
      <div className="page narrow">
        <header className="page-head">
          <h1>Set up your shop</h1>
          <p className="muted">Add a shop to start tracking stock. You can add more shops later and switch between them.</p>
        </header>
        <StoreForm submitLabel="Add shop" busyLabel="Adding…" onSubmit={create} />
      </div>
    );
  }

  return (
    <div className="page narrow">
      <header className="page-head row">
        <h1>Shops and team</h1>
        {!adding && <button type="button" className="button secondary" onClick={() => setAdding(true)}>Add a shop</button>}
      </header>

      <p className="muted">
        Each shop has its own stock and team. Every morning ExpiryGuard emails the owner a list of anything past its date
        or inside the warning window, and sends a WhatsApp message too if the shop has a number. Everyone on the team gets
        a notification, and phone alerts can be turned on from the Notifications page.
      </p>

      {adding && (
        <section aria-labelledby="new-store">
          <h2 id="new-store">New shop</h2>
          <StoreForm submitLabel="Add shop" busyLabel="Adding…" onSubmit={create} />
          <button type="button" className="link-button" onClick={() => setAdding(false)}>Cancel</button>
        </section>
      )}

      {stores.map((store) => (
        <section key={store.id} className="store-block" aria-labelledby={`store-${store.id}`}>
          <div className="section-head">
            <h2 id={`store-${store.id}`}>
              {store.name}
              {store.id === current?.id && <span className="pill">Open now</span>}
            </h2>
            {store.id !== current?.id && (
              <button type="button" className="link-button" onClick={() => setStoreId(store.id)}>Switch to this shop</button>
            )}
          </div>
          {store.role === 'owner' ? (
            <StoreForm initial={store} submitLabel="Save changes" busyLabel="Saving…" onSubmit={(fields) => update(store, fields)} />
          ) : (
            <p className="muted">
              You’re {ROLE_NAMES[store.role].toLowerCase()} here. Only the owner can change this shop’s settings.
            </p>
          )}
          {store.role !== 'staff' && (
            <div className="store-tools">
              <button type="button" className="button secondary" onClick={() => sendAlert(store)}>Send today’s alert now</button>
              {alertResult[store.id] && <span className="muted" role="status">{alertResult[store.id]}</span>}
              {store.role === 'owner' && (
                <button type="button" className="button ghost danger-text" onClick={() => remove(store).catch((e) => notify(e.message))}>
                  Delete shop
                </button>
              )}
            </div>
          )}
          {store.role === 'owner' && <Team store={store} notify={notify} />}
        </section>
      ))}
    </div>
  );
}
