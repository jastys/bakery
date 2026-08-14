import { useEffect, useState } from 'react';
import { ensureToken, NeedsRegistration, api, hasMaxContext } from '../api/client';
import Register from '../pages/Register';
import Pending from '../pages/Pending';
import { IconWheat, IconChat } from './Icons';

const isRegistrationPreview = import.meta.env.DEV
  && new URLSearchParams(window.location.search).get('preview') === 'registration';

export default function AuthGate({ children }) {
  const [status, setStatus] = useState(isRegistrationPreview ? 'needs_registration' : 'loading');
  const [client, setClient] = useState(null);
  const [maxUserId, setMaxUserId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (isRegistrationPreview) return undefined;

    let alive = true;
    (async () => {
      try {
        await ensureToken();
        const profile = await api.profile();
        if (!alive) return;
        setClient(profile);
        if (profile.status === 'active') {
          setStatus('ready');
        } else {
          setStatus(profile.status);
        }
      } catch (err) {
        if (!alive) return;
        if (err instanceof NeedsRegistration) {
          setMaxUserId(err.maxUserId);
          setStatus('needs_registration');
        } else if (err.clientStatus) {
          setStatus(err.clientStatus);
        } else {
          setErrorMessage(err.message || 'Не удалось выполнить вход через MAX.');
          setStatus('error');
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

  const isMax = hasMaxContext();

  if (status === 'needs_registration' && !isMax && !isRegistrationPreview) {
    return <WelcomeScreen />;
  }

  if (status === 'error' && !isMax) {
    return <WelcomeScreen />;
  }

  if (status === 'needs_registration') {
    return <Register maxUserId={maxUserId} onSubmitted={(c) => { setClient(c); setStatus('pending'); }} />;
  }

  if (status === 'pending') return <Pending client={client} />;
  if (status === 'rejected') return <Pending client={client} rejected />;
  if (status === 'error') return <AuthError message={errorMessage} />;

  return children;
}

function AuthError({ message }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-5 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-crust text-egg">
        <IconChat width={40} height={40} />
      </div>
      <h1 className="font-display mt-5 text-2xl font-semibold text-crust">Не удалось войти через MAX</h1>
      <p className="mt-3 leading-relaxed text-rye">{message}</p>
      <p className="mt-6 text-sm text-rye">
        Если это приглашение для сотрудника, его нужно открыть с MAX-аккаунта этого сотрудника.
      </p>
    </div>
  );
}

function WelcomeScreen() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center px-5 pb-10 pt-16 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-crust text-egg">
        <IconWheat width={44} height={44} />
      </div>
      <h1 className="font-display mt-5 text-[28px] font-semibold leading-tight text-crust">
        Хлебокомбинат
      </h1>
      <p className="mt-2 text-rye">Заказ свежего хлеба для вашего бизнеса</p>

      <div className="mt-8 flex w-full items-start gap-3 rounded-2xl border border-wheat-deep bg-flour p-4 text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-golden/15 text-golden-deep">
          <IconChat width={22} height={22} />
        </span>
        <span>
          <span className="block font-display font-semibold text-crust">Откройте приложение в MAX</span>
          <span className="mt-1 block text-sm leading-relaxed text-rye">
            Вход выполняется автоматически из приложения хлебокомбината в MAX.
          </span>
        </span>
      </div>

      <p className="mt-8 text-xs text-rye">Для подключения организации обратитесь к своему менеджеру.</p>
    </div>
  );
}
