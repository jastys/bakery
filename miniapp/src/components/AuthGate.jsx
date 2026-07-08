import { useEffect, useState } from 'react';
import { ensureToken, NeedsRegistration, api } from '../api/client';
import Register from '../pages/Register';
import Pending from '../pages/Pending';
import { IconWheat, IconUser, IconCheck } from './Icons';

const isTelegram = typeof window !== 'undefined' && !!(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
const hasExplicitAccount = () => !isTelegram && !!new URLSearchParams(window.location.search).get('as');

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

  if (status === 'needs_registration' && !hasExplicitAccount() && !isTelegram) {
    return <WelcomeScreen />;
  }

  if (status === 'error' && !hasExplicitAccount() && !isTelegram) {
    return <WelcomeScreen />;
  }

  if (status === 'needs_registration') {
    return <Register maxUserId={maxUserId} onSubmitted={(c) => { setClient(c); setStatus('pending'); }} />;
  }

  if (status === 'pending') return <Pending client={client} />;
  if (status === 'rejected') return <Pending client={client} rejected />;
  if (status === 'error') return <WelcomeScreen />;

  return children;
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

      <div className="mt-8 w-full space-y-3">
        <p className="text-sm font-semibold text-bark uppercase tracking-wide">Демо-аккаунты</p>

        <a href="/?as=C-001" className="flex w-full items-center gap-3 rounded-2xl border border-wheat-deep bg-flour p-4 text-left transition active:scale-[0.98]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-fresh/15 text-fresh">
            <IconCheck width={22} height={22} />
          </span>
          <span>
            <span className="block font-display font-semibold text-crust">ООО «Магнит»</span>
            <span className="block text-sm text-rye">Активный клиент · каталог, цены, заказы</span>
          </span>
        </a>

        <a href="/?as=C-003" className="flex w-full items-center gap-3 rounded-2xl border border-egg bg-egg/15 p-4 text-left transition active:scale-[0.98]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-egg/50 text-golden-deep">
            <IconWheat width={22} height={22} />
          </span>
          <span>
            <span className="block font-display font-semibold text-crust">ООО «Пекарь+»</span>
            <span className="block text-sm text-rye">Заявка на рассмотрении · демо ожидания</span>
          </span>
        </a>

        <a href="/?as=NEW" className="flex w-full items-center gap-3 rounded-2xl border border-golden bg-golden/10 p-4 text-left transition active:scale-[0.98]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-golden/20 text-golden-deep">
            <IconUser width={22} height={22} />
          </span>
          <span>
            <span className="block font-display font-semibold text-crust">Новая организация</span>
            <span className="block text-sm text-rye">Регистрация по ИНН · заявка на подключение</span>
          </span>
        </a>
      </div>

      <p className="mt-10 text-xs text-rye">В боевом режиме вход через мессенджер Макс — автоматически</p>
    </div>
  );
}
