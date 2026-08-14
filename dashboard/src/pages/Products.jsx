import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, getToken } from '../api/client';
import { useManagerSession } from '../hooks/useManagerSession';
import { LoadError, LoadingState } from '../components/RequestState';

const empty = { name: '', category: '', unit: 'шт', imageUrl: '', sortOrder: '' };

function Thumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-wheat-deep text-golden-deep">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22V9" /><path d="M12 9c0-2 1.5-3.5 3.5-3.5C15.5 7.5 14 9 12 9Z" /><path d="M12 9c0-2-1.5-3.5-3.5-3.5C8.5 7.5 10 9 12 9Z" /></svg>
    </div>;
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className="h-12 w-12 rounded-lg object-cover" />;
}

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState(null);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [replaceCatalog, setReplaceCatalog] = useState(false);
  const fileRef = useRef(null);
  const { data: manager } = useManagerSession();
  const canManage = manager?.role === 'admin';

  const { data: products, isLoading, error, refetch } = useQuery({ queryKey: ['products'], queryFn: api.products.list });

  const reset = () => { setForm(empty); setEditingId(null); };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadStatus(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('deactivateMissing', String(replaceCatalog));
      const res = await fetch('/api/manager/upload/nomenclature', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${getToken()}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки');
      const deactivated = data.deactivated ? `, скрыто отсутствующих: ${data.deactivated}` : '';
      setUploadStatus(`Импортировано ${data.count || data.imported || '?'} товаров${deactivated}`);
      queryClient.invalidateQueries({ queryKey: ['products'] });
    } catch (err) {
      setUploadStatus(`Ошибка: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const createMutation = useMutation({
    mutationFn: (data) => api.products.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['products'] }); reset(); }
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => api.products.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['products'] }); reset(); }
  });
  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }) => api.products.update(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] })
  });
  const submit = (e) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      category: form.category || null,
      unit: form.unit || 'шт',
      imageUrl: form.imageUrl || null,
      sortOrder: form.sortOrder === '' ? 0 : Number(form.sortOrder)
    };
    if (editingId) updateMutation.mutate({ id: editingId, data: payload });
    else createMutation.mutate(payload);
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setForm({ name: p.name, category: p.category || '', unit: p.unit || 'шт', imageUrl: p.imageUrl || '', sortOrder: String(p.sortOrder ?? '') });
  };

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <div>
      {canManage && <div className="mb-5 flex flex-col gap-3 rounded-lg border border-wheat-deep bg-flour p-4 lg:flex-row lg:items-center">
        <div>
          <p className="font-display text-lg font-semibold text-crust">Загрузить номенклатуру из XLS</p>
          <p className="text-sm text-rye">Выберите файл .xls или .xlsx с перечнем товаров</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".xls,.xlsx"
            onChange={handleFileUpload}
            disabled={uploading}
            className="text-sm text-bark file:mr-3 file:rounded-xl file:border-0 file:bg-golden file:px-4 file:py-2 file:font-semibold file:text-crust hover:file:bg-golden-deep file:transition file:cursor-pointer"
          />
          {uploading && <span className="text-sm text-rye">Загрузка…</span>}
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold text-bark">
          <input type="checkbox" checked={replaceCatalog} onChange={e => setReplaceCatalog(e.target.checked)} disabled={uploading} />
          Скрыть товары, которых нет в файле
        </label>
        {uploadStatus && (
          <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${uploadStatus.startsWith('Импортировано') ? 'bg-fresh/15 text-fresh' : 'bg-ember/15 text-ember'}`}>
            {uploadStatus}
          </span>
        )}
      </div>}

      <div className="mb-5 manager-page-heading">
        <h2 className="font-display text-2xl font-semibold text-crust">Номенклатура</h2>
        <p className="mt-0.5 text-sm text-rye">{canManage ? 'Управляйте товарами витрины. Цены редактируются через загрузку цен из 1С.' : 'Доступен просмотр актуального перечня товаров и их статусов.'}</p>
      </div>

      {error ? <LoadError error={error} onRetry={refetch} /> : <div className={`grid grid-cols-1 gap-5 ${canManage ? 'xl:grid-cols-[340px_minmax(0,1fr)]' : ''}`}>
        {canManage && <form onSubmit={submit} className="h-fit rounded-lg border border-wheat-deep bg-flour p-4">
          <p className="font-display text-lg font-semibold text-crust">{editingId ? 'Редактировать товар' : 'Новый товар'}</p>

          <div className="mt-3 flex items-center gap-3">
            <Thumb src={form.imageUrl} alt="Превью" />
            <span className="text-sm text-rye">Превью фото</span>
          </div>

          <Field label="Название" required>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required className={inputCls} placeholder="Хлеб Бородинский" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Категория">
              <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className={inputCls} placeholder="Хлеб" />
            </Field>
            <Field label="Ед. изм.">
              <input value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))} className={inputCls} placeholder="шт" />
            </Field>
          </div>
          <Field label="Ссылка на фото">
            <input value={form.imageUrl} onChange={e => setForm(f => ({ ...f, imageUrl: e.target.value }))} className={inputCls} placeholder="https://…" />
          </Field>
          <Field label="Порядок">
            <input type="number" value={form.sortOrder} onChange={e => setForm(f => ({ ...f, sortOrder: e.target.value }))} className={inputCls} placeholder="0" />
          </Field>

          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={pending} className="flex-1 rounded-xl bg-golden py-2.5 font-bold text-crust transition active:scale-[0.98] disabled:opacity-60">
              {pending ? 'Сохраняем…' : editingId ? 'Сохранить' : 'Добавить товар'}
            </button>
            {editingId && (
              <button type="button" onClick={reset} className="rounded-xl border border-wheat-deep px-4 font-semibold text-bark">Отмена</button>
            )}
          </div>
          {(createMutation.isError || updateMutation.isError) && (
            <p className="mt-2 text-sm text-ember">Не удалось сохранить товар</p>
          )}
        </form>}

        <div className="manager-card overflow-x-auto rounded-lg">
          {isLoading && <LoadingState />}
          <table className="w-full text-sm">
            <thead className="border-b border-wheat-deep bg-wheat/60 text-bark">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Товар</th>
                <th className="px-4 py-3 text-left font-semibold">Категория</th>
                <th className="px-4 py-3 text-left font-semibold">Ед.</th>
                <th className="px-4 py-3 text-left font-semibold">Цен задано</th>
                <th className="px-4 py-3 text-left font-semibold">Статус</th>
                {canManage && <th className="px-4 py-3 text-left font-semibold">Действия</th>}
              </tr>
            </thead>
            <tbody>
              {products?.map(p => (
                <tr key={p.id} className="border-b border-wheat-deep/60 last:border-0 hover:bg-wheat/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Thumb src={p.imageUrl} alt={p.name} />
                      <span className="font-display font-semibold text-crust">{p.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-bark">{p.category || '—'}</td>
                  <td className="px-4 py-3 text-bark">{p.unit}</td>
                  <td className="px-4 py-3 text-bark tnum">{p._count?.clientPrices ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.isActive ? 'bg-fresh/15 text-fresh' : 'bg-wheat-deep text-rye'}`}>
                      {p.isActive ? 'Активен' : 'Скрыт'}
                    </span>
                  </td>
                  {canManage && <td className="px-4 py-3">
                    <div className="flex gap-3">
                      <button onClick={() => startEdit(p)} className="font-semibold text-golden-deep hover:underline">Изм.</button>
                      <button onClick={() => toggleMutation.mutate({ id: p.id, isActive: !p.isActive })} className="font-semibold text-bark hover:underline">
                        {p.isActive ? 'Скрыть' : 'Показать'}
                      </button>
                    </div>
                  </td>}
                </tr>
              ))}
              {!isLoading && products?.length === 0 && (
                <tr><td colSpan={canManage ? 6 : 5} className="px-4 py-10 text-center text-rye">Товаров пока нет{canManage ? ' — добавьте первый.' : '.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>}
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-wheat-deep bg-white px-3 py-2 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30';

function Field({ label, required, children }) {
  return (
    <label className="mt-3 block">
      <span className="mb-1 block text-sm font-semibold text-bark">{label}{required && <span className="text-ember"> *</span>}</span>
      {children}
    </label>
  );
}
