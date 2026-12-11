import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { AuthIntro } from './AuthPage.jsx';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <AuthIntro />
      <form className="auth-form" onSubmit={submit}>
        <h1>Reset your password</h1>
        {message ? (
          <p className="hint">{message} Check your inbox, and the spam folder too.</p>
        ) : (
          <>
            <p className="muted">Enter the email you sign in with and we’ll send you a link to choose a new password.</p>
            <label className="field">
              <span>Email</span>
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="error-text" role="alert">{error}</p>}
            <button type="submit" className="button primary wide" disabled={busy}>
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </>
        )}
        <p className="muted switch-mode"><Link to="/">Back to sign in</Link></p>
      </form>
    </div>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (password !== confirm) {
      setError('The two passwords don’t match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      navigate('/', { replace: true, state: { message: data.message } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <AuthIntro />
      <form className="auth-form" onSubmit={submit}>
        <h1>Choose a new password</h1>
        {!token && <p className="error-text">This link is missing its code. Open the link from the email again.</p>}
        <label className="field">
          <span>New password</span>
          <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <small className="muted">At least 8 characters.</small>
        </label>
        <label className="field">
          <span>Type it again</span>
          <input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <button type="submit" className="button primary wide" disabled={busy || !token}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
        <p className="muted switch-mode"><Link to="/forgot-password">Send a new link</Link></p>
      </form>
    </div>
  );
}
