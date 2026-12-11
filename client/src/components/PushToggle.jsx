import { useEffect, useState } from 'react';
import { loadPushState, turnOffPush, turnOnPush } from '../push.js';

const TEXT = {
  off: 'Get these as alerts on this phone or computer, even when ExpiryGuard is closed.',
  on: 'Alerts are on for this device.',
  blocked: 'Alerts are blocked for this site. Allow notifications in the browser’s site settings, then reload the page.',
  unsupported:
    'This browser can’t show alerts. On an iPhone, add ExpiryGuard to the Home Screen first (Share, then Add to Home Screen) and open it from there.',
};

export default function PushToggle({ notify }) {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadPushState()
      .then(setState)
      .catch(() => setState('not-set-up'));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      setState(await turnOnPush());
    } catch (err) {
      notify(`Couldn’t turn on alerts: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      await turnOffPush();
      setState('off');
    } catch (err) {
      notify(err.message);
    } finally {
      setBusy(false);
    }
  }

  // still loading, or the server has no push keys
  if (!TEXT[state]) return null;

  return (
    <div className="device-alerts">
      <p>{TEXT[state]}</p>
      {state === 'off' && (
        <button type="button" className="button primary" onClick={turnOn} disabled={busy}>
          {busy ? 'Turning on…' : 'Turn on alerts'}
        </button>
      )}
      {state === 'on' && (
        <button type="button" className="button secondary" onClick={turnOff} disabled={busy}>
          Turn off
        </button>
      )}
    </div>
  );
}
