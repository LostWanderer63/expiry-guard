import { useState } from 'react';
import { Link } from 'react-router-dom';
import { download } from '../api.js';
import { useFetch } from '../hooks.js';
import { ACTION_LABELS, money, shortDate, todayISO } from '../format.js';
import { useStore } from '../components/Layout.jsx';

const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function Reports() {
  const { store, notify } = useStore();
  const [from, setFrom] = useState(todayISO(-89));
  const [to, setTo] = useState(todayISO());
  const range = from && to && from <= to ? `from=${from}&to=${to}` : '';
  const { data, error, loading } = useFetch(range ? `/stores/${store.id}/reports?${range}` : null);
  const currency = store.currency;

  async function exportCsv() {
    try {
      await download(`/stores/${store.id}/reports?${range}&format=csv`, `expiryguard-${from}-to-${to}.csv`);
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div className="page">
      <header className="page-head row">
        <h1>Reports</h1>
        <div className="head-actions no-print">
          <button type="button" className="button secondary" onClick={() => window.print()} disabled={!data}>
            Print or save as PDF
          </button>
          <button type="button" className="button secondary" onClick={exportCsv} disabled={!range}>Download CSV</button>
        </div>
      </header>
      <p className="print-only">{store.name}, {shortDate(from)} to {shortDate(to)}</p>

      <div className="toolbar no-print">
        <label className="field">
          <span>From</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      {!range && <p className="error-text">Pick a start date before the end date.</p>}
      {error && <p className="error-text">{error}</p>}

      {data && (
        <div className={loading ? 'is-loading' : ''}>
          <p className="lede">
            You lost <strong>{money(data.totals.loss, currency)}</strong> to expiry in this period:{' '}
            {money(data.totals.writeOff, currency)} in stock thrown away and {money(data.totals.markdown, currency)} in discounts.
            {' '}{data.totals.wastePercent}% of the units you moved were discarded.
          </p>
          {data.expiredOnShelf.batches > 0 && (
            <p className="hint warn">
              {data.expiredOnShelf.units} expired units ({money(data.expiredOnShelf.value, currency)} at cost) are still on the shelf and not yet recorded.{' '}
              <Link to="/">See them on Today</Link>.
            </p>
          )}

          <div className="report-grid">
            <section aria-labelledby="by-type">
              <h2 id="by-type">What happened to stock</h2>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Action</th>
                    <th scope="col" className="num">Units</th>
                    <th scope="col" className="num">Takings</th>
                    <th scope="col" className="num">Loss</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(data.byType).map(([type, t]) => (
                    <tr key={type}>
                      <th scope="row">{ACTION_LABELS[type]}</th>
                      <td className="num">{t.units}</td>
                      <td className="num">{t.revenue ? money(t.revenue, currency) : ''}</td>
                      <td className="num">{t.loss ? money(t.loss, currency) : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section aria-labelledby="by-month">
              <h2 id="by-month">By month</h2>
              {data.months.length === 0 ? (
                <p className="muted">Nothing recorded in this period.</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col" className="num">Thrown away</th>
                      <th scope="col" className="num">Discounts</th>
                      <th scope="col" className="num">Takings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.months.map((m) => (
                      <tr key={m.month}>
                        <th scope="row">{monthName.format(new Date(`${m.month}-01T00:00:00Z`))}</th>
                        <td className="num">{money(m.writeOff, currency)}</td>
                        <td className="num">{money(m.markdown, currency)}</td>
                        <td className="num">{money(m.revenue, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section aria-labelledby="by-product">
            <h2 id="by-product">Biggest losses by product</h2>
            {data.lossByProduct.length === 0 ? (
              <p className="muted">No losses in this period.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col" className="num">Units thrown away</th>
                      <th scope="col" className="num">Thrown away</th>
                      <th scope="col" className="num">Discounts</th>
                      <th scope="col" className="num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lossByProduct.map((p) => (
                      <tr key={p.productId}>
                        <th scope="row"><Link to={`/products/${p.productId}`}>{p.productName}</Link></th>
                        <td className="num">{p.unitsDiscarded}</td>
                        <td className="num">{money(p.writeOff, currency)}</td>
                        <td className="num">{money(p.markdown, currency)}</td>
                        <td className="num strong">{money(p.total, currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
