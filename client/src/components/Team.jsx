import { useState } from 'react';
import { api } from '../api.js';
import { useFetch } from '../hooks.js';
import { shortDate } from '../format.js';

const ROLE_HELP = {
  manager: 'Managers can also edit products, import files and see reports.',
  staff: 'Staff can add stock and record sales and write-offs.',
};

function InviteForm({ storeId, onInvited }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api(`/stores/${storeId}/team/invites`, { method: 'POST', body: { email, role } });
      setSent(result);
      setEmail('');
      onInvited();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(sent.link);
    } catch {
      // clipboard blocked, the link is selectable in the box anyway
    }
  }

  return (
    <form className="card-form" onSubmit={submit}>
      <div className="field-row">
        <label className="field grow">
          <span>Invite by email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Role</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="staff">Staff</option>
            <option value="manager">Manager</option>
          </select>
        </label>
      </div>
      <small className="muted">{ROLE_HELP[role]}</small>
      {error && <p className="error-text" role="alert">{error}</p>}
      <button type="submit" className="button primary" disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</button>

      {sent && (
        <div className="hint">
          <p>
            {sent.emailed
              ? `Invite emailed to ${sent.invite.email}. `
              : 'Email isn’t set up on the server, so send them this link yourself (WhatsApp works). '}
            The link works for 7 days.
          </p>
          <div className="input-with-button">
            <input readOnly value={sent.link} onFocus={(e) => e.target.select()} aria-label="Invite link" />
            <button type="button" className="button secondary" onClick={copy}>Copy</button>
          </div>
        </div>
      )}
    </form>
  );
}

export default function Team({ store, notify }) {
  const { data, error, reload } = useFetch(`/stores/${store.id}/team`);

  async function changeRole(member, role) {
    try {
      await api(`/stores/${store.id}/team/${member.userId}`, { method: 'PATCH', body: { role } });
      notify(`${member.name} is now ${role === 'manager' ? 'a manager' : 'staff'}`);
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  async function remove(member) {
    if (!window.confirm(`Remove ${member.name} from ${store.name}? They won’t be able to see this shop any more.`)) return;
    try {
      await api(`/stores/${store.id}/team/${member.userId}`, { method: 'DELETE' });
      notify(`Removed ${member.name}`);
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  async function cancelInvite(invite) {
    try {
      await api(`/stores/${store.id}/team/invites/${invite.id}`, { method: 'DELETE' });
      reload();
    } catch (err) {
      notify(err.message);
    }
  }

  return (
    <div className="team">
      <h3>Team</h3>
      {error && <p className="error-text">{error}</p>}
      {data && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.userId}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>
                    {m.role === 'owner' ? (
                      'Owner'
                    ) : (
                      <select value={m.role} onChange={(e) => changeRole(m, e.target.value)} aria-label={`Role for ${m.name}`}>
                        <option value="staff">Staff</option>
                        <option value="manager">Manager</option>
                      </select>
                    )}
                  </td>
                  <td className="row-actions">
                    {m.role !== 'owner' && (
                      <button type="button" className="button ghost" onClick={() => remove(m)}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
              {data.invites.map((i) => (
                <tr key={`invite-${i.id}`} className="is-empty">
                  <td>Invited</td>
                  <td>{i.email}</td>
                  <td>{i.role === 'manager' ? 'Manager' : 'Staff'}, until {shortDate(i.expiresAt.slice(0, 10))}</td>
                  <td className="row-actions">
                    <button type="button" className="button ghost" onClick={() => cancelInvite(i)}>Cancel</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <InviteForm storeId={store.id} onInvited={reload} />
    </div>
  );
}
