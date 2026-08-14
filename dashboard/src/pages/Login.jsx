import { useState } from 'react';
import { useLocation } from 'wouter';
import { api, setManagerAuth } from '../api/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [, navigate] = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.auth.login(email, password);
      setManagerAuth(res.token, res.manager);
      navigate('/manager/orders');
    } catch (loginError) {
      setError(loginError.message || 'Не удалось выполнить вход');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-wheat px-4"
      style={{ backgroundImage: 'radial-gradient(900px 400px at 50% -10%, rgba(224,146,47,0.18), transparent 60%)' }}>
      <div className="w-full max-w-sm rounded-3xl border border-wheat-deep bg-flour p-8 shadow-xl shadow-crust/10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-crust text-egg">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22V9" /><path d="M12 9c0-2 1.5-3.5 3.5-3.5C15.5 7.5 14 9 12 9Z" /><path d="M12 9c0-2-1.5-3.5-3.5-3.5C8.5 7.5 10 9 12 9Z" /><path d="M12 14c0-2 1.5-3.5 3.5-3.5C15.5 12.5 14 14 12 14Z" /><path d="M12 14c0-2-1.5-3.5-3.5-3.5C8.5 12.5 10 14 12 14Z" /></svg>
        </div>
        <h1 className="font-display mt-4 text-center text-2xl font-semibold text-crust">Хлебокомбинат</h1>
        <p className="mt-1 text-center text-sm text-rye">Панель менеджера</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-bark">Email</span>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full rounded-xl border border-wheat-deep bg-white px-3 py-2.5 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-bark">Пароль</span>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="w-full rounded-xl border border-wheat-deep bg-white px-3 py-2.5 text-crust focus:border-golden focus:outline-none focus:ring-2 focus:ring-golden/30" />
          </label>

          {error && <p className="text-sm text-ember">{error}</p>}

          <button type="submit" disabled={loading}
            className="w-full rounded-xl bg-golden py-2.5 font-bold text-crust transition active:scale-[0.98] disabled:opacity-60">
            {loading ? 'Вход…' : 'Войти'}
          </button>
        </form>
      </div>
    </div>
  );
}
