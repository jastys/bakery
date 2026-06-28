import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';

export default function PromotionsPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '', description: '', type: 'discount_percent',
    conditions: '{}', discountValue: '', startsAt: '', endsAt: ''
  });

  const { data: promotions, isLoading } = useQuery({
    queryKey: ['manager-promotions'],
    queryFn: api.promotions.list
  });

  const createMutation = useMutation({
    mutationFn: (data) => api.promotions.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['manager-promotions'] });
      setShowForm(false);
    }
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }) => api.promotions.update(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['manager-promotions'] })
  });

  const handleCreate = (e) => {
    e.preventDefault();
    createMutation.mutate({
      title: form.title,
      description: form.description,
      type: form.type,
      conditions: JSON.parse(form.conditions || '{}'),
      discountValue: form.discountValue ? Number(form.discountValue) : null,
      startsAt: form.startsAt || new Date().toISOString(),
      endsAt: form.endsAt || null
    });
  };

  if (isLoading) return <p className="text-gray-400">Загрузка...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-bold">Акции</h2>
        <button onClick={() => setShowForm(!showForm)} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium">
          {showForm ? 'Отмена' : 'Создать акцию'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-xl p-4 shadow-sm border border-gray-200 mb-4 space-y-3">
          <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Название" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" required />
          <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Описание" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="discount_percent">Процентная скидка</option>
            <option value="discount_amount">Скидка суммой</option>
            <option value="volume_discount">Скидка на объём</option>
            <option value="combo">Комбо</option>
            <option value="free_item">Бесплатный товар</option>
          </select>
          <input value={form.conditions} onChange={e => setForm(f => ({ ...f, conditions: e.target.value }))} placeholder='Условия (JSON): {"type":"volume_discount","min_quantity":50,"discount_percent":5}' className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono" />
          <input value={form.discountValue} onChange={e => setForm(f => ({ ...f, discountValue: e.target.value }))} type="number" step="0.01" placeholder="Значение скидки" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          <div className="flex gap-2">
            <input value={form.startsAt} onChange={e => setForm(f => ({ ...f, startsAt: e.target.value }))} type="datetime-local" className="w-1/2 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <input value={form.endsAt} onChange={e => setForm(f => ({ ...f, endsAt: e.target.value }))} type="datetime-local" className="w-1/2 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          </div>
          <button type="submit" className="w-full bg-green-600 text-white py-2 rounded-lg font-medium">Создать</button>
        </form>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Название</th>
              <th className="text-left px-4 py-3 font-medium">Тип</th>
              <th className="text-left px-4 py-3 font-medium">Скидка</th>
              <th className="text-left px-4 py-3 font-medium">Статус</th>
              <th className="text-left px-4 py-3 font-medium">Действия</th>
            </tr>
          </thead>
          <tbody>
            {promotions?.map(promo => (
              <tr key={promo.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{promo.title}</td>
                <td className="px-4 py-3 text-gray-500">{promo.type}</td>
                <td className="px-4 py-3">{promo.discountValue ? `${promo.discountValue}%` : '—'}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${promo.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {promo.isActive ? 'Активна' : 'Неактивна'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => toggleMutation.mutate({ id: promo.id, isActive: !promo.isActive })}
                    className="text-blue-600 text-sm hover:underline"
                  >
                    {promo.isActive ? 'Деактивировать' : 'Активировать'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
