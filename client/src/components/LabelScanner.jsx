import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function LabelScanner({ onResult }) {
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPreview(URL.createObjectURL(file));
    setStatus('reading');
    setError('');
    const form = new FormData();
    form.append('image', file);
    try {
      const data = await api('/ai/extract-label', { method: 'POST', form });
      setStatus('done');
      onResult(data.label);
    } catch (err) {
      setStatus('error');
      setError(err.message);
    }
  }

  let buttonLabel = 'Scan label';
  if (preview) buttonLabel = 'Use another photo';
  if (status === 'reading') buttonLabel = 'Reading the label…';

  return (
    <div className="scanner">
      {preview && <img src={preview} alt="Label photo" className="scanner-preview" />}
      <div>
        <p className="scanner-title">Have the pack in hand?</p>
        <p className="muted">Take a photo of the label and the name, batch number and expiry date are filled in for you.</p>
        <label className={`button secondary file-button${status === 'reading' ? ' is-busy' : ''}`}>
          <input type="file" accept="image/*" capture="environment" onChange={handleFile} disabled={status === 'reading'} />
          {buttonLabel}
        </label>
        {status === 'done' && <p className="hint">Filled in from the photo. Check the details before saving.</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </div>
    </div>
  );
}
