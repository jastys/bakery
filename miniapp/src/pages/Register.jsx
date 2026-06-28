import { useState } from 'react';
import { api } from '../api/client';
import { IconWheat, IconCheck } from '../components/Icons';

export default function Register({ maxUserId, onSubmitted }) {
  const [form, setForm] = useState({ name: '', inn: '', description: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const client = await api.auth.register({ ...form, maxUserId });
      onSubmitted(client);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-5 pb-10 pt-10">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-crust text-egg">
        <IconWheat width={28} height={28} />
      </div>
      <h1 className="font-display mt-4 text-[26px] font-semibold leading-tight text-crust">
        Заявка на <span className="crumb-underline">подключение</span>
      </h1>
      <p className="mt-2 text-rye">
        Расскажите о вашей организации — менеджер проверит данные и подтвердит доступ. После подтверждения вы увидите свои индивидуальные цены.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-3">
        <Field label="Название организации" required>
          <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="ООО «Ромашка»" className={inp} />
        </Field>
        <Field label="ИНН">
          <input value={form.inn} onChange={e => setForm(f => ({ ...f, inn: e.target.value }))} inputMode="numeric" placeholder="7700000000" className={`${inp} tnum`} />
        </Field>
        <Field label="Описание" required>
          <textarea
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            required
            rows={4}
            placeholder="Кто вы, что и как часто заказываете, адрес доставки, контактное лицо."
            className={`${inp} resize-none`}
          />
        </Field>

        {error && <p className="text-ember">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-golden py-4 font-display text-lg font-semibold text-crust transition active:scale-[0.98] disabled:opacity-60"
        >
          {loading ? 'Отправляем…' : (<><IconCheck width={20} height={20} /> Отправить заявку</>)}
        </button>
      </form>
    </div>
  );
}

const inp = 'w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30';

function Field({ label, required, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-bark">{label}{required && <span className="text-ember"> *</span>}</span>
      {children}
    </label>
  );
}
