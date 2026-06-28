import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { IconUser, IconChat, IconSpark } from '../components/Icons';

export default function Profile() {
  const { data: profile, isLoading } = useQuery({ queryKey: ['profile'], queryFn: api.profile });

  return (
    <div className="mx-auto max-w-lg px-4 pb-6 pt-5">
      <h1 className="font-display text-[26px] font-semibold text-crust">Профиль</h1>

      <div className="mt-4 flex items-center gap-4 rounded-2xl border border-wheat-deep bg-flour p-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-crust text-egg">
          <IconUser width={28} height={28} />
        </div>
        <div className="min-w-0">
          <p className="font-display truncate text-lg font-semibold text-crust">
            {isLoading ? 'Загрузка…' : profile?.name}
          </p>
          {profile?.inn && <p className="text-sm text-rye tnum">ИНН {profile.inn}</p>}
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl bg-gradient-to-br from-golden to-golden-deep p-5 text-crust shadow-md shadow-golden/30">
        <div className="flex items-center gap-2 text-crust/80">
          <IconSpark width={18} height={18} />
          <span className="text-sm font-bold uppercase tracking-wide">Баллы лояльности</span>
        </div>
        <p className="font-display mt-2 text-4xl font-semibold tnum">
          {profile?.loyaltyPoints ?? 0}
          <span className="ml-2 text-lg font-medium">баллов</span>
        </p>
        <p className="mt-1 text-sm text-crust/80 tnum">= {profile?.loyaltyPoints ?? 0} ₽ к списанию · 1 балл за каждые 100 ₽</p>
      </div>

      <div className="mt-3 rounded-2xl border border-wheat-deep bg-flour p-4">
        <p className="text-sm font-semibold text-rye">Ваш менеджер</p>
        <p className="font-display mt-0.5 text-lg font-semibold text-crust">{profile?.manager?.name || 'Назначается'}</p>
        {profile?.manager && (
          <button className="mt-3 flex items-center gap-2 rounded-2xl bg-crust px-4 py-2.5 font-semibold text-flour transition active:scale-95">
            <IconChat width={18} height={18} />
            Написать в Макс
          </button>
        )}
      </div>

      <p className="mt-6 text-center text-xs text-rye">Хлебокомбинат · приём заявок</p>
    </div>
  );
}
