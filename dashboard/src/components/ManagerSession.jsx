import { Redirect } from 'wouter';
import { getToken } from '../api/client';
import { useManagerSession } from '../hooks/useManagerSession';

export function RequireManager({ children }) {
  const session = useManagerSession();

  if (!getToken()) return <Redirect to="/manager/login" replace />;
  if (session.isLoading) return <LoadingScreen />;
  if (session.isError) return <Redirect to="/manager/login" replace />;
  return children;
}

export function RequireAdmin({ children }) {
  const session = useManagerSession();

  if (session.isLoading) return <LoadingScreen />;
  if (session.data?.role !== 'admin') return <Redirect to="/manager/orders" replace />;
  return children;
}

function LoadingScreen() {
  return <div className="flex min-h-screen items-center justify-center bg-wheat px-4 text-sm font-semibold text-rye">Проверяем доступ…</div>;
}
