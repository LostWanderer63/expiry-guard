import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

// left half of the sign in screens
export function AuthIntro() {
  return (
    <section className="auth-intro">
      <div className="brand brand-large">
        <span className="brand-mark" aria-hidden="true" />
        ExpiryGuard
      </div>
      <p className="auth-pitch">Know what’s going out of date on your shelves before it costs you.</p>
      <div className="auth-sample" aria-hidden="true">
        <span className="tag tag-expired"><b>2</b><small>days past</small></span>
        <span className="tag tag-expiring"><b>3</b><small>days left</small></span>
        <span className="tag tag-safe"><b>48</b><small>days left</small></span>
      </div>
    </section>
  );
}

const ROLE_NAMES = { manager: 'a manager', staff: 'staff' };

// invite: set when someone opens an invite link before signing in
export default function AuthPage({ mode, invite }) {
  const { signIn, register } = useAuth();
  const location = useLocation();
  const [currentMode, setCurrentMode] = useState(mode);
  const [fields, setFields] = useState({
    name: '',
    email: invite?.email || '',
    password: '',
    storeName: '',
    storeType: 'grocery',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isRegister = currentMode === 'register';
  const askForShop = isRegister && !invite;
  const set = (key) => (e) => setFields({ ...fields, [key]: e.target.value });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isRegister) {
        const { storeName, storeType, ...person } = fields;
        await register(askForShop ? fields : person);
      } else {
        await signIn(fields.email, fields.password);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  let buttonLabel = isRegister ? 'Create account' : 'Sign in';
  if (busy) buttonLabel = 'Please wait…';

  return (
    <div className="auth">
      <AuthIntro />

      <form className="auth-form" onSubmit={submit}>
        <h1>{isRegister ? 'Create your account' : 'Sign in'}</h1>

        {invite && (
          <p className="hint">
            You’ve been invited to join <strong>{invite.storeName}</strong> as {ROLE_NAMES[invite.role]}.{' '}
            {isRegister ? 'Create an account' : 'Sign in'} with {invite.email} to accept.
          </p>
        )}
        {location.state?.message && <p className="hint">{location.state.message}</p>}

        {isRegister && (
          <label className="field">
            <span>Your name</span>
            <input autoComplete="name" required value={fields.name} onChange={set('name')} />
          </label>
        )}
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            readOnly={Boolean(invite)}
            value={fields.email}
            onChange={set('email')}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            minLength={isRegister ? 8 : undefined}
            value={fields.password}
            onChange={set('password')}
          />
          {isRegister && <small className="muted">At least 8 characters.</small>}
          {!isRegister && <Link to="/forgot-password" className="small">Forgot password?</Link>}
        </label>

        {askForShop && (
          <div className="field-row">
            <label className="field">
              <span>Shop name</span>
              <input required value={fields.storeName} onChange={set('storeName')} placeholder="e.g. Sai Ram Kirana" />
            </label>
            <label className="field">
              <span>Type of shop</span>
              <select value={fields.storeType} onChange={set('storeType')}>
                <option value="grocery">Grocery</option>
                <option value="supermarket">Supermarket</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}

        <button type="submit" className="button primary wide" disabled={busy}>{buttonLabel}</button>

        <p className="muted switch-mode">
          {isRegister ? 'Already have an account? ' : 'New here? '}
          {invite ? (
            <button type="button" className="link-button" onClick={() => setCurrentMode(isRegister ? 'login' : 'register')}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </button>
          ) : (
            <Link to={isRegister ? '/' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
          )}
        </p>
      </form>
    </div>
  );
}
