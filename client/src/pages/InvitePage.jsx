import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useFetch } from '../hooks.js';
import AuthPage, { AuthIntro } from './AuthPage.jsx';

const ROLE_NAMES = { manager: 'a manager', staff: 'staff' };

// opened from the invite email. signed out: sign in or create an account first.
// signed in: one button to join the shop
export default function InvitePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const token = params.get('token') || '';
  const { data: invite, error } = useFetch(token ? `/invites/${token}` : null);
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState('');

  async function join() {
    setBusy(true);
    setJoinError('');
    try {
      const { store } = await api('/invites/accept', { method: 'POST', body: { token } });
      localStorage.setItem('expiryguard.store', String(store.id));
      navigate('/', { replace: true });
    } catch (err) {
      setJoinError(err.message);
      setBusy(false);
    }
  }

  if (invite && !user) {
    return <AuthPage mode={invite.hasAccount ? 'login' : 'register'} invite={invite} />;
  }

  let body;
  if (!token || error) {
    body = <p className="error-text">{error || 'This invite link is missing its code.'}</p>;
  } else if (!invite) {
    body = <p className="muted">Loading the invite…</p>;
  } else {
    const wrongAccount = user.email !== invite.email;
    body = (
      <>
        <p>You’ve been invited to join <strong>{invite.storeName}</strong> as {ROLE_NAMES[invite.role]}.</p>
        {wrongAccount ? (
          <>
            <p className="hint warn">
              You’re signed in as {user.email}, but the invite was sent to {invite.email}.
            </p>
            <button type="button" className="button secondary wide" onClick={signOut}>Sign out and use {invite.email}</button>
          </>
        ) : (
          <button type="button" className="button primary wide" onClick={join} disabled={busy}>
            {busy ? 'Joining…' : `Join ${invite.storeName}`}
          </button>
        )}
        {joinError && <p className="error-text" role="alert">{joinError}</p>}
      </>
    );
  }

  return (
    <div className="auth">
      <AuthIntro />
      <div className="auth-form">
        <h1>Join a shop</h1>
        {body}
        {user && <p className="muted switch-mode"><Link to="/">Go to ExpiryGuard</Link></p>}
      </div>
    </div>
  );
}
