import { useEffect, useState } from 'react';
import { ensureToken, NeedsRegistration, setAuth, api } from '../api/client';
import Register from '../pages/Register';
import Pending from '../pages/Pending';
import { IconWheat } from './Icons';

const hasExplicitAccount = () => !!new URLSearchParams(window.location.search).get('as');

export default function AuthGate({ children }) {
  const [status, setStatus] = useState('loading');
  const [client, setClient] = useState(null);
  const [maxUserId, setMaxUserId] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await ensureToken();
        const profile = await api.profile();
        if (!alive) return;
        if (profile.status !== 'active' && !hasExplicitAccount()) {
          setAuth(null);
          await ensureToken();
          const retry = await api.profile();
          if (!alive) return;
          setClient(retry);
          setStatus(retry.status === 'active' ? 'ready' : retry.status || 'ready');
          return;
        }
        setClient(profile);
        setStatus(profile.status === 'active' ? 'ready' : profile.status || 'ready');
      } catch (err) {
        if (!alive) return;
        if (err instanceof NeedsRegistration) {
          if (!hasExplicitAccount()) {
            setAuth(null);
            await ensureToken();
            const retry = await api.profile();
            if (!alive) return;
            setClient(retry);
            setStatus(retry.status === 'active' ? 'ready' : retry.status || 'ready');
            return;
          }
          setMaxUserId(err.maxUserId);
          setStatus('needs_registration');
        } else if (err.clientStatus) {
          setStatus(err.clientStatus);
        } else {
          setStatus('needs_registration');
        }
      }
    })();
    return () => { alive = false; };
  }, []);

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-golden-deep">
        <span className="animate-pulse"><IconWheat width={44} height={44} /></span>
        <p className="text-sm font-semibold text-rye">Открываем витрину…</p>
      </div>
    );
  }

  if (status === 'needs_registration') {
    return <Register maxUserId={maxUserId} onSubmitted={(c) => { setClient(c); setStatus('pending'); }} />;
  }

  if (status === 'pending') return <Pending client={client} />;
  if (status === 'rejected') return <Pending client={client} rejected />;

  return children;
}
