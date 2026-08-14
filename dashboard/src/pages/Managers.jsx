import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { LoadError, LoadingState } from '../components/RequestState';

const empty = { name: '', email: '', password: '', role: 'manager' };

const roleMeta = {
  admin: { label: 'Админ', cls: 'bg-ember/15 text-ember' },
  manager: { label: 'Менеджер', cls: 'bg-fresh/15 text-fresh' },
};

export default function ManagersPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  const { data: managers, isLoading, error, refetch } = useQuery({ queryKey: ['manager-users'], queryFn: api.managers.list });

  const reset = () => { setForm(empty); setEditingId(null); setShowForm(false); };

  const createMutation = useMutation({
    mutationFn: (data) => api.managers.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['manager-users'] }); reset(); }
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.managers.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['manager-users'] }); reset(); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => api.managers.remove(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['manager-users'] })
  });

  const submit = (e) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      email: form.email,
      role: form.role,
    };
    if (!editingId) payload.password = form.password;
    if (form.password) payload.password = form.password;

    if (editingId) updateMutation.mutate({ id: editingId, data: payload });
    else createMutation.mutate(payload);
  };

  const startEdit = (m) => {
    setEditingId(m.id);
    setForm({ name: m.name, email: m.email, password: '', role: m.role });
    setShowForm(true);
  };

  const startCreate = () => {
    reset();
    setShowForm(true);
  };

  const handleDelete = (m) => {
    if (window.confirm(`Удалить менеджера «${m.name}»?`)) {
      deleteMutation.mutate(m.id);
    }
  };

  const pending = createMutation.isPending || updateMutation.isPending;

  if (error) return <LoadError error={error} onRetry={refetch} title="Не удалось загрузить сотрудников" />;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-crust">Менеджеры</h2>
          <p className="mt-0.5 text-sm text-rye">Управляйте учётными записями менеджеров панели.</p>
        </div>
        <button
          onClick={startCreate}
          className="manager-action min-h-11 rounded-lg bg-golden px-5 py-2.5 font-bold text-crust hover:bg-golden-deep"
        >
          + Добавить менеджера
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="mb-5 rounded-lg border border-wheat-deep bg-flour p-4">
          <p className="font-display text-lg font-semibold text-crust">{editingId ? 'Редактировать менеджера' : 'Новый менеджер'}</p>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Имя" required>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className={inputCls} placeholder="Иван Петров" />
            </Field>
            <Field label="Email" required>
              <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required className={inputCls} placeholder="ivan@hleb.ru" />
            </Field>
            <Field label={editingId ? 'Новый пароль (если нужно)' : 'Пароль'} required={!editingId}>
              <input
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                required={!editingId}
                minLength={form.password || !editingId ? 12 : undefined}
                autoComplete="new-password"
                className={inputCls}
                placeholder="Минимум 12 символов"
              />
              <span className="mt-1 block text-xs text-rye">
                Не менее 12 символов. Можно использовать буквы, цифры и специальные символы.
              </span>
            </Field>
            <Field label="Роль">
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))} className={inputCls}>
                <option value="manager">Менеджер</option>
                <option value="admin">Администратор</option>
              </select>
            </Field>
          </div>

          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={pending} className="flex-1 rounded-xl bg-golden py-2.5 font-bold text-crust transition active:scale-[0.98] disabled:opacity-60">
              {pending ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить менеджера'}
            </button>
            <button type="button" onClick={reset} className="rounded-xl border border-wheat-deep px-4 font-semibold text-bark">Отмена</button>
          </div>
          {(createMutation.isError || updateMutation.isError) && (
            <p className="mt-2 text-sm font-semibold text-ember">
              {createMutation.error?.message || updateMutation.error?.message || 'Не удалось сохранить менеджера'}
            </p>
          )}
        </form>
      )}

      <div className="manager-card overflow-hidden rounded-lg">
        {isLoading && <LoadingState />}
        <table className="w-full text-sm">
          <thead className="border-b border-wheat-deep bg-wheat/60 text-bark">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Имя</th>
              <th className="px-4 py-3 text-left font-semibold">Email</th>
              <th className="px-4 py-3 text-left font-semibold">Роль</th>
              <th className="px-4 py-3 text-left font-semibold">Создан</th>
              <th className="px-4 py-3 text-left font-semibold">Действия</th>
            </tr>
          </thead>
          <tbody>
            {managers?.map(m => {
              const rMeta = roleMeta[m.role] || roleMeta.manager;
              return (
                <tr key={m.id} className="border-b border-wheat-deep/60 last:border-0 hover:bg-wheat/40">
                  <td className="px-4 py-3">
                    <span className="font-display font-semibold text-crust">{m.name}</span>
                  </td>
                  <td className="px-4 py-3 text-bark">{m.email}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${rMeta.cls}`}>{rMeta.label}</span>
                  </td>
                  <td className="px-4 py-3 text-bark tnum">
                    {m.createdAt ? new Date(m.createdAt).toLocaleDateString('ru-RU') : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3">
                      <button onClick={() => startEdit(m)} className="font-semibold text-golden-deep hover:underline">Изм.</button>
                      <button onClick={() => handleDelete(m)} disabled={deleteMutation.isPending} className="font-semibold text-ember hover:underline disabled:opacity-50">Удалить</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!isLoading && managers?.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-rye">Менеджеров пока нет — добавьте первого.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-wheat-deep bg-white px-3 py-2 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30';

function Field({ label, required, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-bark">{label}{required && <span className="text-ember"> *</span>}</span>
      {children}
    </label>
  );
}
