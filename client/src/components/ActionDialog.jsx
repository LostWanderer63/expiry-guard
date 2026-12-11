import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { money } from '../format.js';

const TYPES = [
  { value: 'sold', label: 'Sold' },
  { value: 'discounted', label: 'Sold at a discount' },
  { value: 'returned', label: 'Returned to supplier' },
  { value: 'discarded', label: 'Discarded' },
];

function doneMessage(type, qty, pct, name) {
  switch (type) {
    case 'sold': return `Marked ${qty} × ${name} as sold`;
    case 'discounted': return `Recorded ${qty} × ${name} sold at ${pct}% off`;
    case 'returned': return `Returned ${qty} × ${name} to the supplier`;
    default: return `Discarded ${qty} × ${name}`;
  }
}

// batch needs: id, productName, batchNumber, quantity, sellPrice, costPrice
export default function ActionDialog({ batch, initialType = 'sold', suggestedPercent, currency, onClose, onDone }) {
  const dialogRef = useRef(null);
  const [type, setType] = useState(initialType);
  const [quantity, setQuantity] = useState(String(batch.quantity));
  const [percent, setPercent] = useState(String(suggestedPercent || 20));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const qty = Number(quantity);
  const pct = Number(percent);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= batch.quantity;

  let preview = '';
  if (validQty && type === 'discounted' && batch.sellPrice && pct > 0 && pct < 100) {
    const price = batch.sellPrice * (1 - pct / 100);
    preview = `${money(price, currency)} each instead of ${money(batch.sellPrice, currency)}. Markdown: ${money(qty * (batch.sellPrice - price), currency)}.`;
  } else if (validQty && type === 'discarded' && batch.costPrice) {
    preview = `Write-off at cost: ${money(qty * batch.costPrice, currency)}.`;
  }

  const typeLabel = TYPES.find((t) => t.value === type).label.toLowerCase();
  let submitLabel = validQty ? `Record ${qty} ${typeLabel}` : `Record ${typeLabel}`;
  if (busy) submitLabel = 'Saving…';

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api(`/batches/${batch.id}/actions`, {
        method: 'POST',
        body: { type, quantity: qty, discountPercent: type === 'discounted' ? pct : undefined, note },
      });
      onDone(doneMessage(type, qty, pct, batch.productName));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" onClose={onClose} aria-labelledby="action-title">
      <form onSubmit={submit}>
        <h2 id="action-title">{batch.productName}</h2>
        <p className="muted">Batch {batch.batchNumber}, {batch.quantity} on the shelf</p>

        <fieldset className="choice-group">
          <legend>What happened to it?</legend>
          {TYPES.map((t) => (
            <label key={t.value} className="choice">
              <input type="radio" name="type" value={t.value} checked={type === t.value} onChange={() => setType(t.value)} />
              {t.label}
            </label>
          ))}
        </fieldset>

        <div className="field-row">
          <label className="field">
            <span>Quantity</span>
            <input type="number" min="1" max={batch.quantity} step="1" required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </label>
          {type === 'discounted' && (
            <label className="field">
              <span>Discount (%)</span>
              <input type="number" min="1" max="99" step="1" required value={percent} onChange={(e) => setPercent(e.target.value)} />
            </label>
          )}
        </div>

        {preview && <p className="hint">{preview}</p>}

        <label className="field">
          <span>Note (optional)</span>
          <input type="text" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Damaged pack, supplier credit note no., …" />
        </label>

        {error && <p className="error-text" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button type="button" className="button ghost" onClick={() => dialogRef.current.close()}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy || !validQty}>
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
