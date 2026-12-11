import { useState } from 'react';
import { api } from '../api.js';
import { useStore } from '../components/Layout.jsx';

const STATUS_TEXT = { ok: 'Ready', skipped: 'Skipped', error: 'Problem' };

function CsvImport({ title, children, endpoint, template, doneLabel }) {
  const { notify } = useStore();
  const [file, setFile] = useState(null);
  const [inputKey, setInputKey] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function chooseFile(event) {
    setFile(event.target.files?.[0] || null);
    setResult(null);
    setError('');
  }

  async function send(preview) {
    const form = new FormData();
    form.append('file', file);
    setBusy(true);
    setError('');
    try {
      const data = await api(`${endpoint}?preview=${preview ? 1 : 0}`, { method: 'POST', form });
      setResult(data);
      if (!preview) {
        notify(`${doneLabel}: ${data.ok}`);
        setFile(null);
        setInputKey((k) => k + 1);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="import-block">
      <h2>{title}</h2>
      {children}
      <p className="small">
        <a href={template} download>Download a sample file</a> to see the columns.
      </p>

      <div className="form-actions">
        <label className="button secondary file-button">
          <input key={inputKey} type="file" accept=".csv,text/csv" onChange={chooseFile} />
          {file ? file.name : 'Choose CSV file'}
        </label>
        <button type="button" className="button secondary" disabled={!file || busy} onClick={() => send(true)}>
          Check file
        </button>
        {result?.preview && result.ok > 0 && (
          <button type="button" className="button primary" disabled={!file || busy} onClick={() => send(false)}>
            Import {result.ok} {result.ok === 1 ? 'row' : 'rows'}
          </button>
        )}
      </div>
      {busy && <p className="muted">Working…</p>}
      {error && <p className="error-text" role="alert">{error}</p>}

      {result && (
        <>
          <p className="hint">
            {result.preview ? 'Checked, nothing saved yet. ' : 'Imported. '}
            {result.ok} ready, {result.skipped} already imported, {result.errors} with problems.
            {result.preview && result.errors > 0 && ' Rows with problems are left out. Fix them and import the file again later if you like.'}
          </p>
          <div className="table-wrap import-results">
            <table>
              <thead>
                <tr>
                  <th scope="col" className="num">Row</th>
                  <th scope="col">Result</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.row} className={`row-${r.status}`}>
                    <td className="num">{r.row}</td>
                    <td>{STATUS_TEXT[r.status]}</td>
                    <td>{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default function Import() {
  const { store } = useStore();

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Import</h1>
        <p className="muted">
          Upload a CSV file instead of typing things in one by one. From Excel, use File, Save As, then choose CSV.
          Check the file first: nothing is saved until you press Import.
        </p>
      </header>

      <CsvImport
        title="Sales from your billing software"
        endpoint={`/stores/${store.id}/import/sales`}
        template="/templates/sales.csv"
        doneLabel="Sales imported"
      >
        <p>
          Export a day’s or week’s sales from your billing software and upload it here, so the predictions and
          discount suggestions know what’s selling. Each sale is taken from the batch that expires first.
          Uploading the same file twice is safe: rows already imported are skipped.
        </p>
        <p className="muted small">Columns: date, product (or barcode), quantity, and bill number if you have it.</p>
      </CsvImport>

      <CsvImport
        title="Products and stock"
        endpoint={`/stores/${store.id}/import/products`}
        template="/templates/products.csv"
        doneLabel="Rows imported"
      >
        <p>Add many products and batches at once, for example when you first start or after a big delivery.</p>
        <p className="muted small">
          Columns: name, category, barcode, cost price, MRP, batch, quantity, expiry. Expiry can be 31/12/2026 or
          12/2026 for medicines.
        </p>
      </CsvImport>
    </div>
  );
}
