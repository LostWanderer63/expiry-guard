import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { todayISO } from '../format.js';
import { useStore } from '../components/Layout.jsx';
import LabelScanner from '../components/LabelScanner.jsx';
import CameraScanner from '../components/CameraScanner.jsx';

const EMPTY = {
  barcode: '',
  name: '',
  category: '',
  costPrice: '',
  sellPrice: '',
  batchNumber: '',
  quantity: '',
  expiryDate: '',
  receivedDate: todayISO(),
};

export default function AddStock() {
  const { store, notify } = useStore();
  const products = useFetch(`/stores/${store.id}/products`);
  const [fields, setFields] = useState(EMPTY);
  const [scanNote, setScanNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastAdded, setLastAdded] = useState(null);
  const [scanning, setScanning] = useState(false);

  const known = products.data?.products || [];
  const barcode = fields.barcode.trim();
  const byBarcode = barcode ? known.find((p) => p.barcode === barcode) : null;
  const byName = known.find((p) => p.name.toLowerCase() === fields.name.trim().toLowerCase());
  const match = byBarcode || byName;
  const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });

  // a barcode we already know fills in the product name
  function setBarcode(code) {
    const found = known.find((p) => p.barcode && p.barcode === code.trim());
    setFields((f) => ({ ...f, barcode: code, name: found ? found.name : f.name }));
  }

  let nameNote = ' ';
  if (match) nameNote = `Adds a new batch to ${match.name} (${match.stock} in stock now).`;
  else if (fields.name.trim()) nameNote = 'New product. It will be added to your list.';

  function applyScan(label) {
    setFields((f) => ({
      ...f,
      name: label.name || f.name,
      category: label.category || f.category,
      batchNumber: label.batchNumber || f.batchNumber,
      expiryDate: label.expiryDate || f.expiryDate,
      sellPrice: label.mrp ?? f.sellPrice,
    }));
    const missing = [!label.name && 'name', !label.batchNumber && 'batch number', !label.expiryDate && 'expiry date'].filter(Boolean);
    setScanNote(
      [missing.length ? `Couldn’t read the ${missing.join(', ')}. Type ${missing.length > 1 ? 'them' : 'it'} in.` : '', label.notes || '']
        .filter(Boolean)
        .join(' ')
    );
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(`/stores/${store.id}/stock`, {
        method: 'POST',
        body: {
          product: {
            barcode: fields.barcode,
            name: fields.name,
            category: fields.category,
            costPrice: fields.costPrice,
            sellPrice: fields.sellPrice,
          },
          batch: {
            batchNumber: fields.batchNumber,
            quantity: Number(fields.quantity),
            expiryDate: fields.expiryDate,
            receivedDate: fields.receivedDate,
          },
        },
      });
      notify(`Added ${result.batch.quantity} × ${result.product.name}`);
      setLastAdded(result.product);
      setFields({ ...EMPTY, receivedDate: fields.receivedDate });
      setScanNote('');
      products.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Add stock</h1>
        <p className="muted">One batch at a time, as it comes off the delivery.</p>
      </header>

      <LabelScanner onResult={applyScan} />
      {scanNote && <p className="hint">{scanNote}</p>}

      <form className="stock-form" onSubmit={submit}>
        <fieldset>
          <legend>Product</legend>
          <label className="field">
            <span>Barcode (optional)</span>
            <div className="input-with-button">
              <input
                value={fields.barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                autoComplete="off"
                inputMode="numeric"
              />
              <button type="button" className="button secondary" onClick={() => setScanning(true)}>Scan</button>
            </div>
          </label>
          <label className="field">
            <span>Name</span>
            <input list="known-products" required value={fields.name} onChange={set('name')} autoComplete="off" />
            <datalist id="known-products">
              {known.map((p) => <option key={p.id} value={p.name} />)}
            </datalist>
            <small className="muted">{nameNote}</small>
          </label>
          <div className="field-row">
            <label className="field">
              <span>Category</span>
              <input value={fields.category} onChange={set('category')} placeholder={match?.category || 'Dairy, Bakery, Medicine…'} />
            </label>
            <label className="field">
              <span>Cost price</span>
              <input type="number" min="0" step="0.01" value={fields.costPrice} onChange={set('costPrice')} placeholder={match?.costPrice ?? ''} />
            </label>
            <label className="field">
              <span>Selling price</span>
              <input type="number" min="0" step="0.01" value={fields.sellPrice} onChange={set('sellPrice')} placeholder={match?.sellPrice ?? ''} />
            </label>
          </div>
          {!match && (
            <small className="muted">Prices are optional, but loss reports and discount suggestions need them.</small>
          )}
        </fieldset>

        <fieldset>
          <legend>Batch</legend>
          <div className="field-row">
            <label className="field">
              <span>Batch number</span>
              <input required value={fields.batchNumber} onChange={set('batchNumber')} />
            </label>
            <label className="field">
              <span>Quantity</span>
              <input type="number" min="1" step="1" required value={fields.quantity} onChange={set('quantity')} />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span>Expiry date</span>
              <input type="date" required value={fields.expiryDate} onChange={set('expiryDate')} />
            </label>
            <label className="field">
              <span>Received</span>
              <input type="date" value={fields.receivedDate} onChange={set('receivedDate')} />
            </label>
          </div>
          {fields.expiryDate && fields.expiryDate < todayISO() && (
            <p className="hint warn">This date has already passed.</p>
          )}
        </fieldset>

        {error && <p className="error-text" role="alert">{error}</p>}

        <div className="form-actions">
          <button type="submit" className="button primary" disabled={busy}>{busy ? 'Adding…' : 'Add stock'}</button>
          {lastAdded && <Link to={`/products/${lastAdded.id}`}>View {lastAdded.name}</Link>}
        </div>
      </form>

      {scanning && (
        <CameraScanner
          onDetected={(code) => {
            setScanning(false);
            setBarcode(code);
          }}
          onClose={() => setScanning(false)}
        />
      )}
    </div>
  );
}
