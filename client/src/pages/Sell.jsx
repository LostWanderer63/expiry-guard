import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { useStore } from '../components/Layout.jsx';
import CameraScanner from '../components/CameraScanner.jsx';

// barcode first, then exact name
function findProduct(products, text) {
  const value = text.trim().toLowerCase();
  if (!value) return null;
  return (
    products.find((p) => p.barcode && p.barcode.toLowerCase() === value) ||
    products.find((p) => p.name.toLowerCase() === value) ||
    null
  );
}

export default function Sell() {
  const { store, notify, refreshUnread } = useStore();
  const products = useFetch(`/stores/${store.id}/products`);
  const [search, setSearch] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sales, setSales] = useState([]);
  const searchRef = useRef(null);

  const list = products.data?.products || [];
  const product = findProduct(list, search);

  async function submit(event) {
    event.preventDefault();
    if (!product) {
      setError(search.trim() ? `No product called or with barcode “${search.trim()}”.` : 'Scan or pick a product.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api(`/stores/${store.id}/sales`, {
        method: 'POST',
        body: { productId: product.id, quantity: Number(quantity) },
      });
      setSales((old) => [{ ...result, time: new Date() }, ...old].slice(0, 20));
      notify(`Sold ${result.quantity} × ${result.product.name}`);
      setSearch('');
      setQuantity('1');
      products.reload();
      refreshUnread();
      searchRef.current?.focus();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function scanned(code) {
    setScanning(false);
    setSearch(code);
  }

  let productNote = ' ';
  if (product) productNote = `${product.name}: ${product.stock} in stock`;
  else if (search.trim()) productNote = 'No match yet. Keep typing or pick from the list.';

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Sell</h1>
        <p className="muted">
          Scan or pick a product and enter how many went out. Stock is taken from the batch that expires first.
        </p>
      </header>

      <form className="card-form" onSubmit={submit}>
        <label className="field">
          <span>Product or barcode</span>
          <div className="input-with-button">
            <input
              ref={searchRef}
              list="sell-products"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
              autoFocus
            />
            <button type="button" className="button secondary" onClick={() => setScanning(true)}>Scan</button>
          </div>
          <datalist id="sell-products">
            {list.map((p) => <option key={p.id} value={p.name} />)}
          </datalist>
          <small className="muted">{productNote}</small>
        </label>
        <div className="field-row">
          <label className="field">
            <span>Quantity</span>
            <input type="number" min="1" step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </label>
        </div>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Record sale'}</button>
        <small className="muted">With a USB barcode scanner, scan into the box and press Enter to sell one.</small>
      </form>

      {sales.length > 0 && (
        <section aria-labelledby="sold-title">
          <h2 id="sold-title">Sold just now</h2>
          <ul className="plain-list">
            {sales.map((sale) => (
              <li key={sale.time.getTime()}>
                <Link to={`/products/${sale.product.id}`}>{sale.quantity} × {sale.product.name}</Link>
                <span className="muted">
                  From batch {sale.batches.map((b) => `${b.batchNumber} (${b.quantity})`).join(', ')}. {sale.stockLeft} left.
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {scanning && <CameraScanner onDetected={scanned} onClose={() => setScanning(false)} />}
    </div>
  );
}
