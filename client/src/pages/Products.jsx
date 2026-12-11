import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks.js';
import { money, shortDate, STATUS_LABELS } from '../format.js';
import { useStore } from '../components/Layout.jsx';
import DaysTag from '../components/DaysTag.jsx';

export default function Products() {
  const { store } = useStore();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');

  // debounce
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (status) params.set('status', status);
  const { data, error, loading } = useFetch(`/stores/${store.id}/products?${params}`);

  return (
    <div className="page">
      <header className="page-head row">
        <h1>Products</h1>
        <Link to="/stock/new" className="button primary">Add stock</Link>
      </header>

      <div className="toolbar">
        <label className="field grow">
          <span className="visually-hidden">Search products</span>
          <input type="search" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="field">
          <span className="visually-hidden">Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="error-text">{error}</p>}

      {data && data.products.length === 0 ? (
        <div className="empty">
          <p>{query || status ? 'No products match.' : 'No products yet. Add your first delivery to start tracking dates.'}</p>
          {!query && !status && <Link to="/stock/new" className="button primary">Add stock</Link>}
        </div>
      ) : (
        data && (
          <div className="table-wrap">
            <table className={loading ? 'is-loading' : ''}>
              <thead>
                <tr>
                  <th scope="col">Next expiry</th>
                  <th scope="col">Product</th>
                  <th scope="col" className="num">In stock</th>
                  <th scope="col" className="num">Batches</th>
                  <th scope="col" className="num">Price</th>
                </tr>
              </thead>
              <tbody>
                {data.products.map((p) => (
                  <tr key={p.id}>
                    <td><DaysTag days={p.daysLeft} status={p.status} /></td>
                    <td>
                      <Link to={`/products/${p.id}`} className="product-link">{p.name}</Link>
                      <div className="muted small">
                        {[p.category, p.nextExpiry && `expires ${shortDate(p.nextExpiry)}`].filter(Boolean).join(', ')}
                      </div>
                    </td>
                    <td className="num">{p.stock}</td>
                    <td className="num">{p.batchCount}</td>
                    <td className="num">{money(p.sellPrice, store.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
