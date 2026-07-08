import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { IconWheat, IconCheck, IconUser } from '../components/Icons';

function validateInn(v) {
  const d = v.replace(/\D/g, '');
  if (!d) return null;
  if (d.length !== 10 && d.length !== 12) return 'ИНН — 10 цифр (юрлицо) или 12 (ИП)';
  return null;
}

export default function Register({ maxUserId, onSubmitted }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', inn: '', description: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const innErr = validateInn(form.inn);

  useEffect(() => {
    if (success) {
      const t = setTimeout(() => navigate('/catalog', { replace: true }), 2500);
      return () => clearTimeout(t);
    }
  }, [success, navigate]);

  const submit = async (e) => {
    e.preventDefault();
    if (innErr) { setError(innErr); return; }
    setLoading(true);
    setError('');
    try {
      const client = await api.auth.register({ ...form, maxUserId });
      if (client.status === 'active') {
        setSuccess(true);
        return;
      }
      onSubmitted?.(client);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-fresh/15 text-fresh">
          <IconCheck width={44} height={44} />
        </div>
        <h1 className="font-display mt-5 text-2xl font-semibold text-crust">Организация найдена</h1>
        <p className="mt-2 text-rye">Ваш аккаунт привязан. Сейчас откроем каталог с вашими ценами.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg px-5 pb-10 pt-12">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-crust text-egg">
        <IconUser width={28} height={28} />
      </div>
      <h1 className="font-display mt-4 text-[26px] font-semibold leading-tight text-crust">
        Регистрация <span className="crumb-underline">организации</span>
      </h1>
      <p className="mt-2 text-rye">
        Укажите ИНН и название. Если вы уже в системе — аккаунт привяжется. Если нет — менеджер подтвердит заявку и вы увидите индивидуальные цены.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-3">
        <Field label="ИНН организации" hint="10 цифр для юрлица, 12 для ИП">
          <input
            value={form.inn}
            onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 12); setForm(f => ({ ...f, inn: v })); }}
            inputMode="numeric"
            maxLength={12}
            placeholder="7700000000"
            className={`${inp} tnum ${innErr ? 'border-ember focus:ring-ember/30' : ''}`}
          />
          {innErr && <p className="mt-1 text-xs text-ember">{innErr}</p>}
        </Field>
        <Field label="Название организации" required>
          <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="ООО «Свежий хлеб»" className={inp} />
        </Field>
        <Field label="Описание" required hint="Кто вы, что и как часто заказываете, адрес доставки">
          <textarea
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            required
            rows={4}
            placeholder="Сеть магазинов у дома, 5 точек. Поставка хлеба и сдобы ежедневно к 06:00. Адрес: ул. Пекарская, 12."
            className={`${inp} resize-none`}
          />
        </Field>

        {error && <p className="rounded-xl bg-ember/10 px-3 py-2 text-sm text-ember">{error}</p>}

        <button
          type="submit"
          disabled={loading || !!innErr}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-golden py-4 font-display text-lg font-semibold text-crust transition active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Отправляем…' : (<><IconCheck width={20} height={20} /> Отправить заявку</>)}
        </button>
      </form>
    </div>
  );
}

const inp = 'w-full rounded-2xl border border-wheat-deep bg-flour px-4 py-3 text-crust placeholder:text-rye/70 focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30';

function Field({ label, required, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-bark">{label}{required && <span className="text-ember"> *</span>}</span>
      {hint && <span className="mb-1 block text-xs text-rye">{hint}</span>}
      {children}
    </label>
  );
}
