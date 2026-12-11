import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { money, plural } from '../format.js';
import { useStore } from '../components/Layout.jsx';
import DaysTag from '../components/DaysTag.jsx';
import ActionDialog from '../components/ActionDialog.jsx';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'expired', label: 'Past date' },
  { key: 'expiring', label: 'Expiring soon' },
];

function Summary({ data, currency }) {
  const { counts, alertDays, valueAtRisk } = data;
  if (counts.expired.batches === 0 && counts.expiring.batches === 0) {
    return (
      <p className="lede">
        Nothing needs attention today. Everything in stock has more than {plural(alertDays, 'day')} left.
      </p>
    );
  }
  const expired = counts.expired.batches;
  const expiring = counts.expiring.batches;
  const within = `within ${plural(alertDays, 'day')}`;
  let sentence;
  if (expired && expiring) {
    sentence = `${plural(expired, 'batch is', 'batches are')} past the date and ${expiring} more ${expiring === 1 ? 'expires' : 'expire'} ${within}.`;
  } else if (expired) {
    sentence = `${plural(expired, 'batch is', 'batches are')} past the date.`;
  } else {
    sentence = `${plural(expiring, 'batch expires', 'batches expire')} ${within}.`;
  }
  return (
    <p className="lede">
      {sentence} That’s <strong>{money(valueAtRisk, currency)}</strong> of stock at cost.
    </p>
  );
}

// the obvious next step for a batch: throw it out, mark it down, or sell it
function MainAction({ batch, suggestion, onClick }) {
  if (batch.status === 'expired') {
    return (
      <button type="button" className="button danger" onClick={() => onClick({ batch, type: 'discarded' })}>
        Discard
      </button>
    );
  }
  if (suggestion) {
    const percent = suggestion.suggestedPercent;
    return (
      <button type="button" className="button sticker" onClick={() => onClick({ batch, type: 'discounted', percent })}>
        Sell at {percent}% off
      </button>
    );
  }
  return (
    <button type="button" className="button secondary" onClick={() => onClick({ batch, type: 'sold' })}>
      Record sale
    </button>
  );
}

export default function Dashboard() {
  const { store, notify, canManage, refreshUnread } = useStore();
  const dashboard = useFetch(`/stores/${store.id}/dashboard`);
  const insights = useFetch(`/stores/${store.id}/insights`);
  const [filter, setFilter] = useState('all');
  const [acting, setActing] = useState(null);
  const [advice, setAdvice] = useState({ status: 'idle', text: '', error: '' });

  const discountByBatch = useMemo(() => {
    const map = new Map();
    for (const d of insights.data?.discounts || []) map.set(d.batchId, d);
    return map;
  }, [insights.data]);

  if (dashboard.error && !dashboard.data) return <p className="error-text">{dashboard.error}</p>;
  if (!dashboard.data) return <p className="muted">Loading…</p>;

  const data = dashboard.data;
  const currency = store.currency;
  const rows = data.attention.filter((b) => filter === 'all' || b.status === filter);
  const countFor = (key) => (key === 'all' ? data.attention.length : data.counts[key].batches);

  function reloadAll() {
    dashboard.reload();
    insights.reload();
    refreshUnread();
  }

  async function askForPlan() {
    setAdvice({ status: 'loading', text: '', error: '' });
    try {
      const result = await api(`/stores/${store.id}/insights/advice`, { method: 'POST' });
      setAdvice({ status: 'done', text: result.advice, error: '' });
    } catch (err) {
      setAdvice({ status: 'error', text: '', error: err.message });
    }
  }

  const ins = insights.data;

  return (
    <div className="page">
      <header className="page-head">
        <h1>Today at {store.name}</h1>
        <Summary data={data} currency={currency} />
        <p className="muted small">
          {plural(data.counts.safe.batches, 'batch', 'batches')} fresh.
          {data.lossThisMonth > 0 && <> Lost to expiry and markdowns this month: {money(data.lossThisMonth, currency)}.</>}
        </p>
      </header>

      <section aria-labelledby="attention-title">
        <div className="section-head">
          <h2 id="attention-title">Needs attention</h2>
          <div className="segmented" role="group" aria-label="Filter">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
              >
                {f.label} <span className="count">{countFor(f.key)}</span>
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="empty">
            <p>No batches here.</p>
            <Link to="/stock/new" className="button secondary">Add stock</Link>
          </div>
        ) : (
          <ul className="attention-list">
            {rows.map((batch) => {
              const suggestion = discountByBatch.get(batch.id);
              const expired = batch.status === 'expired';
              return (
                <li key={batch.id} className="attention-row">
                  <DaysTag days={batch.daysLeft} status={batch.status} />
                  <div className="attention-main">
                    <Link to={`/products/${batch.productId}`} className="product-link">{batch.productName}</Link>
                    <span className="muted">
                      Batch {batch.batchNumber}, {batch.quantity} on the shelf, {money(batch.value, currency)} at cost
                    </span>
                    {suggestion && <span className="suggestion">{suggestion.reason}</span>}
                  </div>
                  <div className="attention-actions">
                    <MainAction batch={batch} suggestion={suggestion} onClick={setActing} />
                    <button
                      type="button"
                      className="button ghost"
                      onClick={() => setActing({ batch, type: expired ? 'returned' : 'sold' })}
                      aria-label={`Other actions for ${batch.productName}, batch ${batch.batchNumber}`}
                    >
                      More
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="insights" aria-labelledby="insights-title">
        <div className="section-head">
          <h2 id="insights-title">Looking ahead</h2>
          {ins?.aiEnabled && canManage && (
            <button type="button" className="button secondary" onClick={askForPlan} disabled={advice.status === 'loading'}>
              {advice.status === 'loading' ? 'Working it out…' : 'Get a plan for today'}
            </button>
          )}
        </div>

        {advice.status === 'done' && (
          <div className="advice">
            <h3>Plan for today</h3>
            <ul>
              {advice.text
                .split('\n')
                .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
                .filter(Boolean)
                .map((line, i) => <li key={i}>{line.replace(/\*\*/g, '')}</li>)}
            </ul>
          </div>
        )}
        {advice.error && <p className="error-text">{advice.error}</p>}

        {!ins ? (
          <p className="muted">Working out predictions…</p>
        ) : (
          <div className="insight-columns">
            <div>
              <h3>Likely to be left over</h3>
              <p className="muted small">Based on how fast each product sold over the last {ins.salesWindowDays} days.</p>
              {ins.unsoldRisk.length === 0 ? (
                <p className="muted">Everything should sell before its date at the current pace.</p>
              ) : (
                <ul className="plain-list">
                  {ins.unsoldRisk.slice(0, 6).map((r) => (
                    <li key={r.batchId}>
                      <Link to={`/products/${r.productId}`}>{r.productName}</Link>
                      <span>
                        About {r.expectedLeftover} of {r.quantity} unsold {r.daysLeft === 0 ? 'by tonight' : `in ${plural(r.daysLeft, 'day')}`}.{' '}
                        <span className="muted">{r.basis}.</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3>Keeps getting thrown away</h3>
              <p className="muted small">Products discarded from two or more batches in the last {ins.lossWindowDays} days.</p>
              {ins.repeatLosses.length === 0 ? (
                <p className="muted">No repeat losses. Good.</p>
              ) : (
                <ul className="plain-list">
                  {ins.repeatLosses.map((r) => (
                    <li key={r.productId}>
                      <Link to={`/products/${r.productId}`}>{r.productName}</Link>
                      <span>
                        {money(r.lossAmount, currency)} lost across {r.batchesLost} batches. {r.suggestion}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {acting && (
        <ActionDialog
          batch={acting.batch}
          initialType={acting.type}
          suggestedPercent={acting.percent || discountByBatch.get(acting.batch.id)?.suggestedPercent}
          currency={currency}
          onClose={() => setActing(null)}
          onDone={(message) => {
            setActing(null);
            notify(message);
            reloadAll();
          }}
        />
      )}
    </div>
  );
}
