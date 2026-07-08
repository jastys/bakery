import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { getToken } from '../api/client';

const statusOptions = ['new', 'confirmed', 'in_production', 'delivered', 'cancelled'];
const statusLabels = { new: 'Новый', confirmed: 'Подтверждён', in_production: 'В производстве', delivered: 'Доставлен', cancelled: 'Отменён' };
const statusColors = { new: 'bg-blue-100 text-blue-700', confirmed: 'bg-green-100 text-green-700', in_production: 'bg-amber-100 text-amber-700', delivered: 'bg-gray-100 text-gray-700', cancelled: 'bg-red-100 text-red-700' };

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ status: '', dateFrom: '', dateTo: '' });
  const [editingOrder, setEditingOrder] = useState(null);

  const { data: orders, isLoading } = useQuery({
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
    }
  });

  const exportExcel = async () => {
    const res = await api.orders.exportExcel(filters);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `orders-${Date.now()}.xlsx`;
    a.click();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold">Заказы</h2>
        <button onClick={exportExcel} className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700">
          Скачать Excel
        </button>
      </div>

      <div className="flex gap-3 mb-4 flex-wrap">
        <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
          <option value="">Все статусы</option>
          {statusOptions.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}
        </select>
        <input type="date" value={filters.dateFrom} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm" placeholder="От" />
        <input type="date" value={filters.dateTo} onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm" placeholder="До" />
      </div>

      {isLoading && <p className="text-gray-400">Загрузка...</p>}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium">№</th>
              <th className="text-left px-4 py-3 font-medium">Клиент</th>
              <th className="text-left px-4 py-3 font-medium">Сумма</th>
              <th className="text-left px-4 py-3 font-medium">Дата</th>
              <th className="text-left px-4 py-3 font-medium">Менеджер</th>
              <th className="text-left px-4 py-3 font-medium">Статус</th>
              <th className="text-left px-4 py-3 font-medium">Действия</th>
            </tr>
          </thead>
          <tbody>
            {orders?.map(order => (
              <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-mono">#{order.id.slice(0, 8)}</td>
                <td className="px-4 py-3">{order.client?.name}</td>
                <td className="px-4 py-3 font-medium">{Number(order.totalAmount || 0).toFixed(2)} ₽</td>
                <td className="px-4 py-3 text-gray-500">{new Date(order.createdAt).toLocaleDateString('ru-RU')}</td>
                <td className="px-4 py-3 text-gray-500">{order.manager?.name || '—'}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[order.status]}`}>
                    {statusLabels[order.status]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setEditingOrder(editingOrder?.id === order.id ? null : order)}
                    className="text-blue-600 text-sm hover:underline"
                  >
                    {editingOrder?.id === order.id ? 'Отмена' : 'Изменить'}
                  </button>
                  {' '}
                  <a
                    href={`/api/manager/orders/${order.id}/xml`}
                    onClick={(e) => {
                      e.preventDefault();
                      fetch(`/api/manager/orders/${order.id}/xml`, {
                        headers: { 'Authorization': `Bearer ${getToken()}` }
                      })
                      .then(r => r.blob())
                      .then(blob => {
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `order-${order.id.slice(0, 8)}.xml`;
                        a.click();
                        URL.revokeObjectURL(url);
                      });
                    }}
                    className="text-golden-deep text-sm hover:underline ml-2"
                  >
                    XML
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingOrder && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={() => setEditingOrder(null)}>
          <div className="bg-white rounded-xl p-6 w-full max-w-sm mx-4" onClick={e => e.stopPropagation()}>
            <h3 className="font-bold mb-4">Изменить статус заказа #{editingOrder.id.slice(0, 8)}</h3>
            <select
              value={editingOrder.status}
              onChange={e => setEditingOrder({ ...editingOrder, status: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-4"
            >
              {statusOptions.map(s => <option key={s} value={s}>{statusLabels[s]}</option>)}
            </select>
            <button
              onClick={() => updateMutation.mutate({ id: editingOrder.id, data: { status: editingOrder.status } })}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium"
            >
              Сохранить
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
