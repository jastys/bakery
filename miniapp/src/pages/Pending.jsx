import { useEffect } from 'react';
import { useNavigate } from '../router';
import { IconClock, IconCheck, IconWheat } from '../components/Icons';
import { api } from '../api/client';

export default function Pending({ client, rejected }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (rejected) return;

    let alive = true;
    const poll = async () => {
      try {
        const profile = await api.profile();
        if (!alive) return;
        if (profile.status === 'active') {
          navigate('/orders', { replace: true });
        }
      } catch {
        // Keep polling; transient auth/network errors should not break the pending screen.
      }
    };

    poll();
    const id = setInterval(poll, 5000);
    return () => { alive = false; clearInterval(id); };
  }, [rejected, navigate]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-10 pt-12">
      <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${rejected ? 'bg-ember/15 text-ember' : 'bg-egg/40 text-golden-deep'}`}>
        {rejected ? <IconWheat width={32} height={32} /> : <IconClock width={32} height={32} />}
      </div>

      <h1 className="font-display mt-4 text-[26px] font-semibold leading-tight text-crust">
        {rejected ? 'Заявка отклонена' : 'Заявка на рассмотрении'}
      </h1>
      <p className="mt-2 text-rye">
        {rejected
          ? 'К сожалению, доступ не подтверждён. Свяжитесь с менеджером хлебокомбината для уточнения.'
          : 'Спасибо! Менеджер проверяет ваши данные. Как только заявку подтвердят, вас перенаправит в заказы.'}
      </p>

      <div className="mt-6 rounded-2xl border border-wheat-deep bg-flour p-4">
        <p className="text-sm font-semibold text-rye">Ваша заявка</p>
        <p className="font-display mt-1 text-lg font-semibold text-crust">{client?.name || 'Организация'}</p>
        {client?.inn && <p className="text-sm text-rye tnum">ИНН {client.inn}</p>}
        {client?.description && (
          <p className="mt-2 rounded-xl bg-wheat-deep/50 px-3 py-2 text-sm text-bark">{client.description}</p>
        )}
      </div>

      {!rejected && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-fresh/10 px-4 py-3 text-fresh">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fresh/15">
            <IconCheck width={20} height={20} />
          </span>
          <span className="text-sm font-medium">Ожидаем подтверждения менеджера… страница обновится автоматически.</span>
        </div>
      )}

      <p className="mt-auto pt-8 text-center text-xs text-rye">Хлебокомбинат · приём заявок</p>
    </div>
  );
}
