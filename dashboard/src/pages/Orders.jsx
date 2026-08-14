import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet } from 'lucide-react';
import { api } from '../api/client';
import { LoadError, LoadingState } from '../components/RequestState';

const statusOptions = ['new', 'confirmed', 'in_production', 'delivered', 'cancelled'];
const statusLabels = { new: 'Новый', confirmed: 'Подтверждён', in_production: 'В производстве', delivered: 'Доставлен', cancelled: 'Отменён' };
const statusColors = { new: 'bg-blue-100 text-blue-700', confirmed: 'bg-green-100 text-green-700', in_production: 'bg-amber-100 text-amber-700', delivered: 'bg-gray-100 text-gray-700', cancelled: 'bg-red-100 text-red-700' };
const statusTransitions = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['in_production', 'cancelled'],
  in_production: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: []
};

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ status: '', dateFrom: '', dateTo: '' });
  const [editingOrder, setEditingOrder] = useState(null);
  const [actionError, setActionError] = useState('');

  const { data: orders, isLoading, error, refetch } = useQuery({
    queryKey: ['manager-orders', filters],
    queryFn: () => {
      const params = {};
      if (filters.status) params.status = filters.status;
      if (filters.dateFrom) params.dateFrom = filters.dateFrom;
      if (filters.dateTo) params.dateTo = filters.dateTo;
      return api.orders.list(params);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.orders.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['manager-orders'] });
      setEditingOrder(null);
    },
    onError: (err) => setActionError(err.message || 'Не удалось изменить статус заказа')
  });

  const exportExcel = async () => {
    try {
      setActionError('');
      const res = await api.orders.exportExcel(filters);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orders-${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message || 'Не удалось выгрузить Excel');
    }
  };

  const exportXml = async (order) => {
    try {
      setActionError('');
      const res = await api.orders.exportXml(order.id);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `order-${order.id.slice(0, 8)}.xml`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message || 'Не удалось выгрузить XML');
    }
  };

  const exportOrderExcel = async (order) => {
    try {
      setActionError('');
      const res = await api.orders.exportOneExcel(order.id);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `order-${order.id.slice(0, 8)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err.message || 'Не удалось выгрузить заказ в Excel');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="manager-card flex flex-col items-stretch justify-between gap-3 rounded-lg p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="min-w-0">
          <h2 className="font-display text-[26px] font-semibold leading-tight text-crust sm:text-2xl">Заказы</h2>
          <p className="mt-1 text-sm text-rye">Контроль статусов, доставки и выгрузок для производства</p>
        </div>
        <button onClick={exportExcel} className="manager-action min-h-11 rounded-lg bg-fresh px-4 py-2.5 text-sm font-bold text-flour shadow-md shadow-fresh/20 hover:bg-fresh/90">
          Скачать Excel
        </button>
      </div>

      <div className="manager-panel grid gap-3 rounded-lg p-3 sm:flex sm:flex-wrap sm:p-4">
        <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))} className="min-h-11 w-full rounded-xl border border-wheat-deep bg-flour px-3 py-2 text-sm text-crust shadow-sm sm:w-auto">
          <option value="">Все статусы</option>
          {statusOptions.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}
        </select>
        <input type="date" value={filters.dateFrom} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))} className="min-h-11 w-full rounded-xl border border-wheat-deep bg-flour px-3 py-2 text-sm text-crust shadow-sm sm:w-auto" />
        <input type="date" value={filters.dateTo} onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))} className="min-h-11 w-full rounded-xl border border-wheat-deep bg-flour px-3 py-2 text-sm text-crust shadow-sm sm:w-auto" />
      </div>

      {isLoading && <LoadingState />}
      {error && <LoadError error={error} onRetry={refetch} />}
      {actionError && <p className="rounded-lg border border-ember/30 bg-ember/5 px-3 py-2 text-sm font-semibold text-ember" role="alert">{actionError}</p>}

      {!error && <div className="space-y-3 md:hidden">
        {orders?.map(order => (
          <article key={order.id} className="manager-card rounded-lg p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-rye">#{order.id.slice(0, 8)}</p>
                <h3 className="mt-1 truncate font-display text-lg font-semibold text-crust">{order.client?.name}</h3>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${statusColors[order.status]}`}>
                {statusLabels[order.status]}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <Info label="Сумма" value={`${Number(order.totalAmount || 0).toFixed(2)} ₽`} strong />
              <Info label="Дата" value={new Date(order.createdAt).toLocaleDateString('ru-RU')} />
              <Info label="Номер в 1С" value={order.externalOrderId || '—'} />
              <Info label="Менеджер" value={order.manager?.name || '—'} />
              <Info label="Адрес" value={order.deliveryAddressText || '—'} wide />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => setEditingOrder(editingOrder?.id === order.id ? null : order)}
                className="manager-action min-h-11 rounded-xl border border-wheat-deep bg-flour px-3 py-2 text-sm font-bold text-bark"
              >
                {editingOrder?.id === order.id ? 'Отмена' : 'Изменить'}
              </button>
              <button
                onClick={() => exportOrderExcel(order)}
                className="manager-action flex min-h-11 items-center justify-center gap-2 rounded-xl bg-fresh px-3 py-2 text-sm font-bold text-flour"
              >
                <FileSpreadsheet size={17} />
                Excel
              </button>
              <button
                onClick={() => exportXml(order)}
                className="manager-action col-span-2 min-h-11 rounded-xl bg-crust px-3 py-2 text-sm font-bold text-egg"
              >
                XML
              </button>
            </div>
          </article>
        ))}
        {!isLoading && orders?.length === 0 && (
          <div className="manager-card rounded-lg p-8 text-center text-rye">Заказов нет</div>
        )}
      </div>}

      {!error && <div className="manager-card hidden overflow-x-auto rounded-lg md:block">
        <table className="data-table w-full text-sm">
          <thead className="border-b border-wheat-deep bg-wheat/70">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">№</th>
              <th className="px-4 py-3 text-left font-semibold">Номер в 1С</th>
              <th className="px-4 py-3 text-left font-semibold">Клиент</th>
              <th className="px-4 py-3 text-left font-semibold">Сумма</th>
              <th className="px-4 py-3 text-left font-semibold">Дата</th>
              <th className="px-4 py-3 text-left font-semibold">Адрес</th>
              <th className="px-4 py-3 text-left font-semibold">Менеджер</th>
              <th className="px-4 py-3 text-left font-semibold">Статус</th>
              <th className="px-4 py-3 text-left font-semibold">Действия</th>
            </tr>
          </thead>
          <tbody>
            {orders?.map(order => (
              <tr key={order.id} className="border-b border-wheat-deep/60 last:border-0 hover:bg-wheat/40">
                <td className="px-4 py-3 font-mono text-xs text-rye">#{order.id.slice(0, 8)}</td>
                <td className="px-4 py-3 font-mono text-xs text-rye">{order.externalOrderId || '—'}</td>
                <td className="px-4 py-3 font-semibold text-crust">{order.client?.name}</td>
                <td className="px-4 py-3 font-medium">{Number(order.totalAmount || 0).toFixed(2)} ₽</td>
                <td className="px-4 py-3 text-gray-500">{new Date(order.createdAt).toLocaleDateString('ru-RU')}</td>
                <td className="max-w-[260px] truncate px-4 py-3 text-gray-500">{order.deliveryAddressText || '—'}</td>
                <td className="px-4 py-3 text-gray-500">{order.manager?.name || '—'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[order.status]}`}>
                    {statusLabels[order.status]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setEditingOrder(editingOrder?.id === order.id ? null : order)}
                    className="font-semibold text-golden-deep hover:underline"
                  >
                    {editingOrder?.id === order.id ? 'Отмена' : 'Изменить'}
                  </button>
                  <button
                    onClick={() => exportOrderExcel(order)}
                    title="Скачать состав заказа в Excel"
                    className="ml-2 inline-flex items-center gap-1 font-semibold text-fresh hover:underline"
                  >
                    <FileSpreadsheet size={15} />
                    Excel
                  </button>
                  <button
                    onClick={() => exportXml(order)}
                    className="ml-2 font-semibold text-ink hover:underline"
                  >
                    XML
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      }

      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-3 sm:items-center" onClick={() => setEditingOrder(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="mb-4 font-bold">Изменить статус заказа #{editingOrder.id.slice(0, 8)}</h3>
            <select
              value={editingOrder.status}
              onChange={e => setEditingOrder({ ...editingOrder, status: e.target.value })}
              className="mb-4 min-h-11 w-full rounded-xl border border-gray-300 px-3 py-2"
            >
              {statusOptions.map(s => <option key={s} value={s} disabled={s !== editingOrder.status && !statusTransitions[editingOrder.status]?.includes(s)}>{statusLabels[s]}</option>)}
            </select>
            <button
              onClick={() => updateMutation.mutate({ id: editingOrder.id, data: { status: editingOrder.status } })}
              disabled={updateMutation.isPending}
              className="min-h-11 w-full rounded-xl bg-blue-600 py-2 font-medium text-white"
            >
              {updateMutation.isPending ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Info({ label, value, strong, wide }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <p className="text-xs font-bold uppercase text-rye">{label}</p>
      <p className={`mt-0.5 break-words ${strong ? 'font-display text-lg font-semibold text-crust' : 'text-bark'}`}>{value}</p>
    </div>
  );
}
