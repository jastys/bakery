import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';

const statusMeta = {
  active: { label: 'Активен', cls: 'bg-fresh/15 text-fresh' },
  pending: { label: 'Ожидает', cls: 'bg-egg/50 text-golden-deep' },
  rejected: { label: 'Отклонён', cls: 'bg-ember/15 text-ember' },
};

export default function ClientsPage() {
  const queryClient = useQueryClient();

  const { data: clients, isLoading } = useQuery({ queryKey: ['manager-clients'], queryFn: api.clients.list });
  const { data: orders } = useQuery({ queryKey: ['manager-orders'], queryFn: () => api.orders.list() });

  const update = useMutation({
    mutationFn: ({ id, data }) => api.clients.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['manager-clients'] })
  });

  const lastOrderDate = (clientId) => {
    const co = orders?.filter(o => o.clientId === clientId) || [];
    if (!co.length) return null;
    return new Date(co.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0].createdAt);
  };

  if (isLoading) return <p className="text-rye">Загрузка…</p>;

  const pending = (clients || []).filter(c => c.status === 'pending');
  const rest = (clients || []).filter(c => c.status !== 'pending');

  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-crust">Клиенты</h2>
      <p className="mt-0.5 text-sm text-rye">Подтверждайте новые заявки. После подтверждения клиент видит индивидуальные цены из 1С.</p>

      {pending.length > 0 && (
        <section className="mt-5">
          <h3 className="font-display mb-3 flex items-center gap-2 text-lg font-semibold text-crust">
            Заявки на подтверждение
            <span className="rounded-full bg-ember px-2 py-0.5 text-xs font-bold text-flour tnum">{pending.length}</span>
          </h3>
          <div className="grid gap-3 lg:grid-cols-2">
            {pending.map(c => (
              <div key={c.id} className="rounded-2xl border-2 border-egg bg-flour p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold text-crust">{c.name}</p>
                    {c.inn && <p className="text-sm text-rye tnum">ИНН {c.inn}</p>}
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.pending.cls}`}>Новая заявка</span>
                </div>
                {c.description && (
                  <p className="mt-2 rounded-xl bg-wheat px-3 py-2 text-sm text-bark">{c.description}</p>
                )}
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => update.mutate({ id: c.id, data: { status: 'active' } })}
                    disabled={update.isPending}
                    className="flex-1 rounded-xl bg-fresh py-2.5 font-bold text-flour transition active:scale-[0.98] disabled:opacity-60"
                  >
                    Подтвердить
                  </button>
                  <button
                    onClick={() => update.mutate({ id: c.id, data: { status: 'rejected' } })}
                    disabled={update.isPending}
                    className="rounded-xl border border-wheat-deep px-4 font-semibold text-ember transition active:scale-[0.98]"
                  >
                    Отклонить
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="mt-6 overflow-hidden rounded-2xl border border-wheat-deep bg-flour">
        <table className="w-full text-sm">
          <thead className="border-b border-wheat-deep bg-wheat/60 text-bark">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Клиент</th>
              <th className="px-4 py-3 text-left font-semibold">ИНН</th>
              <th className="px-4 py-3 text-left font-semibold">Менеджер</th>
              <th className="px-4 py-3 text-left font-semibold">Заказов</th>
              <th className="px-4 py-3 text-left font-semibold">Посл. заказ</th>
              <th className="px-4 py-3 text-left font-semibold">Баллы</th>
              <th className="px-4 py-3 text-left font-semibold">Статус</th>
            </tr>
          </thead>
          <tbody>
            {rest.map(c => {
              const d = lastOrderDate(c.id);
              const meta = statusMeta[c.status] || statusMeta.active;
              return (
                <tr key={c.id} className="border-b border-wheat-deep/60 last:border-0 hover:bg-wheat/40">
                  <td className="px-4 py-3">
                    <p className="font-display font-semibold text-crust">{c.name}</p>
                    {c.description && <p className="max-w-xs truncate text-xs text-rye">{c.description}</p>}
                  </td>
                  <td className="px-4 py-3 text-bark tnum">{c.inn || '—'}</td>
                  <td className="px-4 py-3 text-bark">{c.manager?.name || '—'}</td>
                  <td className="px-4 py-3 tnum">{c._count?.orders || 0}</td>
                  <td className="px-4 py-3 text-bark tnum">{d ? d.toLocaleDateString('ru-RU') : '—'}</td>
                  <td className="px-4 py-3 tnum">{c.loyaltyPoints || 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.cls}`}>{meta.label}</span>
                      {c.status === 'rejected' && (
                        <button onClick={() => update.mutate({ id: c.id, data: { status: 'active' } })} className="text-xs font-semibold text-golden-deep hover:underline">Восстановить</button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
