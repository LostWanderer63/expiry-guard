import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { ACTION_LABELS, dateTime, money, shortDate, todayISO } from '../format.js';
import { useStore } from '../components/Layout.jsx';
import DaysTag from '../components/DaysTag.jsx';
import ActionDialog from '../components/ActionDialog.jsx';

function ProductForm({ product, onSaved }) {
  const [fields, setFields] = useState({
    name: product.name,
    category: product.category || '',
    barcode: product.barcode || '',
    costPrice: product.costPrice ?? '',
    sellPrice: product.sellPrice ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/products/${product.id}`, { method: 'PATCH', body: fields });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card-form" onSubmit={save}>
      <div className="field-row">
        <label className="field grow">
          <span>Name</span>
          <input required value={fields.name} onChange={set('name')} />
        </label>
        <label className="field">
          <span>Category</span>
          <input value={fields.category} onChange={set('category')} />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>Cost price</span>
          <input type="number" min="0" step="0.01" value={fields.costPrice} onChange={set('costPrice')} />
        </label>
        <label className="field">
          <span>Selling price</span>
          <input type="number" min="0" step="0.01" value={fields.sellPrice} onChange={set('sellPrice')} />
        </label>
        <label className="field">
          <span>Barcode</span>
          <input value={fields.barcode} onChange={set('barcode')} />
        </label>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</button>
    </form>
  );
}

function NewBatchForm({ productId, onAdded }) {
  const [fields, setFields] = useState({ batchNumber: '', quantity: '', expiryDate: '', receivedDate: todayISO() });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });

  async function add(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/products/${productId}/batches`, {
        method: 'POST',
        body: { ...fields, quantity: Number(fields.quantity) },
      });
      setFields({ batchNumber: '', quantity: '', expiryDate: '', receivedDate: todayISO() });
      onAdded(`Added batch ${fields.batchNumber}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card-form" onSubmit={add}>
      <div className="field-row">
        <label className="field">
          <span>Batch number</span>
          <input required value={fields.batchNumber} onChange={set('batchNumber')} />
        </label>
        <label className="field">
          <span>Quantity</span>
          <input type="number" min="1" step="1" required value={fields.quantity} onChange={set('quantity')} />
        </label>
        <label className="field">
          <span>Expiry date</span>
          <input type="date" required value={fields.expiryDate} onChange={set('expiryDate')} />
        </label>
        <label className="field">
          <span>Received</span>
          <input type="date" value={fields.receivedDate} onChange={set('receivedDate')} />
        </label>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Adding…' : 'Add batch'}</button>
    </form>
  );
}

function BatchRow({ batch, currency, canManage, onAct, onChanged, onError }) {
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState({});
  const empty = batch.quantity === 0;

  function startEdit() {
    setFields({ batchNumber: batch.batchNumber, quantity: String(batch.quantity), expiryDate: batch.expiryDate });
    setEditing(true);
  }

  async function save() {
    try {
      await api(`/batches/${batch.id}`, { method: 'PATCH', body: { ...fields, quantity: Number(fields.quantity) } });
      setEditing(false);
      onChanged(`Updated batch ${fields.batchNumber}`);
    } catch (err) {
      onError(err.message);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete batch ${batch.batchNumber}? Use this only for a batch entered by mistake.`)) return;
    try {
      await api(`/batches/${batch.id}`, { method: 'DELETE' });
      onChanged(`Deleted batch ${batch.batchNumber}`);
    } catch (err) {
      onError(err.message);
    }
  }

  if (editing) {
    const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });
    return (
      <tr>
        <td colSpan={2}>
          <label className="field compact">
            <span>Batch number</span>
            <input value={fields.batchNumber} onChange={set('batchNumber')} />
          </label>
        </td>
        <td>
          <label className="field compact">
            <span>Counted on shelf</span>
            <input type="number" min="0" step="1" value={fields.quantity} onChange={set('quantity')} />
          </label>
        </td>
        <td>
          <label className="field compact">
            <span>Expiry date</span>
            <input type="date" value={fields.expiryDate} onChange={set('expiryDate')} />
          </label>
        </td>
        <td className="row-actions" colSpan={2}>
          <button type="button" className="button primary" onClick={save}>Save</button>
          <button type="button" className="button ghost" onClick={() => setEditing(false)}>Cancel</button>
        </td>
      </tr>
    );
  }

  return (
    <tr className={empty ? 'is-empty' : ''}>
      <td>{empty ? <span className="muted small">Sold out</span> : <DaysTag days={batch.daysLeft} status={batch.status} />}</td>
      <td>{batch.batchNumber}</td>
      <td className="num">{batch.quantity} <span className="muted">of {batch.initialQuantity}</span></td>
      <td>{shortDate(batch.expiryDate)}</td>
      <td className="num">{money(batch.value, currency)}</td>
      <td className="row-actions">
        {!empty && <button type="button" className="button secondary" onClick={() => onAct(batch)}>Record</button>}
        {canManage && (
          <>
            <button type="button" className="button ghost" onClick={startEdit}>Edit</button>
            <button type="button" className="button ghost" onClick={remove} aria-label={`Delete batch ${batch.batchNumber}`}>Delete</button>
          </>
        )}
      </td>
    </tr>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify, canManage, refreshUnread } = useStore();
  const { data, error, reload } = useFetch(`/products/${id}`);
  const [editing, setEditing] = useState(false);
  const [acting, setActing] = useState(null);
  const [showEmpty, setShowEmpty] = useState(false);

  if (error && !data) {
    return (
      <div className="page">
        <p className="error-text">{error}</p>
        <Link to="/products">Back to products</Link>
      </div>
    );
  }
  if (!data) return <p className="muted">Loading…</p>;

  const { product, batches, actions, store } = data;
  const currency = store.currency;
  const visibleBatches = showEmpty ? batches : batches.filter((b) => b.quantity > 0);
  const hiddenCount = batches.length - visibleBatches.length;
  const changed = (message) => {
    notify(message);
    reload();
    refreshUnread();
  };

  async function removeProduct() {
    if (!window.confirm(`Remove ${product.name}? Its sales and loss history stays in your reports.`)) return;
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      notify(`Removed ${product.name}`);
      navigate('/products');
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div className="page">
      <Link to="/products" className="back-link">Back to products</Link>
      <header className="page-head row">
        <div>
          <h1>{product.name}</h1>
          <p className="muted">
            {[product.category, product.sellPrice != null && `sells at ${money(product.sellPrice, currency)}`, product.costPrice != null && `costs ${money(product.costPrice, currency)}`]
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
        {canManage && (
          <div className="head-actions">
            <button type="button" className="button secondary" onClick={() => setEditing(!editing)} aria-expanded={editing}>
              {editing ? 'Close' : 'Edit details'}
            </button>
            <button type="button" className="button ghost" onClick={removeProduct}>Remove product</button>
          </div>
        )}
      </header>

      {editing && (
        <ProductForm
          product={product}
          onSaved={() => {
            setEditing(false);
            changed('Saved product details');
          }}
        />
      )}

      <section aria-labelledby="batches-title">
        <div className="section-head">
          <h2 id="batches-title">Batches</h2>
          {hiddenCount > 0 && (
            <button type="button" className="link-button" onClick={() => setShowEmpty(true)}>
              Show {hiddenCount} sold-out
            </button>
          )}
        </div>
        {visibleBatches.length === 0 ? (
          <p className="muted">No stock on the shelf. Add a batch below when the next delivery comes in.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Expiry</th>
                  <th scope="col">Batch</th>
                  <th scope="col" className="num">On shelf</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="num">Value at cost</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleBatches.map((b) => (
                  <BatchRow key={b.id} batch={b} currency={currency} canManage={canManage} onAct={setActing} onChanged={changed} onError={notify} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3>Add a batch</h3>
        <NewBatchForm productId={product.id} onAdded={changed} />
      </section>

      <section aria-labelledby="history-title">
        <h2 id="history-title">History</h2>
        {actions.length === 0 ? (
          <p className="muted">Nothing recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">What</th>
                  <th scope="col">Batch</th>
                  <th scope="col" className="num">Qty</th>
                  <th scope="col" className="num">Loss</th>
                  <th scope="col">Note</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((a) => (
                  <tr key={a.id}>
                    <td>{dateTime(a.createdAt)}</td>
                    <td>{ACTION_LABELS[a.type]}{a.type === 'discounted' && ` (${a.discountPercent}% off)`}</td>
                    <td>{a.batch?.batchNumber}</td>
                    <td className="num">{a.quantity}</td>
                    <td className="num">{a.lossAmount > 0 ? money(a.lossAmount, currency) : ''}</td>
                    <td className="muted">{a.note}</td>
                    <td className="muted">{a.user?.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {acting && (
        <ActionDialog
          batch={{ ...acting, productName: product.name }}
          currency={currency}
          onClose={() => setActing(null)}
          onDone={(message) => {
            setActing(null);
            changed(message);
          }}
        />
      )}
    </div>
  );
}
